import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { error } from '@sveltejs/kit';

import { config } from './config';

import {
    CollegeDataSchema,
    type CollegeData,
    type Parent,
    type Student,
    type Academic,
    type Notice
} from '../models';

const MAX_JSON_SIZE = 10 * 1024 * 1024;
const API_TIMEOUT = 10000;

// Load and validate the local JSON dataset.
async function loadJsonData(): Promise<CollegeData> {
    const filePath = resolve(
        process.cwd(),
        config.jsonPath
    );

    const file = await stat(filePath);

    if (!file.isFile() || file.size > MAX_JSON_SIZE) {
        throw new Error('Invalid JSON dataset.');
    }

    const content = await readFile(filePath, 'utf-8');

    if (Buffer.byteLength(content) > MAX_JSON_SIZE) {
        throw new Error('JSON dataset is too large.');
    }

    return CollegeDataSchema.parse(
        JSON.parse(content)
    );
}

// Fetch and validate data from the external college API.
async function loadApiData(): Promise<CollegeData> {
    const apiUrl = config.collegeApiUrl.trim();
    const apiKey = config.collegeApiKey.trim();

    if (!apiUrl || !apiKey) {
        throw new Error(
            'College API URL or API key is missing.'
        );
    }

    const url = new URL(apiUrl);

/*    if (url.protocol !== 'http:') {
        throw new Error(
            'College API must use HTTPS.'
        );
    }*/
   const isHttps = url.protocol === 'https:';

    const isAllowedHttp =url.protocol === 'http:' && config.erpAllowHttp;

    if (!isHttps && !isAllowedHttp) {
        throw new Error('College API requires a secure connection.');
    }
    

    const controller = new AbortController();

    const timeout = setTimeout(
        () => controller.abort(),
        API_TIMEOUT
    );

    try {
        const response = await fetch(url, {
            method: 'GET',

            headers: {
                Accept: 'application/json',
                'x-api-key': apiKey
            },

            signal: controller.signal,
            cache: 'no-store',
            redirect: 'error'
        });

        // Validate the HTTP response.
        if (!response.ok) {
            if (
                response.status === 401 ||
                response.status === 403
            ) {
                throw new Error(
                    'College API authentication failed.'
                );
            }

            if (response.status === 429) {
                throw new Error(
                    'College API rate limit exceeded.'
                );
            }

            throw new Error(
                `College API returned HTTP ${response.status}.`
            );
        }

        // Validate the response content type.
        const contentType =
            response.headers.get('content-type') || '';

        const mediaType = contentType
            .split(';')[0]
            .trim()
            .toLowerCase();

        if (
            mediaType !== 'application/json' &&
            !mediaType.endsWith('+json')
        ) {
            throw new Error(
                'College API returned an invalid content type.'
            );
        }

        // Check the reported response size.
        const contentLength =
            response.headers.get('content-length');

        if (
            contentLength !== null &&
            Number(contentLength) > MAX_JSON_SIZE
        ) {
            await response.body?.cancel();

            throw new Error(
                'College API response is too large.'
            );
        }

        if (!response.body) {
            throw new Error(
                'College API returned an empty response.'
            );
        }

        // Read the response with a strict size limit.
        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        let content = '';
        let totalSize = 0;

        try {
            while (true) {
                const { done, value } =
                    await reader.read();

                if (done) {
                    break;
                }

                totalSize += value.byteLength;

                if (totalSize > MAX_JSON_SIZE) {
                    await reader.cancel();

                    throw new Error(
                        'College API response is too large.'
                    );
                }

                content += decoder.decode(value, {
                    stream: true
                });
            }

            content += decoder.decode();
        } finally {
            reader.releaseLock();
        }

        if (!content.trim()) {
            throw new Error(
                'College API returned an empty response.'
            );
        }

        // Parse the JSON response.
        let payload: unknown;

        try {
            payload = JSON.parse(content);
        } catch {
            throw new Error(
                'College API returned invalid JSON.'
            );
        }

        // Validate the JSON using the existing Zod schema.
        const result = CollegeDataSchema.safeParse(payload);

        if (!result.success) {
            throw new Error(
                'College API response does not match the expected data structure.'
            );
        }

        return result.data;

    } catch (cause) {
        if (controller.signal.aborted) {
            throw new Error(
                'College API request timed out.'
            );
        }

        throw cause;

    } finally {
        clearTimeout(timeout);
    }
}

// Select the configured data source.
async function loadCollegeData(): Promise<CollegeData> {
    try {
        return config.dataMode === 'api'
            ? await loadApiData()
            : await loadJsonData();

    } catch {
        console.error(
            `College data could not be loaded. Data source: ${config.dataMode}`
        );

        error(
            503,
            'College data is currently unavailable.'
        );
    }
}

// Find a parent using their registered mobile number.
export async function getParentByMobile(
    mobile: string
): Promise<Parent | null> {
    const data = await loadCollegeData();

    return data.parents.find(
        parent => parent.mobile === mobile
    ) ?? null;
}

// Get students linked to the authenticated parent.
export async function getChildrenByParentId(
    parentId: string
): Promise<Student[]> {
    const data = await loadCollegeData();

    const parent = data.parents.find(
        parent => parent.id === parentId
    );

    if (!parent) {
        return [];
    }

    return data.students.filter(
        student => parent.studentIds.includes(student.id)
    );
}

// Get a specific student belonging to the parent.
export async function getStudentForParent(
    parentId: string,
    studentId: string
): Promise<Student | null> {
    const students = await getChildrenByParentId(parentId);

    return students.find(
        student => student.id === studentId
    ) ?? null;
}

// Get academic information for an authorized student.
export async function getAcademicForParent(
    parentId: string,
    studentId: string
): Promise<Academic | null> {
    const data = await loadCollegeData();

    const parent = data.parents.find(
        parent => parent.id === parentId
    );

    if (!parent?.studentIds.includes(studentId)) {
        error(403, 'Student access denied.');
    }

    return data.academics.find(
        record => record.studentId === studentId
    ) ?? null;
}

// Get college announcements and student-specific notices.
export async function getNoticesForParent(
    parentId: string,
    studentId: string
): Promise<Notice[]> {
    const data = await loadCollegeData();

    const parent = data.parents.find(
        parent => parent.id === parentId
    );

    if (!parent?.studentIds.includes(studentId)) {
        error(403, 'Student access denied.');
    }

    return data.notices
        .filter(
            notice =>
                notice.studentId === null ||
                notice.studentId === studentId
        )
        .sort(
            (a, b) => b.date.localeCompare(a.date)
        );
}