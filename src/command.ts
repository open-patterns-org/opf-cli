/** What the commands share: arguments, input, output and messages. */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs, type ParseArgsConfig } from 'node:util';

export interface Command {
  /** One line for the list of commands. */
  summary: string;
  /** Arguments, options and examples; the exit codes are added to it. */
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

/** The files to read. Standard input must be asked for: waiting for it by default hangs where it stays open. */
export function inputs(positionals: string[]): string[] {
  if (positionals.length === 0) throw new UsageError('expected a file, or - for standard input');
  return positionals;
}

/** The bytes of the only input. */
export async function readInput(positionals: string[]): Promise<Uint8Array> {
  if (positionals.length > 1) throw new UsageError('expected one file');
  return read(inputs(positionals)[0]);
}

export function parseJson(bytes: Uint8Array): unknown {
  const text = new TextDecoder().decode(bytes); // removes a byte order mark
  try {
    return JSON.parse(text);
  } catch (error) {
    if (text.trim() === '') throw new Error('the input is empty');
    // A DXF file starts with the group code of a section or a comment.
    if (/^\s*(0|999)\r?\n/.test(text))
      throw new Error('this is a DXF file, not OPF; convert it with "opf dxf2opf" first');
    throw new Error(`not JSON: ${(error as Error).message}`);
  }
}

export function write(file: string | undefined, data: string | Uint8Array): void {
  if (file !== undefined && file !== '-') writeFileSync(file, data);
  else process.stdout.write(data);
}

interface Diagnostic {
  severity: 'error' | 'warning' | 'info';
  /** Stable, for programs. The converters define their own; these are of the command line. */
  code: string;
  message: string;
  piece?: string;
  size?: string;
}

/** How messages are written: as text, or with --json as one JSON object per line. */
const format = { json: false };
export function useJson(json: boolean): void {
  format.json = json;
}

/** Writes messages to standard error. As text, one line per message, however many pieces and sizes it is about. */
export function report(diagnostics: Diagnostic[], quiet = false): void {
  const shown = diagnostics.filter((d) => !quiet || d.severity === 'error');
  if (format.json) {
    for (const d of shown) process.stderr.write(`${JSON.stringify(d)}\n`);
    return;
  }
  const lines = new Map<string, Map<string, string[]>>();
  for (const { severity, message, piece, size } of shown) {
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

/** Reports why a document is not valid, and what that means for the command. */
export function reportInvalid(errors: string[], consequence: string): void {
  const shown = format.json ? errors : summarize(errors);
  report([...shown, consequence].map((message) => ({ severity: 'error', code: 'invalid-document', message })));
}

const MAX_LINES = 20;

/**
 * Shortens a list of validation errors: one mistake often repeats in every piece and size. Errors
 * that differ only in the piece, the size or a number become one line, with the first as example.
 */
export function summarize(errors: string[]): string[] {
  const groups = new Map<string, string[]>();
  for (const error of errors) {
    const kind = error
      .replace(/\/sizes\/[^/\s]+/, '/sizes/*')
      .replace(/^(pieces\[\d+\]) \(.*?\)( size .*?)?:/, '$1:')
      .replace(/^(schema \S+:)|\d+/g, (match, schema) => schema ?? '#');
    groups.set(kind, [...(groups.get(kind) ?? []), error]);
  }
  const lines = [...groups.values()].map(([first, ...more]) =>
    more.length ? `${first} (and ${more.length} more like this)` : first,
  );
  if (lines.length <= MAX_LINES) return lines;
  return [...lines.slice(0, MAX_LINES), `${lines.length - MAX_LINES} more kinds of errors; --json lists all`];
}

export function checkSizes(sizes: string[], available: string[]): void {
  const unknown = sizes.filter((s) => !available.includes(s));
  if (unknown.length > 0) {
    throw new UsageError(`unknown size ${unknown.join(', ')}; available: ${available.join(', ')}`);
  }
}
