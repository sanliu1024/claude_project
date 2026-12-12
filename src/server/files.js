const collectionMethods = ['GET', 'POST', 'OPTIONS'];
const itemMethods = ['PUT', 'DELETE', 'OPTIONS'];
const identifier = /^[A-Za-z0-9_-]+$/;

function readFields(body, creating) {
    if (!body || Array.isArray(body) || typeof body !== 'object') return null;

    const fields = {};
    for (const field of ['id', 'name', 'content', 'is_folder', 'parent_id', 'path']) {
        if (field === 'id' && !creating) continue;
        if (Object.hasOwn(body, field)) fields[field] = body[field];
    }

    if (creating && (typeof fields.id !== 'string' || !identifier.test(fields.id) || !fields.name)) return null;
    if ('name' in fields && (typeof fields.name !== 'string' || !fields.name.trim())) return null;
    if ('content' in fields && typeof fields.content !== 'string') return null;
    if ('path' in fields && typeof fields.path !== 'string') return null;
    if ('is_folder' in fields && typeof fields.is_folder !== 'boolean') return null;
    if ('parent_id' in fields && fields.parent_id !== null &&
        (typeof fields.parent_id !== 'string' || !identifier.test(fields.parent_id))) return null;

    return fields;
}

export function createFilesHandler(store) {
    return async function handleFiles(method, id, body) {
        const headers = { 'Cache-Control': 'no-store' };
        const respond = (status, body) => ({ status, headers, body });
        const methods = id === undefined ? collectionMethods : itemMethods;

        if (id !== undefined && (typeof id !== 'string' || !identifier.test(id))) {
            return respond(400, { error: 'Invalid file id' });
        }
        if (!methods.includes(method) || method === 'OPTIONS') {
            headers.Allow = methods.join(', ');
            return method === 'OPTIONS'
                ? respond(204)
                : respond(405, { error: 'Method not allowed' });
        }

        try {
            if (method === 'GET') return respond(200, await store.list());
            if (method === 'DELETE') {
                await store.remove(id);
                return respond(204);
            }

            const creating = method === 'POST';
            const fields = readFields(body, creating);
            if (!fields) return respond(400, { error: 'Invalid file data' });

            if (creating) {
                const file = await store.create({
                    content: '', is_folder: false, parent_id: null, path: '/', ...fields
                });
                return file ? respond(201, file) : respond(409, { error: 'File already exists' });
            }

            const file = await store.update(id, { ...fields, updated_at: new Date().toISOString() });
            return file ? respond(200, file) : respond(404, { error: 'File not found' });
        } catch (error) {
            console.error('Files API:', error);
            return respond(500, { error: 'Storage request failed' });
        }
    };
}
