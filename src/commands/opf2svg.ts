import { validate } from '@open-patterns/opf/validate';
import { generateSVG, type LayerName, type OpfDocument } from '@open-patterns/opf2svg';
import { checkSizes, message, parse, parseJson, readInput, write, type Command } from '../command.js';

export const opf2svg: Command = {
  summary: 'Draw an OPF document as SVG at true scale',
  usage: `Usage: opf opf2svg [file.opf.json] [options]

Options:
  -o, --output <file>        Write the SVG to a file instead of standard output
  -s, --size <size>          Draw only this size (repeatable)
  -b, --base                 Draw only the base size
      --hide <layers>        Comma-separated layers to leave out, e.g. labels,turnPoints,curvePoints
      --background <colour>  Fill the drawing with a colour, e.g. white
      --compact              Do not indent the output
  -q, --quiet                Do not print warnings
`,
  async run(args) {
    const { values, positionals } = parse(args, {
      output: { type: 'string', short: 'o' },
      size: { type: 'string', short: 's', multiple: true },
      base: { type: 'boolean', short: 'b' },
      hide: { type: 'string' },
      background: { type: 'string' },
      compact: { type: 'boolean' },
      quiet: { type: 'boolean', short: 'q' },
    });
    const input = parseJson(await readInput(positionals));
    // opf2svg draws what it can of an invalid document, which helps to find what is wrong with it.
    if (!values.quiet && !validate(input).valid) {
      message('warning', 'not a valid OPF document, drawing what is possible; "opf verify" lists the errors');
    }
    const document = input as OpfDocument;
    const sizes = values.base ? [document.style.baseSize] : (values.size ?? []);
    checkSizes(sizes, document.sizes);
    const hidden = (values.hide ?? '').split(',').filter(Boolean);
    const svg = generateSVG(document, {
      sizes,
      layers: Object.fromEntries(hidden.map((layer) => [layer.trim() as LayerName, false])),
      background: values.background,
      prettyPrint: !values.compact,
    });
    write(values.output, svg);
    return 0;
  },
};
