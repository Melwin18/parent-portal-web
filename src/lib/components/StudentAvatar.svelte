<script lang="ts">
    import { getInitials } from '../utils';

    let {
        name,
        size = 64
    }: {
        name: string;
        size?: number;
    } = $props();
</script>

<div
    class="avatar"
    style:width={`${size}px`}
    style:height={`${size}px`}
    role="img"
    aria-label={`${name}, student initials`}
>
    <span style:font-size={`${size * 0.32}px`}>
        {getInitials(name) || 'ST'}
    </span>
</div>

<style>
    .avatar {
        display: grid;
        place-items: center;
        flex-shrink: 0;
        overflow: hidden;
        border: 1px solid #bfdbfe;
        border-radius: 50%;
        background: #dbeafe;
        color: #1e40af;
        font-weight: 700;
        user-select: none;
    }
</style>