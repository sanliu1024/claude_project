const cacheKey = 'mdFiles';
const draftsKey = 'markdown-editor:drafts';

export function readPreference(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : JSON.parse(value);
    } catch {
        return fallback;
    }
}

export function writePreference(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

export function readCachedFiles() {
    const files = readPreference(cacheKey, {});
    return Object.values(files ?? {}).filter(file => file && typeof file.id === 'string' && typeof file.name === 'string');
}

export function cacheFiles(files) {
    return writePreference(cacheKey, Object.fromEntries(files));
}

export function readDrafts() {
    return new Map(Object.entries(readPreference(draftsKey, {}) ?? {}));
}

export function cacheDrafts(drafts) {
    return writePreference(draftsKey, Object.fromEntries(drafts));
}
