
import { fail, redirect } from '@sveltejs/kit';

import type {
    Actions,
    PageServerLoad
} from './$types';

import {
    requireParent,
    selectStudent,
    getChildrenForSession
} from '../../lib/server/authorization';

import { ErpError } from '../../lib/server/erp/types.ts';

import { endSession } from '../../lib/server/session';

// ==========================================
// LOAD LINKED STUDENTS
// ==========================================

export const load: PageServerLoad = async (event) => {

    const session = requireParent(event);

    event.setHeaders({
        'Cache-Control': 'private, no-store'
    });

    try {

        const children = await getChildrenForSession(event);

        return {

            children,

            selectedStudentId: session.studentId,

            erpPending: false

        };

    } catch (cause) {

        if (cause instanceof ErpError) {

            console.error(
                'Linked students:',
                cause.code,
                cause.status ?? ''
            );

            return {

                children: [],

                selectedStudentId: null,

                erpPending: true

            };

        }

        throw cause;

    }
};

// ==========================================
// PAGE ACTIONS
// ==========================================

export const actions = {

    // SELECT STUDENT

    select: async (event) => {

        requireParent(event);

        const formData = await event.request.formData();

        const studentId = formData.get('studentId');

        if (
            typeof studentId !== 'string' ||
            !studentId.trim() ||
            studentId.length > 100
        ) {

            return fail(400, {
                error: 'Please select a valid student.'
            });

        }

        try {

            await selectStudent(event, studentId);

        } catch (cause) {

            if (cause instanceof ErpError) {

                return fail(503, {
                    error:
                        'Student information is not available yet.'
                });

            }

            throw cause;

        }

        redirect(303, '/dashboard');

    },

    // LOGOUT

    logout: async (event) => {

        endSession(event.cookies);

        redirect(303, '/login');

    }

} satisfies Actions;
