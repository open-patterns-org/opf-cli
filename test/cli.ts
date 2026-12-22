import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { convertDxf } from '@open-patterns/dxf2opf';
import { describe, expect, it } from 'vitest';
import { run, teeDxf, teeOpf, temporaryFolder } from './helpers.js';

const dir = temporaryFolder();
const commands = ['verify', 'info', 'dxf2opf', 'opf2dxf', 'opf2svg', 'image'];

describe('opf', () => {
  it('shows help and the version', () => {
    const { status, stdout } = run(['--help']);
    expect(status).toBe(0);
    for (const c of [...commands, 'schema']) {
      expect(stdout).toContain(`  ${c} `);
      const help = run([c, '--help']);
      expect(help).toMatchObject({ status: 0, stderr: '' });
      expect(help.stdout).toMatch(new RegExp(`^Usage: opf ${c} [^]*Examples:[^]*Exit codes:`));
      expect(run(['help', c]).stdout).toBe(help.stdout);
    }
    for (const args of [['help'], ['-h'], ['help', '--help']]) expect(run(args)).toMatchObject({ status: 0, stdout });
    expect(run(['--version']).stdout).toMatch(/^\d+\.\d+\.\d+\n$/);
  });

  it('exits with 2 and explains wrong usage', () => {
    for (const args of [
      [],
      ['nope'],
      ['toString'],
      ['help', 'nope'],
      ...commands.map((c) => [c]), // does not wait for standard input
      ...commands.map((c) => [c, '--nope']),
      ['dxf2opf', 'a', 'b'],
      ['dxf2opf', teeDxf, '--unit', 'cm'],
      ['dxf2opf', teeDxf, '--scale', '0'],
      ['opf2dxf', teeOpf, '-p', 'toString'],
      ['opf2dxf', teeOpf, '-s', 'XXL'],
      ['opf2svg', teeOpf, '-s', 'XXL'],
      ['opf2svg', teeOpf, '--hide', 'labels,lables'],
    ]) {
      const { status, stdout, stderr } = run(args);
      expect([args, status, stdout]).toEqual([args, 2, '']);
      expect(stderr).toMatch(/^error: [^]*Usage: opf/);
    }
  });

  it('exits with 1 and writes no result when the input cannot be used', () => {
    for (const c of commands) {
      for (const result of [run([c, join(dir, 'missing')]), run([c, '-'], 'neither JSON nor DXF'), run([c, '-'], '')]) {
        expect([c, result.status, result.stdout]).toEqual([c, 1, '']);
        expect(result.stderr).toMatch(/^error: /m);
      }
    }
  });

  it('pipes from DXF to OPF to SVG and back to DXF', () => {
    const opf = run(['dxf2opf', '-'], readFileSync(teeDxf));
    expect([opf.status, opf.stderr]).toEqual([0, '']);
    expect(run(['verify', '-'], opf.bytes)).toMatchObject({ status: 0, stdout: 'standard input: valid OPF 0.5.0\n' });
    expect(run(['opf2svg', '-'], opf.bytes)).toMatchObject({ status: 0, stderr: '' });
    const dxf = run(['opf2dxf', '-'], opf.bytes);
    expect(dxf.status).toBe(0);
    expect(convertDxf(dxf.bytes).document.pieces).toHaveLength(5);
  });
});
