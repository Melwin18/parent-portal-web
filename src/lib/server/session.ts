
import { randomBytes, createHash } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { dev } from '$app/env';
import { normalizeMobile } from '../utils.ts';
import { ErpError, ErpVerifyOtpResponseSchema, type VerifiedErpIdentity } from './erp/types.ts';

const SESSION_DURATION = 8 * 60 * 60 * 1000;
const MAX_SESSIONS = 1000;

export const SESSION_COOKIE = 'parent_session';

export interface Session {
    authMode?: 'erp';
    parentId: string;
    studentId: string | null;
    expiresAt: number;
}

interface StoredSession extends Session {
    erpIdentity?: VerifiedErpIdentity;
}

const sessions = new Map<string, StoredSession>();

// Hash the session token before storing it
function hashToken(token: string): string {
    return createHash('sha256')
        .update(token)
        .digest('hex');
}

// Remove expired sessions
function removeExpiredSessions(): void {
    const now = Date.now();

    for (const [key, session] of sessions) {
        if (session.expiresAt <= now) {
            sessions.delete(key);
        }
    }
}

// Create a new session
export function createSession(parentId: string, erpIdentity?: VerifiedErpIdentity): string {
    if (erpIdentity) {
        let mobile: string;
        try {
            mobile = normalizeMobile(erpIdentity.parentMobileNumber);
        } catch {
            throw new ErpError('unauthenticated');
        }
        if (mobile !== erpIdentity.parentMobileNumber ||
            !ErpVerifyOtpResponseSchema.shape.token.safeParse(erpIdentity.accessToken).success ||
            !Number.isSafeInteger(erpIdentity.tokenExpiresAt) ||
            erpIdentity.tokenExpiresAt <= Date.now()) throw new ErpError('unauthenticated');
    }
    removeExpiredSessions();

    if (sessions.size >= MAX_SESSIONS) {
        throw new Error('Session capacity reached.');
    }

    const token = randomBytes(32).toString('hex');

    sessions.set(hashToken(token), {
        parentId,
        studentId: null,
        expiresAt: erpIdentity?.tokenExpiresAt ?? Date.now() + SESSION_DURATION,
        ...(erpIdentity ? { erpIdentity: { ...erpIdentity } } : {})
    });

    return token;
}

// Retrieve and validate an existing session
export function getSession(
    token: string
): Session | null {
    if (!/^[a-f0-9]{64}$/.test(token)) {
        return null;
    }

    const key = hashToken(token);
    const session = sessions.get(key);

    if (!session) {
        return null;
    }

    if (Date.now() >= session.expiresAt) {
        sessions.delete(key);
        return null;
    }

    // Keep ERP credentials out of locals and anything page loaders might serialize.
    return {
        parentId: session.parentId,
        ...(session.erpIdentity ? { authMode: 'erp' as const } : {}),
        studentId: session.studentId,
        expiresAt: session.expiresAt
    };
}

// Resolve credentials only from the opaque cookie and this server-side store.
// A browser-provided mobile, parent ID or JWT cannot substitute for a session.
export function getErpSessionIdentity(token: string): VerifiedErpIdentity | null {
    if (!getSession(token)) return null;
    const identity = sessions.get(hashToken(token))?.erpIdentity;
    return identity ? { ...identity } : null;
}

// Update the selected student
export function setSelectedStudent(
    token: string,
    studentId: string
): boolean {
    const session = getSession(token);

    if (!session) {
        return false;
    }

    sessions.set(hashToken(token), {
        ...sessions.get(hashToken(token))!,
        studentId
    });

    return true;
}

// Delete a session
export function deleteSession(token: string): void {
    sessions.delete(hashToken(token));
}

// Start a new authenticated browser session
export function startSession(
    cookies: Cookies,
    parentId: string,
    erpIdentity?: VerifiedErpIdentity
): void {
    const previousToken = cookies.get(SESSION_COOKIE);
    const token = createSession(parentId, erpIdentity);
    try {
        cookies.set(SESSION_COOKIE, token, {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: erpIdentity ? true : !dev,
            maxAge: erpIdentity
                ? Math.max(0, Math.floor((erpIdentity.tokenExpiresAt - Date.now()) / 1000))
                : SESSION_DURATION / 1000
        });
    } catch {
        deleteSession(token);
        throw new Error('Unable to start session.');
    }
    if (previousToken) deleteSession(previousToken);
}

// End the authenticated browser session
export function endSession(cookies: Cookies): void {
    const token = cookies.get(SESSION_COOKIE);

    if (token) {
        deleteSession(token);
    }

    cookies.delete(SESSION_COOKIE, {
        path: '/'
    });
}
