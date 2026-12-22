import { validate, type ValidationResult } from '@open-patterns/opf/validate';
import { inputs, parse, parseJson, read, report, summarize, type Command } from '../command.js';

export const verify: Command = {
  summary: 'Check OPF documents against the schema, the rules of the specification and the taxonomy',
  usage: `Usage: opf verify <file.opf.json ... | -> [options]

Prints a line for each valid document, and errors and warnings on standard error. Errors that
repeat are summed up. Exits with 1 when a document is not valid or cannot be read.

Options:
      --json   Write the results to standard output as JSON, one object per file and line, with all
               errors: {"file", "valid", "version", "errors": [...], "warnings": [...]}
  -q, --quiet  Print only errors; no effect with --json

Examples:
  opf verify pattern.opf.json
  opf verify --json a.opf.json b.opf.json
`,
  async run(args) {
    const { values, positionals } = parse(args, {
      json: { type: 'boolean' },
      quiet: { type: 'boolean', short: 'q' },
    });
    let failed = false;
    for (const file of inputs(positionals)) {
      const { valid, version, errors, warnings } = await check(file);
      if (!valid) failed = true;
      if (values.json) {
        process.stdout.write(`${JSON.stringify({ file, valid, version, errors, warnings })}\n`);
        continue;
      }
      const name = file === '-' ? 'standard input' : file;
      const code = 'invalid-document';
      report(summarize(errors).map((e) => ({ severity: 'error', code, message: `${name}: ${e}` })));
      report(
        warnings.map((w) => ({ severity: 'warning', code, message: `${name}: ${w}` })),
        values.quiet,
      );
      if (valid && !values.quiet) process.stdout.write(`${name}: valid OPF ${version}\n`);
    }
    return failed ? 1 : 0;
  },
};

/** A file that cannot be read is a result too, so that the other files are still checked. */
async function check(file: string): Promise<ValidationResult> {
  try {
    return validate(parseJson(await read(file)));
  } catch (error) {
    return { valid: false, errors: [(error as Error).message], warnings: [] };
  }
}
