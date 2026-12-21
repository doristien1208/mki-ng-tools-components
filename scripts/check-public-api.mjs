// Compares the symbols exported by each library entry point with its snapshot.
//
//   node scripts/check-public-api.mjs           fails when an entry point exports more or less
//   node scripts/check-public-api.mjs --update  rewrites the snapshots
//
// The snapshot is a TypeScript module next to the entry point, so the unit tests can read the
// same list. Types are listed as well as values: they are part of the API, but only the
// compiler can see them.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const ENTRY_POINTS = [
  {
    name: '@mki-ng/components/window',
    entry: 'projects/components/window/public-api.ts',
    snapshot: 'projects/components/window/public-api.golden.ts',
    constant: 'WINDOW_PUBLIC_API',
  },
  {
    name: '@mki-ng/components/tree',
    entry: 'projects/components/tree/public-api.ts',
    snapshot: 'projects/components/tree/public-api.golden.ts',
    constant: 'TREE_PUBLIC_API',
  },
  {
    name: '@mki-ng/components/tree/dialogs',
    entry: 'projects/components/tree/dialogs/public-api.ts',
    snapshot: 'projects/components/tree/dialogs/public-api.golden.ts',
    constant: 'TREE_DIALOGS_PUBLIC_API',
  },
];

function kindOf(symbol) {
  const flags = symbol.flags;
  if (flags & ts.SymbolFlags.Class) return 'class';
  if (flags & ts.SymbolFlags.Function) return 'function';
  if (flags & ts.SymbolFlags.Enum) return 'enum';
  if (flags & ts.SymbolFlags.Variable) return 'const';
  if (flags & ts.SymbolFlags.Interface) return 'interface';
  if (flags & ts.SymbolFlags.TypeAlias) return 'type';
  return 'other';
}

function exportsOf(entry) {
  const configPath = join(root, 'tsconfig.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const file = join(root, entry);
  const program = ts.createProgram([file], { ...parsed.options, noEmit: true });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  const module = source && checker.getSymbolAtLocation(source);
  if (!module) {
    throw new Error(`Cannot read the exports of ${entry}.`);
  }
  return checker
    .getExportsOfModule(module)
    .map((symbol) => {
      const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      return `${kindOf(target)} ${symbol.getName()}`;
    })
    .sort((a, b) => {
      const [nameA, nameB] = [a.split(' ')[1], b.split(' ')[1]];
      return nameA < nameB ? -1 : nameA > nameB ? 1 : 0;
    });
}

function render(entryPoint, list) {
  return [
    '/**',
    ` * Snapshot of the public API of \`${entryPoint.name}\`: every exported symbol and its kind.`,
    ' *',
    ' * `npm test` fails when the entry point exports a symbol that is missing here, or stops',
    ' * exporting one that is listed. After a deliberate change run `npm run api:update`.',
    ' */',
    `export const ${entryPoint.constant}: readonly string[] = [`,
    ...list.map((line) => `  '${line}',`),
    '];',
    '',
  ].join('\n');
}

function readSnapshot(path) {
  try {
    return [...readFileSync(path, 'utf8').matchAll(/^\s*'([a-z]+ [A-Za-z0-9_$]+)',$/gm)].map(
      (match) => match[1],
    );
  } catch {
    return [];
  }
}

const update = process.argv.includes('--update');
let failed = false;

for (const entryPoint of ENTRY_POINTS) {
  const actual = exportsOf(entryPoint.entry);
  const path = join(root, entryPoint.snapshot);
  if (update) {
    writeFileSync(path, render(entryPoint, actual));
    console.log(`${entryPoint.name}: ${actual.length} symbols written to ${relative(root, path)}`);
    continue;
  }
  const expected = readSnapshot(path);
  const added = actual.filter((line) => !expected.includes(line));
  const removed = expected.filter((line) => !actual.includes(line));
  if (added.length || removed.length) {
    failed = true;
    console.error(`${entryPoint.name}: the public API differs from ${relative(root, path)}`);
    for (const line of added) console.error(`  + ${line}`);
    for (const line of removed) console.error(`  - ${line}`);
  } else {
    console.log(`${entryPoint.name}: ${actual.length} symbols match the snapshot`);
  }
}

if (failed) {
  console.error('Run `npm run api:update` if the change is intended.');
  process.exit(1);
}
