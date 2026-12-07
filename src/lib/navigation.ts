
import type { TranslationKey } from './i18n/en';

interface NavigationItem {
    label: string;
    mobileLabel: string;
    labelKey: TranslationKey;
    mobileLabelKey: TranslationKey;
    href: string;
    icon: string;
}

export const navigation = [
    {
        label: 'Overview',
        mobileLabel: 'Home',
        labelKey: 'overview',
        mobileLabelKey: 'home',
        href: '/dashboard',
        icon: 'home'
    },
    {
        label: 'Attendance',
        mobileLabel: 'Attendance',
        labelKey: 'attendance',
        mobileLabelKey: 'attendance',
        href: '/classes',
        icon: 'classes'
    },
    {
        label: 'Academic Performance',
        mobileLabel: 'Academics',
        labelKey: 'academics',
        mobileLabelKey: 'academicsShort',
        href: '/exams',
        icon: 'exams'
    },
    {
        label: 'College Fees',
        mobileLabel: 'Fees',
        labelKey: 'collegeFees',
        mobileLabelKey: 'fees',
        href: '/fees',
        icon: 'fees'
    },
    {
        label: 'Hostel Details',
        mobileLabel: 'Hostel',
        labelKey: 'hostelDetails',
        mobileLabelKey: 'hostel',
        href: '/hostel',
        icon: 'hostel'
    },

    // Contact College is temporarily hidden.
    // Existing route and functionality are retained.

    /*
    {
        label: 'Contact College',
        mobileLabel: 'Contact',
        labelKey: 'contactCollege',
        mobileLabelKey: 'contact',
        href: '/query',
        icon: 'query'
    },
    */

    {
        label: 'College Updates',
        mobileLabel: 'Updates',
        labelKey: 'collegeUpdates',
        mobileLabelKey: 'updates',
        href: '/inbox',
        icon: 'inbox'
    }
] as const satisfies readonly NavigationItem[];
