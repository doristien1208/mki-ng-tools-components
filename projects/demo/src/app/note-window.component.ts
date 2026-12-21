import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { MkiWindowRef } from '@mki-ng/components/window';

/** Content shown inside the demo windows. */
@Component({
  selector: 'demo-note-window',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 0.6rem;
    }
    p {
      margin: 0;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      resize: vertical;
    }
    .note-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }
    .note-hint {
      color: var(--mki-color-muted);
    }
    ol {
      margin: 0;
      padding-inline-start: 1.5rem;
    }
  `,
  template: `
    <p>
      Data: <code>{{ note() }}</code> (revision {{ revision() }})
    </p>
    <label>
      Text
      <textarea rows="3" placeholder="Type, minimize and restore: the text stays"></textarea>
    </label>
    <label>
      <input
        type="checkbox"
        [checked]="unsaved()"
        (change)="unsaved.set($any($event.target).checked)"
      />
      Unsaved changes (the close guard keeps the window open)
    </label>
    <div class="note-actions">
      <button type="button" class="demo-button" (click)="finish()">Finish</button>
      <button type="button" class="demo-button" (click)="rename()">Rename</button>
    </div>
    <p class="note-hint">
      {{ windowRef.pinned() ? 'Pinned: the window stays open after Finish.' : 'Not pinned: Finish closes the window.' }}
    </p>
    <ol>
      @for (line of lines; track line) {
        <li>Scrollable line {{ line }}</li>
      }
    </ol>
  `,
})
export class NoteWindowComponent {
  readonly note = input('(none)');
  readonly revision = input(1);

  /** Injected without knowing the identifier of the window. */
  protected readonly windowRef = inject<MkiWindowRef<NoteWindowComponent, string>>(MkiWindowRef);
  protected readonly unsaved = signal(false);
  protected readonly lines = Array.from({ length: 40 }, (_, index) => index + 1);
  private renames = 0;

  constructor() {
    this.windowRef.addCloseGuard(() => !this.unsaved());
  }

  protected finish(): void {
    // A pinned window stays open after the action.
    if (!this.windowRef.pinned()) {
      void this.windowRef.close('finished');
    }
  }

  protected rename(): void {
    this.windowRef.setTitle(`${this.note()} (rename ${++this.renames})`);
  }
}
