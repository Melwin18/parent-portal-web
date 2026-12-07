
import { json, isHttpError } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { z } from 'zod';

import { config } from '../../../../lib/server/config';

import {
    isValidPushSubscription
} from '../../../../lib/server/push';

import {
    registerPushSubscription
} from '../../../../lib/server/push-subscriptions';

// ==========================================
// SECURITY CONFIGURATION
// ==========================================

const MAX_BODY_SIZE = 16 * 1024; // 16 KB

const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
};

// ==========================================
// REQUEST VALIDATION
// ==========================================

const SubscribeSchema = z.strictObject({
    subscription: z.strictObject({
        endpoint: z.string().min(1).max(4096),

        expirationTime: z.number()
            .nonnegative()
            .nullable()
            .optional(),

        keys: z.strictObject({
            p256dh: z.string().min(1).max(128),
            auth: z.string().min(1).max(128)
        })
    }),

    language: z.enum(['en', 'ta']).default('en')
});

// ==========================================
// LIMITED JSON BODY READER
// ==========================================

// Enforce the size limit even when Content-Length
// is missing or does not match the actual body.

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
// REGISTER PUSH SUBSCRIPTION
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

    // 2. Require an exact same-origin request.
    //
    // Reject missing origins, null origins
    // and requests from other websites.

    const origin = request.headers.get('origin');

    if (origin !== url.origin) {
        return errorResponse(
            403,
            'Cross-origin requests are not allowed.'
        );
    }

    // Additional browser request protection.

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

    // 3. Verify that push notifications are enabled.

    if (!config.pushEnabled) {
        return errorResponse(
            503,
            'Push notifications are currently disabled.'
        );
    }

    // 4. Accept JSON requests only.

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

    // 5. Reject oversized requests early.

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
        // 6. Read the body with an enforced size limit.

        const body = await readJsonBody(request);

        // 7. Validate the request structure.

        const result = SubscribeSchema.safeParse(body);

        if (!result.success) {
            return errorResponse(
                400,
                'Invalid subscription request.'
            );
        }

        const { subscription, language } = result.data;

        // Retain only fields required by web-push.

        const validatedSubscription = {
            endpoint: subscription.endpoint,

            keys: {
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth
            }
        };

        // 8. Validate push provider and encryption keys.

        if (!isValidPushSubscription(
            validatedSubscription
        )) {
            return errorResponse(
                400,
                'Invalid push subscription.'
            );
        }

        // 9. Register the authenticated parent's device.
        //
        // Parent ownership is obtained from the session
        // inside registerPushSubscription().
        //
        // The storage module prevents duplicate
        // subscriptions and unauthorized ownership.

        const registration =
            await registerPushSubscription(
                event,
                validatedSubscription,
                language
            );

        // 10. Return only safe registration metadata.

        return json(
            {
                success: true,
                subscribed: true,
                created: registration.created,
                language: registration.language
            },
            {
                status: registration.created
                    ? 201
                    : 200,

                headers
            }
        );

    } catch (cause) {

        // Handle invalid or oversized request bodies.

        if (cause instanceof RequestBodyError) {
            return errorResponse(
                cause.status,
                cause.message
            );
        }

        // Handle expected subscription storage errors.

        if (isHttpError(cause)) {
            switch (cause.status) {

                case 400:
                    return errorResponse(
                        400,
                        'Invalid subscription request.'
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

                case 409:
                    return errorResponse(
                        409,
                        'This device subscription is already registered to another account.'
                    );

                case 429:
                    return errorResponse(
                        429,
                        'The device subscription limit has been reached.'
                    );

                case 503:
                    return errorResponse(
                        503,
                        'Push subscription storage is currently unavailable.'
                    );
            }
        }

        // Do not log raw errors, request bodies,
        // subscription endpoints or encryption keys.

        console.error(
            'Push subscription registration failed.'
        );

        return errorResponse(
            500,
            'Unable to register push notifications.'
        );
    }
};
