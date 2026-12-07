import type { Handle } from '@sveltejs/kit/hooks';

import {
    getSession,
    SESSION_COOKIE
} from './lib/server/session';
import { config } from './lib/server/config';
import { endSession } from './lib/server/session';

export const handle: Handle = async ({ event, resolve }) => {
    const token = event.cookies.get(SESSION_COOKIE);

    event.locals.session = token
        ? getSession(token)
        : null;

    if (event.locals.session && (event.locals.session.authMode ?? 'demo') !== config.authMode) {
        endSession(event.cookies);
        event.locals.session = null;
    }

    if (token && !event.locals.session) {
        event.cookies.delete(SESSION_COOKIE, {
            path: '/'
        });
    }

    const response = await resolve(event);

    const headers = new Headers(response.headers);

    headers.set(
        'X-Content-Type-Options',
        'nosniff'
    );

    headers.set(
        'X-Frame-Options',
        'DENY'
    );

    headers.set(
        'Referrer-Policy',
        'no-referrer'
    );

    headers.set(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=()'
    );

    headers.set(
        'Cache-Control',
        'private, no-store'
    );

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
};
