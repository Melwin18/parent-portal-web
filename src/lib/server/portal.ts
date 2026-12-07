import type { RequestEvent } from '@sveltejs/kit';

import {
    requireParent,
    requireStudent
} from './authorization';

import {
    getAcademicForParent
} from './data';

export async function loadStudentAcademic(
    event: RequestEvent
) {
    const session = requireParent(event);
    const student = await requireStudent(event);

    const academic = await getAcademicForParent(
        session.parentId,
        student.id
    );

    return {
        student,
        academic
    };
}