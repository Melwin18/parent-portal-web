<script lang="ts">
    let {
        label,
        value,
        description = '',
        tone = 'primary'
    }: {
        label: string;
        value: string | number;
        description?: string;
        tone?: 'primary' | 'success' | 'danger' | 'warning';
    } = $props();
</script>

<article
    class="stat-card"
    class:success={tone === 'success'}
    class:danger={tone === 'danger'}
    class:warning={tone === 'warning'}
>
    <span>{label}</span>

    <strong>{value}</strong>

    {#if description}
        <small>{description}</small>
    {/if}
</article>

<style>
    .stat-card {
        display: grid;
        align-content: start;
        gap: 10px;
        padding: 17px 14px;
        min-width: 0;
        border: 1px solid #dbeafe;
        border-radius: 12px;
        background: var(--primary-light);
        color: var(--primary);
    }

    .stat-card span {
        color: var(--text);
        font-size: 12px;
        font-weight: 600;
    }

    strong {
        font-size: clamp(20px, 3vw, 28px);
        overflow-wrap: anywhere;
    }

    small {
        font-size: 11px;
        color: var(--muted);
        line-height: 1.5;
    }

    .success {
        background: var(--success-light);
        color: var(--success);
        border-color: #bbf7d0;
    }

    .danger {
        background: var(--danger-light);
        color: var(--danger);
        border-color: #fecaca;
    }

    .warning {
        background: var(--warning-light);
        color: var(--warning);
        border-color: #fef08a;
    }
</style>