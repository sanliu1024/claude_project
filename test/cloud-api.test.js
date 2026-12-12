import assert from 'node:assert/strict';
import test from 'node:test';
import vercelHandler from '../api/files.js';
import { createSupabaseStore } from '../src/storage/supabase.js';
import netlifyHandler, { config } from '../netlify/functions/files.js';

test('Supabase adapter preserves paging, file fields and response semantics', async t => {
    const calls = [];
    const responses = [
        Response.json([{ id: 'first' }]),
        Response.json([{ id: 'second' }]),
        Response.json([]),
        Response.json([{ id: 'file', parent_id: 'folder' }], { status: 201 }),
        Response.json({ code: '23505' }, { status: 409 }),
        Response.json([{ id: 'file', name: 'renamed.md' }]),
        new Response(null, { status: 204 })
    ];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        calls.push({ url, ...options });
        return responses.shift();
    });

    const store = createSupabaseStore({
        SUPABASE_URL: 'https://database.example',
        SUPABASE_ANON_KEY: 'sb_publishable_example'
    });
    assert.deepEqual(await store.list(), [{ id: 'first' }, { id: 'second' }]);
    assert.deepEqual(calls.slice(0, 3).map(call => call.url.searchParams.get('offset')), ['0', '1', '2']);
    assert.equal(calls[0].headers.apikey, 'sb_publishable_example');
    assert.equal(calls[0].headers.Authorization, undefined);
    assert.equal(calls[0].url.pathname, '/rest/v1/files');

    const file = { id: 'file', name: 'file.md', parent_id: 'folder' };
    assert.deepEqual(await store.create(file), { id: 'file', parent_id: 'folder' });
    assert.deepEqual(JSON.parse(calls[3].body), file);
    assert.equal(await store.create(file), null);
    assert.deepEqual(await store.update('file', { name: 'renamed.md' }), { id: 'file', name: 'renamed.md' });
    assert.equal(calls[5].method, 'PATCH');
    assert.equal(calls[5].url.searchParams.get('id'), 'eq.file');
    await store.remove('folder');
    assert.equal(calls[6].method, 'DELETE');
    assert.equal(calls[6].url.searchParams.get('id'), 'eq.folder');
});

test('Netlify exposes collection and item routes and handles malformed JSON', async () => {
    assert.deepEqual(config.path, ['/api/files', '/api/files/:id']);
    const invalid = new Request('https://app.example/api/files', { method: 'POST', body: '{' });
    assert.equal((await netlifyHandler(invalid, { params: {} })).status, 400);

    const options = new Request('https://app.example/api/files/file', { method: 'OPTIONS' });
    const response = await netlifyHandler(options, { params: { id: 'file' } });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('allow'), 'PUT, DELETE, OPTIONS');
});

test('Vercel passes the rewritten item id to the shared API', async () => {
    const headers = {};
    const response = {
        setHeader(name, value) { headers[name] = value; },
        status(code) { this.statusCode = code; return this; },
        end() { this.ended = true; }
    };
    await vercelHandler({ method: 'OPTIONS', query: { id: 'file' } }, response);
    assert.equal(response.statusCode, 204);
    assert.equal(response.ended, true);
    assert.equal(headers.Allow, 'PUT, DELETE, OPTIONS');
});
