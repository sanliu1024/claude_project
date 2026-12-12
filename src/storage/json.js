import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { collectSubtreeIds } from './tree.js';

export function createJsonStore(filename) {
    let writes = Promise.resolve();

    async function read() {
        try {
            const data = JSON.parse(await readFile(filename, 'utf8'));
            return new Map(Object.values(data).map(file => {
                const { isFolder, parentId, updatedAt, ...fields } = file;
                const normalized = {
                    content: '',
                    is_folder: isFolder ?? false,
                    parent_id: parentId ?? null,
                    path: '/',
                    updated_at: updatedAt,
                    ...fields
                };
                return [normalized.id, normalized];
            }));
        } catch (error) {
            if (error.code === 'ENOENT') return new Map();
            throw error;
        }
    }

    function change(mutate) {
        const operation = writes.then(async () => {
            const files = await read();
            const result = mutate(files);
            await mkdir(dirname(filename), { recursive: true });
            const temporaryFile = filename + '.' + randomUUID() + '.tmp';
            try {
                await writeFile(temporaryFile, JSON.stringify(Object.fromEntries(files), null, 2) + '\n');
                await rename(temporaryFile, filename);
            } finally {
                await rm(temporaryFile, { force: true });
            }
            return result;
        });
        writes = operation.catch(() => {});
        return operation;
    }

    return {
        async list() {
            await writes;
            return [...(await read()).values()];
        },
        create(fields) {
            return change(files => {
                if (files.has(fields.id)) return null;
                const now = new Date().toISOString();
                const file = { ...fields, created_at: now, updated_at: now };
                files.set(file.id, file);
                return file;
            });
        },
        update(id, fields) {
            return change(files => {
                if (!files.has(id)) return null;
                const file = { ...files.get(id), ...fields };
                files.set(id, file);
                return file;
            });
        },
        remove(id) {
            return change(files => {
                for (const fileId of collectSubtreeIds(files.values(), id)) files.delete(fileId);
            });
        }
    };
}
