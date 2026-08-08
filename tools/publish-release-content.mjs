import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(projectRoot, 'release-content');
const defaultTarget = resolve(projectRoot, '../Astro_Blog/public/projects/job-assistant/content');
const targetArgument = process.argv.find((argument) => argument.startsWith('--target='));
const target = resolve(targetArgument ? targetArgument.slice('--target='.length) : defaultTarget);

await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true, force: true });
console.log(`[release-content] 已同步到 ${target}`);
