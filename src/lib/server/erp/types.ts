import { z } from 'zod';

export type ErpErrorCode =
    | 'configuration' | 'contract_pending' | 'unauthenticated'
    | 'invalid_input' | 'identity_mismatch'
    | 'https_required'
    | 'timeout' | 'network' | 'http' | 'invalid_json' | 'erp_failure';

// Messages never contain ERP bodies, URLs, tokens, OTPs, or personal data.
export class ErpError extends Error {
    readonly code: ErpErrorCode;
    readonly status?: number;

    constructor(code: ErpErrorCode, status?: number) {
        super(`ERP request failed: ${code}.`);
        this.name = 'ErpError';
        this.code = code;
        this.status = status;
    }
}

/*export interface ErpClientOptions {
    baseUrl: string;
    timeoutMs: number;
    fetch?: typeof fetch;
    verifyOtpPath?: string;
}*/
export interface ErpClientOptions {
    baseUrl: string;
    timeoutMs: number;
    allowHttp?: boolean;
    fetch?: typeof fetch;
    verifyOtpPath?: string;
}   

export type ErpRequest = {
    path: string;
    bearerToken?: string;
    query?: Record<string, string>;
} & (
    | { method: 'GET'; body?: never; encoding?: never }
    | { method: 'POST'; body?: never; encoding?: never }
    | { method: 'POST'; body: Record<string, string>; encoding: 'json' | 'form' }
);

// Sending an OTP does not authenticate the parent. No devOtp is retained.
export interface OtpSentResult {
    success: true;
}

// Validate only the recovered envelope. JWT claims are not authorization evidence.
export const ErpVerifyOtpResponseSchema = z.object({
    success: z.literal(true),
    message: z.string(),
    tokenType: z.literal('Bearer'),
    token: z.string().max(16384).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
        .refine(token => !/\s/.test(token)),
    expiresIn: z.number().int().positive(),
    data: z.object({
        studentid: z.number().int().nonnegative(),
        officeid: z.number().int().nonnegative(),
        studentname: z.string().min(1),
        registerno: z.string().min(1),
        parentmobilenumber: z.string().min(1).max(20)
    })
});

export type ErpVerifyOtpResponse = z.infer<typeof ErpVerifyOtpResponseSchema>;

// Server-only credentials, never page data or cookie contents.
export interface VerifiedErpIdentity {
    readonly parentMobileNumber: string;
    readonly accessToken: string;
    readonly tokenExpiresAt: number;
}
