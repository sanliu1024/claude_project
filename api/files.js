import { handleCloudFiles } from '../src/server/cloud.js';

export default async function handler(req, res) {
    let body = req.body;
    if (typeof body === 'string' && ['POST', 'PUT'].includes(req.method)) {
        try {
            body = JSON.parse(body);
        } catch {
            return res.status(400).json({ error: 'Invalid JSON' });
        }
    }

    const result = await handleCloudFiles(req.method, req.query.id, body);
    for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value);
    res.status(result.status);
    return result.body === undefined ? res.end() : res.json(result.body);
}
