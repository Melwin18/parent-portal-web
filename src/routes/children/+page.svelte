
<script lang="ts">
    import type { PageProps } from './$types';

    import StudentAvatar from '../../lib/components/StudentAvatar.svelte';
    import LanguageSwitcher from '../../lib/components/LanguageSwitcher.svelte';

    import { getLanguage } from '../../lib/i18n/language.svelte';

    let { data, form }: PageProps = $props();

    const language = getLanguage();
</script>

<svelte:head>
    <title>
        {language.t('yourChildren')} | {language.t('portalName')}
    </title>
</svelte:head>

<main class="children-page">

    <header class="page-header">

        <div>
            <span class="brand">
                {language.t('portalName')}
            </span>

            <h1>{language.t('welcomeParent')}</h1>

            <p>{language.t('chooseChild')}</p>
        </div>

        <form method="POST" action="?/logout">

            <button class="logout" type="submit">
                {language.t('logout')}
            </button>

        </form>

    </header>

    <section class="language-section">

        <LanguageSwitcher expanded={true} />

    </section>

    <section aria-labelledby="children-heading">

        <div class="section-heading">

            <h2 id="children-heading">
                {language.t('yourChildren')}
            </h2>

            <span>
                {data.children.length}
                {language.t('linkedStudents')}
            </span>

        </div>

        {#if data.erpPending}

            <p role="status">
                {language.t('erpStudentsPending')}
            </p>

        {/if}

        {#if form?.error}

            <p class="alert-error" role="alert">
                {form.error === 'Please select a valid student.'
                    ? language.t('invalidStudent')
                    : form.error === 'Student information is not available yet.'
                        ? language.t('erpStudentsPending')
                        : form.error}
            </p>

        {/if}

        <div class="student-grid">

            {#each data.children as student (student.id)}

                <article class="card student-card">

                    <div class="profile">

                        <StudentAvatar
                            name={student.name}
                            size={72}
                        />

                        <div class="identity">

                            <h3>{student.name}</h3>

                            <p>{student.department ?? '—'}</p>

                        </div>

                    </div>

                    <dl class="details">

                        <div>
                            <dt>
                                {language.t('registerNumber')}
                            </dt>

                            <dd>{student.registerNumber}</dd>
                        </div>

                        <div>
                            <dt>{language.t('batch')}</dt>

                            <dd>{student.batch ?? '—'}</dd>
                        </div>

                        <div>
                            <dt>
                                {language.t('currentSemester')}
                            </dt>

                            <dd>{student.semester ?? '—'}</dd>
                        </div>

                    </dl>

                    <form method="POST" action="?/select">

                        <input
                            type="hidden"
                            name="studentId"
                            value={student.id}
                        />

                        <button
                            class="button-primary full-width"
                            type="submit"
                            disabled={language.saving}
                        >
                            {data.selectedStudentId === student.id
                                ? language.t('continueOverview')
                                : language.t('viewStudentDetails')}
                        </button>

                    </form>

                </article>

            {:else}

                {#if !data.erpPending}

                    <article class="card empty">

                        <h3>{language.t('noChildren')}</h3>

                        <p>
                            {language.t('noChildrenDescription')}
                        </p>

                    </article>

                {/if}

            {/each}

        </div>

    </section>

    <footer>
        {language.t('childrenPrivacy')}
    </footer>

</main>

<style>
    .children-page {
        width: 100%;
        max-width: 1080px;
        margin: auto;
        padding: 28px 16px;
    }

    .page-header {
        display: flex;
        justify-content: space-between;
        align-items: start;
        flex-wrap: wrap;
        gap: 20px;
        margin-bottom: 26px;
    }

    .brand {
        color: var(--primary);
        font-size: 12px;
        font-weight: 700;
    }

    h1 {
        margin: 10px 0;
    }

    p {
        color: var(--muted);
        font-size: 14px;
        line-height: 1.8;
    }

    .logout {
        min-height: 44px;
        padding: 10px 17px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 9px;
        color: var(--danger);
        font-weight: 600;
    }

    .language-section {
        margin-bottom: 30px;
    }

    .section-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 20px;
    }

    .section-heading span {
        color: var(--muted);
        font-size: 13px;
    }

    .student-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 16px;
    }

    .profile {
        display: flex;
        align-items: center;
        gap: 15px;
    }

    .identity {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    h3 {
        font-size: 19px;
        margin-bottom: 6px;
    }

    .details {
        display: grid;
        gap: 15px;
        padding: 20px 0;
        margin: 22px 0;
        border-block: 1px solid var(--border);
    }

    .details div {
        display: flex;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 14px;
    }

    dt {
        color: var(--muted);
    }

    dd {
        margin: 0;
        font-weight: 600;
        overflow-wrap: anywhere;
    }

    .empty {
        text-align: center;
    }

    .empty p {
        margin-top: 10px;
    }

    footer {
        margin-top: 28px;
        color: var(--muted);
        text-align: center;
        font-size: 12px;
        line-height: 1.8;
    }

    @media (min-width: 768px) {
        .children-page {
            padding: 48px 24px;
        }

        .student-grid {
            grid-template-columns:
                repeat(2, minmax(0, 1fr));
            gap: 24px;
        }
    }
</style>
