import { dev } from '$app/env';

import {
    DATA_MODE,
    JSON_PATH,

    COLLEGE_API_URL,
    COLLEGE_API_KEY,

    ERP_ALLOW_HTTP,
    PORTAL_ALLOW_HTTP,
    ERP_MOCK_ENABLED,

    SMS_API_URL,
    SMS_API_KEY,

    DEMO_MODE,
    SESSION_SECRET,
    AUTH_MODE,

    ERP_VERIFY_OTP_PATH,
    ERP_AUTH_TIMEOUT_MS,

    PUSH_ENABLED,
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,

    ERP_PUSH_ENABLED,
    ERP_PUSH_SECRET,
    ERP_PUSH_MAX_CLOCK_SKEW_SECONDS

} from '$app/env/private';

// ==========================================
// DATA SOURCE CONFIGURATION
// ==========================================

const dataMode = DATA_MODE || 'json';

if (dataMode !== 'json' && dataMode !== 'api') {
    throw new Error(
        'Invalid DATA_MODE. Use json or api.'
    );
}

// ==========================================
// HTTP AND HTTPS CONFIGURATION
// ==========================================

// HTTP connections are permitted only during development.

const erpAllowHttp =
    dev && ERP_ALLOW_HTTP === 'true';

const portalAllowHttp =
    dev && PORTAL_ALLOW_HTTP === 'true';

// ==========================================
// ERP MOCK CONFIGURATION
// ==========================================

// Mock ERP student data is permitted only during development.

const erpMockEnabled =
    dev && ERP_MOCK_ENABLED === 'true';

// ==========================================
// WEB PUSH CONFIGURATION
// ==========================================

const pushEnabled =
    PUSH_ENABLED === 'true';

const vapidSubject =
    (VAPID_SUBJECT || '').trim();

const vapidPublicKey =
    (VAPID_PUBLIC_KEY || '').trim();

const vapidPrivateKey =
    (VAPID_PRIVATE_KEY || '').trim();

// Validate VAPID credentials only when push is enabled.

if (pushEnabled) {

    if (
        !vapidSubject ||
        !vapidPublicKey ||
        !vapidPrivateKey
    ) {
        throw new Error(
            'Web Push is enabled but VAPID configuration is incomplete.'
        );
    }

    if (
        !vapidSubject.startsWith('mailto:') &&
        !vapidSubject.startsWith('https://')
    ) {
        throw new Error(
            'VAPID_SUBJECT must be a mailto: or HTTPS URI.'
        );
    }

    const base64UrlPattern = /^[A-Za-z0-9_-]+$/;

    if (
        !base64UrlPattern.test(vapidPublicKey) ||
        Buffer.from(vapidPublicKey, 'base64url').length !== 65
    ) {
        throw new Error(
            'Invalid VAPID public key.'
        );
    }

    if (
        !base64UrlPattern.test(vapidPrivateKey) ||
        Buffer.from(vapidPrivateKey, 'base64url').length !== 32
    ) {
        throw new Error(
            'Invalid VAPID private key.'
        );
    }
}

// ==========================================
// COLLEGE ERP PUBLISHING CONFIGURATION
// ==========================================

const erpPushEnabled =
    ERP_PUSH_ENABLED === 'true';

const erpPushSecret =
    (ERP_PUSH_SECRET || '').trim();

const DEFAULT_CLOCK_SKEW_SECONDS = 300;

const MIN_CLOCK_SKEW_SECONDS = 30;

const MAX_CLOCK_SKEW_SECONDS = 600;

const clockSkewValue = (
    ERP_PUSH_MAX_CLOCK_SKEW_SECONDS ||
    String(DEFAULT_CLOCK_SKEW_SECONDS)
).trim();

const parsedClockSkew =
    Number(clockSkewValue);

const validClockSkew =
    /^\d+$/.test(clockSkewValue) &&
    Number.isSafeInteger(parsedClockSkew) &&
    parsedClockSkew >= MIN_CLOCK_SKEW_SECONDS &&
    parsedClockSkew <= MAX_CLOCK_SKEW_SECONDS;

const erpPushMaxClockSkewSeconds = validClockSkew
    ? parsedClockSkew
    : DEFAULT_CLOCK_SKEW_SECONDS;

// ==========================================
// ERP PUBLISHING VALIDATION
// ==========================================

if (erpPushEnabled) {

    // Require a dedicated 256-bit HMAC secret.

    if (!/^[a-fA-F0-9]{64}$/.test(erpPushSecret)) {
        throw new Error(
            'ERP_PUSH_SECRET must contain exactly 64 hexadecimal characters.'
        );
    }

    if (!validClockSkew) {
        throw new Error(
            'ERP_PUSH_MAX_CLOCK_SKEW_SECONDS must be an integer between 30 and 600.'
        );
    }
}

// ==========================================
// SERVER CONFIGURATION
// ==========================================

export const config = {

    // HTTP and HTTPS connection
    erpAllowHttp,

    portalAllowHttp,

    // ERP mock configuration
    erpMockEnabled,

    // ERP authentication
    authMode: (AUTH_MODE || 'demo').trim(),

    erpVerifyOtpPath:
        ERP_VERIFY_OTP_PATH || 'auth/verifyOtp.jsp',

    erpAuthTimeoutMs:
        Number(ERP_AUTH_TIMEOUT_MS || '10000'),

    // Data source
    dataMode,

    jsonPath:
        JSON_PATH || 'data/demo.json',

    // College API
    collegeApiUrl:
        COLLEGE_API_URL || '',

    collegeApiKey:
        COLLEGE_API_KEY || '',

    // SMS service
    smsApiUrl:
        SMS_API_URL || '',

    smsApiKey:
        SMS_API_KEY || '',

    // Authentication and session
    demoMode:
        DEMO_MODE === 'true',

    sessionSecret:
        SESSION_SECRET || '',

    // Web Push notifications
    pushEnabled,

    vapidSubject,

    vapidPublicKey,

    vapidPrivateKey,

    // College ERP notification publishing
    erpPushEnabled,

    erpPushSecret,

    erpPushMaxClockSkewSeconds

};