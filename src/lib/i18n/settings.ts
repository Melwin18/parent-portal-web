export type Language = 'en' | 'ta';

export const DEFAULT_LANGUAGE: Language = 'en';

export const LANGUAGE_COOKIE = 'portal_language';

export function isLanguage(value: unknown): value is Language {
    return value === 'en' || value === 'ta';
}