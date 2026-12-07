
import type { PageServerLoad } from './$types';

import {
    loadStudentAcademic
} from '../../../lib/server/portal';

import {
    requireParent
} from '../../../lib/server/authorization';

import {
    getNoticesForParent
} from '../../../lib/server/data';

export const load: PageServerLoad = async (event) => {
    const session = requireParent(event);

    const { student, academic } =
        await loadStudentAcademic(event);

    const notices = await getNoticesForParent(
        session.parentId,
        student.id
    );

    // Show only college announcements.
    // Older JSON records use the General category.
    const announcements = notices.filter(notice =>
        notice.type === 'announcement' ||
        (
            !notice.type &&
            notice.category.trim().toLowerCase() === 'general'
        )
    );

    const attendance = academic?.attendance;
    const exams = academic?.exams;
    const fees = academic?.fees;
    const hostel = academic?.hostel;

    return {
        attendance: attendance
            ? {
                present: attendance.present,
                absent: attendance.absent,
                onDuty: attendance.onDuty
            }
            : null,

        cgpa: exams?.cgpa ?? null,

        fees: fees
            ? {
                total: fees.total,
                paid: fees.paid
            }
            : null,

        hostel: hostel
            ? {
                fees: hostel.fees,
                paid: hostel.paid
            }
            : null,

        // Display the latest three announcements.
        notices: announcements.slice(0, 3)
    };
};
