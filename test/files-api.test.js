import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../src/server/app.js';
import { createJsonStore } from '../src/storage/json.js';

test('local HTTP API serves the editor and persists a nested file lifecycle', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'markdown-editor-'));
    const filename = join(directory, 'files.json');
    await writeFile(filename, JSON.stringify({
        old_folder: { id: 'old_folder', name: '旧目录', isFolder: true },
        old_file: { id: 'old_file', name: '旧文档.md', parentId: 'old_folder', content: '# 原文' }
    }));
    const server = createApp(createJsonStore(filename)).listen(0, '127.0.0.1');
    t.after(async () => {
        await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        await rm(directory, { force: true, recursive: true });
    });
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const request = (path, method = 'GET', body) => fetch(base + path, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const endpoint = '/api/files';

    const page = await request('/');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /\/assets\/editor\.js/);
    assert.equal((await request('/assets/editor.css')).status, 200);
    assert.equal((await request('/assets/editor.js')).status, 200);
    assert.equal((await request('/assets/files-api.js')).status, 200);

    const list = await request(endpoint);
    assert.equal(list.headers.get('cache-control'), 'no-store');
    assert.equal((await list.json()).find(file => file.id === 'old_file').parent_id, 'old_folder');

    const folder = { id: 'folder', name: '新目录', is_folder: true, parent_id: 'old_folder' };
    assert.equal((await request(endpoint, 'POST', folder)).status, 201);
    assert.equal((await request(endpoint, 'POST', folder)).status, 409);
    assert.equal((await request(endpoint, 'POST', { id: 'bad' })).status, 400);

    const created = await Promise.all([
        request(endpoint, 'POST', { id: 'nested', name: '嵌套.md', parent_id: 'folder' }),
        request(endpoint, 'POST', { id: 'root', name: '根目录文章.md' })
    ]);
    assert.deepEqual(created.map(response => response.status), [201, 201]);

    const updated = await request(endpoint + '/nested', 'PUT', { content: '# 新正文' });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).parent_id, 'folder');
    assert.equal((await request(endpoint + '/missing', 'PUT', { name: 'x' })).status, 404);
    assert.equal((await request(endpoint, 'PATCH')).status, 405);

    assert.equal((await request(endpoint + '/old_folder', 'DELETE')).status, 204);
    assert.equal((await request(endpoint + '/old_folder', 'DELETE')).status, 204);
    const persisted = JSON.parse(await readFile(filename, 'utf8'));
    assert.deepEqual(Object.keys(persisted), ['root']);
});
