import {
    readFile,
    writeFile,
    rename,
    mkdir
} from 'node:fs/promises';

import { resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { z } from 'zod';

import { config } from './config';
import { getStudentForParent } from './data';

import {
    QuerySchema,
    QueryInputSchema,
    type ParentQuery,
    type QueryInput
} from '../models';

const QUERY_FILE = resolve(
    process.cwd(),
    'data/parent-queries.json'
);

const QueryListSchema = z.array(QuerySchema).max(10000);

let writeQueue: Promise<unknown> = Promise.resolve();

function requireDemoStorage(): void {
    if (
        !dev ||
        !config.demoMode ||
        config.dataMode !== 'json' ||
        resolve(config.jsonPath) !== resolve('data/demo.json')
    ) {
        error(503, 'Query service is not configured.');
    }
}

async function readQueries(): Promise<ParentQuery[]> {
    requireDemoStorage();

    try {
        const content = await readFile(
            QUERY_FILE,
            'utf-8'
        );

        if (Buffer.byteLength(content) > 20 * 1024 * 1024) {
            throw new Error('Query storage limit exceeded.');
        }

        return QueryListSchema.parse(
            JSON.parse(content)
        );
    } catch (cause) {
        const fileError = cause as NodeJS.ErrnoException;

        if (fileError.code === 'ENOENT') {
            return [];
        }

        console.error('Unable to read query storage.');

        error(503, 'Query history is currently unavailable.');
    }
}

async function saveQueries(
    queries: ParentQuery[]
): Promise<void> {
    requireDemoStorage();

    const validated = QueryListSchema.parse(queries);

    await mkdir(dirname(QUERY_FILE), {
        recursive: true
    });

    const temporaryFile =
        `${QUERY_FILE}.${randomUUID()}.tmp`;

    await writeFile(
        temporaryFile,
        JSON.stringify(validated, null, 2),
        {
            encoding: 'utf-8',
            mode: 0o600,
            flag: 'wx'
        }
    );

    await rename(
        temporaryFile,
        QUERY_FILE
    );
}

export async function getParentQueries(
    parentId: string,
    studentId: string
): Promise<ParentQuery[]> {
    const student = await getStudentForParent(
        parentId,
        studentId
    );

    if (!student) {
        error(403, 'Student access denied.');
    }

    const queries = await readQueries();

    return queries
        .filter(
            query =>
                query.parentId === parentId &&
                query.studentId === studentId
        )
        .sort(
            (a, b) =>
                b.createdAt.localeCompare(a.createdAt)
        );
}

export async function createParentQuery(
    parentId: string,
    studentId: string,
    input: QueryInput
): Promise<ParentQuery> {
    requireDemoStorage();

    const validatedInput = QueryInputSchema.parse(input);

    const task = writeQueue.then(async () => {
        const student = await getStudentForParent(
            parentId,
            studentId
        );

        if (!student) {
            error(403, 'Student access denied.');
        }

        const queries = await readQueries();

        const recentQueries = queries.filter(query =>
            query.parentId === parentId &&
            Date.now() - Date.parse(query.createdAt)
                < 60 * 60 * 1000
        );

        if (recentQueries.length >= 5) {
            error(
                429,
                'Query submission limit reached. Try again later.'
            );
        }

        const query: ParentQuery = {
            id: randomUUID(),
            parentId,
            studentId,
            ...validatedInput,
            createdAt: new Date().toISOString(),
            status: 'Submitted',
            reply: null
        };

        await saveQueries([
            ...queries,
            query
        ]);

        return query;
    });

    writeQueue = task.catch(() => undefined);

    return task;
}