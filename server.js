import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './src/server/app.js';
import { createJsonStore } from './src/storage/json.js';

const defaultDataFile = fileURLToPath(new URL('./data/files.json', import.meta.url));
const legacyDataFile = resolve('/data/files.json');
const dataFile = process.env.DATA_FILE
    ? resolve(process.env.DATA_FILE)
    : existsSync(legacyDataFile) ? legacyDataFile : defaultDataFile;
const port = Number(process.env.PORT ?? 3000);

createApp(createJsonStore(dataFile)).listen(port, () => {
    console.log('Markdown editor listening on port ' + port);
});
