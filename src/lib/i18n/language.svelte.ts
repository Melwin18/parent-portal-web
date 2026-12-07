import { getContext, setContext } from 'svelte';

import { en, type TranslationKey } from './en';
import { ta } from './ta';

import {
    DEFAULT_LANGUAGE,
    isLanguage,
    type Language
} from './settings';

const dictionaries = {
    en,
    ta
};

const LANGUAGE_CONTEXT = Symbol('portal-language');

function createLanguageStore(initialLanguage: Language) {
    let current = $state<Language>(
        isLanguage(initialLanguage)
            ? initialLanguage
            : DEFAULT_LANGUAGE
    );

    let saving = $state(false);
    let saveError = $state(false);

    function t(key: TranslationKey): string {
        return dictionaries[current][key];
    }

    async function changeLanguage(next: Language): Promise<void> {
        if (!isLanguage(next) || saving) {
            return;
        }

        saving = true;
        saveError = false;

        try {
            const response = await fetch('/language', {
                method: 'POST',
                body: new URLSearchParams({
                    language: next
                }),
                credentials: 'same-origin'
            });

            if (!response.ok) {
                throw new Error('Language preference could not be saved.');
            }

            current = next;
        } catch {
            saveError = true;
        } finally {
            saving = false;
        }
    }

    function formatDate(value: string): string {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return t('notAvailable');
        }

        return new Intl.DateTimeFormat(
            current === 'ta' ? 'ta-IN' : 'en-IN',
            {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                timeZone: 'Asia/Kolkata'
            }
        ).format(date);
    }

    function formatCurrency(amount: number): string {
        return new Intl.NumberFormat(
            current === 'ta' ? 'ta-IN' : 'en-IN',
            {
                style: 'currency',
                currency: 'INR',
                maximumFractionDigits: 0
            }
        ).format(amount);
    }

    return {
        get current() {
            return current;
        },

        get saving() {
            return saving;
        },

        get saveError() {
            return saveError;
        },

        t,
        changeLanguage,
        formatDate,
        formatCurrency
    };
}

export type LanguageStore = ReturnType<typeof createLanguageStore>;

export function provideLanguage(initialLanguage: Language) {
    const store = createLanguageStore(initialLanguage);

    setContext(LANGUAGE_CONTEXT, store);

    return store;
}

export function getLanguage(): LanguageStore {
    const store = getContext<LanguageStore>(LANGUAGE_CONTEXT);

    if (!store) {
        throw new Error('Language context has not been initialized.');
    }

    return store;
}