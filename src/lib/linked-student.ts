
import type { Student } from './models';

// The ERP list may not include academic profile details.
export type LinkedStudent = Omit<
    Student,
    'department' | 'batch' | 'semester'
> & {
    department: string | null;
    batch: string | null;
    semester: number | null;
};
