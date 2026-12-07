<script lang="ts">
    import { page } from '$app/state';
</script>

<svelte:head>
    <title>Error | Parent Portal</title>
</svelte:head>

<main>

    <section class="card">

        <span class="error-code">{page.status}</span>

        <h1>
            {page.status === 403
                ? 'Access Denied'
                : page.status === 404
                    ? 'Page Not Found'
                    : 'Something Went Wrong'}
        </h1>

        <p>
            {page.status === 403
                ? 'You do not have permission to access this information.'
                : page.status === 404
                    ? 'The requested page could not be found.'
                    : 'The requested information is currently unavailable.'}
        </p>

        <a class="button-primary full-width" href="/">
            Return to Parent Portal
        </a>

    </section>

</main>

<style>
    main {
        display: grid;
        place-items: center;
        min-height: 100dvh;
        padding: 24px 16px;
    }

    section {
        width: 100%;
        max-width: 420px;
        text-align: center;
    }

    .error-code {
        display: block;
        font-size: 64px;
        color: var(--primary);
        font-weight: 700;
    }

    h1 {
        margin: 12px 0;
        font-size: 24px;
    }

    p {
        margin-bottom: 24px;
        font-size: 14px;
        color: var(--muted);
    }
</style>