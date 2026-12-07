
<script lang="ts">
    import type { PageProps } from './$types';

    import { getLanguage } from '../../../lib/i18n/language.svelte';

    import {
        attendancePercentage,
        outstandingAmount
    } from '../../../lib/utils';

    let { data }: PageProps = $props();

    const language = getLanguage();

    const attendance = $derived(
        data.attendance
            ? attendancePercentage(
                data.attendance.present,
                data.attendance.absent,
                data.attendance.onDuty
            )
            : null
    );

    const collegeDue = $derived(
        data.fees
            ? outstandingAmount(
                data.fees.total,
                data.fees.paid
            )
            : null
    );

    const hostelDue = $derived(
        data.hostel
            ? outstandingAmount(
                data.hostel.fees,
                data.hostel.paid
            )
            : null
    );

    const summaries = $derived([
        {
            label: language.t('attendance'),
            value: attendance === null
                ? language.t('notAvailable')
                : `${attendance}%`,
            description: language.t('recordedPresence'),
            href: '/classes',
            tone: 'blue'
        },
        {
            label: language.t('academics'),
            value: data.cgpa === null
                ? language.t('notPublished')
                : data.cgpa.toFixed(2),
            description: language.t('currentCgpa'),
            href: '/exams',
            tone: 'blue'
        },
        {
            label: language.t('collegeFeesPending'),
            value: collegeDue === null
                ? language.t('notAvailable')
                : language.formatCurrency(collegeDue),
            description: collegeDue === 0
                ? language.t('noPendingBalance')
                : language.t('viewPaymentDetails'),
            href: '/fees',
            tone: collegeDue === null
                ? 'blue'
                : collegeDue > 0
                    ? 'amber'
                    : 'green'
        },
        {
            label: language.t('hostelFeesPending'),
            value: hostelDue === null
                ? language.t('notAvailable')
                : language.formatCurrency(hostelDue),
            description: hostelDue === 0
                ? language.t('noPendingBalance')
                : language.t('viewHostelDetails'),
            href: '/hostel',
            tone: hostelDue === null
                ? 'blue'
                : hostelDue > 0
                    ? 'amber'
                    : 'green'
        }
    ]);
</script>

<svelte:head>
    <title>
        {language.t('overview')} | {language.t('portalName')}
    </title>
</svelte:head>

<!-- Page heading -->

<div class="page-heading">

    <h1>{language.t('childProgress')}</h1>

    <p>{language.t('overviewDescription')}</p>

</div>

<!-- Student summary cards -->

<div class="summary-grid">

    {#each summaries as item (item.href)}

        <a
            class="summary-card"
            class:amber={item.tone === 'amber'}
            class:green={item.tone === 'green'}
            href={item.href}
        >

            <span class="summary-label">
                {item.label}
            </span>

            <strong>{item.value}</strong>

            <span class="summary-description">
                {item.description}
            </span>

            <span class="view-link">

                {language.t('viewDetails')}

                <span aria-hidden="true">›</span>

            </span>

        </a>

    {/each}

</div>

<!-- College announcements -->

<div class="lower-grid section">

    <section class="card">

        <header class="section-header">

            <!-- Static translated heading -->
            <h2>{language.t('announcements')}</h2>

            <a href="/inbox">
                {language.t('viewAll')}
            </a>

        </header>

        <div class="notices">

            {#each data.notices as notice (notice.id)}

                <a class="notice" href="/inbox">

                    <div class="notice-content">

                        <span class="notice-category">

                            {notice.category === 'General'
                                ? language.t('general')
                                : notice.category === 'Examination'
                                    ? language.t('examination')
                                    : notice.category === 'Hostel'
                                        ? language.t('hostel')
                                        : notice.category}

                        </span>

                        <h3>{notice.title}</h3>

                        <p>
                            {language.formatDate(notice.date)}
                        </p>

                    </div>

                    <span class="arrow" aria-hidden="true">
                        ›
                    </span>

                </a>

            {:else}

                <p class="muted">
                    {language.t('noAnnouncements')}
                </p>

                <p class="empty-description">
                    {language.t('noAnnouncementsDescription')}
                </p>

            {/each}

        </div>

    </section>

    <!--
        Need Help section temporarily disabled.

        Contact College and previous message links
        are hidden without deleting the original code.

        <section class="card help-card">

            <div class="help-icon" aria-hidden="true">

                <svg
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                >
                    <path d="M4 4H20V17H10L4 21Z" />
                    <path d="M8 9H16M8 13H13" />
                </svg>

            </div>

            <h2>{language.t('needHelp')}</h2>

            <p>{language.t('helpDescription')}</p>

            <a href="/query" class="button-primary full-width">
                {language.t('contactCollege')}
            </a>

            <a href="/query" class="history-link">
                {language.t('viewPreviousMessages')}
            </a>

        </section>
    -->

</div>

<style>
    /* Student summary cards */

    .summary-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
    }

    .summary-card {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
        padding: 17px 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        background: var(--surface);
        box-shadow: var(--shadow);
    }

    .summary-card:hover {
        border-color: var(--primary);
    }

    .summary-label {
        min-height: 40px;
        color: var(--muted);
        font-size: 13px;
        font-weight: 600;
        line-height: 1.7;
        overflow-wrap: anywhere;
    }

    .summary-card strong {
        color: var(--primary-dark);
        font-size: clamp(19px, 4vw, 29px);
        line-height: 1.5;
        overflow-wrap: anywhere;
    }

    .summary-card.amber strong {
        color: var(--warning);
    }

    .summary-card.green strong {
        color: var(--success);
    }

    .summary-description {
        color: var(--muted);
        font-size: 12px;
        line-height: 1.7;
    }

    .view-link {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: auto;
        padding-top: 12px;
        color: var(--primary);
        border-top: 1px solid var(--border);
        font-size: 12px;
        font-weight: 600;
    }

    .view-link span {
        font-size: 20px;
        flex-shrink: 0;
    }

    /* Announcements section */

    .lower-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 18px;
    }

    .section-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 14px;
    }

    .section-header a {
        color: var(--primary);
        font-size: 13px;
        font-weight: 600;
    }

    .notice {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 17px 0;
        border-bottom: 1px solid var(--border);
    }

    .notice:last-child {
        border-bottom: 0;
    }

    .notice-content {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .notice-category {
        color: var(--primary);
        font-size: 11px;
        font-weight: 600;
    }

    .notice h3 {
        margin-top: 5px;
        font-size: 14px;
    }

    .notice p {
        color: var(--muted);
        font-size: 12px;
        margin-top: 5px;
    }

    .arrow {
        color: var(--muted);
        font-size: 22px;
    }

    .empty-description {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
        margin-top: 8px;
    }

    /* Keyboard accessibility */

    .summary-card:focus-visible,
    .notice:focus-visible,
    .section-header a:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 3px;
        border-radius: 8px;
    }

    /*
        Need Help styles temporarily disabled.
        Original styles retained for future use.

        .help-card {
            display: grid;
            align-content: start;
            gap: 16px;
        }

        .help-icon {
            display: grid;
            place-items: center;
            width: 54px;
            height: 54px;
            border-radius: 12px;
            background: var(--primary-light);
            color: var(--primary);
        }

        .help-card p {
            color: var(--muted);
            font-size: 14px;
        }

        .history-link {
            color: var(--primary);
            text-align: center;
            font-size: 13px;
            font-weight: 600;
        }
    */

    /* Tablet layout */

    @media (min-width: 768px) {
        .summary-card {
            padding: 22px;
        }
    }

    /* Laptop layout */

    @media (min-width: 1200px) {
        .lower-grid {
            grid-template-columns: minmax(0, 1fr);
            align-items: start;
        }

        /*
            Original two-column layout retained.
            Restore when Need Help is enabled.

            .lower-grid {
                grid-template-columns:
                    minmax(0, 1.4fr)
                    minmax(0, 1fr);
                align-items: start;
            }
        */
    }

    /* Large desktop layout */

    @media (min-width: 1400px) {
        .summary-grid {
            grid-template-columns:
                repeat(4, minmax(0, 1fr));
        }
    }
</style>
