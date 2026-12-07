
import type { PageServerLoad } from './$types';

import {
    loadStudentAcademic
} from '../../../lib/server/portal';

export const load: PageServerLoad = async (event) => {
    const { student, academic } =
        await loadStudentAcademic(event);

    return {
        hostel: academic?.hostel ?? null,
        gender: student.gender ?? 'Unknown'
    };
};
