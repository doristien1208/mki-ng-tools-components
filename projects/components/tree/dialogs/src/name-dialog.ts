import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MkiTree, MkiTreeId, MkiTreeNameResult } from '@mki-ng/components/tree';

/** @internal What the dialog needs to know. */
export interface TreeNameDialogData {
  readonly tree: MkiTree;
  readonly mode: 'create' | 'rename';
  /** Creating: the parent folder (`null`: the top level). Renaming: the folder itself. */
  readonly target: MkiTreeId | null;
  /** The text the field starts with. */
  readonly initial: string;
  readonly title: string;
}

let nextDialogId = 0;

/**
 * @internal
 * The default dialog that asks for a folder name. It owns no rule: every check goes through
 * the tree, so the dialog, renaming in place and an application's own dialog all agree.
 */
@Component({
  selector: 'mki-tree-name-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="mki-tree-dialog-form" novalidate (submit)="confirm($event)">
      <h2 class="mki-tree-dialog-title">{{ data.title }}</h2>
      <label class="mki-tree-dialog-field">
        <span class="mki-tree-dialog-label">{{ labels.nameField }}</span>
        <input
          #field
          class="mki-tree-dialog-input"
          type="text"
          autocomplete="off"
          spellcheck="false"
          [value]="data.initial"
          [attr.placeholder]="placeholder"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="messageId"
          (input)="name.set(field.value)"
        />
      </label>
      <p
        class="mki-tree-dialog-message"
        aria-live="polite"
        [id]="messageId"
        [attr.data-kind]="error() ? 'error' : 'hint'"
      >{{ error() ?? hint() }}</p>
      <div class="mki-tree-dialog-actions">
        <button type="button" class="mki-tree-dialog-button" data-action="cancel" (click)="cancel()">
          {{ labels.cancel }}
        </button>
        <button
          type="submit"
          class="mki-tree-dialog-button"
          data-action="confirm"
          [disabled]="result().status === 'invalid'"
        >
          {{ data.mode === 'create' ? labels.createConfirm : labels.renameConfirm }}
        </button>
      </div>
    </form>
  `,
  host: {
    class: 'mki-tree-dialog',
    '[attr.data-mode]': 'data.mode',
  },
})
export class TreeNameDialog implements AfterViewInit {
  /** @internal */
  protected readonly data = inject<TreeNameDialogData>(DIALOG_DATA);
  /** @internal */
  protected readonly labels = this.data.tree.labels;
  readonly #dialogRef = inject<DialogRef<MkiTreeNameResult>>(DialogRef);
  /** @internal */
  protected readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  /** @internal */
  protected readonly messageId = `mki-tree-dialog-message-${++nextDialogId}`;
  /** @internal */
  protected readonly name = signal(this.data.initial);

  /** @internal What submitting the current text would do. */
  protected readonly result = computed(() =>
    this.data.tree.checkName(this.data.mode, this.data.target, this.name()),
  );
  /** @internal */
  protected readonly error = computed(() => {
    const result = this.result();
    return result.status === 'invalid' ? result.error : null;
  });
  /** @internal Tells the user when the name that will be used is not the text typed. */
  protected readonly hint = computed(() => {
    const result = this.result();
    return result.status === 'ok' && result.name !== this.name().trim()
      ? this.labels.nameResult(result.name)
      : '';
  });

  /** @internal Creating without a name uses the default name, so the field shows it as its placeholder. */
  protected readonly placeholder =
    this.data.mode === 'create' ? this.data.tree.checkName('create', this.data.target, '').name : null;

  ngAfterViewInit(): void {
    // Renaming usually replaces the whole name.
    this.field().nativeElement.select();
  }

  /** @internal */
  protected confirm(event: Event): void {
    event.preventDefault();
    const { tree, mode, target } = this.data;
    const result =
      mode === 'create'
        ? tree.submitCreate(target, this.name())
        : target === null
          ? this.result()
          : tree.submitRename(target, this.name());
    if (result.status !== 'invalid') {
      this.#dialogRef.close(result);
    }
  }

  /** @internal */
  protected cancel(): void {
    this.#dialogRef.close();
  }
}
