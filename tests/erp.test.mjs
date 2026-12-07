import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { requestErp } from '../src/lib/server/erp/client.ts';
import { parseOtpSentResponse, requestParentLogin, verifyParentOtp } from '../src/lib/server/erp/auth.ts';
import { mapLinkedStudents } from '../src/lib/server/erp/mapper.ts';

// Test-only configuration: never load private env or actual credentials.
const testConfig = globalThis.__erpTestConfig = {
    authMode: 'demo', demoMode: true, dataMode: 'json', jsonPath: 'data/demo.json',
    sessionSecret: 'synthetic-test-secret-with-at-least-32-characters',
    collegeApiUrl: 'https://erp.example.test/portalapi/api/v1/',
    erpAuthTimeoutMs: 1000, erpVerifyOtpPath: 'auth/verifyOtp.jsp'
};
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === '$app/env') {
            return { url: 'data:text/javascript,export const dev = true;', shortCircuit: true };
        }
        if (context.parentURL?.includes('/src/') && /(?:^|\/)config(?:\.ts)?$/.test(specifier)) {
            return { url: 'data:text/javascript,export const config = globalThis.__erpTestConfig;', shortCircuit: true };
        }
        if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
            const candidate = new URL(specifier + '.ts', context.parentURL);
            if (existsSync(candidate)) return nextResolve(candidate.href, context);
        }
        return nextResolve(specifier, context);
    }
});
const {
    createSession, getSession, getErpSessionIdentity, setSelectedStudent,
    deleteSession, startSession, endSession, SESSION_COOKIE
} = await import('../src/lib/server/session.ts');
const { getParentLinkedStudents } = await import('../src/lib/server/erp/students.ts');

// Every request uses injected fetch; accidental global network calls fail closed.
globalThis.fetch = async () => { throw new Error('Network prohibited in ERP tests'); };
const request = { path: 'auth/login.jsp', method: 'GET' };
const options = (fetch, overrides = {}) => ({
    baseUrl: 'https://erp.example.test/portalapi/api/v1/', timeoutMs: 1000,
    fetch, ...overrides
});
const json = (body) => Response.json(body);
const code = (expected) => (error) => {
    assert.equal(error.code, expected);
    assert.equal(error.message, `ERP request failed: ${expected}.`);
    assert.equal(error.cause, undefined);
    return true;
};

test('GET uses query, bearer, Accept, no body, no cache, and no redirects', async () => {
    const result = await requestErp({
        path: 'studentInfo/getParentLinkedStudents.jsp', method: 'GET',
        query: { parentmobilenumber: '+910000000000' }, bearerToken: 'synthetic-token'
    }, options(async (url, init) => {
        assert.equal(url.pathname, '/portalapi/api/v1/studentInfo/getParentLinkedStudents.jsp');
        assert.equal(url.searchParams.get('parentmobilenumber'), '+910000000000');
        assert.equal(init.headers.get('Authorization'), 'Bearer synthetic-token');
        assert.equal(init.headers.get('Accept'), 'application/json');
        assert.equal(init.body, undefined);
        assert.equal(init.method, 'GET');
        assert.equal(init.cache, 'no-store');
        assert.equal(init.redirect, 'error');
        return json({ success: true });
    }));
    assert.deepEqual(result, { success: true });
});

for (const encoding of ['form', 'json']) {
    test(`POST supports explicit ${encoding} encoding without assuming login contract`, async () => {
        await requestErp({
            path: 'auth/login.jsp', method: 'POST', encoding,
            body: { parentMobileNumber: '+910000000000' }
        }, options(async (_url, init) => {
            assert.equal(init.method, 'POST');
            assert.equal(init.headers.has('Authorization'), false);
            if (encoding === 'form') {
                assert.equal(init.headers.get('Content-Type'), 'application/x-www-form-urlencoded');
                assert.equal(new URLSearchParams(init.body).get('parentMobileNumber'), '+910000000000');
            } else {
                assert.equal(init.headers.get('Content-Type'), 'application/json');
                assert.deepEqual(JSON.parse(init.body), { parentMobileNumber: '+910000000000' });
            }
            return json({ success: true });
        }));
    });
}

test('unsafe URLs, paths, and invalid timeouts are rejected before fetch', async () => {
    let calls = 0;
    const mock = async () => { calls++; return json({}); };
    for (const baseUrl of ['http://erp.example.test/', 'https://user:secret@erp.example.test/', 'invalid']) {
        await assert.rejects(requestErp(request, options(mock, { baseUrl })), code(baseUrl.startsWith('http:') ? 'https_required' : 'configuration'));
    }
    for (const path of ['https://elsewhere.test/login.jsp', '../login.jsp', '/login.jsp']) {
        await assert.rejects(requestErp({ ...request, path }, options(mock)), code('configuration'));
    }
    for (const timeoutMs of [0, -1, NaN, 1.5, 60001]) {
        await assert.rejects(requestErp(request, options(mock, { timeoutMs })), code('configuration'));
    }
    assert.equal(calls, 0);
});

for (const status of [302, 401, 403, 429, 500]) {
    test(`HTTP ${status} is rejected without exposing body`, async () => {
        await assert.rejects(requestErp(request, options(async () => new Response('private body', { status }))),
            (error) => { code('http')(error); assert.equal(error.status, status); return true; });
    });
}

test('invalid content type, malformed and empty JSON are rejected', async () => {
    for (const response of [
        new Response('<html>private</html>'),
        new Response('{private', { headers: { 'Content-Type': 'application/json' } }),
        new Response('', { headers: { 'Content-Type': 'application/json' } })
    ]) {
        await assert.rejects(requestErp(request, options(async () => response)), code('invalid_json'));
    }
});

test('ERP false or malformed success flags fail', async () => {
    for (const success of [false, 'true', 1, null]) {
        await assert.rejects(requestErp(request, options(async () => json({ success, devOtp: 'secret' }))), code('erp_failure'));
    }
});

test('network errors are sanitized', async () => {
    await assert.rejects(requestErp(request, options(async () => { throw new Error('private URL and token'); })), code('network'));
});

test('timeout aborts the request', async () => {
    await assert.rejects(requestErp(request, options((_url, init) => new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }), { timeoutMs: 10 })), code('timeout'));
});

test('timeout remains active while reading JSON', async () => {
    await assert.rejects(requestErp(request, options(async (_url, init) => new Response(new ReadableStream({
        start(controller) {
            init.signal.addEventListener('abort', () => controller.error(new Error('aborted')), { once: true });
        }
    }), { headers: { 'Content-Type': 'application/json' } }), { timeoutMs: 10 })), code('timeout'));
});

test('login parser returns only OTP-sent status and discards secret fields', () => {
    assert.deepEqual(parseOtpSentResponse({
        success: true, mobileNumber: 'XXXXXX0000', message: 'OTP sent successfully.',
        devOtp: 'synthetic-secret', token: 'synthetic-token'
    }), { success: true });
    for (const payload of [null, [], {}, { success: true }, { success: false }]) {
        assert.throws(() => parseOtpSentResponse(payload), code('invalid_json'));
    }
});

test('demo configuration blocks ERP auth and student mapping remains unconfirmed', async () => {
    await assert.rejects(requestParentLogin('+919000000001'), code('configuration'));
    await assert.rejects(verifyParentOtp('+919000000001', '12345'), code('configuration'));
    await assert.rejects(requestErp(request), code('configuration'));
    await assert.rejects(requestErp(request, options(undefined)), code('configuration'));
    await assert.rejects(getParentLinkedStudents(null), code('unauthenticated'));
    await assert.rejects(getParentLinkedStudents('forged-session'), code('unauthenticated'));
    const demo = createSession('demo-parent');
    await assert.rejects(getParentLinkedStudents(demo), code('unauthenticated'));
    deleteSession(demo);
    assert.throws(() => mapLinkedStudents({}), code('contract_pending'));
});

const mobileA = '+919000000001';
const mobileB = '+919000000002';
const syntheticJwt = (id) => [
    { alg: 'HS256', typ: 'JWT' }, { sub: id, role: 'STUDENT' }
].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.syntheticSignature';
const verifiedResponse = (mobile = mobileA, overrides = {}) => ({
    success: true, message: 'Login successful.', tokenType: 'Bearer',
    token: syntheticJwt(mobile), expiresIn: 900,
    data: {
        studentid: 0, officeid: 0, studentname: 'Synthetic student',
        registerno: 'TEST-ONLY', parentmobilenumber: mobile
    }, ...overrides
});
function cookieJar() {
    const values = new Map();
    const writes = [];
    return {
        writes,
        get: name => values.get(name),
        set(name, value, settings) { values.set(name, value); writes.push({ name, value, settings }); },
        delete(name) { values.delete(name); }
    };
}
async function authenticate(cookies, parentId, mobile, response, extraOptions = {}) {
    const identity = await verifyParentOtp(mobile, '12345', options(async () => json(response), extraOptions));
    startSession(cookies, parentId, identity);
    return cookies.get(SESSION_COOKIE);
}

test('confirmed login uses POST query parameters, empty body and no auth, discarding devOtp', async () => {
    const result = await requestParentLogin('9000000001', options(async (url, init) => {
        assert.equal(url.pathname, '/portalapi/api/v1/auth/login.jsp');
        assert.equal(url.searchParams.get('parentMobileNumber'), mobileA);
        assert.equal(init.method, 'POST');
        assert.equal(init.body, undefined);
        assert.equal(init.headers.has('Authorization'), false);
        assert.equal(init.headers.has('Content-Type'), false);
        assert.equal(init.credentials, 'omit');
        return json({ success: true, mobileNumber: mobileA, message: 'Sent', devOtp: 'do-not-retain' });
    }));
    assert.deepEqual(result, { success: true });
});

test('successful verification accepts leading JSP blank lines and validates the recovered envelope', async (t) => {
    const now = 1800000000000;
    t.mock.method(Date, 'now', () => now);
    const result = await verifyParentOtp(mobileA, '01234', options(async (url, init) => {
        assert.equal(url.pathname, '/portalapi/api/v1/auth/verifyOtp.jsp');
        assert.deepEqual([...url.searchParams], [['parentMobileNumber', mobileA], ['otp', '01234']]);
        assert.equal(init.method, 'POST');
        assert.equal(init.body, undefined);
        assert.equal(init.headers.has('Authorization'), false);
        assert.equal(init.headers.has('Content-Type'), false);
        assert.equal(init.cache, 'no-store');
        assert.equal(init.redirect, 'error');
        assert.equal(init.credentials, 'omit');
        return new Response('\r\n\r\n  ' + JSON.stringify(verifiedResponse('9000000001')) + '\n', {
            headers: { 'Content-Type': 'application/json; charset=UTF-8' }
        });
    }));
    assert.deepEqual(result, {
        parentMobileNumber: mobileA, accessToken: syntheticJwt('9000000001'),
        tokenExpiresAt: now + 900000
    });
    assert.equal(Object.isFrozen(result), true);
});

test('verification honors a configured relative endpoint while rejecting unsafe paths', async () => {
    await verifyParentOtp(mobileA, '12345', options(async (url) => {
        assert.equal(url.pathname, '/portalapi/api/v1/confirmed/verifyOtp.jsp');
        return json(verifiedResponse());
    }, { verifyOtpPath: 'confirmed/verifyOtp.jsp' }));
    await assert.rejects(verifyParentOtp(mobileA, '12345', options(async () => {
        assert.fail('Unsafe path must not fetch');
    }, { verifyOtpPath: 'https://elsewhere.test/verifyOtp.jsp' })), code('configuration'));
});

test('invalid mobile numbers and OTP inputs are rejected before network or session creation', async () => {
    const mock = options(async () => assert.fail('Invalid input must not fetch'));
    for (const mobile of ['', '+910000000000', '900000000', '9000000001&otp=123456', null, 9000000001]) {
        await assert.rejects(requestParentLogin(mobile, mock), code('invalid_input'));
        await assert.rejects(verifyParentOtp(mobile, '12345', mock), code('invalid_input'));
    }
    for (const otp of ['', '1234', '123456', '12a45', ' 12345', '12345\n', null, 12345]) {
        await assert.rejects(verifyParentOtp(mobileA, otp, mock), code('invalid_input'));
    }
});

test('rejected OTP never creates or replaces an authenticated session', async () => {
    const cookies = cookieJar();
    startSession(cookies, 'existing-demo-parent');
    const previous = cookies.get(SESSION_COOKIE);
    await assert.rejects(authenticate(cookies, 'parent-a', mobileA, {
        success: false, message: 'private upstream detail', devOtp: 'private OTP'
    }), code('erp_failure'));
    assert.equal(cookies.get(SESSION_COOKIE), previous);
    assert.equal(cookies.writes.length, 1);
    assert.equal(getSession(previous).parentId, 'existing-demo-parent');
    endSession(cookies);
});

test('missing token and malformed verification fields cannot start a session', async () => {
    const invalidPayloads = [
        null, [], {}, ...[undefined, '', 'not-a-jwt', 'a.b.', 'a.b.c\r\nHeader: injected'].map(token => verifiedResponse(mobileA, { token })),
        verifiedResponse(mobileA, { tokenType: 'Basic' }),
        verifiedResponse(mobileA, { success: 'true' }),
        ...[undefined, 0, -1, 1.5, '900', Number.MAX_SAFE_INTEGER].map(expiresIn => verifiedResponse(mobileA, { expiresIn })),
        verifiedResponse(mobileA, { message: null }),
        verifiedResponse(mobileA, { data: null }),
        ...[
            { studentid: '0' }, { officeid: -1 }, { studentname: null },
            { registerno: null }, { parentmobilenumber: 'masked-number' }
        ].map(fields => verifiedResponse(mobileA, { data: { ...verifiedResponse().data, ...fields } }))
    ];
    for (const payload of invalidPayloads) {
        const cookies = cookieJar();
        await assert.rejects(authenticate(cookies, 'parent-a', mobileA, payload),
            code(payload?.success === 'true' ? 'erp_failure' : 'invalid_json'));
        assert.equal(cookies.writes.length, 0);
        assert.equal(cookies.get(SESSION_COOKIE), undefined);
    }
});

test('malformed JSP verification JSON is sanitized and cannot start a session', async () => {
    for (const body of ['\r\n{private-token', '\n\n', '<html>private</html>{"success":true}']) {
        await assert.rejects(verifyParentOtp(mobileA, '12345', options(async () => new Response(body, {
            headers: { 'Content-Type': 'application/json' }
        }))), code('invalid_json'));
    }
});

test('returned mobile must match the verified parent, including normalized representation', async () => {
    const cookies = cookieJar();
    await assert.rejects(authenticate(cookies, 'parent-a', mobileA, verifiedResponse(mobileB)), code('identity_mismatch'));
    assert.equal(cookies.writes.length, 0);
    const identity = await verifyParentOtp('90000-00001', '12345', options(async () => json(verifiedResponse(mobileA))));
    assert.equal(identity.parentMobileNumber, mobileA);
});

test('ERP cookie is opaque and secure; credentials never appear in public session data', async (t) => {
    const now = 1800000000000;
    t.mock.method(Date, 'now', () => now);
    const cookies = cookieJar();
    const token = await authenticate(cookies, 'existing-parent-key', mobileA, verifiedResponse());
    assert.match(token, /^[a-f0-9]{64}$/);
    assert.notEqual(token, verifiedResponse().token);
    assert.deepEqual(cookies.writes[0].settings, {
        path: '/', httpOnly: true, sameSite: 'lax', secure: true, maxAge: 900
    });
    assert.deepEqual(getSession(token), {
        authMode: 'erp', parentId: 'existing-parent-key', studentId: null, expiresAt: now + 900000
    });
    assert.equal(getErpSessionIdentity(token).accessToken, verifiedResponse().token);
    endSession(cookies);
    assert.equal(getSession(token), null);
    assert.equal(getErpSessionIdentity(token), null);
});

test('expiry follows expiresIn exactly; expired ERP sessions require reauthentication without fetch', async (t) => {
    let now = 1800000000000;
    t.mock.method(Date, 'now', () => now);
    const cookies = cookieJar();
    const token = await authenticate(cookies, 'parent-a', mobileA, verifiedResponse(mobileA, { expiresIn: 60 }));
    assert.equal(cookies.writes[0].settings.maxAge, 60);
    assert.equal(getSession(token).expiresAt, now + 60000);
    now += 59999;
    assert.notEqual(getSession(token), null);
    now += 1;
    assert.equal(getSession(token), null);
    assert.equal(getErpSessionIdentity(token), null);
    await assert.rejects(getParentLinkedStudents(token, options(async () => assert.fail('Expired token must not fetch'))), code('unauthenticated'));
});

test('verification latency never extends the lifetime and cannot store an already expired token', async (t) => {
    let now = 1800000000000;
    t.mock.method(Date, 'now', () => now);
    const response = verifiedResponse(mobileA, { expiresIn: 1 });
    await assert.rejects(verifyParentOtp(mobileA, '12345', options(async () => {
        now += 1000;
        return json(response);
    })), code('unauthenticated'));
    const identity = await verifyParentOtp(mobileA, '12345', options(async () => json(response)));
    now += 1000;
    const cookies = cookieJar();
    assert.throws(() => startSession(cookies, 'parent-a', identity), code('unauthenticated'));
    assert.equal(cookies.writes.length, 0);
});

test('simultaneous parents use isolated server session JWTs and mobile numbers for linked students', async () => {
    const cookiesA = cookieJar();
    const cookiesB = cookieJar();
    const [tokenA, tokenB] = await Promise.all([
        authenticate(cookiesA, 'parent-a', mobileA, verifiedResponse()),
        authenticate(cookiesB, 'parent-b', mobileB, verifiedResponse(mobileB))
    ]);
    assert.notEqual(tokenA, tokenB);
    const copy = getErpSessionIdentity(tokenA);
    copy.parentMobileNumber = mobileB;
    copy.accessToken = verifiedResponse(mobileB).token;
    const view = getSession(tokenA);
    view.parentId = 'parent-b';
    assert.equal(getSession(tokenA).parentId, 'parent-a');
    assert.equal(setSelectedStudent(tokenA, 'existing-demo-selection'), true);
    assert.equal(getSession(tokenB).studentId, null);
    await Promise.all([[tokenA, mobileA], [tokenB, mobileB]].map(async ([token, mobile]) => {
        await assert.rejects(getParentLinkedStudents(token, options(async (url, init) => {
            assert.equal(url.pathname, '/portalapi/api/v1/studentInfo/getParentLinkedStudents.jsp');
            assert.deepEqual([...url.searchParams], [['parentmobilenumber', mobile]]);
            assert.equal(init.method, 'GET');
            assert.equal(init.body, undefined);
            assert.equal(init.headers.get('Authorization'), `Bearer ${verifiedResponse(mobile).token}`);
            // Deliberately no invented linked-student schema, even with STUDENT JWTs.
            return json({});
        })), code('contract_pending'));
    }));
    await assert.rejects(getParentLinkedStudents(tokenA), code('contract_pending'));
    endSession(cookiesA);
    assert.equal(getErpSessionIdentity(tokenA), null);
    assert.notEqual(getErpSessionIdentity(tokenB), null);
    endSession(cookiesB);
});

test('reauthentication rotates the opaque session and replaces the previous JWT', async () => {
    const cookies = cookieJar();
    const oldToken = await authenticate(cookies, 'parent-a', mobileA, verifiedResponse());
    const newJwt = syntheticJwt('renewed-by-otp');
    const newToken = await authenticate(cookies, 'parent-a', mobileA, verifiedResponse(mobileA, { token: newJwt }));
    assert.notEqual(newToken, oldToken);
    assert.equal(getErpSessionIdentity(oldToken), null);
    await assert.rejects(getParentLinkedStudents(newToken, options(async (_url, init) => {
        assert.equal(init.headers.get('Authorization'), `Bearer ${newJwt}`);
        return json({});
    })), code('contract_pending'));
    endSession(cookies);
});

test('linked-student 401 invalidates only that session; 403 never grants access or retries', async () => {
    const cookiesA = cookieJar();
    const cookiesB = cookieJar();
    const tokenA = await authenticate(cookiesA, 'parent-a', mobileA, verifiedResponse());
    const tokenB = await authenticate(cookiesB, 'parent-b', mobileB, verifiedResponse(mobileB));
    await assert.rejects(getParentLinkedStudents(tokenA, options(async () => new Response(null, { status: 401 }))), code('unauthenticated'));
    assert.equal(getSession(tokenA), null);
    assert.notEqual(getSession(tokenB), null);
    let calls = 0;
    await assert.rejects(getParentLinkedStudents(tokenB, options(async () => {
        calls++;
        return new Response(null, { status: 403 });
    })), error => { code('http')(error); assert.equal(error.status, 403); return true; });
    assert.equal(calls, 1);
    assert.notEqual(getSession(tokenB), null);
    endSession(cookiesB);
});

test('linked-student requests recheck expiration and logout after the response', async (t) => {
    let now = 1800000000000;
    t.mock.method(Date, 'now', () => now);
    for (const invalidate of ['expiry', 'logout']) {
        const cookies = cookieJar();
        const token = await authenticate(cookies, 'parent-a', mobileA, verifiedResponse());
        await assert.rejects(getParentLinkedStudents(token, options(async () => {
            if (invalidate === 'expiry') now += 900000;
            else endSession(cookies);
            return json({});
        })), code('unauthenticated'));
    }
});

test('existing demo session keys, duration, selection and logout are preserved', (t) => {
    const now = 1800000000000;
    t.mock.method(Date, 'now', () => now);
    const cookies = cookieJar();
    startSession(cookies, 'original-parent-key');
    const token = cookies.get(SESSION_COOKIE);
    assert.deepEqual(getSession(token), {
        parentId: 'original-parent-key', studentId: null, expiresAt: now + 8 * 60 * 60 * 1000
    });
    assert.equal(cookies.writes[0].settings.maxAge, 8 * 60 * 60);
    assert.equal(cookies.writes[0].settings.secure, false);
    assert.equal(getErpSessionIdentity(token), null);
    assert.equal(setSelectedStudent(token, 'original-student-key'), true);
    assert.equal(getSession(token).studentId, 'original-student-key');
    endSession(cookies);
    assert.equal(getSession(token), null);
});


const loginRoute = await import('../src/routes/login/+page.server.ts');
const childrenRoute = await import('../src/routes/children/+page.server.ts');
const { requireStudent } = await import('../src/lib/server/authorization.ts');
const { handle } = await import('../src/hooks.server.ts');
const { erpParentKey, erpDiagnostic } = await import('../src/lib/server/erp/auth.ts');
const { ErpError } = await import('../src/lib/server/erp/types.ts');

function configure(t, changes) {
    const previous = { ...testConfig };
    Object.assign(testConfig, changes);
    t.after(() => Object.assign(testConfig, previous));
}
function loginEvent(cookies, values = {}, protocol = 'https:') {
    return {
        cookies, locals: { session: null }, url: new URL(`${protocol}//portal.example.test/login`),
        request: new Request(`${protocol}//portal.example.test/login`, {
            method: 'POST', body: new URLSearchParams(values)
        })
    };
}
const redirectTo = location => cause => {
    assert.equal(cause.status, 303);
    assert.equal(cause.location, location);
    return true;
};

test('actual demo login failure is diagnosed when the session secret is too short', async (t) => {
    configure(t, { authMode: 'demo', sessionSecret: '' });
    const result = await loginRoute.actions.sendOtp(loginEvent(cookieJar(), { mobile: '9000000002' }));
    assert.equal(result.status, 503);
    assert.equal(result.data.error, 'Authentication is not configured.');
    const data = loginRoute.load({ locals: { session: null } });
    assert.equal(data.demoMode, true);
    assert.equal(data.otpLength, 6);
});

test('ERP login route uses five digits, never reads demo data, and binds the verified principal', async (t) => {
    configure(t, { authMode: 'erp', jsonPath: 'does-not-exist.json', sessionSecret: '' });
    const cookies = cookieJar();
    const calls = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        calls.push(url.pathname);
        assert.equal(init.method, 'POST');
        assert.equal(init.body, undefined);
        assert.equal(init.headers.has('Authorization'), false);
        assert.equal(url.searchParams.get('parentMobileNumber'), mobileA);
        if (url.pathname.endsWith('/login.jsp')) {
            return json({ success: true, mobileNumber: mobileA, message: 'Sent', devOtp: 'not-returned' });
        }
        assert.equal(url.searchParams.get('otp'), '01234');
        return json(verifiedResponse());
    });
    const data = loginRoute.load({ locals: { session: null } });
    assert.equal(data.demoMode, false);
    assert.equal(data.otpLength, 5);
    const sent = await loginRoute.actions.sendOtp(loginEvent(cookies, { mobile: '9000000001' }));
    assert.deepEqual(sent, { step: 'otp', mobile: mobileA, message: 'OTP requested successfully.' });
    assert.equal(cookies.writes.length, 0);
    const invalid = await loginRoute.actions.verify(loginEvent(cookies, { mobile: mobileA, otp: '123456' }));
    assert.equal(invalid.status, 400);
    assert.equal(calls.length, 1);
    await assert.rejects(loginRoute.actions.verify(loginEvent(cookies, { mobile: mobileA, otp: '01234' })), redirectTo('/children'));
    const token = cookies.get(SESSION_COOKIE);
    assert.equal(getSession(token).parentId, erpParentKey(getErpSessionIdentity(token)));
    assert.equal(getSession(token).authMode, 'erp');
    assert.equal(getSession(token).studentId, null);
    assert.equal(cookies.writes[0].settings.secure, true);
    assert.equal(calls.length, 2);
    const event = loginEvent(cookies);
    event.locals.session = getSession(token);
    assert.deepEqual(await childrenRoute.load(event), { children: [], selectedStudentId: null, erpPending: true });
    const selection = await childrenRoute.actions.select(loginEvent(cookies, { studentId: 'demo-student' }));
    assert.equal(selection.status, 503);
    assert.equal(getSession(token).studentId, null);
    await assert.rejects(requireStudent(event), redirectTo('/children'));
    assert.equal(calls.length, 2, 'Unconfirmed student API must not be called');
    endSession(cookies);
});

test('ERP route rejects insecure upstream and browser URLs before fetching', async (t) => {
    configure(t, { authMode: 'erp', collegeApiUrl: 'http://erp.example.test/' });
    t.mock.method(globalThis, 'fetch', async () => assert.fail('HTTP must not fetch'));
    const cookies = cookieJar();
    const upstream = await loginRoute.actions.sendOtp(loginEvent(cookies, { mobile: mobileA }));
    assert.equal(upstream.status, 503);
    assert.equal(upstream.data.error, 'Secure ERP connectivity is required.');
    const browser = await loginRoute.actions.sendOtp(loginEvent(cookies, { mobile: mobileA }, 'http:'));
    assert.equal(browser.data.error, 'Secure portal access is required.');
    const verification = await loginRoute.actions.verify(loginEvent(cookies, { mobile: mobileA, otp: '12345' }, 'http:'));
    assert.equal(verification.status, 503);
    assert.equal(cookies.writes.length, 0);
});

test('ERP route errors distinguish transport and rejection and never create a session', async (t) => {
    configure(t, { authMode: 'erp' });
    const cookies = cookieJar();
    t.mock.method(globalThis, 'fetch', async () => { throw new Error('private URL, OTP and token'); });
    const network = await loginRoute.actions.sendOtp(loginEvent(cookies, { mobile: mobileA }));
    assert.equal(network.status, 503);
    assert.equal(network.data.error, 'Unable to connect to ERP. Please try again later.');
    for (const payload of [{ success: false, message: 'private details' }, verifiedResponse(mobileB), verifiedResponse(mobileA, { token: '' })]) {
        t.mock.method(globalThis, 'fetch', async () => json(payload));
        const rejected = await loginRoute.actions.verify(loginEvent(cookies, { mobile: mobileA, otp: '12345' }));
        assert.ok([400, 503].includes(rejected.status));
        assert.equal('otp' in rejected.data, false);
        assert.equal('token' in rejected.data, false);
        assert.equal(cookies.writes.length, 0);
    }
    assert.equal(erpDiagnostic(new ErpError('http', 429)).status, 429);
    assert.equal(erpDiagnostic(new ErpError('timeout')).message, 'Unable to connect to ERP. Please try again later.');
});

test('demo route retains its six-digit OTP and existing parent keys', async (t) => {
    configure(t, { authMode: 'demo' });
    const cookies = cookieJar();
    const sent = await loginRoute.actions.sendOtp(loginEvent(cookies, { mobile: '9000000001' }, 'http:'));
    assert.equal(sent.step, 'otp');
    const invalid = await loginRoute.actions.verify(loginEvent(cookies, { mobile: mobileA, otp: '12345' }, 'http:'));
    assert.equal(invalid.status, 400);
    await assert.rejects(loginRoute.actions.verify(loginEvent(cookies, { mobile: mobileA, otp: '123456' }, 'http:')), redirectTo('/children'));
    const session = getSession(cookies.get(SESSION_COOKIE));
    assert.equal(session.authMode, undefined);
    assert.equal(session.parentId.startsWith('erp:'), false);
    assert.equal(getErpSessionIdentity(cookies.get(SESSION_COOKIE)), null);
    endSession(cookies);
});

test('mode changes invalidate stale demo authentication and expired sessions redirect to login', async (t) => {
    const cookies = cookieJar();
    startSession(cookies, 'old-demo-parent');
    const oldToken = cookies.get(SESSION_COOKIE);
    configure(t, { authMode: 'erp' });
    const event = loginEvent(cookies);
    await handle({ event, resolve: async () => new Response('ok') });
    assert.equal(event.locals.session, null);
    assert.equal(getSession(oldToken), null);
    await assert.rejects(childrenRoute.load(event), redirectTo('/login'));
    let now = 1800000000000;
    t.mock.method(Date, 'now', () => now);
    const token = await authenticate(cookies, 'test-parent', mobileA, verifiedResponse(mobileA, { expiresIn: 1 }));
    event.locals.session = getSession(token);
    now += 1000;
    await assert.rejects(childrenRoute.load(event), redirectTo('/login'));
    assert.equal(cookies.get(SESSION_COOKIE), undefined);
});

test('ERP response limits reject oversized advertised and streamed bodies', async () => {
    for (const response of [
        new Response('{}', { headers: { 'content-type': 'application/json', 'content-length': String(1024 * 1024 + 1) } }),
        new Response(' '.repeat(1024 * 1024 + 1), { headers: { 'content-type': 'application/json' } })
    ]) {
        await assert.rejects(requestErp(request, options(async () => response)), code('invalid_json'));
    }
});


test('development ERP transport exercises actual login and isolated synthetic children without network', async (t) => {
    configure(t, { authMode: 'erp', erpMockEnabled: true, jsonPath: 'missing.json' });
    t.after(() => { testConfig.erpMockEnabled = false; });
    t.mock.method(globalThis, 'fetch', async () => assert.fail('Mock must never contact network'));
    const jars = [cookieJar(), cookieJar()];
    for (const [index, mobile] of [mobileA, mobileB].entries()) {
        const cookies = jars[index];
        const sent = await loginRoute.actions.sendOtp(loginEvent(cookies, { mobile }));
        assert.equal(sent.step, 'otp');
        const bad = await loginRoute.actions.verify(loginEvent(cookies, { mobile, otp: '54321' }));
        assert.equal(bad.status, 400);
        assert.equal(cookies.writes.length, 0);
        await assert.rejects(loginRoute.actions.verify(loginEvent(cookies, { mobile, otp: '12345' })), redirectTo('/children'));
        const token = cookies.get(SESSION_COOKIE);
        assert.equal(getErpSessionIdentity(token).parentMobileNumber, mobile);
        assert.equal('accessToken' in getSession(token), false);
        const children = await childrenRoute.load(loginEvent(cookies));
        assert.equal(children.children[0].id, `mock-student-${index + 1}`);
        const replay = await loginRoute.actions.verify(loginEvent(cookies, { mobile, otp: '12345' }));
        assert.equal(replay.status, 400);
    }
    const foreign = await childrenRoute.actions.select(loginEvent(jars[0], { studentId: 'mock-student-2' })).catch(e => e);
    assert.equal(foreign.status, 403);
    for (const jar of jars) endSession(jar);
});
