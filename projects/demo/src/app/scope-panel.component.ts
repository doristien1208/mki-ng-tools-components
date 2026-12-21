import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  MkiWindowHost,
  MkiWindowManager,
  provideMkiWindowScope,
} from '@mki-ng/components/window';

import { NoteWindowComponent } from './note-window.component';

/**
 * A part of the page with windows of its own: a separate manager, a limit of three windows
 * and the panel itself as the boundary. Destroying the panel destroys its windows.
 */
@Component({
  selector: 'demo-scope-panel',
  imports: [MkiWindowHost],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideMkiWindowScope({
      maxWindows: 3,
      defaultSize: { width: 260, height: 190 },
      minSize: { width: 180, height: 120 },
      dockPosition: 'top-right',
    }),
  ],
  styles: `
    :host {
      display: block;
    }
    .scope-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem;
      margin-bottom: 0.5rem;
    }
    .scope-area {
      position: relative;
      height: 26rem;
      border: 2px dashed var(--mki-color-border);
      border-radius: 8px;
      background: var(--mki-color-surface);
      overflow: hidden;
    }
    .scope-area > p {
      margin: 0.75rem;
      color: var(--mki-color-muted);
    }
  `,
  template: `
    <div class="scope-toolbar">
      <button type="button" class="demo-button" data-test="scope-open" (click)="open()">
        在範圍內開新視窗
      </button>
      <button type="button" class="demo-button" data-test="scope-pin-all" (click)="pinAll(true)">
        全部釘選
      </button>
      <button type="button" class="demo-button" (click)="pinAll(false)">全部取消釘選</button>
      <span data-test="scope-count">範圍內視窗數：{{ manager.windows().length }}（上限 3）</span>
    </div>
    <div class="scope-area">
      <p>虛線框是這個範圍的邊界，視窗無法移出。</p>
      <mki-window-host boundary="parent" />
    </div>
  `,
})
export class ScopePanelComponent {
  protected readonly manager = inject(MkiWindowManager);
  private counter = 0;

  protected open(): void {
    const name = `範圍視窗 ${++this.counter}`;
    this.manager.open(NoteWindowComponent, { title: name, data: { note: name } });
  }

  protected pinAll(pinned: boolean): void {
    for (const record of this.manager.windows()) {
      this.manager.get(record.id)?.setPinned(pinned);
    }
  }
}
