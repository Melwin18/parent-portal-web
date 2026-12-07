
<script lang="ts">
    import type { PageProps } from './$types';

    import StatCard from '../../../lib/components/StatCard.svelte';
    import EmptyState from '../../../lib/components/EmptyState.svelte';

    import { getLanguage } from '../../../lib/i18n/language.svelte';

    let { data }: PageProps = $props();

    const language = getLanguage();
</script>

<svelte:head>
    <title>
        {language.t('academics')} | {language.t('portalName')}
    </title>
</svelte:head>

<div class="page-heading">

    <h1>{language.t('academics')}</h1>

    <p>{language.t('academicDescription')}</p>

</div>

{#if data.exams}

    <!-- Academic performance summary -->

    <div class="metrics">

        <StatCard
            label={language.t('cgpa')}
            value={data.exams.cgpa?.toFixed(2) ?? language.t('notPublished')}
            description={language.t('cgpaDescription')}
        />

        <StatCard
            label={language.t('sgpa')}
            value={data.exams.sgpa?.toFixed(2) ?? language.t('notPublished')}
            description={language.t('sgpaDescription')}
        />

        <StatCard
            label={language.t('arrears')}
            value={data.exams.arrears}
            description={data.exams.arrears === 0
                ? language.t('noArrears')
                : language.t('pendingArrears')}
            tone={data.exams.arrears === 0 ? 'success' : 'warning'}
        />

    </div>

    <!-- Internal assessment results -->

    <section class="card section">

        <h2 class="card-title">
            {language.t('internalResults')}
        </h2>

        <div class="assessment-grid">

            {#each data.exams.assessments as assessment}

                {@const percentage =
                    assessment.marks / assessment.maximum * 100}

                <article class="assessment">

                    <div class="assessment-header">

                        <div class="subject">

                            <h3>{assessment.subject}</h3>

                            <p>{assessment.assessment}</p>

                        </div>

                        <div class="marks">

                            <strong>{assessment.marks}</strong>

                            <span>
                                {language.t('outOf')} {assessment.maximum}
                            </span>

                        </div>

                    </div>

                    <progress
                        value={assessment.marks}
                        max={assessment.maximum}
                        aria-label={`${assessment.subject}: ${assessment.assessment}`}
                    ></progress>

                    <div class="percentage">
                        {language.t('score')}: {percentage.toFixed(1)}%
                    </div>

                </article>

            {:else}

                <EmptyState
                    title={language.t('noResults')}
                    message={language.t('resultsDescription')}
                />

            {/each}

        </div>

    </section>

    <!--
        Need Help section temporarily disabled.

        Contact College is hidden without deleting
        the original code.

        Need Help remains available only on the
        Hostel page.

        <section class="card section help">

            <h3>{language.t('needHelp')}</h3>

            <a href="/query" class="button-secondary">
                {language.t('contactCollege')}
            </a>

        </section>
    -->

{:else}

    <!-- Academic results unavailable -->

    <section class="card">

        <EmptyState
            title={language.t('resultsUnavailable')}
            message={language.t('resultsDescription')}
        />

    </section>

{/if}

<style>
    .assessment-grid {
        display: grid;
        gap: 16px;
    }

    .assessment {
        min-width: 0;
        padding: 18px;
        border: 1px solid var(--border);
        border-radius: 12px;
    }

    .assessment-header {
        display: flex;
        align-items: start;
        justify-content: space-between;
        gap: 14px;
        margin-bottom: 20px;
    }

    .subject {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .subject h3 {
        font-size: 15px;
    }

    .subject p {
        margin-top: 6px;
        color: var(--muted);
        font-size: 13px;
    }

    .marks {
        display: grid;
        gap: 3px;
        flex-shrink: 0;
        text-align: right;
    }

    .marks strong {
        color: var(--primary-dark);
        font-size: 23px;
    }

    .marks span {
        color: var(--muted);
        font-size: 11px;
    }

    progress {
        display: block;
        width: 100%;
        height: 9px;
        border: 0;
        border-radius: 20px;
        overflow: hidden;
        background: var(--background);
        accent-color: var(--primary);
    }

    progress::-webkit-progress-bar {
        background: var(--background);
    }

    progress::-webkit-progress-value {
        background: var(--primary);
        border-radius: 20px;
    }

    progress::-moz-progress-bar {
        background: var(--primary);
        border-radius: 20px;
    }

    .percentage {
        margin-top: 9px;
        text-align: right;
        color: var(--muted);
        font-size: 12px;
    }

    /*
        Need Help styles temporarily disabled.
        Original CSS retained for future use.

        .help {
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 18px;
        }
    */

    @media (min-width: 1100px) {
        .assessment-grid {
            grid-template-columns:
                repeat(2, minmax(0, 1fr));
        }
    }
</style>
