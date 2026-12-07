
<script lang="ts">
    import type { PageProps } from './$types';
    import type { Attendance } from '../../../lib/models';

    import EmptyState from '../../../lib/components/EmptyState.svelte';

    import { getLanguage } from '../../../lib/i18n/language.svelte';

    let { data }: PageProps = $props();

    const language = getLanguage();

    type AttendanceRecord = Attendance['records'][number];

    type AttendanceTone =
        | 'present'
        | 'absent'
        | 'special'
        | 'empty';

    let filter = $state('All');

    const attendance = $derived(data.attendance);

    // ==========================================
    // ATTENDANCE STATUS CODES
    // ==========================================

    const presentCodes = [
        'P',
        'AR',
        'IN',
        'PW',
        'FW',
        'SL',
        'IV',
        'ET'
    ];

    const absentCodes = [
        'A',
        'Leave',
        'CL',
        'ML',
        'OD',
        'DA',
        'LA'
    ];

    function statusCode(status: string): string {
        switch (status) {
            case 'Present':
                return 'P';

            case 'Absent':
                return 'A';

            case 'On Duty':
                return 'OD';

            case 'Casual Leave':
                return 'CL';

            case 'Medical Leave':
                return 'ML';

            default:
                return status;
        }
    }

    function statusLabel(status: string): string {
        const code = statusCode(status);

        switch (code) {
            case 'P':
                return language.t('present');

            case 'A':
                return language.t('absent');

            case 'OD':
                return language.t('onDuty');

            case 'CL':
                return language.t('casualLeave');

            case 'ML':
                return language.t('medicalLeave');

            case 'Leave':
                return language.t('leave');

            default:
                return code;
        }
    }

    function statusTone(status: string): AttendanceTone {
        const code = statusCode(status);

        if (code === 'P') {
            return 'present';
        }

        if (code === 'A') {
            return 'absent';
        }

        if (
            presentCodes.includes(code) ||
            absentCodes.includes(code)
        ) {
            return 'special';
        }

        return 'empty';
    }

    // ==========================================
    // ATTENDANCE SUMMARY
    // ==========================================

    const hasOfficialHours = $derived(
        attendance?.hoursPresent !== undefined &&
        attendance?.hoursAbsent !== undefined
    );

    const hoursPresent = $derived(
        attendance?.hoursPresent ??
        attendance?.present ??
        0
    );

    const hoursAbsent = $derived(
        attendance?.hoursAbsent ??
        attendance?.absent ??
        0
    );

    // The original JSON format tracks On Duty
    // separately. Official hour-wise totals already
    // include the college's attendance adjustments.

    const onDutyHours = $derived(
        hasOfficialHours
            ? 0
            : attendance?.onDuty ?? 0
    );

    const totalHours = $derived(
        attendance?.totalHours ??
        (
            hoursPresent +
            hoursAbsent +
            onDutyHours
        )
    );

    const totalWorkingDays = $derived(
        attendance?.totalWorkingDays ?? null
    );

    const attendancePercentage = $derived(
        attendance?.percentage ??
        (
            totalHours > 0
                ? Math.min(
                    100,
                    hoursPresent / totalHours * 100
                )
                : null
        )
    );

    const attendanceLevel = $derived(
        attendance?.attendanceLevel ?? null
    );

    function attendanceLevelLabel(level: string): string {
        switch (level.trim().toLowerCase()) {
            case 'satisfactory':
                return language.t('satisfactory');

            case 'unsatisfactory':
                return language.t('unsatisfactory');

            default:
                return level;
        }
    }

    function formatPercentage(value: number | null): string {
        if (value === null) {
            return language.t('notAvailable');
        }

        return new Intl.NumberFormat(
            language.current === 'ta' ? 'ta-IN' : 'en-IN',
            {
                minimumFractionDigits: 1,
                maximumFractionDigits: 2
            }
        ).format(value) + '%';
    }

    // ==========================================
    // ATTENDANCE CHART
    // ==========================================

    const chartTotal = $derived(
        hoursPresent +
        hoursAbsent +
        onDutyHours
    );

    const presentPercentage = $derived(
        chartTotal > 0
            ? hoursPresent / chartTotal * 100
            : 0
    );

    const absentPercentage = $derived(
        chartTotal > 0
            ? hoursAbsent / chartTotal * 100
            : 0
    );

    const chartGradient = $derived(
        chartTotal > 0
            ? `conic-gradient(
                #22c55e 0% ${presentPercentage}%,
                #ef4444 ${presentPercentage}%
                    ${presentPercentage + absentPercentage}%,
                #eab308
                    ${presentPercentage + absentPercentage}%
                    100%
            )`
            : '#e2e8f0'
    );

    // ==========================================
    // DAILY ATTENDANCE RECORDS
    // ==========================================

    const records = $derived(
        [...(attendance?.records ?? [])]
            .sort((a, b) =>
                b.date.localeCompare(a.date) ||
                (a.period ?? 0) - (b.period ?? 0)
            )
    );

    // Display a minimum of five period columns,
    // matching the college attendance reference.
    // Additional periods are supported automatically.

    const periods = $derived(
        [...new Set([
            1, 2, 3, 4, 5,

            ...records
                .map(record => record.period)
                .filter(
                    (period): period is number =>
                        period !== null &&
                        Number.isInteger(period) &&
                        period > 0
                )
        ])].sort((a, b) => a - b)
    );

    const availableStatuses = $derived(
        [...new Set(
            records.map(record =>
                statusCode(record.status)
            )
        )].sort()
    );

    function matchesFilter(record: AttendanceRecord): boolean {
        return (
            filter === 'All' ||
            statusCode(record.status) === filter
        );
    }

    // Group all records by attendance date.

    const recordsByDate = $derived.by(() => {
        const grouped = new Map<
            string,
            AttendanceRecord[]
        >();

        for (const record of records) {
            const existing = grouped.get(record.date);

            if (existing) {
                existing.push(record);
            } else {
                grouped.set(record.date, [record]);
            }
        }

        return grouped;
    });

    // Filter dates while retaining all attendance
    // periods for each matching date.

    const dates = $derived(
        [...recordsByDate.entries()]
            .filter(([, dayRecords]) =>
                dayRecords.some(matchesFilter)
            )
            .map(([date]) => date)
    );

    function getPeriodRecords(
        date: string,
        period: number
    ): AttendanceRecord[] {
        return (
            recordsByDate.get(date) ?? []
        ).filter(record => record.period === period);
    }

    // Preserve records where the college has not
    // supplied a specific period number.

    function getUnassignedRecords(
        date: string
    ): AttendanceRecord[] {
        return (
            recordsByDate.get(date) ?? []
        ).filter(record => record.period === null);
    }

    const hasUnassignedRecords = $derived(
        records.some(record => record.period === null)
    );

    // Reset an unavailable filter when the parent
    // switches to another student.

    $effect(() => {
        if (
            filter !== 'All' &&
            !availableStatuses.includes(filter)
        ) {
            filter = 'All';
        }
    });

    // ==========================================
    // LIFE SKILL ATTENDANCE
    // ==========================================

    const lifeSkillRecords = $derived(
        [...(attendance?.lifeSkillRecords ?? [])]
            .sort((a, b) =>
                b.date.localeCompare(a.date)
            )
    );

    // ==========================================
    // ATTENDANCE CODE LEGEND
    // ==========================================

    const legendCodes = $derived([
        'P',
        'A',
        'OD',
        'CL',
        'ML',
        'Leave'
    ]);

    const additionalPresentCodes = [
        'AR',
        'IN',
        'PW',
        'FW',
        'SL',
        'IV',
        'ET'
    ];

    const additionalAbsentCodes = [
        'DA',
        'LA'
    ];
</script>

<svelte:head>
    <title>
        {language.t('attendance')} |
        {language.t('portalName')}
    </title>
</svelte:head>

<div class="page-heading">

    <h1>{language.t('attendance')}</h1>

    <p>{language.t('attendanceDescription')}</p>

</div>

{#if attendance}

    <div class="attendance-layout">

        <!-- ==================================
             OVERALL ATTENDANCE
             ================================== -->

        <section class="card summary-section">

            <h2 class="card-title">
                {language.t('overallAttendance')}
            </h2>

            <div class="attendance-chart">

                <div
                    class="chart"
                    role="img"
                    aria-label={`${language.t('attendancePercentage')}: ${formatPercentage(attendancePercentage)}`}
                >

                    <div
                        class="pie"
                        style:background={chartGradient}
                    ></div>

                    <div class="chart-center">

                        <strong>
                            {formatPercentage(
                                attendancePercentage
                            )}
                        </strong>

                        <span>
                            {language.t('present')}
                        </span>

                    </div>

                </div>

            </div>

            <!-- Attendance summary -->

            <div class="summary-list">

                <div class="summary-row">

                    <span>
                        {language.t('totalWorkingDays')}
                    </span>

                    <strong>
                        {totalWorkingDays ??
                            language.t('notAvailable')}
                    </strong>

                </div>

                <div class="summary-row">

                    <span>
                        {language.t('totalHours')}
                    </span>

                    <strong>{totalHours}</strong>

                </div>

                <div class="summary-row">

                    <span class="summary-label">

                        <span class="dot green"></span>

                        {language.t('hoursPresent')}

                    </span>

                    <strong class="present-text">
                        {hoursPresent}
                    </strong>

                </div>

                <div class="summary-row">

                    <span class="summary-label">

                        <span class="dot red"></span>

                        {language.t('hoursAbsent')}

                    </span>

                    <strong class="absent-text">
                        {hoursAbsent}
                    </strong>

                </div>

                {#if !hasOfficialHours}

                    <div class="summary-row">

                        <span class="summary-label">

                            <span class="dot yellow"></span>

                            {language.t('onDuty')}

                        </span>

                        <strong class="special-text">
                            {onDutyHours}
                        </strong>

                    </div>

                {/if}

            </div>

            <!-- Official attendance level -->

            {#if attendanceLevel}

                <div
                    class="attendance-level"
                    class:satisfactory={
                        attendanceLevel.toLowerCase().trim()
                        === 'satisfactory'
                    }
                    class:unsatisfactory={
                        attendanceLevel.toLowerCase().trim()
                        === 'unsatisfactory'
                    }
                >

                    <span>
                        {language.t('attendanceLevel')}
                    </span>

                    <strong>
                        {attendanceLevelLabel(attendanceLevel)}
                    </strong>

                </div>

            {/if}

            <p class="attendance-note">

                {hasOfficialHours
                    ? language.t('hourWiseAttendanceCalculation')
                    : language.t('attendanceCalculation')}

            </p>

        </section>

        <!-- ==================================
             DAILY / HOUR-WISE ATTENDANCE
             ================================== -->

        <section class="card daily-section">

            <h2 class="card-title">
                {language.t('dailyAttendance')}
            </h2>

            <div class="section-description">

                <h3>
                    {language.t('hourWiseAttendance')}
                </h3>

                <p>
                    {language.t(
                        'hourWiseAttendanceDescription'
                    )}
                </p>

            </div>

            <!-- Attendance status filter -->

            <div class="field filter">

                <label for="attendance-filter">
                    {language.t('attendanceFilter')}
                </label>

                <select
                    id="attendance-filter"
                    bind:value={filter}
                >

                    <option value="All">
                        {language.t('allRecords')}
                    </option>

                    {#each availableStatuses as status (status)}

                        <option value={status}>
                            {statusLabel(status)}
                        </option>

                    {/each}

                </select>

            </div>

            {#if dates.length > 0}

                <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                <div
                    class="table-wrapper"
                    role="region"
                    aria-label={language.t('hourWiseAttendance')}
                    tabindex="0"
                >

                    <table class="attendance-table">

                        <caption class="sr-only">
                            {language.t('hourWiseAttendance')}
                        </caption>

                        <thead>

                            <tr>

                                <th
                                    scope="col"
                                    class="date-column"
                                >
                                    {language.t('attendanceDate')}
                                </th>

                                {#each periods as period (period)}

                                    <th scope="col">

                                        <span class="sr-only">
                                            {language.t('period')}
                                        </span>

                                        {period}

                                    </th>

                                {/each}

                                {#if hasUnassignedRecords}

                                    <th scope="col">
                                        {language.t('other')}
                                    </th>

                                {/if}

                            </tr>

                        </thead>

                        <tbody>

                            {#each dates as date (date)}

                                <tr>

                                    <th
                                        scope="row"
                                        class="date-column"
                                    >
                                        {language.formatDate(date)}
                                    </th>

                                    {#each periods as period (period)}

                                        {@const periodRecords =
                                            getPeriodRecords(
                                                date,
                                                period
                                            )}

                                        <td>

                                            {#each periodRecords as record}

                                                <span
                                                    class="attendance-status"
                                                    class:present={
                                                        statusTone(record.status)
                                                        === 'present'
                                                    }
                                                    class:absent={
                                                        statusTone(record.status)
                                                        === 'absent'
                                                    }
                                                    class:special={
                                                        statusTone(record.status)
                                                        === 'special'
                                                    }
                                                    title={`${record.subject}: ${statusLabel(record.status)}`}
                                                >

                                                    {statusCode(record.status)}

                                                    <span class="sr-only">
                                                        {record.subject},
                                                        {statusLabel(record.status)}
                                                    </span>

                                                </span>

                                            {:else}

                                                <span
                                                    class="attendance-status empty"
                                                    aria-label={language.t('notRecorded')}
                                                    title={language.t('notRecorded')}
                                                >
                                                    —
                                                </span>

                                            {/each}

                                        </td>

                                    {/each}

                                    {#if hasUnassignedRecords}

                                        <td>

                                            {#each getUnassignedRecords(date) as record}

                                                <span
                                                    class="attendance-status"
                                                    class:present={
                                                        statusTone(record.status)
                                                        === 'present'
                                                    }
                                                    class:absent={
                                                        statusTone(record.status)
                                                        === 'absent'
                                                    }
                                                    class:special={
                                                        statusTone(record.status)
                                                        === 'special'
                                                    }
                                                    title={record.subject}
                                                >
                                                    {statusCode(record.status)}

                                                    <span class="sr-only">
                                                        {record.subject},
                                                        {statusLabel(record.status)}
                                                    </span>
                                                </span>

                                            {:else}

                                                <span
                                                    class="attendance-status empty"
                                                    aria-label={language.t('notRecorded')}
                                                >
                                                    —
                                                </span>

                                            {/each}

                                        </td>

                                    {/if}

                                </tr>

                            {/each}

                        </tbody>

                    </table>

                </div>

            {:else}

                <EmptyState
                    title={language.t('noAttendanceRecords')}
                    message={language.t('chooseAnotherFilter')}
                />

            {/if}

            <p class="attendance-note">
                {language.t('attendanceRecordsNote')}
            </p>

        </section>

        <!-- ==================================
             ATTENDANCE CODE LEGEND
             ================================== -->

        <section class="card legend-section">

            <h2 class="card-title">
                {language.t('attendanceLegend')}
            </h2>

            <div class="code-legend">

                {#each legendCodes as code (code)}

                    <div class="legend-item">

                        <span
                            class="attendance-status"
                            class:present={
                                statusTone(code) === 'present'
                            }
                            class:absent={
                                statusTone(code) === 'absent'
                            }
                            class:special={
                                statusTone(code) === 'special'
                            }
                        >
                            {code}
                        </span>

                        <span>{statusLabel(code)}</span>

                    </div>

                {/each}

                <div class="legend-item">

                    <span class="attendance-status empty">
                        —
                    </span>

                    <span>
                        {language.t('notRecorded')}
                    </span>

                </div>

            </div>

            <!-- Official college attendance grouping -->

            <div class="code-group">

                <h3>
                    {language.t('hoursPresent')}
                </h3>

                <div class="code-list">

                    {#each additionalPresentCodes as code (code)}

                        <span class="attendance-status special">
                            {code}
                        </span>

                    {/each}

                </div>

            </div>

            <div class="code-group">

                <h3>
                    {language.t('hoursAbsent')}
                </h3>

                <div class="code-list">

                    {#each ['CL', 'ML', 'OD', ...additionalAbsentCodes] as code (code)}

                        <span class="attendance-status special">
                            {code}
                        </span>

                    {/each}

                </div>

            </div>

            <p class="attendance-note">
                {language.t('hourWiseAttendanceCalculation')}
            </p>

        </section>

        <!-- ==================================
             LIFE SKILL HOURS
             ================================== -->

        <section class="card life-skill-section">

            <h2 class="card-title">
                {language.t('lifeSkillHours')}
            </h2>

            <p class="section-description">
                {language.t('lifeSkillDescription')}
            </p>

            {#if lifeSkillRecords.length > 0}

                <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                <div
                    class="table-wrapper"
                    role="region"
                    aria-label={language.t('lifeSkillAttendance')}
                    tabindex="0"
                >

                    <table class="life-skill-table">

                        <caption class="sr-only">
                            {language.t('lifeSkillAttendance')}
                        </caption>

                        <thead>

                            <tr>

                                <th scope="col">
                                    {language.t('date')}
                                </th>

                                <th scope="col">
                                    {language.t('attendance')}
                                </th>

                            </tr>

                        </thead>

                        <tbody>

                            {#each lifeSkillRecords as record}

                                <tr>

                                    <th scope="row">

                                        {language.formatDate(
                                            record.date
                                        )}

                                    </th>

                                    <td>

                                        <span
                                            class="attendance-status"
                                            class:present={
                                                statusTone(record.status)
                                                === 'present'
                                            }
                                            class:absent={
                                                statusTone(record.status)
                                                === 'absent'
                                            }
                                            class:special={
                                                statusTone(record.status)
                                                === 'special'
                                            }
                                            title={statusLabel(record.status)}
                                        >
                                            {statusCode(record.status)}

                                            <span class="sr-only">
                                                {statusLabel(record.status)}
                                            </span>
                                        </span>

                                    </td>

                                </tr>

                            {/each}

                        </tbody>

                    </table>

                </div>

            {:else}

                <EmptyState
                    title={language.t('noLifeSkillRecords')}
                    message={language.t('attendanceUnavailableDescription')}
                />

            {/if}

        </section>

    </div>

    <!--
        Need Help section temporarily disabled.
        Contact College link is also hidden.
        Original functionality retained.

        <section class="card section help">

            <div>

                <h3>{language.t('needHelp')}</h3>

                <p>
                    {language.t('attendanceDescription')}
                </p>

            </div>

            <a href="/query" class="button-secondary">

                {language.t('contactCollege')}

            </a>

        </section>
    -->

{:else}

    <section class="card">

        <EmptyState
            title={language.t('attendanceUnavailable')}
            message={language.t('attendanceUnavailableDescription')}
        />

    </section>

{/if}

<style>
    /* ==========================================
       PAGE LAYOUT
       ========================================== */

    .attendance-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 18px;
    }

    .summary-section,
    .daily-section,
    .legend-section,
    .life-skill-section {
        min-width: 0;
    }

    .section-description {
        margin-bottom: 18px;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
    }

    .section-description h3 {
        margin-bottom: 6px;
        color: var(--text);
        font-size: 15px;
    }

    /* ==========================================
       ATTENDANCE CHART
       ========================================== */

    .attendance-chart {
        display: grid;
        justify-items: center;
        padding: 15px 0 28px;
    }

    .chart {
        position: relative;
        width: min(240px, 100%);
        aspect-ratio: 1;
        margin-bottom: 12px;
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

    .chart-center {
        position: absolute;
        inset: 24%;

        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;

        padding: 6px;
        border-radius: 50%;
        background: var(--surface);
        text-align: center;

        box-shadow:
            inset 0 3px 8px rgb(15 23 42 / 8%);
    }

    .chart-center strong {
        color: var(--success);
        font-size: clamp(14px, 5vw, 28px);
        overflow-wrap: anywhere;
    }

    .chart-center span {
        margin-top: 5px;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.6;
    }

    /* ==========================================
       ATTENDANCE SUMMARY
       ========================================== */

    .summary-list {
        display: grid;
    }

    .summary-row {
        display: flex;
        align-items: center;
        justify-content: space-between;

        gap: 14px;
        padding: 14px 0;

        border-bottom: 1px solid var(--border);

        font-size: 13px;
        line-height: 1.7;
    }

    .summary-row strong {
        flex-shrink: 0;
        text-align: right;
        font-size: 14px;
    }

    .summary-label {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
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

    .present-text {
        color: var(--success);
    }

    .absent-text {
        color: var(--danger);
    }

    .special-text {
        color: var(--warning);
    }

    /* ==========================================
       ATTENDANCE LEVEL
       ========================================== */

    .attendance-level {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;

        gap: 8px;
        margin-top: 18px;
        padding: 12px 14px;

        background: var(--background);
        border-radius: 8px;

        font-size: 13px;
        line-height: 1.7;
    }

    .attendance-level.satisfactory {
        background: #dcfce7;
        color: #166534;
    }

    .attendance-level.unsatisfactory {
        background: #fee2e2;
        color: #991b1b;
    }

    /* ==========================================
       ATTENDANCE FILTER
       ========================================== */

    .filter {
        margin-bottom: 22px;
    }

    .filter select {
        width: 100%;
        min-height: 44px;
    }

    /* ==========================================
       RESPONSIVE TABLE
       ========================================== */

    .table-wrapper {
        width: 100%;
        max-width: 100%;

        overflow-x: auto;

        border: 1px solid var(--border);
        border-radius: 10px;

        -webkit-overflow-scrolling: touch;
        overscroll-behavior-x: contain;
    }

    .table-wrapper:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 3px;
    }

    .attendance-table,
    .life-skill-table {
        width: 100%;
        border-spacing: 0;
        border-collapse: separate;
        font-size: 13px;
    }

    .attendance-table {
        min-width: 480px;
    }

    .life-skill-table {
        min-width: 260px;
    }

    th,
    td {
        padding: 10px 8px;
        border-bottom: 1px solid var(--border);
        text-align: center;
        vertical-align: middle;
    }

    thead th {
        min-width: 50px;
        background: var(--primary-dark);
        color: #ffffff;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
    }

    tbody th {
        color: var(--text);
        background: var(--surface);
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
    }

    tbody td {
        background: var(--surface);
    }

    tbody tr:nth-child(even) td,
    tbody tr:nth-child(even) th {
        background: var(--background);
    }

    tbody tr:last-child td,
    tbody tr:last-child th {
        border-bottom: none;
    }

    /* Keep the date visible when scrolling
       horizontally on small mobile screens. */

    .date-column {
        position: sticky;
        left: 0;
        z-index: 1;

        min-width: 122px;
        padding-inline: 12px;
        text-align: left;

        box-shadow: 1px 0 0 var(--border);
    }

    thead .date-column {
        z-index: 2;
        background: var(--primary-dark);
    }

    /* ==========================================
       ATTENDANCE STATUS CELLS
       ========================================== */

    .attendance-status {
        display: inline-flex;
        align-items: center;
        justify-content: center;

        min-width: 36px;
        min-height: 32px;
        padding: 6px 8px;

        border-radius: 6px;

        background: var(--background);
        color: var(--muted);

        font-size: 12px;
        font-weight: 600;
        line-height: 1.5;
        white-space: nowrap;
    }

    td .attendance-status {
        margin: 2px;
    }

    .attendance-status.present {
        background: #dcfce7;
        color: #166534;
    }

    .attendance-status.absent {
        background: #fee2e2;
        color: #991b1b;
    }

    .attendance-status.special {
        background: #fef3c7;
        color: #92400e;
    }

    .attendance-status.empty {
        background: transparent;
        color: var(--muted);
    }

    /* ==========================================
       ATTENDANCE CODE LEGEND
       ========================================== */

    .code-legend {
        display: grid;
        grid-template-columns: repeat(
            2,
            minmax(0, 1fr)
        );

        gap: 14px 12px;
        margin-top: 14px;
    }

    .legend-item {
        display: flex;
        align-items: center;
        gap: 10px;

        min-width: 0;

        font-size: 12px;
        line-height: 1.7;
    }

    .legend-item > span:last-child {
        overflow-wrap: anywhere;
    }

    .code-group {
        margin-top: 20px;
        padding-top: 16px;
        border-top: 1px solid var(--border);
    }

    .code-group h3 {
        margin-bottom: 10px;
        font-size: 13px;
        font-weight: 600;
    }

    .code-list {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    /* ==========================================
       LIFE SKILL HOURS
       ========================================== */

    .life-skill-table th,
    .life-skill-table td {
        padding: 12px 10px;
    }

    .life-skill-table th:first-child {
        text-align: left;
        padding-left: 16px;
    }

    /* ==========================================
       INFORMATION NOTES
       ========================================== */

    .attendance-note {
        margin-top: 20px;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.8;
    }

    /* ==========================================
       SCREEN READER ACCESSIBILITY
       ========================================== */

    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
    }

    /*
        Need Help styles temporarily disabled.

        .help {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 18px;
        }

        .help p {
            margin-top: 6px;
            color: var(--muted);
            font-size: 13px;
        }
    */

    /* ==========================================
       SMALL MOBILE SCREENS
       ========================================== */

    @media (max-width: 380px) {
        .code-legend {
            grid-template-columns: minmax(0, 1fr);
        }

        .summary-row {
            font-size: 12px;
        }

        .summary-row strong {
            font-size: 13px;
        }
    }

    /* ==========================================
       LAPTOP AND DESKTOP
       ========================================== */

    @media (min-width: 1200px) {
        .attendance-layout {
            grid-template-columns:
                minmax(280px, 0.85fr)
                minmax(0, 1.15fr);

            align-items: start;
        }

        .summary-section {
            grid-column: 1;
            grid-row: 1;
        }

        .daily-section {
            grid-column: 2;
            grid-row: 1 / 3;
        }

        .legend-section {
            grid-column: 1;
            grid-row: 2;
        }

        .life-skill-section {
            grid-column: 1 / -1;
        }
    }
</style>
