// Checks the public API of the built library against its snapshots.
//
//   node scripts/check-public-api.mjs           compares; exits with 1 on any difference
//   node scripts/check-public-api.mjs --update  rewrites the snapshots
//
// The input is the build output, so the library has to be built first; the npm scripts do that.
// The entry points are read from the `exports` of the built `package.json`, so a new entry
// point is covered without a change to this file.
//
// Every entry point has two snapshots next to its entry file:
//
//   public-api.golden.ts  The exported names and their kinds. The unit tests read it to check
//                         the values the entry point exports at run time.
//   public-api.api.md     The declaration of every exported symbol as the build emits it,
//                         without comments. A removed method, a renamed input or a changed
//                         parameter type shows up here.
//
// Three rules are checked on the type declarations of the package as well. No snapshot can
// accept a violation of them:
//
//   1. The declarations compile, and a public declaration refers only to types an application
//      can name: types of other packages and types an entry point exports.
//   2. A declaration file that no entry point reaches is empty.
//   3. A declaration file that an entry point reaches declares nothing but exported symbols.
//
// Rules 2 and 3 keep internals out of the package. Whatever is not public is marked
// `@internal`, which removes it from the declarations (`stripInternal`).

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT = 'projects/components';

/** Forward slashes on every platform, as TypeScript writes file names. */
const normalize = (path) => path.replace(/\\/g, '/');
const fromRoot = (path) => normalize(relative(root, path));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
/** Line endings of a checkout must not matter. */
const readText = (path) => (existsSync(path) ? readFileSync(path, 'utf8').replace(/\r\n/g, '\n') : null);
/** Orders by code unit, which does not depend on the locale of the machine. */
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const by = (key) => (a, b) => compare(key(a), key(b));

// ---------------------------------------------------------------- the built package

const dist = resolve(root, PROJECT, readJson(join(root, PROJECT, 'ng-package.json')).dest);
const distPrefix = `${normalize(dist)}/`;
const inPackage = (fileName) => normalize(fileName).startsWith(distPrefix);

if (!existsSync(join(dist, 'package.json'))) {
  console.error(`${fromRoot(dist)} does not exist. Build the library first: npm run build`);
  process.exit(1);
}

/** Every entry point of the built package, with the places of its snapshots. */
function findEntryPoints() {
  const manifest = readJson(join(dist, 'package.json'));
  return Object.entries(manifest.exports ?? {})
    .filter(([, target]) => typeof target?.types === 'string')
    .map(([subpath, target]) => {
      const path = subpath === '.' ? '' : subpath.replace(/^\.\//, '');
      // The folder of an entry point in the sources mirrors its path in the package.
      const folder = join(root, PROJECT, path);
      const entryFile = join(folder, readJson(join(folder, 'ng-package.json')).lib.entryFile);
      const stem = join(dirname(entryFile), basename(entryFile, '.ts'));
      return {
        name: path ? `${manifest.name}/${path}` : manifest.name,
        types: normalize(join(dist, target.types)),
        constant: `${path ? path.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase() : 'MAIN'}_PUBLIC_API`,
        namesFile: `${stem}.golden.ts`,
        signaturesFile: `${stem}.api.md`,
      };
    })
    .sort(by((entryPoint) => entryPoint.name));
}

/** Every file below a folder, in an order that does not depend on the file system. */
function listFiles(folder) {
  return readdirSync(folder, { withFileTypes: true })
    .sort(by((entry) => entry.name))
    .flatMap((entry) => {
      const path = join(folder, entry.name);
      return entry.isDirectory() ? listFiles(path) : [normalize(path)];
    });
}

// ---------------------------------------------------------------- reading the declarations

const entryPoints = findEntryPoints();
const program = ts.createProgram(
  entryPoints.map((entryPoint) => entryPoint.types),
  {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noEmit: true,
    // Declaration files are what is being checked here. Only the files of the package are
    // asked for diagnostics, so other packages are not checked.
    skipLibCheck: false,
    // No ambient types: the declarations must stand without those of the test tools.
    types: [],
    // One entry point can name another by its package name. In an application that resolves
    // through `node_modules`; here the package is in the build folder.
    paths: Object.fromEntries(entryPoints.map((entryPoint) => [entryPoint.name, [entryPoint.types]])),
  },
);
const checker = program.getTypeChecker();
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });

/** The top-level statement a declaration belongs to. */
function statementOf(node) {
  let statement = node;
  while (statement.parent && !ts.isSourceFile(statement.parent)) {
    statement = statement.parent;
  }
  return statement;
}

/** Whether a declaration is one of the top-level declarations of its file. */
function isTopLevel(declaration) {
  if (ts.isSourceFile(declaration)) {
    return false;
  }
  const statement = statementOf(declaration);
  return (
    declaration === statement ||
    (ts.isVariableDeclaration(declaration) && declaration.parent.parent === statement)
  );
}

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

const VALUE_KINDS = new Set(['class', 'function', 'enum', 'const']);

/** The symbol an identifier stands for, with re-exports and imports followed to their end. */
function targetOf(symbol) {
  return symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

/** The exports of an entry point: name, kind, the declarations and the symbol behind them. */
function exportsOf(entryPoint) {
  const source = program.getSourceFile(entryPoint.types);
  const module = source && checker.getSymbolAtLocation(source);
  if (!module) {
    throw new Error(`Cannot read the exports of ${fromRoot(entryPoint.types)}.`);
  }
  return checker
    .getExportsOfModule(module)
    .map((symbol) => {
      const target = targetOf(symbol);
      const kind = kindOf(target);
      const statements = [...new Set((target.declarations ?? []).map(statementOf))].sort(
        (a, b) =>
          compare(a.getSourceFile().fileName, b.getSourceFile().fileName) || a.getStart() - b.getStart(),
      );
      const notes = [];
      if (target.getName() !== symbol.getName()) {
        notes.push(`declared as ${target.getName()}`);
      }
      // A class exported as a type only cannot be injected, extended or called any more.
      if (VALUE_KINDS.has(kind) && (symbol.declarations ?? []).some(ts.isTypeOnlyExportDeclaration)) {
        notes.push('type-only export');
      }
      return {
        name: symbol.getName(),
        kind,
        target,
        statements,
        title: notes.length ? `${symbol.getName()} (${notes.join(', ')})` : symbol.getName(),
        text: statements
          .map((statement) => printer.printNode(ts.EmitHint.Unspecified, statement, statement.getSourceFile()))
          .join('\n'),
      };
    })
    .sort(by((entry) => entry.name));
}

const api = entryPoints.map((entryPoint) => ({ entryPoint, exports: exportsOf(entryPoint) }));
const publicSymbols = new Set(api.flatMap(({ exports }) => exports.map((entry) => entry.target)));

// ---------------------------------------------------------------- rules on the declarations

const violations = [];

/** Rule 1, first half: the declarations of the package compile. */
function checkDiagnostics() {
  const files = program
    .getSourceFiles()
    .filter((file) => inPackage(file.fileName))
    .sort(by((file) => file.fileName));
  for (const file of files) {
    const diagnostics = [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)];
    for (const diagnostic of diagnostics.sort((a, b) => (a.start ?? 0) - (b.start ?? 0))) {
      const { line, character } = file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
      violations.push(`${fromRoot(file.fileName)}:${line + 1}:${character + 1} TS${diagnostic.code}: ${message}`);
    }
  }
}

/** Rule 1, second half: a public declaration names no type of the package that is not exported. */
function checkReferences() {
  for (const { entryPoint, exports } of api) {
    for (const entry of exports) {
      const reported = new Set();
      const visit = (node) => {
        if (ts.isIdentifier(node)) {
          const symbol = targetOf(checker.getSymbolAtLocation(node));
          const hidden =
            symbol &&
            !publicSymbols.has(symbol) &&
            (symbol.declarations ?? []).some(
              (declaration) => inPackage(declaration.getSourceFile().fileName) && isTopLevel(declaration),
            );
          if (hidden && !reported.has(symbol)) {
            reported.add(symbol);
            const where = fromRoot(symbol.declarations[0].getSourceFile().fileName);
            violations.push(
              `${entryPoint.name}: ${entry.name} refers to ${symbol.getName()} (${where}), which no entry point exports`,
            );
          }
        }
        ts.forEachChild(node, visit);
      };
      entry.statements.forEach(visit);
    }
  }
}

/** The names a top-level statement declares. Imports and re-exports declare nothing. */
function declaredNames(statement) {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.map((declaration) => declaration.name);
  }
  const declares =
    ts.isClassDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isFunctionDeclaration(statement) ||
    ts.isEnumDeclaration(statement) ||
    ts.isModuleDeclaration(statement);
  return declares && statement.name ? [statement.name] : [];
}

/** `export {};`, which is all that is left of a file whose content is internal. */
function isEmptyExport(statement) {
  return (
    ts.isExportDeclaration(statement) &&
    !statement.moduleSpecifier &&
    !!statement.exportClause &&
    ts.isNamedExports(statement.exportClause) &&
    statement.exportClause.elements.length === 0
  );
}

/** Rules 2 and 3: nothing but the public symbols is declared anywhere in the package. */
function checkDeclarationFiles() {
  const reached = new Set(program.getSourceFiles().map((file) => normalize(file.fileName)));
  const files = listFiles(dist).filter((path) => path.endsWith('.d.ts'));
  for (const path of files) {
    if (!reached.has(path)) {
      const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true);
      const rest = source.statements.filter((statement) => !isEmptyExport(statement));
      if (rest.length) {
        const names = rest.flatMap(declaredNames).map((name) => name.getText());
        violations.push(
          `${fromRoot(path)}: no entry point reaches this file, but it is not empty` +
            (names.length ? ` (declares ${names.join(', ')})` : ''),
        );
      }
      continue;
    }
    for (const statement of program.getSourceFile(path).statements) {
      for (const name of declaredNames(statement)) {
        const symbol = checker.getSymbolAtLocation(name);
        if (!symbol || !publicSymbols.has(symbol)) {
          violations.push(`${fromRoot(path)}: declares ${name.getText()}, which no entry point exports`);
        }
      }
    }
  }
  return files.length;
}

checkDiagnostics();
checkReferences();
const declarationFiles = checkDeclarationFiles();

// ---------------------------------------------------------------- snapshots

function renderNames(entryPoint, exports) {
  return [
    '/**',
    ` * Snapshot of the public API of \`${entryPoint.name}\`: every exported symbol and its kind.`,
    ' *',
    ' * `npm test` fails when the entry point exports a symbol that is missing here, or stops',
    ' * exporting one that is listed. The declarations of the symbols have a snapshot of their own,',
    ` * \`${basename(entryPoint.signaturesFile)}\`. After a deliberate change run \`npm run api:update\`.`,
    ' */',
    `export const ${entryPoint.constant}: readonly string[] = [`,
    ...exports.map((entry) => `  '${entry.kind} ${entry.name}',`),
    '];',
    '',
  ].join('\n');
}

function renderSignatures(entryPoint, exports) {
  return [
    `# Public API of \`${entryPoint.name}\``,
    '',
    'The declaration of every exported symbol, as the build emits it and without comments.',
    'Generated by `npm run api:update`: do not edit. `npm test` fails when the built declarations',
    'differ from this file.',
    '',
    '```ts',
    exports.map((entry) => `// ${entry.title}\n${entry.text}`).join('\n\n'),
    '```',
    '',
  ].join('\n');
}

function readNames(text) {
  return [...(text ?? '').matchAll(/^\s*'([a-z]+ [A-Za-z0-9_$]+)',$/gm)].map((match) => match[1]);
}

/** The blocks of a signature snapshot by title. Declarations carry no comments, so a line comment starts a block. */
function readSignatures(text) {
  const blocks = new Map();
  const body = /```ts\n([\s\S]*?)\n```/.exec(text ?? '')?.[1] ?? '';
  let title = null;
  for (const line of body.split('\n')) {
    if (line.startsWith('// ')) {
      title = line.slice(3);
      blocks.set(title, []);
    } else if (title !== null) {
      blocks.get(title).push(line);
    }
  }
  return new Map([...blocks].map(([key, lines]) => [key, lines.join('\n').trimEnd()]));
}

/** The lines that differ between two texts, as `-` (snapshot) and `+` (build). */
function lineDiff(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  const common = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const lines = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) {
      lines.push(`      - ${a[i++].trim()}`);
    } else {
      lines.push(`      + ${b[j++].trim()}`);
    }
  }
  return lines;
}

const update = process.argv.includes('--update');
let differs = false;

for (const { entryPoint, exports } of api) {
  const names = renderNames(entryPoint, exports);
  const signatures = renderSignatures(entryPoint, exports);
  const count = `${exports.length} symbol${exports.length === 1 ? '' : 's'}`;

  if (update) {
    for (const [path, text] of [
      [entryPoint.namesFile, names],
      [entryPoint.signaturesFile, signatures],
    ]) {
      if (readText(path) !== text) {
        writeFileSync(path, text);
        console.log(`${entryPoint.name}: wrote ${fromRoot(path)}`);
      }
    }
    console.log(`${entryPoint.name}: ${count} in the snapshots`);
    continue;
  }

  const problems = [];
  const expectedNames = readNames(readText(entryPoint.namesFile));
  const actualNames = exports.map((entry) => `${entry.kind} ${entry.name}`);
  const nameChanges = [
    ...actualNames.filter((line) => !expectedNames.includes(line)).map((line) => `    + ${line}`),
    ...expectedNames.filter((line) => !actualNames.includes(line)).map((line) => `    - ${line}`),
  ];
  if (nameChanges.length) {
    problems.push(`  ${fromRoot(entryPoint.namesFile)}`, ...nameChanges);
  } else if (readText(entryPoint.namesFile) !== names) {
    problems.push(`  ${fromRoot(entryPoint.namesFile)}`, '    is not in the generated form');
  }

  const expected = readSignatures(readText(entryPoint.signaturesFile));
  const actual = new Map(exports.map((entry) => [entry.title, entry.text]));
  const signatureChanges = [];
  for (const title of [...new Set([...expected.keys(), ...actual.keys()])].sort(compare)) {
    if (!expected.has(title)) {
      signatureChanges.push(`    + ${title}`);
    } else if (!actual.has(title)) {
      signatureChanges.push(`    - ${title}`);
    } else if (expected.get(title) !== actual.get(title)) {
      signatureChanges.push(`    ~ ${title}`, ...lineDiff(expected.get(title), actual.get(title)));
    }
  }
  if (signatureChanges.length) {
    problems.push(`  ${fromRoot(entryPoint.signaturesFile)}`, ...signatureChanges);
  } else if (readText(entryPoint.signaturesFile) !== signatures) {
    problems.push(`  ${fromRoot(entryPoint.signaturesFile)}`, '    is not in the generated form');
  }

  if (problems.length) {
    differs = true;
    console.error(`${entryPoint.name}: the public API differs from its snapshots`);
    problems.forEach((line) => console.error(line));
  } else {
    console.log(`${entryPoint.name}: ${count} ${exports.length === 1 ? 'matches' : 'match'} the snapshots`);
  }
}

if (violations.length) {
  console.error('The type declarations of the package break a rule (see the top of this script):');
  violations.forEach((line) => console.error(`  ${line}`));
} else {
  console.log(
    `Type declarations: ${declarationFiles} files of ${entryPoints.length} entry points compile and declare public symbols only`,
  );
}
if (differs) {
  console.error('Run `npm run api:update` if the change is intended, and review the difference.');
}
if (differs || violations.length) {
  process.exit(1);
}
