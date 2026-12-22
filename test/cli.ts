import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertDxf } from '@open-patterns/dxf2opf';
import { convertOpf, profiles } from '@open-patterns/opf2dxf';
import { generateSVG } from '@open-patterns/opf2svg';
import { afterAll, describe, expect, it } from 'vitest';

// Runs the built command (npm test builds first).
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const cli = path('../dist/cli.js');
const teeDxf = path('./fixtures/tee.dxf');
const teeOpf = path('./fixtures/tee.opf.json');
const tee = JSON.parse(readFileSync(teeOpf, 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'opf-cli-'));
afterAll(() => rmSync(dir, { recursive: true }));

function run(args: string[], input: string | Uint8Array = '') {
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { input, maxBuffer: 1e8 });
  return { status, bytes: stdout, stdout: stdout.toString(), stderr: stderr.toString() };
}

const commands = ['verify', 'dxf2opf', 'opf2dxf', 'opf2svg'];

describe('opf', () => {
  it('shows help and the version', () => {
    const { status, stdout } = run(['--help']);
    expect(status).toBe(0);
    for (const c of commands) {
      expect(stdout).toContain(`  ${c} `);
      expect(run([c, '--help'])).toMatchObject({ status: 0, stderr: '', stdout: expect.stringContaining(`opf ${c}`) });
    }
    expect(run(['--version']).stdout).toMatch(/^\d+\.\d+\.\d+\n$/);
  });

  it('exits with 2 and explains wrong usage', () => {
    for (const args of [
      [],
      ['nope'],
      ['toString'],
      ...commands.map((c) => [c, '--nope']),
      ['dxf2opf', 'a', 'b'],
      ['dxf2opf', teeDxf, '--unit', 'cm'],
      ['dxf2opf', teeDxf, '--scale', '0'],
      ['opf2dxf', teeOpf, '-p', 'toString'],
      ['opf2dxf', teeOpf, '-s', 'XXL'],
      ['opf2svg', teeOpf, '-s', 'XXL'],
    ]) {
      const { status, stdout, stderr } = run(args);
      expect([args, status, stdout]).toEqual([args, 2, '']);
      expect(stderr).toMatch(/^error: [^]*Usage: opf/);
    }
  });

  it('exits with 1 and writes no result when the input cannot be used', () => {
    for (const c of commands) {
      for (const result of [run([c, join(dir, 'missing')]), run([c], 'neither JSON nor DXF'), run([c], '')]) {
        expect([c, result.status, result.stdout]).toEqual([c, 1, '']);
        expect(result.stderr).toMatch(/^error: /m);
      }
    }
  });

  it('pipes from DXF to OPF to SVG and back to DXF', () => {
    const opf = run(['dxf2opf'], readFileSync(teeDxf));
    expect([opf.status, opf.stderr]).toEqual([0, '']);
    expect(run(['verify'], opf.bytes)).toMatchObject({ status: 0, stdout: 'standard input: valid OPF 0.5.0\n' });
    expect(run(['opf2svg', '-'], opf.bytes)).toMatchObject({ status: 0, stderr: '' });
    const dxf = run(['opf2dxf', '-'], opf.bytes);
    expect(dxf.status).toBe(0);
    expect(convertDxf(dxf.bytes).document.pieces).toHaveLength(5);
  });
});

describe('opf dxf2opf', () => {
  it('converts as the library does, with its options', () => {
    const output = join(dir, 'tee.opf.json');
    const args = ['dxf2opf', teeDxf, '-o', output, '--scale', '10', '--unit', 'mm', '--base-size', 'L', '--pretty'];
    expect(run(args)).toMatchObject({ status: 0, stdout: '', stderr: '' });
    const { document } = convertDxf(readFileSync(teeDxf), { scale: 10, unit: 'mm', baseSize: 'L' });
    expect(readFileSync(output, 'utf8')).toBe(JSON.stringify(document, null, 2) + '\n');
  });
});

describe('opf opf2dxf', () => {
  it('writes the bytes of the library, with its options', () => {
    // Text outside ASCII shows whether the encoding of the profile survives.
    const doc = structuredClone(tee);
    doc.style.name = 'Größe';
    for (const [name, profile] of Object.entries(profiles)) {
      const { dxf } = convertOpf(doc, { profile, sizes: ['M'], tolerance: 1, validationLayers: false });
      const args = ['-p', name, '-s', 'M', '--tolerance', '1', '--no-validation-layers', '-q'];
      const result = run(['opf2dxf', ...args], JSON.stringify(doc));
      expect([result.status, result.stderr]).toEqual([0, '']);
      expect(Buffer.compare(result.bytes, dxf)).toBe(0);
    }
  });

  it('reports what is lost and refuses invalid documents', () => {
    expect(run(['opf2dxf', teeOpf]).stderr).toMatch(/^warning: .*seams/m);
    const { status, stdout, stderr } = run(['opf2dxf'], JSON.stringify({ ...tee, sizes: ['L'] }));
    expect([status, stdout]).toEqual([1, '']);
    expect(stderr).toContain('rule 4');
  });
});

describe('opf opf2svg', () => {
  it('draws as the library does, with its options', () => {
    const args = ['opf2svg', teeOpf, '--base', '--hide', 'labels,seams', '--background', 'white', '--compact'];
    const layers = { labels: false, seams: false };
    const svg = generateSVG(tee, { sizes: [tee.style.baseSize], layers, background: 'white', prettyPrint: false });
    expect(run(args)).toMatchObject({ status: 0, stdout: svg, stderr: '' });
  });

  it('draws an invalid document with a warning', () => {
    const doc = structuredClone(tee);
    doc.sewing[0].first.piece = 'nowhere';
    const { status, stdout, stderr } = run(['opf2svg'], JSON.stringify(doc));
    expect(status).toBe(0);
    expect(stdout).toContain('</svg>');
    expect(stderr).toMatch(/^warning: not a valid OPF document/);
    expect(run(['opf2svg', '-q'], JSON.stringify(doc)).stderr).toBe('');
  });
});

describe('opf verify', () => {
  it('checks every file and fails when one is invalid', () => {
    const broken = join(dir, 'broken.opf.json');
    writeFileSync(broken, JSON.stringify({ ...tee, sizes: ['L'] }));
    const { status, stdout, stderr } = run(['verify', join(dir, 'missing'), broken, teeOpf]);
    expect(status).toBe(1);
    expect(stdout).toBe(`${teeOpf}: valid OPF 0.5.0\n`);
    expect(stderr).toContain(`error: ${broken}: `);
  });

  it('accepts a byte order mark and is silent with --quiet', () => {
    expect(run(['verify', '-q'], '\ufeff' + JSON.stringify(tee))).toMatchObject({ status: 0, stdout: '', stderr: '' });
  });
});
