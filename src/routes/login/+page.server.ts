import { fail, redirect } from '@sveltejs/kit';

import type {
    Actions,
    PageServerLoad
} from './$types';

import {
    normalizeMobile,
    requestOtp,
    authenticateParent
} from '../../lib/server/auth';

import {
    startSession
} from '../../lib/server/session';

import { dev } from '$app/env';
import { config } from '../../lib/server/config';
import { erpDiagnostic } from '../../lib/server/erp/auth.ts';

// Validate portal connection
function isPortalConnectionAllowed(url: URL): boolean {
    if (config.authMode !== 'erp') {
        return true;
    }

    // Allow secure HTTPS connections
    if (url.protocol === 'https:') {
        return true;
    }

    // Allow HTTP only during local development
    return (
        dev &&
        config.portalAllowHttp &&
        url.protocol === 'http:' &&
        url.hostname === 'localhost'
    );
}

export const load: PageServerLoad = ({ locals }) => {
    if (locals.session) {
        redirect(303, '/children');
    }

    return {
        otpLength: config.authMode === 'erp' ? 5 : 6,

        demoMode:
            config.authMode === 'demo' &&
            dev &&
            config.demoMode &&
            config.dataMode === 'json'
    };
};

export const actions: Actions = {

    // ==========================================
    // REQUEST OTP
    // ==========================================

    sendOtp: async ({ request, url }) => {

        if (!isPortalConnectionAllowed(url)) {
            return fail(503, {
                step: 'mobile',
                mobile: '',
                error: 'Secure portal access is required.'
            });
        }

        const formData = await request.formData();

        const input = formData.get('mobile');

        if (typeof input !== 'string' || input.length > 20) {
            return fail(400, {
                step: 'mobile',
                mobile: '',
                error: 'Enter a valid mobile number.'
            });
        }

        let mobile: string;

        try {
            mobile = normalizeMobile(input);
        } catch {
            return fail(400, {
                step: 'mobile',
                mobile: '',
                error: 'Enter a valid mobile number.'
            });
        }

        try {
            await requestOtp(mobile);

            return {
                step: 'otp',
                mobile,
                message: 'OTP requested successfully.'
            };

        } catch (cause) {
            const diagnostic = erpDiagnostic(cause);

            return fail(diagnostic.status, {
                step: 'mobile',
                mobile,
                error: diagnostic.message
            });
        }
    },

    // ==========================================
    // VERIFY OTP
    // ==========================================

    verify: async ({ request, cookies, url }) => {

        if (!isPortalConnectionAllowed(url)) {
            return fail(503, {
                step: 'mobile',
                mobile: '',
                error: 'Secure portal access is required.'
            });
        }

        const formData = await request.formData();

        const mobile = formData.get('mobile');
        const otp = formData.get('otp');

        const otpLength = config.authMode === 'erp' ? 5 : 6;

        if (
            typeof mobile !== 'string' ||
            mobile.length > 20 ||
            typeof otp !== 'string' ||
            otp.length !== otpLength ||
            !/^\d+$/.test(otp)
        ) {
            return fail(400, {
                step: 'otp',

                mobile: typeof mobile === 'string'
                    ? mobile.slice(0, 20)
                    : '',

                error: otpLength === 5
                    ? 'Enter a valid five-digit OTP.'
                    : 'Enter a valid six-digit OTP.'
            });
        }

        let authenticated: Awaited<
            ReturnType<typeof authenticateParent>
        >;

        try {
            authenticated = await authenticateParent(
                mobile,
                otp
            );

        } catch (cause) {
            const diagnostic = erpDiagnostic(cause);

            return fail(diagnostic.status, {
                step: 'otp',
                mobile,
                error: diagnostic.message
            });
        }

        if (!authenticated) {
            return fail(400, {
                step: 'otp',
                mobile,
                error: 'Invalid or expired OTP.'
            });
        }

        // Create authenticated parent session
        try {
            startSession(
                cookies,
                authenticated.parentId,
                authenticated.erpIdentity
            );

        } catch {
            return fail(503, {
                step: 'mobile',
                mobile,
                error: 'Unable to start session. Please try again.'
            });
        }

        redirect(303, '/children');
    }
};