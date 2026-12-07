
<script lang="ts">
    import type { PageProps } from './$types';

    import EmptyState from '../../../lib/components/EmptyState.svelte';

    import { getLanguage } from '../../../lib/i18n/language.svelte';
    import { outstandingAmount } from '../../../lib/utils';

    let { data }: PageProps = $props();

    const language = getLanguage();

    const fees = $derived(data.fees);

    // Calculate the remaining college fee balance.
    const pending = $derived(
        fees
            ? outstandingAmount(fees.total, fees.paid)
            : null
    );

    // Calculate payment completion percentage.
    const paymentPercentage = $derived(
        fees && fees.total > 0
            ? Math.min(
                100,
                Math.max(
                    0,
                    (fees.paid / fees.total) * 100
                )
            )
            : 0
    );

    // Display the latest payments first.
    const payments = $derived(
        [...(fees?.payments ?? [])]
            .sort((a, b) =>
                b.date.localeCompare(a.date)
            )
    );

    // Translate the existing payment status values.
    function paymentStatus(status: string): string {
        switch (status) {
            case 'Paid':
                return language.t('paid');

            case 'Pending':
                return language.t('pending');

            case 'Failed':
                return language.t('failed');

            default:
                return status;
        }
    }

    function formatPercentage(value: number): string {
        return new Intl.NumberFormat(
            language.current === 'ta'
                ? 'ta-IN'
                : 'en-IN',
            {
                maximumFractionDigits: 1
            }
        ).format(value) + '%';
    }
</script>

<svelte:head>
    <title>
        {language.t('collegeFees')} |
        {language.t('portalName')}
    </title>
</svelte:head>

<!-- Page heading -->

<div class="page-heading">

    <h1>{language.t('collegeFees')}</h1>

    <p>{language.t('feesDescription')}</p>

</div>

{#if fees && pending !== null}

    <div class="fees-layout">

        <!-- ==================================
             1. OVERALL FEES
             ================================== -->

        <section class="card overall-fees">

            <h2 class="card-title">
                {language.t('overallFees')}
            </h2>

            <p class="section-description">
                {language.t('overallFeesDescription')}
            </p>

            <!-- Total college fee amount -->

            <div class="total-fee-card">

                <span>
                    {language.t('totalFees')}
                </span>

                <strong>
                    {language.formatCurrency(fees.total)}
                </strong>

            </div>

            <!-- Pending balance -->

            <div
                class="balance-card"
                class:cleared={pending === 0}
            >

                <span>
                    {language.t('pendingAmount')}
                </span>

                <strong>
                    {language.formatCurrency(pending)}
                </strong>

                <p>
                    {pending === 0
                        ? language.t('noPendingBalance')
                        : language.t('feeBalanceDescription')}
                </p>

            </div>

        </section>

        <!-- ==================================
             2. AMOUNT PAID
             ================================== -->

        <section class="card amount-paid">

            <h2 class="card-title">
                {language.t('amountPaid')}
            </h2>

            <p class="section-description">
                {language.t('amountPaidDescription')}
            </p>

            <div class="paid-card">

                <span>
                    {language.t('totalAmountPaid')}
                </span>

                <strong>
                    {language.formatCurrency(fees.paid)}
                </strong>

            </div>

            <!-- Payment progress -->

            {#if fees.total > 0}

                <div class="payment-progress">

                    <div class="progress-heading">

                        <span>
                            {language.t('paymentProgress')}
                        </span>

                        <strong>
                            {formatPercentage(
                                paymentPercentage
                            )}
                        </strong>

                    </div>

                    <div
                        class="progress-track"
                        role="progressbar"
                        aria-label={language.t('paymentProgress')}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={paymentPercentage}
                        aria-valuetext={formatPercentage(paymentPercentage)}
                    >

                        <div
                            class="progress-fill"
                            style:width={`${paymentPercentage}%`}
                        ></div>

                    </div>

                    <div class="progress-labels">

                        <span>
                            {language.formatCurrency(fees.paid)}
                        </span>

                        <span>
                            {language.formatCurrency(fees.total)}
                        </span>

                    </div>

                </div>

            {/if}

            <!-- Payment completion status -->

            {#if pending === 0}

                <div class="payment-indicator complete">

                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <circle cx="12" cy="12" r="9" />

                        <path d="m8 12 3 3 5-6" />
                    </svg>

                    <span>
                        {language.t('fullyPaid')}
                    </span>

                </div>

            {:else}

                <div class="payment-indicator incomplete">

                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <circle cx="12" cy="12" r="9" />

                        <path d="M12 7v5l3 2" />
                    </svg>

                    <span>
                        {fees.paid > 0
                            ? language.t('partiallyPaid')
                            : language.t('pending')}
                    </span>

                </div>

            {/if}

        </section>

        <!-- ==================================
             3. PAYMENT HISTORY
             ================================== -->

        <section class="card payment-history">

            <h2 class="card-title">
                {language.t('paymentHistory')}
            </h2>

            <p class="section-description">
                {language.t('paymentHistoryDescription')}
            </p>

            {#if payments.length}

                <!-- Mobile payment cards -->

                <div class="mobile-payments">

                    {#each payments as payment (payment.receipt)}

                        <article class="payment">

                            <header>

                                <div class="payment-heading">

                                    <h3>
                                        {payment.description}
                                    </h3>

                                    <p>
                                        {language.formatDate(
                                            payment.date
                                        )}
                                    </p>

                                </div>

                                <strong>
                                    {language.formatCurrency(
                                        payment.amount
                                    )}
                                </strong>

                            </header>

                            <dl class="details-list">

                                <div>

                                    <dt>
                                        {language.t('receiptNumber')}
                                    </dt>

                                    <dd>
                                        {payment.receipt}
                                    </dd>

                                </div>

                                <div>

                                    <dt>
                                        {language.t('paymentMethod')}
                                    </dt>

                                    <dd>
                                        {payment.mode}
                                    </dd>

                                </div>

                                <div>

                                    <dt>
                                        {language.t('paymentStatus')}
                                    </dt>

                                    <dd>

                                        <span
                                            class="badge"
                                            class:success={payment.status === 'Paid'}
                                            class:warning={payment.status === 'Pending'}
                                            class:danger={payment.status === 'Failed'}
                                        >
                                            {paymentStatus(
                                                payment.status
                                            )}
                                        </span>

                                    </dd>

                                </div>

                            </dl>

                        </article>

                    {/each}

                </div>

                <!-- Laptop and desktop payment table -->

                
                <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                <div
                    class="table-container desktop-payments"
                    role="region"
                    aria-label={language.t('paymentHistory')}
                    tabindex="0"
                >

                    <table aria-label={language.t('paymentHistory')}>

                        <thead>

                            <tr>

                                <th scope="col">
                                    {language.t('receiptNumber')}
                                </th>

                                <th scope="col">
                                    {language.t('date')}
                                </th>

                                <th scope="col">
                                    {language.t('description')}
                                </th>

                                <th scope="col">
                                    {language.t('amount')}
                                </th>

                                <th scope="col">
                                    {language.t('paymentMethod')}
                                </th>

                                <th scope="col">
                                    {language.t('paymentStatus')}
                                </th>

                            </tr>

                        </thead>

                        <tbody>

                            {#each payments as payment (payment.receipt)}

                                <tr>

                                    <td>
                                        {payment.receipt}
                                    </td>

                                    <td>
                                        {language.formatDate(
                                            payment.date
                                        )}
                                    </td>

                                    <td>
                                        {payment.description}
                                    </td>

                                    <td class="payment-amount">
                                        {language.formatCurrency(
                                            payment.amount
                                        )}
                                    </td>

                                    <td>
                                        {payment.mode}
                                    </td>

                                    <td>

                                        <span
                                            class="badge"
                                            class:success={payment.status === 'Paid'}
                                            class:warning={payment.status === 'Pending'}
                                            class:danger={payment.status === 'Failed'}
                                        >
                                            {paymentStatus(
                                                payment.status
                                            )}
                                        </span>

                                    </td>

                                </tr>

                            {/each}

                        </tbody>

                    </table>

                </div>

            {:else}

                <EmptyState
                    title={language.t('noPayments')}
                    message={language.t('tryAgainLater')}
                />

            {/if}

        </section>

    </div>

    <!--
        Need Help section temporarily disabled.

        Contact College functionality is retained
        without displaying it on the fees page.

        <section class="card section help">

            <h3>{language.t('needHelp')}</h3>

            <a href="/query" class="button-secondary">
                {language.t('contactCollege')}
            </a>

        </section>
    -->

{:else}

    <!-- Missing fee information -->

    <section class="card">

        <EmptyState
            title={language.t('feesUnavailable')}
            message={language.t('tryAgainLater')}
        />

    </section>

{/if}

<style>
    /* ==========================================
       FEES PAGE LAYOUT
       ========================================== */

    .fees-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 18px;
    }

    .overall-fees,
    .amount-paid,
    .payment-history {
        min-width: 0;
    }

    .section-description {
        margin-bottom: 18px;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
    }

    /* ==========================================
       OVERALL FEES
       ========================================== */

    .total-fee-card {
        display: grid;
        gap: 10px;

        padding: 22px;

        border: 1px solid var(--border);
        border-radius: 12px;

        background: var(--primary-light);
        color: var(--primary-dark);
    }

    .total-fee-card span {
        font-size: 14px;
        font-weight: 600;
        line-height: 1.8;
    }

    .total-fee-card strong {
        font-size: clamp(28px, 6vw, 38px);
        line-height: 1.4;
        overflow-wrap: anywhere;
    }

    /* ==========================================
       PENDING BALANCE
       ========================================== */

    .balance-card {
        display: grid;
        gap: 12px;

        margin-top: 16px;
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
        font-size: clamp(25px, 5vw, 34px);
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
       AMOUNT PAID
       ========================================== */

    .paid-card {
        display: grid;
        gap: 10px;

        padding: 22px;

        border: 1px solid #bbf7d0;
        border-radius: 12px;

        background: var(--success-light);
        color: var(--success);
    }

    .paid-card span {
        font-size: 14px;
        font-weight: 600;
        line-height: 1.8;
    }

    .paid-card strong {
        font-size: clamp(28px, 6vw, 38px);
        line-height: 1.4;
        overflow-wrap: anywhere;
    }

    /* ==========================================
       PAYMENT PROGRESS
       ========================================== */

    .payment-progress {
        display: grid;
        gap: 12px;
        margin-top: 24px;
    }

    .progress-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;

        font-size: 13px;
        font-weight: 600;
        line-height: 1.7;
    }

    .progress-heading strong {
        color: var(--success);
        flex-shrink: 0;
    }

    .progress-track {
        width: 100%;
        height: 12px;

        overflow: hidden;
        border-radius: 999px;

        background: #e2e8f0;
    }

    .progress-fill {
        height: 100%;
        border-radius: inherit;

        background: var(--success);

        transition: width 250ms ease;
    }

    .progress-labels {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;

        color: var(--muted);
        font-size: 12px;
        line-height: 1.7;
    }

    /* ==========================================
       PAYMENT STATUS INDICATOR
       ========================================== */

    .payment-indicator {
        display: flex;
        align-items: center;
        gap: 10px;

        margin-top: 22px;
        padding: 12px 14px;

        border-radius: 8px;

        font-size: 13px;
        font-weight: 600;
        line-height: 1.8;
    }

    .payment-indicator svg {
        flex-shrink: 0;
    }

    .payment-indicator.complete {
        background: var(--success-light);
        color: var(--success);
    }

    .payment-indicator.incomplete {
        background: var(--warning-light);
        color: var(--warning);
    }

    /* ==========================================
       MOBILE PAYMENT HISTORY
       Existing payment card design retained.
       ========================================== */

    .mobile-payments {
        display: grid;
        gap: 16px;
    }

    .payment {
        padding: 17px;
        border: 1px solid var(--border);
        border-radius: 12px;
        min-width: 0;
    }

    .payment header {
        display: flex;
        align-items: start;
        justify-content: space-between;
        flex-wrap: wrap;

        gap: 12px;
        margin-bottom: 10px;
    }

    .payment-heading {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .payment h3 {
        font-size: 15px;
    }

    .payment header p {
        margin-top: 5px;
        color: var(--muted);
        font-size: 12px;
    }

    .payment header strong {
        color: var(--primary-dark);
        font-size: 17px;
        overflow-wrap: anywhere;
    }

    .payment dd {
        overflow-wrap: anywhere;
    }

    /* ==========================================
       DESKTOP PAYMENT HISTORY
       ========================================== */

    .desktop-payments {
        display: none;
        max-width: 100%;
        overflow-x: auto;
    }

    .desktop-payments:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 3px;
    }

    .desktop-payments table {
        width: 100%;
    }

    .payment-amount {
        font-weight: 600;
        color: var(--primary-dark);
        white-space: nowrap;
    }

    /*
        Need Help styles temporarily disabled.
        Original styles retained.

        .help {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 18px;
        }
    */

    /* ==========================================
       TABLET AND LAPTOP LAYOUT
       ========================================== */

    @media (min-width: 768px) {
        .fees-layout {
            grid-template-columns:
                repeat(2, minmax(0, 1fr));

            align-items: start;
        }

        .payment-history {
            grid-column: 1 / -1;
        }
    }

    /* ==========================================
       DESKTOP LAYOUT
       Original payment table breakpoint retained.
       ========================================== */

    @media (min-width: 1200px) {
        .mobile-payments {
            display: none;
        }

        .desktop-payments {
            display: block;
        }
    }

    /* ==========================================
       REDUCED MOTION ACCESSIBILITY
       ========================================== */

    @media (prefers-reduced-motion: reduce) {
        .progress-fill {
            transition: none;
        }
    }
</style>
