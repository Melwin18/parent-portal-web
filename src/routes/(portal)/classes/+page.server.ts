import type { PageServerLoad } from './$types';

import {
    loadStudentAcademic
} from '../../../lib/server/portal';

export const load: PageServerLoad = async (event) => {
    const { academic } = await loadStudentAcademic(event);

    return {
        attendance: academic?.attendance ?? null
    };
};