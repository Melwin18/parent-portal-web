
/// <reference lib="webworker" />

export {};

const worker = self as unknown as ServiceWorkerGlobalScope;

// ==========================================
// APPLICATION CONFIGURATION
// ==========================================

const APP_NAME = 'Parent Portal';

const INBOX_URL = new URL(
    '/inbox',
    worker.location.origin
).href;

const ICON_URL = new URL(
    '/icons/icon-192.png',
    worker.location.origin
).href;

// ==========================================
// SERVICE WORKER INSTALLATION
// ==========================================

worker.addEventListener('install', (event) => {
    event.waitUntil(worker.skipWaiting());
});

// ==========================================
// SERVICE WORKER ACTIVATION
// ==========================================

worker.addEventListener('activate', (event) => {
    event.waitUntil(
        worker.clients.claim()
    );
});

// ==========================================
// PRIVATE DATA PROTECTION
// ==========================================

// Intentionally no fetch event listener.
//
// All application requests continue through
// the browser's normal network and HTTP cache
// policies.
//
// Do not cache:
// - Student profiles
// - Attendance records
// - Examination results
// - College fees
// - Hostel information
// - Authenticated HTML pages
// - API responses
// - OTP requests
// - Session information
//
// No Cache Storage operations are performed.

// ==========================================
// PUSH NOTIFICATION PAYLOAD
// ==========================================

type NotificationLanguage = 'en' | 'ta';

function getNotificationLanguage(
    event: PushEvent
): NotificationLanguage {
    try {
        const payload: unknown = event.data?.json();

        if (
            payload &&
            typeof payload === 'object' &&
            'language' in payload &&
            payload.language === 'ta'
        ) {
            return 'ta';
        }
    } catch {
        // Missing or invalid payload.
        // Fall back to English.
    }

    return 'en';
}

// ==========================================
// BACKGROUND PUSH NOTIFICATIONS
// ==========================================

worker.addEventListener('push', (event) => {
    const language = getNotificationLanguage(event);

    // Display only a generic notification.
    // Never expose private student information
    // on the device's lock screen.

    const title = language === 'ta'
        ? 'பெற்றோர் இணையதளம்'
        : APP_NAME;

    const body = language === 'ta'
        ? 'கல்லூரியிலிருந்து புதிய அறிவிப்பு வந்துள்ளது. விவரங்களைக் காண திறக்கவும்.'
        : 'You have a new college update. Open the portal to view details.';

    const options: NotificationOptions = {
        body,
        icon: ICON_URL,
        lang: language,
        dir: 'ltr',
        tag: 'parent-portal-update'
    };

    event.waitUntil(
        worker.registration.showNotification(
            title,
            options
        )
    );
});

// ==========================================
// OPEN COLLEGE UPDATES
// ==========================================

async function openCollegeUpdates(): Promise<void> {
    const windows = await worker.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
    });

    // Reuse the portal window if /inbox
    // is already open.

    for (const client of windows) {
        if (client.url === INBOX_URL) {
            try {
                await client.focus();
                return;
            } catch {
                // Continue if the window is unavailable.
            }
        }
    }

    // Navigate an existing same-origin portal
    // window to the College Updates page.

    for (const client of windows) {
        const url = new URL(client.url);

        if (url.origin !== worker.location.origin) {
            continue;
        }

        try {
            const navigatedClient =
                await client.navigate(INBOX_URL);

            if (navigatedClient) {
                await navigatedClient.focus();
                return;
            }
        } catch {
            // Open a new window if navigation fails.
        }
    }

    // No existing portal window is available.

    await worker.clients.openWindow(INBOX_URL);
}

// ==========================================
// NOTIFICATION CLICK HANDLER
// ==========================================

worker.addEventListener(
    'notificationclick',
    (event) => {
        event.notification.close();

        event.waitUntil(
            openCollegeUpdates()
        );
    }
);
