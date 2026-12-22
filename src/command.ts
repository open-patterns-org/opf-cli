/** What the commands share: arguments, input, output and messages. */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs, type ParseArgsConfig } from 'node:util';

export interface Command {
  /** One line for the list of commands. */
  summary: string;
  usage: string;
  /** Returns the exit code: 0 for success, 1 when the input cannot be used. */
  run(args: string[]): Promise<number>;
}

/** The command was called wrongly: exit code 2. */
export class UsageError extends Error {}

export function parse<T extends NonNullable<ParseArgsConfig['options']>>(args: string[], options: T) {
  try {
    return parseArgs({ args, options, allowPositionals: true });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
}

export function positiveNumber(option: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!(Number.isFinite(number) && number > 0)) throw new UsageError(`${option} must be a positive number`);
  return number;
}

/** The bytes of a file, or of standard input for `-`. */
export async function read(file: string): Promise<Uint8Array> {
  if (file !== '-') return readFileSync(file);
  const chunks: Uint8Array[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks);
}

/** The files to read. Without any, standard input, unless that is a terminal. */
export function inputs(positionals: string[]): string[] {
  if (positionals.length > 0) return positionals;
  if (process.stdin.isTTY) throw new UsageError('expected a file, or data on standard input');
  return ['-'];
}

/** The bytes of the only input. */
export async function readInput(positionals: string[]): Promise<Uint8Array> {
  if (positionals.length > 1) throw new UsageError('expected one file');
  return read(inputs(positionals)[0]);
}

export function parseJson(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder().decode(bytes)); // the decoder removes a byte order mark
}

export function write(file: string | undefined, data: string | Uint8Array): void {
  if (file !== undefined && file !== '-') writeFileSync(file, data);
  else process.stdout.write(data);
}

export function message(severity: string, text: string): void {
  process.stderr.write(`${severity}: ${text}\n`);
}

interface Diagnostic {
  severity: string;
  message: string;
  piece?: string;
  size?: string;
}

/** Writes one line per message, however many pieces and sizes it is about. */
export function report(diagnostics: Diagnostic[], quiet = false): void {
  const lines = new Map<string, Map<string, string[]>>();
  for (const { severity, message, piece, size } of diagnostics) {
    if (quiet && severity !== 'error') continue;
    const line = `${severity}: ${message}`;
    const pieces = lines.get(line) ?? new Map<string, string[]>();
    lines.set(line, pieces);
    if (piece !== undefined) pieces.set(piece, [...(pieces.get(piece) ?? []), ...(size !== undefined ? [size] : [])]);
  }
  for (const [line, pieces] of lines) {
    const names = [...pieces].map(([piece, sizes]) => (sizes.length ? `${piece} (${sizes.join(', ')})` : piece));
    const more = names.length > 5 ? ` and ${names.length - 5} more` : '';
    process.stderr.write(`${line}${names.length ? ` [${names.slice(0, 5).join('; ')}${more}]` : ''}\n`);
  }
}

export function checkSizes(sizes: string[], available: string[]): void {
  const unknown = sizes.filter((s) => !available.includes(s));
  if (unknown.length > 0) {
    throw new UsageError(`unknown size ${unknown.join(', ')}; available: ${available.join(', ')}`);
  }
}
