
import { z } from 'zod';

const IdSchema = z.string().min(1).max(100);
const DateSchema = z.iso.date();
const AmountSchema = z.number().int().nonnegative();

// ==========================================
// PARENT
// ==========================================

export const ParentSchema = z.object({
    id: IdSchema,
    name: z.string().min(1),
    mobile: z.string().regex(/^\+91[6-9]\d{9}$/),
    studentIds: z.array(IdSchema)
});

// ==========================================
// STUDENT
// ==========================================

export const GenderSchema = z.enum([
    'Male',
    'Female',
    'Other',
    'Unknown'
]);

export const StudentSchema = z.object({
    id: IdSchema,
    name: z.string().min(1),
    registerNumber: z.string().min(1),
    department: z.string().min(1),
    batch: z.string().min(1),
    semester: z.number().int().positive(),
    profileImage: z.string().nullable(),

    // Optional for backward compatibility.
    gender: GenderSchema.optional()
});

// ==========================================
// ATTENDANCE STATUS
// ==========================================

export const AttendanceStatusSchema = z.enum([
    // Existing attendance statuses.
    'Present',
    'Absent',
    'On Duty',

    // Additional descriptive statuses.
    'Leave',
    'Casual Leave',
    'Medical Leave',

    // College ERP attendance codes.
    'P',
    'A',
    'AR',
    'IN',
    'PW',
    'FW',
    'SL',
    'IV',
    'ET',
    'CL',
    'ML',
    'OD',
    'DA',
    'LA'
]);

// ==========================================
// HOUR-WISE ATTENDANCE
// ==========================================

export const AttendanceRecordSchema = z.object({
    date: DateSchema,
    subject: z.string().min(1),
    period: z.number().int().positive().nullable(),
    status: AttendanceStatusSchema
});

export const LifeSkillRecordSchema = z.object({
    date: DateSchema,
    status: AttendanceStatusSchema
});

export const AttendanceSchema = z.object({
    // Existing attendance summary.
    present: z.number().int().nonnegative(),
    absent: z.number().int().nonnegative(),
    onDuty: z.number().int().nonnegative(),
    records: z.array(AttendanceRecordSchema),

    // Additional hour-wise attendance summary.
    totalWorkingDays: z.number()
        .int()
        .nonnegative()
        .optional(),

    totalHours: z.number()
        .int()
        .nonnegative()
        .optional(),

    hoursPresent: z.number()
        .int()
        .nonnegative()
        .optional(),

    hoursAbsent: z.number()
        .int()
        .nonnegative()
        .optional(),

    percentage: z.number()
        .min(0)
        .max(100)
        .optional(),

    attendanceLevel: z.string()
        .min(1)
        .optional(),

    // Separate life skill attendance records.
    lifeSkillRecords: z.array(
        LifeSkillRecordSchema
    ).optional()
});

// ==========================================
// EXAMINATION AND ASSESSMENTS
// ==========================================

export const AssessmentSchema = z.object({
    subject: z.string().min(1),
    assessment: z.string().min(1),
    marks: z.number().nonnegative(),
    maximum: z.number().positive()
}).refine(
    value => value.marks <= value.maximum,
    {
        message: 'Marks cannot exceed maximum marks.'
    }
);

export const ExamSchema = z.object({
    cgpa: z.number().min(0).max(10).nullable(),
    sgpa: z.number().min(0).max(10).nullable(),
    arrears: z.number().int().nonnegative(),
    assessments: z.array(AssessmentSchema)
});

// ==========================================
// COLLEGE FEES AND PAYMENTS
// ==========================================

export const PaymentSchema = z.object({
    receipt: z.string().min(1),
    date: DateSchema,
    description: z.string().min(1),
    amount: AmountSchema,
    mode: z.string().min(1),
    status: z.enum([
        'Paid',
        'Pending',
        'Failed'
    ])
});

export const FeeSchema = z.object({
    total: AmountSchema,
    paid: AmountSchema,
    payments: z.array(PaymentSchema)
});

// ==========================================
// HOSTEL
// ==========================================

export const HostelContactSchema = z.object({
    name: z.string().min(1),
    phone: z.string().min(1).nullable(),
    email: z.email().nullable().optional(),
    address: z.string().min(1).nullable().optional()
});

export const HostelSchema = z.object({
    name: z.string().min(1),
    block: z.string().min(1),
    room: z.string().min(1),

    // Retained for API and JSON compatibility.
    // Warden information will be hidden in the UI.
    warden: z.string().nullable(),

    contact: z.string().nullable(),
    fees: AmountSchema,
    paid: AmountSchema,

    // Official hostel contact information.
    contactDetails: HostelContactSchema
        .nullable()
        .optional()
});

// ==========================================
// STUDENT ACADEMIC DATA
// ==========================================

export const AcademicSchema = z.object({
    studentId: IdSchema,
    attendance: AttendanceSchema.nullable(),
    exams: ExamSchema.nullable(),
    fees: FeeSchema.nullable(),

    // null means the student is not in a hostel.
    hostel: HostelSchema.nullable()
});

// ==========================================
// ANNOUNCEMENTS AND NOTIFICATIONS
// ==========================================

export const NoticeTypeSchema = z.enum([
    'announcement',
    'notification'
]);

export const NoticeSchema = z.object({
    id: IdSchema,
    title: z.string().min(1),
    message: z.string().min(1),
    date: DateSchema,
    category: z.string().min(1),

    // null means the notice applies to all students.
    studentId: IdSchema.nullable(),

    // Distinguishes announcements from notifications.
    type: NoticeTypeSchema.optional()
});

// ==========================================
// NOTIFICATION READ STATUS
// ==========================================

export const NotificationReadSchema = z.object({
    parentId: IdSchema,
    studentId: IdSchema,
    noticeId: IdSchema,
    readAt: z.iso.datetime()
});

// ==========================================
// CONTACT COLLEGE / PARENT QUERY
// ==========================================

// These schemas are retained because the Contact
// College feature is being hidden, not deleted.

export const QueryInputSchema = z.object({
    category: z.enum([
        'Academic',
        'Attendance',
        'Examination',
        'Fees',
        'Hostel',
        'Suggestion',
        'Other'
    ]),
    subject: z.string().trim().min(3).max(100),
    message: z.string().trim().min(10).max(2000)
});

export const QuerySchema = QueryInputSchema.extend({
    id: IdSchema,
    parentId: IdSchema,
    studentId: IdSchema,
    createdAt: z.iso.datetime(),
    status: z.enum([
        'Submitted',
        'In Progress',
        'Resolved'
    ]),
    reply: z.string().max(4000).nullable()
});

// ==========================================
// COMPLETE COLLEGE DATA VALIDATION
// ==========================================

export const CollegeDataSchema = z.object({
    parents: z.array(ParentSchema),
    students: z.array(StudentSchema),
    academics: z.array(AcademicSchema).default([]),
    notices: z.array(NoticeSchema).default([])
}).superRefine((data, context) => {
    const studentIds = new Set<string>();
    const parentIds = new Set<string>();
    const mobiles = new Set<string>();
    const academicIds = new Set<string>();
    const noticeIds = new Set<string>();

    // Validate unique student IDs.
    for (const student of data.students) {
        if (studentIds.has(student.id)) {
            context.addIssue({
                code: 'custom',
                message: 'Duplicate student ID.'
            });
        }

        studentIds.add(student.id);
    }

    // Validate parents and parent-child relationships.
    for (const parent of data.parents) {
        if (
            parentIds.has(parent.id) ||
            mobiles.has(parent.mobile)
        ) {
            context.addIssue({
                code: 'custom',
                message: 'Duplicate parent record.'
            });
        }

        parentIds.add(parent.id);
        mobiles.add(parent.mobile);

        for (const studentId of parent.studentIds) {
            if (!studentIds.has(studentId)) {
                context.addIssue({
                    code: 'custom',
                    message: 'Invalid parent-child relationship.'
                });
            }
        }
    }

    // Validate academic records.
    for (const academic of data.academics) {
        if (
            !studentIds.has(academic.studentId) ||
            academicIds.has(academic.studentId)
        ) {
            context.addIssue({
                code: 'custom',
                message: 'Invalid academic record.'
            });
        }

        academicIds.add(academic.studentId);
    }

    // Validate announcements and notifications.
    for (const notice of data.notices) {
        if (noticeIds.has(notice.id)) {
            context.addIssue({
                code: 'custom',
                message: 'Duplicate notice ID.'
            });
        }

        noticeIds.add(notice.id);

        if (
            notice.studentId &&
            !studentIds.has(notice.studentId)
        ) {
            context.addIssue({
                code: 'custom',
                message: 'Invalid notice student ID.'
            });
        }
    }
});

// ==========================================
// TYPESCRIPT TYPES
// ==========================================

export type Parent = z.infer<typeof ParentSchema>;

export type Gender = z.infer<typeof GenderSchema>;

export type Student = z.infer<typeof StudentSchema>;

export type AttendanceStatus = z.infer<
    typeof AttendanceStatusSchema
>;

export type AttendanceRecord = z.infer<
    typeof AttendanceRecordSchema
>;

export type LifeSkillRecord = z.infer<
    typeof LifeSkillRecordSchema
>;

export type Attendance = z.infer<
    typeof AttendanceSchema
>;

export type Assessment = z.infer<
    typeof AssessmentSchema
>;

export type Exam = z.infer<typeof ExamSchema>;

export type Payment = z.infer<typeof PaymentSchema>;

export type Fee = z.infer<typeof FeeSchema>;

export type HostelContact = z.infer<
    typeof HostelContactSchema
>;

export type Hostel = z.infer<typeof HostelSchema>;

export type Academic = z.infer<typeof AcademicSchema>;

export type NoticeType = z.infer<
    typeof NoticeTypeSchema
>;

export type Notice = z.infer<typeof NoticeSchema>;

export type NotificationRead = z.infer<
    typeof NotificationReadSchema
>;

export type ParentQuery = z.infer<typeof QuerySchema>;

export type QueryInput = z.infer<
    typeof QueryInputSchema
>;

export type CollegeData = z.infer<
    typeof CollegeDataSchema
>;
