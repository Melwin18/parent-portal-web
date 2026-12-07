<script lang="ts">
    import type { PageProps } from './$types';
    import { enhance } from '$app/forms';

    import { getLanguage } from '../../lib/i18n/language.svelte';
    import type { TranslationKey } from '../../lib/i18n/en';

    let { data, form }: PageProps = $props();

    const language = getLanguage();

    let loading = $state(false);

    const otpStep = $derived(form?.step === 'otp');

    const messageKeys: Record<string, TranslationKey> = {
        'Enter a valid mobile number.': 'invalidMobile',
        'Enter a valid six-digit OTP.': 'validOtpRequired',
        'Enter a valid five-digit OTP.': 'validErpOtpRequired',
        'Authentication is not configured.': 'authNotConfigured',
        'Secure ERP connectivity is required.': 'erpHttpsRequired',
        'Secure portal access is required.': 'portalHttpsRequired',
        'Too many OTP requests. Please try again later.': 'otpRateLimited',
        'Unable to connect to ERP. Please try again later.': 'erpConnectionFailed',
        'ERP authentication failed. Check your details and try again.': 'erpAuthenticationFailed',
        'ERP authentication is currently unavailable.': 'erpUnavailable',
        'Invalid or expired OTP.': 'invalidOtp',
        'OTP requested successfully.': 'otpRequested',
        'Unable to request OTP. Please try again later.': 'otpRequestFailed',
        'Unable to start session. Please try again.': 'sessionFailed'
    };

    function translateMessage(message: string): string {
        const key = messageKeys[message];

        return key ? language.t(key) : message;
    }
</script>

<svelte:head>
    <title>
        {language.t('login')} | {language.t('portalName')}
    </title>
</svelte:head>

<main class="login-page">

    <section class="login-card">

        <header>

            <div class="logo">PP</div>

            <span class="label">
                {language.t('collegePortal')}
            </span>

            <h1>{language.t('portalName')}</h1>

            <p>{language.t('signInDescription')}</p>

        </header>

        {#if form?.error}
            <div class="alert error" role="alert">
                {translateMessage(form.error)}
            </div>
        {/if}

        {#if form?.message}
            <div class="alert success" role="status">
                {translateMessage(form.message)}
            </div>
        {/if}

        {#if !otpStep}

            <form
                method="POST"
                action="?/sendOtp"
                use:enhance={() => {
                    loading = true;

                    return async ({ update }) => {
                        try {
                            await update();
                        } finally {
                            loading = false;
                        }
                    };
                }}
            >

                <label for="mobile">
                    {language.t('registeredMobile')}
                </label>

                <div class="mobile-input">

                    <span>+91</span>

                    <input
                        id="mobile"
                        name="mobile"
                        type="tel"
                        inputmode="numeric"
                        autocomplete="tel-national"
                        placeholder={language.t('enterMobile')}
                        pattern={'[6-9][0-9]{9}'}
                        minlength="10"
                        maxlength="10"
                        title={language.t('invalidMobile')}
                        value={form?.mobile?.replace(/^\+91/, '') ?? ''}
                        required
                    />

                </div>

                <button
                    class="primary"
                    type="submit"
                    disabled={loading}
                >
                    {loading
                        ? language.t('requestingOtp')
                        : language.t('sendOtp')}
                </button>

            </form>

        {:else}

            <form
                method="POST"
                action="?/verify"
                use:enhance={() => {
                    loading = true;

                    return async ({ update }) => {
                        try {
                            await update();
                        } finally {
                            loading = false;
                        }
                    };
                }}
            >

                <p class="otp-description">

                    {language.current === 'ta'
                        ? 'இந்த கைப்பேசி எண்ணுக்கான OTP எண்ணை உள்ளிடவும்:'
                        : 'Enter the OTP requested for:'}

                    <strong>{form?.mobile}</strong>

                </p>

                <input
                    type="hidden"
                    name="mobile"
                    value={form?.mobile ?? ''}
                />

                <label for="otp">
                    {language.t('otpCode')}
                </label>

                <input
                    id="otp"
                    class="otp-input"
                    name="otp"
                    type="text"
                    inputmode="numeric"
                    autocomplete="one-time-code"
                    placeholder={'0'.repeat(data.otpLength)}
                    pattern={`[0-9]{${data.otpLength}}`}
                    minlength={data.otpLength}
                    maxlength={data.otpLength}
                    title={language.t(data.otpLength === 5 ? 'validErpOtpRequired' : 'validOtpRequired')}
                    required
                />

                <button
                    class="primary"
                    type="submit"
                    disabled={loading}
                >
                    {loading
                        ? language.t('verifyingOtp')
                        : language.t('verifyOtp')}
                </button>

            </form>

            <form
                method="POST"
                action="?/sendOtp"
                class="resend-form"
            >

                <input
                    type="hidden"
                    name="mobile"
                    value={form?.mobile ?? ''}
                />

                <button
                    type="submit"
                    class="text-button"
                    disabled={loading}
                >
                    {language.t('resendOtp')}
                </button>

            </form>

            <a class="change-number" href="/login">
                {language.t('changeMobile')}
            </a>

        {/if}

        {#if data.demoMode}

            <div class="demo">

                <strong>
                    {language.current === 'ta'
                        ? 'சோதனைப் பதிப்பு'
                        : 'Development mode'}
                </strong>

                <span>
                    {language.t('registeredMobile')}: 9000000001
                </span>

                <span>OTP: 123456</span>

                <small>
                    {language.current === 'ta'
                        ? 'SMS அனுப்பப்படாது.'
                        : 'No SMS will be sent.'}
                </small>

            </div>

        {/if}

        <footer>
            {language.current === 'ta'
                ? 'உள்நுழைவதில் சிக்கல் இருந்தால் கல்லூரி அலுவலகத்தை அணுகவும்.'
                : 'Having trouble signing in? Contact your college administration.'}
        </footer>

    </section>

</main>

<style>
    .login-page {
        min-height: calc(100dvh - 80px);
        display: grid;
        place-items: center;
        padding: 24px 16px;
    }

    .login-card {
        width: 100%;
        max-width: 420px;
        padding: 32px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 16px;
    }

    header {
        text-align: center;
        margin-bottom: 28px;
    }

    .logo {
        display: grid;
        place-items: center;
        width: 60px;
        height: 60px;
        margin: 0 auto 18px;
        border-radius: 14px;
        background: var(--primary);
        color: white;
        font-size: 22px;
        font-weight: 700;
    }

    .label {
        font-size: 11px;
        font-weight: 600;
        color: var(--primary);
        line-height: 1.8;
    }

    h1 {
        margin: 12px 0;
        font-size: 26px;
        line-height: 1.5;
    }

    header p,
    .otp-description {
        color: var(--muted);
        font-size: 14px;
        line-height: 1.8;
    }

    form {
        display: grid;
        gap: 14px;
    }

    label {
        font-size: 14px;
        font-weight: 600;
        line-height: 1.7;
    }

    .mobile-input {
        display: flex;
        align-items: center;
        border: 1px solid var(--border);
        border-radius: 8px;
        overflow: hidden;
    }

    .mobile-input span {
        padding: 14px;
        background: var(--background);
        border-right: 1px solid var(--border);
        font-size: 14px;
        flex-shrink: 0;
    }

    .mobile-input input {
        width: 100%;
        min-width: 0;
        padding: 14px 12px;
        border: none;
        background: transparent;
        font-size: 16px;
    }

    .mobile-input:focus-within {
        border-color: var(--primary);
        outline: 2px solid var(--primary-light);
    }

    .otp-input {
        width: 100%;
        min-height: 52px;
        padding: 14px;
        text-align: center;
        font-size: 24px;
        letter-spacing: 8px;
        border: 1px solid var(--border);
        border-radius: 8px;
    }

    button {
        min-height: 44px;
        padding: 14px;
        border: none;
        border-radius: 8px;
        font-weight: 600;
    }

    .primary {
        background: var(--primary);
        color: white;
    }

    .primary:hover {
        background: var(--primary-dark);
    }

    button:disabled {
        opacity: 0.6;
    }

    .resend-form {
        margin-top: 12px;
    }

    .text-button {
        padding: 8px;
        background: transparent;
        color: var(--primary);
        font-size: 14px;
    }

    .text-button:hover {
        background: var(--background);
    }

    .change-number {
        display: block;
        margin-top: 12px;
        text-align: center;
        font-size: 14px;
        color: var(--primary);
    }

    .alert {
        padding: 12px;
        margin-bottom: 16px;
        border-radius: 8px;
        font-size: 13px;
        line-height: 1.8;
    }

    .error {
        background: var(--danger-light);
        color: var(--danger);
    }

    .success {
        background: var(--success-light);
        color: var(--success);
    }

    .demo {
        display: grid;
        gap: 6px;
        margin-top: 24px;
        padding: 14px;
        background: var(--primary-light);
        border-radius: 8px;
        color: var(--primary-dark);
        font-size: 13px;
        line-height: 1.8;
    }

    footer {
        margin-top: 24px;
        padding-top: 18px;
        border-top: 1px solid var(--border);
        text-align: center;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.8;
    }

    @media (max-width: 480px) {
        .login-card {
            padding: 24px 20px;
        }
    }
</style>
