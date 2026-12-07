// Synthetic in-process transport. This envelope is NOT the real ERP student schema.
import { dev } from '$app/env';
import { randomBytes } from 'node:crypto';
import { StudentSchema, type Student } from '../../models.ts';
import { ErpError, type ErpClientOptions } from './types.ts';

const parents = ['+919000000001', '+919000000002'];
const pending = new Map<string, number>();
const tokens = new Map<string, { mobile: string; expiresAt: number }>();
function requireDevelopment() {
    if (!dev) throw new ErpError('configuration');
}
const mockFetch: typeof fetch = async (input, init) => {
    requireDevelopment();
    const url = new URL(String(input));
    if (url.origin !== 'https://erp-mock.invalid') throw new ErpError('configuration');
    for (const [token, value] of tokens) if (value.expiresAt <= Date.now()) tokens.delete(token);
    const mobile = url.searchParams.get('parentMobileNumber') ?? url.searchParams.get('parentmobilenumber') ?? '';
    if (!parents.includes(mobile)) return Response.json({ success: false });
    if (url.pathname === '/auth/login.jsp' && init?.method === 'POST') {
        pending.set(mobile, Date.now() + 300000);
        return Response.json({ success: true, mobileNumber: mobile, message: 'Synthetic OTP requested' });
    }
    if (url.pathname === '/auth/verifyOtp.jsp' && init?.method === 'POST') {
        if (url.searchParams.get('otp') !== '12345' || (pending.get(mobile) ?? 0) <= Date.now()) {
            return Response.json({ success: false });
        }
        pending.delete(mobile);
        const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
        const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: mobile, exp: Math.floor(Date.now() / 1000) + 900 })}.${randomBytes(32).toString('base64url')}`;
        // JWT-shaped test credential; not a signed ERP JWT and never accepted by ERP.
        tokens.set(token, { mobile, expiresAt: Date.now() + 900000 });
        return Response.json({ success: true, message: 'Synthetic login', tokenType: 'Bearer', token, expiresIn: 900,
            data: { studentid: 0, officeid: 0, studentname: 'Synthetic student', registerno: 'MOCK', parentmobilenumber: mobile } });
    }
    if (url.pathname === '/studentInfo/getParentLinkedStudents.jsp' && init?.method === 'GET') {
        const token = new Headers(init.headers).get('Authorization')?.replace(/^Bearer /, '') ?? '';
        const identity = tokens.get(token);
        if (!identity || identity.expiresAt <= Date.now()) return new Response(null, { status: 401 });
        if (identity.mobile !== mobile) return new Response(null, { status: 403 });
        return Response.json({ syntheticStudents: [{ id: `mock-student-${parents.indexOf(mobile) + 1}`,
            name: 'Synthetic student', registerNumber: 'MOCK-ONLY', department: 'Test department',
            batch: 'Mock batch', semester: 1, profileImage: null }] });
    }
    return new Response(null, { status: 404 });
};
export function mockOptions(): ErpClientOptions {
    requireDevelopment();
    return { baseUrl: 'https://erp-mock.invalid/', timeoutMs: 1000, fetch: mockFetch };
}
export function mockStudents(payload: unknown): Student[] {
    requireDevelopment();
    if (!payload || typeof payload !== 'object' || !('syntheticStudents' in payload)) throw new ErpError('invalid_json');
    const result = StudentSchema.array().safeParse(payload.syntheticStudents);
    if (!result.success) throw new ErpError('invalid_json');
    return result.data;
}
