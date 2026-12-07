import { dev } from '$app/env';
import type { RequestHandler } from './$types';

import {
    isLanguage,
    LANGUAGE_COOKIE
} from '../../lib/i18n/settings';

export const POST: RequestHandler = async ({
    request,
    cookies,
    url
}) => {
    const origin = request.headers.get('origin');

    if (origin !== url.origin) {
        return new Response('Forbidden', {
            status: 403
        });
    }

    let formData: FormData;

    try {
        formData = await request.formData();
    } catch {
        return new Response('Invalid request', {
            status: 400
        });
    }

    const language = formData.get('language');

    if (!isLanguage(language)) {
        return new Response('Unsupported language', {
            status: 400
        });
    }

    cookies.set(LANGUAGE_COOKIE, language, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: !dev,
        maxAge: 365 * 24 * 60 * 60
    });

    return new Response(null, {
        status: 204,
        headers: {
            'Cache-Control': 'no-store'
        }
    });
};