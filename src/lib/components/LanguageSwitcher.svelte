
<script lang="ts">
    import { getLanguage } from '../i18n/language.svelte';
    import type { Language } from '../i18n/settings';

    const language = getLanguage();

    let {
        expanded = false
    }: {
        expanded?: boolean;
    } = $props();

    const nextLanguage: Language = $derived(
        language.current === 'en' ? 'ta' : 'en'
    );

    const accessibleLabel = $derived(
        language.current === 'en'
            ? 'Current language: English. Switch to Tamil.'
            : 'தற்போதைய மொழி தமிழ். ஆங்கிலத்திற்கு மாற்றவும்.'
    );

    async function toggleLanguage(): Promise<void> {
        if (language.saving) {
            return;
        }

        await language.changeLanguage(nextLanguage);
    }
</script>

<div class="language-switcher" class:expanded>

    {#if expanded}
        <div class="heading">
            <h2>{language.t('chooseLanguage')}</h2>

            <p>
                {language.t('languageDescription')}
            </p>
        </div>
    {/if}

    <button
        type="button"
        class="language-button"
        aria-label={accessibleLabel}
        aria-busy={language.saving}
        disabled={language.saving}
        onclick={toggleLanguage}
    >
        <!-- Language icon -->
        <svg
            class="language-icon"
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="10" />

            <path d="M2 12h20" />

            <ellipse
                cx="12"
                cy="12"
                rx="4"
                ry="10"
            />
        </svg>

        <span class="language-options" aria-hidden="true">

            <span
                lang="en"
                class="language-option"
                class:active={language.current === 'en'}
            >
                English
            </span>

            <svg
                class="switch-icon"
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
            >
                <path d="M4 7h16" />
                <path d="m16 3 4 4-4 4" />

                <path d="M20 17H4" />
                <path d="m8 13-4 4 4 4" />
            </svg>

            <span
                lang="ta"
                class="language-option"
                class:active={language.current === 'ta'}
            >
                தமிழ்
            </span>

        </span>
    </button>

    {#if language.saving}
        <p class="saving" role="status">
            {language.t('saving')}
        </p>
    {/if}

    {#if language.saveError}
        <p class="error" role="alert">
            {language.t('languageSaveError')}
        </p>
    {/if}

</div>

<style>
    .language-switcher {
        display: grid;
        gap: 8px;
        min-width: 0;
    }

    .language-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;

        min-height: 44px;
        max-width: 100%;
        padding: 4px 8px;

        border: 1px solid var(--border);
        border-radius: 10px;

        background: #eef2f7;
        color: var(--muted);

        font-family: inherit;
        font-size: 13px;
        font-weight: 500;

        cursor: pointer;
        touch-action: manipulation;

        transition:
            background-color 150ms ease,
            border-color 150ms ease;
    }

    .language-button:hover:not(:disabled) {
        background: #e2e8f0;
        border-color: #bfdbfe;
    }

    .language-button:focus-visible {
        outline: 2px solid var(--primary-dark);
        outline-offset: 3px;
    }

    .language-button:disabled {
        opacity: 0.7;
        cursor: wait;
    }

    .language-icon {
        flex-shrink: 0;
        color: var(--primary-dark);
    }

    .language-options {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-width: 0;
    }

    .language-option {
        display: flex;
        align-items: center;
        justify-content: center;

        min-height: 34px;
        padding: 5px 8px;

        border: 1px solid transparent;
        border-radius: 7px;

        white-space: nowrap;
        line-height: 1.5;
    }

    .language-option.active {
        background: var(--surface);
        color: var(--primary-dark);
        border-color: #bfdbfe;

        font-weight: 700;

        box-shadow:
            0 1px 4px rgb(15 23 42 / 6%);
    }

    .switch-icon {
        flex-shrink: 0;
        color: var(--muted);
    }

    /* Expanded version used on the children page. */

    .expanded {
        width: 100%;
        padding: 20px;

        border: 1px solid var(--border);
        border-radius: 16px;

        background: var(--surface);
        gap: 16px;
    }

    .expanded .language-button {
        width: 100%;
        min-height: 58px;
        padding: 6px 12px;
        font-size: 16px;
    }

    .expanded .language-options {
        flex: 1;
        gap: 10px;
    }

    .expanded .language-option {
        flex: 1;
        min-height: 44px;
    }

    .heading h2 {
        margin-bottom: 6px;
        font-size: 18px;
        line-height: 1.6;
        color: var(--text);
    }

    .heading p {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
    }

    .saving,
    .error {
        margin: 0;
        font-size: 12px;
        line-height: 1.7;
    }

    .saving {
        color: var(--muted);
    }

    .error {
        color: var(--danger);
        overflow-wrap: anywhere;
    }

    /* Small mobile screens. */

    @media (max-width: 480px) {
        .language-button {
            gap: 5px;
            padding: 4px 6px;
            font-size: 12px;
        }

        .language-options {
            gap: 4px;
        }

        .language-option {
            padding: 5px 6px;
        }

        .language-icon {
            width: 16px;
            height: 16px;
        }

        .switch-icon {
            width: 14px;
            height: 14px;
        }

        .expanded {
            padding: 16px;
        }

        .expanded .language-button {
            font-size: 15px;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .language-button {
            transition: none;
        }
    }
</style>
