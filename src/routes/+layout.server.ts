import type { LayoutServerLoad } from './$types';

import {
    DEFAULT_LANGUAGE,
    LANGUAGE_COOKIE,
    isLanguage
} from '../lib/i18n/settings';

export const prerender = false;

export const load: LayoutServerLoad = ({ cookies }) => {
    const savedLanguage = cookies.get(LANGUAGE_COOKIE);

    return {
        language: isLanguage(savedLanguage)
            ? savedLanguage
            : DEFAULT_LANGUAGE
    };
};