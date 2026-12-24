import { Dialog } from '@angular/cdk/dialog';
import { Directive, ElementRef, inject } from '@angular/core';
import { MkiTree, MkiTreeNameResult } from '@mki-ng/components/tree';

import { TreeNameDialog, TreeNameDialogData } from './name-dialog';

/**
 * Adds the default dialogs for creating and renaming folders to a tree:
 *
 * ```html
 * <mki-tree mkiTreeDialogs [nodes]="folders" (folderCreate)="create($event)" (folderRename)="rename($event)" />
 * ```
 *
 * The directive answers the `createRequest` and `renameRequest` of the tree with a dialog that
 * asks for the name. Confirming submits the name to the tree, which emits `folderCreate` or
 * `folderRename`. Enter confirms; Escape and a click on the backdrop cancel.
 *
 * The name rules are the ones of the tree (`nameValidators`, `nameComparison`,
 * `duplicateStrategy`), and the texts come from its `labels`.
 */
@Directive({ selector: 'mki-tree[mkiTreeDialogs]' })
export class MkiTreeDialogs {
  readonly #tree = inject(MkiTree);
  readonly #dialog = inject(Dialog);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const labels = this.#tree.labels;
    this.#tree.createRequest.subscribe(({ parent }) =>
      this.#open({
        tree: this.#tree,
        mode: 'create',
        target: parent ? parent.id : null,
        initial: '',
        title: labels.createTitle(parent ? parent.name : null),
      }),
    );
    this.#tree.renameRequest.subscribe(({ node }) =>
      this.#open({
        tree: this.#tree,
        mode: 'rename',
        target: node.id,
        initial: node.name,
        title: labels.renameTitle(node.name),
      }),
    );
  }

  #open(data: TreeNameDialogData): void {
    const ref = this.#dialog.open<MkiTreeNameResult, TreeNameDialogData>(TreeNameDialog, {
      data,
      ariaLabel: data.title,
      panelClass: 'mki-tree-dialog-pane',
      backdropClass: ['cdk-overlay-dark-backdrop', 'mki-tree-dialog-backdrop'],
    });
    // The dialog is drawn outside the tree, so it would miss a theme set on a local ancestor.
    // Skip when the ancestor already contains the overlay (for example <html>), so root-level
    // CSS custom property overrides are not reset by `[data-mki-theme]` in theme.css.
    const themeHost = this.#element.closest('[data-mki-theme]');
    if (themeHost && !themeHost.contains(ref.overlayRef.overlayElement)) {
      const theme = themeHost.getAttribute('data-mki-theme');
      if (theme) {
        ref.overlayRef.overlayElement.setAttribute('data-mki-theme', theme);
      }
    }
  }
}
