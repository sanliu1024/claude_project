import assert from 'node:assert/strict';
import test from 'node:test';
import { createNetlifyStore } from '../src/storage/netlify.js';

test('Netlify store retries a conflicting write and removes a folder tree in one write', async () => {
    let data;
    let version = 0;
    let createdConcurrently = false;
    const conditions = [];
    const blobs = {
        async get() { return data; },
        async getWithMetadata() { return data ? { data, etag: String(version) } : null; },
        async setJSON(_key, newData, condition) {
            conditions.push(condition);
            if (!createdConcurrently) {
                data = [{ id: 'concurrent', name: 'other.md' }];
                version++;
                createdConcurrently = true;
                return { modified: false };
            }
            assert.equal(condition.onlyIfMatch, String(version));
            data = newData;
            version++;
            return { modified: true };
        }
    };
    const store = createNetlifyStore(() => blobs);
    assert.equal((await store.create({ id: 'folder', name: 'folder', is_folder: true })).id, 'folder');
    assert.deepEqual(conditions.slice(0, 2), [{ onlyIfNew: true }, { onlyIfMatch: '1' }]);
    await store.create({ id: 'child', name: 'child.md', parent_id: 'folder' });
    assert.equal((await store.update('child', { content: '# Hello' })).content, '# Hello');
    await store.remove('folder');
    assert.deepEqual(await store.list(), [{ id: 'concurrent', name: 'other.md' }]);
});
