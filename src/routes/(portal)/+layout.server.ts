
import type { LayoutServerLoad } from './$types';

import {
    requireParent,
    requireStudent
} from '../../lib/server/authorization';

import {
    getNoticesForParent
} from '../../lib/server/data';

export const prerender = false;

export const load: LayoutServerLoad = async (event) => {

    // Preserve existing parent and student authorization.

    const session = requireParent(event);

    const student = await requireStudent(event);

    // Track pathname changes so notification data
    // can refresh during portal navigation.

    event.url.pathname;

    // Prevent caching of authenticated page data.

    event.setHeaders({
        'Cache-Control': 'private, no-store'
    });

    // Retrieve notices for the authorized student.

    const notices = await getNoticesForParent(
        session.parentId,
        student.id
    );

    // Exclude Contact College replies and announcements
    // from the unread notification badge.

    const notificationIds = [
        ...new Set(
            notices
                .filter(notice =>
                    notice.category.trim().toLowerCase()
                        !== 'query reply'
                )
                .filter(notice =>
                    notice.type === 'notification' ||
                    (
                        !notice.type &&
                        notice.category.trim().toLowerCase()
                            !== 'general'
                    )
                )
                .map(notice => notice.id)
        )
    ];

    // Maintain separate notification read history
    // for each parent and student combination.

    const notificationStorageKey =
        'portal-read-notifications:' +
        JSON.stringify([
            session.parentId,
            student.id
        ]);

    return {
        student,
        notificationIds,
        notificationStorageKey
    };
};
