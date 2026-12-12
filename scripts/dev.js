import { context } from 'esbuild';
import { buildOptions } from './build-options.js';

const build = await context(buildOptions);
await build.rebuild();
await build.watch();
await import('../server.js');
