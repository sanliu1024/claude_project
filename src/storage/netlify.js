import { getStore } from '@netlify/blobs';
import { collectSubtreeIds } from './tree.js';

const key = 'files.json';

export function createNetlifyStore(openStore = () => getStore({
    name: 'markdown-workspace',
    consistency: 'strong'
})) {
    async function change(mutate) {
        const store = openStore();
        for (let attempt = 0; attempt < 6; attempt++) {
            const snapshot = await store.getWithMetadata(key, { type: 'json' });
            const files = new Map((snapshot?.data ?? []).map(file => [file.id, file]));
            const result = mutate(files);
            if (result === null) return null;
            const condition = snapshot ? { onlyIfMatch: snapshot.etag } : { onlyIfNew: true };
            const { modified } = await store.setJSON(key, [...files.values()], condition);
            if (modified) return result;
            await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1)));
        }
        throw new Error('Could not save the workspace after concurrent updates');
    }

    return {
        async list() {
            return (await openStore().get(key, { type: 'json' })) ?? [];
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
                if (!files.has(id)) return null;
                for (const fileId of collectSubtreeIds(files.values(), id)) files.delete(fileId);
            });
        }
    };
}
