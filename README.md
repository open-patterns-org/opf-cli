# opf-cli

**One command for open patterns.** `opf` verifies [Open Pattern Format (OPF)](https://open-patterns.org/) documents, converts them from and to DXF, and draws them as SVG or as an image. It reads files and streams, so the steps combine.

[![OPF 0.5.0](https://img.shields.io/badge/OPF-0.5.0-1f7a8c)](https://open-patterns.org/spec/)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-555)](LICENSE)

```bash
npm install -g @open-patterns/opf-cli

opf dxf2opf tee.dxf -o tee.opf.json
opf verify tee.opf.json
opf opf2svg tee.opf.json -o tee.svg
```

Or without installing: `npx @open-patterns/opf-cli verify tee.opf.json`.

## Commands

| Command | | Built on |
| --- | --- | --- |
| `opf verify <file ...>` | Checks documents against the schema, the rules of the specification and the taxonomy | [@open-patterns/opf](https://github.com/open-patterns-org/open-pattern-format/tree/main/packages/opf) |
| `opf info <file>` | Summarizes a document: sizes, garments, pieces with dimensions, seams | |
| `opf dxf2opf <file>` | Converts an ASTM/AAMA DXF pattern to OPF | [dxf2opf](https://github.com/open-patterns-org/dxf2opf) |
| `opf opf2dxf <file>` | Converts OPF to ASTM/AAMA DXF | [opf2dxf](https://github.com/open-patterns-org/opf2dxf) |
| `opf opf2svg <file>` | Draws OPF as SVG at true scale | [opf2svg](https://github.com/open-patterns-org/opf2svg) |
| `opf image <file>` | Draws OPF as a PNG, JPEG or WebP image | [opf2svg](https://github.com/open-patterns-org/opf2svg), [sharp](https://sharp.pixelplumbing.com/) |
| `opf schema [opf \| taxonomy]` | Prints the JSON Schema or the taxonomy, without network access | [@open-patterns/opf](https://github.com/open-patterns-org/open-pattern-format/tree/main/packages/opf) |

`opf help <command>` lists the options, with examples. Those of the converters are the same as in the separate tools, whose documentation explains the results.

## Files and streams

With `-` as the file, a command reads standard input. Without `-o`, it writes to standard output. Messages go to standard error, so they never mix with the result:

```bash
cat tee.dxf | opf dxf2opf - | opf opf2svg - --base > tee.svg
```

In Windows PowerShell, use files and `-o` instead: before version 7.4, it re-encodes what it pipes or redirects, which can damage texts.

## Use by programs and agents

- **`opf verify --json`** writes one JSON object per file and line to standard output: `{ "file", "valid", "version", "errors", "warnings" }`. It lists every error; the text output sums up those that repeat.
- **`opf info --json`** writes a summary as one JSON object. It is much smaller than the document, because it leaves out the geometry.
- **`--json` for the other commands** writes each message to standard error as one JSON object per line: `{ "severity", "code", "message", "piece", "size" }`, the last two where they apply. The codes are stable: those of the converters ([dxf2opf](https://github.com/open-patterns-org/dxf2opf/blob/main/src/diagnostics.ts), [opf2dxf](https://github.com/open-patterns-org/opf2dxf/blob/main/src/diagnostics.ts)), and `usage`, `unusable-input` and `invalid-document`.
- **It never prompts**, and reads standard input only when told to with `-`.

For a coding agent, put this in the `AGENTS.md` or `CLAUDE.md` of your project:

```markdown
Garment patterns are OPF documents (`*.opf.json`, specification: https://open-patterns.org/llms.txt).
Use `npx @open-patterns/opf-cli` (`help <command>` shows options and examples):
- After every change to a document, run `verify <file>` and fix all errors.
- To see what is in a document, run `info <file>` instead of reading the file, which is large.
- For the exact structure and the vocabulary, run `schema` and `schema taxonomy`.
- To look at a pattern, draw it and view the image: `image <file> --base -o <file>.png`.
- Convert with `dxf2opf <file.dxf> -o <file.opf.json>` and `opf2dxf <file.opf.json> -o <file.dxf>`,
  and tell the user what the warnings say was lost or assumed.
- Write results to files with `-o`; documents and drawings are large.
```

## Images

`opf image` writes the drawing of `opf2svg` as an image, for programs that cannot show SVG:

```bash
opf image tee.opf.json --base -o tee.png
```

The format follows from the file name, or from `--format`. The longer side has 1600 pixels, unless you give a `--width`.

It needs [sharp](https://sharp.pixelplumbing.com/), which npm and npx install along where there is a binary for your system. Without it, all other commands still work. On Linux, labels are drawn in the included font [Inter](https://rsms.me/inter/) (Latin, Greek and Cyrillic), because containers often have no fonts; other scripts need a font on the system. Windows and macOS use the system's fonts.

## Exit codes

| Code | |
| --- | --- |
| 0 | Success |
| 1 | The input cannot be read or converted, or is not valid |
| 2 | Wrong usage |

`dxf2opf` and `opf2dxf` neither write nor accept an invalid document. `opf2svg` draws what it can of one, with a warning, because the drawing helps to find what is wrong.

## Versions

The major and minor version follow the OPF version: 0.5.x is for OPF 0.5. The patch number belongs to the package.

## Development

```bash
npm install
npm test          # builds, then runs the tests
```

The conversions are in the separate packages; this one only has the command line.

## License

[Apache 2.0](LICENSE). Copyright PixaScale GmbH. The font Inter in `fonts/` is under the [SIL Open Font License](fonts/LICENSE).

opf-cli is part of [Open Patterns](https://open-patterns.org/), with the [specification](https://github.com/open-patterns-org/open-pattern-format), [`@open-patterns/opf`](https://www.npmjs.com/package/@open-patterns/opf), [dxf2opf](https://github.com/open-patterns-org/dxf2opf), [opf2dxf](https://github.com/open-patterns-org/opf2dxf), [opf2svg](https://github.com/open-patterns-org/opf2svg) and [opf-react](https://github.com/open-patterns-org/opf-react).
