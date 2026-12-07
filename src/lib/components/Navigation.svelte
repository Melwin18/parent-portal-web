
<script lang="ts">
    import { page } from '$app/state';

    import { navigation } from '../navigation';
    import { getLanguage } from '../i18n/language.svelte';

    let {
        unreadCount = 0
    }: {
        unreadCount?: number;
    } = $props();

    const language = getLanguage();

    let moreOpen = $state(false);

    const mobileNavigation = navigation.slice(0, 4);
    const moreNavigation = navigation.slice(4);

    // Prevent invalid or negative notification counts.
    const safeUnreadCount = $derived(
        Number.isFinite(unreadCount)
            ? Math.max(0, Math.floor(unreadCount))
            : 0
    );

    // Keep the badge compact for large notification counts.
    const badgeCount = $derived(
        safeUnreadCount > 99
            ? '99+'
            : String(safeUnreadCount)
    );

    let loggingOut = $state(false);

    // Bound browser cleanup so it cannot indefinitely delay logout.
    async function withTimeout<T>(operation: Promise<T>): Promise<T> {
        let timer: ReturnType<typeof setTimeout> | undefined;

        try {
            return await Promise.race([
                operation,
                new Promise<never>((_, reject) => {
                    timer = setTimeout(() => reject(new Error('Cleanup timed out.')), 2000);
                })
            ]);
        } finally {
            if (timer !== undefined) clearTimeout(timer);
        }
    }

    async function handleLogout(event: SubmitEvent): Promise<void> {
        event.preventDefault();
        if (loggingOut) return;

        const form = event.currentTarget as HTMLFormElement;
        loggingOut = true;
        let endpoint = '';

        try {
            if ('serviceWorker' in navigator) {
                const registration = await withTimeout(
                    navigator.serviceWorker.getRegistration()
                );

                if (registration && 'pushManager' in registration) {
                    const subscription = await withTimeout(
                        registration.pushManager.getSubscription()
                    );

                    if (subscription) {
                        // Capture the endpoint before native unsubscription.
                        endpoint = subscription.endpoint;
                        await withTimeout(subscription.unsubscribe());
                    }
                }
            }
        } catch {
            // Still submit the logout form if browser cleanup fails.
            // Do not log private subscription details.
        } finally {
            // The mobile More menu may have closed during cleanup.
            // Use a fallback form if the original has been detached.
            const logoutForm = form.isConnected
                ? form
                : document.createElement('form');

            if (!logoutForm.isConnected) {
                logoutForm.method = 'POST';
                logoutForm.action = '/logout';
                logoutForm.hidden = true;
                document.body.appendChild(logoutForm);
            }

            let input = logoutForm.querySelector<HTMLInputElement>(
                'input[name="pushEndpoint"]'
            );

            if (!input) {
                input = document.createElement('input');
                input.type = 'hidden';
                input.name = 'pushEndpoint';
                logoutForm.appendChild(input);
            }

            input.value = endpoint;

            // Native submit bypasses the handler and avoids recursion.
            HTMLFormElement.prototype.submit.call(logoutForm);
        }
    }

    function closeMore(): void {
        moreOpen = false;
    }

    function notificationLabel(label: string): string {
        if (safeUnreadCount === 0) {
            return label;
        }

        return `${label}, ${language.t('unreadNotifications')}: ${safeUnreadCount}`;
    }
</script>

<!-- ========================================== -->
<!-- NAVIGATION ICONS -->
<!-- ========================================== -->

{#snippet icon(name: string)}
    <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        {#if name === 'home'}

            <path d="M3 10L12 3L21 10V21H15V14H9V21H3Z" />

        {:else if name === 'classes'}

            <rect
                x="3"
                y="5"
                width="18"
                height="16"
                rx="2"
            />

            <path d="M7 3V7M17 3V7M3 10H21M8 15L11 18L16 13" />

        {:else if name === 'exams'}

            <path d="M3 7L12 3L21 7L12 11Z" />

            <path d="M6 9V16Q12 21 18 16V9M21 7V15" />

        {:else if name === 'fees'}

            <rect
                x="3"
                y="5"
                width="18"
                height="15"
                rx="2"
            />

            <path d="M3 10H21M7 15H11" />

        {:else if name === 'hostel'}

            <path d="M3 4V21M21 12V21M3 17H21" />

            <path d="M7 12H21V17H3V12Z" />

            <rect
                x="5"
                y="8"
                width="5"
                height="4"
                rx="1"
            />

        {:else if name === 'query'}

            <!-- Retained for Contact College. -->

            <path d="M4 4H20V17H10L4 21Z" />

            <path d="M8 9H16M8 13H13" />

        {:else if name === 'inbox'}

            <!-- Notification bell -->

            <path d="M18 8A6 6 0 0 0 6 8C6 15 3 16 3 17H21C21 16 18 15 18 8" />

            <path d="M10 21H14" />

        {:else if name === 'switch'}

            <path d="M4 7H20M16 3L20 7L16 11" />

            <path d="M20 17H4M8 13L4 17L8 21" />

        {:else if name === 'logout'}

            <path d="M10 3H4V21H10" />

            <path d="M9 12H21M17 8L21 12L17 16" />

        {:else}

            <!-- More menu icon -->

            <circle cx="5" cy="12" r="1" />

            <circle cx="12" cy="12" r="1" />

            <circle cx="19" cy="12" r="1" />

        {/if}
    </svg>
{/snippet}

<!-- ========================================== -->
<!-- NOTIFICATION BADGE -->
<!-- ========================================== -->

{#snippet notificationBadge()}
    {#if safeUnreadCount > 0}
        <span
            class="notification-badge"
            aria-hidden="true"
        >
            {badgeCount}
        </span>
    {/if}
{/snippet}

<!-- ========================================== -->
<!-- KEYBOARD HANDLING -->
<!-- ========================================== -->

<svelte:window
    onkeydown={(event) => {
        if (event.key === 'Escape') {
            closeMore();
        }
    }}
/>

<!-- ========================================== -->
<!-- DESKTOP SIDEBAR -->
<!-- ========================================== -->

<aside class="sidebar">

    <a href="/dashboard" class="brand">

        <div class="brand-icon">
            {@render icon('exams')}
        </div>

        <div class="brand-text">

            <strong>
                {language.t('portalName')}
            </strong>

            <small>
                {language.t('collegeInformation')}
            </small>

        </div>

    </a>

    <span class="menu-label">
        {language.t('studentMenu')}
    </span>

    <nav aria-label={language.t('studentMenu')}>

        {#each navigation as item (item.href)}

            <a
                href={item.href}
                class:active={page.url.pathname === item.href}
                aria-current={page.url.pathname === item.href
                    ? 'page'
                    : undefined}
                aria-label={item.href === '/inbox'
                    ? notificationLabel(
                        language.t(item.labelKey)
                    )
                    : undefined}
            >

                <span class="nav-icon">

                    {@render icon(item.icon)}

                    {#if item.href === '/inbox'}
                        {@render notificationBadge()}
                    {/if}

                </span>

                <span>
                    {language.t(item.labelKey)}
                </span>

            </a>

        {/each}

    </nav>

    <div class="sidebar-footer">

        <a href="/children">

            {@render icon('switch')}

            <span>
                {language.t('switchChild')}
            </span>

        </a>

        <form method="POST" action="/logout" onsubmit={handleLogout}>

            <input type="hidden" name="pushEndpoint" value="" />

            <button type="submit" disabled={loggingOut}>

                {@render icon('logout')}

                <span>
                    {language.t('logout')}
                </span>

            </button>

        </form>

    </div>

</aside>

<!-- ========================================== -->
<!-- MOBILE MORE MENU -->
<!-- ========================================== -->

{#if moreOpen}

    <button
        class="backdrop"
        type="button"
        aria-label={language.t('closeMenu')}
        onclick={closeMore}
    ></button>

    <section
        class="more-panel"
        id="mobile-more"
        aria-label={language.t('moreOptions')}
    >

        <header class="more-header">

            <h2>
                {language.t('moreOptions')}
            </h2>

            <button
                type="button"
                class="close"
                aria-label={language.t('closeMenu')}
                onclick={closeMore}
            >
                ×
            </button>

        </header>

        {#each moreNavigation as item (item.href)}

            <a
                href={item.href}
                class:current={page.url.pathname === item.href}
                aria-current={page.url.pathname === item.href
                    ? 'page'
                    : undefined}
                aria-label={item.href === '/inbox'
                    ? notificationLabel(
                        language.t(item.labelKey)
                    )
                    : undefined}
                onclick={closeMore}
            >

                <span class="nav-icon">

                    {@render icon(item.icon)}

                    {#if item.href === '/inbox'}
                        {@render notificationBadge()}
                    {/if}

                </span>

                <span>
                    {language.t(item.labelKey)}
                </span>

            </a>

        {/each}

        <a href="/children" onclick={closeMore}>

            {@render icon('switch')}

            <span>
                {language.t('switchChild')}
            </span>

        </a>

        <form method="POST" action="/logout" onsubmit={handleLogout}>

            <input type="hidden" name="pushEndpoint" value="" />

            <button class="logout" type="submit" disabled={loggingOut}>

                {@render icon('logout')}

                <span>
                    {language.t('logout')}
                </span>

            </button>

        </form>

    </section>

{/if}

<!-- ========================================== -->
<!-- MOBILE BOTTOM NAVIGATION -->
<!-- ========================================== -->

<nav
    class="bottom-navigation"
    aria-label={language.t('studentMenu')}
>

    {#each mobileNavigation as item (item.href)}

        <a
            href={item.href}
            class:active={page.url.pathname === item.href}
            aria-current={page.url.pathname === item.href
                ? 'page'
                : undefined}
            aria-label={item.href === '/inbox'
                ? notificationLabel(
                    language.t(item.mobileLabelKey)
                )
                : undefined}
            onclick={closeMore}
        >

            <span class="nav-icon">

                {@render icon(item.icon)}

                {#if item.href === '/inbox'}
                    {@render notificationBadge()}
                {/if}

            </span>

            <span>
                {language.t(item.mobileLabelKey)}
            </span>

        </a>

    {/each}

    <button
        type="button"
        class:active={moreOpen || moreNavigation.some(
            item => item.href === page.url.pathname
        )}
        aria-expanded={moreOpen}
        aria-controls={moreOpen ? 'mobile-more' : undefined}
        aria-label={moreNavigation.some(
            item => item.href === '/inbox'
        )
            ? notificationLabel(language.t('more'))
            : language.t('more')}
        onclick={() => moreOpen = !moreOpen}
    >

        <span class="nav-icon">

            {@render icon('more')}

            {#if moreNavigation.some(item => item.href === '/inbox')}
                {@render notificationBadge()}
            {/if}

        </span>

        <span>
            {language.t('more')}
        </span>

    </button>

</nav>

<style>
    form button:disabled {
        opacity: 0.65;
        cursor: wait;
    }

    /* ==========================================
       SHARED ICON AND NOTIFICATION BADGE
       ========================================== */

    .nav-icon {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 22px;
        height: 22px;
    }

    .notification-badge {
        position: absolute;
        top: -8px;
        right: -10px;

        display: inline-flex;
        align-items: center;
        justify-content: center;

        min-width: 18px;
        height: 18px;
        padding: 0 4px;

        border: 1px solid var(--surface);
        border-radius: 999px;

        background: #dc2626;
        color: #ffffff;

        font-size: 10px;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;

        pointer-events: none;
    }

    /* ==========================================
       MOBILE-FIRST LAYOUT
       ========================================== */

    .sidebar {
        display: none;
    }

    .bottom-navigation {
        position: fixed;
        inset: auto 0 0;
        z-index: 60;

        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 2px;

        padding: 6px 4px;
        padding-bottom: max(8px, env(safe-area-inset-bottom));

        background: var(--surface);
        border-top: 1px solid var(--border);

        box-shadow: 0 -5px 18px rgb(15 23 42 / 6%);
    }

    .bottom-navigation a,
    .bottom-navigation button {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;

        gap: 5px;

        min-width: 0;
        min-height: 58px;
        padding: 5px 1px;

        border: 0;
        border-radius: 9px;

        color: var(--muted);
        background: transparent;

        font-size: 11px;
        text-align: center;
        line-height: 1.5;
    }

    .bottom-navigation span {
        max-width: 100%;
        overflow-wrap: anywhere;
    }

    .bottom-navigation .notification-badge {
        max-width: none;
        overflow-wrap: normal;
    }

    .bottom-navigation .active {
        color: var(--primary);
        background: var(--primary-light);
        font-weight: 600;
    }

    /* ==========================================
       MORE MENU BACKDROP
       ========================================== */

    .backdrop {
        position: fixed;
        inset: 0;
        z-index: 58;

        border: 0;
        background: rgb(15 23 42 / 35%);
    }

    /* ==========================================
       MOBILE MORE PANEL
       ========================================== */

    .more-panel {
        position: fixed;
        z-index: 59;

        left: 12px;
        right: 12px;

        bottom: calc(
            94px + env(safe-area-inset-bottom)
        );

        max-height: 70dvh;
        overflow-y: auto;

        padding: 18px;

        border: 1px solid var(--border);
        border-radius: 18px;

        background: var(--surface);

        box-shadow: 0 10px 40px rgb(15 23 42 / 16%);
    }

    .more-header {
        display: flex;
        align-items: center;
        justify-content: space-between;

        gap: 10px;
        margin-bottom: 12px;
    }

    .close {
        width: 44px;
        height: 44px;
        flex-shrink: 0;

        border: none;
        background: transparent;

        color: var(--text);
        font-size: 28px;
    }

    .more-panel a,
    .more-panel .logout {
        display: flex;
        align-items: center;

        gap: 14px;

        width: 100%;
        min-height: 50px;
        padding: 13px 8px;

        border: 0;
        border-bottom: 1px solid var(--border);

        background: transparent;
        color: var(--text);

        text-align: left;
        font-size: 14px;
    }

    .more-panel a.current {
        color: var(--primary);
        background: var(--primary-light);
    }

    .more-panel .logout {
        color: var(--danger);
        border-bottom: none;
    }

    .more-panel svg {
        flex-shrink: 0;
    }

    /* ==========================================
       KEYBOARD ACCESSIBILITY
       ========================================== */

    .bottom-navigation a:focus-visible,
    .bottom-navigation button:focus-visible,
    .more-panel a:focus-visible,
    .more-panel button:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
    }

    /* ==========================================
       DESKTOP SIDEBAR
       ========================================== */

    @media (min-width: 1024px) {

        .bottom-navigation,
        .more-panel,
        .backdrop {
            display: none;
        }

        .sidebar {
            display: flex;
            flex-direction: column;

            position: fixed;
            inset: 0 auto 0 0;

            width: 250px;
            overflow-y: auto;

            padding: 24px 15px;

            background: var(--sidebar);
            color: white;
        }

        .brand {
            display: flex;
            align-items: center;

            gap: 12px;
            padding: 6px 4px 32px;
        }

        .brand-icon {
            display: grid;
            place-items: center;

            width: 44px;
            height: 44px;
            flex-shrink: 0;

            background: var(--primary);
            border-radius: 10px;
        }

        .brand-text {
            min-width: 0;
            overflow-wrap: anywhere;
        }

        .brand strong {
            font-size: 16px;
            line-height: 1.6;
        }

        .brand small {
            display: block;
            color: #cbd5e1;
            font-size: 11px;
            margin-top: 5px;
        }

        .menu-label {
            padding: 10px;
            font-size: 11px;
            color: #cbd5e1;
            line-height: 1.7;
        }

        .sidebar nav {
            display: grid;
            gap: 6px;
        }

        .sidebar nav a,
        .sidebar-footer a,
        .sidebar-footer button {
            display: flex;
            align-items: center;

            gap: 12px;

            min-height: 48px;
            padding: 12px;

            border-radius: 9px;
            color: #e2e8f0;

            font-size: 13px;
            line-height: 1.7;
        }

        .sidebar svg {
            flex-shrink: 0;
        }

        .sidebar nav a span,
        .sidebar-footer span {
            min-width: 0;
            overflow-wrap: anywhere;
        }

        .sidebar nav a .notification-badge {
            min-width: 18px;
            overflow-wrap: normal;
            border-color: var(--sidebar);
        }

        .sidebar nav a.active .notification-badge {
            border-color: var(--primary);
        }

        .sidebar nav a.active {
            background: var(--primary);
            color: white;
            font-weight: 600;
        }

        .sidebar nav a:hover:not(.active) {
            background: rgb(255 255 255 / 10%);
        }

        .sidebar-footer {
            display: grid;
            gap: 8px;

            margin-top: auto;
            padding-top: 24px;
        }

        .sidebar-footer a,
        .sidebar-footer button {
            width: 100%;

            border: 1px solid #59718e;
            background: transparent;

            text-align: left;
        }

        .sidebar a:focus-visible,
        .sidebar button:focus-visible {
            outline: 2px solid #ffffff;
            outline-offset: 2px;
        }
    }
</style>
