
import {
    getErpSessionIdentity,
    deleteSession
} from '../session.ts';

import type { LinkedStudent } from '../../linked-student.ts';

import { requestErp } from './client.ts';

import { mapLinkedStudents } from './mapper.ts';

import {
    ErpError,
    type ErpClientOptions
} from './types.ts';

// ==========================================
// GET PARENT LINKED STUDENTS
// ==========================================

export async function getParentLinkedStudents(
    sessionToken: string | null,
    options?: ErpClientOptions
): Promise<LinkedStudent[]> {

    // Retrieve the authenticated parent.

    const identity = sessionToken
        ? getErpSessionIdentity(sessionToken)
        : null;

    if (!identity || !sessionToken) {

        throw new ErpError('unauthenticated');

    }

    // Convert +91 mobile number into ten digits.

    const mobile =
        identity.parentMobileNumber.replace(/^\+91/, '');

    if (!/^[6-9]\d{9}$/.test(mobile)) {

        throw new ErpError('invalid_input');

    }

    try {

        // ==========================================
        // MOCK ERP CONFIGURATION
        // ==========================================

        if (!options) {

            const { config } = await import('../config.ts');

            if (config.authMode !== 'erp') {

                throw new ErpError('configuration');

            }

            if (config.erpMockEnabled) {

                const {
                    mockOptions,
                    mockStudents
                } = await import('./mock.ts');

                const payload = await requestErp(
                    {
                        path:
                            'studentInfo/getParentLinkedStudents.jsp',

                        method: 'GET',

                        query: {
                            parentmobilenumber:
                                identity.parentMobileNumber
                        },

                        bearerToken: identity.accessToken
                    },
                    mockOptions()
                );

                if (!getErpSessionIdentity(sessionToken)) {

                    throw new ErpError('unauthenticated');

                }

                return mockStudents(payload);

            }
        }

        // ==========================================
        // LIVE ERP API REQUEST
        // ==========================================

        const payload = await requestErp(
            {
                path:
                    'studentInfo/getParentLinkedStudents.jsp',

                method: 'GET',

                query: {
                    parentmobilenumber: mobile
                },

                bearerToken: identity.accessToken
            },
            options
        );

        // Confirm that the session is still valid.

        if (!getErpSessionIdentity(sessionToken)) {

            throw new ErpError('unauthenticated');

        }

        // Map the ERP response.

        return mapLinkedStudents(
            payload,
            identity.parentMobileNumber
        );

    } catch (cause) {

        // Handle expired or invalid ERP tokens.

        if (
            cause instanceof ErpError &&
            cause.code === 'http' &&
            cause.status === 401
        ) {

            deleteSession(sessionToken);

            throw new ErpError('unauthenticated');

        }

        throw cause;

    }
}
