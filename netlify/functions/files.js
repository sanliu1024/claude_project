import { handleCloudFiles } from '../../src/server/cloud.js';

export const config = { path: ['/api/files', '/api/files/:id'] };

export default async function handler(request, context) {
    let body;
    if (['POST', 'PUT'].includes(request.method)) {
        try {
            body = await request.json();
        } catch {
            return Response.json({ error: 'Invalid JSON' }, { status: 400 });
        }
    }

    const { status, headers, body: result } = await handleCloudFiles(request.method, context.params.id, body);
    return result === undefined
        ? new Response(null, { status, headers })
        : Response.json(result, { status, headers });
}
