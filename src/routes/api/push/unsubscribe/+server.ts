
import { json, isHttpError } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { z } from 'zod';

import {
    isAllowedPushEndpoint
} from '../../../../lib/server/push';

import {
    removePushSubscription
} from '../../../../lib/server/push-subscriptions';

// ==========================================
// SECURITY CONFIGURATION
// ==========================================

const MAX_BODY_SIZE = 8 * 1024; // 8 KB

const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
};

// ==========================================
// REQUEST VALIDATION
// ==========================================

const UnsubscribeSchema = z.strictObject({
    endpoint: z.string()
        .min(1)
        .max(4096)
        .refine(isAllowedPushEndpoint, {
            message: 'Invalid push subscription endpoint.'
        })
});

// ==========================================
// SAFE REQUEST ERRORS
// ==========================================

class RequestBodyError extends Error {
    constructor(
        public readonly status: number,
        message: string
    ) {
        super(message);
        this.name = 'RequestBodyError';
    }
}

function errorResponse(
    status: number,
    message: string
): Response {
    return json(
        { error: message },
        { status, headers }
    );
}

// ==========================================
// LIMITED JSON BODY READER
// ==========================================

// Enforce the request size limit even when
// Content-Length is missing or inaccurate.

async function readJsonBody(
    request: Request
): Promise<unknown> {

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

            if (totalSize > MAX_BODY_SIZE) {
                await reader.cancel().catch(
                    () => undefined
                );

                throw new RequestBodyError(
                    413,
                    'Request body is too large.'
                );
            }

            chunks.push(value);
        }

    } finally {
        reader.releaseLock();
    }

    if (totalSize === 0) {
        throw new RequestBodyError(
            400,
            'Request body is required.'
        );
    }

    try {
        const content = new TextDecoder(
            'utf-8',
            { fatal: true }
        ).decode(Buffer.concat(chunks));

        return JSON.parse(content);

    } catch {
        throw new RequestBodyError(
            400,
            'Invalid JSON request body.'
        );
    }
}

// ==========================================
// REMOVE PUSH SUBSCRIPTION
// ==========================================

export const POST: RequestHandler = async (event) => {

    const { request, locals, url } = event;

    // 1. Require an authenticated parent.

    if (!locals.session) {
        return errorResponse(
            401,
            'Authentication required.'
        );
    }

    // 2. Enforce strict same-origin protection.

    const origin = request.headers.get('origin');

    if (origin !== url.origin) {
        return errorResponse(
            403,
            'Cross-origin requests are not allowed.'
        );
    }

    const fetchSite = request.headers.get(
        'sec-fetch-site'
    );

    if (
        fetchSite !== null &&
        fetchSite !== 'same-origin'
    ) {
        return errorResponse(
            403,
            'Cross-origin requests are not allowed.'
        );
    }

    // Intentionally do not check PUSH_ENABLED.
    //
    // Parents must be able to remove their
    // existing subscriptions even when push
    // notifications are disabled globally.

    // 3. Accept JSON requests only.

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

    // 4. Reject oversized requests early.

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

        if (Number(contentLength) > MAX_BODY_SIZE) {
            return errorResponse(
                413,
                'Request body is too large.'
            );
        }
    }

    try {
        // 5. Read and validate the request body.

        const body = await readJsonBody(request);

        const result =
            UnsubscribeSchema.safeParse(body);

        if (!result.success) {
            return errorResponse(
                400,
                'Invalid unsubscription request.'
            );
        }

        const { endpoint } = result.data;

        // 6. Remove only the authenticated
        // parent's matching device subscription.
        //
        // Parent ownership is verified inside
        // removePushSubscription().
        //
        // Other devices and parents are unaffected.

        await removePushSubscription(
            event,
            endpoint
        );

        // 7. Return an idempotent response.
        //
        // Return the same response whether the
        // subscription was removed or did not exist
        // for the authenticated parent.
        //
        // Never disclose another parent's
        // subscription ownership.

        return json(
            {
                success: true,
                subscribed: false
            },
            {
                status: 200,
                headers
            }
        );

    } catch (cause) {

        // Handle invalid request bodies.

        if (cause instanceof RequestBodyError) {
            return errorResponse(
                cause.status,
                cause.message
            );
        }

        // Handle expected storage errors.

        if (isHttpError(cause)) {

            switch (cause.status) {

                case 400:
                    return errorResponse(
                        400,
                        'Invalid unsubscription request.'
                    );

                case 401:
                    return errorResponse(
                        401,
                        'Authentication required.'
                    );

                case 403:
                    return errorResponse(
                        403,
                        'Subscription access denied.'
                    );

                case 503:
                    return errorResponse(
                        503,
                        'Push subscription storage is currently unavailable.'
                    );
            }
        }

        // Never log raw errors, subscription
        // endpoints, encryption keys or credentials.

        console.error(
            'Push subscription removal failed.'
        );

        return errorResponse(
            500,
            'Unable to remove push notifications.'
        );
    }
};
