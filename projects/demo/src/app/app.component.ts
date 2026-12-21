import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  MkiWindowHost,
  MkiWindowInsets,
  MkiWindowManager,
  MkiWindowOpenOptions,
  MkiWindowReopenBehavior,
  centerPlacement,
  edgePlacement,
} from '@mki-ng/components/window';

import { NoteWindowComponent } from './note-window.component';
import { ScopePanelComponent } from './scope-panel.component';

type Theme = 'system' | 'light' | 'dark';

/** Width of the control panel in pixels. Windows of the global manager stay out of it. */
const PANEL_WIDTH = 340;

@Component({
  selector: 'demo-root',
  imports: [MkiWindowHost, ScopePanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  protected readonly manager = inject(MkiWindowManager);
  private readonly document = inject(DOCUMENT);

  protected readonly insets: Partial<MkiWindowInsets> = { left: PANEL_WIDTH };
  protected readonly theme = signal<Theme>('system');
  protected readonly reopenBehavior = signal<MkiWindowReopenBehavior>('focus');
  protected readonly showScope = signal(true);
  protected readonly belowClicks = signal(0);
  protected readonly log = signal<readonly string[]>([]);

  private counter = 0;
  private singletonRevision = 0;

  protected open(title: string, options: MkiWindowOpenOptions<NoteWindowComponent> = {}): void {
    const existed = options.id !== undefined && !!this.manager.get(options.id);
    const ref = this.manager.open<NoteWindowComponent, string>(NoteWindowComponent, {
      title,
      data: { note: title },
      ...options,
    });
    if (ref && !existed) {
      void ref.closed.then((result) =>
        this.addLog(`「${ref.title()}」已關閉，回傳值：${result ?? '（無）'}`),
      );
    }
  }

  protected openNumbered(): void {
    this.open(`視窗 ${++this.counter}`);
  }

  protected openSingleton(): void {
    this.open('單一實例', {
      id: 'singleton',
      icon: '◎',
      data: { note: '單一實例', revision: ++this.singletonRevision },
      reopenBehavior: this.reopenBehavior(),
    });
  }

  protected openCentered(): void {
    this.open(`置中 ${++this.counter}`, { placement: centerPlacement() });
  }

  protected openDockedRight(): void {
    this.open(`貼右 ${++this.counter}`, { placement: edgePlacement({ edge: 'right', margin: 24 }) });
  }

  protected openFixed(): void {
    this.open(`不可移動也不可縮放 ${++this.counter}`, { movable: false, resizable: false });
  }

  protected openHorizontal(): void {
    this.open(`只能橫向縮放 ${++this.counter}`, { resizeEdges: ['e', 'w'] });
  }

  protected openLimited(): void {
    this.open(`尺寸上限 480×360 ${++this.counter}`, {
      maxSize: { width: 480, height: 360 },
      minSize: { width: 260, height: 200 },
    });
  }

  protected openEscapable(): void {
    this.open(`Esc 可關閉 ${++this.counter}`, { closeOnEscape: true });
  }

  protected async closeAll(): Promise<void> {
    await this.manager.closeAll();
    this.addLog(`全部關閉：剩 ${this.manager.windows().length} 個視窗`);
  }

  protected forceCloseAll(): void {
    this.manager.forceCloseAll();
    this.addLog('強制全部關閉');
  }

  protected setTheme(theme: Theme): void {
    this.theme.set(theme);
    const root = this.document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-mki-theme');
    } else {
      root.setAttribute('data-mki-theme', theme);
    }
  }

  private addLog(message: string): void {
    this.log.update((entries) => [message, ...entries].slice(0, 8));
  }
}
