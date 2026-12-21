import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  MkiWindowHost,
  MkiWindowManager,
  MkiWindowOpenOptions,
  MkiWindowReopenBehavior,
  centerPlacement,
  edgePlacement,
} from '@mki-ng/components/window';

import { PageSwitchComponent } from './navigation';
import { NoteWindowComponent } from './note-window.component';
import { ScopePanelComponent } from './scope-panel.component';

type Theme = 'system' | 'light' | 'dark';

@Component({
  selector: 'demo-window-page',
  imports: [MkiWindowHost, PageSwitchComponent, ScopePanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './window-page.component.html',
  styleUrl: './window-page.component.css',
})
export class WindowPageComponent {
  protected readonly manager = inject(MkiWindowManager);
  private readonly document = inject(DOCUMENT);

  /** Off: the manager adds a host layer by itself. On: the template places one. */
  protected readonly placedHost = signal(false);
  /** The theme outlives the page: it is set on the root element, and read back from it. */
  protected readonly theme = signal<Theme>(
    (this.document.documentElement.getAttribute('data-mki-theme') as Theme | null) ?? 'system',
  );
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
    if (!existed) {
      void ref.closed.then((result) =>
        this.addLog(`"${ref.title()}" closed with result: ${result ?? '(none)'}`),
      );
    }
  }

  protected openNumbered(): void {
    this.open(`Window ${++this.counter}`);
  }

  protected openSingleton(): void {
    this.open('Singleton', {
      id: 'singleton',
      icon: '◎',
      data: { note: 'Singleton', revision: ++this.singletonRevision },
      reopenBehavior: this.reopenBehavior(),
    });
  }

  protected openCentered(): void {
    this.open(`Centered ${++this.counter}`, { placement: centerPlacement() });
  }

  protected openDockedRight(): void {
    this.open(`Right edge ${++this.counter}`, { placement: edgePlacement({ edge: 'right', margin: 24 }) });
  }

  protected openFixed(): void {
    this.open(`Not movable or resizable ${++this.counter}`, { movable: false, resizable: false });
  }

  protected openHorizontal(): void {
    this.open(`Horizontal resize only ${++this.counter}`, { resizeEdges: ['e', 'w'] });
  }

  protected openLimited(): void {
    this.open(`Size limits 480×360 ${++this.counter}`, {
      maxSize: { width: 480, height: 360 },
      minSize: { width: 260, height: 200 },
    });
  }

  protected openEscapable(): void {
    this.open(`Closes on Esc ${++this.counter}`, { closeOnEscape: true });
  }

  protected async closeAll(): Promise<void> {
    await this.manager.closeAll();
    this.addLog(`Close all: ${this.manager.windows().length} window(s) left`);
  }

  protected forceCloseAll(): void {
    this.manager.forceCloseAll();
    this.addLog('Force close all');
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
