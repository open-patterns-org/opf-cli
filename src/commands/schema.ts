import { OPF_VERSION, schemas } from '@open-patterns/opf/schema';
import { taxonomies, TAXONOMY_VERSION } from '@open-patterns/opf/taxonomy';
import { parse, UsageError, write, type Command } from '../command.js';

const sources = new Map<string, { current: string; versions: Map<string, unknown> }>([
  ['opf', { current: OPF_VERSION, versions: new Map(Object.entries(schemas)) }],
  ['taxonomy', { current: TAXONOMY_VERSION, versions: new Map(Object.entries(taxonomies)) }],
]);

const versions = (name: string) => [...sources.get(name)!.versions.keys()].join(', ');

export const schema: Command = {
  summary: 'Print the JSON Schema of OPF, or the taxonomy, without network access',
  usage: `Usage: opf schema [opf | taxonomy] [options]

Prints the JSON Schema of OPF documents (opf, the default), or the vocabulary of piece and garment
classifications (taxonomy), as JSON.

Options:
      --version <version>  Version to print, in place of the current one
                           opf: ${versions('opf')}; taxonomy: ${versions('taxonomy')}
  -o, --output <file>      Write to a file instead of standard output
      --json               Write messages as JSON, one object per line

Examples:
  opf schema -o opf.schema.json
  opf schema taxonomy
`,
  async run(args) {
    const { values, positionals } = parse(args, {
      version: { type: 'string' },
      output: { type: 'string', short: 'o' },
      json: { type: 'boolean' },
    });
    if (positionals.length > 1) throw new UsageError('expected one of opf, taxonomy');
    const [name = 'opf'] = positionals;
    const source = sources.get(name);
    if (!source) throw new UsageError(`unknown schema "${name}"; available: ${[...sources.keys()].join(', ')}`);
    const version = values.version ?? source.current;
    const content = source.versions.get(version);
    if (!content) throw new UsageError(`unknown version "${version}" of ${name}; available: ${versions(name)}`);
    write(values.output, JSON.stringify(content, null, 2) + '\n');
    return 0;
  },
};
