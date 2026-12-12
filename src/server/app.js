import { fileURLToPath } from 'node:url';
import express from 'express';
import { createFilesHandler } from './files.js';

const publicDirectory = fileURLToPath(new URL('../../public/', import.meta.url));

export function createApp(store) {
    const app = express();
    const handleFiles = createFilesHandler(store);

    app.disable('x-powered-by');
    app.use('/api', express.json({ limit: '1mb' }));
    app.all(['/api/files', '/api/files/:id'], async (req, res) => {
        const result = await handleFiles(req.method, req.params.id, req.body);
        res.set(result.headers).status(result.status);
        if (result.body === undefined) return res.end();
        return res.json(result.body);
    });
    app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
    app.use(express.static(publicDirectory));
    app.use((error, _req, res, _next) => {
        if (error.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Invalid JSON' });
        }
        if (error.type === 'entity.too.large') {
            return res.status(413).json({ error: 'Request too large' });
        }
        if (error.status === 400) {
            return res.status(400).json({ error: 'Invalid request' });
        }
        console.error(error);
        return res.status(500).json({ error: 'Internal server error' });
    });
    return app;
}
