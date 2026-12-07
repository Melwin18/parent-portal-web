
<script lang="ts">
    import { onMount } from 'svelte';

    import { getLanguage } from '../i18n/language.svelte';
    import type { Language } from '../i18n/settings';
    import type { TranslationKey } from '../i18n/en';

    const language = getLanguage();

    type PushConfig = {
        enabled: boolean;
        publicKey: string | null;
    };

    type PushStatus = {
        enabled: boolean;
        subscribed: boolean;
    };

    type SubscribeResponse = {
        success: boolean;
        subscribed: boolean;
        created: boolean;
        language: Language;
    };

    type UnsubscribeResponse = {
        success: boolean;
        subscribed: boolean;
    };

    type LanguageResponse = {
        success: boolean;
        subscribed: boolean;
        language: Language;
    };

    // Component state

    let supported = $state(false);
    let initialized = $state(false);
    let loading = $state(true);
    let busy = $state(false);
    let enabled = $state(false);
    let subscribed = $state(false);
    let statusKnown = $state(false);
    let permission = $state<NotificationPermission>('default');

    let errorKey = $state<TranslationKey | null>(null);

    let registration: ServiceWorkerRegistration | null = null;

    let subscription =
        $state.raw<PushSubscription | null>(null);

    let publicKey: string | null = null;

    let syncedLanguage =
        $state<Language | null>(null);

    let languageSyncFailed = $state(false);
    let languageSyncing = $state(false);

    let destroyed = false;

    const REQUEST_TIMEOUT = 15_000;
    const WORKER_TIMEOUT = 10_000;

    // Safe API errors

    class PushApiError extends Error {
        readonly status: number;

        constructor(status: number) {
            super('Push API request failed.');

            this.name = 'PushApiError';
            this.status = status;
        }
    }

    class PushComponentError extends Error {
        readonly key: TranslationKey;

        constructor(key: TranslationKey) {
            super(key);

            this.name = 'PushComponentError';
            this.key = key;
        }
    }

    // Authenticated, same-origin API requests

    async function requestJson<T>(
        path: string,
        method: 'GET' | 'POST' = 'GET',
        body?: object
    ): Promise<T> {

        const controller = new AbortController();

        const timeout = setTimeout(
            () => controller.abort(),
            REQUEST_TIMEOUT
        );

        try {
            const response = await fetch(path, {
                method,
                credentials: 'same-origin',
                cache: 'no-store',
                redirect: 'error',

                headers: {
                    Accept: 'application/json',

                    ...(method === 'POST'
                        ? {
                            'Content-Type': 'application/json'
                        }
                        : {})
                },

                body: method === 'POST'
                    ? JSON.stringify(body ?? {})
                    : undefined,

                signal: controller.signal
            });

            if (!response.ok) {
                throw new PushApiError(response.status);
            }

            return await response.json() as T;

        } finally {
            clearTimeout(timeout);
        }
    }

    // Browser compatibility

    function isSupported(): boolean {
        return (
            window.isSecureContext &&
            'serviceWorker' in navigator &&
            'PushManager' in window &&
            'Notification' in window
        );
    }

    // Wait for SvelteKit's registered service worker.
    // Never wait indefinitely for activation.

    async function getReadyWorker():
        Promise<ServiceWorkerRegistration> {

        let timeout: ReturnType<typeof setTimeout>
            | undefined;

        try {
            return await Promise.race([
                navigator.serviceWorker.ready,

                new Promise<never>((_, reject) => {
                    timeout = setTimeout(() => {
                        reject(
                            new PushComponentError(
                                'pushWorkerUnavailable'
                            )
                        );
                    }, WORKER_TIMEOUT);
                })
            ]);

        } finally {
            if (timeout !== undefined) {
                clearTimeout(timeout);
            }
        }
    }

    // Convert the public VAPID key into the
    // ArrayBuffer format required by PushManager.

    function convertVapidKey(key: string): ArrayBuffer {

        if (!/^[A-Za-z0-9_-]+$/.test(key)) {
            throw new PushComponentError(
                'pushConfigurationUnavailable'
            );
        }

        const padding = '='.repeat(
            (4 - key.length % 4) % 4
        );

        const base64 = (key + padding)
            .replace(/-/g, '+')
            .replace(/_/g, '/');

        const decoded = window.atob(base64);

        const buffer = new ArrayBuffer(decoded.length);
        const bytes = new Uint8Array(buffer);

        for (let index = 0; index < decoded.length; index++) {
            bytes[index] = decoded.charCodeAt(index);
        }

        if (
            bytes.length !== 65 ||
            bytes[0] !== 4
        ) {
            throw new PushComponentError(
                'pushConfigurationUnavailable'
            );
        }

        return buffer;
    }

    // Verify that a native subscription uses
    // the current server's VAPID public key.

    function usesCurrentKey(
        current: PushSubscription,
        expectedKey: ArrayBuffer
    ): boolean {

        const existingKey =
            current.options.applicationServerKey;

        if (!existingKey) {
            return false;
        }

        const existing = new Uint8Array(existingKey);
        const expected = new Uint8Array(expectedKey);

        return (
            existing.length === expected.length &&
            existing.every(
                (value, index) => value === expected[index]
            )
        );
    }

    // Retrieve browser-safe server configuration.

    async function loadConfiguration(): Promise<void> {

        const result = await requestJson<PushConfig>(
            '/api/push/config'
        );

        enabled = result.enabled;
        publicKey = result.publicKey;

        if (enabled) {
            if (!publicKey) {
                throw new PushComponentError(
                    'pushConfigurationUnavailable'
                );
            }

            convertVapidKey(publicKey);
        }
    }

    // Verify ownership of the current subscription.

    async function checkStatus(
        current: PushSubscription
    ): Promise<PushStatus> {

        return requestJson<PushStatus>(
            '/api/push/status',
            'POST',
            {
                endpoint: current.endpoint
            }
        );
    }

    // Convert technical errors into translated messages.
    // Do not display raw server errors or credentials.

    function getErrorKey(
        cause: unknown
    ): TranslationKey {

        if (cause instanceof PushComponentError) {
            return cause.key;
        }

        if (cause instanceof PushApiError) {
            switch (cause.status) {
                case 401:
                    return 'pushSessionExpired';

                case 409:
                    return 'pushAccountConflict';

                case 429:
                    return 'pushDeviceLimit';

                case 503:
                    return 'pushUnavailable';

                default:
                    return 'pushOperationFailed';
            }
        }

        if (
            cause instanceof DOMException &&
            cause.name === 'NotAllowedError'
        ) {
            return 'pushPermissionDenied';
        }

        return 'pushOperationFailed';
    }

    // Initialize without requesting permission.

    async function initialize(): Promise<void> {

        if (busy || languageSyncing || destroyed) {
            return;
        }

        loading = true;
        initialized = false;
        statusKnown = false;
        errorKey = null;
        subscribed = false;
        syncedLanguage = null;
        languageSyncFailed = false;

        try {
            supported = isSupported();

            if (!supported) {
                return;
            }

            permission = Notification.permission;

            await loadConfiguration();

            if (destroyed) {
                return;
            }

            registration = await getReadyWorker();

            subscription =
                await registration.pushManager.getSubscription();

            if (subscription) {
                const status = await checkStatus(subscription);

                enabled = status.enabled;
                subscribed = status.subscribed;
            }

            statusKnown = true;

        } catch (cause) {
            errorKey = getErrorKey(cause);

        } finally {
            if (!destroyed) {
                initialized = true;
                loading = false;
            }
        }
    }

    // Enable notifications.
    // This function runs only after a button click.

    async function enableNotifications(): Promise<void> {

        if (
            busy ||
            loading ||
            languageSyncing ||
            !supported ||
            !enabled ||
            !statusKnown ||
            !registration ||
            !publicKey
        ) {
            return;
        }

        busy = true;
        errorKey = null;

        let newlyCreated: PushSubscription | null = null;
        let registrationAttempted = false;

        try {
            // Request permission before other asynchronous
            // operations to preserve user activation.

            permission = Notification.permission;

            if (permission === 'default') {
                permission =
                    await Notification.requestPermission();
            }

            if (permission !== 'granted') {
                errorKey = permission === 'denied'
                    ? 'pushPermissionDenied'
                    : 'pushPermissionRequired';

                return;
            }

            const applicationServerKey =
                convertVapidKey(publicKey);

            let current =
                await registration.pushManager.getSubscription();

            // Do not silently replace a subscription
            // registered using different VAPID credentials.

            if (
                current &&
                !usesCurrentKey(
                    current,
                    applicationServerKey
                )
            ) {
                throw new PushComponentError(
                    'pushSubscriptionKeyMismatch'
                );
            }

            if (!current) {
                current =
                    await registration.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey
                    });

                newlyCreated = current;
            }

            subscription = current;

            const selectedLanguage = language.current;

            registrationAttempted = true;

            const result =
                await requestJson<SubscribeResponse>(
                    '/api/push/subscribe',
                    'POST',
                    {
                        subscription: current.toJSON(),
                        language: selectedLanguage
                    }
                );

            if (!result.success || !result.subscribed) {
                throw new PushComponentError(
                    'pushOperationFailed'
                );
            }

            subscribed = true;
            statusKnown = true;
            syncedLanguage = result.language;
            languageSyncFailed = false;

        } catch (cause) {
            errorKey = getErrorKey(cause);

            // Roll back a newly created browser subscription
            // when the server definitively rejects registration.
            //
            // Do not roll back after an ambiguous network
            // failure: the server may have saved the record.

            const definitiveRejection =
                cause instanceof PushApiError &&
                cause.status >= 400 &&
                cause.status < 500;

            if (
                newlyCreated &&
                (!registrationAttempted || definitiveRejection)
            ) {
                try {
                    await newlyCreated.unsubscribe();

                    subscription =
                        await registration?.pushManager
                            .getSubscription() ?? null;

                } catch {
                    // Allow recovery through a status refresh.
                }
            }

            statusKnown = false;

        } finally {
            busy = false;
        }
    }

    // Disable notifications for this device only.

    async function disableNotifications(): Promise<void> {

        if (
            busy ||
            loading ||
            languageSyncing ||
            !registration
        ) {
            return;
        }

        busy = true;
        errorKey = null;

        try {
            const current =
                await registration.pushManager.getSubscription();

            if (!current) {
                subscription = null;
                subscribed = false;
                statusKnown = true;
                syncedLanguage = null;
                return;
            }

            // Remove the authenticated server record first.
            // This works even when PUSH_ENABLED=false.

            const result =
                await requestJson<UnsubscribeResponse>(
                    '/api/push/unsubscribe',
                    'POST',
                    {
                        endpoint: current.endpoint
                    }
                );

            if (!result.success || result.subscribed) {
                throw new PushComponentError(
                    'pushOperationFailed'
                );
            }

            subscribed = false;
            syncedLanguage = null;
            languageSyncFailed = false;

            // Then remove the native browser subscription.

            await current.unsubscribe();

            subscription =
                await registration.pushManager.getSubscription();

            if (subscription) {
                throw new PushComponentError(
                    'pushBrowserCleanupFailed'
                );
            }

            statusKnown = true;

        } catch (cause) {
            errorKey = getErrorKey(cause);
            statusKnown = false;

        } finally {
            busy = false;
        }
    }

    // Synchronize notification language independently
    // from the portal's existing language switcher.

    async function synchronizeLanguage(
        current: PushSubscription,
        targetLanguage: Language
    ): Promise<void> {

        languageSyncing = true;

        try {
            const result =
                await requestJson<LanguageResponse>(
                    '/api/push/language',
                    'POST',
                    {
                        endpoint: current.endpoint,
                        language: targetLanguage
                    }
                );

            if (!result.success || !result.subscribed) {
                throw new PushComponentError(
                    'pushLanguageSyncFailed'
                );
            }

            syncedLanguage = result.language;
            languageSyncFailed = false;

        } catch (cause) {

            if (
                cause instanceof PushApiError &&
                cause.status === 404
            ) {
                // Server registration no longer exists.
                subscribed = false;
                syncedLanguage = null;
            }

            // A notification sync failure must not prevent
            // the parent from changing the portal language.

            languageSyncFailed = true;

        } finally {
            languageSyncing = false;
        }
    }

    // React to a successfully changed portal language.
    // Serialize language updates to avoid out-of-order writes.

    $effect(() => {

        const selectedLanguage = language.current;
        const current = subscription;

        if (
            initialized &&
            statusKnown &&
            supported &&
            subscribed &&
            current &&
            !busy &&
            !loading &&
            !languageSyncing &&
            !languageSyncFailed &&
            syncedLanguage !== selectedLanguage
        ) {
            void synchronizeLanguage(
                current,
                selectedLanguage
            );
        }
    });

    // Refresh status when the parent returns from
    // browser or device notification settings.

    function handleVisibilityChange(): void {
        if (
            document.visibilityState === 'visible' &&
            !busy &&
            !loading &&
            !languageSyncing
        ) {
            void initialize();
        }
    }

    onMount(() => {
        destroyed = false;

        void initialize();

        document.addEventListener(
            'visibilitychange',
            handleVisibilityChange
        );

        return () => {
            destroyed = true;

            document.removeEventListener(
                'visibilitychange',
                handleVisibilityChange
            );
        };
    });
</script>

<section
    class="card push-settings"
    aria-busy={loading || busy || languageSyncing}
>

    <div class="push-heading">

        <div class="push-icon" aria-hidden="true">

            <svg
                width="25"
                height="25"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
            >
                <path d="M18 8A6 6 0 0 0 6 8C6 15 3 16 3 17H21C21 16 18 15 18 8" />

                <path d="M10 21H14" />

                {#if subscribed && permission === 'granted'}
                    <path d="m9 12 2 2 4-4" />
                {/if}
            </svg>

        </div>

        <div class="heading-text">

            <h2>{language.t('pushNotifications')}</h2>

            <p>{language.t('pushDescription')}</p>

        </div>

    </div>

    {#if loading}

        <p class="status-text" role="status">
            {language.t('pushChecking')}
        </p>

    {:else if !supported}

        <p class="status-text">
            {language.t('pushUnsupported')}
        </p>

        <p class="installation-note">
            {language.t('pushInstallHint')}
        </p>

    {:else if !statusKnown}

        <button
            type="button"
            class="button-secondary push-button"
            disabled={busy}
            onclick={() => initialize()}
        >
            {language.t('pushRefreshStatus')}
        </button>

    {:else}

        {#if !enabled}

            <p class="status-text">
                {language.t('pushUnavailable')}
            </p>

        {:else if permission === 'denied'}

            <p class="status-text warning">
                {language.t('pushPermissionDenied')}
            </p>

        {:else if subscribed && permission === 'granted'}

            <p class="status-text success" role="status">
                {language.t('pushSubscribed')}
            </p>

        {:else}

            <p class="status-text">
                {language.t('pushNotSubscribed')}
            </p>

        {/if}

        <div class="push-actions">

            {#if subscribed}

                <button
                    type="button"
                    class="button-secondary push-button"
                    disabled={busy || languageSyncing}
                    onclick={disableNotifications}
                >
                    {busy
                        ? language.t('pushUpdating')
                        : language.t('disablePushNotifications')}
                </button>

            {:else}

                <button
                    type="button"
                    class="button-primary push-button"
                    disabled={
                        busy ||
                        languageSyncing ||
                        !enabled ||
                        permission === 'denied'
                    }
                    onclick={enableNotifications}
                >
                    {busy
                        ? language.t('pushUpdating')
                        : language.t('enablePushNotifications')}
                </button>

                {#if subscription}

                    <button
                        type="button"
                        class="button-secondary push-button"
                        disabled={busy || languageSyncing}
                        onclick={disableNotifications}
                    >
                        {language.t('pushRemoveBrowserSubscription')}
                    </button>

                {/if}

            {/if}

        </div>

    {/if}

    {#if languageSyncing}

        <p class="status-text" role="status">
            {language.t('pushLanguageUpdating')}
        </p>

    {/if}

    {#if languageSyncFailed}

        <div class="push-error" role="alert">

            <p>{language.t('pushLanguageSyncFailed')}</p>

            <button
                type="button"
                class="button-secondary push-button"
                disabled={busy || languageSyncing || loading}
                onclick={() => initialize()}
            >
                {language.t('pushRefreshStatus')}
            </button>

        </div>

    {/if}

    {#if errorKey}

        <p class="push-error" role="alert">
            {language.t(errorKey)}
        </p>

    {/if}

    <p class="privacy-note">
        {language.t('pushPrivacyNote')}
    </p>

</section>

<style>
    .push-settings {
        display: grid;
        gap: 16px;
        min-width: 0;
    }

    .push-heading {
        display: flex;
        align-items: flex-start;
        gap: 14px;
    }

    .push-icon {
        display: grid;
        place-items: center;

        width: 46px;
        height: 46px;
        flex-shrink: 0;

        border-radius: 12px;
        background: var(--primary-light);
        color: var(--primary);
    }

    .heading-text {
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .heading-text h2 {
        font-size: 17px;
        line-height: 1.6;
    }

    .heading-text p {
        margin-top: 6px;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
    }

    .status-text,
    .installation-note {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
    }

    .status-text.success {
        color: var(--success);
        font-weight: 600;
    }

    .status-text.warning {
        color: var(--warning);
    }

    .push-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
    }

    .push-button {
        width: 100%;
        min-height: 46px;
        white-space: normal;
    }

    .push-error {
        display: grid;
        gap: 12px;

        padding: 12px;
        border-radius: 9px;

        color: var(--danger);
        background: var(--danger-light);

        font-size: 13px;
        line-height: 1.8;
        overflow-wrap: anywhere;
    }

    .privacy-note {
        padding-top: 14px;
        border-top: 1px solid var(--border);
        color: var(--muted);
        font-size: 12px;
        line-height: 1.8;
    }

    @media (min-width: 768px) {
        .push-button {
            width: fit-content;
        }

        .heading-text h2 {
            font-size: 19px;
        }
    }
</style>
