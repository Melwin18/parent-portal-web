
<script lang="ts">
    import type { PageProps } from './$types';

    import EmptyState from '../../../lib/components/EmptyState.svelte';

    import { getLanguage } from '../../../lib/i18n/language.svelte';
    import type { TranslationKey } from '../../../lib/i18n/en';

    let { data }: PageProps = $props();

    const language = getLanguage();

    type NoticeMessage = PageProps['data']['messages'][number];

    let filter = $state('All');

    // ==========================================
    // CATEGORY FILTER
    // ==========================================

    const categories = $derived([
        'All',

        ...new Set(
            data.messages.map(message => message.category)
        )
    ]);

    const categoryKeys: Record<string, TranslationKey> = {
        All: 'allUpdates',
        General: 'general',
        Examination: 'examination',
        Academic: 'academics',
        Attendance: 'attendance',
        Fees: 'fees',
        Hostel: 'hostel',
        Suggestion: 'suggestion',
        'Query Reply': 'queryReply',
        Other: 'other'
    };

    function categoryLabel(category: string): string {
        const key = categoryKeys[category];

        return key
            ? language.t(key)
            : category;
    }

    // ==========================================
    // COLLEGE ANNOUNCEMENTS
    // ==========================================

    const announcements = $derived(
        data.announcements.filter(message =>
            filter === 'All' ||
            message.category === filter
        )
    );

    // ==========================================
    // NOTIFICATIONS
    // ==========================================

    const notifications = $derived(
        data.notifications.filter(message =>
            filter === 'All' ||
            message.category === filter
        )
    );

    // Reset the filter if the selected student's
    // data does not contain the selected category.

    $effect(() => {
        if (!categories.includes(filter)) {
            filter = 'All';
        }
    });

    // Notification read tracking is handled by
    // the shared portal +layout.svelte.
    //
    // Opening /inbox automatically clears the
    // unread badge and saves the viewed notice IDs.
    //
    // Do not create another notification store here.
</script>

<svelte:head>
    <title>
        {language.t('collegeUpdates')} |
        {language.t('portalName')}
    </title>
</svelte:head>

<!-- ==========================================
     PAGE HEADING
     ========================================== -->

<div class="page-heading">

    <h1>
        {language.t('collegeUpdates')}
    </h1>

    <p>
        {language.t('updatesDescription')}
    </p>

</div>

<!-- ==========================================
     CATEGORY FILTER
     ========================================== -->

<section class="card filter-card">

    <div class="list-header">

        <div>

            <h2>
                {language.t('allUpdates')}
            </h2>

            <p>
                {announcements.length + notifications.length}
            </p>

        </div>

        <div class="field filter">

            <label for="notice-filter">
                {language.t('category')}
            </label>

            <select
                id="notice-filter"
                bind:value={filter}
            >

                {#each categories as category (category)}

                    <option value={category}>

                        {categoryLabel(category)}

                    </option>

                {/each}

            </select>

        </div>

    </div>

</section>

<!-- ==========================================
     REUSABLE NOTICE CARD
     ========================================== -->

{#snippet noticeCard(
    message: NoticeMessage,
    isAnnouncement: boolean
)}

    <details class="notice">

        <summary>

            <div
                class="notice-icon"
                class:announcement-icon={isAnnouncement}
                aria-hidden="true"
            >

                {#if isAnnouncement}

                    <!-- Announcement megaphone icon -->

                    <svg
                        width="23"
                        height="23"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.7"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    >

                        <path d="M3 11v2a2 2 0 0 0 2 2h3l8 4V5l-8 4H5a2 2 0 0 0-2 2Z" />

                        <path d="m8 15 2 5" />

                        <path d="M19 9l2-2M19 15l2 2" />

                    </svg>

                {:else}

                    <!-- Notification bell icon -->

                    <svg
                        width="23"
                        height="23"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.7"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    >

                        <path d="M18 8A6 6 0 0 0 6 8C6 15 3 16 3 17H21C21 16 18 15 18 8" />

                        <path d="M10 21H14" />

                    </svg>

                {/if}

            </div>

            <div class="notice-info">

                <span class="category">

                    {categoryLabel(message.category)}

                </span>

                <h3>{message.title}</h3>

                <time datetime={message.date}>

                    {language.formatDate(message.date)}

                </time>

            </div>

            <span class="arrow" aria-hidden="true">
                ›
            </span>

        </summary>

        <div class="message-body">

            {message.message}

        </div>

    </details>

{/snippet}

<!-- ==========================================
     1. COLLEGE ANNOUNCEMENTS
     ========================================== -->

<section class="card section announcements-section">

    <header class="section-header">

        <div class="section-heading">

            <div
                class="section-icon announcement-icon"
                aria-hidden="true"
            >

                <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >

                    <path d="M3 11v2a2 2 0 0 0 2 2h3l8 4V5l-8 4H5a2 2 0 0 0-2 2Z" />

                    <path d="m8 15 2 5" />

                    <path d="M19 9l2-2M19 15l2 2" />

                </svg>

            </div>

            <div>

                <h2>
                    {language.t('collegeAnnouncements')}
                </h2>

                <p>
                    {language.t('collegeAnnouncementsDescription')}
                </p>

            </div>

        </div>

        <span class="section-count">

            {announcements.length}

        </span>

    </header>

    <div class="notice-list">

        {#each announcements as message (message.id)}

            {@render noticeCard(message, true)}

        {:else}

            <EmptyState
                title={language.t('noAnnouncements')}
                message={language.t('noAnnouncementsDescription')}
            />

        {/each}

    </div>

</section>

<!-- ==========================================
     2. NOTIFICATIONS
     ========================================== -->

<section class="card section notifications-section">

    <header class="section-header">

        <div class="section-heading">

            <div
                class="section-icon notification-icon"
                aria-hidden="true"
            >

                <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >

                    <path d="M18 8A6 6 0 0 0 6 8C6 15 3 16 3 17H21C21 16 18 15 18 8" />

                    <path d="M10 21H14" />

                </svg>

            </div>

            <div>

                <h2>
                    {language.t('notifications')}
                </h2>

                <p>
                    {language.t('notificationsDescription')}
                </p>

            </div>

        </div>

        <!-- Total displayed notifications.
             This is not the unread count. -->

        <span class="section-count">

            {notifications.length}

        </span>

    </header>

    <div class="notice-list">

        {#each notifications as message (message.id)}

            {@render noticeCard(message, false)}

        {:else}

            <EmptyState
                title={language.t('noNotifications')}
                message={language.t('noNotificationsDescription')}
            />

        {/each}

    </div>

</section>

<!-- ==========================================
     CONTACT COLLEGE REPLIES
     Temporarily disabled.

     Original reply rendering logic retained.

     {#each data.messages.filter(
         message => message.category === 'Query Reply'
     ) as message (message.id)}

         {@render noticeCard(message, false)}

     {/each}

     ========================================== -->

<!--
    ==========================================
    NEED HELP
    Temporarily disabled on College Updates.

    Original section retained for future use.

    <section class="card section help">

        <h3>{language.t('needHelp')}</h3>

        <a href="/query" class="button-secondary">
            {language.t('contactCollege')}
        </a>

    </section>

    ==========================================
-->

<style>
    /* ==========================================
       CATEGORY FILTER
       Original responsive filter retained.
       ========================================== */

    .list-header {
        display: flex;
        align-items: end;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 18px;
    }

    .list-header p {
        margin-top: 5px;
        color: var(--muted);
        font-size: 13px;
    }

    .filter {
        width: 100%;
    }

    .filter select {
        min-height: 44px;
    }

    /* ==========================================
       SECTION HEADINGS
       ========================================== */

    .section-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 14px;
        margin-bottom: 22px;
    }

    .section-heading {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        min-width: 0;
    }

    .section-heading > div:last-child {
        min-width: 0;
    }

    .section-heading h2 {
        font-size: 17px;
        line-height: 1.7;
        overflow-wrap: anywhere;
    }

    .section-heading p {
        margin-top: 5px;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
        overflow-wrap: anywhere;
    }

    .section-icon {
        display: grid;
        place-items: center;
        flex-shrink: 0;

        width: 44px;
        height: 44px;

        border-radius: 10px;
    }

    .announcement-icon {
        background: var(--primary-light);
        color: var(--primary);
    }

    .notification-icon {
        background: var(--primary-light);
        color: var(--primary);
    }

    .section-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        min-width: 30px;
        min-height: 30px;
        padding: 4px 9px;

        border: 1px solid var(--border);
        border-radius: 999px;

        background: var(--background);
        color: var(--muted);

        font-size: 12px;
        font-weight: 600;
    }

    /* ==========================================
       ORIGINAL NOTICE LIST
       ========================================== */

    .notice-list {
        display: grid;
        gap: 14px;
    }

    .notice {
        min-width: 0;
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow: hidden;
    }

    .notice summary {
        display: flex;
        align-items: start;
        gap: 13px;
        padding: 17px;
        cursor: pointer;
        list-style: none;
    }

    .notice summary::-webkit-details-marker {
        display: none;
    }

    .notice summary:hover {
        background: var(--background);
    }

    .notice summary:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: -3px;
        border-radius: 10px;
    }

    .notice-icon {
        display: grid;
        place-items: center;
        flex-shrink: 0;

        width: 44px;
        height: 44px;

        border-radius: 10px;
        background: var(--primary-light);
        color: var(--primary);
    }

    .notice-info {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .category {
        display: block;
        color: var(--primary-dark);
        font-size: 11px;
        font-weight: 600;
        margin-bottom: 6px;
    }

    .notice-info h3 {
        font-size: 15px;
        line-height: 1.7;
    }

    time {
        display: block;
        margin-top: 7px;
        color: var(--muted);
        font-size: 12px;
    }

    .arrow {
        flex-shrink: 0;
        color: var(--muted);
        font-size: 24px;
    }

    .notice[open] .arrow {
        transform: rotate(90deg);
    }

    .notice[open] summary {
        background: var(--primary-light);
    }

    .message-body {
        padding: 20px;
        border-top: 1px solid var(--border);
        color: var(--text);
        font-size: 15px;
        line-height: 1.8;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    /* ==========================================
       NEED HELP
       Original styles temporarily disabled.
       ========================================== */

    /*
    .help {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 18px;
    }
    */

    /* ==========================================
       SMALL MOBILE SCREENS
       ========================================== */

    @media (max-width: 380px) {
        .notice summary {
            gap: 10px;
            padding: 13px;
        }

        .notice-icon,
        .section-icon {
            width: 36px;
            height: 36px;
        }

        .section-heading {
            gap: 9px;
        }

        .section-heading h2 {
            font-size: 15px;
        }

        .message-body {
            padding: 16px;
            font-size: 14px;
        }
    }

    /* ==========================================
       TABLET AND LAPTOP
       Original breakpoint retained.
       ========================================== */

    @media (min-width: 768px) {
        .filter {
            width: 220px;
        }

        .notice summary {
            padding: 22px;
        }

        .message-body {
            padding: 24px;
        }

        .section-heading h2 {
            font-size: 19px;
        }
    }
</style>
