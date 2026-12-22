import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { schemas } from '@open-patterns/opf/schema';
import { taxonomies } from '@open-patterns/opf/taxonomy';
import { describe, expect, it } from 'vitest';
import { summarizeDocument } from '../src/commands/info.js';
import { run, tee, teeDxf, teeOpf, temporaryFolder } from './helpers.js';

const dir = temporaryFolder();

describe('opf info', () => {
  it('summarizes sizes, pieces and seams', () => {
    const { status, stdout, stderr } = run(['info', teeOpf]);
    expect([status, stderr]).toEqual([0, '']);
    expect(stdout).toContain('Sizes: S, M, L (base size M)');
    expect(stdout).toMatch(/^ {2}front +FRONT +\d+(\.\d+)? x \d+(\.\d+)? +body\/panel position=front/m);
    expect(stdout).toMatch(/^ {2}front - back +Side seam, left$/m);
    expect(stdout).toContain('Seams (13)');
  });

  it('writes one JSON object, much smaller than the document', () => {
    const { stdout } = run(['info', '-', '--json'], JSON.stringify(tee));
    const summary = JSON.parse(stdout);
    expect(summary).toMatchObject({
      version: '0.5.0',
      unit: 'mm',
      baseSize: 'M',
      topstitches: tee.topstitching.length,
    });
    expect(summary.pieces.map((p: any) => p.id)).toEqual(tee.pieces.map((p: any) => p.id));
    expect(summary.seams[0]).toEqual({ name: 'Side seam, left', first: 'front', second: 'back' });
    expect(stdout.length).toBeLessThan(JSON.stringify(tee).length / 3);
  });

  it('works without garments, ids, classification and seams', () => {
    const opf = run(['dxf2opf', teeDxf]).stdout;
    const { status, stdout } = run(['info', '-'], opf);
    expect(status).toBe(0);
    expect(stdout).toContain('Pieces (5)');
    expect(stdout).toContain('not classified');
    expect(stdout).not.toContain('undefined');
  });

  it('measures curves at their extrema, and pieces without the base size in another', () => {
    const doc = structuredClone(tee);
    const [piece] = doc.pieces;
    const { S } = piece.sizes;
    piece.sizes = { S: { ...S, vertices: [0, 0, 100, 0, 100, 40, 0, 40, -60, 100] } };
    // From (100, 0) to (0, 0) with control points at y = 40: the curve reaches 3/4 of that.
    piece.sizes.S.boundary = {
      start: 0,
      closed: true,
      segments: [
        { type: 'lines', to: [1] },
        { type: 'cubic', c1: 2, c2: 3, to: 0 },
      ],
    };
    expect(summarizeDocument(doc).pieces[0]).toMatchObject({ measuredSize: 'S', width: 100, height: 30, sizes: ['S'] });
    // A quadratic curve in cubic form, whose derivative is linear, and an S-curve with two extrema.
    const height = (y1: number, y2: number, y3: number) => {
      piece.sizes.S.vertices = [0, 0, 100, 0, 100, y1, 0, y2, 0, y3];
      piece.sizes.S.boundary.segments = [
        { type: 'lines', to: [1] },
        { type: 'cubic', c1: 2, c2: 3, to: 4 },
      ];
      return summarizeDocument(doc).pieces[0].height;
    };
    expect(height(20, 20, 0)).toBe(15);
    expect(height(30, -30, 0)).toBeCloseTo(2 * 8.66, 1);
    expect(height(10, 20, 30)).toBe(30);
  });

  it('refuses an invalid document', () => {
    const { status, stdout, stderr } = run(['info', '-'], JSON.stringify({ ...tee, sizes: ['L'] }));
    expect([status, stdout]).toEqual([1, '']);
    expect(stderr).toContain('rule 4');
  });
});

describe('opf schema', () => {
  it('prints the schema and the taxonomy, in the current or another version', () => {
    expect(JSON.parse(run(['schema']).stdout)).toEqual(schemas['0.5.0']);
    expect(JSON.parse(run(['schema', 'opf', '--version', '0.4.0']).stdout)).toEqual(schemas['0.4.0']);
    const output = join(dir, 'taxonomy.json');
    expect(run(['schema', 'taxonomy', '-o', output])).toMatchObject({ status: 0, stdout: '', stderr: '' });
    expect(JSON.parse(readFileSync(output, 'utf8'))).toEqual(taxonomies['0.1.0']);
  });

  it('explains wrong usage', () => {
    for (const args of [['nope'], ['--version', '9.9.9'], ['taxonomy', '--version', '0.5.0'], ['opf', 'taxonomy']]) {
      const { status, stderr } = run(['schema', ...args]);
      expect([args, status]).toEqual([args, 2]);
      expect(stderr).toMatch(/taxonomy/);
    }
  });
});
