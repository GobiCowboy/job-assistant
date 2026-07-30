import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const employeeRoot = resolve(import.meta.dirname, '..');
const source = resolve(employeeRoot, '../model-api/src/contracts/job-assistant-ai-contract.ts');
const destination = resolve(employeeRoot, 'src/shared/ai/job-assistant-ai-contract.generated.ts');
const expected = await readFile(source, 'utf8');

if (process.argv.includes('--check')) {
  const actual = await readFile(destination, 'utf8').catch(() => '');
  if (actual !== expected) {
    console.error('PROMPT_CONTRACT_OUT_OF_SYNC');
    process.exitCode = 1;
  } else {
    console.log('PROMPT_CONTRACT_SYNC_OK');
  }
} else {
  await writeFile(destination, expected);
  console.log('PROMPT_CONTRACT_SYNCED');
}
