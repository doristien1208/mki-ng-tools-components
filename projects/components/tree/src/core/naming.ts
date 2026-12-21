import { MkiTreeLabels } from './labels';

/** What a name validator gets to see. The context is frozen. */
export interface MkiTreeNameContext {
  /** Whether a new folder is being named or an existing one renamed. */
  readonly mode: 'create' | 'rename';
  /** Names of the sibling folders. While renaming, the folder itself is not among them. */
  readonly siblings: readonly string[];
  readonly labels: MkiTreeLabels;
}

/** Returns the reason a name is not acceptable, or `null` when it is fine. */
export type MkiTreeNameValidator = (name: string, context: MkiTreeNameContext) => string | null;

/** How two names are compared when looking for duplicates among siblings. */
export type MkiTreeNameComparison =
  | 'case-insensitive'
  | 'case-sensitive'
  | ((a: string, b: string) => boolean);

/** What a duplicate strategy gets to see. The context is frozen. */
export interface MkiTreeDuplicateContext {
  /** The name that is taken already. */
  readonly name: string;
  readonly mode: 'create' | 'rename';
  readonly siblings: readonly string[];
  /** Whether a sibling has this name, using the configured comparison. */
  readonly isTaken: (candidate: string) => boolean;
  readonly labels: MkiTreeLabels;
}

/** The name to use instead, or the reason the name is refused. */
export type MkiTreeDuplicateResult = { readonly name: string } | { readonly error: string };

/** Decides what happens when a sibling folder has the name already. */
export type MkiTreeDuplicateStrategy = (context: MkiTreeDuplicateContext) => MkiTreeDuplicateResult;

/** One strategy for both cases, or one for each. Cases left out keep their inherited strategy. */
export type MkiTreeDuplicateSetting =
  | MkiTreeDuplicateStrategy
  | { readonly create?: MkiTreeDuplicateStrategy; readonly rename?: MkiTreeDuplicateStrategy };

/** Outcome of checking or submitting a name. */
export type MkiTreeNameResult =
  /** The name is fine. `name` is the name to use: trimmed, defaulted and made unique. */
  | { readonly status: 'ok'; readonly name: string }
  /** Renaming to the name the folder has already. Nothing happens. */
  | { readonly status: 'unchanged'; readonly name: string }
  | { readonly status: 'invalid'; readonly name: string; readonly error: string };

/** Refuses a blank name. */
export function nameRequired(): MkiTreeNameValidator {
  return (name, { labels }) => (name.trim() ? null : labels.nameRequired);
}

/** Characters that at least one common file system refuses in a file name. */
const FORBIDDEN_CHARACTERS = '\\/:*?"<>|';

/**
 * Refuses names that contain one of the given characters, or a control character. The default
 * set is what Windows refuses, which also covers macOS and Linux: `\ / : * ? " < > |`.
 */
export function nameForbiddenCharacters(characters: string = FORBIDDEN_CHARACTERS): MkiTreeNameValidator {
  const forbidden = new Set(characters);
  const listed = [...forbidden].join(' ');
  return (name, { labels }) => {
    for (const character of name) {
      const code = character.codePointAt(0) ?? 0;
      if (forbidden.has(character) || code < 0x20 || code === 0x7f) {
        return labels.nameForbidden(listed);
      }
    }
    return null;
  };
}

/** Refuses names longer than `max` characters. The default is 255. */
export function nameMaxLength(max = 255): MkiTreeNameValidator {
  return (name, { labels }) => ([...name].length > max ? labels.nameTooLong(max) : null);
}

export interface MkiAppendSequenceOptions {
  /** Builds the name for a sequence number. Default: `Name (2)`. */
  readonly format?: (name: string, sequence: number) => string;
  /** The first sequence number. Default `2`. */
  readonly start?: number;
}

/** Makes a duplicate name unique by adding the lowest free sequence number: `Name (2)`. */
export function appendSequence(options: MkiAppendSequenceOptions = {}): MkiTreeDuplicateStrategy {
  const format = options.format ?? ((name: string, sequence: number) => `${name} (${sequence})`);
  const start = options.start ?? 2;
  return ({ name, siblings, isTaken }) => {
    // One of the first `siblings + 1` candidates is free for sure.
    for (let sequence = start; sequence <= start + siblings.length; sequence++) {
      const candidate = format(name, sequence);
      if (!isTaken(candidate)) {
        return { name: candidate };
      }
    }
    return { name: format(name, start + siblings.length + 1) };
  };
}

/** Treats a duplicate name as a validation error. */
export function rejectDuplicate(): MkiTreeDuplicateStrategy {
  return ({ name, labels }) => ({ error: labels.nameDuplicate(name) });
}

/** @internal Everything that decides whether a name is acceptable. */
export interface TreeNameSettings {
  readonly validators: readonly MkiTreeNameValidator[];
  readonly comparison: MkiTreeNameComparison;
  readonly duplicate: {
    readonly create: MkiTreeDuplicateStrategy;
    readonly rename: MkiTreeDuplicateStrategy;
  };
  readonly defaultName: string;
  readonly labels: MkiTreeLabels;
}

/** @internal */
export interface TreeNameRequest {
  readonly mode: 'create' | 'rename';
  /** The text as typed. */
  readonly name: string;
  /** Renaming: the name the folder has now. */
  readonly currentName?: string;
  readonly siblings: readonly string[];
}

function comparer(comparison: MkiTreeNameComparison): (a: string, b: string) => boolean {
  if (typeof comparison === 'function') {
    return comparison;
  }
  return comparison === 'case-sensitive'
    ? (a, b) => a === b
    : (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
}

/**
 * @internal
 * Turns the text a user typed into the name to use, or into the reason it is refused: trims
 * it, falls back to the default name when creating without a name, runs the validators, and
 * hands duplicates among the siblings to the duplicate strategy.
 */
export function resolveTreeName(request: TreeNameRequest, settings: TreeNameSettings): MkiTreeNameResult {
  const { mode } = request;
  const siblings = Object.freeze([...request.siblings]);
  let name = request.name.trim();
  if (mode === 'create' && !name) {
    name = settings.defaultName;
  }
  if (mode === 'rename' && name === request.currentName) {
    return { status: 'unchanged', name };
  }

  const context: MkiTreeNameContext = Object.freeze({ mode, siblings, labels: settings.labels });
  const validate = (candidate: string): string | null => {
    for (const validator of settings.validators) {
      const error = validator(candidate, context);
      if (error) {
        return error;
      }
    }
    return null;
  };

  let error = validate(name);
  if (error) {
    return { status: 'invalid', name, error };
  }

  const same = comparer(settings.comparison);
  const isTaken = (candidate: string): boolean => siblings.some((sibling) => same(sibling, candidate));
  if (isTaken(name)) {
    const decision = settings.duplicate[mode](
      Object.freeze({ name, mode, siblings, isTaken, labels: settings.labels }),
    );
    if ('error' in decision) {
      return { status: 'invalid', name, error: decision.error };
    }
    name = decision.name;
    // The strategy may have produced a name that breaks a rule, for example the length limit.
    error = validate(name);
    if (error) {
      return { status: 'invalid', name, error };
    }
  }
  return { status: 'ok', name };
}
