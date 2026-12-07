
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { config } from '../../../../lib/server/config';

// Prevent browser and proxy caching.
const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
};

// Return browser-safe Web Push configuration.
export const GET: RequestHandler = (event) => {

    // Require an authenticated parent session.
    if (!event.locals.session) {
        return json(
            {
                error: 'Authentication required.'
            },
            {
                status: 401,
                headers
            }
        );
    }

    // Return no key when Web Push is disabled.
    if (!config.pushEnabled) {
        return json(
            {
                enabled: false,
                publicKey: null
            },
            {
                status: 200,
                headers
            }
        );
    }

    // Validate the public key before returning it.
    const publicKey = config.vapidPublicKey.trim();

    if (
        !/^[A-Za-z0-9_-]+$/.test(publicKey) ||
        Buffer.from(publicKey, 'base64url').length !== 65 ||
        Buffer.from(publicKey, 'base64url')[0] !== 4
    ) {
        console.error(
            'Web Push public configuration is invalid.'
        );

        return json(
            {
                error: 'Push notifications are currently unavailable.'
            },
            {
                status: 503,
                headers
            }
        );
    }

    // Return only explicitly permitted public values.
    return json(
        {
            enabled: true,
            publicKey
        },
        {
            status: 200,
            headers
        }
    );
};
