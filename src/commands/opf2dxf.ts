import { validate } from '@open-patterns/opf/validate';
import { convertOpf, profiles, type AnyOpfDocument } from '@open-patterns/opf2dxf';
import {
  checkSizes,
  message,
  parse,
  parseJson,
  positiveNumber,
  readInput,
  report,
  UsageError,
  write,
  type Command,
} from '../command.js';

const names = Object.keys(profiles);

export const opf2dxf: Command = {
  summary: 'Convert an OPF document to an ASTM/AAMA DXF pattern',
  usage: `Usage: opf opf2dxf [file.opf.json] [options]

Options:
  -o, --output <file>         Write the DXF to a file instead of standard output
  -p, --profile <name>        CAD system to write for: ${names.join(', ')} (default: ${names[0]})
  -s, --size <size>           Convert only this size (repeatable)
      --tolerance <length>    Largest distance between a curve and its polyline (default: 0.05 mm)
      --no-validation-layers  Leave out the quality validation copies (layers 84 to 87)
  -q, --quiet                 Do not print warnings
`,
  async run(args) {
    const { values, positionals } = parse(args, {
      output: { type: 'string', short: 'o' },
      profile: { type: 'string', short: 'p' },
      size: { type: 'string', short: 's', multiple: true },
      tolerance: { type: 'string' },
      'no-validation-layers': { type: 'boolean' },
      quiet: { type: 'boolean', short: 'q' },
    });
    if (values.profile !== undefined && !names.includes(values.profile)) {
      throw new UsageError(`unknown profile "${values.profile}"; available: ${names.join(', ')}`);
    }
    const tolerance = positiveNumber('--tolerance', values.tolerance);

    const input = parseJson(await readInput(positionals));
    const { valid, errors } = validate(input);
    if (!valid) {
      for (const e of errors.slice(0, 20)) message('error', e);
      message('error', 'not a valid OPF document; nothing was converted');
      return 1;
    }
    const document = input as AnyOpfDocument;
    checkSizes(values.size ?? [], document.sizes);

    const { dxf, diagnostics } = convertOpf(document, {
      profile: values.profile === undefined ? undefined : profiles[values.profile],
      sizes: values.size,
      tolerance,
      validationLayers: !values['no-validation-layers'],
    });
    report(diagnostics, values.quiet);
    write(values.output, dxf);
    return 0;
  },
};
