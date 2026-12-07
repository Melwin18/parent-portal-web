
import { json, isHttpError } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { z } from 'zod';

import { config } from '../../../../../lib/server/config';

import {
    ERP_MAX_BODY_SIZE,
    verifyErpRequest
} from '../../../../../lib/server/erp-auth';

import {
    reservePushEvent,
    completePushEvent,
    markPushEventUncertain
} from '../../../../../lib/server/push-events';

import {
    publishNotificationForParent
} from '../../../../../lib/server/push-publisher';

// ==========================================
// PRIVATE RESPONSE HEADERS
// ==========================================

const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
};

// ==========================================
// REQUEST VALIDATION
// ==========================================

const IdentifierSchema = z.string()
    .min(1)
    .max(100)
    .refine(value => value.trim() === value);

const PublishSchema = z.strictObject({
    parentId: IdentifierSchema,

    studentId: IdentifierSchema,

    noticeId: IdentifierSchema
});

// ==========================================
// SAFE REQUEST ERRORS
// ==========================================

class RequestBodyError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);

        this.name = 'RequestBodyError';
        this.status = status;
    }
}

function errorResponse(
    status: number,
    message: string
): Response {

    return json(
        {
            success: false,
            error: message
        },
        {
            status,
            headers
        }
    );
}

// ==========================================
// LIMITED RAW REQUEST BODY READER
// ==========================================

// Read the original request bytes without
// parsing or reserializing the JSON.
//
// Enforce the actual streamed body size,
// even when Content-Length is missing.

async function readRawBody(
    request: Request
): Promise<Buffer> {

    const reader = request.body?.getReader();

    if (!reader) {
        throw new RequestBodyError(
            400,
            'Request body is required.'
        );
    }

    const chunks: Uint8Array[] = [];

    let totalSize = 0;

    try {

        while (true) {

            const { done, value } =
                await reader.read();

            if (done) {
                break;
            }

            totalSize += value.byteLength;

            if (totalSize > ERP_MAX_BODY_SIZE) {

                void reader.cancel().catch(
                    () => undefined
                );

                throw new RequestBodyError(
                    413,
                    'Request body is too large.'
                );
            }

            chunks.push(value);
        }

    } catch (cause) {

        if (cause instanceof RequestBodyError) {
            throw cause;
        }

        throw new RequestBodyError(
            400,
            'Unable to read request body.'
        );

    } finally {

        reader.releaseLock();
    }

    if (totalSize === 0) {
        throw new RequestBodyError(
            400,
            'Request body is required.'
        );
    }

    return Buffer.concat(chunks, totalSize);
}

// ==========================================
// STRICT JSON PARSING
// ==========================================

function parseJsonBody(
    rawBody: Uint8Array
): unknown {

    try {

        const content = new TextDecoder(
            'utf-8',
            { fatal: true }
        ).decode(rawBody);

        return JSON.parse(content);

    } catch {

        throw new RequestBodyError(
            400,
            'Invalid JSON request body.'
        );
    }
}

// ==========================================
// ERP NOTIFICATION PUBLISHING ENDPOINT
// ==========================================

export const POST: RequestHandler = async (event) => {

    const { request, url } = event;

    // Track the reservation so unexpected failures
    // can preserve an uncertain event outcome.

    let reservation: {
        eventId: string;
        reservationId: string;
    } | null = null;

    // ======================================
    // 1. REQUIRE HTTPS IN PRODUCTION
    // ======================================

    if (
        !import.meta.env.DEV &&
        url.protocol !== 'http:'
    ) {
        return errorResponse(
            403,
            'HTTPS is required.'
        );
    }

    // ======================================
    // 2. CHECK FEATURE TOGGLES
    // ======================================

    // Do not reserve events while publishing
    // or Web Push delivery is disabled.

    if (
        !config.erpPushEnabled ||
        !config.pushEnabled
    ) {
        return errorResponse(
            503,
            'Notification publishing is currently unavailable.'
        );
    }

    // ======================================
    // 3. VALIDATE CONTENT TYPE
    // ======================================

    const contentType = request.headers
        .get('content-type')
        ?.split(';')[0]
        .trim()
        .toLowerCase();

    if (contentType !== 'application/json') {
        return errorResponse(
            415,
            'Content-Type must be application/json.'
        );
    }

    // Accept only uncompressed request bodies.
    // The exact transmitted bytes must be signed.

    const contentEncoding = request.headers
        .get('content-encoding')
        ?.trim()
        .toLowerCase();

    if (
        contentEncoding &&
        contentEncoding !== 'identity'
    ) {
        return errorResponse(
            415,
            'Unsupported content encoding.'
        );
    }

    // ======================================
    // 4. CHECK REQUEST SIZE
    // ======================================

    const contentLength = request.headers.get(
        'content-length'
    );

    if (contentLength !== null) {

        if (!/^\d+$/.test(contentLength)) {
            return errorResponse(
                400,
                'Invalid Content-Length header.'
            );
        }

        if (
            Number(contentLength) >
            ERP_MAX_BODY_SIZE
        ) {
            return errorResponse(
                413,
                'Request body is too large.'
            );
        }
    }

    try {

        // ==================================
        // 5. READ ORIGINAL REQUEST BYTES
        // ==================================

        const rawBody = await readRawBody(
            request
        );

        // ==================================
        // 6. VERIFY ERP AUTHENTICATION
        // ==================================

        // Authentication must happen before
        // parsing the JSON or accessing storage.
        //
        // Parent session cookies do not grant
        // access to this publishing endpoint.

        const authentication = verifyErpRequest(
            request,
            rawBody
        );

        if (!authentication.authenticated) {
            return errorResponse(
                authentication.status,
                authentication.error
            );
        }

        // ==================================
        // 7. VALIDATE PUBLISHING INPUT
        // ==================================

        const body = parseJsonBody(rawBody);

        const validation =
            PublishSchema.safeParse(body);

        if (!validation.success) {
            return errorResponse(
                400,
                'Invalid notification publishing request.'
            );
        }

        // ==================================
        // 8. RESERVE THE EVENT ATOMICALLY
        // ==================================

        // Reservation must be persisted before
        // any notification delivery begins.

        const reserved = await reservePushEvent(
            authentication,
            rawBody
        );

        switch (reserved.status) {

            // Previously completed event.
            // Return the stored aggregate summary.

            case 'duplicate':

                return json(
                    {
                        success: true,

                        eventStatus: 'completed',

                        duplicate: true,

                        summary: reserved.summary
                    },
                    {
                        status: 200,
                        headers
                    }
                );

            // Another request is currently
            // processing this event.

            case 'processing':

                return json(
                    {
                        success: true,

                        eventStatus: 'processing',

                        duplicate: true
                    },
                    {
                        status: 202,

                        headers: {
                            ...headers,

                            'Retry-After': '10'
                        }
                    }
                );

            // An interrupted delivery may have
            // already reached some devices.
            //
            // Never automatically resend it.

            case 'uncertain':

                return json(
                    {
                        success: false,

                        eventStatus: 'uncertain',

                        duplicate: true,

                        error:
                            'The previous publishing outcome is uncertain. Manual review is required.'
                    },
                    {
                        status: 409,
                        headers
                    }
                );

            // An event ID cannot be reused
            // with a different request body.

            case 'conflict':

                return errorResponse(
                    409,
                    'Event identifier conflict.'
                );

            case 'expired':

                return errorResponse(
                    401,
                    'ERP authentication failed.'
                );

            case 'disabled':

                return errorResponse(
                    503,
                    'Notification publishing is currently unavailable.'
                );

            case 'reserved':

                reservation = {
                    eventId:
                        authentication.eventId,

                    reservationId:
                        reserved.reservationId
                };

                break;
        }

        // Defensive check: never publish without
        // a successfully persisted reservation.

        if (!reservation) {
            return errorResponse(
                503,
                'Unable to reserve notification event.'
            );
        }

        // ==================================
        // 9. PUBLISH THE NOTIFICATION
        // ==================================

        // The publisher independently verifies:
        //
        // - Parent and student relationship
        // - Notice visibility
        // - Registered device ownership
        // - Current subscription revision
        //
        // Only generic English or Tamil
        // notifications are sent to devices.

        const summary =
            await publishNotificationForParent(
                validation.data
            );

        // ==================================
        // 10. PERSIST THE DELIVERY SUMMARY
        // ==================================

        const completed = await completePushEvent(
            reservation.eventId,
            reservation.reservationId,
            summary
        );

        if (!completed) {
            throw new Error(
                'Unable to complete event reservation.'
            );
        }

        // Clear the local reservation reference
        // only after completion has been persisted.

        reservation = null;

        // ==================================
        // 11. RETURN AGGREGATE RESULTS ONLY
        // ==================================

        // success means the ERP event was
        // processed and its result was persisted.
        //
        // Inspect summary.status and counters
        // to determine the delivery outcome.

        return json(
            {
                success: true,

                eventStatus: 'completed',

                duplicate: false,

                summary
            },
            {
                status: 200,
                headers
            }
        );

    } catch (cause) {

        // ==================================
        // 12. PRESERVE UNCERTAIN EVENT STATE
        // ==================================

        if (reservation) {

            try {

                await markPushEventUncertain(
                    reservation.eventId,
                    reservation.reservationId
                );

            } catch {

                // If the storage update also fails,
                // retain the existing reservation.
                //
                // Stale-event recovery can mark it
                // uncertain when storage is available.

                console.error(
                    'Unable to update interrupted ERP event.'
                );
            }

            return json(
                {
                    success: false,

                    eventStatus: 'uncertain',

                    error:
                        'Notification publishing could not be completed safely.'
                },
                {
                    status: 503,
                    headers
                }
            );
        }

        // ==================================
        // 13. HANDLE REQUEST VALIDATION ERRORS
        // ==================================

        if (cause instanceof RequestBodyError) {

            return errorResponse(
                cause.status,
                cause.message
            );
        }

        // ==================================
        // 14. HANDLE EXPECTED STORAGE ERRORS
        // ==================================

        if (isHttpError(cause)) {

            switch (cause.status) {

                case 400:

                    return errorResponse(
                        400,
                        'Invalid notification publishing request.'
                    );

                case 413:

                    return errorResponse(
                        413,
                        'Request body is too large.'
                    );

                case 503:

                    return errorResponse(
                        503,
                        'Notification publishing storage is currently unavailable.'
                    );
            }
        }

        // ==================================
        // 15. SAFE UNEXPECTED ERROR HANDLING
        // ==================================

        // Never log raw errors, request bodies,
        // signatures, subscription endpoints,
        // private student data or credentials.

        console.error(
            'ERP notification publishing request failed.'
        );

        return errorResponse(
            500,
            'Unable to process notification publishing request.'
        );
    }
};
