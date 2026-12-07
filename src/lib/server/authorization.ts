
import { redirect, error } from '@sveltejs/kit';

import type { RequestEvent } from '@sveltejs/kit';

import {
    getStudentForParent
} from './data';
import { getChildrenByParentId } from './data';
import { getParentLinkedStudents } from './erp/students.ts';
import { ErpError } from './erp/types.ts';
import { getSession, endSession } from './session';
import { config } from './config';

import {
    SESSION_COOKIE,
    setSelectedStudent
} from './session';

// Require an authenticated parent
export function requireParent(event: RequestEvent) {
    const token = event.cookies.get(SESSION_COOKIE);
    const session = token ? getSession(token) : null;

    if (!session || (session.authMode ?? 'demo') !== config.authMode) {
        endSession(event.cookies);
        event.locals.session = null;
        redirect(303, '/login');
    }

    return session;
}

export async function getChildrenForSession(event: RequestEvent) {
    const session = requireParent(event);
    if (session.authMode !== 'erp') return getChildrenByParentId(session.parentId);
    try {
        return await getParentLinkedStudents(event.cookies.get(SESSION_COOKIE) ?? null);
    } catch (cause) {
        if (cause instanceof ErpError && cause.code === 'unauthenticated') {
            endSession(event.cookies);
            event.locals.session = null;
            redirect(303, '/login');
        }
        throw cause;
    }
}

// Require an authorized selected student
export async function requireStudent(
    event: RequestEvent
) {
    const session = requireParent(event);

    if (!session.studentId) {
        redirect(303, '/children');
    }

    const student = session.authMode === 'erp'
        ? (await getChildrenForSession(event)).find(student => student.id === session.studentId)
        : await getStudentForParent(
        session.parentId,
        session.studentId
    );

    if (!student) {
        redirect(303, '/children');
    }

    return student;
}

// Authorize and update the selected student
export async function selectStudent(
    event: RequestEvent,
    studentId: string
) {
    const session = requireParent(event);

    const student = session.authMode === 'erp'
        ? (await getChildrenForSession(event)).find(student => student.id === studentId)
        : await getStudentForParent(
        session.parentId,
        studentId
    );

    if (!student) {
        error(403, 'Student access denied.');
    }

    const token = event.cookies.get(SESSION_COOKIE);

    if (!token || !setSelectedStudent(token, student.id)) {
        redirect(303, '/login');
    }

    event.locals.session = {
        ...session,
        studentId: student.id
    };

    return student;
}
