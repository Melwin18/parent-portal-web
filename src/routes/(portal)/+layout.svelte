
<script lang="ts">
    import type { LayoutProps } from './$types';
    import { page } from '$app/state';

    import Navigation from '../../lib/components/Navigation.svelte';
    import StudentAvatar from '../../lib/components/StudentAvatar.svelte';
    import StudentProfile from '../../lib/components/StudentProfile.svelte';
    import LanguageSwitcher from '../../lib/components/LanguageSwitcher.svelte';
    import PushNotifications from '../../lib/components/PushNotifications.svelte';

    import { navigation } from '../../lib/navigation';
    import { getLanguage } from '../../lib/i18n/language.svelte';

    let { data, children }: LayoutProps = $props();

    const language = getLanguage();

    // Current page title.

    const currentTitle = $derived(
        language.t(
            navigation.find(
                item => item.href === page.url.pathname
            )?.labelKey ?? 'portalName'
        )
    );

    // Detect the College Updates page.

    const isInboxPage = $derived(
        page.url.pathname === '/inbox' ||
        page.url.pathname === '/inbox/'
    );

    // ==========================================
    // UNREAD NOTIFICATION TRACKING
    // ==========================================

    let unreadCount = $state(0);

    const readCache = new Map<string, Set<string>>();

    const notificationIds = $derived(
        data.notificationIds ?? []
    );

    const storageKey = $derived(
        data.notificationStorageKey
    );

    // Read notification history for the
    // authenticated parent and selected student.

    function getReadNotifications(
        key: string
    ): Set<string> {

        try {
            const stored = localStorage.getItem(key);

            if (stored) {
                const parsed: unknown = JSON.parse(stored);

                if (Array.isArray(parsed)) {
                    const ids = new Set<string>(
                        parsed.filter(
                            (id): id is string =>
                                typeof id === 'string'
                        )
                    );

                    readCache.set(key, ids);

                    return ids;
                }
            }

            const empty = new Set<string>();

            readCache.set(key, empty);

            return empty;

        } catch {
            // Continue using in-memory storage
            // if localStorage is unavailable.

            return new Set(
                readCache.get(key) ?? []
            );
        }
    }

    // Persist viewed notification IDs.

    function saveReadNotifications(
        key: string,
        ids: Set<string>
    ): void {

        readCache.set(key, new Set(ids));

        try {
            localStorage.setItem(
                key,
                JSON.stringify([...ids])
            );

        } catch {
            // The portal must continue working
            // when browser storage is unavailable.
        }
    }

    // Calculate unread notifications.
    // Opening College Updates marks all current
    // notifications as viewed.

    function refreshUnreadCount(
        key: string,
        ids: string[],
        viewingInbox: boolean
    ): void {

        const readIds = getReadNotifications(key);

        if (viewingInbox) {

            let changed = false;

            for (const id of ids) {
                if (!readIds.has(id)) {
                    readIds.add(id);
                    changed = true;
                }
            }

            if (changed) {
                saveReadNotifications(
                    key,
                    readIds
                );
            }

            unreadCount = 0;

            return;
        }

        unreadCount = ids.filter(
            id => !readIds.has(id)
        ).length;
    }

    // Refresh whenever the selected student,
    // notification data or current route changes.

    $effect(() => {

        const key = storageKey;
        const ids = notificationIds;
        const viewingInbox = isInboxPage;

        if (!key) {
            unreadCount = 0;
            return;
        }

        refreshUnreadCount(
            key,
            ids,
            viewingInbox
        );
    });

    // Synchronize read status between browser tabs.

    function handleStorageChange(
        event: StorageEvent
    ): void {

        if (!storageKey) {
            return;
        }

        if (
            event.key !== null &&
            event.key !== storageKey
        ) {
            return;
        }

        readCache.delete(storageKey);

        refreshUnreadCount(
            storageKey,
            notificationIds,
            isInboxPage
        );
    }

    // Limit the visible badge text while retaining
    // the actual unread count for accessibility.

    const badgeText = $derived(
        unreadCount > 99
            ? '99+'
            : String(unreadCount)
    );

    const notificationLabel = $derived(
        unreadCount > 0
            ? `${language.t('openUpdates')}. ${language.t('unreadNotifications')}: ${unreadCount}`
            : language.t('openUpdates')
    );
</script>

<svelte:window onstorage={handleStorageChange} />

<!-- Keyboard accessibility -->

<a class="skip-link" href="#main-content">
    {language.t('skipToContent')}
</a>

<!-- Responsive portal navigation -->

<Navigation {unreadCount} />

<div class="workspace">

    <!-- ==========================================
         SHARED PORTAL HEADER
         ========================================== -->

    <header class="topbar">

        <div class="heading">

            <span>{language.t('collegePortal')}</span>

            <strong>{currentTitle}</strong>

        </div>

        <div class="header-actions">

            <!-- College Updates and unread badge -->

            <a
                href="/inbox"
                class="updates-button"
                aria-label={notificationLabel}
                title={notificationLabel}
            >

                <svg
                    width="23"
                    height="23"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <path d="M18 8A6 6 0 0 0 6 8C6 15 3 16 3 17H21C21 16 18 15 18 8" />

                    <path d="M10 21H14" />
                </svg>

                {#if unreadCount > 0}

                    <span
                        class="notification-badge"
                        aria-hidden="true"
                    >
                        {badgeText}
                    </span>

                {/if}

            </a>

            <!-- Initials-only student avatar -->

            <a
                href="/children"
                aria-label={language.t('switchChild')}
                title={language.t('switchChild')}
                class="child-button"
            >

                <StudentAvatar
                    name={data.student.name}
                    size={42}
                />

            </a>

        </div>

        <!-- Existing English / Tamil language switcher -->

        <div class="language-area">

            <LanguageSwitcher />

        </div>

    </header>

    <!-- ==========================================
         MAIN PORTAL CONTENT
         ========================================== -->

    <main class="content" id="main-content">

        <!-- Existing student profile -->

        <StudentProfile student={data.student} />

        <!-- Current page content -->

        <section class="page-content">

            {@render children()}

        </section>

        <!-- ======================================
             PUSH NOTIFICATION SETTINGS

             Keep the component mounted across
             authenticated portal pages.

             Display its settings card only
             on the College Updates page.

             Language synchronization remains
             active even when the card is hidden.
             ====================================== -->

        <div
            class="push-settings-area"
            hidden={!isInboxPage}
        >

            <PushNotifications />

        </div>

        <!--
            Contact College footer temporarily disabled.

            Original code retained for future use.

            <footer class="footer">

                {language.t('footerHelp')}

                <a href="/query">
                    {language.t('footerContact')}
                </a>

            </footer>
        -->

    </main>

</div>

<style>
    /* ==========================================
       ORIGINAL WORKSPACE LAYOUT
       ========================================== */

    .workspace {
        min-width: 0;
        min-height: 100dvh;
    }

    /* Keyboard accessibility */

    .skip-link {
        position: fixed;
        z-index: 100;
        top: 8px;
        left: 8px;
        transform: translateY(-160%);
        padding: 12px;
        border-radius: 8px;
        background: var(--surface);
        color: var(--primary);
    }

    .skip-link:focus {
        transform: translateY(0);
    }

    /* ==========================================
       ORIGINAL TOPBAR
       ========================================== */

    .topbar {
        position: sticky;
        top: 0;
        z-index: 30;

        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;

        gap: 12px;
        padding: 12px 16px;

        background: var(--surface);
        border-bottom: 1px solid var(--border);
    }

    .heading {
        display: grid;
        gap: 4px;
        min-width: 0;
    }

    .heading span {
        color: var(--muted);
        font-size: 11px;
        font-weight: 600;
        line-height: 1.7;
    }

    .heading strong {
        color: var(--text);
        font-size: 19px;
        line-height: 1.5;
        overflow-wrap: anywhere;
    }

    /* ==========================================
       HEADER ACTIONS
       ========================================== */

    .header-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-shrink: 0;
        gap: 10px;
    }

    .updates-button,
    .child-button {
        display: grid;
        place-items: center;
        min-width: 44px;
        min-height: 44px;
    }

    .updates-button {
        position: relative;

        color: var(--primary);
        background: var(--primary-light);
        border-radius: 10px;
    }

    /* Unread notification badge */

    .notification-badge {
        position: absolute;
        top: -5px;
        right: -5px;

        display: inline-flex;
        align-items: center;
        justify-content: center;

        min-width: 20px;
        height: 20px;
        padding: 0 5px;

        border: 2px solid var(--surface);
        border-radius: 999px;

        background: #dc2626;
        color: #ffffff;

        font-size: 10px;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;

        pointer-events: none;
    }

    .updates-button:focus-visible,
    .child-button:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 3px;
        border-radius: 10px;
    }

    /* ==========================================
       ORIGINAL LANGUAGE SWITCHER AREA
       ========================================== */

    .language-area {
        grid-column: 1 / -1;
        display: flex;
        justify-content: flex-end;
        min-width: 0;
    }

    /* ==========================================
       ORIGINAL CONTENT LAYOUT
       ========================================== */

    .content {
        width: 100%;
        max-width: 1440px;
        margin: auto;
        padding: 18px 16px;

        padding-bottom: calc(
            120px + env(safe-area-inset-bottom)
        );
    }

    #main-content {
        scroll-margin-top: 150px;
    }

    .page-content {
        min-width: 0;
        margin-top: 26px;
    }

    /* ==========================================
       PUSH NOTIFICATION SETTINGS
       ========================================== */

    .push-settings-area {
        min-width: 0;
        margin-top: 20px;
    }

    /* Ensure hidden settings do not occupy space
       or interfere with existing page layouts. */

    .push-settings-area[hidden] {
        display: none;
    }

    /* ==========================================
       ORIGINAL FOOTER
       Temporarily disabled.
       ========================================== */

    /*
    .footer {
        padding: 24px 0 6px;
        color: var(--muted);
        text-align: center;
        font-size: 12px;
        line-height: 1.8;
    }

    .footer a {
        color: var(--primary);
        text-decoration: underline;
    }
    */

    /* ==========================================
       ORIGINAL TABLET RESPONSIVE LAYOUT
       ========================================== */

    @media (min-width: 768px) {

        .topbar {
            grid-template-columns:
                minmax(0, 1fr)
                auto
                auto;
        }

        .header-actions {
            grid-column: 3;
            grid-row: 1;
        }

        .language-area {
            grid-column: 2;
            grid-row: 1;
        }

        .content {
            padding-inline: 24px;
        }
    }

    /* ==========================================
       ORIGINAL LAPTOP AND DESKTOP LAYOUT
       ========================================== */

    @media (min-width: 1024px) {

        .workspace {
            margin-left: 250px;
        }

        .topbar {
            min-height: 74px;
            padding: 15px 28px;
            gap: 20px;
        }

        .content {
            padding: 28px;
        }

        #main-content {
            scroll-margin-top: 100px;
        }
    }
</style>
