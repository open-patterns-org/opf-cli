#!/usr/bin/env node
/**
 * opf: verify, convert and draw OPF documents.
 *
 *   opf <command> [file] [options]
 *
 * Results go to standard output or a file; messages always go to standard error.
 */
import { readFileSync } from 'node:fs';
import { UsageError, type Command } from './command.js';
import { dxf2opf } from './commands/dxf2opf.js';
import { opf2dxf } from './commands/opf2dxf.js';
import { opf2svg } from './commands/opf2svg.js';
import { verify } from './commands/verify.js';

const commands = new Map<string, Command>(Object.entries({ verify, dxf2opf, opf2dxf, opf2svg }));

const overview = `Usage: opf <command> [file] [options]

Commands:
${[...commands].map(([name, { summary }]) => `  ${name.padEnd(9)}${summary}`).join('\n')}

Without a file, or with -, a command reads standard input.

  opf <command> --help  Show the options of a command
  opf --version         Show the version
`;

async function main([name, ...args]: string[]): Promise<number> {
  if (name === '--help' || name === '-h') {
    process.stdout.write(overview);
    return 0;
  }
  if (name === '--version') {
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    process.stdout.write(`${version}\n`);
    return 0;
  }
  const command = commands.get(name);
  try {
    if (!command) throw new UsageError(name === undefined ? 'expected a command' : `unknown command "${name}"`);
    if (args.includes('--help') || args.includes('-h')) {
      process.stdout.write(command.usage);
      return 0;
    }
    return await command.run(args);
  } catch (error) {
    process.stderr.write(`error: ${(error as Error).message}\n`);
    if (!(error instanceof UsageError)) return 1;
    process.stderr.write(`\n${command?.usage ?? overview}`);
    return 2;
  }
}

// The reader of a pipe may stop early, as in `opf … | head`.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') throw error;
  process.exit(0);
});

process.exitCode = await main(process.argv.slice(2));
