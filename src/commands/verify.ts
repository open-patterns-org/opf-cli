import { validate } from '@open-patterns/opf/validate';
import { inputs, message, parse, parseJson, read, type Command } from '../command.js';

export const verify: Command = {
  summary: 'Check OPF documents against the schema, the rules of the specification and the taxonomy',
  usage: `Usage: opf verify [file.opf.json ...] [options]

Exits with 1 when a document is not valid.

Options:
  -q, --quiet  Print only errors
`,
  async run(args) {
    const { values, positionals } = parse(args, { quiet: { type: 'boolean', short: 'q' } });
    let failed = false;
    for (const file of inputs(positionals)) {
      const name = file === '-' ? 'standard input' : file;
      try {
        const { valid, version, errors, warnings } = validate(parseJson(await read(file)));
        for (const e of errors) message('error', `${name}: ${e}`);
        if (!values.quiet) {
          for (const w of warnings) message('warning', `${name}: ${w}`);
          if (valid) process.stdout.write(`${name}: valid OPF ${version}\n`);
        }
        if (!valid) failed = true;
      } catch (error) {
        // Go on with the other files.
        message('error', `${name}: ${(error as Error).message}`);
        failed = true;
      }
    }
    return failed ? 1 : 0;
  },
};
