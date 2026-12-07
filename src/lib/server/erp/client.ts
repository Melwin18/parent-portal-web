import { ErpError, type ErpClientOptions, type ErpRequest } from './types.ts';

const MAX_RESPONSE_BYTES = 1024 * 1024;

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function resolveErpOptions(
    options?: ErpClientOptions
): Promise<ErpClientOptions> {

    if (options) {
        return options;
    }

    const { config } = await import('../config.ts');

    if (config.authMode !== 'erp') {
        throw new ErpError('configuration');
    }

    return {
        baseUrl: config.collegeApiUrl,
        timeoutMs: config.erpAuthTimeoutMs,
        verifyOtpPath: config.erpVerifyOtpPath,
        allowHttp: config.erpAllowHttp
    };
}

// Explicit options allow isolated tests without loading private env or making network calls.
export async function requestErp(
    request: ErpRequest,
    options?: ErpClientOptions
): Promise<unknown> {
    options = await resolveErpOptions(options);
    let url: URL;
    try {
        const base = new URL(options.baseUrl);

        const isHttps = base.protocol === 'https:';

        const isAllowedHttp =base.protocol === 'http:' && options.allowHttp === true;

        if (!isHttps && !isAllowedHttp) {
            throw new ErpError('https_required');
        }
        if (base.username || base.password || base.search || base.hash) {
            throw new Error();
        }
        if (!base.pathname.endsWith('/')) base.pathname += '/';
        if (!/^[a-zA-Z0-9_/-]+\.jsp$/.test(request.path) || request.path.startsWith('/')) {
            throw new Error();
        }
        url = new URL(request.path, base);
        if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw new Error();
    } catch (cause) {
        if (cause instanceof ErpError) throw cause;
        throw new ErpError('configuration');
    }
    if (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs < 1 || options.timeoutMs > 60000) {
        throw new ErpError('configuration');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
        const headers = new Headers({ Accept: 'application/json' });
        if (request.bearerToken !== undefined) {
            if (!request.bearerToken || /\s/.test(request.bearerToken)) throw new ErpError('configuration');
            headers.set('Authorization', `Bearer ${request.bearerToken}`);
        }
        let body: string | undefined;
        for (const [key, value] of Object.entries(request.query ?? {})) url.searchParams.set(key, value);
        if (request.method === 'POST' && request.encoding === 'form') {
            headers.set('Content-Type', 'application/x-www-form-urlencoded');
            body = new URLSearchParams(request.body).toString();
        } else if (request.method === 'POST' && request.encoding === 'json') {
            headers.set('Content-Type', 'application/json');
            body = JSON.stringify(request.body);
        }
        const response = await (options.fetch ?? fetch)(url, {
            method: request.method, headers, body, signal: controller.signal,
            cache: 'no-store', redirect: 'error', credentials: 'omit'
        });
        if (!response.ok) throw new ErpError('http', response.status);
        // ==========================================
        // TEMPORARY LINKED STUDENT API DEBUGGING
        // ==========================================

        if (
            request.path ==='studentInfo/getParentLinkedStudents.jsp') 
            {
                console.log('\n========== ERP STUDENT API ==========');

                console.log('HTTP Status:', response.status);

                console.log('Content-Type:',response.headers.get('content-type')
    );

                console.log('Content-Length:',
                response.headers.get('content-length')
    );

                console.log('=====================================\n');
}
        const mediaType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
        if (mediaType !== 'application/json' && !mediaType?.endsWith('+json')) {
            throw new ErpError('invalid_json');
        }
        let payload: unknown;
        try {
            if (Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES || !response.body) {
                await response.body?.cancel();
                throw new ErpError('invalid_json');
            }
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let content = '';
            let size = 0;
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    size += value.byteLength;
                    if (size > MAX_RESPONSE_BYTES) {
                        await reader.cancel();
                        throw new ErpError('invalid_json');
                    }
                    content += decoder.decode(value, { stream: true });
                }
                content += decoder.decode();
            } finally {
                reader.releaseLock();
            }
            // JSP may emit leading blank lines. Trim whitespace only, never strip
            // arbitrary prefixes or HTML to turn a malformed response into JSON.
            try {
    payload = JSON.parse(content.trim());

    if (
        request.path ===
        'studentInfo/getParentLinkedStudents.jsp'
    ) {
        console.log('[ERP] JSON parsing successful');

        console.log(
            '[ERP] Response type:',
            Array.isArray(payload)
                ? 'Array'
                : typeof payload
        );

        if (isRecord(payload)) {
            console.log(
                '[ERP] Success field:',
                payload.success === true
            );

            console.log(
                '[ERP] Data type:',
                Array.isArray(payload.data)
                    ? 'Array'
                    : typeof payload.data
            );
        }
    }
} catch {
    console.error('[ERP] JSON parsing failed');

    throw new ErpError('invalid_json');
}
        } catch {
            throw new ErpError('invalid_json');
        }
        // Reject explicit ERP failures. Endpoint validators must require their own
        // confirmed success envelope; linked-student success semantics are unknown.
        if (isRecord(payload) && 'success' in payload && payload.success !== true) {
            throw new ErpError('erp_failure');
        }
        return payload;
    } catch (cause) {
        if (controller.signal.aborted) throw new ErpError('timeout');
        if (cause instanceof ErpError) throw cause;
        throw new ErpError('network');
    } finally {
        clearTimeout(timer);
    }
}
