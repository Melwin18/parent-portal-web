
import type { PageServerLoad } from './$types';

import {
    requireParent,
    requireStudent
} from '../../../lib/server/authorization';

import {
    getNoticesForParent
} from '../../../lib/server/data';

// Contact College reply functionality temporarily disabled.

/*
import {
    getParentQueries
} from '../../../lib/server/queries';

import { config } from '../../../lib/server/config';
import { dev } from '$app/env';
import { resolve } from 'node:path';
*/

export const load: PageServerLoad = async (event) => {
    const session = requireParent(event);
    const student = await requireStudent(event);

    const notices = await getNoticesForParent(
        session.parentId,
        student.id
    );

    // Preserve the original message structure.
    // Keep the original notice ID for unread tracking.

    const messages = notices.map(notice => ({
        id: `notice-${notice.id}`,
        noticeId: notice.id,
        title: notice.title,
        message: notice.message,
        date: notice.date,
        category: notice.category,

        // Explicit API type takes priority.
        // Legacy General notices are announcements.
        type: notice.type ?? (
            notice.category.trim().toLowerCase() === 'general'
                ? 'announcement'
                : 'notification'
        )
    }));

    // ==========================================
    // ORIGINAL CONTACT COLLEGE REPLY FUNCTIONALITY
    // Temporarily disabled.
    // ==========================================

    /*
    if (
        dev &&
        config.demoMode &&
        config.dataMode === 'json' &&
        resolve(config.jsonPath) === resolve('data/demo.json')
    ) {
        const queries = await getParentQueries(
            session.parentId,
            student.id
        );

        for (const query of queries) {
            if (query.reply) {
                messages.push({
                    id: `reply-${query.id}`,
                    title: `Reply: ${query.subject}`,
                    message: query.reply,
                    date: query.createdAt,
                    category: 'Query Reply'
                });
            }
        }
    }
    */

    // Latest records first.
    messages.sort(
        (a, b) => b.date.localeCompare(a.date)
    );

    // Exclude any legacy Contact College replies.
    const visibleMessages = messages.filter(
        message =>
            message.category.trim().toLowerCase() !== 'query reply'
    );

    const announcements = visibleMessages.filter(
        message => message.type === 'announcement'
    );

    const notifications = visibleMessages.filter(
        message => message.type === 'notification'
    );

    return {
        messages: visibleMessages,
        announcements,
        notifications
    };
};
