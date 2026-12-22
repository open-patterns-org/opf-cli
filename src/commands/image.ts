import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, positiveNumber, UsageError, write, type Command } from '../command.js';
import { draw, drawingOptions, layersHelp } from './opf2svg.js';

const formats = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp' } as const;
type Extension = keyof typeof formats;

const DEFAULT_SIZE = 1600;

export const image: Command = {
  summary: 'Draw an OPF document as a PNG, JPEG or WebP image',
  usage: `Usage: opf image <file.opf.json | -> [options]

Writes the drawing of opf2svg as an image, for programs that cannot show SVG. Draws what it can of
an invalid document, with a warning.

Options:
  -o, --output <file>        Write the image to a file instead of standard output
      --format <format>      png, jpeg or webp (default: from the name of the output file, or png)
      --width <pixels>       Width of the image (default: the longer side has ${DEFAULT_SIZE} pixels)
  -s, --size <size>          Draw only this size (repeatable)
  -b, --base                 Draw only the base size
      --hide <layers>        Comma-separated layers to leave out (below)
      --background <colour>  Background colour, or none for transparent (default: white)
      --json                 Write messages as JSON, one object per line
  -q, --quiet                Do not print warnings

${layersHelp}
Examples:
  opf image pattern.opf.json --base -o pattern.png
  opf dxf2opf pattern.dxf | opf image - --width 3000 -o pattern.jpg
`,
  async run(args) {
    const { values, positionals } = parse(args, {
      ...drawingOptions,
      output: { type: 'string', short: 'o' },
      format: { type: 'string' },
      width: { type: 'string' },
    });
    const format = imageFormat(values.format, values.output);
    const width = positiveNumber('--width', values.width);
    if (width !== undefined && !Number.isInteger(width)) throw new UsageError('--width must be a whole number');
    if (values.output === undefined && process.stdout.isTTY) {
      throw new UsageError('an image cannot be shown in a terminal; write it to a file with -o');
    }

    const svg = await draw({ ...values, background: values.background ?? 'white', compact: true }, positionals);
    if (svg === undefined) return 1;
    write(values.output, await rasterize(svg, format, width));
    return 0;
  },
};

function imageFormat(format: string | undefined, output: string | undefined) {
  const extension = output === undefined || output === '-' ? 'png' : extname(output).slice(1);
  const name = (format ?? extension).toLowerCase();
  if (Object.hasOwn(formats, name)) return formats[name as Extension];
  throw new UsageError(
    format === undefined
      ? `the name of the output file does not end in .png, .jpg or .webp; name it so or give --format`
      : `unknown format "${format}"; available: png, jpeg, webp`,
  );
}

async function rasterize(svg: string, format: 'png' | 'jpeg' | 'webp', width?: number): Promise<Uint8Array> {
  const sharp = await loadSharp();
  const input = Buffer.from(svg);
  // Draw at the final resolution, instead of scaling pixels: the density sets the size of the SVG.
  const natural = await sharp(input, { limitInputPixels: false }).metadata();
  const scale = width ? width / natural.width : DEFAULT_SIZE / Math.max(natural.width, natural.height);
  const target = {
    width: width ?? Math.max(1, Math.round(natural.width * scale)),
    height: Math.max(1, Math.round(natural.height * scale)),
  };
  const drawing = sharp(input, { density: Math.max(1, 72 * scale) }).resize({ ...target, fit: 'fill' });
  // JPEG has no transparency; without this, transparent parts become black.
  if (format === 'jpeg') drawing.flatten({ background: 'white' });
  return drawing.toFormat(format, format === 'png' ? {} : { quality: 90 }).toBuffer();
}

/** sharp has a binary for each platform. It is optional, so that the other commands work without it. */
async function loadSharp() {
  // A container often has no fonts, and labels would be empty boxes. Must be set before sharp loads.
  if (process.platform === 'linux') {
    process.env.FONTCONFIG_FILE ??= fileURLToPath(new URL('../../fonts/fonts.conf', import.meta.url));
  }
  try {
    return (await import('sharp')).default;
  } catch {
    throw new Error(
      'images need the package "sharp", which is not installed or does not run here; ' +
        'install it where opf-cli is installed (npm install sharp), or draw an SVG with "opf opf2svg"',
    );
  }
}
