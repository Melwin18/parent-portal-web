<script lang="ts">
    import type { Attendance } from '../models';
    import { getLanguage } from '../i18n/language.svelte';

    let {
        attendance
    }: {
        attendance: Attendance;
    } = $props();

    const language = getLanguage();

    const total = $derived(
        attendance.present +
        attendance.absent +
        attendance.onDuty
    );

    const present = $derived(
        total ? attendance.present / total * 100 : 0
    );

    const absent = $derived(
        total ? attendance.absent / total * 100 : 0
    );

    const onDuty = $derived(
        total ? attendance.onDuty / total * 100 : 0
    );

    const chartGradient = $derived(
        total
            ? `conic-gradient(
                #22c55e 0% ${present}%,
                #ef4444 ${present}% ${present + absent}%,
                #eab308 ${present + absent}% 100%
            )`
            : '#e2e8f0'
    );
</script>

<div class="attendance-chart">

    <div
        class="chart"
        role="img"
        aria-label={total
            ? `${language.t('present')}: ${present.toFixed(1)}%,
               ${language.t('absent')}: ${absent.toFixed(1)}%,
               ${language.t('onDuty')}: ${onDuty.toFixed(1)}%`
            : language.t('attendanceUnavailable')}
    >

        <div
            class="pie"
            style:background={chartGradient}
        ></div>

        <div class="center">

            <strong>
                {total ? `${present.toFixed(1)}%` : 'N/A'}
            </strong>

            <span>{language.t('present')}</span>

        </div>

    </div>

    <div class="legend">

        <div>
            <span class="dot green"></span>
            <span>{language.t('present')}</span>
            <strong>{attendance.present}</strong>
        </div>

        <div>
            <span class="dot red"></span>
            <span>{language.t('absent')}</span>
            <strong>{attendance.absent}</strong>
        </div>

        <div>
            <span class="dot yellow"></span>
            <span>{language.t('onDuty')}</span>
            <strong>{attendance.onDuty}</strong>
        </div>

        <div class="total">
            <span>{language.t('totalPeriods')}</span>
            <strong>{total}</strong>
        </div>

    </div>

</div>

<style>
    .attendance-chart {
        display: grid;
        justify-items: center;
        gap: 28px;
    }

    .chart {
        position: relative;
        width: min(240px, 100%);
        aspect-ratio: 1;
        margin-bottom: 16px;
    }

    .pie {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        transform: scaleY(0.8);
        box-shadow:
            0 13px 0 rgb(15 23 42 / 18%),
            0 20px 22px rgb(15 23 42 / 10%);
    }

    .center {
        position: absolute;
        inset: 24%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background: var(--surface);
        box-shadow: inset 0 3px 8px rgb(15 23 42 / 8%);
    }

    .center strong {
        font-size: 28px;
        color: var(--success);
    }

    .center span {
        margin-top: 5px;
        color: var(--muted);
        font-size: 13px;
        text-align: center;
    }

    .legend {
        display: grid;
        gap: 14px;
        width: 100%;
        max-width: 380px;
    }

    .legend div {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 14px;
    }

    .legend strong {
        margin-left: auto;
        flex-shrink: 0;
    }

    .dot {
        width: 12px;
        height: 12px;
        flex-shrink: 0;
        border-radius: 3px;
    }

    .green {
        background: #22c55e;
    }

    .red {
        background: #ef4444;
    }

    .yellow {
        background: #eab308;
    }

    .total {
        padding-top: 14px;
        border-top: 1px solid var(--border);
    }
</style>