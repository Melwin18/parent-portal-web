import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({

    // Data source
    DATA_MODE: {},
    JSON_PATH: {},

    // College API
    COLLEGE_API_URL: {},
    COLLEGE_API_KEY: {},

    // HTTP and HTTPS connection
    ERP_ALLOW_HTTP: {},
    PORTAL_ALLOW_HTTP: {},

    // ERP mock configuration
    ERP_MOCK_ENABLED: {},

    // SMS and OTP
    SMS_API_URL: {},
    SMS_API_KEY: {},

    // Authentication and session
    DEMO_MODE: {},
    SESSION_SECRET: {},
    AUTH_MODE: {},

    // ERP OTP verification
    ERP_VERIFY_OTP_PATH: {},
    ERP_AUTH_TIMEOUT_MS: {},

    // Web Push notifications
    PUSH_ENABLED: {},
    VAPID_SUBJECT: {},
    VAPID_PUBLIC_KEY: {},
    VAPID_PRIVATE_KEY: {},

    // College ERP notification publishing
    ERP_PUSH_ENABLED: {},
    ERP_PUSH_SECRET: {},
    ERP_PUSH_MAX_CLOCK_SKEW_SECONDS: {}

});