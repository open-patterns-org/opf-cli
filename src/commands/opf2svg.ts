import { validate } from '@open-patterns/opf/validate';
import { generateSVG, type LayerName, type OpfDocument } from '@open-patterns/opf2svg';
import {
  checkSizes,
  parse,
  parseJson,
  readInput,
  report,
  reportInvalid,
  UsageError,
  write,
  type Command,
} from '../command.js';

// opf2svg has the names only as a type. As a record, a missing or extra one does not compile.
const layers = Object.keys({
  internalLines: true,
  internalCutouts: true,
  sewLines: true,
  stripeReferences: true,
  plaidReferences: true,
  gradeReferences: true,
  grainLine: true,
  mirrorLine: true,
  notches: true,
  turnPoints: true,
  curvePoints: true,
  drillHoles: true,
  annotations: true,
  seams: true,
  topstitching: true,
  labels: true,
} satisfies Record<LayerName, true>);

export const opf2svg: Command = {
  summary: 'Draw an OPF document as SVG at true scale',
  usage: `Usage: opf opf2svg <file.opf.json | -> [options]

Writes an SVG drawing. Draws what it can of an invalid document, with a warning.

Options:
  -o, --output <file>        Write the SVG to a file instead of standard output
  -s, --size <size>          Draw only this size (repeatable)
  -b, --base                 Draw only the base size
      --hide <layers>        Comma-separated layers to leave out (below)
      --background <colour>  Fill the drawing with a colour, e.g. white
      --compact              Do not indent the output
      --json                 Write messages as JSON, one object per line
  -q, --quiet                Do not print warnings

Layers:
  ${layers.slice(0, 8).join(', ')},
  ${layers.slice(8).join(', ')}

Examples:
  opf opf2svg pattern.opf.json --base -o pattern.svg
  opf opf2svg pattern.opf.json --size M --hide turnPoints,curvePoints --background white -o pattern.svg
`,
  async run(args) {
    const { values, positionals } = parse(args, {
      output: { type: 'string', short: 'o' },
      size: { type: 'string', short: 's', multiple: true },
      base: { type: 'boolean', short: 'b' },
      hide: { type: 'string' },
      background: { type: 'string' },
      compact: { type: 'boolean' },
      json: { type: 'boolean' },
      quiet: { type: 'boolean', short: 'q' },
    });
    const hidden = (values.hide ?? '')
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean);
    const unknown = hidden.filter((l) => !layers.includes(l));
    if (unknown.length > 0) {
      throw new UsageError(`unknown layer ${unknown.join(', ')}; available: ${layers.join(', ')}`);
    }

    const input = parseJson(await readInput(positionals));
    const { valid, errors } = validate(input);
    let svg: string;
    try {
      const document = input as OpfDocument;
      const sizes = values.base ? [document.style.baseSize] : (values.size ?? []);
      checkSizes(sizes, document.sizes);
      svg = generateSVG(document, {
        sizes,
        layers: Object.fromEntries(hidden.map((layer) => [layer, false])),
        background: values.background,
        prettyPrint: !values.compact,
      });
    } catch (error) {
      if (valid || error instanceof UsageError) throw error;
      reportInvalid(errors, 'not a valid OPF document, and too much is wrong or missing to draw it');
      return 1;
    }
    if (!valid) {
      const message = 'not a valid OPF document, so the drawing may be incomplete; "opf verify" lists the errors';
      report([{ severity: 'warning', code: 'invalid-document', message }], values.quiet);
    }
    write(values.output, svg);
    return 0;
  },
};
