
import {
    createHmac,
    timingSafeEqual
} from 'node:crypto';

import { config } from './config';

// ==========================================
// ERP REQUEST SIGNING CONFIGURATION
// ==========================================

export const ERP_PUBLISH_PATH =
    '/api/erp/notifications/publish';

export const ERP_MAX_BODY_SIZE = 8 * 1024;

const SIGNATURE_VERSION = 'v1';

const EVENT_ID_PATTERN =
    /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

const TIMESTAMP_PATTERN =
    /^[1-9][0-9]{9}$/;

const SIGNATURE_PATTERN =
    /^v1=([a-f0-9]{64})$/;

// ==========================================
// AUTHENTICATION TYPES
// ==========================================

export type ErpAuthenticationResult =
    | {
        authenticated: true;

        eventId: string;

        timestamp: number;
    }
    | {
        authenticated: false;

        status: 400 | 401 | 405 | 413 | 503;

        error: string;
    };

// ==========================================
// SAFE AUTHENTICATION ERRORS
// ==========================================

function authenticationFailed():
    ErpAuthenticationResult {

    return {
        authenticated: false,

        status: 401,

        error: 'ERP authentication failed.'
    };
}

function serviceUnavailable():
    ErpAuthenticationResult {

    return {
        authenticated: false,

        status: 503,

        error: 'ERP publishing is currently unavailable.'
    };
}

// ==========================================
// EVENT IDENTIFIER VALIDATION
// ==========================================

export function isValidErpEventId(
    value: unknown
): value is string {

    return (
        typeof value === 'string' &&
        EVENT_ID_PATTERN.test(value)
    );
}

// ==========================================
// TIMESTAMP VALIDATION
// ==========================================

function isValidTimestamp(
    timestamp: number
): boolean {

    if (!Number.isSafeInteger(timestamp)) {
        return false;
    }

    const currentTimestamp =
        Math.floor(Date.now() / 1000);

    const difference = Math.abs(
        currentTimestamp - timestamp
    );

    return (
        difference <=
        config.erpPushMaxClockSkewSeconds
    );
}

// ==========================================
// SIGNED REQUEST PREFIX
// ==========================================

// Both the ERP backend and parent portal must
// construct the same signing prefix.
//
// Format:
//
// v1\n
// POST\n
// /api/erp/notifications/publish\n
// timestamp\n
// eventId\n
//
// The exact raw request body follows this prefix.

function createSigningPrefix(
    timestamp: string,
    eventId: string
): string {

    return [
        SIGNATURE_VERSION,

        'POST',

        ERP_PUBLISH_PATH,

        timestamp,

        eventId,

        ''
    ].join('\n');
}

// ==========================================
// GENERATE EXPECTED HMAC SIGNATURE
// ==========================================

function createExpectedSignature(
    timestamp: string,
    eventId: string,
    rawBody: Uint8Array
): Buffer {

    // Convert the 64-character hexadecimal
    // configuration secret into 32 actual bytes.

    const secret = Buffer.from(
        config.erpPushSecret,
        'hex'
    );

    try {

        const hmac = createHmac(
            'sha256',
            secret
        );

        hmac.update(
            createSigningPrefix(
                timestamp,
                eventId
            ),
            'utf8'
        );

        // Sign the exact original request bytes.
        //
        // Never parse and reserialize the JSON
        // before verifying its signature.

        hmac.update(rawBody);

        return hmac.digest();

    } finally {

        // Clear this temporary secret buffer.

        secret.fill(0);
    }
}

// ==========================================
// VERIFY ERP REQUEST AUTHENTICATION
// ==========================================

export function verifyErpRequest(
    request: Request,
    rawBody: Uint8Array
): ErpAuthenticationResult {

    // 1. Respect the ERP publishing feature toggle.

    if (!config.erpPushEnabled) {
        return serviceUnavailable();
    }

    // 2. Verify the request method.

    if (request.method !== 'POST') {
        return {
            authenticated: false,

            status: 405,

            error: 'Method not allowed.'
        };
    }

    // 3. Verify the expected endpoint.

    try {

        const url = new URL(request.url);

        if (
            url.pathname !== ERP_PUBLISH_PATH ||
            url.search !== ''
        ) {
            return authenticationFailed();
        }

    } catch {
        return authenticationFailed();
    }

    // 4. Validate the raw request body size.
    //
    // The calling endpoint must also enforce
    // this limit while reading the request stream.

    if (rawBody.byteLength === 0) {
        return {
            authenticated: false,

            status: 400,

            error: 'Request body is required.'
        };
    }

    if (rawBody.byteLength > ERP_MAX_BODY_SIZE) {
        return {
            authenticated: false,

            status: 413,

            error: 'Request body is too large.'
        };
    }

    // 5. Read the signed request headers.

    const timestampHeader = request.headers.get(
        'x-erp-timestamp'
    );

    const eventId = request.headers.get(
        'x-erp-event-id'
    );

    const signatureHeader = request.headers.get(
        'x-erp-signature'
    );

    if (
        !timestampHeader ||
        !eventId ||
        !signatureHeader
    ) {
        return authenticationFailed();
    }

    // 6. Validate the event identifier.

    if (!isValidErpEventId(eventId)) {
        return authenticationFailed();
    }

    // 7. Validate the timestamp format.

    if (!TIMESTAMP_PATTERN.test(timestampHeader)) {
        return authenticationFailed();
    }

    const timestamp = Number(timestampHeader);

    // Reject expired or excessively future-dated
    // requests.

    if (!isValidTimestamp(timestamp)) {
        return authenticationFailed();
    }

    // 8. Validate signature format.

    const signatureMatch =
        SIGNATURE_PATTERN.exec(signatureHeader);

    if (!signatureMatch) {
        return authenticationFailed();
    }

    // 9. Verify the server-side signing configuration.

    if (
        !/^[a-fA-F0-9]{64}$/.test(
            config.erpPushSecret
        )
    ) {
        return serviceUnavailable();
    }

    const clockSkew =
        config.erpPushMaxClockSkewSeconds;

    if (
        !Number.isSafeInteger(clockSkew) ||
        clockSkew < 30 ||
        clockSkew > 600
    ) {
        return serviceUnavailable();
    }

    try {

        // 10. Decode the supplied HMAC signature.

        const suppliedSignature = Buffer.from(
            signatureMatch[1],
            'hex'
        );

        // 11. Calculate the expected HMAC signature.

        const expectedSignature =
            createExpectedSignature(
                timestampHeader,
                eventId,
                rawBody
            );

        // 12. Verify both signature lengths.

        if (
            suppliedSignature.length !== 32 ||
            expectedSignature.length !== 32
        ) {
            return authenticationFailed();
        }

        // 13. Compare signatures in constant time.

        const validSignature = timingSafeEqual(
            suppliedSignature,
            expectedSignature
        );

        if (!validSignature) {
            return authenticationFailed();
        }

        // 14. Return verified event metadata only.
        //
        // Persistent duplicate-event protection
        // is handled by push-events.ts.

        return {
            authenticated: true,

            eventId,

            timestamp
        };

    } catch {

        // Never log:
        // - ERP signing secret
        // - HMAC signatures
        // - Raw request bodies
        // - Parent or student information
        // - VAPID credentials

        console.error(
            'ERP request authentication encountered an internal error.'
        );

        return serviceUnavailable();
    }
}
