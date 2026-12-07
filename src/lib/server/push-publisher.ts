
import { config } from './config';

import {
    getStudentForParent,
    getNoticesForParent
} from './data';

import {
    sendPushNotification
} from './push';

import {
    getPushSubscriptionsForParent,
    removeExpiredPushSubscription
} from './push-subscriptions';

import type {
    StoredPushSubscription
} from './push-subscriptions';

// ==========================================
// PUBLISHING CONFIGURATION
// ==========================================

// Limit simultaneous push delivery requests.

const MAX_CONCURRENT_DELIVERIES = 5;

// ==========================================
// TYPES
// ==========================================

export type PublishNotificationInput = {
    parentId: string;
    studentId: string;
    noticeId: string;
};

export type PublishStatus =
    | 'completed'
    | 'partial'
    | 'disabled'
    | 'no-subscriptions'
    | 'not-authorized'
    | 'notice-not-found'
    | 'invalid'
    | 'failed';

export type PushPublishSummary = {
    status: PublishStatus;

    total: number;
    sent: number;
    expired: number;
    removed: number;
    retry: number;
    failed: number;
    invalid: number;
    disabled: number;
    skipped: number;
    cleanupFailed: number;
};

// ==========================================
// DELIVERY SUMMARY
// ==========================================

function createSummary(
    status: PublishStatus
): PushPublishSummary {

    return {
        status,

        total: 0,
        sent: 0,
        expired: 0,
        removed: 0,
        retry: 0,
        failed: 0,
        invalid: 0,
        disabled: 0,
        skipped: 0,
        cleanupFailed: 0
    };
}

// ==========================================
// INPUT VALIDATION
// ==========================================

function isValidId(
    value: unknown
): value is string {

    return (
        typeof value === 'string' &&
        value.length > 0 &&
        value.length <= 100 &&
        value.trim() === value
    );
}

function isValidInput(
    input: unknown
): input is PublishNotificationInput {

    if (!input || typeof input !== 'object') {
        return false;
    }

    return (
        'parentId' in input &&
        isValidId(input.parentId) &&

        'studentId' in input &&
        isValidId(input.studentId) &&

        'noticeId' in input &&
        isValidId(input.noticeId)
    );
}

// ==========================================
// BOUNDED DELIVERY CONCURRENCY
// ==========================================

// Shared limit across publishing calls
// within this Node.js process.

let activeDeliveries = 0;

const waitingDeliveries: Array<() => void> = [];

async function withDeliverySlot<T>(
    operation: () => Promise<T>
): Promise<T> {

    if (activeDeliveries < MAX_CONCURRENT_DELIVERIES) {
        activeDeliveries++;

    } else {
        await new Promise<void>((resolve) => {
            waitingDeliveries.push(resolve);
        });
    }

    try {
        return await operation();

    } finally {

        const next = waitingDeliveries.shift();

        if (next) {
            // Transfer the current slot directly
            // to the next waiting delivery.

            next();

        } else {
            activeDeliveries--;
        }
    }
}

// ==========================================
// REMOVE EXPIRED SUBSCRIPTION
// ==========================================

async function cleanupExpiredSubscription(
    record: StoredPushSubscription,
    summary: PushPublishSummary
): Promise<void> {

    try {

        // Match both ID and revision.
        //
        // A subscription refreshed during delivery
        // must not be deleted by an older request.

        const removed =
            await removeExpiredPushSubscription(
                record.id,
                record.revision
            );

        if (removed) {
            summary.removed++;
        }

    } catch {

        summary.cleanupFailed++;

        // Never log subscription endpoints,
        // encryption keys or private credentials.

        console.warn(
            'Expired push subscription cleanup failed.'
        );
    }
}

// ==========================================
// DELIVER TO A SINGLE DEVICE
// ==========================================

async function deliverToDevice(
    record: StoredPushSubscription,
    summary: PushPublishSummary
): Promise<void> {

    await withDeliverySlot(async () => {

        try {

            // Recheck the subscription before delivery.
            //
            // The parent may have logged out,
            // removed the device or refreshed
            // the subscription while waiting.

            const currentSubscriptions =
                await getPushSubscriptionsForParent(
                    record.parentId
                );

            const current = currentSubscriptions.find(
                item =>
                    item.id === record.id &&
                    item.revision === record.revision
            );

            if (!current) {
                summary.skipped++;
                return;
            }

            // Use the latest stored language preference.
            //
            // push.ts sends only the language.
            // Student records and notice content
            // are never included in the push payload.

            const result = await sendPushNotification(
                current.subscription,
                current.language
            );

            switch (result.status) {

                case 'sent':
                    summary.sent++;
                    break;

                case 'expired':
                    summary.expired++;

                    await cleanupExpiredSubscription(
                        current,
                        summary
                    );

                    break;

                case 'retry':
                    summary.retry++;
                    break;

                case 'invalid':
                    summary.invalid++;
                    break;

                case 'disabled':
                    summary.disabled++;
                    break;

                case 'failed':
                    summary.failed++;
                    break;
            }

        } catch {

            // An unexpected device delivery failure
            // must not interrupt other devices.

            summary.failed++;

            console.warn(
                'Unexpected push delivery failure.'
            );
        }
    });
}

// ==========================================
// DELIVER TO ALL REGISTERED DEVICES
// ==========================================

async function deliverToDevices(
    subscriptions: StoredPushSubscription[],
    summary: PushPublishSummary
): Promise<void> {

    let nextIndex = 0;

    async function worker(): Promise<void> {

        while (nextIndex < subscriptions.length) {

            const index = nextIndex++;

            await deliverToDevice(
                subscriptions[index],
                summary
            );
        }
    }

    const workerCount = Math.min(
        MAX_CONCURRENT_DELIVERIES,
        subscriptions.length
    );

    await Promise.all(
        Array.from(
            { length: workerCount },
            () => worker()
        )
    );
}

// ==========================================
// PUBLISH A COLLEGE UPDATE TO A PARENT
// ==========================================

// IMPORTANT:
//
// This function is for trusted server-side
// college publishing workflows only.
//
// Never expose it directly through an
// unauthenticated or parent-controlled API.
//
// The caller must already be authorized
// to publish college notifications.

export async function publishNotificationForParent(
    input: PublishNotificationInput
): Promise<PushPublishSummary> {

    const summary = createSummary('completed');

    // 1. Respect the Web Push feature toggle.

    if (!config.pushEnabled) {
        return createSummary('disabled');
    }

    // 2. Validate publishing identifiers.

    if (!isValidInput(input)) {
        return createSummary('invalid');
    }

    const {
        parentId,
        studentId,
        noticeId
    } = input;

    try {

        // 3. Verify the parent-child relationship
        // using the existing college data service.

        const student = await getStudentForParent(
            parentId,
            studentId
        );

        if (!student) {
            return createSummary('not-authorized');
        }

        // 4. Retrieve notices that this parent
        // is authorized to view.

        const notices = await getNoticesForParent(
            parentId,
            studentId
        );

        const notice = notices.find(
            item => item.id === noticeId
        );

        if (!notice) {
            return createSummary('notice-not-found');
        }

        // 5. Exclude disabled Contact College replies.

        if (
            notice.category.trim().toLowerCase()
                === 'query reply'
        ) {
            return createSummary('invalid');
        }

        // 6. Retrieve only this parent's subscriptions.

        const subscriptions =
            await getPushSubscriptionsForParent(
                parentId
            );

        // 7. Additional ownership verification
        // and endpoint duplicate prevention.

        const uniqueDevices =
            new Map<string, StoredPushSubscription>();

        for (const record of subscriptions) {

            if (record.parentId !== parentId) {
                continue;
            }

            uniqueDevices.set(
                record.subscription.endpoint,
                record
            );
        }

        const devices = [...uniqueDevices.values()];

        summary.total = devices.length;

        if (devices.length === 0) {
            return createSummary('no-subscriptions');
        }

        // 8. Deliver notifications with bounded concurrency.

        await deliverToDevices(
            devices,
            summary
        );

        // 9. Determine the overall publishing result.

        const incompleteDeliveries =
            summary.expired +
            summary.retry +
            summary.failed +
            summary.invalid +
            summary.disabled +
            summary.skipped;

        if (summary.sent === summary.total) {

            summary.status = 'completed';

        } else if (summary.sent > 0) {

            summary.status = 'partial';

        } else if (
            summary.disabled === summary.total
        ) {

            summary.status = 'disabled';

        } else if (incompleteDeliveries > 0) {

            summary.status = 'failed';
        }

        // 10. Return aggregate delivery counts only.
        //
        // No parent IDs, student IDs, notice content,
        // endpoints, encryption keys or VAPID
        // credentials are returned.

        return summary;

    } catch {

        summary.status = 'failed';

        console.error(
            'College notification publishing failed.'
        );

        return summary;
    }
}
