const endpoint = '/api/files';

async function request(path, method, data) {
    const response = await fetch(path, {
        method,
        headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: data === undefined ? undefined : JSON.stringify(data)
    });
    if (!response.ok) throw new Error('Files API returned HTTP ' + response.status);
    return response.status === 204 ? undefined : response.json();
}

function toApi(file) {
    return {
        id: file.id,
        name: file.name,
        content: file.content,
        is_folder: file.isFolder,
        parent_id: file.parentId,
        path: file.path
    };
}

export async function listFiles() {
    const files = await request(endpoint, 'GET');
    return files.map(file => ({
        id: file.id,
        name: file.name,
        content: file.content ?? '',
        isFolder: file.is_folder ?? false,
        parentId: file.parent_id ?? null,
        path: file.path ?? '/',
        updatedAt: file.updated_at ?? file.created_at ?? new Date().toISOString()
    }));
}

export function createFile(file) {
    return request(endpoint, 'POST', toApi(file));
}

export function updateFile(id, file) {
    return request(endpoint + '/' + encodeURIComponent(id), 'PUT', toApi(file));
}

export function removeFile(id) {
    return request(endpoint + '/' + encodeURIComponent(id), 'DELETE');
}
