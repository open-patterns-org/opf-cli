import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { run, tee, teeOpf, temporaryFolder } from './helpers.js';

const dir = temporaryFolder();
const pixel = async (image: Uint8Array, left: number, top: number) => [
  ...(await sharp(image).extract({ left, top, width: 1, height: 1 }).raw().toBuffer()),
];

describe('opf image', () => {
  it('draws a PNG with a white background, its longer side 1600 pixels', async () => {
    const { status, bytes, stderr } = run(['image', '-', '--base'], JSON.stringify(tee));
    expect([status, stderr]).toEqual([0, '']);
    const { format, width, height } = await sharp(bytes).metadata();
    expect([format, Math.max(width, height)]).toEqual(['png', 1600]);
    expect((await pixel(bytes, 1, 1)).slice(0, 3)).toEqual([255, 255, 255]);
    // More than a blank page: the pieces have a grey fill.
    expect((await sharp(bytes).stats()).channels[0].mean).toBeLessThan(250);
  });

  it('takes the format from the file name or --format, and the width', async () => {
    for (const [name, args, format] of [
      ['tee.JPG', [], 'jpeg'],
      ['tee.webp', [], 'webp'],
      ['tee.img', ['--format', 'png'], 'png'],
    ] as const) {
      const output = join(dir, name);
      const result = run(['image', teeOpf, '-o', output, '--width', '300', ...args]);
      expect(result).toMatchObject({ status: 0, stdout: '', stderr: '' });
      expect(await sharp(readFileSync(output)).metadata()).toMatchObject({ format, width: 300 });
    }
  });

  it('can have a transparent or coloured background', async () => {
    const corner = (...args: string[]) => pixel(run(['image', teeOpf, '--width', '200', ...args]).bytes, 1, 1);
    expect((await corner('--background', 'none'))[3]).toBe(0);
    expect((await corner('--background', '#ff0000')).slice(0, 3)).toEqual([255, 0, 0]);
    const [r, g, b] = await corner('--background', 'none', '--format', 'jpeg');
    expect(Math.min(r, g, b)).toBeGreaterThan(250);
  });

  // Elsewhere, sharp uses the fonts of the system.
  it.runIf(process.platform === 'linux')('draws labels in the included font, whatever the system has', () => {
    const draw = (font: string) => {
      const env = { ...process.env, ...(font && { FONTCONFIG_FILE: font }) };
      const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
      return spawnSync(process.execPath, [cli, 'image', teeOpf, '--base'], { env, maxBuffer: 1e8 });
    };
    const empty = join(dir, 'fonts.conf');
    writeFileSync(empty, '<?xml version="1.0"?><fontconfig></fontconfig>');
    const [included, none] = [draw(''), draw(empty)];
    expect([included.status, included.stderr.toString()]).toEqual([0, '']);
    expect(Buffer.compare(included.stdout, none.stdout)).not.toBe(0);
  });

  it('explains wrong usage', () => {
    for (const args of [
      ['-o', join(dir, 'tee.gif')],
      ['--format', 'toString'],
      ['--width', '1.5'],
      ['--hide', 'x'],
    ]) {
      const { status, stdout, stderr } = run(['image', teeOpf, ...args]);
      expect([args, status, stdout]).toEqual([args, 2, '']);
      expect(stderr).toMatch(/^error: /);
    }
  });

  it('says what to do when sharp is missing', () => {
    const hook = `export const resolve = (s, c, next) => { if (s === 'sharp') throw new Error('missing'); return next(s, c); }`;
    const register = `import { register } from 'node:module'; register(${JSON.stringify(`data:text/javascript,${encodeURIComponent(hook)}`)});`;
    const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
    const node = ['--import', `data:text/javascript,${encodeURIComponent(register)}`, cli];
    const result = spawnSync(process.execPath, [...node, 'image', teeOpf], { encoding: 'utf8' });
    expect([result.status, result.stdout]).toEqual([1, '']);
    expect(result.stderr).toMatch(/^error: images need the package "sharp".*opf opf2svg/);
    expect(spawnSync(process.execPath, [...node, 'verify', teeOpf]).status).toBe(0);
  });
});
