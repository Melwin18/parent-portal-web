
<script lang="ts">
    import type { LinkedStudent } from '../linked-student';

    import StudentAvatar from './StudentAvatar.svelte';

    import { getLanguage } from '../i18n/language.svelte';

    let {
        student
    }: {
        student: LinkedStudent;
    } = $props();

    const language = getLanguage();
</script>

<section
    class="student-profile"
    aria-label={language.t('studentProfile')}
>

    <div class="identity">

        <StudentAvatar
            name={student.name}
            size={68}
        />

        <div class="student-name">

            <span class="eyebrow">
                {language.t('yourChild')}
            </span>

            <h2>{student.name}</h2>

            <p>{student.department ?? '—'}</p>

        </div>

    </div>

    <dl class="details">

        <div>

            <dt>{language.t('registerNumber')}</dt>

            <dd>{student.registerNumber}</dd>

        </div>

        <div>

            <dt>{language.t('batch')}</dt>

            <dd>{student.batch ?? '—'}</dd>

        </div>

        <div>

            <dt>{language.t('semester')}</dt>

            <dd>{student.semester ?? '—'}</dd>

        </div>

    </dl>

    <a class="switch-child" href="/children">

        {language.t('switchChild')}

        <span aria-hidden="true">›</span>

    </a>

</section>

<style>
    .student-profile {
        display: grid;
        gap: 18px;
        padding: 20px;
        border-radius: 18px;
        background: var(--sidebar);
        color: white;
    }

    .identity {
        display: flex;
        align-items: center;
        gap: 15px;
    }

    .student-name {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .eyebrow {
        font-size: 11px;
        font-weight: 600;
        color: #bfdbfe;
        line-height: 1.7;
    }

    h2 {
        margin: 5px 0;
        font-size: 21px;
        line-height: 1.5;
    }

    p {
        color: #dbe5f1;
        font-size: 14px;
    }

    .details {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        margin: 0;
    }

    .details div {
        min-width: 0;
        padding: 10px 7px;
        background: rgb(255 255 255 / 9%);
        border: 1px solid rgb(255 255 255 / 10%);
        border-radius: 9px;
        overflow-wrap: anywhere;
    }

    dt {
        color: #dbe5f1;
        font-size: 11px;
        line-height: 1.7;
    }

    dd {
        margin: 6px 0 0;
        font-size: 14px;
        font-weight: 600;
    }

    .switch-child {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 44px;
        padding: 10px 14px;
        border: 1px solid #7895b8;
        border-radius: 9px;
        color: white;
        font-size: 14px;
        font-weight: 600;
    }

    .switch-child:hover {
        background: rgb(255 255 255 / 10%);
    }

    @media (min-width: 1280px) {
        .student-profile {
            grid-template-columns:
                minmax(0, 1fr)
                minmax(300px, 1fr)
                auto;
            align-items: center;
            gap: 24px;
            padding: 26px;
        }

        .switch-child {
            max-width: 220px;
        }
    }
</style>
