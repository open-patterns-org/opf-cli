#!/usr/bin/env node
/**
 * opf: verify, convert and draw OPF documents.
 *
 *   opf <command> <file | -> [options]
 *
 * Results go to standard output or a file; messages always go to standard error.
 */
import { readFileSync } from 'node:fs';
import { report, UsageError, useJson, type Command } from './command.js';
import { dxf2opf } from './commands/dxf2opf.js';
import { image } from './commands/image.js';
import { info } from './commands/info.js';
import { opf2dxf } from './commands/opf2dxf.js';
import { opf2svg } from './commands/opf2svg.js';
import { schema } from './commands/schema.js';
import { verify } from './commands/verify.js';

const commands = new Map<string, Command>(Object.entries({ verify, info, dxf2opf, opf2dxf, opf2svg, image, schema }));

const exitCodes = `
Exit codes: 0 success, 1 the input cannot be used or is not valid, 2 wrong usage
`;

const overview = `Usage: opf <command> [file | -] [options]

Commands:
${[...commands].map(([name, { summary }]) => `  ${name.padEnd(9)}${summary}`).join('\n')}

  opf help <command>    Show the options of a command and examples
  opf --version         Show the version

A file named - is standard input. Results go to standard output or the file of -o, messages to
standard error. With --json, messages and the results of verify and info are JSON, one object
per line.

Examples:
  opf verify pattern.opf.json
  opf info pattern.opf.json
  opf image pattern.opf.json --base -o pattern.png
  opf dxf2opf pattern.dxf | opf opf2svg - -o pattern.svg
${exitCodes}`;

const isHelp = (arg: string) => arg === '--help' || arg === '-h';

async function main([name, ...args]: string[]): Promise<number> {
  let command: Command | undefined;
  try {
    if (name === '--version') {
      const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
      process.stdout.write(`${version}\n`);
      return 0;
    }
    const help = name === 'help' || isHelp(name ?? '') || args.some(isHelp);
    const topic = name === 'help' ? args.find((a) => !isHelp(a)) : name;
    if (help && (topic === undefined || isHelp(topic))) {
      process.stdout.write(overview);
      return 0;
    }
    useJson(args.includes('--json'));
    if (topic === undefined) throw new UsageError('expected a command');
    command = commands.get(topic);
    if (!command) throw new UsageError(`unknown command "${topic}"; available: ${[...commands.keys()].join(', ')}`);
    if (help) {
      process.stdout.write(command.usage + exitCodes);
      return 0;
    }
    return await command.run(args);
  } catch (error) {
    const { message } = error as Error;
    const usage = error instanceof UsageError;
    report([{ severity: 'error', code: usage ? 'usage' : 'unusable-input', message }]);
    if (usage && !args.includes('--json')) {
      process.stderr.write(`\n${command ? command.usage + exitCodes : overview}`);
    }
    return usage ? 2 : 1;
  }
}

// The reader of a pipe may stop early, as in `opf … | head`.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') throw error;
  process.exit(0);
});

process.exitCode = await main(process.argv.slice(2));
