<script lang="ts">
    let {
        title = 'No information available',
        message = 'Please check again later.'
    }: {
        title?: string;
        message?: string;
    } = $props();
</script>

<div class="empty-state">

    <div class="symbol" aria-hidden="true">
        <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
        >
            <rect x="4" y="3" width="16" height="18" rx="2" />
            <path d="M8 8H16M8 12H16M8 16H13" />
        </svg>
    </div>

    <h3>{title}</h3>
    <p>{message}</p>

</div>

<style>
    .empty-state {
        display: grid;
        justify-items: center;
        gap: 12px;
        padding: 32px 18px;
        text-align: center;
    }

    .symbol {
        display: grid;
        place-items: center;
        width: 58px;
        height: 58px;
        color: var(--primary);
        background: var(--primary-light);
        border-radius: 14px;
    }

    p {
        color: var(--muted);
        font-size: 14px;
        max-width: 360px;
    }
</style>