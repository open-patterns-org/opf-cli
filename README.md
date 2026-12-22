# opf-cli

**One command for open patterns.** `opf` verifies [Open Pattern Format (OPF)](https://open-patterns.org/) documents, converts them from and to DXF, and draws them as SVG. It reads files and streams, so the steps combine.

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
| `opf verify [file ...]` | Checks documents against the schema, the rules of the specification and the taxonomy | [@open-patterns/opf](https://github.com/open-patterns-org/open-pattern-format/tree/main/packages/opf) |
| `opf dxf2opf [file]` | Converts an ASTM/AAMA DXF pattern to OPF | [dxf2opf](https://github.com/open-patterns-org/dxf2opf) |
| `opf opf2dxf [file]` | Converts OPF to ASTM/AAMA DXF | [opf2dxf](https://github.com/open-patterns-org/opf2dxf) |
| `opf opf2svg [file]` | Draws OPF as SVG at true scale | [opf2svg](https://github.com/open-patterns-org/opf2svg) |

`opf <command> --help` lists the options. They are those of the separate tools, whose documentation explains the results.

## Files and streams

Without a file, or with `-`, a command reads standard input. Without `-o`, it writes to standard output. Messages go to standard error, so they never mix with the result:

```bash
cat tee.dxf | opf dxf2opf | opf opf2svg --base > tee.svg
```

In Windows PowerShell, use files and `-o` instead: before version 7.4, it re-encodes what it pipes or redirects, which can damage texts.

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

[Apache 2.0](LICENSE). Copyright PixaScale GmbH.

opf-cli is part of [Open Patterns](https://open-patterns.org/), with the [specification](https://github.com/open-patterns-org/open-pattern-format), [`@open-patterns/opf`](https://www.npmjs.com/package/@open-patterns/opf), [dxf2opf](https://github.com/open-patterns-org/dxf2opf), [opf2dxf](https://github.com/open-patterns-org/opf2dxf) and [opf2svg](https://github.com/open-patterns-org/opf2svg).
