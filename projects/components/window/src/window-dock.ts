import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  inject,
  input,
  signal,
} from '@angular/core';

import { MkiWindowDockPosition } from './config';
import { MKI_WINDOW_HOST_MANAGER, MkiWindowRef } from './window-ref';

export interface MkiWindowDockContext {
  /** The minimized windows. */
  readonly $implicit: readonly MkiWindowRef[];
  readonly position: MkiWindowDockPosition;
}

export interface MkiWindowDockItemContext {
  /** The minimized window of this row. */
  readonly $implicit: MkiWindowRef;
}

/**
 * Replaces the whole dock. Put it inside `<mki-window-host>`:
 *
 * ```html
 * <ng-template mkiWindowDock let-windows>…</ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[mkiWindowDock]' })
export class MkiWindowDockTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiWindowDockContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiWindowDockTemplate,
    context: unknown,
  ): context is MkiWindowDockContext {
    return true;
  }
}

/**
 * Replaces the content of every dock row. Put it inside `<mki-window-host>`:
 *
 * ```html
 * <ng-template mkiWindowDockItem let-window>…</ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[mkiWindowDockItem]' })
export class MkiWindowDockItemTemplate {
  /** @internal */
  readonly template = inject<TemplateRef<MkiWindowDockItemContext>>(TemplateRef);

  static ngTemplateContextGuard(
    _directive: MkiWindowDockItemTemplate,
    context: unknown,
  ): context is MkiWindowDockItemContext {
    return true;
  }
}

let nextDockId = 0;

/**
 * @internal
 * The list of minimized windows. `<mki-window-host>` shows it while there is at least one.
 */
@Component({
  selector: 'mki-window-dock',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="mki-window-dock-header"
      [attr.aria-expanded]="expanded()"
      [attr.aria-controls]="listId"
      (click)="expanded.set(!expanded())"
    >
      <span class="mki-window-dock-label">{{ labels.dock }}</span>
      <span class="mki-window-dock-count">{{ windows().length }}</span>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    @if (expanded()) {
      <ul class="mki-window-dock-list" [id]="listId">
        @for (ref of windows(); track ref.id) {
          <li class="mki-window-dock-item" [attr.data-pinned]="ref.pinned() ? '' : null">
            @if (itemTemplate(); as template) {
              <ng-container *ngTemplateOutlet="template; context: { $implicit: ref }" />
            } @else {
              <button
                type="button"
                class="mki-window-dock-restore"
                [attr.aria-label]="labels.restore(ref.title())"
                [attr.title]="ref.title()"
                (click)="ref.restore()"
              >
                @if (iconTemplate(ref); as icon) {
                  <span class="mki-window-icon" aria-hidden="true">
                    <ng-container *ngTemplateOutlet="icon" />
                  </span>
                } @else if (iconText(ref)) {
                  <span class="mki-window-icon" aria-hidden="true">{{ iconText(ref) }}</span>
                }
                <span class="mki-window-dock-title">{{ ref.title() }}</span>
              </button>
              @if (ref.pinned()) {
                <span class="mki-window-dock-pin" role="img" [attr.aria-label]="labels.pinned" [attr.title]="labels.pinned">
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                    <path d="M6 2h4l-.5 4 2.5 2.5v1H4v-1L6.5 6 6 2zM8 9.5V14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </span>
              }
              <button
                type="button"
                class="mki-window-dock-close"
                [attr.aria-label]="labels.closeWindow(ref.title())"
                [attr.aria-disabled]="ref.pinned() ? 'true' : null"
                [attr.aria-describedby]="ref.pinned() ? closeHintId : null"
                [attr.title]="ref.pinned() ? labels.closeDisabled : labels.close"
                (click)="ref.close()"
              >
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                  <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                </svg>
              </button>
            }
          </li>
        }
      </ul>
      <span [id]="closeHintId" hidden>{{ labels.closeDisabled }}</span>
    }
  `,
  host: {
    class: 'mki-window-dock',
    role: 'region',
    '[attr.aria-label]': 'labels.dock',
    '[attr.data-expanded]': 'expanded() ? "" : null',
    '[attr.data-position]': 'position()',
    // The host layer lets the pointer through. The dock takes it back.
    '[style.pointer-events]': '"auto"',
  },
})
export class MkiWindowDock {
  /** The minimized windows to list. */
  readonly windows = input.required<readonly MkiWindowRef[]>();
  readonly position = input<MkiWindowDockPosition>('bottom-right');
  /** Replaces the content of every row. */
  readonly itemTemplate = input<TemplateRef<MkiWindowDockItemContext> | undefined>();

  /** From the manager of the host layer, as in the title bars: settings nearer to the host layer do not count. */
  protected readonly labels = inject(MKI_WINDOW_HOST_MANAGER)._config.labels;
  readonly #uid = ++nextDockId;
  protected readonly listId = `mki-window-dock-list-${this.#uid}`;
  /** Says why the close button of a pinned window does nothing. One text serves every row. */
  protected readonly closeHintId = `mki-window-dock-close-hint-${this.#uid}`;
  /** The list is shown until the user collapses it. */
  protected readonly expanded = signal(true);

  protected iconText(ref: MkiWindowRef): string | null {
    const icon = ref.record().icon;
    return typeof icon === 'string' ? icon : null;
  }

  protected iconTemplate(ref: MkiWindowRef): TemplateRef<unknown> | null {
    const icon = ref.record().icon;
    return icon instanceof TemplateRef ? icon : null;
  }
}
