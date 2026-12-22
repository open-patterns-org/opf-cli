import type { Contour, OpfDocument, Piece } from '@open-patterns/opf';
import { validate } from '@open-patterns/opf/validate';
import { parse, parseJson, readInput, reportInvalid, type Command } from '../command.js';

export const info: Command = {
  summary: 'Summarize an OPF document: sizes, garments, pieces and seams, without the geometry',
  usage: `Usage: opf info <file.opf.json | -> [options]

Prints what is in a document, without reading its large geometry: the sizes, garments, pieces with
classification and dimensions, and which pieces are sewn together. Refuses an invalid document.

The dimensions are the width and height of the outline as drawn, in the base size, or in the first
size of a piece that does not have it.

Options:
      --json  Write the summary as one JSON object, and messages as JSON

Examples:
  opf info pattern.opf.json
  opf dxf2opf pattern.dxf | opf info - --json
`,
  async run(args) {
    const { values, positionals } = parse(args, { json: { type: 'boolean' } });
    const input = parseJson(await readInput(positionals));
    const { valid, errors } = validate(input);
    if (!valid) {
      reportInvalid(errors, 'not a valid OPF document, so there is no summary');
      return 1;
    }
    const summary = summarizeDocument(input as OpfDocument);
    process.stdout.write(values.json ? `${JSON.stringify(summary)}\n` : asText(summary));
    return 0;
  },
};

type Summary = ReturnType<typeof summarizeDocument>;

export function summarizeDocument(doc: OpfDocument) {
  return {
    version: doc.version,
    style: doc.style.name,
    unit: doc.asset.unit,
    sizes: doc.sizes,
    baseSize: doc.style.baseSize,
    garments: (doc.garments ?? []).map(({ id, name, classification }) => ({ id, name, classification })),
    pieces: doc.pieces.map((piece) => {
      const { id, name, garment, classification } = piece;
      return {
        id,
        name,
        garment,
        classification,
        sizes: Object.keys(piece.sizes),
        ...dimensions(piece, doc.style.baseSize),
      };
    }),
    seams: (doc.sewing ?? []).map(({ name, first, second, source }) => ({
      name,
      first: first.piece,
      second: second.piece,
      source,
    })),
    topstitches: doc.topstitching?.length ?? 0,
  };
}

function dimensions(piece: Piece, baseSize: string) {
  const measuredSize = piece.sizes[baseSize] ? baseSize : Object.keys(piece.sizes)[0];
  const { vertices, boundary } = piece.sizes[measuredSize];
  const [width, height] = [0, 1].map((axis) => extent(vertices, boundary, axis));
  return { measuredSize, width, height };
}

/** Extent of a contour along x (0) or y (1), with curves at their true extrema, not their control points. */
function extent(vertices: number[], contour: Contour, axis: number): number {
  const at = (index: number) => vertices[2 * index + axis];
  const values = [at(contour.start)];
  let from = at(contour.start);
  for (const segment of contour.segments) {
    if (segment.type === 'lines') {
      values.push(...segment.to.map(at));
      from = at(segment.to[segment.to.length - 1]);
      continue;
    }
    const [c1, c2, to] = [at(segment.c1), at(segment.c2), at(segment.to)];
    // The derivative of the Bézier curve is 3 (a t² + b t + c).
    const a = to - from + 3 * (c1 - c2);
    const b = 2 * (from - 2 * c1 + c2);
    const c = c1 - from;
    const root = Math.sqrt(b * b - 4 * a * c);
    const turns = Math.abs(a) < 1e-9 ? [-c / b] : [(-b + root) / (2 * a), (-b - root) / (2 * a)];
    for (const t of turns.filter((t) => t > 0 && t < 1)) {
      const s = 1 - t;
      values.push(s * s * s * from + 3 * s * s * t * c1 + 3 * s * t * t * c2 + t * t * t * to);
    }
    values.push(to);
    from = to;
  }
  const size = values.reduce((max, v) => Math.max(max, v)) - values.reduce((min, v) => Math.min(min, v));
  return Math.round(size * 100) / 100;
}

function asText(s: Summary): string {
  const classification = (c: { attributes?: object; source?: string } | undefined, what: Array<string | undefined>) =>
    c === undefined
      ? 'not classified'
      : [
          what.filter(Boolean).join('/'),
          ...Object.entries(c.attributes ?? {}).map(([k, v]) => `${k}=${v}`),
          ...(c.source === 'inferred' ? ['(inferred)'] : []),
        ]
          .filter(Boolean)
          .join(' ');
  const garments = s.garments.map(({ id, name, classification: c }) => [
    id,
    name ?? '',
    classification(c, [c?.category]),
  ]);
  const pieces = s.pieces.map((p) => [
    p.id ?? '-',
    p.name,
    `${p.width} x ${p.height}${p.measuredSize === s.baseSize ? '' : ` (size ${p.measuredSize})`}`,
    ...(s.garments.length > 1 ? [p.garment ?? '-'] : []),
    classification(p.classification, [p.classification?.group, p.classification?.role]),
    p.sizes.length === s.sizes.length ? '' : `only in ${p.sizes.join(', ')}`,
  ]);
  const seams = s.seams.map(({ name, first, second, source }) => [
    `${first} - ${second}`,
    `${name ?? ''}${source === 'inferred' ? ' (inferred)' : ''}`,
  ]);
  return [
    `${s.style} (OPF ${s.version}, unit ${s.unit})`,
    `Sizes: ${s.sizes.join(', ')} (base size ${s.baseSize})`,
    ...section(`Garments (${garments.length})`, garments),
    ...section(`Pieces (${pieces.length}): id, name, width x height in the base size, classification`, pieces),
    ...section(`Seams (${seams.length})`, seams),
    `Topstitches: ${s.topstitches}`,
    '',
  ].join('\n');
}

function section(title: string, rows: string[][]): string[] {
  const widths = rows.reduce<number[]>((max, row) => row.map((cell, i) => Math.max(max[i] ?? 0, cell.length)), []);
  return [title, ...rows.map((row) => `  ${row.map((cell, i) => cell.padEnd(widths[i])).join('  ')}`.trimEnd())];
}
