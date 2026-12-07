
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const webPush = require('web-push') as typeof import('web-push');
import type { PushSubscription } from 'web-push';

import { config } from './config';

// ==========================================
// TYPES
// ==========================================

export type NotificationLanguage = 'en' | 'ta';

export type PushDeliveryResult = {
    status:
        | 'sent'
        | 'expired'
        | 'disabled'
        | 'invalid'
        | 'retry'
        | 'failed';

    statusCode?: number;
};

// ==========================================
// DELIVERY CONFIGURATION
// ==========================================

// Socket inactivity timeout: 10 seconds.
const PUSH_TIMEOUT = 10_000;

// Undelivered notifications expire after 24 hours.
const PUSH_TTL = 24 * 60 * 60;

// ==========================================
// SUBSCRIPTION VALIDATION
// ==========================================

// Allow recognized browser push service providers.
// Prevent requests to arbitrary external or
// internal server addresses.

export function isAllowedPushEndpoint(
    endpoint: string
): boolean {
    try {
        const url = new URL(endpoint);

        if (
            url.protocol !== 'http:' ||
            url.username ||
            url.password ||
            url.hash ||
            url.port
        ) {
            return false;
        }

        const host = url.hostname.toLowerCase();

        return (
            // Chrome and Chromium browsers
            host === 'fcm.googleapis.com' ||
            host === 'android.googleapis.com' ||

            // Firefox
            host === 'updates.push.services.mozilla.com' ||
            host.endsWith('.push.services.mozilla.com') ||

            // Safari and iPhone
            host === 'web.push.apple.com' ||
            host.endsWith('.push.apple.com') ||

            // Microsoft Edge
            host.endsWith('.notify.windows.com')
        );
    } catch {
        return false;
    }
}

// Validate browser subscription encryption keys.

function isValidKey(
    value: unknown,
    expectedLength: number
): boolean {
    if (
        typeof value !== 'string' ||
        value.length > 128 ||
        !/^[A-Za-z0-9_-]+$/.test(value)
    ) {
        return false;
    }

    const decoded = Buffer.from(value, 'base64url');

    return (
        decoded.length === expectedLength &&
        decoded.toString('base64url') === value
    );
}

// Validate subscription data before sending.

export function isValidPushSubscription(
    value: unknown
): value is PushSubscription {
    if (!value || typeof value !== 'object') {
        return false;
    }

    if (
        !('endpoint' in value) ||
        typeof value.endpoint !== 'string' ||
        value.endpoint.length > 4096 ||
        !isAllowedPushEndpoint(value.endpoint)
    ) {
        return false;
    }

    if (
        !('keys' in value) ||
        !value.keys ||
        typeof value.keys !== 'object'
    ) {
        return false;
    }

    const keys = value.keys;

    if (
        !('p256dh' in keys) ||
        !('auth' in keys)
    ) {
        return false;
    }

    return (
        isValidKey(keys.p256dh, 65) &&
        isValidKey(keys.auth, 16) &&
        typeof keys.p256dh === 'string' &&
        Buffer.from(
            keys.p256dh,
            'base64url'
        )[0] === 4
    );
}

// ==========================================
// NOTIFICATION PAYLOAD
// ==========================================

// Only send the selected language.
//
// The service worker creates the generic
// notification title and message.
//
// Never include:
// - Student name
// - Register number
// - Attendance percentage
// - Examination results
// - Fee balances
// - Hostel details
// - Parent mobile number
// - Session token
// - VAPID private key

function createPayload(
    language: NotificationLanguage
): string {
    return JSON.stringify({
        language: language === 'ta' ? 'ta' : 'en'
    });
}

// ==========================================
// ERROR HANDLING
// ==========================================

function getStatusCode(
    cause: unknown
): number | undefined {
    if (
        cause &&
        typeof cause === 'object' &&
        'statusCode' in cause &&
        typeof cause.statusCode === 'number'
    ) {
        return cause.statusCode;
    }

    return undefined;
}

// ==========================================
// SEND PUSH NOTIFICATION
// ==========================================

export async function sendPushNotification(
    subscription: PushSubscription,
    language: NotificationLanguage = 'en'
): Promise<PushDeliveryResult> {

    // Allow the portal to work normally
    // when push notifications are disabled.

    if (!config.pushEnabled) {
        return {
            status: 'disabled'
        };
    }

    // Reject malformed or untrusted subscriptions.

    if (!isValidPushSubscription(subscription)) {
        return {
            status: 'invalid'
        };
    }

    try {
        const response = await webPush.sendNotification(
            subscription,

            createPayload(language),

            {
                vapidDetails: {
                    subject: config.vapidSubject,
                    publicKey: config.vapidPublicKey,
                    privateKey: config.vapidPrivateKey
                },

                TTL: PUSH_TTL,

                timeout: PUSH_TIMEOUT,

                urgency: 'normal',

                contentEncoding: 'aes128gcm'
            }
        );

        return {
            status: 'sent',
            statusCode: response.statusCode
        };

    } catch (cause) {
        const statusCode = getStatusCode(cause);

        // The browser subscription no longer exists.
        // The subscription storage service should
        // remove this record.

        if (statusCode === 404 || statusCode === 410) {
            return {
                status: 'expired',
                statusCode
            };
        }

        // Temporary push service failure.
        // Keep the subscription for a later retry.

        if (
            statusCode === 408 ||
            statusCode === 429 ||
            (
                statusCode !== undefined &&
                statusCode >= 500
            )
        ) {
            return {
                status: 'retry',
                statusCode
            };
        }

        // Network errors and timeouts may not
        // contain an HTTP status code.

        if (statusCode === undefined) {
            console.warn(
                'Web Push request failed without an HTTP response.'
            );

            return {
                status: 'retry'
            };
        }

        // Other failures may require administrator
        // attention, such as invalid VAPID credentials.
        //
        // Do not log the raw error, endpoint,
        // subscription keys or VAPID credentials.

        console.warn(
            `Web Push delivery failed with HTTP ${statusCode}.`
        );

        return {
            status: 'failed',
            statusCode
        };
    }
}
