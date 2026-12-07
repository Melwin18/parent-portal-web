
import {
    open,
    mkdir,
    rename,
    unlink
} from 'node:fs/promises';

import { resolve, dirname } from 'node:path';

import {
    createHash,
    randomUUID
} from 'node:crypto';

import { error } from '@sveltejs/kit';
import { z } from 'zod';

import { config } from './config';

import {
    isValidErpEventId,
    ERP_MAX_BODY_SIZE
} from './erp-auth';

import type {
    ErpAuthenticationResult
} from './erp-auth';

import type {
    PushPublishSummary
} from './push-publisher';

// ==========================================
// STORAGE CONFIGURATION
// ==========================================

const EVENT_FILE = resolve(
    process.cwd(),
    'data/push-events.json'
);

const MAX_EVENTS = 20000;

const MAX_FILE_SIZE = 20 * 1024 * 1024;

// Processing events older than 15 minutes
// are treated as having an uncertain outcome.
//
// They must never be automatically resent.

const PROCESSING_TIMEOUT_MS =
    15 * 60 * 1000;

// ==========================================
// VALIDATION SCHEMAS
// ==========================================

const CountSchema = z.number()
    .int()
    .nonnegative()
    .max(10000);

const DeliverySummarySchema = z.strictObject({
    status: z.enum([
        'completed',
        'partial',
        'disabled',
        'no-subscriptions',
        'not-authorized',
        'notice-not-found',
        'invalid',
        'failed'
    ]),

    total: CountSchema,
    sent: CountSchema,
    expired: CountSchema,
    removed: CountSchema,
    retry: CountSchema,
    failed: CountSchema,
    invalid: CountSchema,
    disabled: CountSchema,
    skipped: CountSchema,
    cleanupFailed: CountSchema

}).refine(summary => {

    const deliveryCount =
        summary.sent +
        summary.expired +
        summary.retry +
        summary.failed +
        summary.invalid +
        summary.disabled +
        summary.skipped;

    return (
        deliveryCount <= summary.total &&
        summary.removed +
            summary.cleanupFailed <= summary.expired
    );

}, {
    message: 'Invalid delivery summary.'
});

const EventFields = {
    eventId: z.string().refine(isValidErpEventId),

    fingerprint: z.string().regex(
        /^[a-f0-9]{64}$/
    ),

    reservationId: z.string().uuid(),

    requestTimestamp: z.number()
        .int()
        .positive(),

    createdAt: z.string().datetime(),

    updatedAt: z.string().datetime()
};

const ProcessingEventSchema = z.strictObject({
    ...EventFields,

    status: z.literal('processing')
});

const CompletedEventSchema = z.strictObject({
    ...EventFields,

    status: z.literal('completed'),

    summary: DeliverySummarySchema
});

const UncertainEventSchema = z.strictObject({
    ...EventFields,

    status: z.literal('uncertain')
});

const StoredEventSchema = z.discriminatedUnion(
    'status',
    [
        ProcessingEventSchema,
        CompletedEventSchema,
        UncertainEventSchema
    ]
);

const EventListSchema = z.array(
    StoredEventSchema
).max(MAX_EVENTS);

// ==========================================
// TYPES
// ==========================================

type StoredPushEvent =
    z.infer<typeof StoredEventSchema>;

type VerifiedErpRequest = Extract<
    ErpAuthenticationResult,
    { authenticated: true }
>;

export type EventReservationResult =
    | {
        status: 'reserved';

        reservationId: string;
    }
    | {
        status: 'duplicate';

        summary: PushPublishSummary;
    }
    | {
        status: 'processing';
    }
    | {
        status: 'uncertain';
    }
    | {
        status: 'conflict';
    }
    | {
        status: 'disabled';
    }
    | {
        status: 'expired';
    };

// ==========================================
// SERIALIZED STORAGE UPDATES
// ==========================================

// Protect read-modify-write operations
// within a single Node.js process.

let writeQueue: Promise<unknown> =
    Promise.resolve();

function withWriteLock<T>(
    operation: () => Promise<T>
): Promise<T> {

    const task = writeQueue.then(operation);

    // Failed writes must not block future
    // storage operations.

    writeQueue = task.catch(
        () => undefined
    );

    return task;
}

// ==========================================
// REQUEST BODY FINGERPRINT
// ==========================================

// Store only a SHA-256 fingerprint.
//
// Never store the original JSON body,
// parent ID, student ID or notice ID.

function createFingerprint(
    rawBody: Uint8Array
): string {

    return createHash('sha256')
        .update(rawBody)
        .digest('hex');
}

// ==========================================
// READ EVENT STORAGE
// ==========================================

async function readEvents():
    Promise<StoredPushEvent[]> {

    try {

        const file = await open(
            EVENT_FILE,
            'r'
        );

        let content: string;

        try {

            const information = await file.stat();

            if (
                !information.isFile() ||
                information.size > MAX_FILE_SIZE
            ) {
                throw new Error(
                    'Event storage limit exceeded.'
                );
            }

            content = await file.readFile('utf8');

        } finally {

            await file.close();
        }

        if (
            Buffer.byteLength(content) >
            MAX_FILE_SIZE
        ) {
            throw new Error(
                'Event storage limit exceeded.'
            );
        }

        const events = EventListSchema.parse(
            JSON.parse(content)
        );

        // Reject duplicate stored event IDs
        // instead of silently overwriting records.

        const eventIds = new Set<string>();

        for (const record of events) {

            if (eventIds.has(record.eventId)) {
                throw new Error(
                    'Duplicate stored event identifier.'
                );
            }

            eventIds.add(record.eventId);
        }

        return events;

    } catch (cause) {

        const fileError =
            cause as NodeJS.ErrnoException;

        // The first publishing request may arrive
        // before the storage file exists.

        if (fileError.code === 'ENOENT') {
            return [];
        }

        // Fail closed if storage is corrupted.
        //
        // Never replace corrupted storage
        // with an empty event list.

        console.error(
            'Unable to read ERP push event storage.'
        );

        error(
            503,
            'ERP event storage is currently unavailable.'
        );
    }
}

// ==========================================
// ATOMIC EVENT STORAGE
// ==========================================

async function saveEvents(
    events: StoredPushEvent[]
): Promise<void> {

    const temporaryFile =
        `${EVENT_FILE}.${randomUUID()}.tmp`;

    try {

        const validated =
            EventListSchema.parse(events);

        const content = JSON.stringify(
            validated,
            null,
            2
        );

        if (
            Buffer.byteLength(content) >
            MAX_FILE_SIZE
        ) {
            throw new Error(
                'Event storage limit exceeded.'
            );
        }

        await mkdir(
            dirname(EVENT_FILE),
            {
                recursive: true,
                mode: 0o700
            }
        );

        const file = await open(
            temporaryFile,
            'wx',
            0o600
        );

        try {

            await file.writeFile(
                content,
                'utf8'
            );

            // Flush the event data before replacing
            // the previous storage file.

            await file.sync();

        } finally {

            await file.close();
        }

        // Replace the previous file atomically.
        //
        // Temporary and destination files are
        // located in the same directory.

        await rename(
            temporaryFile,
            EVENT_FILE
        );

        // Flush directory metadata where supported.
        //
        // Windows does not provide the same
        // directory fsync behaviour as POSIX.

        if (process.platform !== 'win32') {

            const directory = await open(
                dirname(EVENT_FILE),
                'r'
            );

            try {

                await directory.sync();

            } finally {

                await directory.close();
            }
        }

    } catch {

        console.error(
            'Unable to save ERP push event storage.'
        );

        error(
            503,
            'ERP event storage could not be saved.'
        );

    } finally {

        // Remove any remaining temporary file.

        await unlink(temporaryFile).catch(
            () => undefined
        );
    }
}

// ==========================================
// SAFE INTERRUPTED EVENT RECOVERY
// ==========================================

function recoverInterruptedEvents(
    events: StoredPushEvent[]
): boolean {

    let changed = false;

    const now = Date.now();

    for (
        let index = 0;
        index < events.length;
        index++
    ) {

        const record = events[index];

        if (record.status !== 'processing') {
            continue;
        }

        const elapsed =
            now - Date.parse(record.updatedAt);

        if (elapsed < PROCESSING_TIMEOUT_MS) {
            continue;
        }

        // A server interruption may have occurred
        // after some notifications were sent.
        //
        // Mark the outcome as uncertain.
        // Never automatically resend.

        events[index] = {
            ...record,

            status: 'uncertain',

            updatedAt: new Date(now).toISOString()
        };

        changed = true;
    }

    return changed;
}

// ==========================================
// RESERVE AN AUTHENTICATED ERP EVENT
// ==========================================

// Call only after verifyErpRequest() succeeds.
//
// Reservation must complete successfully
// before invoking push-publisher.ts.

export async function reservePushEvent(
    authentication: VerifiedErpRequest,
    rawBody: Uint8Array
): Promise<EventReservationResult> {

    if (!config.erpPushEnabled) {
        return {
            status: 'disabled'
        };
    }

    if (
        authentication.authenticated !== true ||
        !isValidErpEventId(authentication.eventId) ||
        !Number.isSafeInteger(
            authentication.timestamp
        ) ||
        authentication.timestamp <= 0
    ) {
        error(
            400,
            'Invalid ERP event metadata.'
        );
    }

    if (rawBody.byteLength === 0) {
        error(
            400,
            'ERP request body is required.'
        );
    }

    if (
        rawBody.byteLength >
        ERP_MAX_BODY_SIZE
    ) {
        error(
            413,
            'ERP request body is too large.'
        );
    }

    const fingerprint =
        createFingerprint(rawBody);

    return withWriteLock(async () => {

        // Recheck freshness after waiting
        // for the storage write queue.

        const currentTimestamp =
            Math.floor(Date.now() / 1000);

        if (
            Math.abs(
                currentTimestamp -
                authentication.timestamp
            ) > config.erpPushMaxClockSkewSeconds
        ) {
            return {
                status: 'expired'
            };
        }

        const events = await readEvents();

        const recovered =
            recoverInterruptedEvents(events);

        const existing = events.find(
            record =>
                record.eventId ===
                authentication.eventId
        );

        // ==================================
        // EXISTING EVENT
        // ==================================

        if (existing) {

            if (recovered) {
                await saveEvents(events);
            }

            // An event ID must always refer
            // to the same exact request body.

            if (
                existing.fingerprint !==
                fingerprint
            ) {
                return {
                    status: 'conflict'
                };
            }

            if (existing.status === 'completed') {

                // Return the original aggregate
                // delivery summary without resending.

                return {
                    status: 'duplicate',

                    summary: existing.summary
                };
            }

            if (existing.status === 'uncertain') {
                return {
                    status: 'uncertain'
                };
            }

            return {
                status: 'processing'
            };
        }

        // ==================================
        // STORAGE LIMIT
        // ==================================

        // Never silently remove old event IDs.
        //
        // Removing them could allow an old event
        // to be processed again with a fresh signature.

        if (events.length >= MAX_EVENTS) {

            if (recovered) {
                await saveEvents(events);
            }

            error(
                503,
                'ERP event storage is full.'
            );
        }

        // ==================================
        // CREATE NEW EVENT RESERVATION
        // ==================================

        const now = new Date().toISOString();

        const reservationId = randomUUID();

        const record: StoredPushEvent = {
            eventId: authentication.eventId,

            fingerprint,

            reservationId,

            requestTimestamp:
                authentication.timestamp,

            status: 'processing',

            createdAt: now,

            updatedAt: now
        };

        events.push(record);

        // Persist the reservation before delivery.

        await saveEvents(events);

        return {
            status: 'reserved',

            reservationId
        };
    });
}

// ==========================================
// COMPLETE EVENT PROCESSING
// ==========================================

// Call after publishNotificationForParent()
// returns an aggregate delivery summary.
//
// Never store raw publishing input or
// individual subscription details.

export async function completePushEvent(
    eventId: string,
    reservationId: string,
    summary: PushPublishSummary
): Promise<boolean> {

    if (!isValidErpEventId(eventId)) {
        return false;
    }

    const validatedSummary =
        DeliverySummarySchema.safeParse(summary);

    if (!validatedSummary.success) {

        error(
            500,
            'Invalid ERP delivery summary.'
        );
    }

    return withWriteLock(async () => {

        const events = await readEvents();

        const index = events.findIndex(
            record =>
                record.eventId === eventId &&
                record.reservationId === reservationId
        );

        if (index === -1) {
            return false;
        }

        const existing = events[index];

        if (existing.status === 'completed') {
            return true;
        }

        // Allow the original publishing operation
        // to complete an event previously marked
        // uncertain due to elapsed processing time.

        const completed: StoredPushEvent = {
            ...existing,

            status: 'completed',

            summary: validatedSummary.data,

            updatedAt: new Date().toISOString()
        };

        events[index] = completed;

        await saveEvents(events);

        return true;
    });
}

// ==========================================
// MARK EVENT OUTCOME AS UNCERTAIN
// ==========================================

// Call when publishing encounters an unexpected
// failure and delivery may already have occurred.
//
// Do not release or delete the event reservation.

export async function markPushEventUncertain(
    eventId: string,
    reservationId: string
): Promise<boolean> {

    if (!isValidErpEventId(eventId)) {
        return false;
    }

    return withWriteLock(async () => {

        const events = await readEvents();

        const index = events.findIndex(
            record =>
                record.eventId === eventId &&
                record.reservationId === reservationId
        );

        if (index === -1) {
            return false;
        }

        const existing = events[index];

        // Never downgrade a completed event.

        if (existing.status === 'completed') {
            return false;
        }

        if (existing.status === 'uncertain') {
            return true;
        }

        events[index] = {
            ...existing,

            status: 'uncertain',

            updatedAt: new Date().toISOString()
        };

        await saveEvents(events);

        return true;
    });
}

// ==========================================
// RECOVER INTERRUPTED EVENTS MANUALLY
// ==========================================

// Intended for trusted server-side maintenance.
//
// This function does not resend notifications
// and does not expose stored event records.

export async function recoverPushEvents():
    Promise<number> {

    return withWriteLock(async () => {

        const events = await readEvents();

        const uncertainBefore = events.filter(
            record =>
                record.status === 'uncertain'
        ).length;

        const changed =
            recoverInterruptedEvents(events);

        if (!changed) {
            return 0;
        }

        await saveEvents(events);

        const uncertainAfter = events.filter(
            record =>
                record.status === 'uncertain'
        ).length;

        return uncertainAfter - uncertainBefore;
    });
}
