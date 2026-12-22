import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll } from 'vitest';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export const teeDxf = path('./fixtures/tee.dxf');
export const teeOpf = path('./fixtures/tee.opf.json');
export const tee = JSON.parse(readFileSync(teeOpf, 'utf8'));

/** A folder for the files of one test file. */
export function temporaryFolder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'opf-cli-'));
  afterAll(() => rmSync(dir, { recursive: true }));
  return dir;
}

/** Runs the built command (npm test builds first). */
export function run(args: string[], input: string | Uint8Array = '') {
  const cli = path('../dist/cli.js');
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { input, maxBuffer: 1e8 });
  return { status, bytes: stdout, stdout: stdout.toString(), stderr: stderr.toString() };
}
