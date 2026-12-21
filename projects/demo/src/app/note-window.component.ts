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
      傳入資料：<code>{{ note() }}</code
      >（第 {{ revision() }} 版）
    </p>
    <label>
      輸入文字
      <textarea rows="3" placeholder="輸入後最小化再還原，內容應保留"></textarea>
    </label>
    <label>
      <input
        type="checkbox"
        [checked]="unsaved()"
        (change)="unsaved.set($any($event.target).checked)"
      />
      有未儲存變更（關閉前檢查會擋下關閉）
    </label>
    <div class="note-actions">
      <button type="button" class="demo-button" (click)="finish()">完成動作</button>
      <button type="button" class="demo-button" (click)="rename()">變更標題</button>
    </div>
    <p class="note-hint">
      {{ windowRef.pinned() ? '已釘選：完成動作後視窗保留。' : '未釘選：完成動作後自動關閉。' }}
    </p>
    <ol>
      @for (line of lines; track line) {
        <li>可捲動的第 {{ line }} 行</li>
      }
    </ol>
  `,
})
export class NoteWindowComponent {
  readonly note = input('（無）');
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
      void this.windowRef.close('完成動作');
    }
  }

  protected rename(): void {
    this.windowRef.setTitle(`${this.note()}（已改名 ${++this.renames} 次）`);
  }
}
