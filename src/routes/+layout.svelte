<script lang="ts">
    import '../app.css';

    import { untrack } from 'svelte';
    import { page } from '$app/state';

    import type { LayoutProps } from './$types';

    import LanguageSwitcher from '../lib/components/LanguageSwitcher.svelte';
    import { provideLanguage } from '../lib/i18n/language.svelte';

    let { data, children }: LayoutProps = $props();

    const language = provideLanguage(
        untrack(() => data.language)
    );

    const showPublicLanguageSwitcher = $derived(
        page.url.pathname === '/login'
    );

    $effect(() => {
        document.documentElement.lang = language.current;
    });
</script>

{#if showPublicLanguageSwitcher}
    <div class="public-language">
        <LanguageSwitcher />
    </div>
{/if}

{@render children()}

<style>
    .public-language {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        width: 100%;
        max-width: 1440px;
        margin: auto;
        padding: 14px 16px 0;
    }

    :global(html[lang='ta']) {
        font-family:
            'Noto Sans Tamil',
            'Nirmala UI',
            Latha,
            system-ui,
            sans-serif;

        line-height: 1.75;
    }

    :global(html[lang='ta'] button),
    :global(html[lang='ta'] input),
    :global(html[lang='ta'] select),
    :global(html[lang='ta'] textarea) {
        line-height: 1.7;
    }

    @media (min-width: 768px) {
        .public-language {
            padding: 20px 28px 0;
        }
    }
</style>