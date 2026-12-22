import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { convertDxf } from '@open-patterns/dxf2opf';
import { convertOpf, profiles } from '@open-patterns/opf2dxf';
import { generateSVG } from '@open-patterns/opf2svg';
import { describe, expect, it } from 'vitest';
import { run, tee, teeDxf, teeOpf, temporaryFolder } from './helpers.js';

const dir = temporaryFolder();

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
      const result = run(['opf2dxf', '-', ...args], JSON.stringify(doc));
      expect([result.status, result.stderr]).toEqual([0, '']);
      expect(Buffer.compare(result.bytes, dxf)).toBe(0);
    }
  });

  it('reports what is lost and refuses invalid documents', () => {
    expect(run(['opf2dxf', teeOpf]).stderr).toMatch(/^warning: .*seams/m);
    const { status, stdout, stderr } = run(['opf2dxf', '-'], JSON.stringify({ ...tee, sizes: ['L'] }));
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
    const { status, stdout, stderr } = run(['opf2svg', '-'], JSON.stringify(doc));
    expect(status).toBe(0);
    expect(stdout).toContain('</svg>');
    expect(stderr).toMatch(/^warning: not a valid OPF document/);
    expect(run(['opf2svg', '-', '-q'], JSON.stringify(doc)).stderr).toBe('');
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
    expect(run(['verify', '-', '-q'], '\ufeff' + JSON.stringify(tee))).toMatchObject({
      status: 0,
      stdout: '',
      stderr: '',
    });
  });
});
