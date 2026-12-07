
import {
    readFile,
    mkdir,
    open,
    rename,
    unlink
} from 'node:fs/promises';

import { resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

import { error } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';

import { z } from 'zod';
import type { PushSubscription } from 'web-push';

import { config } from './config';
import { requireParent } from './authorization';

import {
    isValidPushSubscription,
    isAllowedPushEndpoint
} from './push';

import type {
    NotificationLanguage
} from './push';

// ==========================================
// STORAGE CONFIGURATION
// ==========================================

const SUBSCRIPTION_FILE = resolve(
    process.cwd(),
    'data/push-subscriptions.json'
);

const MAX_SUBSCRIPTIONS = 10000;
const MAX_DEVICES_PER_PARENT = 20;
const MAX_FILE_SIZE = 20 * 1024 * 1024;

// ==========================================
// VALIDATION SCHEMAS
// ==========================================

const LanguageSchema = z.enum(['en', 'ta']);

const PushSubscriptionSchema = z.object({
    endpoint: z.string().max(4096),

    keys: z.object({
        p256dh: z.string().max(128),
        auth: z.string().max(128)
    })
}).refine(isValidPushSubscription, {
    message: 'Invalid push subscription.'
});

const StoredSubscriptionSchema = z.object({
    id: z.string().uuid(),

    revision: z.string().uuid(),

    parentId: z.string().min(1),

    language: LanguageSchema,

    subscription: PushSubscriptionSchema,

    createdAt: z.string().datetime(),

    updatedAt: z.string().datetime()
});

const SubscriptionListSchema = z
    .array(StoredSubscriptionSchema)
    .max(MAX_SUBSCRIPTIONS);

// ==========================================
// TYPES
// ==========================================

export type StoredPushSubscription =
    z.infer<typeof StoredSubscriptionSchema>;

export type SubscriptionRegistrationResult = {
    id: string;
    language: NotificationLanguage;
    created: boolean;
};

// ==========================================
// CONCURRENT UPDATE PROTECTION
// ==========================================

// Serialize updates within this Node.js process.
//
// Every read-modify-write operation must execute
// through this queue to avoid lost updates.

let writeQueue: Promise<unknown> = Promise.resolve();

function withWriteLock<T>(
    operation: () => Promise<T>
): Promise<T> {

    const task = writeQueue.then(operation);

    // A failed operation must not block
    // subsequent storage operations.

    writeQueue = task.catch(() => undefined);

    return task;
}

// ==========================================
// READ SUBSCRIPTION STORAGE
// ==========================================

async function readSubscriptions():
    Promise<StoredPushSubscription[]> {

    try {
        const content = await readFile(
            SUBSCRIPTION_FILE,
            'utf-8'
        );

        if (Buffer.byteLength(content) > MAX_FILE_SIZE) {
            throw new Error(
                'Subscription storage limit exceeded.'
            );
        }

        const subscriptions =
            SubscriptionListSchema.parse(
                JSON.parse(content)
            );

        // Reject unexpected duplicate records
        // instead of silently discarding data.

        const endpoints = new Set<string>();
        const ids = new Set<string>();

        for (const record of subscriptions) {
            if (
                endpoints.has(record.subscription.endpoint) ||
                ids.has(record.id)
            ) {
                throw new Error(
                    'Duplicate subscription records.'
                );
            }

            endpoints.add(record.subscription.endpoint);
            ids.add(record.id);
        }

        return subscriptions;

    } catch (cause) {
        const fileError = cause as NodeJS.ErrnoException;

        // Storage does not exist yet.
        if (fileError.code === 'ENOENT') {
            return [];
        }

        // Never log raw subscription data.
        console.error(
            'Unable to read push subscription storage.'
        );

        error(
            503,
            'Push subscription storage is currently unavailable.'
        );
    }
}

// ==========================================
// ATOMIC SUBSCRIPTION STORAGE
// ==========================================

async function saveSubscriptions(
    subscriptions: StoredPushSubscription[]
): Promise<void> {

    const temporaryFile =
        `${SUBSCRIPTION_FILE}.${randomUUID()}.tmp`;

    try {
        const validated =
            SubscriptionListSchema.parse(subscriptions);

        const content = JSON.stringify(
            validated,
            null,
            2
        );

        if (Buffer.byteLength(content) > MAX_FILE_SIZE) {
            throw new Error(
                'Subscription storage limit exceeded.'
            );
        }

        await mkdir(
            dirname(SUBSCRIPTION_FILE),
            {
                recursive: true,
                mode: 0o700
            }
        );

        // Create a private temporary file.
        // Never overwrite an existing temporary file.

        const file = await open(
            temporaryFile,
            'wx',
            0o600
        );

        try {
            await file.writeFile(
                content,
                'utf-8'
            );

            // Flush the file contents before replacing
            // the existing subscription storage.

            await file.sync();

        } finally {
            await file.close();
        }

        // Atomic replacement within the same directory.

        await rename(
            temporaryFile,
            SUBSCRIPTION_FILE
        );

    } catch {
        console.error(
            'Unable to save push subscription storage.'
        );

        error(
            503,
            'Push subscriptions could not be saved.'
        );

    } finally {
        // Remove any temporary file remaining
        // after a failed write or rename.

        await unlink(temporaryFile).catch(
            () => undefined
        );
    }
}

// ==========================================
// REGISTER OR UPDATE A DEVICE
// ==========================================

export async function registerPushSubscription(
    event: RequestEvent,
    subscription: unknown,
    language: unknown = 'en'
): Promise<SubscriptionRegistrationResult> {

    // Parent ownership comes from the
    // authenticated server-side session.

    const session = requireParent(event);

    if (!config.pushEnabled) {
        error(
            503,
            'Push notifications are currently disabled.'
        );
    }

    const subscriptionResult =
        PushSubscriptionSchema.safeParse(subscription);

    if (!subscriptionResult.success) {
        error(400, 'Invalid push subscription.');
    }

    const languageResult =
        LanguageSchema.safeParse(language);

    if (!languageResult.success) {
        error(400, 'Invalid notification language.');
    }

    const validatedSubscription =
        subscriptionResult.data;

    const validatedLanguage =
        languageResult.data;

    return withWriteLock(async () => {

        const subscriptions =
            await readSubscriptions();

        const existing = subscriptions.find(
            record =>
                record.subscription.endpoint ===
                validatedSubscription.endpoint
        );

        const now = new Date().toISOString();

        // Prevent one parent from taking ownership
        // of another parent's existing subscription.

        if (
            existing &&
            existing.parentId !== session.parentId
        ) {
            error(
                409,
                'This device subscription is already registered to another account.'
            );
        }

        // Update an existing device instead
        // of creating a duplicate subscription.

        if (existing) {
            existing.subscription =
                validatedSubscription;

            existing.language =
                validatedLanguage;

            existing.updatedAt = now;

            // Protect newer registrations from
            // stale expired-subscription cleanup.

            existing.revision = randomUUID();

            await saveSubscriptions(subscriptions);

            return {
                id: existing.id,
                language: existing.language,
                created: false
            };
        }

        // Limit excessive device registrations.

        const parentDeviceCount =
            subscriptions.filter(
                record =>
                    record.parentId === session.parentId
            ).length;

        if (
            parentDeviceCount >= MAX_DEVICES_PER_PARENT
        ) {
            error(
                429,
                'The device subscription limit has been reached.'
            );
        }

        if (
            subscriptions.length >= MAX_SUBSCRIPTIONS
        ) {
            error(
                503,
                'Push subscription storage is full.'
            );
        }

        const record: StoredPushSubscription = {
            id: randomUUID(),

            revision: randomUUID(),

            parentId: session.parentId,

            language: validatedLanguage,

            subscription: validatedSubscription,

            createdAt: now,

            updatedAt: now
        };

        await saveSubscriptions([
            ...subscriptions,
            record
        ]);

        return {
            id: record.id,
            language: record.language,
            created: true
        };
    });
}

// ==========================================
// UPDATE DEVICE LANGUAGE
// ==========================================

export async function updatePushLanguage(
    event: RequestEvent,
    endpoint: string,
    language: unknown
): Promise<boolean> {

    const session = requireParent(event);

    const result =
        LanguageSchema.safeParse(language);

    if (!result.success) {
        error(
            400,
            'Invalid notification language.'
        );
    }

    validateEndpoint(endpoint);

    return withWriteLock(async () => {

        const subscriptions =
            await readSubscriptions();

        const record = subscriptions.find(
            item =>
                item.parentId === session.parentId &&
                item.subscription.endpoint === endpoint
        );

        if (!record) {
            return false;
        }

        if (record.language === result.data) {
            return true;
        }

        record.language = result.data;

        record.updatedAt =
            new Date().toISOString();

        await saveSubscriptions(subscriptions);

        return true;
    });
}

// ==========================================
// ENDPOINT VALIDATION
// ==========================================

function validateEndpoint(
    endpoint: unknown
): asserts endpoint is string {

    if (
        typeof endpoint !== 'string' ||
        endpoint.length > 4096 ||
        !isAllowedPushEndpoint(endpoint)
    ) {
        error(
            400,
            'Invalid push subscription endpoint.'
        );
    }
}

// ==========================================
// CHECK CURRENT DEVICE SUBSCRIPTION
// ==========================================

export async function hasPushSubscription(
    event: RequestEvent,
    endpoint: string
): Promise<boolean> {

    const session = requireParent(event);

    validateEndpoint(endpoint);

    const subscriptions =
        await readSubscriptions();

    return subscriptions.some(
        record =>
            record.parentId === session.parentId &&
            record.subscription.endpoint === endpoint
    );
}

// ==========================================
// REMOVE CURRENT DEVICE SUBSCRIPTION
// ==========================================

export async function removePushSubscription(
    event: RequestEvent,
    endpoint: string
): Promise<boolean> {

    const session = requireParent(event);

    validateEndpoint(endpoint);

    return withWriteLock(async () => {

        const subscriptions =
            await readSubscriptions();

        const remaining = subscriptions.filter(
            record =>
                !(
                    record.parentId === session.parentId &&
                    record.subscription.endpoint === endpoint
                )
        );

        if (
            remaining.length === subscriptions.length
        ) {
            return false;
        }

        await saveSubscriptions(remaining);

        return true;
    });
}

// ==========================================
// REMOVE ALL DEVICES FOR CURRENT PARENT
// ==========================================

// Use only for an explicit "Disable notifications
// on all devices" action.
//
// Normal logout should remove only the
// current device subscription.

export async function removeAllPushSubscriptions(
    event: RequestEvent
): Promise<number> {

    const session = requireParent(event);

    return withWriteLock(async () => {

        const subscriptions =
            await readSubscriptions();

        const remaining = subscriptions.filter(
            record =>
                record.parentId !== session.parentId
        );

        const removed =
            subscriptions.length - remaining.length;

        if (removed > 0) {
            await saveSubscriptions(remaining);
        }

        return removed;
    });
}

// ==========================================
// SERVER-ONLY DELIVERY FUNCTIONS
// ==========================================

// These functions are intended for trusted
// server-side notification publishing.
//
// Never return these records from a browser
// API endpoint or page server loader.

export async function getPushSubscriptionsForParent(
    parentId: string
): Promise<StoredPushSubscription[]> {

    const subscriptions =
        await readSubscriptions();

    return subscriptions.filter(
        record =>
            record.parentId === parentId
    );
}

// ==========================================
// REMOVE EXPIRED DEVICE SUBSCRIPTION
// ==========================================

// Call only after push.ts returns 'expired'
// for HTTP 404 or HTTP 410.
//
// Match both ID and revision to prevent an old
// delivery attempt from deleting a subscription
// that was refreshed during delivery.

export async function removeExpiredPushSubscription(
    id: string,
    revision: string
): Promise<boolean> {

    return withWriteLock(async () => {

        const subscriptions =
            await readSubscriptions();

        const remaining = subscriptions.filter(
            record =>
                !(
                    record.id === id &&
                    record.revision === revision
                )
        );

        if (
            remaining.length === subscriptions.length
        ) {
            return false;
        }

        await saveSubscriptions(remaining);

        return true;
    });
}
