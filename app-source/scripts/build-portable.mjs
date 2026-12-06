import { copyFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const builder = fileURLToPath(new URL('./build-standalone.mjs', import.meta.url));
const result = spawnSync(process.execPath, [builder], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const source = new URL('../dist/standalone.html', import.meta.url);
const target = new URL('../../Aster_Mail.html', import.meta.url);
await copyFile(source, target);
console.log(`Portable application: ${fileURLToPath(target)}`);
