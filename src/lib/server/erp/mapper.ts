
import { z } from 'zod';

import type { LinkedStudent } from '../../linked-student.ts';

import { normalizeMobile } from '../../utils.ts';

import { ErpError } from './types.ts';

// ==========================================
// FIELD VALIDATION
// ==========================================

const text = z.string().trim().min(1);

const id = z.union([
    text,
    z.number().int().nonnegative().safe()
])
    .transform(String)
    .pipe(z.string().max(100));

const semester = z.union([
    z.number().int().positive().safe(),

    z.string()
        .trim()
        .regex(/^\d+$/)
        .transform(Number)
        .pipe(z.number().int().positive().safe())
]);

// ==========================================
// ERP STUDENT SCHEMA
// ==========================================

const studentSchema = z.object({

    studentid: id,

    studentname: text,

    registerno: text,

    department: z.string().trim().nullish(),

    batch: z.string().trim().nullish(),

    semester: semester.nullish(),

    parentmobilenumber: z.string().nullish()

});

// ==========================================
// ERP RESPONSE SCHEMA
// Provisional until confirmed with actual API
// ==========================================

const responseSchema = z.object({

    success: z.literal(true),

    data: z.array(studentSchema)

});

// ==========================================
// MAP ERP STUDENTS TO PORTAL STUDENTS
// ==========================================

export function mapLinkedStudents(
    payload: unknown,
    parentMobileNumber: string
): LinkedStudent[] {

    console.log('\n========== ERP STUDENT MAPPER ==========');

    console.log(
        'Response type:',
        Array.isArray(payload)
            ? 'Array'
            : payload === null
                ? 'null'
                : typeof payload
    );

    // ==========================================
    // VALIDATE ERP RESPONSE
    // ==========================================

    const result = responseSchema.safeParse(payload);

    if (!result.success) {

        console.error(
            '\n========== ERP MAPPING ERROR =========='
        );

        for (const issue of result.error.issues) {

            console.error({
                field: issue.path.join('.') || 'root',
                error: issue.code
            });

        }

        console.error(
            '=======================================\n'
        );

        throw new ErpError('invalid_json');
    }

    console.log(
        '[ERP] Student records received:',
        result.data.data.length
    );

    // ==========================================
    // PREVENT DUPLICATE STUDENT RECORDS
    // ==========================================

    const seenIds = new Set<string>();

    const students: LinkedStudent[] = result.data.data.map(
        (student, index) => {

            if (seenIds.has(student.studentid)) {

                console.error(
                    '[ERP] Duplicate student record at index:',
                    index
                );

                throw new ErpError('invalid_json');
            }

            seenIds.add(student.studentid);

            // ==========================================
            // VALIDATE PARENT IDENTITY
            // ==========================================

            if (student.parentmobilenumber != null) {

                let returnedMobile: string;

                try {

                    returnedMobile = normalizeMobile(
                        student.parentmobilenumber
                    );

                } catch {

                    console.error(
                        '[ERP] Invalid parent mobile format at index:',
                        index
                    );

                    throw new ErpError('invalid_json');
                }

                if (
                    returnedMobile !==
                    normalizeMobile(parentMobileNumber)
                ) {

                    console.error(
                        '[ERP] Parent identity mismatch'
                    );

                    throw new ErpError('identity_mismatch');
                }
            }

            // ==========================================
            // CONVERT ERP DATA INTO PORTAL DATA
            // ==========================================

            return {

                id: student.studentid,

                name: student.studentname,

                registerNumber: student.registerno,

                department: student.department || null,

                batch: student.batch || null,

                semester: student.semester ?? null,

                profileImage: null

            };

        }
    );

    // ==========================================
    // SUCCESSFUL MAPPING
    // ==========================================

    console.log(
        '[ERP] Successfully mapped students:',
        students.length
    );

    console.log(
        '========================================\n'
    );

    return students;
}
