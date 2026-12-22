import { convertDxf } from '@open-patterns/dxf2opf';
import { validate } from '@open-patterns/opf/validate';
import {
  parse,
  positiveNumber,
  readInput,
  report,
  reportInvalid,
  UsageError,
  write,
  type Command,
} from '../command.js';

export const dxf2opf: Command = {
  summary: 'Convert an ASTM/AAMA DXF pattern to an OPF document',
  usage: `Usage: opf dxf2opf <file.dxf | -> [options]

Writes an OPF document. Reports on standard error what was assumed, repaired or left out.

Options:
  -o, --output <file>     Write the document to a file instead of standard output
      --unit <mm|inch>    Unit of the coordinates, in place of what the file states
      --scale <factor>    Multiply all coordinates, e.g. 10 for centimetres labelled METRIC
      --base-size <size>  Base size, in place of what the file states
      --pretty            Indent the JSON
      --json              Write messages as JSON, one object per line
  -q, --quiet             Do not print warnings

Examples:
  opf dxf2opf pattern.dxf -o pattern.opf.json
  opf dxf2opf - < pattern.dxf | opf opf2svg - -o pattern.svg
`,
  async run(args) {
    const { values, positionals } = parse(args, {
      output: { type: 'string', short: 'o' },
      unit: { type: 'string' },
      scale: { type: 'string' },
      'base-size': { type: 'string' },
      pretty: { type: 'boolean' },
      json: { type: 'boolean' },
      quiet: { type: 'boolean', short: 'q' },
    });
    const { unit } = values;
    if (unit !== undefined && unit !== 'mm' && unit !== 'inch') throw new UsageError('--unit must be mm or inch');
    const scale = positiveNumber('--scale', values.scale);

    const input = await readInput(positionals);
    const { document, diagnostics } = convertDxf(input, { unit, scale, baseSize: values['base-size'] });
    report(diagnostics, values.quiet);
    if (diagnostics.some((d) => d.severity === 'error')) return 1;

    const { valid, errors } = validate(document);
    if (!valid) {
      reportInvalid(errors, 'the result is not a valid OPF document; please report this as a bug in dxf2opf');
      return 1;
    }
    write(values.output, JSON.stringify(document, null, values.pretty ? 2 : undefined) + '\n');
    return 0;
  },
};
