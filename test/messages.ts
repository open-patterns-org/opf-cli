import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { summarize } from '../src/command.js';
import { run, tee, teeDxf, teeOpf, temporaryFolder } from './helpers.js';

const dir = temporaryFolder();

describe('messages', () => {
  const jsonLines = (text: string) =>
    text
      .trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line));
  // The same mistake in every piece and size, and one of another kind.
  const repeated = structuredClone(tee);
  for (const piece of repeated.pieces) for (const size of Object.values<any>(piece.sizes)) delete size.notches;
  delete repeated.style.name;

  it('sums up errors that repeat, and lists all as JSON', () => {
    const { status, stderr } = run(['verify', '-'], JSON.stringify(repeated));
    expect(status).toBe(1);
    expect(stderr.trimEnd().split('\n')).toHaveLength(2);
    expect(stderr).toMatch(/'notches' \(and 14 more like this\)/);
    const json = run(['verify', '-', '--json', teeOpf, join(dir, 'missing')], JSON.stringify(repeated));
    expect([json.status, json.stderr]).toEqual([1, '']);
    const [invalid, valid, missing] = jsonLines(json.stdout);
    expect(invalid).toMatchObject({ file: '-', valid: false, version: '0.5.0', warnings: [] });
    expect(invalid.errors).toHaveLength(16);
    expect(valid).toEqual({ file: teeOpf, valid: true, version: '0.5.0', errors: [], warnings: [] });
    expect(missing).toMatchObject({ valid: false, errors: [expect.stringContaining('ENOENT')] });
  });

  it('limits the number of lines', () => {
    const errors = Array.from('abcdefghijklmnopqrstuvwxy', (c) => `schema 0.5.0: /${c} must be string`);
    expect(summarize(errors.slice(0, 20))).toEqual(errors.slice(0, 20));
    expect(summarize(errors)).toEqual([...errors.slice(0, 20), expect.stringMatching(/^5 more .*--json/)]);
  });

  it('keeps errors apart that differ in more than the place', () => {
    const errors = [
      'schema 0.5.0: /pieces/0/name must be string',
      'schema 0.5.0: /pieces/1/name must be string',
      'schema 0.5.0: /pieces/0/id must be string',
      'pieces[0] (A) size M: boundary is not closed (rule 3)',
      'pieces[1] (B) size L: boundary is not closed (rule 3)',
      'pieces[1] (B): role "x" of group "body" is not in taxonomy 0.1.0 (rule 12)',
      'pieces[1] (B): role "y" of group "body" is not in taxonomy 0.1.0 (rule 12)',
    ];
    const more = ' (and 1 more like this)';
    expect(summarize(errors)).toEqual([errors[0] + more, errors[2], errors[3] + more, errors[5], errors[6]]);
  });

  it('writes diagnostics and failures as JSON with codes', () => {
    const lost = jsonLines(run(['opf2dxf', teeOpf, '--json']).stderr);
    expect(lost).toContainEqual({ severity: 'warning', code: 'sewing-lost', message: expect.any(String) });
    expect(jsonLines(run(['opf2dxf', '-', '--json'], JSON.stringify(repeated)).stderr)).toHaveLength(17);
    const failures = { usage: [2, '--nope'], 'unusable-input': [1, 'missing'] } as const;
    for (const [code, [status, arg]] of Object.entries(failures)) {
      const result = run(['opf2svg', arg, '--json']);
      expect([result.status, result.stdout]).toEqual([status, '']);
      expect(jsonLines(result.stderr)).toEqual([{ severity: 'error', code, message: expect.any(String) }]);
    }
  });

  it('says what is wrong with an input', () => {
    expect(run(['opf2svg', teeDxf]).stderr).toContain('opf dxf2opf');
    expect(run(['verify', '-'], ' ').stderr).toContain('empty');
    const { status, stdout, stderr } = run(['opf2svg', '-'], '{}');
    expect([status, stdout]).toEqual([1, '']);
    expect(stderr).toContain('no "version"');
    expect(stderr).not.toContain('undefined');
  });
});
