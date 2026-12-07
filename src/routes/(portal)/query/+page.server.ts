
import { redirect } from '@sveltejs/kit';

import type {
    Actions,
    PageServerLoad
} from './$types';

// ==========================================
// CONTACT COLLEGE TEMPORARILY DISABLED
// ==========================================

// Prevent direct access to the Contact College page.
export const load: PageServerLoad = () => {
    redirect(303, '/dashboard');
};

// Prevent direct submission of the disabled contact form.
export const actions = {
    submit: async () => {
        redirect(303, '/dashboard');
    }
} satisfies Actions;


// ==========================================
// ORIGINAL SERVER IMPLEMENTATION
// Retained for future use.
// ==========================================

/*

import {
    fail,
    isHttpError,
    redirect
} from '@sveltejs/kit';

import type {
    Actions,
    PageServerLoad
} from './$types';

import {
    requireParent,
    requireStudent
} from '../../../lib/server/authorization';

import {
    getParentQueries,
    createParentQuery
} from '../../../lib/server/queries';

import {
    QueryInputSchema,
    type ParentQuery
} from '../../../lib/models';

export const load: PageServerLoad = async (event) => {
    const session = requireParent(event);
    const student = await requireStudent(event);

    let queries: ParentQuery[] = [];
    let serviceAvailable = true;

    try {
        queries = await getParentQueries(
            session.parentId,
            student.id
        );
    } catch (cause) {
        if (!isHttpError(cause, 503)) {
            throw cause;
        }

        serviceAvailable = false;
    }

    return {
        studentId: student.id,
        studentName: student.name,
        queries,
        serviceAvailable,
        submitted:
            event.url.searchParams.get('submitted') === '1'
    };
};

export const actions = {
    submit: async (event) => {
        const session = requireParent(event);
        const student = await requireStudent(event);

        const formData = await event.request.formData();

        const category = formData.get('category');
        const subject = formData.get('subject');
        const message = formData.get('message');

        const values = {
            category: typeof category === 'string'
                ? category.slice(0, 50)
                : '',

            subject: typeof subject === 'string'
                ? subject.slice(0, 100)
                : '',

            message: typeof message === 'string'
                ? message.slice(0, 2000)
                : ''
        };

        if (formData.get('studentId') !== student.id) {
            return fail(409, {
                error: 'The selected child has changed. Please refresh the page and try again.',
                values
            });
        }

        const result = QueryInputSchema.safeParse({
            category,
            subject,
            message
        });

        if (!result.success) {
            return fail(400, {
                error: 'Please select a category and enter a valid subject and message.',
                values
            });
        }

        try {
            await createParentQuery(
                session.parentId,
                student.id,
                result.data
            );
        } catch (cause) {
            if (isHttpError(cause, 403)) {
                throw cause;
            }

            if (isHttpError(cause, 429)) {
                return fail(429, {
                    error: 'You have reached the submission limit. Please try again later.',
                    values
                });
            }

            console.error('Parent query submission failed.');

            return fail(503, {
                error: 'Your message could not be saved. Please try again later.',
                values
            });
        }

        redirect(303, '/query?submitted=1');
    }
} satisfies Actions;

*/
