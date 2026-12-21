import { MKI_TREE_DEFAULT_LABELS } from './labels';
import {
  MkiTreeNameResult,
  TreeNameRequest,
  TreeNameSettings,
  appendSequence,
  nameForbiddenCharacters,
  nameMaxLength,
  nameRequired,
  rejectDuplicate,
  resolveTreeName,
} from './naming';

const SETTINGS: TreeNameSettings = {
  validators: [nameRequired(), nameForbiddenCharacters(), nameMaxLength()],
  comparison: 'case-insensitive',
  duplicate: { create: appendSequence(), rename: rejectDuplicate() },
  defaultName: 'New folder',
  labels: MKI_TREE_DEFAULT_LABELS,
};

function resolve(
  request: Partial<TreeNameRequest> & { name: string },
  settings: Partial<TreeNameSettings> = {},
): MkiTreeNameResult {
  return resolveTreeName({ mode: 'create', siblings: [], ...request }, { ...SETTINGS, ...settings });
}

describe('folder names (no rendering)', () => {
  it('T-63: a blank name is refused when renaming', () => {
    expect(resolve({ mode: 'rename', name: '   ', currentName: 'Old' })).toEqual({
      status: 'invalid',
      name: '',
      error: 'Enter a name.',
    });
  });

  it('T-63: characters that file systems forbid are refused, control characters included', () => {
    for (const character of ['\\', '/', ':', '*', '?', '"', '<', '>', '|', '\u0000', '\u001f', '\u007f']) {
      const result = resolve({ name: `a${character}b` });
      expect(result.status).withContext(JSON.stringify(character)).toBe('invalid');
    }
    expect(resolve({ name: 'a/b' })).toEqual(
      jasmine.objectContaining({ error: 'A name cannot contain any of these characters: \\ / : * ? " < > |' }),
    );
    expect(resolve({ name: 'Plans (2026) & notes.v2' }).status).toBe('ok');
  });

  it('T-63: a name longer than the limit is refused; the limit counts characters, not code units', () => {
    expect(resolve({ name: 'x'.repeat(255) }).status).toBe('ok');
    expect(resolve({ name: 'x'.repeat(256) })).toEqual(
      jasmine.objectContaining({ status: 'invalid', error: 'A name cannot be longer than 255 characters.' }),
    );
    expect(resolve({ name: '😀'.repeat(255) }).status).toBe('ok');
  });

  it('T-63: validators are replaceable and run in order', () => {
    const calls: string[] = [];
    const result = resolve(
      { name: 'draft', siblings: ['Other'] },
      {
        validators: [
          (name, context) => {
            calls.push(`first:${name}:${context.mode}:${context.siblings.join()}`);
            return null;
          },
          (name) => (name.startsWith('draft') ? 'No drafts.' : null),
          () => {
            calls.push('never reached');
            return null;
          },
        ],
      },
    );

    expect(result).toEqual({ status: 'invalid', name: 'draft', error: 'No drafts.' });
    expect(calls).toEqual(['first:draft:create:Other']);
  });

  it('T-63: the built-in validators take their own limits', () => {
    const settings = { validators: [nameForbiddenCharacters('#'), nameMaxLength(5)] };

    expect(resolve({ name: 'a/b' }, settings).status).toBe('ok');
    expect(resolve({ name: 'a#b' }, settings).status).toBe('invalid');
    expect(resolve({ name: 'abcdef' }, settings).status).toBe('invalid');
  });

  it('T-64: leading and trailing spaces are removed before the name is used', () => {
    expect(resolve({ name: '  Reports \t' })).toEqual({ status: 'ok', name: 'Reports' });
    expect(resolve({ name: ' Reports ', siblings: ['reports'], mode: 'rename', currentName: 'Old' }).status).toBe(
      'invalid',
    );
  });

  it('T-65: creating without a name uses the default name', () => {
    expect(resolve({ name: '' })).toEqual({ status: 'ok', name: 'New folder' });
    expect(resolve({ name: '   ' }, { defaultName: 'Untitled' })).toEqual({ status: 'ok', name: 'Untitled' });
  });

  it('T-66: duplicates among siblings are checked when creating and when renaming', () => {
    expect(resolve({ name: 'Reports', siblings: ['Reports'] })).toEqual({ status: 'ok', name: 'Reports (2)' });
    expect(resolve({ mode: 'rename', name: 'Reports', currentName: 'Old', siblings: ['Reports'] })).toEqual({
      status: 'invalid',
      name: 'Reports',
      error: '"Reports" already exists here.',
    });
  });

  it('T-66: the comparison ignores case by default and can be set', () => {
    const request = { mode: 'rename' as const, name: 'REPORTS', currentName: 'Old', siblings: ['Reports'] };

    expect(resolve(request).status).toBe('invalid');
    expect(resolve(request, { comparison: 'case-sensitive' })).toEqual({ status: 'ok', name: 'REPORTS' });
    expect(
      resolve(
        { ...request, name: 'Re ports' },
        { comparison: (a, b) => a.replaceAll(' ', '') === b.replaceAll(' ', '') },
      ).status,
    ).toBe('invalid');
  });

  it('T-67: by default creating adds a sequence number and renaming treats a duplicate as an error', () => {
    const siblings = ['New folder', 'New folder (2)', 'new folder (4)'];

    // The lowest free number is used, and the comparison applies to the candidates too.
    expect(resolve({ name: '', siblings })).toEqual({ status: 'ok', name: 'New folder (3)' });
    expect(resolve({ mode: 'rename', name: 'New folder', currentName: 'Old', siblings }).status).toBe('invalid');
  });

  it('T-67: the duplicate strategy can be replaced, per case', () => {
    const settings = {
      duplicate: {
        create: rejectDuplicate(),
        rename: appendSequence({ format: (name: string, sequence: number) => `${name}-${sequence}`, start: 1 }),
      },
    };

    expect(resolve({ name: 'A', siblings: ['A'] }, settings).status).toBe('invalid');
    expect(resolve({ mode: 'rename', name: 'A', currentName: 'Old', siblings: ['A', 'A-1'] }, settings)).toEqual({
      status: 'ok',
      name: 'A-2',
    });
  });

  it('T-67: a name made unique still has to pass the validators', () => {
    const result = resolve({ name: 'x'.repeat(255), siblings: ['x'.repeat(255)] });

    expect(result).toEqual(jasmine.objectContaining({ status: 'invalid', name: `${'x'.repeat(255)} (2)` }));
  });

  it('T-67: a custom strategy sees the name, the siblings and a way to test candidates', () => {
    const result = resolve(
      { name: 'A', siblings: ['a', 'A copy'] },
      {
        duplicate: {
          ...SETTINGS.duplicate,
          create: (context) => {
            expect(Object.isFrozen(context)).toBeTrue();
            expect(context.isTaken('A COPY')).toBeTrue();
            return { name: `${context.name} copy 2` };
          },
        },
      },
    );

    expect(result).toEqual({ status: 'ok', name: 'A copy 2' });
  });

  it('T-68: renaming to the current name changes nothing', () => {
    expect(resolve({ mode: 'rename', name: ' Reports ', currentName: 'Reports', siblings: ['Other'] })).toEqual({
      status: 'unchanged',
      name: 'Reports',
    });
    // Changing only the case is a change, and the folder is not its own duplicate.
    expect(resolve({ mode: 'rename', name: 'reports', currentName: 'Reports', siblings: ['Other'] })).toEqual({
      status: 'ok',
      name: 'reports',
    });
  });
});
