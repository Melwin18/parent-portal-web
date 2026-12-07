import { normalizeMobile } from '../../utils.ts';
import { createHash } from 'node:crypto';

import {
    requestErp,
    isRecord,
    resolveErpOptions
} from './client.ts';

import {
    ErpError,
    ErpVerifyOtpResponseSchema,
    type ErpClientOptions,
    type OtpSentResult,
    type VerifiedErpIdentity
} from './types.ts';

// ==========================================
// MOBILE NUMBER VALIDATION
// ==========================================

function validateMobile(input: string): string {
    try {
        return normalizeMobile(input);
    } catch {
        throw new ErpError('invalid_input');
    }
}

// ==========================================
// ERP MOBILE NUMBER FORMAT
// ==========================================

// Convert +91XXXXXXXXXX into XXXXXXXXXX.
// Internal mobile number format remains unchanged.

function toErpMobileNumber(input: string): string {
    const mobile = validateMobile(input);

    return mobile.replace(/^\+91/, '');
}

// ==========================================
// VALIDATE OTP REQUEST RESPONSE
// ==========================================

export function parseOtpSentResponse(
    payload: unknown
): OtpSentResult {

    if (
        !isRecord(payload) ||
        payload.success !== true ||
        typeof payload.mobileNumber !== 'string' ||
        typeof payload.message !== 'string'
    ) {
        throw new ErpError('invalid_json');
    }

    // Do not expose development OTP or ERP response details.
    return {
        success: true
    };
}

// ==========================================
// REQUEST PARENT LOGIN OTP
// ==========================================

export async function requestParentLogin(
    input: string,
    options?: ErpClientOptions
): Promise<OtpSentResult> {

    const parentMobileNumber = toErpMobileNumber(input);

    const payload = await requestErp(
        {
            path: 'auth/login.jsp',

            method: 'POST',

            query: {
                parentMobileNumber
            }
        },
        options
    );

    // Requesting an OTP does not authenticate the parent.
    return parseOtpSentResponse(payload);
}

// ==========================================
// VALIDATE OTP VERIFICATION RESPONSE
// ==========================================

export function parseOtpVerificationResponse(
    payload: unknown,
    input: string,
    requestedAt: number
): VerifiedErpIdentity {

    const mobile = validateMobile(input);

    const result =
        ErpVerifyOtpResponseSchema.safeParse(payload);

    // Do not expose sensitive ERP response validation details.
    if (!result.success) {
        throw new ErpError('invalid_json');
    }

    let returnedMobile: string;

    try {
        returnedMobile = normalizeMobile(
            result.data.data.parentmobilenumber
        );
    } catch {
        throw new ErpError('invalid_json');
    }

    // Confirm the authenticated identity matches the login number.
    if (returnedMobile !== mobile) {
        throw new ErpError('identity_mismatch');
    }

    // Calculate token expiry from the request start time.
    const tokenExpiresAt =
        requestedAt + result.data.expiresIn * 1000;

    if (
        !Number.isSafeInteger(requestedAt) ||
        requestedAt > Date.now() ||
        !Number.isSafeInteger(tokenExpiresAt)
    ) {
        throw new ErpError('invalid_json');
    }

    if (tokenExpiresAt <= Date.now()) {
        throw new ErpError('unauthenticated');
    }

    return Object.freeze({
        parentMobileNumber: mobile,

        accessToken: result.data.token,

        tokenExpiresAt
    });
}

// ==========================================
// VERIFY PARENT OTP
// ==========================================

export async function verifyParentOtp(
    input: string,
    otp: string,
    options?: ErpClientOptions
): Promise<VerifiedErpIdentity> {

    // Keep the normalized number for internal identity validation.
    const mobile = validateMobile(input);

    // Send the ten-digit mobile number to ERP.
    const parentMobileNumber = toErpMobileNumber(mobile);

    // ERP uses a five-digit OTP.
    if (
        typeof otp !== 'string' ||
        otp.length !== 5 ||
        !/^\d{5}$/.test(otp)
    ) {
        throw new ErpError('invalid_input');
    }

    const resolved = await resolveErpOptions(options);

    const requestedAt = Date.now();

    const payload = await requestErp(
        {
            path:
                resolved.verifyOtpPath ??
                'auth/verifyOtp.jsp',

            method: 'POST',

            query: {
                parentMobileNumber,
                otp
            }
        },
        resolved
    );

    return parseOtpVerificationResponse(
        payload,
        mobile,
        requestedAt
    );
}

// ==========================================
// GENERATE UNIQUE ERP PARENT KEY
// ==========================================

export function erpParentKey(
    identity: VerifiedErpIdentity
): string {

    const mobile = normalizeMobile(
        identity.parentMobileNumber
    );

    const hash = createHash('sha256')
        .update(mobile)
        .digest('hex');

    return `erp:${hash}`;
}

// ==========================================
// ERP ERROR HANDLING
// ==========================================

export function erpDiagnostic(
    cause: unknown
): {
    status: 400 | 429 | 503;
    message: string;
} {

    if (!(cause instanceof ErpError)) {
        return {
            status: 503,
            message: 'Authentication is not configured.'
        };
    }

    if (cause.code === 'https_required') {
        return {
            status: 503,
            message: 'Secure ERP connectivity is required.'
        };
    }

    if (cause.code === 'configuration') {
        return {
            status: 503,
            message: 'Authentication is not configured.'
        };
    }

    if (cause.status === 429) {
        return {
            status: 429,
            message:
                'Too many OTP requests. Please try again later.'
        };
    }

    if (
        cause.code === 'timeout' ||
        cause.code === 'network'
    ) {
        return {
            status: 503,
            message:
                'Unable to connect to ERP. Please try again later.'
        };
    }

    if (
        cause.code === 'erp_failure' ||
        cause.code === 'identity_mismatch' ||
        cause.code === 'unauthenticated' ||
        cause.status === 401 ||
        cause.status === 403
    ) {
        return {
            status: 400,
            message:
                'ERP authentication failed. Check your details and try again.'
        };
    }

    return {
        status: 503,
        message:
            'ERP authentication is currently unavailable.'
    };
}