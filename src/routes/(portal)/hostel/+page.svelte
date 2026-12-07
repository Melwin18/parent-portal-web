
<script lang="ts">
    import type { PageProps } from './$types';

    import StatCard from '../../../lib/components/StatCard.svelte';

    import { getLanguage } from '../../../lib/i18n/language.svelte';
    import { outstandingAmount } from '../../../lib/utils';

    let { data }: PageProps = $props();

    const language = getLanguage();

    const hostel = $derived(data.hostel);

    // Calculate the pending hostel fee balance.
    const pending = $derived(
        hostel
            ? outstandingAmount(
                hostel.fees,
                hostel.paid
            )
            : null
    );

    // ==========================================
    // OFFICIAL HOSTEL CONTACT DETAILS
    // Source: Loyola College official website
    // ==========================================

    const hostelContacts = {
        Male: {
            phones: [
                {
                    display: '044-28178352',
                    value: '+914428178352'
                }
            ],

            website:
                'https://www.loyolacollege.edu/menshostel/contact-dept'
        },

        Female: {
            phones: [
                {
                    display: '044-28178452',
                    value: '+914428178452'
                },
                {
                    display: '044-28175457',
                    value: '+914428175457'
                }
            ],

            website:
                'https://www.loyolacollege.edu/womenshostel/contact-dept'
        }
    };

    // Select contact details only for hostel students.
    // Never infer gender from a student's name.

    const hostelContact = $derived(
        !hostel
            ? null
            : data.gender === 'Male'
                ? hostelContacts.Male
                : data.gender === 'Female'
                    ? hostelContacts.Female
                    : null
    );

    // Display the hostel name in the selected language.

    const hostelName = $derived(
        data.gender === 'Male'
            ? language.t('mensHostel')
            : data.gender === 'Female'
                ? language.t('womensHostel')
                : hostel?.name ?? ''
    );

    const hostelAddress = $derived(
        language.current === 'ta'
            ? 'லயோலா கல்லூரி வளாகம், நுங்கம்பாக்கம், சென்னை - 600034.'
            : 'Loyola College Campus, Nungambakkam, Chennai - 600034.'
    );
</script>

<svelte:head>
    <title>
        {language.t('hostelDetails')} |
        {language.t('portalName')}
    </title>
</svelte:head>

<!--
    Hostel content is displayed only when the student
    has an existing hostel enrollment record.

    Non-hostel students will see no hostel page content.
-->

{#if hostel && pending !== null}

    <!-- Page heading -->

    <div class="page-heading">

        <h1>{language.t('hostelDetails')}</h1>

        <p>{language.t('hostelDescription')}</p>

    </div>

    <!-- ==========================================
         HOSTEL HEADER
         ========================================== -->

    <section class="card hostel-header">

        <div class="hostel-icon" aria-hidden="true">

            <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
            >
                <rect
                    x="4"
                    y="3"
                    width="16"
                    height="18"
                    rx="1"
                />

                <path
                    d="M8 7H10M14 7H16M8 11H10M14 11H16M10 21V17H14V21"
                />
            </svg>

        </div>

        <div class="hostel-heading">

            <h2>{hostelName}</h2>

            <p>
                {hostel.block} ·
                {language.t('roomNumber')}
                {hostel.room}
            </p>

        </div>

    </section>

    <!-- ==========================================
         PENDING HOSTEL FEES
         ========================================== -->

    <section
        class="balance-card section"
        class:cleared={pending === 0}
    >

        <span>
            {language.t('hostelFeesPending')}
        </span>

        <strong>
            {language.formatCurrency(pending)}
        </strong>

        <p>
            {pending === 0
                ? language.t('noPendingBalance')
                : language.t('hostelBalanceDescription')}
        </p>

    </section>

    <!-- ==========================================
         HOSTEL FEES SUMMARY
         ========================================== -->

    <div class="grid grid-two section">

        <StatCard
            label={language.t('totalHostelFees')}
            value={language.formatCurrency(hostel.fees)}
        />

        <StatCard
            label={language.t('amountPaid')}
            value={language.formatCurrency(hostel.paid)}
            tone="success"
        />

    </div>

    <!-- ==========================================
         ROOM AND HOSTEL CONTACT DETAILS
         ========================================== -->

    <div class="grid grid-two section">

        <!-- Existing room information -->

        <section class="card">

            <h2 class="card-title">
                {language.t('roomInformation')}
            </h2>

            <dl class="details-list">

                <div>

                    <dt>
                        {language.t('hostelName')}
                    </dt>

                    <dd>{hostelName}</dd>

                </div>

                <div>

                    <dt>
                        {language.t('block')}
                    </dt>

                    <dd>{hostel.block}</dd>

                </div>

                <div>

                    <dt>
                        {language.t('roomNumber')}
                    </dt>

                    <dd>{hostel.room}</dd>

                </div>

            </dl>

        </section>

        <!-- ======================================
             WARDEN INFORMATION
             Temporarily disabled.

             Original code retained for future use.

        <section class="card">

            <h2 class="card-title">
                {language.t('wardenInformation')}
            </h2>

            <dl class="details-list">

                <div>

                    <dt>
                        {language.t('wardenName')}
                    </dt>

                    <dd>
                        {hostel.warden ??
                            language.t('notProvided')}
                    </dd>

                </div>

                <div>

                    <dt>
                        {language.t('contactNumber')}
                    </dt>

                    <dd>
                        {hostel.contact ??
                            language.t('notProvided')}
                    </dd>

                </div>

            </dl>

            <a
                href="/query"
                class="button-secondary full-width contact"
            >
                {language.t('contactCollege')}
            </a>

        </section>

        ======================================= -->

        <!-- ======================================
             OFFICIAL HOSTEL CONTACT DETAILS
             ====================================== -->

        {#if hostelContact}

            <section class="card hostel-contact">

                <h2 class="card-title">
                    {language.t('hostelContactDetails')}
                </h2>

                <div class="contact-heading">

                    <div
                        class="contact-icon"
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
                            <rect
                                x="4"
                                y="3"
                                width="16"
                                height="18"
                                rx="2"
                            />

                            <path d="M8 7h2m4 0h2M8 11h2m4 0h2M10 21v-6h4v6" />
                        </svg>

                    </div>

                    <div>

                        <h3>{hostelName}</h3>

                        <p>
                            {language.t('hostelOffice')}
                        </p>

                    </div>

                </div>

                <dl class="contact-list">

                    <!-- Official contact numbers -->

                    <div class="contact-row">

                        <dt>

                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.7"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <path
                                    d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.2 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72l.52 3a2 2 0 0 1-.57 2.11L7.79 10.1a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.57l3 .52A2 2 0 0 1 22 16.92Z"
                                />
                            </svg>

                            {language.t('contactNumber')}

                        </dt>

                        <dd>

                            {#each hostelContact.phones as phone (phone.value)}

                                <a
                                    class="phone-link"
                                    href={`tel:${phone.value}`}
                                >
                                    {phone.display}
                                </a>

                            {/each}

                        </dd>

                    </div>

                    <!-- Hostel address -->

                    <div class="contact-row">

                        <dt>

                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.7"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />

                                <circle
                                    cx="12"
                                    cy="10"
                                    r="3"
                                />
                            </svg>

                            {language.t('address')}

                        </dt>

                        <dd>{hostelAddress}</dd>

                    </div>

                    <!-- Official hostel website -->

                    <div class="contact-row">

                        <dt>

                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.7"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <circle
                                    cx="12"
                                    cy="12"
                                    r="10"
                                />

                                <path d="M2 12h20" />

                                <ellipse
                                    cx="12"
                                    cy="12"
                                    rx="4"
                                    ry="10"
                                />
                            </svg>

                            {language.t('website')}

                        </dt>

                        <dd>

                            <a
                                class="website-link"
                                href={hostelContact.website}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {language.t('visitWebsite')}

                                <span aria-hidden="true">
                                    ↗
                                </span>
                            </a>

                        </dd>

                    </div>

                </dl>

                <!-- Direct call button -->

                <a
                    class="button-primary full-width contact"
                    href={`tel:${hostelContact.phones[0].value}`}
                >

                    <svg
                        width="19"
                        height="19"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.2 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72l.52 3a2 2 0 0 1-.57 2.11L7.79 10.1a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.57l3 .52A2 2 0 0 1 22 16.92Z" />
                    </svg>

                    {language.t('callHostel')}

                </a>

            </section>

        {:else}

            <!--
                Hostel student with unknown gender.
                Do not display the wrong hostel contacts.
            -->

            <section class="card">

                <h2 class="card-title">
                    {language.t('hostelContactDetails')}
                </h2>

                <p class="muted">
                    {language.t('hostelContactUnavailable')}
                </p>

            </section>

        {/if}

    </div>

    <!-- ==========================================
         NEED HELP
         Retained exclusively on the Hostel page.
         ========================================== -->

    <section class="card section help-card">

        <div class="help-icon" aria-hidden="true">

            <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
            >
                <circle cx="12" cy="12" r="9" />

                <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4" />

                <path d="M12 17h.01" />
            </svg>

        </div>

        <div class="help-content">

            <h2>
                {language.t('needHelp')}
            </h2>

            <p>
                {language.t('hostelHelpDescription')}
            </p>

            {#if hostelContact}

                <a
                    class="help-phone"
                    href={`tel:${hostelContact.phones[0].value}`}
                >
                    {hostelContact.phones[0].display}
                </a>

            {/if}

        </div>

        {#if hostelContact}

            <a
                class="button-secondary help-button"
                href={`tel:${hostelContact.phones[0].value}`}
            >
                {language.t('callHostel')}
            </a>

        {/if}

        <!--
            Contact College page is temporarily hidden.

            <a
                href="/query"
                class="button-secondary full-width"
            >
                {language.t('contactCollege')}
            </a>
        -->

    </section>

{/if}

<!--
    Original non-hostel empty state is disabled.

    <section class="card">

        <EmptyState
            title={language.t('hostelUnavailable')}
            message={language.t('hostelUnavailableDescription')}
        />

        <a
            href="/query"
            class="button-secondary full-width"
        >
            {language.t('contactCollege')}
        </a>

    </section>
-->

<style>
    /* ==========================================
       ORIGINAL HOSTEL HEADER
       ========================================== */

    .hostel-header {
        display: flex;
        align-items: center;
        gap: 17px;
    }

    .hostel-icon {
        display: grid;
        place-items: center;

        width: 64px;
        height: 64px;
        flex-shrink: 0;

        border-radius: 14px;
        background: var(--primary-light);
        color: var(--primary);
    }

    .hostel-heading {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .hostel-header p {
        margin-top: 6px;
        color: var(--muted);
        font-size: 14px;
        line-height: 1.7;
    }

    /* ==========================================
       ORIGINAL HOSTEL FEE BALANCE
       ========================================== */

    .balance-card {
        display: grid;
        gap: 12px;

        padding: 24px;

        border: 1px solid #fed7aa;
        border-radius: var(--radius);

        background: var(--warning-light);
        color: var(--warning);
    }

    .balance-card span {
        font-size: 14px;
        font-weight: 600;
        line-height: 1.8;
    }

    .balance-card strong {
        font-size: clamp(32px, 6vw, 42px);
        line-height: 1.3;
        overflow-wrap: anywhere;
    }

    .balance-card p {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
    }

    .balance-card.cleared {
        border-color: #bbf7d0;
        background: var(--success-light);
        color: var(--success);
    }

    /* ==========================================
       OFFICIAL HOSTEL CONTACT DETAILS
       ========================================== */

    .hostel-contact {
        min-width: 0;
    }

    .contact-heading {
        display: flex;
        align-items: center;
        gap: 12px;

        margin-bottom: 18px;
        padding: 14px;

        background: var(--primary-light);
        border-radius: 10px;
    }

    .contact-icon {
        display: grid;
        place-items: center;

        width: 44px;
        height: 44px;
        flex-shrink: 0;

        background: var(--surface);
        color: var(--primary);

        border-radius: 9px;
    }

    .contact-heading h3 {
        color: var(--primary-dark);
        font-size: 15px;
        line-height: 1.7;
        overflow-wrap: anywhere;
    }

    .contact-heading p {
        color: var(--muted);
        font-size: 12px;
        margin-top: 5px;
        line-height: 1.7;
    }

    .contact-list {
        display: grid;
    }

    .contact-row {
        display: grid;
        gap: 10px;

        padding: 15px 0;
        border-bottom: 1px solid var(--border);
    }

    .contact-row:last-child {
        border-bottom: none;
    }

    .contact-row dt {
        display: flex;
        align-items: center;
        gap: 9px;

        color: var(--muted);
        font-size: 13px;
        font-weight: 500;
    }

    .contact-row dt svg {
        color: var(--primary);
        flex-shrink: 0;
    }

    .contact-row dd {
        display: grid;
        gap: 7px;

        padding-left: 27px;
        margin: 0;

        font-size: 14px;
        line-height: 1.8;

        overflow-wrap: anywhere;
    }

    .phone-link,
    .website-link,
    .help-phone {
        color: var(--primary);
        font-weight: 600;
    }

    .phone-link {
        width: fit-content;
        min-height: 32px;
        display: inline-flex;
        align-items: center;
    }

    .website-link {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        width: fit-content;
    }

    .phone-link:hover,
    .website-link:hover,
    .help-phone:hover {
        text-decoration: underline;
    }

    .contact {
        display: flex;
        align-items: center;
        justify-content: center;

        gap: 9px;
        min-height: 44px;

        margin-top: 20px;
    }

    .contact svg {
        flex-shrink: 0;
    }

    /* ==========================================
       NEED HELP
       Only on the Hostel page.
       ========================================== */

    .help-card {
        display: flex;
        align-items: flex-start;
        flex-wrap: wrap;

        gap: 16px;
    }

    .help-icon {
        display: grid;
        place-items: center;

        width: 48px;
        height: 48px;
        flex-shrink: 0;

        color: var(--primary);
        background: var(--primary-light);
        border-radius: 12px;
    }

    .help-content {
        flex: 1;
        min-width: 0;
    }

    .help-content h2 {
        font-size: 16px;
        line-height: 1.7;
    }

    .help-content p {
        margin-top: 6px;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
    }

    .help-phone {
        display: inline-flex;
        align-items: center;
        margin-top: 8px;
        min-height: 32px;
        font-size: 14px;
    }

    .help-button {
        width: 100%;
        min-height: 44px;

        display: flex;
        align-items: center;
        justify-content: center;

        text-align: center;
    }

    /* ==========================================
       KEYBOARD ACCESSIBILITY
       ========================================== */

    .phone-link:focus-visible,
    .website-link:focus-visible,
    .help-phone:focus-visible,
    .help-button:focus-visible,
    .contact:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 3px;
        border-radius: 6px;
    }

    /* ==========================================
       SMALL MOBILE SCREENS
       ========================================== */

    @media (max-width: 380px) {
        .hostel-icon {
            width: 50px;
            height: 50px;
        }

        .hostel-header {
            gap: 12px;
        }

        .balance-card {
            padding: 18px;
        }

        .contact-row dd {
            padding-left: 0;
        }
    }

    /* ==========================================
       TABLET AND LAPTOP LAYOUT
       ========================================== */

    @media (min-width: 768px) {
        .help-card {
            align-items: center;
        }

        .help-button {
            width: auto;
            flex-shrink: 0;
        }
    }
</style>
