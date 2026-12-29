import { ApplicationRef, Component, EnvironmentProviders, Provider, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  MkiTree,
  MkiTreeAction,
  MkiTreeFolder,
  provideMkiTreeConfig,
} from '@mki-ng/components/tree';

import { MkiTreeDialogs } from './tree-dialogs';

function sample(): MkiTreeFolder[] {
  return [
    {
      id: 'docs',
      name: 'Docs',
      folders: [
        { id: 'guides', name: 'Guides' },
        { id: 'specs', name: 'Specs' },
      ],
    },
    { id: 'media', name: 'Media' },
  ];
}

const ACTIONS: MkiTreeAction[] = [
  { key: 'add', label: 'New subfolder', intent: 'create' },
  { key: 'rename', label: 'Rename', intent: 'rename' },
];

@Component({
  imports: [MkiTree, MkiTreeDialogs],
  template: `
    <div [attr.data-mki-theme]="theme()">
      <mki-tree
        mkiTreeDialogs
        [nodes]="nodes()"
        [actions]="actions"
        [readonly]="readonly()"
        (createRequest)="events.push(['createRequest', $event])"
        (renameRequest)="events.push(['renameRequest', $event])"
        (folderCreate)="events.push(['folderCreate', $event])"
        (folderRename)="events.push(['folderRename', $event])"
      />
    </div>
  `,
})
class DialogsHost {
  readonly tree = viewChild.required(MkiTree);
  readonly nodes = signal(sample());
  readonly readonly = signal(false);
  readonly theme = signal<string | null>(null);
  readonly actions = ACTIONS;
  readonly events: [string, { name?: string; parent?: { id: unknown } | null; node?: { id: unknown } }][] = [];

  of(name: string): { name?: string; parent?: { id: unknown } | null; node?: { id: unknown } }[] {
    return this.events.filter(([type]) => type === name).map(([, event]) => event);
  }
}

@Component({
  imports: [MkiTree],
  template: `<mki-tree [nodes]="nodes" [actions]="actions" (createRequest)="requests = requests + 1" />`,
})
class PlainHost {
  readonly tree = viewChild.required(MkiTree);
  readonly nodes = sample();
  readonly actions = ACTIONS;
  requests = 0;
}

describe('MkiTreeDialogs', () => {
  let fixture: ComponentFixture<DialogsHost>;
  let host: DialogsHost;

  function setup(providers: (Provider | EnvironmentProviders)[] = []): void {
    TestBed.configureTestingModule({ providers });
    fixture = TestBed.createComponent(DialogsHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Renders the tree and the dialog, which lives outside the fixture. */
  function render(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }

  const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('.mki-tree-dialog');
  const field = (): HTMLInputElement => dialog()!.querySelector<HTMLInputElement>('.mki-tree-dialog-input')!;
  const message = (): HTMLElement => dialog()!.querySelector<HTMLElement>('.mki-tree-dialog-message')!;
  const confirm = (): HTMLButtonElement =>
    dialog()!.querySelector<HTMLButtonElement>('.mki-tree-dialog-button[data-action="confirm"]')!;
  const text = (element: Element | null): string => (element?.textContent ?? '').trim();

  function type(value: string): void {
    field().value = value;
    field().dispatchEvent(new Event('input', { bubbles: true }));
    render();
  }

  function row(name: string): HTMLElement {
    return Array.from(fixture.nativeElement.querySelectorAll('.mki-tree-node') as NodeListOf<HTMLElement>).find(
      (candidate) => text(candidate.querySelector('.mki-tree-label')) === name,
    )!;
  }

  function choose(folder: string, key: string): void {
    row(folder).querySelector<HTMLElement>('.mki-tree-actions-button')!.click();
    render();
    document.querySelector<HTMLElement>(`.mki-tree-menu-item[data-key="${key}"]`)!.click();
    render();
  }

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((container) => (container.innerHTML = ''));
  });

  it('T-61: without the directive the tree only reports the intent and opens nothing', () => {
    const plain = TestBed.createComponent(PlainHost);
    plain.detectChanges();

    plain.componentInstance.tree().requestCreate('docs');
    plain.detectChanges();
    TestBed.inject(ApplicationRef).tick();

    expect(plain.componentInstance.requests).toBe(1);
    expect(document.querySelector('.mki-tree-dialog, [role="dialog"]')).toBeNull();
  });

  it('T-61: with the directive a create intent opens a dialog that asks for the name', () => {
    setup();

    choose('Docs', 'add');

    const container = document.querySelector('cdk-dialog-container')!;
    expect(container.getAttribute('role')).toBe('dialog');
    expect(container.getAttribute('aria-label')).toBe('New folder in Docs');
    expect(text(dialog()!.querySelector('.mki-tree-dialog-title'))).toBe('New folder in Docs');
    expect(dialog()!.getAttribute('data-mode')).toBe('create');
    expect(text(dialog()!.querySelector('.mki-tree-dialog-label'))).toBe('Name');
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());
    expect(text(confirm())).toBe('Create');
    // The application still hears about the intent.
    expect(host.of('createRequest').length).toBe(1);
  });

  it('T-61: confirming submits the name to the tree, which emits the checked name', () => {
    setup();
    choose('Docs', 'add');

    type('  Reports ');
    confirm().click();
    render();

    expect(dialog()).toBeNull();
    expect(host.of('folderCreate').length).toBe(1);
    expect(host.of('folderCreate')[0].name).toBe('Reports');
    expect(host.of('folderCreate')[0].parent!.id).toBe('docs');
  });

  it('T-61: a rename intent opens the dialog with the current name selected', () => {
    setup();

    choose('Specs', 'rename');

    expect(dialog()!.getAttribute('data-mode')).toBe('rename');
    expect(text(dialog()!.querySelector('.mki-tree-dialog-title'))).toBe('Rename Specs');
    expect(field().value).toBe('Specs');
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 5]);
    expect(text(confirm())).toBe('Rename');

    type('Reference');
    confirm().click();
    render();

    expect(host.of('folderRename').length).toBe(1);
    expect(host.of('folderRename')[0].name).toBe('Reference');
    expect(host.of('folderRename')[0].node!.id).toBe('specs');
  });

  it('T-61: creating at the top level works from the tree API', () => {
    setup();

    host.tree().requestCreate();
    render();

    expect(text(dialog()!.querySelector('.mki-tree-dialog-title'))).toBe('New folder');
    confirm().click();
    render();
    expect(host.of('folderCreate')[0]).toEqual(jasmine.objectContaining({ parent: null, name: 'New folder' }));
  });

  it('T-62: submitting the form confirms, which is what Enter in the field does', () => {
    setup();
    choose('Docs', 'add');
    type('Reports');
    const form = dialog()!.querySelector('form')!;

    expect(confirm().type).withContext('the confirm button is the default button of the form').toBe('submit');
    expect(field().form).toBe(form);
    form.requestSubmit();
    render();

    expect(dialog()).toBeNull();
    expect(host.of('folderCreate')[0].name).toBe('Reports');
  });

  it('T-62: Escape cancels, and focus goes back to where it was', () => {
    setup();
    const opener = row('Docs').querySelector<HTMLElement>('.mki-tree-actions-button')!;
    opener.focus();
    choose('Docs', 'add');
    type('Reports');

    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true }),
    );
    render();

    expect(dialog()).toBeNull();
    expect(host.of('folderCreate')).toEqual([]);
    expect(document.activeElement).toBe(opener);
  });

  it('T-62: clicking the backdrop cancels, and so does the cancel button', () => {
    setup();
    choose('Docs', 'add');
    type('Reports');

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    render();
    expect(dialog()).toBeNull();

    choose('Docs', 'rename');
    type('Documents');
    dialog()!.querySelector<HTMLElement>('.mki-tree-dialog-button[data-action="cancel"]')!.click();
    render();

    expect(dialog()).toBeNull();
    expect(host.of('folderCreate')).toEqual([]);
    expect(host.of('folderRename')).toEqual([]);
  });

  it('T-63: a name that fails validation shows the reason and disables confirming', () => {
    setup();
    choose('Docs', 'add');
    expect(confirm().disabled).toBeFalse();
    expect(message().getAttribute('data-kind')).toBe('hint');

    type('a/b');

    expect(confirm().disabled).toBeTrue();
    expect(text(message())).toBe('A name cannot contain any of these characters: \\ / : * ? " < > |');
    expect(message().getAttribute('data-kind')).toBe('error');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().getAttribute('aria-describedby')).toBe(message().id);

    dialog()!.querySelector('form')!.requestSubmit();
    render();
    expect(dialog()).withContext('a refused name does not close the dialog').not.toBeNull();
    expect(host.of('folderCreate')).toEqual([]);

    type('Reports');
    expect(confirm().disabled).toBeFalse();
    expect(text(message())).toBe('');
    expect(field().hasAttribute('aria-invalid')).toBeFalse();
  });

  it('T-63: renaming to a blank name is refused', () => {
    setup();
    choose('Specs', 'rename');

    type('   ');

    expect(confirm().disabled).toBeTrue();
    expect(text(message())).toBe('Enter a name.');
  });

  it('T-63: the dialog follows the validators of the tree', () => {
    setup([provideMkiTreeConfig({ nameValidators: [(name) => (name.length < 3 ? 'Too short.' : null)] })]);
    choose('Docs', 'add');

    type('ab');
    expect(text(message())).toBe('Too short.');
    type('a/b');
    expect(confirm().disabled).toBeFalse();
  });

  it('T-65: creating without a name shows the default name and uses it', () => {
    setup([provideMkiTreeConfig({ defaultFolderName: 'Untitled' })]);
    choose('Docs', 'add');

    expect(field().getAttribute('placeholder')).toBe('Untitled');
    confirm().click();
    render();

    expect(host.of('folderCreate')[0].name).toBe('Untitled');
  });

  it('T-66, T-67: a duplicate gets a sequence number when creating, and the dialog says so', () => {
    setup();
    choose('Docs', 'add');

    type('guides');

    expect(confirm().disabled).toBeFalse();
    expect(text(message())).toBe('It will be named "guides (2)".');
    confirm().click();
    render();
    expect(host.of('folderCreate')[0].name).toBe('guides (2)');
  });

  it('T-66, T-67: a duplicate is refused when renaming', () => {
    setup();
    choose('Specs', 'rename');

    type('GUIDES');

    expect(confirm().disabled).toBeTrue();
    expect(text(message())).toBe('"GUIDES" already exists here.');
  });

  it('T-68: confirming an unchanged name closes the dialog without an event', () => {
    setup();
    choose('Specs', 'rename');

    expect(confirm().disabled).toBeFalse();
    confirm().click();
    render();

    expect(dialog()).toBeNull();
    expect(host.of('folderRename')).toEqual([]);
  });

  it('T-55: a read-only tree opens no dialog', () => {
    setup();
    host.readonly.set(true);
    render();

    host.tree().requestCreate('docs');
    host.tree().requestRename('docs');
    render();

    expect(dialog()).toBeNull();
  });

  it('the dialog carries the theme of the tree, although it is drawn outside it', () => {
    setup();
    host.theme.set('dark');
    render();

    choose('Docs', 'add');

    expect(dialog()!.closest('[data-mki-theme]')!.getAttribute('data-mki-theme')).toBe('dark');
  });

  it('a theme set on an element that holds the dialog too is not repeated on the dialog, so variables set there apply', () => {
    const style = document.createElement('style');
    // Not in a layer, as the override of an application: it wins over the theme rules for the root element.
    style.textContent = ':root { --mki-color-surface: rgb(1, 2, 3); }';
    document.head.appendChild(style);
    document.documentElement.setAttribute('data-mki-theme', 'dark');
    try {
      setup();
      choose('Docs', 'add');

      const pane = document.querySelector<HTMLElement>('.mki-tree-dialog-pane')!;
      // The attribute on the dialog would match the theme rule there, and declare the variable again.
      expect(pane.hasAttribute('data-mki-theme')).toBeFalse();
      expect(getComputedStyle(pane).getPropertyValue('--mki-color-surface').trim()).toBe('rgb(1, 2, 3)');
    } finally {
      document.documentElement.removeAttribute('data-mki-theme');
      style.remove();
    }
  });

  it('the texts of the dialog come from the labels of the tree config', () => {
    setup([
      provideMkiTreeConfig({
        labels: { createTitle: () => 'Neuer Ordner', nameField: 'Name des Ordners', createConfirm: 'Anlegen', cancel: 'Abbrechen' },
      }),
    ]);
    choose('Docs', 'add');

    expect(text(dialog()!.querySelector('.mki-tree-dialog-title'))).toBe('Neuer Ordner');
    expect(text(dialog()!.querySelector('.mki-tree-dialog-label'))).toBe('Name des Ordners');
    expect(text(confirm())).toBe('Anlegen');
  });
});
