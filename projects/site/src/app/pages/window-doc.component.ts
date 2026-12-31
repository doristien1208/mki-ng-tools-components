import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  MkiWindowDockTemplate,
  MkiWindowHost,
  MkiWindowManager,
  MkiWindowRef,
  cascadePlacement,
  centerPlacement,
  edgePlacement,
  evictOldestUnpinned,
  provideMkiWindowScope,
} from '@mki-ng/components/window';

import { SiteTocService } from '../services/site-toc.service';
import { ApiRow, ApiTableComponent } from '../shared/api-table.component';
import { DocHeaderComponent } from '../shared/doc-header.component';
import { DocPagerComponent } from '../shared/doc-pager.component';
import { ExampleCardComponent, ExampleCodeTab } from '../shared/example-card.component';

// ------------------------------------------------------------------ sample window content

@Component({
  selector: 'site-note-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="note-body">
      <p class="note-text">{{ message() }}</p>
      <label class="note-field">
        <span>Draft (preserved on minimize):</span>
        <input type="text" [value]="draft()" (input)="draft.set(val($event))" placeholder="Type here..." />
      </label>
      <div class="note-bar">
        <button type="button" class="px-btn px-btn-sm" (click)="windowRef.togglePin()">
          {{ windowRef.pinned() ? 'UNPIN' : 'PIN' }}
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="windowRef.minimize()">MINIMIZE</button>
        <button type="button" class="px-btn px-btn-sm" (click)="closeWithResult()">CLOSE</button>
      </div>
    </div>
  `,
  styles: `
    .note-body {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      font-size: 13px;
    }
    .note-text {
      margin: 0;
    }
    .note-field {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      font-size: 12px;
      color: var(--site-muted);
    }
    .note-field input {
      padding: 0.3rem 0.45rem;
      border: 2px solid var(--site-border);
      background: var(--site-surface);
      color: var(--site-ink);
    }
    .note-bar {
      display: flex;
      gap: 0.4rem;
      flex-wrap: wrap;
    }
  `,
})
class SiteNoteContentComponent {
  readonly message = input('Hello from a floating window.');
  protected readonly draft = signal('');
  protected readonly windowRef = inject<MkiWindowRef<SiteNoteContentComponent, string>>(MkiWindowRef);

  protected val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected closeWithResult(): void {
    void this.windowRef.close(this.draft() || 'closed');
  }
}

@Component({
  selector: 'site-guarded-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="guard-box">
      <p style="margin: 0; font-size: 13px">
        Toggle <strong>Unsaved changes</strong> to test <code>addCloseGuard()</code>.
      </p>
      <label class="guard-check">
        <input type="checkbox" [checked]="dirty()" (change)="dirty.set(!dirty())" />
        <span>Block closing (unsaved changes)</span>
      </label>
      @if (blocked()) {
        <p class="guard-msg">Close cancelled by guard! Uncheck to allow closing.</p>
      }
      <div>
        <button type="button" class="px-btn px-btn-sm" (click)="windowRef.togglePin()">
          {{ windowRef.pinned() ? 'UNPIN' : 'PIN WINDOW' }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .guard-box {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .guard-check {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      font-size: 13px;
      cursor: pointer;
    }
    .guard-msg {
      margin: 0;
      padding: 0.35rem 0.5rem;
      font-size: 12px;
      border: 1.5px solid var(--site-danger);
      color: var(--site-danger);
    }
  `,
})
class SiteGuardedContentComponent {
  protected readonly dirty = signal(true);
  protected readonly blocked = signal(false);
  protected readonly windowRef = inject(MkiWindowRef);

  constructor() {
    this.windowRef.addCloseGuard(() => {
      if (this.dirty()) {
        this.blocked.set(true);
        return false;
      }
      this.blocked.set(false);
      return true;
    });
  }
}

// ------------------------------------------------------------------ example sandboxes

@Component({
  selector: 'site-window-basic-demo',
  imports: [MkiWindowHost, ExampleCardComponent],
  providers: [
    provideMkiWindowScope({
      defaultSize: { width: 320, height: 224 },
      minSize: { width: 230, height: 160 },
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-example-card
      sectionId="basic"
      title="Quick Start & Scoped Sandbox"
      description="Embedded scope using provideMkiWindowScope() + boundary='parent'. Use 'Try Global Viewport' to test the zero-config root manager outside this box (auto-closes on navigation)."
      [padded]="false"
      [codeTabs]="codeTabs"
    >
      <div cardControls class="demo-bar">
        <button type="button" class="px-btn px-btn-sm px-btn-primary" (click)="openScoped()">
          + OPEN WINDOW
        </button>
        <button
          type="button"
          class="px-btn px-btn-sm"
          title="Opens a window on the root MkiWindowManager over the full viewport (auto-closes when leaving this page)"
          (click)="openGlobal()"
        >
          TRY GLOBAL VIEWPORT
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="scoped.minimizeAll()">
          MINIMIZE ALL
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="closeAll()">
          CLOSE ALL
        </button>
        <span class="px-badge">OPEN: {{ scoped.openWindows().length }}</span>
      </div>
      <div class="sandbox">
        <mki-window-host boundary="parent" />
      </div>
    </site-example-card>
  `,
  styles: `
    .demo-bar {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
    .sandbox {
      position: relative;
      height: 330px;
      overflow: hidden;
      isolation: isolate;
      z-index: 0;
    }
  `,
})
class WindowBasicDemoComponent implements AfterViewInit, OnDestroy {
  protected readonly scoped = inject(MkiWindowManager);
  readonly #global = inject(MkiWindowManager, { skipSelf: true });
  #count = 0;

  protected readonly codeTabs: readonly ExampleCodeTab[] = [
    {
      label: 'TS',
      lang: 'ts',
      code: `import { Component, inject } from '@angular/core';
import { MkiWindowManager } from '@mki-ng/components/window';
import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-toolbar',
  template: \`<button (click)="open()">Open Window</button>\`,
})
export class ToolbarComponent {
  private readonly windows = inject(MkiWindowManager);

  open(): void {
    // Zero-config: auto host layer is mounted over the viewport on first open().
    const ref = this.windows.open(NotesComponent, {
      title: 'Inspector',
      data: { message: 'Drag, resize, pin, or minimize me.' },
    });
    ref.closed.then((result) => console.log('Result:', result));
  }
}`,
    },
    {
      label: 'SCOPED',
      lang: 'ts',
      code: `import { Component, inject } from '@angular/core';
import { MkiWindowHost, MkiWindowManager, provideMkiWindowScope } from '@mki-ng/components/window';

@Component({
  selector: 'app-sandbox',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope({ defaultSize: { width: 320, height: 220 } })],
  template: \`
    <div style="position: relative; height: 320px">
      <mki-window-host boundary="parent" />
    </div>
  \`,
})
export class SandboxComponent {
  readonly windows = inject(MkiWindowManager);
}`,
    },
  ];

  ngAfterViewInit(): void {
    this.openScoped();
  }

  ngOnDestroy(): void {
    // Clean up any viewport demo window when leaving the Window docs route.
    this.#global.forceCloseAll();
  }

  protected openScoped(): void {
    const n = ++this.#count;
    this.scoped.open(SiteNoteContentComponent, {
      title: `Window ${n}`,
      data: { message: 'Drag title bar, resize any of the 8 edges, or press F6.' },
    });
  }

  protected openGlobal(): void {
    this.#global.open(SiteNoteContentComponent, {
      id: 'site-global-viewport-demo',
      title: 'Global Viewport Window',
      size: { width: 340, height: 224 },
      data: {
        message: 'Opened on the root MkiWindowManager (full viewport, zero config). Auto-closes when you leave this page.',
      },
      placement: centerPlacement(),
    });
  }

  protected closeAll(): void {
    this.scoped.forceCloseAll();
    this.#global.forceCloseAll();
  }
}

@Component({
  selector: 'site-window-placement-demo',
  imports: [MkiWindowHost, ExampleCardComponent],
  providers: [
    provideMkiWindowScope({
      defaultSize: { width: 250, height: 145 },
      minSize: { width: 200, height: 120 },
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-example-card
      sectionId="placement"
      title="Placement Strategies"
      description="Switch between built-in cascadePlacement(), centerPlacement(), and edgePlacement(), or supply your own function."
      [padded]="false"
      [codeTabs]="codeTabs"
    >
      <div cardControls class="demo-bar">
        <button type="button" class="px-btn px-btn-sm" (click)="openCascade()">CASCADE</button>
        <button type="button" class="px-btn px-btn-sm" (click)="openCenter()">CENTER</button>
        <button type="button" class="px-btn px-btn-sm" (click)="openRight()">RIGHT EDGE</button>
        <button type="button" class="px-btn px-btn-sm" (click)="windows.forceCloseAll()">CLEAR</button>
      </div>
      <div class="sandbox">
        <mki-window-host boundary="parent" />
      </div>
    </site-example-card>
  `,
  styles: `
    .demo-bar {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
    .sandbox {
      position: relative;
      height: 270px;
      overflow: hidden;
      isolation: isolate;
      z-index: 0;
    }
  `,
})
class WindowPlacementDemoComponent implements AfterViewInit {
  protected readonly windows = inject(MkiWindowManager);
  #n = 0;

  protected readonly codeTabs: readonly ExampleCodeTab[] = [
    {
      label: 'TS',
      lang: 'ts',
      code: `import { cascadePlacement, centerPlacement, edgePlacement } from '@mki-ng/components/window';

windows.open(PanelComponent, {
  title: 'Centered',
  placement: centerPlacement(),
});

windows.open(PanelComponent, {
  title: 'Docked Right',
  placement: edgePlacement({ edge: 'right', margin: 16, align: 'center' }),
});

windows.open(PanelComponent, {
  title: 'Custom Cascade',
  placement: cascadePlacement({ origin: { x: 20, y: 20 }, offset: { x: 24, y: 24 } }),
});`,
    },
  ];

  ngAfterViewInit(): void {
    this.openCenter();
  }

  protected openCascade(): void {
    this.windows.open(SiteNoteContentComponent, {
      title: `Cascade #${++this.#n}`,
      placement: cascadePlacement({ origin: { x: 16, y: 16 }, offset: { x: 26, y: 24 } }),
    });
  }

  protected openCenter(): void {
    this.windows.open(SiteNoteContentComponent, {
      id: 'centered-demo',
      title: 'Centered Window',
      placement: centerPlacement(),
      data: { message: 'Placed via centerPlacement().' },
    });
  }

  protected openRight(): void {
    this.windows.open(SiteNoteContentComponent, {
      id: 'right-demo',
      title: 'Right Edge',
      placement: edgePlacement({ edge: 'right', margin: 16 }),
      data: { message: 'Docked to the right edge with a 16px margin.' },
    });
  }
}

@Component({
  selector: 'site-window-limits-demo',
  imports: [MkiWindowHost, MkiWindowDockTemplate, ExampleCardComponent],
  providers: [
    provideMkiWindowScope({
      maxWindows: 3,
      evictionStrategy: evictOldestUnpinned(),
      defaultSize: { width: 290, height: 204 },
      minSize: { width: 230, height: 150 },
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-example-card
      sectionId="guards-dock"
      title="Limits (maxWindows: 3), Close Guards & Custom Dock"
      description="Opening a 4th window evicts the oldest unpinned window. Minimize any window to see the custom mkiWindowDock pixel taskbar."
      [padded]="false"
      [codeTabs]="codeTabs"
    >
      <div cardControls class="demo-bar">
        <button type="button" class="px-btn px-btn-sm px-btn-primary" (click)="openGuarded()">
          + OPEN GUARDED WINDOW
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="windows.closeAll()">
          CLOSE UNPINNED
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="windows.forceCloseAll()">
          FORCE CLOSE ALL
        </button>
        <span class="px-badge">{{ windows.windows().length }} / 3 MAX</span>
      </div>
      <div class="sandbox">
        <mki-window-host boundary="parent" [insets]="{ bottom: 72 }">
          <ng-template mkiWindowDock let-minimized>
            <div class="pixel-taskbar" role="group" aria-label="Minimized windows">
              <span class="tb-label">DOCK ({{ minimized.length }})</span>
              @for (ref of minimized; track ref.id) {
                <button type="button" class="px-btn px-btn-sm" (click)="ref.restore()">
                  {{ ref.title() }}
                </button>
              }
            </div>
          </ng-template>
        </mki-window-host>
      </div>
    </site-example-card>
  `,
  styles: `
    .demo-bar {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
    .sandbox {
      position: relative;
      height: 290px;
      overflow: hidden;
      isolation: isolate;
      z-index: 0;
    }
    .pixel-taskbar {
      position: absolute;
      left: 12px;
      right: 12px;
      bottom: 12px;
      display: flex;
      align-items: center;
      gap: 0.45rem;
      flex-wrap: wrap;
      padding: 0.45rem 0.65rem;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }
    .tb-label {
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-accent);
      margin-right: 0.25rem;
    }
  `,
})
class WindowLimitsDemoComponent implements AfterViewInit {
  protected readonly windows = inject(MkiWindowManager);
  #n = 0;

  protected readonly codeTabs: readonly ExampleCodeTab[] = [
    {
      label: 'GUARD',
      lang: 'ts',
      code: `export class DraftWindowComponent {
  readonly dirty = signal(true);
  private readonly windowRef = inject(MkiWindowRef);

  constructor() {
    this.windowRef.addCloseGuard(() => !this.dirty());
  }
}`,
    },
    {
      label: 'CUSTOM DOCK',
      lang: 'html',
      code: `<mki-window-host boundary="parent" [insets]="{ bottom: 72 }">
  <ng-template mkiWindowDock let-minimized>
    <nav class="pixel-taskbar" aria-label="Minimized windows">
      @for (ref of minimized; track ref.id) {
        <button type="button" (click)="ref.restore()">
          {{ ref.title() }}
        </button>
      }
    </nav>
  </ng-template>
</mki-window-host>`,
    },
  ];

  ngAfterViewInit(): void {
    this.openGuarded();
  }

  protected openGuarded(): void {
    this.windows.open(SiteGuardedContentComponent, {
      title: `Draft #${++this.#n}`,
    });
  }
}

// ------------------------------------------------------------------ Window doc page

@Component({
  selector: 'site-window-doc',
  imports: [
    DocHeaderComponent,
    WindowBasicDemoComponent,
    WindowPlacementDemoComponent,
    WindowLimitsDemoComponent,
    ApiTableComponent,
    DocPagerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <site-doc-header
      kicker="COMPONENT"
      title="Window"
      entryPoint="@mki-ng/components/window"
      summary="Non-modal floating window manager supporting dragging, 8-direction resizing, pinning, minimizing to a dock, close guards, placement/eviction strategies, and scoped instances."
      [extraBadges]="['Zero Config', 'Keyboard Accessible', 'Zoneless Ready']"
    />

    <site-window-basic-demo />
    <site-window-placement-demo />
    <site-window-limits-demo />

    <section class="doc-section" id="api">
      <h2>API Reference</h2>

      <h3 class="doc-h3">MkiWindowManager</h3>
      <site-api-table [showDefault]="false" [rows]="managerRows" />

      <h3 class="doc-h3">MkiWindowOpenOptions</h3>
      <site-api-table [rows]="optionRows" />

      <h3 class="doc-h3">MkiWindowRef</h3>
      <site-api-table [showDefault]="false" [rows]="refRows" />

      <h3 class="doc-h3">Directives &amp; Template Slots</h3>
      <site-api-table nameLabel="DIRECTIVE" [showDefault]="false" [rows]="directiveRows" />
    </section>

    <section class="doc-section" id="styling">
      <h2>Style Contract</h2>
      <p>
        Override any CSS variable on <code>:root</code> or an ancestor of
        <code>&lt;mki-window-host&gt;</code>. All rules live inside <code>&#64;layer mki</code>.
      </p>
      <site-api-table nameLabel="CSS VARIABLE" typeLabel="FALLBACK" [rows]="cssRows" />
    </section>

    <site-doc-pager currentPath="/components/window" />
  `,
})
export class WindowDocComponent implements OnInit, OnDestroy {
  readonly #toc = inject(SiteTocService);

  protected readonly managerRows: readonly ApiRow[] = [
    { name: 'open(component, options?)', type: 'MkiWindowRef<C, R>', description: 'Opens a window (or focuses existing id). Throws MkiWindowLimitError if refused.' },
    { name: 'tryOpen(component, options?)', type: 'MkiWindowRef<C, R> | null', description: 'Same as open(), returning null instead of throwing when full.' },
    { name: 'windows / openWindows / minimizedWindows', type: 'Signal<readonly MkiWindowEntry[]>', description: 'Read-only signals of frozen window snapshots in stacking order.' },
    { name: 'focusedWindow', type: 'Signal<MkiWindowEntry | null>', description: 'The topmost open window, or null.' },
    { name: 'closeAll() / forceCloseAll()', type: 'Promise<void> / void', description: 'closeAll skips pinned windows and runs guards; forceCloseAll closes everything.' },
    { name: 'minimizeAll() / cycle(dir?)', type: 'void / boolean', description: 'Minimizes all open windows or cycles focus in opening order (F6 / Shift+F6).' },
  ];

  protected readonly optionRows: readonly ApiRow[] = [
    { name: 'id', type: 'string', defaultValue: 'auto', description: 'Fixed id enforces a single instance; reopening focuses or updates it.' },
    { name: 'title', type: 'string', defaultValue: "''", description: 'Title bar label and accessible dialog name.' },
    { name: 'icon', type: 'string | TemplateRef<unknown>', defaultValue: 'undefined', description: 'Optional icon text or template rendered before the title.' },
    { name: 'data', type: 'MkiWindowInputs<C>', defaultValue: 'undefined', description: 'Inputs passed to the content component (signal inputs are type-checked).' },
    { name: 'position', type: 'MkiWindowPoint', defaultValue: 'undefined', description: 'Explicit initial coordinates; bypasses the placement strategy.' },
    { name: 'placement', type: 'MkiWindowPlacementStrategy', defaultValue: 'cascadePlacement()', description: 'Initial position strategy: cascade, center, edge, or custom function.' },
    { name: 'size / minSize / maxSize', type: 'MkiWindowSize', defaultValue: '400x300 / 200x150', description: 'Window geometry and resize bounds.' },
    { name: 'pinned / movable / resizable', type: 'boolean', defaultValue: 'false / true / true', description: 'Pinned windows cannot be moved or closed, but can still minimize.' },
    { name: 'resizeEdges', type: 'readonly MkiWindowResizeEdge[]', defaultValue: 'all 8 edges', description: 'Restricts which edges and corners can resize the window.' },
    { name: 'reopenBehavior', type: "'focus' | 'update' | 'replace'", defaultValue: "'focus'", description: 'How open() handles an existing window with the same id.' },
    { name: 'closeOnEscape', type: 'boolean', defaultValue: 'false', description: 'Pressing Escape inside the window requests close.' },
    { name: 'injector', type: 'Injector', defaultValue: 'host injector', description: 'Custom parent injector for the dynamically created content component.' },
  ];

  protected readonly refRows: readonly ApiRow[] = [
    { name: 'closed', type: 'Promise<R | undefined>', description: 'Resolves when the window closes with the optional result value.' },
    { name: 'title / state / pinned / focused', type: 'Signal<...>', description: 'Read-only signals tracking live title, open/minimized state, pin status, and focus.' },
    { name: 'position / size / zIndex / data', type: 'Signal<...>', description: 'Read-only signals tracking window geometry, stacking level, and current inputs.' },
    { name: 'close(result?)', type: 'Promise<boolean>', description: 'Runs close guards; resolves to false if pinned or cancelled.' },
    { name: 'minimize() / restore() / focus()', type: 'void', description: 'Preserves content state and scroll position while minimized.' },
    { name: 'togglePin() / setPinned(pinned)', type: 'void', description: 'Toggles or explicitly sets the pinned state.' },
    { name: 'setPosition(point) / setSize(size)', type: 'void', description: 'Moves or resizes the window programmatically within host bounds.' },
    { name: 'setTitle(title) / setData(data)', type: 'void', description: 'Updates the window title or content inputs live.' },
    { name: 'addCloseGuard(guard)', type: '() => void', description: 'Registers a sync or async guard; returns an unregister function.' },
  ];

  protected readonly directiveRows: readonly ApiRow[] = [
    { name: '<mki-window-host>', type: 'Component', description: 'Optional manual host layer for boundary, insets, dockPosition, and scoped managers.' },
    { name: '[mkiWindowDragHandle]', type: 'Directive', description: 'Turns any element inside window content into an extra drag handle.' },
    { name: 'ng-template[mkiWindowDock]', type: 'Template directive', description: 'Replaces the entire minimized window dock.' },
    { name: 'ng-template[mkiWindowDockItem]', type: 'Template directive', description: 'Replaces the content of each row inside the built-in dock.' },
  ];

  protected readonly cssRows: readonly ApiRow[] = [
    { name: '--mki-window-host-z', type: 'z-index', defaultValue: '1000', description: 'Single stacking context level of the host layer.' },
    { name: '--mki-window-bg', type: 'color', defaultValue: '--mki-color-surface', description: 'Background color of windows and the dock.' },
    { name: '--mki-window-fg', type: 'color', defaultValue: '--mki-color-on-surface', description: 'Foreground text color of windows and the dock.' },
    { name: '--mki-window-radius', type: 'length', defaultValue: '--mki-radius', description: 'Corner radius (0px in pixel mode).' },
    { name: '--mki-window-shadow', type: 'shadow', defaultValue: '--mki-shadow', description: 'Elevation for unfocused windows.' },
    { name: '--mki-window-shadow-focused', type: 'shadow', defaultValue: '--mki-shadow-raised', description: 'Elevation for the focused window.' },
    { name: '--mki-window-header-height', type: 'length', defaultValue: '2.25rem', description: 'Title bar height.' },
    { name: '--mki-window-dock-width', type: 'length', defaultValue: '15rem', description: 'Width of the minimized window dock.' },
  ];

  ngOnInit(): void {
    this.#toc.setHeadings([
      { id: 'basic', label: 'Quick Start & Sandbox' },
      { id: 'placement', label: 'Placement Strategies' },
      { id: 'guards-dock', label: 'Limits, Guards & Dock' },
      { id: 'api', label: 'API Reference' },
      { id: 'styling', label: 'Style Contract' },
    ]);
  }

  ngOnDestroy(): void {
    this.#toc.clear();
  }
}
