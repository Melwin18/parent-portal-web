
import {
    randomInt,
    createHmac,
    timingSafeEqual
} from 'node:crypto';

import { dev } from '$app/env';
import { config } from './config';
import { getParentByMobile } from './data';
import { normalizeMobile } from '../utils.ts';
export { normalizeMobile } from '../utils.ts';
import { requestParentLogin, verifyParentOtp, erpParentKey } from './erp/auth.ts';
import { ErpError, type VerifiedErpIdentity } from './erp/types.ts';

const OTP_EXPIRY = 5 * 60 * 1000;
const RESEND_DELAY = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_PENDING_OTPS = 1000;

interface OtpRecord {
    parentId: string | null;
    hash: string;
    expiresAt: number;
    requestedAt: number;
    attempts: number;
}

const otpStore = new Map<string, OtpRecord>();

// Store an OTP hash instead of the original OTP
function hashOtp(mobile: string, otp: string): string {
    if (config.sessionSecret.length < 32) {
        throw new ErpError('configuration');
    }

    return createHmac('sha256', config.sessionSecret)
        .update(`${mobile}:${otp}`)
        .digest('hex');
}

// Remove expired OTP records
function removeExpiredOtps(): void {
    const now = Date.now();

    for (const [mobile, record] of otpStore) {
        if (record.expiresAt <= now) {
            otpStore.delete(mobile);
        }
    }
}

// Request a new OTP
export async function requestOtp(input: string): Promise<void> {
    const mobile = normalizeMobile(input);
    if (config.authMode === 'erp') {
        await requestParentLogin(mobile);
        return;
    }
    if (config.authMode !== 'demo') throw new ErpError('configuration');
    const now = Date.now();

    removeExpiredOtps();

    // Real SMS integration will be added later
    if (!dev || !config.demoMode || config.dataMode !== 'json') {
        throw new ErpError('configuration');
    }

    const existing = otpStore.get(mobile);

    if (existing && now - existing.requestedAt < RESEND_DELAY) {
        throw new ErpError('http', 429);
    }

    if (!existing && otpStore.size >= MAX_PENDING_OTPS) {
        throw new ErpError('http', 429);
    }

    const parent = await getParentByMobile(mobile);

    // Fixed OTP is restricted to local demo development
    const otp = mobile === '+919000000001'
        ? '123456'
        : randomInt(100000, 1000000).toString();

    otpStore.set(mobile, {
        parentId: parent?.id ?? null,
        hash: hashOtp(mobile, otp),
        expiresAt: now + OTP_EXPIRY,
        requestedAt: now,
        attempts: 0
    });
}

// Verify the submitted OTP
export function verifyOtp(
    input: string,
    otp: string
): string | null {
    if (config.authMode !== 'demo' || !dev || !config.demoMode || config.dataMode !== 'json') return null;
    const mobile = normalizeMobile(input);

    if (!/^\d{6}$/.test(otp)) {
        return null;
    }

    const record = otpStore.get(mobile);

    if (!record) {
        return null;
    }

    if (Date.now() >= record.expiresAt) {
        otpStore.delete(mobile);
        return null;
    }

    if (record.attempts >= MAX_ATTEMPTS) {
        return null;
    }

    record.attempts += 1;

    const submittedHash = Buffer.from(
        hashOtp(mobile, otp),
        'hex'
    );

    const storedHash = Buffer.from(record.hash, 'hex');

    const valid = timingSafeEqual(
        submittedHash,
        storedHash
    );

    if (!valid || !record.parentId) {
        return null;
    }

    // OTP can only be used once
    otpStore.delete(mobile);

    return record.parentId;
}

export async function authenticateParent(input: string, otp: string): Promise<{
    parentId: string;
    erpIdentity?: VerifiedErpIdentity;
} | null> {
    if (config.authMode === 'erp') {
        const erpIdentity = await verifyParentOtp(input, otp);
        return { parentId: erpParentKey(erpIdentity), erpIdentity };
    }
    if (config.authMode !== 'demo') throw new ErpError('configuration');
    const parentId = verifyOtp(input, otp);
    return parentId ? { parentId } : null;
}
