
<!--
    ==========================================
    CONTACT COLLEGE PAGE TEMPORARILY DISABLED
    ==========================================

    This page is intentionally hidden.

    Direct access to /query is redirected to
    /dashboard through +page.server.ts.

    The complete original implementation
    is retained below for future use.
-->

<!--

<script lang="ts">
    import type { PageProps } from './$types';

    import EmptyState from '../../../lib/components/EmptyState.svelte';

    import { getLanguage } from '../../../lib/i18n/language.svelte';
    import type { TranslationKey } from '../../../lib/i18n/en';

    let { data, form }: PageProps = $props();

    const language = getLanguage();

    const categories: {
        value: string;
        key: TranslationKey;
    }[] = [
        { value: 'Academic', key: 'academics' },
        { value: 'Attendance', key: 'attendance' },
        { value: 'Examination', key: 'examination' },
        { value: 'Fees', key: 'fees' },
        { value: 'Hostel', key: 'hostel' },
        { value: 'Suggestion', key: 'suggestion' },
        { value: 'Other', key: 'other' }
    ];

    function categoryLabel(category: string): string {
        const key = categories.find(
            item => item.value === category
        )?.key;

        return key ? language.t(key) : category;
    }

    function statusLabel(status: string): string {
        switch (status) {
            case 'Submitted':
                return language.t('saved');

            case 'In Progress':
                return language.t('underReview');

            case 'Resolved':
                return language.t('resolved');

            default:
                return status;
        }
    }

    function translateError(message: string): string {
        if (language.current === 'en') {
            return message;
        }

        const errors: Record<string, string> = {
            'The selected child has changed. Please refresh the page and try again.':
                'தேர்ந்தெடுக்கப்பட்ட மாணவர் மாறிவிட்டார். பக்கத்தைப் புதுப்பித்து மீண்டும் முயற்சிக்கவும்.',

            'Please select a category and enter a valid subject and message.':
                'ஒரு பிரிவைத் தேர்வு செய்து சரியான தலைப்பையும் செய்தியையும் உள்ளிடவும்.',

            'You have reached the submission limit. Please try again later.':
                'செய்தி அனுப்புவதற்கான வரம்பை அடைந்துவிட்டீர்கள். பின்னர் முயற்சிக்கவும்.',

            'Your message could not be saved. Please try again later.':
                'உங்கள் செய்தியைச் சேமிக்க முடியவில்லை. பின்னர் மீண்டும் முயற்சிக்கவும்.'
        };

        return errors[message] ?? message;
    }
</script>

<svelte:head>
    <title>{language.t('contactCollege')} | {language.t('portalName')}</title>
</svelte:head>

<div class="page-heading">

    <h1>{language.t('contactCollege')}</h1>

    <p>{language.t('contactDescription')}</p>

</div>

<div class="alert-info">
    {language.t('demoMessageNotice')}
</div>

{#if !data.serviceAvailable}

    <div class="alert-error" role="alert">
        {language.t('messageUnavailable')}
    </div>

{/if}

{#if form?.error}

    <div class="alert-error" role="alert">
        {translateError(form.error)}
    </div>

{/if}

{#if data.submitted && !form?.error}

    <div class="alert-success" role="status">
        {language.t('messageSaved')}
    </div>

{/if}

<div class="contact-layout">

    <section class="card">

        <h2 class="card-title">
            {language.t('writeMessage')}
        </h2>

        <p class="student-context">

            {language.t('regarding')}:

            <strong>{data.studentName}</strong>

        </p>

        <form method="POST" action="?/submit" class="form-stack">

            <input
                type="hidden"
                name="studentId"
                value={data.studentId}
            />

            <div class="field">

                <label for="category">
                    {language.t('category')}
                </label>

                <select
                    id="category"
                    name="category"
                    value={form?.values?.category ?? ''}
                    required
                >

                    <option value="" disabled>
                        {language.t('chooseCategory')}
                    </option>

                    {#each categories as category (category.value)}

                        <option value={category.value}>
                            {language.t(category.key)}
                        </option>

                    {/each}

                </select>

            </div>

            <div class="field">

                <label for="subject">
                    {language.t('subject')}
                </label>

                <input
                    id="subject"
                    name="subject"
                    type="text"
                    minlength="3"
                    maxlength="100"
                    value={form?.values?.subject ?? ''}
                    placeholder={language.t('subjectPlaceholder')}
                    required
                />

            </div>

            <div class="field">

                <label for="message">
                    {language.t('yourMessage')}
                </label>

                <textarea
                    id="message"
                    name="message"
                    minlength="10"
                    maxlength="2000"
                    value={form?.values?.message ?? ''}
                    placeholder={language.t('messagePlaceholder')}
                    required
                ></textarea>

                <small class="muted">
                    {language.t('maximumCharacters')}
                </small>

            </div>

            <button
                class="button-primary full-width"
                type="submit"
                disabled={!data.serviceAvailable}
            >
                {language.t('saveMessage')}
            </button>

            <p class="form-note">
                {language.t('urgentMatters')}
            </p>

        </form>

    </section>

    <section class="card">

        <h2 class="card-title">
            {language.t('previousMessages')}
        </h2>

        {#if !data.serviceAvailable}

            <EmptyState
                title={language.t('messageHistoryUnavailable')}
                message={language.t('tryAgainLater')}
            />

        {:else}

            <div class="message-list">

                {#each data.queries as query (query.id)}

                    <article class="message-card">

                        <div class="message-header">

                            <span class="category">
                                {categoryLabel(query.category)}
                            </span>

                            <span
                                class="badge"
                                class:success={query.status === 'Resolved'}
                                class:warning={query.status === 'In Progress'}
                            >
                                {statusLabel(query.status)}
                            </span>

                        </div>

                        <h3>{query.subject}</h3>

                        <p class="date">
                            {language.formatDate(query.createdAt)}
                        </p>

                        <p class="message-body">
                            {query.message}
                        </p>

                        {#if query.reply}

                            <div class="reply">

                                <strong>
                                    {language.t('collegeReply')}
                                </strong>

                                <p>{query.reply}</p>

                            </div>

                        {:else}

                            <p class="reply-status">
                                {language.t('noReply')}
                            </p>

                        {/if}

                    </article>

                {:else}

                    <EmptyState
                        title={language.t('noPreviousMessages')}
                        message={language.t('noPreviousMessagesDescription')}
                    />

                {/each}

            </div>

        {/if}

    </section>

</div>

<style>
    .contact-layout {
        display: grid;
        gap: 20px;
    }

    .student-context {
        margin-bottom: 22px;
        color: var(--muted);
        font-size: 14px;
    }

    .student-context strong {
        color: var(--text);
    }

    .form-note {
        color: var(--muted);
        text-align: center;
        font-size: 12px;
    }

    .message-list {
        display: grid;
        gap: 16px;
    }

    .message-card {
        padding: 17px;
        border: 1px solid var(--border);
        border-radius: 12px;
    }

    .message-header {
        display: flex;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 13px;
    }

    .category {
        color: var(--primary-dark);
        font-size: 12px;
        font-weight: 600;
    }

    .date {
        margin-top: 6px;
        color: var(--muted);
        font-size: 12px;
    }

    .message-body {
        margin-top: 12px;
        font-size: 14px;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    .message-card h3 {
        overflow-wrap: anywhere;
    }

    .reply {
        padding: 14px;
        margin-top: 16px;
        border-radius: 9px;
        background: var(--success-light);
        color: var(--success);
        font-size: 14px;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    .reply p {
        margin-top: 6px;
    }

    .reply-status {
        margin-top: 14px;
        color: var(--muted);
        font-size: 12px;
    }

    @media (min-width: 1200px) {
        .contact-layout {
            grid-template-columns:
                minmax(0, 0.95fr)
                minmax(0, 1.05fr);
            align-items: start;
        }
    }
</style>

-->
