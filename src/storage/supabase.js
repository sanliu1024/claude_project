export function createSupabaseStore(env = process.env) {
    async function request(method, parameters, body) {
        const { SUPABASE_URL: baseUrl, SUPABASE_ANON_KEY: key } = env;
        if (!baseUrl || !key) throw new Error('Supabase URL and API key are required');

        const url = new URL('/rest/v1/files', baseUrl);
        url.search = new URLSearchParams(parameters).toString();
        const headers = { apikey: key };
        if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
            headers.Prefer = 'return=representation';
        }

        const response = await fetch(url, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            if (method === 'POST' && error.code === '23505') return [];
            throw new Error('Supabase returned HTTP ' + response.status + ' (' + (error.code ?? 'unknown') + ')');
        }
        return response.status === 204 ? [] : response.json();
    }

    return {
        async list() {
            const files = [];
            while (true) {
                const page = await request('GET', { order: 'created_at.asc,id.asc', offset: files.length, limit: 500 });
                if (page.length === 0) return files;
                files.push(...page);
            }
        },
        async create(fields) {
            const [file] = await request('POST', {}, fields);
            return file ?? null;
        },
        async update(id, fields) {
            const [file] = await request('PATCH', { id: 'eq.' + id }, fields);
            return file ?? null;
        },
        async remove(id) {
            await request('DELETE', { id: 'eq.' + id });
        }
    };
}
