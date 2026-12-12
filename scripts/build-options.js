import { fileURLToPath } from 'node:url';

export const buildOptions = {
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
    entryPoints: ['src/browser/workspace.js'],
    outdir: 'public/build',
    bundle: true,
    format: 'esm',
    splitting: true,
    minify: true,
    target: ['es2022'],
    assetNames: 'fonts/[name]-[hash]',
    loader: { '.woff': 'file', '.woff2': 'file', '.ttf': 'file' },
    logLevel: 'info'
};
