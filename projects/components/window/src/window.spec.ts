import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  EnvironmentProviders,
  Injector,
  NgZone,
  PLATFORM_ID,
  Provider,
  TemplateRef,
  Type,
  inject,
  input,
  provideExperimentalZonelessChangeDetection,
  signal,
  viewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import {
  MKI_WINDOW_CONFIG,
  MkiWindowConfig,
  MkiWindowDockPosition,
  provideMkiWindowConfig,
} from './config';
import {
  MKI_WINDOW_RESIZE_EDGES,
  MkiWindowInsets,
  MkiWindowRecord,
  MkiWindowResizeEdge,
} from './core/types';
import { MkiWindowDragHandle } from './drag-handle';
import { provideMkiWindowScope } from './providers';
import {
  MkiWindowEvictionStrategy,
  MkiWindowPlacementStrategy,
  centerPlacement,
  edgePlacement,
  rejectWhenFull,
} from './strategies';
import { MkiWindowDockItemTemplate, MkiWindowDockTemplate } from './window-dock';
import { MkiWindowHost } from './window-host';
import { MkiWindowLimitError, MkiWindowManager } from './window-manager';
import { MkiWindowEntry, MkiWindowIcon, MkiWindowRef, MkiWindowRefImpl } from './window-ref';

// ------------------------------------------------------------------ fixtures

@Component({
  selector: 'test-note',
  template: `
    <p class="note-label">{{ label() }} / {{ count() }}</p>
    <p class="note-pinned">{{ windowRef.pinned() ? 'pinned' : 'free' }}</p>
    <input class="note-field" />
    <div class="note-scroll" style="height: 60px; overflow: auto">
      <div style="height: 600px">tall</div>
    </div>
  `,
})
class NoteComponent {
  static created = 0;
  readonly label = input('none');
  readonly count = input(0);
  // A public member needs its type written out from TypeScript 6 on.
  readonly windowRef: MkiWindowRef<NoteComponent, string> = inject(MkiWindowRef);

  constructor() {
    NoteComponent.created++;
  }
}

@Component({
  selector: 'test-custom-handle',
  imports: [MkiWindowDragHandle],
  template: `<div class="custom-handle" mkiWindowDragHandle>grab here</div>`,
})
class CustomHandleComponent {}

/** A 1000 x 800 stage that is the boundary of the root window manager. */
@Component({
  selector: 'test-stage',
  imports: [MkiWindowHost],
  template: `
    <button class="opener" type="button">opener</button>
    <div class="stage" style="position: relative" [style.width.px]="width()" [style.height.px]="height()">
      <button
        class="below"
        type="button"
        style="position: absolute; left: 700px; top: 10px"
        (click)="belowClicks.set(belowClicks() + 1)"
      >
        below
      </button>
      <mki-window-host boundary="parent" [insets]="insets()" [dockPosition]="dockPosition()" />
    </div>
  `,
})
class StageComponent {
  readonly width = signal(1000);
  readonly height = signal(800);
  readonly insets = signal<Partial<MkiWindowInsets> | undefined>(undefined);
  readonly dockPosition = signal<MkiWindowDockPosition | undefined>(undefined);
  readonly belowClicks = signal(0);
}

@Component({
  selector: 'test-scope',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope({ defaultSize: { width: 260, height: 180 }, keyboardStep: 7 })],
  template: `
    <div class="scope-stage" style="position: relative; width: 600px; height: 400px">
      <mki-window-host boundary="parent" />
    </div>
  `,
})
class ScopeComponent {
  readonly manager = inject(MkiWindowManager);
  readonly config = inject(MKI_WINDOW_CONFIG);
}

/** A scope whose settings leave some sides and texts undefined. */
@Component({
  selector: 'test-scope-inherits',
  providers: [
    provideMkiWindowScope({
      insets: { left: undefined, bottom: 20 },
      labels: { minimize: undefined, pin: 'Keep' },
    }),
  ],
  template: '',
})
class ScopeInheritsComponent {
  readonly config = inject(MKI_WINDOW_CONFIG);
}

@Component({
  selector: 'test-scoped-stage',
  imports: [MkiWindowHost, ScopeComponent],
  template: `
    <div style="position: relative; width: 1000px; height: 800px">
      <mki-window-host boundary="parent" />
    </div>
    @if (showScope()) {
      <test-scope />
    }
  `,
})
class ScopedStageComponent {
  readonly showScope = signal(true);
  readonly scope = viewChild(ScopeComponent);
}

@Component({
  selector: 'test-templates',
  imports: [MkiWindowHost, MkiWindowDockTemplate, MkiWindowDockItemTemplate],
  template: `
    <div style="position: relative; width: 1000px; height: 800px">
      <mki-window-host boundary="parent">
        @if (replaceDock()) {
          <ng-template mkiWindowDock let-windows let-position="position">
            <nav class="custom-dock" [attr.data-at]="position">
              @for (window of windows; track window.id) {
                <button type="button" class="custom-dock-entry" (click)="window.restore()">
                  {{ window.title() }}
                </button>
              }
            </nav>
          </ng-template>
        }
        <ng-template mkiWindowDockItem let-window>
          <button type="button" class="custom-item" (click)="window.restore()">
            item: {{ window.title() }}
          </button>
        </ng-template>
      </mki-window-host>
    </div>
    <ng-template #icon><i class="custom-icon">*</i></ng-template>
  `,
})
class TemplatesComponent {
  readonly replaceDock = signal(false);
  readonly icon = viewChild.required<TemplateRef<unknown>>('icon');
}

@Component({
  selector: 'test-element-boundary',
  imports: [MkiWindowHost],
  template: `
    <div
      #area
      class="area"
      style="position: absolute; left: 40px; top: 60px; width: 500px; height: 400px; border: 3px solid"
    ></div>
    <mki-window-host [boundary]="area" />
  `,
})
class ElementBoundaryComponent {}

@Component({
  selector: 'test-viewport',
  imports: [MkiWindowHost],
  template: `<mki-window-host />`,
})
class ViewportComponent {}

@Component({
  selector: 'test-routed-page',
  imports: [MkiWindowHost],
  template: `<mki-window-host />`,
})
class RoutedPageComponent {
  readonly manager = inject(MkiWindowManager);
}

@Component({
  selector: 'test-scoped-page',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope()],
  template: `<mki-window-host />`,
})
class ScopedPageComponent {
  readonly manager = inject(MkiWindowManager);
}

@Component({ selector: 'test-other-page', template: 'other' })
class OtherPageComponent {}

/** A scope with a text of its own. */
@Component({
  selector: 'test-scope-texts',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope({ labels: { close: 'Shut' } })],
  template: `<mki-window-host />`,
})
class ScopeTextsComponent {
  readonly manager = inject(MkiWindowManager);
}

/** Settings around the host layer of the global manager. They belong to no manager, so they apply to none. */
@Component({
  selector: 'test-stray-texts',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowConfig({ labels: { close: 'Shut' } })],
  template: `<mki-window-host />`,
})
class StrayTextsComponent {
  readonly manager = inject(MkiWindowManager);
}

function setupRoutes(): Promise<RouterTestingHarness> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'component-scope', component: ScopedPageComponent },
        {
          path: 'route-scope',
          component: RoutedPageComponent,
          providers: provideMkiWindowScope(),
        },
        { path: 'other', component: OtherPageComponent },
      ]),
    ],
  });
  return RouterTestingHarness.create();
}

// ------------------------------------------------------------------ helpers

function setup<T>(
  component: Type<T>,
  providers: (Provider | EnvironmentProviders)[] = [],
): ComponentFixture<T> {
  TestBed.configureTestingModule({ providers });
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return fixture;
}

function setupStage(config?: MkiWindowConfig) {
  const fixture = setup(StageComponent, config ? [provideMkiWindowConfig(config)] : []);
  return { fixture, manager: TestBed.inject(MkiWindowManager), root: fixture.nativeElement as HTMLElement };
}

const wait = (ms = 60): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function frameOf(root: HTMLElement, title: string): HTMLElement {
  const frame = [...root.querySelectorAll<HTMLElement>('.mki-window')].find(
    (element) => element.querySelector('.mki-window-title')?.textContent?.trim() === title,
  );
  if (!frame) {
    throw new Error(`No window titled "${title}".`);
  }
  return frame;
}

const headerOf = (frame: HTMLElement): HTMLElement => frame.querySelector('.mki-window-header')!;
const controlOf = (frame: HTMLElement, action: string): HTMLButtonElement =>
  frame.querySelector(`.mki-window-control[data-action="${action}"]`)!;
const handleOf = (frame: HTMLElement, edge: string): HTMLElement =>
  frame.querySelector(`.mki-window-resize-handle[data-edge="${edge}"]`)!;

function pointer(
  target: Element,
  type: string,
  x: number,
  y: number,
  init: PointerEventInit = {},
): PointerEvent {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    pointerType: 'mouse',
    clientX: x,
    clientY: y,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

/** Presses on the target, moves by the given distance and releases. */
function drag(
  fixture: ComponentFixture<unknown>,
  target: Element,
  dx: number,
  dy: number,
  init: PointerEventInit = {},
): void {
  pointer(target, 'pointerdown', 200, 200, init);
  pointer(target, 'pointermove', 200 + dx, 200 + dy, init);
  pointer(target, 'pointerup', 200 + dx, 200 + dy, init);
  fixture.detectChanges();
}

function key(target: EventTarget, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

const rectOf = (frame: HTMLElement) => ({
  x: parseFloat(frame.style.left),
  y: parseFloat(frame.style.top),
  width: parseFloat(frame.style.width),
  height: parseFloat(frame.style.height),
});

// ------------------------------------------------------------------ specs

describe('Window (rendered)', () => {
  beforeEach(() => (NoteComponent.created = 0));

  describe('state and scope', () => {
    it('W-03: the manager exposes the state as signals', () => {
      const { manager } = setupStage();
      const a = manager.open(NoteComponent, { title: 'A' })!;
      const b = manager.open(NoteComponent, { title: 'B' })!;
      a.minimize();

      expect(manager.windows().map((record) => record.title)).toEqual(['A', 'B']);
      expect(manager.openWindows().map((record) => record.id)).toEqual([b.id]);
      expect(manager.minimizedWindows().map((record) => record.id)).toEqual([a.id]);
      expect(manager.focusedWindow()?.id).toBe(b.id);
      expect(b.focused()).toBeTrue();
      expect(a.focused()).toBeFalse();
    });

    it('W-04: a scoped manager is separate, and its windows go away with the scope', async () => {
      const fixture = setup(ScopedStageComponent);
      const root = fixture.nativeElement as HTMLElement;
      const global = TestBed.inject(MkiWindowManager);
      const scoped = fixture.componentInstance.scope()!.manager;
      expect(scoped).not.toBe(global);

      global.open(NoteComponent, { title: 'Global' });
      const local = scoped.open(NoteComponent, { title: 'Local', pinned: true })!;
      const minimized = scoped.open(NoteComponent, { title: 'Local minimized' })!;
      minimized.minimize();
      fixture.detectChanges();
      expect(frameOf(root, 'Local').closest('test-scope')).not.toBeNull();
      expect(frameOf(root, 'Global').closest('test-scope')).toBeNull();

      fixture.componentInstance.showScope.set(false);
      fixture.detectChanges();

      expect(scoped.windows().length).toBe(0);
      expect(local.isClosed()).toBeTrue();
      expect(await minimized.closed).toBeUndefined();
      expect(root.querySelectorAll('.mki-window').length).toBe(1);
      expect(global.windows().map((record) => record.title)).toEqual(['Global']);
    });

    it('W-04: a scope in the providers of a routed component closes its windows when the page is left', async () => {
      const harness = await setupRoutes();
      const page = await harness.navigateByUrl('/component-scope', ScopedPageComponent);
      const scoped = page.manager;
      expect(scoped).not.toBe(TestBed.inject(MkiWindowManager));
      const ref = scoped.open(NoteComponent, { title: 'Page' })!;
      harness.detectChanges();
      expect(harness.fixture.nativeElement.querySelectorAll('.mki-window').length).toBe(1);

      await harness.navigateByUrl('/other');
      expect(ref.isClosed()).toBeTrue();
      expect(scoped.windows().length).toBe(0);
      expect(await ref.closed).toBeUndefined();
    });

    it('W-04: a scope in the providers of a route outlives leaving the route', async () => {
      // Angular creates the injector of a route once and keeps it after navigating away, so
      // the scope (and its windows) lives until the application ends.
      const harness = await setupRoutes();
      const page = await harness.navigateByUrl('/route-scope', RoutedPageComponent);
      const scoped = page.manager;
      expect(scoped).not.toBe(TestBed.inject(MkiWindowManager));
      const ref = scoped.open(NoteComponent, { title: 'Route' })!;
      harness.detectChanges();

      await harness.navigateByUrl('/other');
      expect(ref.isClosed()).toBeFalse();
      expect(harness.fixture.nativeElement.querySelectorAll('.mki-window').length).toBe(0);

      const again = await harness.navigateByUrl('/route-scope', RoutedPageComponent);
      harness.detectChanges();
      expect(again.manager).toBe(scoped);
      expect(harness.fixture.nativeElement.querySelectorAll('.mki-window').length).toBe(1);
    });

    it('config: per-window options win over the scope, which wins over the global config (W-15, W-45)', () => {
      const fixture = setup(ScopedStageComponent, [
        provideMkiWindowConfig({
          defaultSize: { width: 500, height: 350 },
          keyboardStep: 4,
          keyboardStepLarge: 40,
          labels: { close: 'Shut' },
        }),
      ]);
      const global = TestBed.inject(MkiWindowManager);
      const scope = fixture.componentInstance.scope()!;

      // Global: overrides the built-in default, keeps what it does not mention.
      expect(global.open(NoteComponent)!.size()).toEqual({ width: 500, height: 350 });
      expect(global._config.minSize).toEqual({ width: 200, height: 150 });
      // Scope: overrides the global value, inherits the rest.
      expect(scope.manager.open(NoteComponent)!.size()).toEqual({ width: 260, height: 180 });
      expect(scope.config.keyboardStep).toBe(7);
      expect(scope.config.keyboardStepLarge).toBe(40);
      expect(scope.config.labels.close).toBe('Shut');
      expect(scope.config.labels.minimize).toBe('Minimize');
      // Instance: overrides both.
      expect(
        scope.manager.open(NoteComponent, { size: { width: 300, height: 200 } })!.size(),
      ).toEqual({ width: 300, height: 200 });
    });
  });

  describe('opening', () => {
    it('W-10: open() renders the component with title and data and returns a reference', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'Notes',
        data: { label: 'hello', count: 3 },
        position: { x: 50, y: 60 },
        size: { width: 320, height: 240 },
      });
      fixture.detectChanges();

      expect(ref).toBeInstanceOf(MkiWindowRef);
      const frame = frameOf(root, 'Notes');
      expect(frame.querySelector('.note-label')?.textContent).toBe('hello / 3');
      expect(rectOf(frame)).toEqual({ x: 50, y: 60, width: 320, height: 240 });
    });

    it('W-11: data is checked against the inputs of the content component', () => {
      const { manager } = setupStage();

      // Compile time: these lines only build because the expected errors are reported.
      const typed = (): void => {
        // @ts-expect-error "label" is a string input.
        manager.open(NoteComponent, { data: { label: 42 } });
        // @ts-expect-error "missing" is not a member of the component.
        manager.open(NoteComponent, { data: { missing: true } });
        manager.open(NoteComponent, { data: { label: 'ok', count: 1 } });
      };
      expect(typed).toBeDefined();

      // Run time: a key that is not an input is refused, also when the types were bypassed. The
      // message has the name that the class has in this build; not every build keeps the original.
      expect(() =>
        manager.open(NoteComponent, { data: { windowRef: null } as never }),
      ).toThrowError(new RegExp(`"windowRef" is not an input of ${NoteComponent.name}\\.`));
      expect(() => manager.open(class NotAComponent {})).toThrowError(/is not a component/);
      expect(manager.windows().length).toBe(0);
    });

    it('W-13: opening an existing identifier returns the same reference and one instance', () => {
      const { fixture, manager, root } = setupStage();
      const first = manager.open(NoteComponent, { id: 'notes', title: 'Notes' })!;
      manager.open(NoteComponent, { title: 'Other' });
      first.minimize();
      fixture.detectChanges();

      const second = manager.open(NoteComponent, { id: 'notes', title: 'Ignored' });
      fixture.detectChanges();

      expect(second).toBe(first);
      expect(NoteComponent.created).toBe(2);
      expect(root.querySelectorAll('.mki-window').length).toBe(2);
      expect(first.state()).toBe('open');
      expect(first.focused()).toBeTrue();
    });

    it('W-14: reopening replaces the rendered data only with reopenBehavior "update"', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { id: 'n', title: 'N', data: { label: 'first' } });
      manager.open(NoteComponent, { id: 'n', data: { label: 'second' } });
      fixture.detectChanges();
      expect(frameOf(root, 'N').querySelector('.note-label')?.textContent).toBe('first / 0');

      manager.open(NoteComponent, { id: 'n', data: { label: 'third' }, reopenBehavior: 'update' });
      fixture.detectChanges();
      expect(frameOf(root, 'N').querySelector('.note-label')?.textContent).toBe('third / 0');
      expect(NoteComponent.created).toBe(1);
    });

    it('W-17: a new window is on top, marked focused, and takes the keyboard focus', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A' });
      manager.open(NoteComponent, { title: 'B' });
      fixture.detectChanges();

      const a = frameOf(root, 'A');
      const b = frameOf(root, 'B');
      expect(Number(b.style.zIndex)).toBeGreaterThan(Number(a.style.zIndex));
      expect(b.hasAttribute('data-focused')).toBeTrue();
      expect(document.activeElement).toBe(b);
    });

    it('W-18: changing the title updates the frame', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'Before' })!;
      fixture.detectChanges();
      ref.setTitle('After');
      fixture.detectChanges();
      expect(frameOf(root, 'After').querySelector('.mki-window-title')?.getAttribute('title')).toBe(
        'After',
      );
    });

    it('W-22, W-25: with the reject strategy open() throws a named error at the limit', () => {
      const { manager } = setupStage({ maxWindows: 1, evictionStrategy: rejectWhenFull() });
      expect(manager.open(NoteComponent)).toBeInstanceOf(MkiWindowRef);
      expect(() => manager.open(NoteComponent)).toThrowMatching(
        (error) =>
          error instanceof MkiWindowLimitError &&
          error.name === 'MkiWindowLimitError' &&
          error.maxWindows === 1,
      );
      expect(manager.windows().length).toBe(1);
    });

    it('W-26: tryOpen() returns null at the limit instead of throwing', () => {
      const { manager } = setupStage({ maxWindows: 1, evictionStrategy: rejectWhenFull() });
      const first = manager.tryOpen(NoteComponent, { title: 'A' });
      expect(first).toBeInstanceOf(MkiWindowRef);
      expect(manager.tryOpen(NoteComponent, { title: 'B' })).toBeNull();
      expect(manager.windows().map((record) => record.title)).toEqual(['A']);
    });

    it('W-13, W-24, W-25: opening an existing identifier at the limit neither throws nor evicts', () => {
      const { manager } = setupStage({ maxWindows: 1, evictionStrategy: rejectWhenFull() });
      const first = manager.open(NoteComponent, { id: 'only', title: 'Only' });
      expect(manager.open(NoteComponent, { id: 'only' })).toBe(first);
      expect(manager.tryOpen(NoteComponent, { id: 'only' })).toBe(first);
      expect(manager.windows().length).toBe(1);
    });

    it('W-22: an evicted window is removed from the screen and its reference is closed', async () => {
      const { fixture, manager, root } = setupStage({ maxWindows: 2 });
      const oldest = manager.open(NoteComponent, { title: 'Oldest' })!;
      manager.open(NoteComponent, { title: 'Second' });
      manager.open(NoteComponent, { title: 'Third' });
      fixture.detectChanges();

      expect(await oldest.closed).toBeUndefined();
      expect([...root.querySelectorAll('.mki-window-title')].map((el) => el.textContent?.trim())).toEqual([
        'Second',
        'Third',
      ]);
    });
  });

  describe('focus and stacking', () => {
    it('W-30: pressing the pointer anywhere inside a window raises it', () => {
      const { fixture, manager, root } = setupStage();
      const a = manager.open(NoteComponent, { title: 'A' })!;
      manager.open(NoteComponent, { title: 'B' });
      fixture.detectChanges();

      pointer(frameOf(root, 'A').querySelector('.note-label')!, 'pointerdown', 10, 10);
      fixture.detectChanges();

      expect(manager.focusedWindow()?.id).toBe(a.id);
      expect(Number(frameOf(root, 'A').style.zIndex)).toBe(2);
      expect(Number(frameOf(root, 'B').style.zIndex)).toBe(1);
    });

    it('W-32: closing the top window marks the next one as focused', async () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A' });
      const b = manager.open(NoteComponent, { title: 'B' })!;
      fixture.detectChanges();

      await b.close();
      fixture.detectChanges();

      expect(frameOf(root, 'A').hasAttribute('data-focused')).toBeTrue();
    });

    it('W-34: only the focused window carries data-focused', () => {
      const { fixture, manager, root } = setupStage();
      const a = manager.open(NoteComponent, { title: 'A' })!;
      manager.open(NoteComponent, { title: 'B' });
      fixture.detectChanges();
      expect(frameOf(root, 'A').hasAttribute('data-focused')).toBeFalse();
      expect(frameOf(root, 'B').hasAttribute('data-focused')).toBeTrue();

      a.focus();
      fixture.detectChanges();
      expect(frameOf(root, 'A').hasAttribute('data-focused')).toBeTrue();
      expect(frameOf(root, 'B').hasAttribute('data-focused')).toBeFalse();
      // The stylesheet turns the attribute into something visible.
      expect(getComputedStyle(frameOf(root, 'A')).boxShadow).not.toBe(
        getComputedStyle(frameOf(root, 'B')).boxShadow,
      );
    });

    it('W-91: stacking stays inside the host layer, which exposes a single level', () => {
      const { fixture, manager, root } = setupStage();
      const a = manager.open(NoteComponent, { title: 'A' })!;
      manager.open(NoteComponent, { title: 'B' });
      manager.open(NoteComponent, { title: 'C' });
      fixture.detectChanges();
      const host = root.querySelector<HTMLElement>('.mki-window-host')!;
      const order = () => [...host.querySelectorAll('.mki-window-title')].map((el) => el.textContent?.trim());

      for (let index = 0; index < 20; index++) {
        a.focus();
        manager.focus(manager.windows()[0].id);
      }
      fixture.detectChanges();

      // Raising never moves an element, and z-index never grows beyond the window count.
      expect(order()).toEqual(['A', 'B', 'C']);
      const levels = [...host.querySelectorAll<HTMLElement>('.mki-window')].map((el) => Number(el.style.zIndex));
      expect([...levels].sort()).toEqual([1, 2, 3]);
      expect(host.style.zIndex).toBe('var(--mki-window-host-z, 1000)');
      expect(getComputedStyle(host).zIndex).toBe('1000');
      host.style.setProperty('--mki-window-host-z', '42');
      expect(getComputedStyle(host).zIndex).toBe('42');
    });
  });

  describe('moving', () => {
    it('W-40: only the drag handle moves the window, and controls do not start a drag', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');

      drag(fixture, frame.querySelector('.mki-window-body')!, 40, 30);
      expect(ref.position()).toEqual({ x: 100, y: 100 });

      drag(fixture, controlOf(frame, 'minimize'), 40, 30);
      expect(ref.position()).toEqual({ x: 100, y: 100 });

      drag(fixture, headerOf(frame), 40, 30);
      expect(ref.position()).toEqual({ x: 140, y: 130 });
    });

    it('W-40: a content component can provide its own drag handle', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(CustomHandleComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      drag(fixture, root.querySelector('.custom-handle')!, 25, 15);
      expect(ref.position()).toEqual({ x: 125, y: 115 });
    });

    it('W-41: dragging stops at the boundary', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();

      drag(fixture, headerOf(frameOf(root, 'A')), -5000, -5000);
      expect(ref.position()).toEqual({ x: 0, y: 0 });

      drag(fixture, headerOf(frameOf(root, 'A')), 5000, 5000);
      expect(ref.position()).toEqual({ x: 600, y: 500 });
    });

    it('W-42: a drag is only visual until release, then the offset becomes the position', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');
      const header = headerOf(frame);
      // The manager hands every stored change to the window reference: one call per change.
      const commits = spyOn(ref as MkiWindowRefImpl, '_update').and.callThrough();

      pointer(header, 'pointerdown', 200, 200);
      pointer(header, 'pointermove', 260, 240);
      fixture.detectChanges();

      expect(frame.hasAttribute('data-dragging')).toBeTrue();
      expect(frame.style.transform).toBe('translate3d(60px, 40px, 0px)');
      expect(rectOf(frame).x).toBe(100);
      expect(ref.position()).toEqual({ x: 100, y: 100 });
      expect(commits).not.toHaveBeenCalled();

      pointer(header, 'pointerup', 260, 240);
      fixture.detectChanges();

      // Offset folded into the position and reset: no double displacement.
      expect(frame.hasAttribute('data-dragging')).toBeFalse();
      expect(frame.style.transform).toBe('');
      expect(rectOf(frame)).toEqual(jasmine.objectContaining({ x: 160, y: 140 }));
      expect(ref.position()).toEqual({ x: 160, y: 140 });
      expect(commits).toHaveBeenCalledTimes(1);

      // The next drag starts from the new position without a jump.
      drag(fixture, header, 10, 10);
      expect(ref.position()).toEqual({ x: 170, y: 150 });
    });

    it('W-42: ending a drag or a resize does not replay the opening animation', async () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } });
      fixture.detectChanges();
      const frame = frameOf(root, 'A');
      await Promise.all(frame.getAnimations().map((animation) => animation.finished));
      expect(frame.getAnimations().length).toBe(0);

      drag(fixture, headerOf(frame), 30, 30);
      expect(frame.getAnimations().length).toBe(0);
      drag(fixture, handleOf(frame, 'se'), 30, 30);
      expect(frame.getAnimations().length).toBe(0);
    });

    it('W-42: a cancelled drag puts the window back', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      const header = headerOf(frameOf(root, 'A'));

      pointer(header, 'pointerdown', 200, 200);
      pointer(header, 'pointermove', 300, 300);
      pointer(header, 'pointercancel', 300, 300);
      fixture.detectChanges();

      expect(ref.position()).toEqual({ x: 100, y: 100 });
      expect(frameOf(root, 'A').style.transform).toBe('');
    });

    it('W-43: when the boundary shrinks every window is pulled back inside', async () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 600, y: 500 } })!;
      fixture.detectChanges();
      await wait();
      expect(ref.position()).toEqual({ x: 600, y: 500 });

      fixture.componentInstance.width.set(700);
      fixture.componentInstance.height.set(500);
      fixture.detectChanges();
      await wait();
      fixture.detectChanges();

      expect(ref.position()).toEqual({ x: 300, y: 200 });
      const stage = root.querySelector('.stage')!.getBoundingClientRect();
      const header = headerOf(frameOf(root, 'A')).getBoundingClientRect();
      expect(header.left).toBeGreaterThanOrEqual(stage.left);
      expect(header.right).toBeLessThanOrEqual(stage.right);
      expect(header.top).toBeGreaterThanOrEqual(stage.top);
      expect(header.bottom).toBeLessThanOrEqual(stage.bottom);
    });

    it('W-44: mouse, touch and pen all move a window', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      const header = headerOf(frameOf(root, 'A'));

      drag(fixture, header, 10, 0, { pointerType: 'mouse' });
      drag(fixture, header, 10, 0, { pointerType: 'touch', pointerId: 7 });
      drag(fixture, header, 10, 0, { pointerType: 'pen', pointerId: 9 });

      expect(ref.position()).toEqual({ x: 130, y: 100 });
      // Without this a touch drag would scroll the page instead.
      expect(header.style.touchAction).toBe('none');
    });

    it('W-44: a secondary button or a second finger does not start a drag', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      const header = headerOf(frameOf(root, 'A'));

      drag(fixture, header, 30, 30, { button: 2 });
      drag(fixture, header, 30, 30, { isPrimary: false, pointerType: 'touch' });
      expect(ref.position()).toEqual({ x: 100, y: 100 });
    });

    it('W-45: arrow keys on the focused drag handle move the window, Shift takes larger steps', () => {
      const { fixture, manager, root } = setupStage({ keyboardStep: 12, keyboardStepLarge: 80 });
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      const header = headerOf(frameOf(root, 'A'));
      expect(header.tabIndex).toBe(0);
      header.focus();
      expect(document.activeElement).toBe(header);

      expect(key(header, 'ArrowRight').defaultPrevented).toBeTrue();
      key(header, 'ArrowDown');
      expect(ref.position()).toEqual({ x: 112, y: 112 });

      key(header, 'ArrowLeft', { shiftKey: true });
      key(header, 'ArrowUp', { shiftKey: true });
      expect(ref.position()).toEqual({ x: 32, y: 32 });

      // The boundary applies to the keyboard too.
      key(header, 'ArrowLeft', { shiftKey: true });
      expect(ref.position()).toEqual({ x: 0, y: 32 });
    });

    it('W-45: the default steps are 10 and 50', () => {
      const { manager } = setupStage();
      expect(manager._config.keyboardStep).toBe(10);
      expect(manager._config.keyboardStepLarge).toBe(50);
    });

    it('W-46: a window opened as not movable ignores pointer and keyboard moves', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        position: { x: 100, y: 100 },
        movable: false,
      })!;
      fixture.detectChanges();
      const header = headerOf(frameOf(root, 'A'));

      drag(fixture, header, 50, 50);
      key(header, 'ArrowRight');
      expect(ref.position()).toEqual({ x: 100, y: 100 });
    });
  });

  describe('resizing', () => {
    it('W-50: eight resize handles are rendered, and the enabled edges can be limited', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'All' });
      manager.open(NoteComponent, { title: 'Some', resizeEdges: ['e', 's', 'se'] });
      fixture.detectChanges();

      const edges = (title: string) =>
        [...frameOf(root, title).querySelectorAll('.mki-window-resize-handle')].map((el) =>
          el.getAttribute('data-edge'),
        );
      expect(edges('All')).toEqual([...MKI_WINDOW_RESIZE_EDGES]);
      expect(edges('Some')).toEqual(['e', 's', 'se']);
    });

    it('W-50: dragging each handle resizes from that edge', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        position: { x: 300, y: 200 },
        size: { width: 400, height: 300 },
      })!;
      fixture.detectChanges();
      const expected: Record<MkiWindowResizeEdge, number[]> = {
        n: [300, 180, 400, 320],
        ne: [300, 180, 430, 320],
        e: [300, 200, 430, 300],
        se: [300, 200, 430, 280],
        s: [300, 200, 400, 280],
        sw: [330, 200, 370, 280],
        w: [330, 200, 370, 300],
        nw: [330, 180, 370, 320],
      };
      for (const edge of MKI_WINDOW_RESIZE_EDGES) {
        manager._setRect(ref.id, { x: 300, y: 200, width: 400, height: 300 });
        fixture.detectChanges();
        drag(fixture, handleOf(frameOf(root, 'A'), edge), 30, -20);
        const { position, size } = ref.record();
        expect([position.x, position.y, size.width, size.height]).withContext(edge).toEqual(expected[edge]);
      }
    });

    it('W-51, W-52: a pointer resize stops at the size limits and at the boundary', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        position: { x: 300, y: 200 },
        size: { width: 400, height: 300 },
        minSize: { width: 250, height: 180 },
      })!;
      fixture.detectChanges();

      drag(fixture, handleOf(frameOf(root, 'A'), 'se'), -5000, -5000);
      expect(ref.size()).toEqual({ width: 250, height: 180 });

      drag(fixture, handleOf(frameOf(root, 'A'), 'se'), 5000, 5000);
      expect(ref.size()).toEqual({ width: 700, height: 600 });
      expect(ref.position()).toEqual({ x: 300, y: 200 });

      drag(fixture, handleOf(frameOf(root, 'A'), 'nw'), -5000, -5000);
      expect(ref.record()).toEqual(
        jasmine.objectContaining({ position: { x: 0, y: 0 }, size: { width: 1000, height: 800 } }),
      );
    });

    it('W-53: a resize shows live and is stored only on release', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        position: { x: 100, y: 100 },
        size: { width: 400, height: 300 },
      })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');
      const handle = handleOf(frame, 'e');

      pointer(handle, 'pointerdown', 500, 200);
      pointer(handle, 'pointermove', 560, 200);
      fixture.detectChanges();

      expect(frame.hasAttribute('data-resizing')).toBeTrue();
      expect(rectOf(frame).width).toBe(460);
      expect(ref.size()).toEqual({ width: 400, height: 300 });

      pointer(handle, 'pointerup', 560, 200);
      fixture.detectChanges();

      expect(frame.hasAttribute('data-resizing')).toBeFalse();
      expect(ref.size()).toEqual({ width: 460, height: 300 });
      expect(rectOf(frame).width).toBe(460);
    });

    it('W-53: a cancelled resize puts the window back', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        position: { x: 100, y: 100 },
        size: { width: 400, height: 300 },
      })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');
      const handle = handleOf(frame, 'nw');

      pointer(handle, 'pointerdown', 100, 100);
      pointer(handle, 'pointermove', 60, 70);
      expect(rectOf(frame)).toEqual({ x: 60, y: 70, width: 440, height: 330 });
      pointer(handle, 'pointercancel', 60, 70);

      // No change detection has run yet: the frame itself shows the stored geometry again.
      expect(rectOf(frame)).toEqual({ x: 100, y: 100, width: 400, height: 300 });
      fixture.detectChanges();
      expect(rectOf(frame)).toEqual({ x: 100, y: 100, width: 400, height: 300 });
      expect(ref.position()).toEqual({ x: 100, y: 100 });
      expect(ref.size()).toEqual({ width: 400, height: 300 });
      expect(frame.hasAttribute('data-resizing')).toBeFalse();
      expect(document.documentElement.hasAttribute('data-mki-window-resizing')).toBeFalse();
    });

    it('W-54: during a resize the document keeps the resize cursor, nothing is selected or dragged', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } });
      fixture.detectChanges();
      const frame = frameOf(root, 'A');
      const handle = handleOf(frame, 'ne');

      const down = pointer(handle, 'pointerdown', 500, 100);
      pointer(handle, 'pointermove', 520, 90);
      fixture.detectChanges();

      // The default action (text selection) is cancelled.
      expect(down.defaultPrevented).toBeTrue();
      expect(document.documentElement.getAttribute('data-mki-window-resizing')).toBe('ne');
      expect(getComputedStyle(document.body).cursor).toBe('nesw-resize');
      const style = getComputedStyle(frame.querySelector('.note-label')!);
      // Safari knows the property by its prefixed name only.
      expect(style.getPropertyValue('user-select') || style.getPropertyValue('-webkit-user-select')).toBe('none');
      expect(frame.hasAttribute('data-dragging')).toBeFalse();
      expect(frame.style.transform).toBe('');

      pointer(handle, 'pointerup', 520, 90);
      fixture.detectChanges();
      expect(document.documentElement.hasAttribute('data-mki-window-resizing')).toBeFalse();
      expect(getComputedStyle(document.body).cursor).not.toBe('nesw-resize');
    });

    it('W-55: touch and pen resize, and Alt plus arrow keys resize from the keyboard', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        position: { x: 100, y: 100 },
        size: { width: 400, height: 300 },
      })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');

      drag(fixture, handleOf(frame, 'e'), 20, 0, { pointerType: 'touch', pointerId: 4 });
      drag(fixture, handleOf(frame, 's'), 0, 20, { pointerType: 'pen', pointerId: 5 });
      expect(ref.size()).toEqual({ width: 420, height: 320 });
      expect(handleOf(frame, 'e').style.touchAction).toBe('none');

      const header = headerOf(frame);
      key(header, 'ArrowRight', { altKey: true });
      key(header, 'ArrowDown', { altKey: true });
      expect(ref.size()).toEqual({ width: 430, height: 330 });
      key(header, 'ArrowLeft', { altKey: true, shiftKey: true });
      key(header, 'ArrowUp', { altKey: true, shiftKey: true });
      expect(ref.size()).toEqual({ width: 380, height: 280 });
      expect(ref.position()).toEqual({ x: 100, y: 100 });
    });

    it('W-56: a window opened as not resizable has no handles and ignores keyboard resizing', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', resizable: false })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');

      expect(frame.querySelectorAll('.mki-window-resize-handle').length).toBe(0);
      key(headerOf(frame), 'ArrowRight', { altKey: true });
      expect(ref.size()).toEqual({ width: 400, height: 300 });
    });
  });

  describe('pinning', () => {
    it('W-60: a pinned window cannot be moved or closed', async () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      fixture.detectChanges();
      controlOf(frameOf(root, 'A'), 'pin').click();
      fixture.detectChanges();
      expect(ref.pinned()).toBeTrue();

      const header = headerOf(frameOf(root, 'A'));
      drag(fixture, header, 50, 50);
      key(header, 'ArrowRight');
      expect(ref.position()).toEqual({ x: 100, y: 100 });

      controlOf(frameOf(root, 'A'), 'close').click();
      await wait(0);
      expect(manager.windows().length).toBe(1);
    });

    it('W-61: a pinned window can still be resized and minimized', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        pinned: true,
        position: { x: 100, y: 100 },
      })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');

      drag(fixture, handleOf(frame, 'e'), 40, 0);
      expect(ref.size().width).toBe(440);

      controlOf(frame, 'minimize').click();
      expect(ref.state()).toBe('minimized');
    });

    it('W-62: the close control of a pinned window is disabled, explains why, and does nothing', async () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A', pinned: true })!;
      fixture.detectChanges();
      const close = controlOf(frameOf(root, 'A'), 'close');
      const explanation = manager._config.labels.closeDisabled;

      expect(close.getAttribute('aria-disabled')).toBe('true');
      expect(close.getAttribute('title')).toBe(explanation);
      const described = document.getElementById(close.getAttribute('aria-describedby')!);
      expect(described?.textContent).toBe(explanation);
      // Still a real, focusable button: the state is not only a look.
      expect(close.disabled).toBeFalse();

      close.click();
      expect(await ref.close()).toBeFalse();
      expect(ref.isClosed()).toBeFalse();

      ref.setPinned(false);
      fixture.detectChanges();
      expect(close.hasAttribute('aria-disabled')).toBeFalse();
      expect(close.hasAttribute('aria-describedby')).toBeFalse();
      expect(await ref.close()).toBeTrue();
    });

    it('W-63: a pinned window carries data-pinned and a pressed pin control', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A' })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');
      const pin = controlOf(frame, 'pin');
      expect(frame.hasAttribute('data-pinned')).toBeFalse();
      expect(pin.getAttribute('aria-pressed')).toBe('false');
      const plain = getComputedStyle(headerOf(frame)).boxShadow;

      ref.togglePin();
      fixture.detectChanges();

      expect(frame.hasAttribute('data-pinned')).toBeTrue();
      expect(pin.getAttribute('aria-pressed')).toBe('true');
      expect(getComputedStyle(headerOf(frame)).boxShadow).not.toBe(plain);
    });

    it('W-64: the content component reads the pinned state of its own window', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A' })!;
      fixture.detectChanges();
      const text = () => frameOf(root, 'A').querySelector('.note-pinned')?.textContent;
      expect(text()).toBe('free');

      ref.setPinned(true);
      fixture.detectChanges();
      expect(text()).toBe('pinned');
    });
  });

  describe('minimizing and the dock', () => {
    it('W-70: minimizing and restoring keeps the content instance and its inner state', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, {
        title: 'A',
        position: { x: 120, y: 90 },
        size: { width: 320, height: 260 },
      })!;
      fixture.detectChanges();
      const field = frameOf(root, 'A').querySelector<HTMLInputElement>('.note-field')!;
      const scroller = frameOf(root, 'A').querySelector<HTMLElement>('.note-scroll')!;
      field.value = 'typed text';
      scroller.scrollTop = 140;

      ref.minimize();
      fixture.detectChanges();
      expect(root.contains(field)).toBeTrue();
      ref.restore();
      fixture.detectChanges();

      expect(NoteComponent.created).toBe(1);
      expect(frameOf(root, 'A').querySelector('.note-field')).toBe(field);
      expect(field.value).toBe('typed text');
      expect(scroller.scrollTop).toBe(140);
      expect(rectOf(frameOf(root, 'A'))).toEqual({ x: 120, y: 90, width: 320, height: 260 });
    });

    it('W-71: a minimized window takes no focus and is hidden from assistive technology', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A' })!;
      fixture.detectChanges();
      const frame = frameOf(root, 'A');
      const field = frame.querySelector<HTMLInputElement>('.note-field')!;
      field.focus();
      expect(document.activeElement).toBe(field);

      ref.minimize();
      fixture.detectChanges();

      expect(frame.getAttribute('data-state')).toBe('minimized');
      expect(frame.hasAttribute('inert')).toBeTrue();
      expect(frame.getAttribute('aria-hidden')).toBe('true');
      expect(frame.style.visibility).toBe('hidden');
      expect(frame.contains(document.activeElement)).toBeFalse();
      field.focus();
      expect(document.activeElement).not.toBe(field);
    });

    it('W-72: restoring puts the window on top and moves the keyboard focus into it', () => {
      const { fixture, manager, root } = setupStage();
      const a = manager.open(NoteComponent, { title: 'A' })!;
      manager.open(NoteComponent, { title: 'B' });
      a.minimize();
      fixture.detectChanges();

      a.restore();
      fixture.detectChanges();

      const frame = frameOf(root, 'A');
      expect(frame.getAttribute('data-state')).toBe('open');
      expect(frame.hasAttribute('inert')).toBeFalse();
      expect(Number(frame.style.zIndex)).toBe(2);
      expect(document.activeElement).toBe(frame);
    });

    it('W-73: the dock lists the minimized windows and is absent when there are none', () => {
      const { fixture, manager, root } = setupStage();
      const a = manager.open(NoteComponent, { title: 'A' })!;
      const b = manager.open(NoteComponent, { title: 'B' })!;
      fixture.detectChanges();
      expect(root.querySelector('.mki-window-dock')).toBeNull();

      a.minimize();
      b.minimize();
      fixture.detectChanges();
      const titles = [...root.querySelectorAll('.mki-window-dock-title')].map((el) => el.textContent?.trim());
      expect(titles).toEqual(['A', 'B']);
      expect(root.querySelector('.mki-window-dock-list')?.tagName).toBe('UL');

      a.restore();
      b.restore();
      fixture.detectChanges();
      expect(root.querySelector('.mki-window-dock')).toBeNull();
    });

    it('W-74: the dock shows the count, starts expanded, collapses, and scrolls when long', () => {
      const { fixture, manager, root } = setupStage();
      for (let index = 0; index < 3; index++) {
        manager.open(NoteComponent, { title: `W${index}` })!.minimize();
      }
      fixture.detectChanges();
      const dock = root.querySelector<HTMLElement>('.mki-window-dock')!;
      const header = dock.querySelector<HTMLButtonElement>('.mki-window-dock-header')!;

      expect(dock.querySelector('.mki-window-dock-count')?.textContent?.trim()).toBe('3');
      expect(dock.hasAttribute('data-expanded')).toBeTrue();
      expect(header.getAttribute('aria-expanded')).toBe('true');
      const list = dock.querySelector<HTMLElement>('.mki-window-dock-list')!;
      expect(header.getAttribute('aria-controls')).toBe(list.id);
      expect(getComputedStyle(list).overflowY).toBe('auto');
      expect(getComputedStyle(list).maxHeight).not.toBe('none');

      header.click();
      fixture.detectChanges();
      expect(dock.hasAttribute('data-expanded')).toBeFalse();
      expect(header.getAttribute('aria-expanded')).toBe('false');
      expect(dock.querySelector('.mki-window-dock-list')).toBeNull();
      expect(dock.querySelector('.mki-window-dock-count')?.textContent?.trim()).toBe('3');

      header.click();
      fixture.detectChanges();
      expect(dock.querySelectorAll('.mki-window-dock-item').length).toBe(3);
    });

    it('W-75: a dock row shows icon, title and pin marker, and exposes the full title', () => {
      const { fixture, manager, root } = setupStage();
      const longTitle = 'A very long window title that cannot possibly fit into the dock row';
      manager.open(NoteComponent, { title: longTitle, icon: 'N', pinned: true })!.minimize();
      manager.open(NoteComponent, { title: 'Plain' })!.minimize();
      fixture.detectChanges();
      const [first, second] = [...root.querySelectorAll<HTMLElement>('.mki-window-dock-item')];

      expect(first.querySelector('.mki-window-icon')?.textContent).toBe('N');
      expect(first.querySelector('.mki-window-dock-title')?.textContent?.trim()).toBe(longTitle);
      expect(first.querySelector('.mki-window-dock-restore')?.getAttribute('title')).toBe(longTitle);
      expect(first.hasAttribute('data-pinned')).toBeTrue();
      expect(first.querySelector('.mki-window-dock-pin')?.getAttribute('aria-label')).toBe('Pinned');
      // The stylesheet truncates the title.
      const title = first.querySelector<HTMLElement>('.mki-window-dock-title')!;
      expect(getComputedStyle(title).textOverflow).toBe('ellipsis');
      expect(title.scrollWidth).toBeGreaterThan(title.clientWidth);

      expect(second.querySelector('.mki-window-icon')).toBeNull();
      expect(second.querySelector('.mki-window-dock-pin')).toBeNull();
      expect(second.hasAttribute('data-pinned')).toBeFalse();
    });

    it('W-76: activating a dock row restores its window', () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A' })!;
      ref.minimize();
      fixture.detectChanges();

      root.querySelector<HTMLButtonElement>('.mki-window-dock-restore')!.click();
      fixture.detectChanges();

      expect(ref.state()).toBe('open');
      expect(root.querySelector('.mki-window-dock')).toBeNull();
      expect(document.activeElement).toBe(frameOf(root, 'A'));
    });

    it('W-77: restore and close are two separate buttons, and close is disabled while pinned', async () => {
      const { fixture, manager, root } = setupStage();
      const pinned = manager.open(NoteComponent, { title: 'Pinned', pinned: true })!;
      const free = manager.open(NoteComponent, { title: 'Free' })!;
      pinned.minimize();
      free.minimize();
      fixture.detectChanges();
      const [pinnedRow, freeRow] = [...root.querySelectorAll<HTMLElement>('.mki-window-dock-item')];

      for (const row of [pinnedRow, freeRow]) {
        const buttons = [...row.querySelectorAll('button')];
        expect(buttons.length).toBe(2);
        // Siblings, never one button inside another.
        expect(buttons.every((button) => button.parentElement === row)).toBeTrue();
        expect(buttons.every((button) => button.tabIndex === 0)).toBeTrue();
      }
      const pinnedClose = pinnedRow.querySelector<HTMLButtonElement>('.mki-window-dock-close')!;
      expect(pinnedClose.getAttribute('aria-disabled')).toBe('true');
      expect(pinnedClose.getAttribute('title')).toBe(manager._config.labels.closeDisabled);
      expect(pinnedClose.getAttribute('aria-label')).toBe('Close Pinned');

      pinnedClose.click();
      freeRow.querySelector<HTMLButtonElement>('.mki-window-dock-close')!.click();
      await free.closed;
      fixture.detectChanges();

      expect(manager.windows().map((record) => record.title)).toEqual(['Pinned']);
      expect(pinned.state()).toBe('minimized');
    });

    it('config: the dock shows the texts of the manager whose windows it lists, as the title bars do (W-04, W-77)', () => {
      const closeTexts = (component: Type<{ readonly manager: MkiWindowManager }>): (string | null)[] => {
        const fixture = setup(component);
        const { manager } = fixture.componentInstance;
        manager.open(NoteComponent, { title: 'Open' });
        manager.open(NoteComponent, { title: 'Minimized' })!.minimize();
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const texts = [
          controlOf(frameOf(root, 'Open'), 'close').getAttribute('title'),
          root.querySelector('.mki-window-dock-close')!.getAttribute('title'),
        ];
        TestBed.resetTestingModule();
        return texts;
      };

      expect(closeTexts(ScopeTextsComponent)).withContext('the settings of a scope').toEqual(['Shut', 'Shut']);
      // Settings are read by a manager. Around the host layer alone they change neither text, and never only one.
      expect(closeTexts(StrayTextsComponent)).withContext('settings without a scope').toEqual(['Close', 'Close']);
    });

    it('W-62, W-77: the dock close button of a pinned window explains why it does nothing', () => {
      const { fixture, manager, root } = setupStage();
      const pinned = manager.open(NoteComponent, { title: 'Pinned', pinned: true })!;
      manager.open(NoteComponent, { title: 'Free' })!.minimize();
      pinned.minimize();
      fixture.detectChanges();
      const dock = root.querySelector<HTMLElement>('.mki-window-dock')!;
      const closeOf = (title: string): HTMLElement =>
        dock.querySelector<HTMLElement>(`.mki-window-dock-close[aria-label="Close ${title}"]`)!;

      const hint = document.getElementById(closeOf('Pinned').getAttribute('aria-describedby')!)!;
      expect(hint.textContent).toBe(manager._config.labels.closeDisabled);
      // Read by assistive technology through the reference only, and part of the dock.
      expect(hint.hidden).toBeTrue();
      expect(dock.contains(hint)).toBeTrue();
      expect(document.querySelectorAll(`[id="${hint.id}"]`).length).toBe(1);
      expect(closeOf('Free').hasAttribute('aria-describedby')).toBeFalse();

      pinned.setPinned(false);
      fixture.detectChanges();
      expect(closeOf('Pinned').hasAttribute('aria-describedby')).toBeFalse();
    });

    it('W-78: the dock corner is configurable, by config and by input', () => {
      const { fixture, manager, root } = setupStage({ dockPosition: 'top-left' });
      manager.open(NoteComponent, { title: 'A' })!.minimize();
      fixture.detectChanges();
      const dock = root.querySelector<HTMLElement>('.mki-window-dock')!;
      const host = root.querySelector<HTMLElement>('.mki-window-host')!;
      expect(dock.getAttribute('data-position')).toBe('top-left');
      expect(dock.getBoundingClientRect().left - host.getBoundingClientRect().left).toBeLessThan(100);

      fixture.componentInstance.dockPosition.set('bottom-right');
      fixture.detectChanges();
      expect(dock.getAttribute('data-position')).toBe('bottom-right');
      expect(host.getBoundingClientRect().right - dock.getBoundingClientRect().right).toBeLessThan(100);
      expect(host.getBoundingClientRect().bottom - dock.getBoundingClientRect().bottom).toBeLessThan(100);
    });

    it('W-78: templates replace a dock row or the whole dock', () => {
      const fixture = setup(TemplatesComponent);
      const root = fixture.nativeElement as HTMLElement;
      const manager = TestBed.inject(MkiWindowManager);
      const ref = manager.open(NoteComponent, { title: 'A', icon: fixture.componentInstance.icon() })!;
      fixture.detectChanges();
      expect(frameOf(root, 'A').querySelector('.mki-window-icon .custom-icon')).not.toBeNull();

      ref.minimize();
      fixture.detectChanges();
      const item = root.querySelector<HTMLButtonElement>('.mki-window-dock-item .custom-item')!;
      expect(item.textContent?.trim()).toBe('item: A');
      expect(root.querySelector('.mki-window-dock-restore')).toBeNull();
      item.click();
      expect(ref.state()).toBe('open');

      ref.minimize();
      fixture.componentInstance.replaceDock.set(true);
      fixture.detectChanges();
      expect(root.querySelector('.mki-window-dock')).toBeNull();
      const custom = root.querySelector<HTMLElement>('.custom-dock')!;
      expect(custom.getAttribute('data-at')).toBe('bottom-right');
      // The layer lets the pointer through; the custom dock takes it back without extra styles.
      expect(getComputedStyle(custom).pointerEvents).toBe('auto');
      custom.querySelector<HTMLButtonElement>('.custom-dock-entry')!.click();
      expect(ref.state()).toBe('open');
    });
  });

  describe('closing', () => {
    it('W-80: the reference reports the closed window together with the result', async () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open<NoteComponent, string>(NoteComponent, { title: 'A' })!;
      fixture.detectChanges();
      // The content closes its own window with a value.
      const content = ref as MkiWindowRef<NoteComponent, string>;

      expect(await content.close('saved')).toBeTrue();
      fixture.detectChanges();

      expect(await ref.closed).toBe('saved');
      expect(ref.isClosed()).toBeTrue();
      expect(root.querySelector('.mki-window')).toBeNull();
      expect(manager.get(ref.id)).toBeUndefined();
    });

    it('W-81: a close guard that refuses keeps the window on screen', async () => {
      const { fixture, manager, root } = setupStage();
      const ref = manager.open(NoteComponent, { title: 'A' })!;
      fixture.detectChanges();
      let allow = false;
      const guard = jasmine.createSpy('guard').and.callFake(async () => allow);
      ref.addCloseGuard(guard);

      controlOf(frameOf(root, 'A'), 'close').click();
      await wait(0);
      fixture.detectChanges();
      expect(guard).toHaveBeenCalledTimes(1);
      expect(root.querySelector('.mki-window')).not.toBeNull();
      expect(await ref.close()).toBeFalse();

      allow = true;
      expect(await ref.close()).toBeTrue();
    });

    it('W-82: closeAll leaves the pinned windows', async () => {
      const { manager } = setupStage();
      manager.open(NoteComponent, { title: 'A' });
      manager.open(NoteComponent, { title: 'B', pinned: true });
      manager.open(NoteComponent, { title: 'C' })!.minimize();

      await manager.closeAll();

      expect(manager.windows().map((record) => record.title)).toEqual(['B']);
    });

    it('W-83: forceCloseAll removes everything and skips the close guards', () => {
      const { fixture, manager, root } = setupStage();
      const guard = jasmine.createSpy('guard').and.returnValue(false);
      manager.open(NoteComponent, { title: 'A' })!.addCloseGuard(guard);
      manager.open(NoteComponent, { title: 'B', pinned: true });
      manager.open(NoteComponent, { title: 'C' })!.minimize();

      manager.forceCloseAll();
      fixture.detectChanges();

      expect(manager.windows().length).toBe(0);
      expect(guard).not.toHaveBeenCalled();
      expect(root.querySelector('.mki-window, .mki-window-dock')).toBeNull();
    });

    it('W-84: minimizeAll sends every open window to the dock', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A' });
      manager.open(NoteComponent, { title: 'B', pinned: true });
      manager.minimizeAll();
      fixture.detectChanges();

      expect(manager.openWindows().length).toBe(0);
      expect(root.querySelectorAll('.mki-window-dock-item').length).toBe(2);
    });
  });

  describe('host layer', () => {
    it('W-90: the layer lets the pointer through, windows do not', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A', position: { x: 20, y: 60 }, size: { width: 300, height: 200 } });
      fixture.detectChanges();
      const host = root.querySelector<HTMLElement>('.mki-window-host')!;
      const below = root.querySelector<HTMLButtonElement>('.below')!;
      const frame = frameOf(root, 'A');
      below.scrollIntoView();

      expect(getComputedStyle(host).pointerEvents).toBe('none');
      expect(getComputedStyle(frame).pointerEvents).toBe('auto');

      // The layer covers the button, yet the button is what the pointer hits.
      const hostBox = host.getBoundingClientRect();
      const box = below.getBoundingClientRect();
      expect(hostBox.left).toBeLessThanOrEqual(box.left);
      expect(hostBox.right).toBeGreaterThanOrEqual(box.right);
      expect(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)).toBe(below);
      below.click();
      expect(fixture.componentInstance.belowClicks()).toBe(1);

      const frameBox = frame.getBoundingClientRect();
      const hit = document.elementFromPoint(frameBox.left + 150, frameBox.top + 100);
      expect(frame.contains(hit)).toBeTrue();
    });

    it('W-92: the boundary can be the parent element', () => {
      const { manager, root } = setupStage();
      const host = root.querySelector<HTMLElement>('.mki-window-host')!;
      const stage = root.querySelector<HTMLElement>('.stage')!.getBoundingClientRect();
      const box = host.getBoundingClientRect();

      expect(host.getAttribute('data-boundary')).toBe('parent');
      expect(getComputedStyle(host).position).toBe('absolute');
      expect([box.left, box.top, box.width, box.height]).toEqual([stage.left, stage.top, 1000, 800]);
      expect(manager._area()).toEqual({ x: 0, y: 0, width: 1000, height: 800 });
    });

    it('W-92: the boundary can be any element, which the layer then follows', async () => {
      const fixture = setup(ElementBoundaryComponent);
      const root = fixture.nativeElement as HTMLElement;
      const manager = TestBed.inject(MkiWindowManager);
      fixture.detectChanges();
      await wait();
      fixture.detectChanges();
      const host = root.querySelector<HTMLElement>('.mki-window-host')!;
      const area = root.querySelector<HTMLElement>('.area')!;
      const box = area.getBoundingClientRect();

      expect(host.getAttribute('data-boundary')).toBe('element');
      // The padding box of the element: inside its 3px border.
      const hostBox = host.getBoundingClientRect();
      expect([hostBox.left, hostBox.top, hostBox.width, hostBox.height]).toEqual([
        box.left + 3,
        box.top + 3,
        500,
        400,
      ]);
      // Following an element: left, top, width and height, but no right or bottom.
      expect([host.style.right, host.style.bottom]).toEqual(['', '']);
      expect(manager._area()).toEqual({ x: 0, y: 0, width: 500, height: 400 });

      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 900, y: 900 } })!;
      expect(ref.position()).toEqual({ x: 100, y: 100 });

      area.style.left = '90px';
      area.style.width = '450px';
      window.dispatchEvent(new Event('resize'));
      await wait();
      fixture.detectChanges();
      expect(host.getBoundingClientRect().left).toBe(area.getBoundingClientRect().left + 3);
      expect(ref.position()).toEqual({ x: 50, y: 100 });
    });

    it('W-92: the default boundary is the viewport', () => {
      const fixture = setup(ViewportComponent);
      const host = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.mki-window-host')!;
      const box = host.getBoundingClientRect();

      expect(host.getAttribute('data-boundary')).toBe('viewport');
      expect(getComputedStyle(host).position).toBe('fixed');
      expect([box.left, box.top]).toEqual([0, 0]);
      expect(TestBed.inject(MkiWindowManager)._area()).toEqual({
        x: 0,
        y: 0,
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      });
    });

    it('W-93: reserved insets keep windows out, also after they change', () => {
      const { fixture, manager } = setupStage();
      fixture.componentInstance.insets.set({ top: 48, left: 200 });
      fixture.detectChanges();
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 0, y: 0 } })!;
      expect(manager._area()).toEqual({ x: 200, y: 48, width: 800, height: 752 });
      expect(ref.position()).toEqual({ x: 200, y: 48 });

      fixture.componentInstance.insets.set({ top: 100, left: 300, right: 500 });
      fixture.detectChanges();
      expect(ref.position()).toEqual({ x: 300, y: 100 });

      // A window cannot be resized into a reserved area either.
      fixture.detectChanges();
      drag(fixture, handleOf(frameOf(fixture.nativeElement, 'A'), 'e'), 5000, 0);
      expect(ref.position().x + ref.size().width).toBe(500);
    });

    it('W-93: a side of the insets input that is undefined keeps the configured value', () => {
      const { fixture, manager } = setupStage({ insets: { top: 48, right: 10 } });
      fixture.componentInstance.insets.set({ top: undefined, left: 200 });
      fixture.detectChanges();

      expect(manager._area()).toEqual({ x: 200, y: 48, width: 790, height: 752 });
      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 0, y: 0 } })!;
      expect(ref.position()).toEqual({ x: 200, y: 48 });
    });

    describe('without the stylesheet', () => {
      let disabled: CSSStyleSheet[] = [];

      beforeEach(() => {
        disabled = [...document.styleSheets].filter((sheet) => {
          try {
            return [...sheet.cssRules].some((rule) => rule.cssText.includes('.mki-window'));
          } catch {
            return false;
          }
        });
        disabled.forEach((sheet) => (sheet.disabled = true));
      });

      afterEach(() => disabled.forEach((sheet) => (sheet.disabled = false)));

      it('W-92: the viewport layer still covers the viewport', () => {
        expect(disabled.length).withContext('the stylesheet was found and turned off').toBeGreaterThan(0);
        const fixture = setup(ViewportComponent);
        const manager = TestBed.inject(MkiWindowManager);
        const host = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.mki-window-host')!;
        const width = document.documentElement.clientWidth;
        const height = document.documentElement.clientHeight;
        const box = host.getBoundingClientRect();

        // The inline style alone places the layer. Before the fix removing `left` and `top`
        // also cleared those sides of `inset`, which left only `right: 0; bottom: 0`.
        expect([host.style.top, host.style.right, host.style.bottom, host.style.left]).toEqual([
          '0px',
          '0px',
          '0px',
          '0px',
        ]);
        expect([box.left, box.top, box.width, box.height]).toEqual([0, 0, width, height]);
        expect(manager._area()).toEqual({ x: 0, y: 0, width, height });
        const ref = manager.open(NoteComponent, { title: 'A', position: { x: 40, y: 30 } })!;
        expect(ref.position()).toEqual({ x: 40, y: 30 });
        expect(ref.size()).toEqual({ width: 400, height: 300 });
      });

      it('W-92: the parent layer still fills its parent', () => {
        const { manager, root } = setupStage();
        const host = root.querySelector<HTMLElement>('.mki-window-host')!;
        const stage = root.querySelector<HTMLElement>('.stage')!.getBoundingClientRect();
        const box = host.getBoundingClientRect();

        expect(host.style.position).toBe('absolute');
        expect([host.style.top, host.style.right, host.style.bottom, host.style.left]).toEqual([
          '0px',
          '0px',
          '0px',
          '0px',
        ]);
        expect([box.left, box.top, box.width, box.height]).toEqual([stage.left, stage.top, 1000, 800]);
        expect(manager._area()).toEqual({ x: 0, y: 0, width: 1000, height: 800 });
      });

      it('W-78: a custom dock receives the pointer without styles of its own', () => {
        const fixture = setup(TemplatesComponent);
        const root = fixture.nativeElement as HTMLElement;
        const manager = TestBed.inject(MkiWindowManager);
        fixture.componentInstance.replaceDock.set(true);
        manager.open(NoteComponent, { title: 'A' })!.minimize();
        fixture.detectChanges();
        const entry = root.querySelector<HTMLButtonElement>('.custom-dock-entry')!;
        entry.scrollIntoView();
        const box = entry.getBoundingClientRect();

        // Before the fix the entry inherited `pointer-events: none` from the layer, so the
        // pointer went straight through it.
        expect(getComputedStyle(entry).pointerEvents).toBe('auto');
        expect(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)).toBe(
          entry,
        );
        // The wrapper that takes the pointer back has no box, so it covers nothing else.
        expect(getComputedStyle(entry.closest('nav')!.parentElement!).display).toBe('contents');
      });
    });

    it('W-101: a built-in placement strategy can be chosen per window', () => {
      const { manager } = setupStage();
      const ref = manager.open(NoteComponent, { placement: centerPlacement() })!;
      expect(ref.position()).toEqual({ x: 300, y: 250 });
    });
  });

  describe('window reference', () => {
    it('W-110: the content component injects its own reference without knowing an identifier', () => {
      const { fixture, manager, root } = setupStage();
      const first = manager.open(NoteComponent, { title: 'First' })!;
      const second = manager.open(NoteComponent, { title: 'Second' })!;
      fixture.detectChanges();

      // Each instance got the reference of the window it lives in.
      first.setPinned(true);
      fixture.detectChanges();
      expect(frameOf(root, 'First').querySelector('.note-pinned')?.textContent).toBe('pinned');
      expect(frameOf(root, 'Second').querySelector('.note-pinned')?.textContent).toBe('free');
      expect(second.id).not.toBe(first.id);
    });

    it('W-111: the reference offers every operation and read-only state signals', async () => {
      const { fixture, manager } = setupStage();
      const other = manager.open(NoteComponent, { title: 'Other' })!;
      const ref = manager.open<NoteComponent, number>(NoteComponent, {
        title: 'A',
        position: { x: 10, y: 10 },
      })!;
      fixture.detectChanges();

      ref.setTitle('Renamed');
      ref.setPosition({ x: 40, y: 50 });
      ref.setSize({ width: 333, height: 222 });
      ref.setData({ label: 'new', count: 5 });
      ref.togglePin();
      expect(ref.title()).toBe('Renamed');
      expect(ref.position()).toEqual({ x: 40, y: 50 });
      expect(ref.size()).toEqual({ width: 333, height: 222 });
      expect(ref.data()).toEqual({ label: 'new', count: 5 });
      expect(ref.pinned()).toBeTrue();
      expect('set' in ref.title).toBeFalse();

      ref.minimize();
      expect(ref.state()).toBe('minimized');
      expect(other.focused()).toBeTrue();
      ref.restore();
      expect(ref.state()).toBe('open');
      other.focus();
      expect(ref.focused()).toBeFalse();
      ref.focus();
      expect(ref.focused()).toBeTrue();

      expect(await ref.close(1)).toBeFalse();
      ref.togglePin();
      expect(await ref.close(2)).toBeTrue();
      expect(await ref.closed).toBe(2);
      // The last known state stays readable.
      expect(ref.title()).toBe('Renamed');
    });
  });

  describe('without zone.js', () => {
    it('zoneless: state changes reach the screen without manual change detection', async () => {
      // The provider is experimental in Angular 19. It is used by this test only, to check
      // that the library does not depend on zone.js.
      const fixture = setup(StageComponent, [provideExperimentalZonelessChangeDetection()]);
      const manager = TestBed.inject(MkiWindowManager);
      const root = fixture.nativeElement as HTMLElement;
      await fixture.whenStable();

      const ref = manager.open(NoteComponent, { title: 'A', position: { x: 100, y: 100 } })!;
      await fixture.whenStable();
      const frame = frameOf(root, 'A');
      expect(document.activeElement).toBe(frame);

      const header = headerOf(frame);
      pointer(header, 'pointerdown', 200, 200);
      pointer(header, 'pointermove', 240, 230);
      await fixture.whenStable();
      expect(frame.style.transform).toBe('translate3d(40px, 30px, 0px)');
      pointer(header, 'pointerup', 240, 230);
      await fixture.whenStable();
      expect(rectOf(frame)).toEqual(jasmine.objectContaining({ x: 140, y: 130 }));

      ref.minimize();
      await fixture.whenStable();
      expect(frame.getAttribute('data-state')).toBe('minimized');
      root.querySelector<HTMLButtonElement>('.mki-window-dock-restore')!.click();
      await fixture.whenStable();
      expect(frame.getAttribute('data-state')).toBe('open');
      expect(document.activeElement).toBe(frame);
    });
  });

  describe('accessibility', () => {
    it('a11y: a window is a non-modal dialog named by its title, with named native buttons', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'Inspector' });
      fixture.detectChanges();
      const frame = frameOf(root, 'Inspector');

      expect(frame.getAttribute('role')).toBe('dialog');
      expect(frame.getAttribute('aria-modal')).toBe('false');
      expect(document.getElementById(frame.getAttribute('aria-labelledby')!)?.textContent?.trim()).toBe(
        'Inspector',
      );
      for (const action of ['pin', 'minimize', 'close']) {
        const control = controlOf(frame, action);
        expect(control.tagName).toBe('BUTTON');
        expect(control.type).toBe('button');
        expect(control.getAttribute('aria-label')).toBeTruthy();
      }
      const header = headerOf(frame);
      expect(document.getElementById(header.getAttribute('aria-describedby')!)?.textContent).toBe(
        manager._config.labels.moveHint,
      );
    });

    it('a11y: closing returns the keyboard focus to the element that had it before opening', async () => {
      const { fixture, manager, root } = setupStage();
      const opener = root.querySelector<HTMLButtonElement>('.opener')!;
      opener.focus();
      const ref = manager.open(NoteComponent, { title: 'A' })!;
      fixture.detectChanges();
      expect(document.activeElement).toBe(frameOf(root, 'A'));

      await ref.close();
      fixture.detectChanges();
      expect(document.activeElement).toBe(opener);
    });

    it('a11y: when the opener is gone, focus goes to the next focused window', async () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A' });
      fixture.detectChanges();
      // Opened from inside "A", which is then minimized: its field cannot take focus back.
      frameOf(root, 'A').querySelector<HTMLInputElement>('.note-field')!.focus();
      const b = manager.open(NoteComponent, { title: 'B' })!;
      manager.open(NoteComponent, { title: 'C' });
      fixture.detectChanges();
      manager.minimize(manager.windows().find((record) => record.title === 'A')!.id);
      b.focus();
      fixture.detectChanges();
      expect(document.activeElement).toBe(frameOf(root, 'B'));

      await b.close();
      fixture.detectChanges();
      expect(document.activeElement).toBe(frameOf(root, 'C'));
    });

    it('a11y: minimizing the focused window moves the keyboard focus to the next one (W-32)', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A' });
      const b = manager.open(NoteComponent, { title: 'B' })!;
      fixture.detectChanges();
      controlOf(frameOf(root, 'B'), 'minimize').focus();

      b.minimize();
      fixture.detectChanges();
      expect(document.activeElement).toBe(frameOf(root, 'A'));
    });

    it('a11y: F6 cycles the keyboard focus through the open windows, Shift+F6 backwards', () => {
      const { fixture, manager, root } = setupStage();
      for (const title of ['A', 'B', 'C']) {
        manager.open(NoteComponent, { title });
      }
      manager.open(NoteComponent, { title: 'Hidden' })!.minimize();
      fixture.detectChanges();
      const focused = () => manager.focusedWindow()?.title;
      const press = (init: KeyboardEventInit = {}) => {
        const event = key(document, 'F6', init);
        fixture.detectChanges();
        return event;
      };
      expect(manager._config.cycleShortcut).toBe('F6');
      expect(document.activeElement).toBe(frameOf(root, 'C'));

      expect(press().defaultPrevented).toBeTrue();
      expect(focused()).toBe('A');
      expect(document.activeElement).toBe(frameOf(root, 'A'));
      press();
      expect(focused()).toBe('B');
      press({ shiftKey: true });
      press({ shiftKey: true });
      expect(focused()).toBe('C');
      expect(document.activeElement).toBe(frameOf(root, 'C'));

      // From outside the windows the shortcut enters the window on top.
      root.querySelector<HTMLButtonElement>('.opener')!.focus();
      press();
      expect(document.activeElement).toBe(frameOf(root, 'C'));
    });

    it('a11y: the cycle shortcut is configurable and can be switched off', () => {
      const { fixture, manager } = setupStage({ cycleShortcut: 'ctrl+m' });
      manager.open(NoteComponent, { title: 'A' });
      manager.open(NoteComponent, { title: 'B' });
      fixture.detectChanges();

      expect(key(document, 'F6').defaultPrevented).toBeFalse();
      expect(key(document, 'm').defaultPrevented).toBeFalse();
      expect(manager.focusedWindow()?.title).toBe('B');
      expect(key(document, 'm', { ctrlKey: true }).defaultPrevented).toBeTrue();
      expect(manager.focusedWindow()?.title).toBe('A');
    });

    it('a11y: Escape closes a window only when closeOnEscape is set', async () => {
      const { fixture, manager, root } = setupStage();
      const stays = manager.open(NoteComponent, { title: 'Stays' })!;
      const goes = manager.open(NoteComponent, { title: 'Goes', closeOnEscape: true })!;
      fixture.detectChanges();

      key(frameOf(root, 'Stays').querySelector('.note-field')!, 'Escape');
      key(frameOf(root, 'Goes').querySelector('.note-field')!, 'Escape');
      await goes.closed;

      expect(stays.isClosed()).toBeFalse();
      expect(goes.isClosed()).toBeTrue();
    });

    it('a11y: moving the keyboard focus into a window raises it', () => {
      const { fixture, manager, root } = setupStage();
      manager.open(NoteComponent, { title: 'A' });
      manager.open(NoteComponent, { title: 'B' });
      fixture.detectChanges();

      frameOf(root, 'A').querySelector<HTMLInputElement>('.note-field')!.focus();
      fixture.detectChanges();
      expect(manager.focusedWindow()?.title).toBe('A');
    });
  });
});

/**
 * A component that has nothing to do with the windows. It counts how often Angular checks it. The
 * strategy is named, here and below, because later versions of Angular have another default.
 */
@Component({
  selector: 'test-bystander',
  template: `{{ checked() }}`,
  changeDetection: ChangeDetectionStrategy.Default,
})
class BystanderComponent {
  static checks = 0;

  protected checked(): string {
    BystanderComponent.checks++;
    return '';
  }
}

/** A stage next to a component that every change detection pass of the application checks. */
@Component({
  selector: 'test-watched-stage',
  imports: [MkiWindowHost, BystanderComponent],
  template: `
    <test-bystander />
    <div class="stage" style="position: relative; width: 1000px; height: 800px">
      <mki-window-host boundary="parent" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
class WatchedStageComponent {}

/**
 * Sends a pointer event and reports where its position was read: `true` inside the Angular
 * zone, `false` outside. The library reads the position once for every event it handles.
 */
function zoneOf(target: Element, type: string, x: number, y: number): boolean[] {
  const zones: boolean[] = [];
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    pointerType: 'mouse',
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, 'clientX', {
    get: () => {
      zones.push(NgZone.isInAngularZone());
      return x;
    },
  });
  target.dispatchEvent(event);
  return zones;
}

describe('Window pointer gestures and change detection', () => {
  beforeEach(() => (BystanderComponent.checks = 0));

  /**
   * One window on a stage where change detection runs by itself, as in an application, so
   * a pass that should not happen shows up.
   */
  async function setupWatched(providers: (Provider | EnvironmentProviders)[] = []) {
    TestBed.configureTestingModule({ providers });
    const fixture = TestBed.createComponent(WatchedStageComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const manager = TestBed.inject(MkiWindowManager);
    const zone = TestBed.inject(NgZone);
    const ref = zone.run(() =>
      manager.open(NoteComponent, {
        title: 'A',
        position: { x: 100, y: 100 },
        size: { width: 400, height: 300 },
      }),
    );
    // The host layer reports its size inside the zone once it is laid out. Let that pass.
    await wait();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const stage = root.querySelector<HTMLElement>('.stage')!;
    const frame = frameOf(root, 'A');
    // The opening animation scales the frame, which would show in the measured box.
    await Promise.all(frame.getAnimations().map((animation) => animation.finished));
    let turns = 0;
    zone.onUnstable.subscribe(() => turns++);
    return {
      fixture,
      ref,
      frame,
      /** How often the Angular zone was entered. */
      turns: () => turns,
      /** Where the frame really is on the stage, whatever its inline styles say. */
      box: () => {
        const origin = stage.getBoundingClientRect();
        const box = frame.getBoundingClientRect();
        return {
          x: Math.round(box.left - origin.left),
          y: Math.round(box.top - origin.top),
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
      },
    };
  }

  it('W-47: the moves of a drag run outside the Angular zone and start no change detection, and the window follows', async () => {
    const { ref, frame, turns, box } = await setupWatched();
    const header = headerOf(frame);

    // The press is handled inside the zone, like every listener of a template.
    expect(zoneOf(header, 'pointerdown', 200, 200)).toEqual([true]);
    expect(frame.hasAttribute('data-dragging')).toBeTrue();
    const checks = BystanderComponent.checks;
    const entered = turns();

    expect(zoneOf(header, 'pointermove', 230, 210)).toEqual([false]);
    expect(frame.style.transform).toBe('translate3d(30px, 10px, 0px)');
    expect(box()).toEqual({ x: 130, y: 110, width: 400, height: 300 });
    expect(zoneOf(header, 'pointermove', 260, 240)).toEqual([false]);
    expect(box()).toEqual({ x: 160, y: 140, width: 400, height: 300 });

    // Nothing was scheduled for later either.
    await wait();
    expect(turns()).toBe(entered);
    expect(BystanderComponent.checks).toBe(checks);
    expect(ref.position()).toEqual({ x: 100, y: 100 });

    // The release is the one step that changes state, so it runs inside the zone.
    pointer(header, 'pointerup', 260, 240);
    expect(turns()).toBe(entered + 1);
    expect(BystanderComponent.checks).toBeGreaterThan(checks);
    expect(ref.position()).toEqual({ x: 160, y: 140 });
    expect(frame.style.transform).toBe('');
    expect(box()).toEqual({ x: 160, y: 140, width: 400, height: 300 });
    expect(frame.hasAttribute('data-dragging')).toBeFalse();
  });

  it('W-57: the moves of a resize run outside the Angular zone and start no change detection, and the size follows', async () => {
    const { ref, frame, turns, box } = await setupWatched();
    const handle = handleOf(frame, 'se');

    expect(zoneOf(handle, 'pointerdown', 500, 400)).toEqual([true]);
    expect(frame.hasAttribute('data-resizing')).toBeTrue();
    const checks = BystanderComponent.checks;
    const entered = turns();

    expect(zoneOf(handle, 'pointermove', 540, 420)).toEqual([false]);
    expect(rectOf(frame)).toEqual({ x: 100, y: 100, width: 440, height: 320 });
    expect(box()).toEqual({ x: 100, y: 100, width: 440, height: 320 });
    expect(zoneOf(handle, 'pointermove', 560, 450)).toEqual([false]);
    expect(box()).toEqual({ x: 100, y: 100, width: 460, height: 350 });

    await wait();
    expect(turns()).toBe(entered);
    expect(BystanderComponent.checks).toBe(checks);
    expect(ref.size()).toEqual({ width: 400, height: 300 });

    pointer(handle, 'pointerup', 560, 450);
    expect(turns()).toBe(entered + 1);
    expect(BystanderComponent.checks).toBeGreaterThan(checks);
    expect(ref.size()).toEqual({ width: 460, height: 350 });
    expect(box()).toEqual({ x: 100, y: 100, width: 460, height: 350 });
    expect(frame.hasAttribute('data-resizing')).toBeFalse();
  });

  it('zoneless: W-47, W-57: without zone.js a drag and a resize show at once and schedule no change detection', async () => {
    const { fixture, ref, frame, box } = await setupWatched([
      provideExperimentalZonelessChangeDetection(),
    ]);
    const header = headerOf(frame);

    pointer(header, 'pointerdown', 200, 200);
    await fixture.whenStable();
    expect(frame.hasAttribute('data-dragging')).toBeTrue();

    pointer(header, 'pointermove', 260, 240);
    expect(fixture.isStable()).withContext('a move schedules nothing').toBeTrue();
    expect(box()).toEqual({ x: 160, y: 140, width: 400, height: 300 });

    pointer(header, 'pointerup', 260, 240);
    // The element agrees with the state at once. Change detection follows for the rest.
    expect(frame.style.transform).toBe('');
    expect(rectOf(frame)).toEqual({ x: 160, y: 140, width: 400, height: 300 });
    expect(ref.position()).toEqual({ x: 160, y: 140 });
    expect(fixture.isStable()).withContext('the release schedules a pass').toBeFalse();
    await fixture.whenStable();
    expect(frame.hasAttribute('data-dragging')).toBeFalse();
    expect(box()).toEqual({ x: 160, y: 140, width: 400, height: 300 });

    const handle = handleOf(frame, 'e');
    pointer(handle, 'pointerdown', 560, 200);
    await fixture.whenStable();
    expect(frame.hasAttribute('data-resizing')).toBeTrue();

    pointer(handle, 'pointermove', 600, 200);
    expect(fixture.isStable()).withContext('a move schedules nothing').toBeTrue();
    expect(box()).toEqual({ x: 160, y: 140, width: 440, height: 300 });

    pointer(handle, 'pointerup', 600, 200);
    expect(rectOf(frame)).toEqual({ x: 160, y: 140, width: 440, height: 300 });
    expect(ref.size()).toEqual({ width: 440, height: 300 });
    await fixture.whenStable();
    expect(frame.hasAttribute('data-resizing')).toBeFalse();
    expect(box()).toEqual({ x: 160, y: 140, width: 440, height: 300 });
  });
});

@Component({
  selector: 'test-intruder-stage',
  imports: [MkiWindowHost],
  template: `
    <mki-window-host>
      <p class="intruder">not a template slot</p>
    </mki-window-host>
  `,
})
class IntruderStageComponent {}

describe('Window public surface', () => {
  it('W-121: the host renders its own layers and nothing else', () => {
    const fixture = setup(IntruderStageComponent);
    TestBed.inject(MkiWindowManager).open(NoteComponent, { title: 'A' });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.intruder')).toBeNull();
    expect(root.querySelectorAll('.mki-window-host > .mki-window').length).toBe(1);
  });

  it('W-121: an injector passed to open() cannot replace the window reference', () => {
    const { fixture, manager } = setupStage();
    const injector = Injector.create({
      providers: [{ provide: MkiWindowRef, useValue: { id: 'fake' } }],
    });
    const ref = manager.open(NoteComponent, { title: 'A', injector })!;
    fixture.detectChanges();
    const note = fixture.debugElement.query(By.directive(NoteComponent))
      .componentInstance as NoteComponent;

    expect(note.windowRef).toBe(ref);
  });

  it('W-122: freezes the resolved config and leaves the objects of the caller writable', () => {
    const defaultSize = { width: 500, height: 350 };
    const labels = { close: 'Shut' };
    TestBed.configureTestingModule({
      providers: [provideMkiWindowConfig({ defaultSize, labels })],
    });
    const config = TestBed.inject(MKI_WINDOW_CONFIG);

    expect(Object.isFrozen(config)).toBeTrue();
    expect(Object.isFrozen(config.defaultSize)).toBeTrue();
    expect(Object.isFrozen(config.labels)).toBeTrue();
    expect(Object.isFrozen(config.insets)).toBeTrue();
    expect(config.defaultSize).toEqual(defaultSize);
    expect(config.labels.close).toBe('Shut');
    expect(Object.isFrozen(defaultSize)).toBeFalse();
    expect(Object.isFrozen(labels)).toBeFalse();
  });

  it('config: a setting that is undefined is left out, also inside insets and labels (W-93)', () => {
    const fixture = setup(ScopeInheritsComponent, [
      provideMkiWindowConfig({
        maxWindows: undefined,
        insets: { top: undefined, left: 10 },
        labels: { close: undefined, minimize: 'Hide' },
      }),
    ]);
    const global = TestBed.inject(MKI_WINDOW_CONFIG);
    expect(global.maxWindows).toBeNull();
    expect(global.insets).toEqual({ top: 0, right: 0, bottom: 0, left: 10 });
    expect(global.labels.close).toBe('Close');
    expect(global.labels.minimize).toBe('Hide');

    // A scope inherits the same way.
    const scope = fixture.componentInstance.config;
    expect(scope.insets).toEqual({ top: 0, right: 0, bottom: 20, left: 10 });
    expect(scope.labels.close).toBe('Close');
    expect(scope.labels.minimize).toBe('Hide');
    expect(scope.labels.pin).toBe('Keep');
  });

  it('W-100, W-22: strategies get the windows as the snapshots the manager lists', () => {
    const placed: MkiWindowEntry[][] = [];
    const placement: MkiWindowPlacementStrategy = ({ windows }) => {
      const entries: readonly MkiWindowEntry[] = windows;
      placed.push([...entries]);
      return { x: 10 * entries.length, y: 0 };
    };
    const evictionStrategy: MkiWindowEvictionStrategy = ({ windows }) => {
      const oldest: MkiWindowEntry | undefined = windows.find(
        (entry) => entry.content === NoteComponent,
      );
      return oldest ? { action: 'evict', ids: [oldest.id] } : { action: 'allow' };
    };
    TestBed.configureTestingModule({
      providers: [provideMkiWindowConfig({ placement, evictionStrategy, maxWindows: 2 })],
    });
    const manager = TestBed.inject(MkiWindowManager);

    const first = manager.open(NoteComponent, { title: 'A' });
    const listed = manager.windows()[0];
    manager.open(NoteComponent, { title: 'B' });
    expect(placed[1]).toEqual([listed]);
    expect(placed[1][0]).toBe(listed);

    manager.open(NoteComponent, { title: 'C' });
    expect(first.isClosed()).toBeTrue();
    expect(manager.windows().map((entry) => entry.title)).toEqual(['B', 'C']);
  });

  it('W-123: MkiWindowEntry has the members of the snapshot of the state core, no more, no less', () => {
    type CoreRecord = MkiWindowRecord<
      MkiWindowEntry['content'],
      MkiWindowEntry['data'],
      MkiWindowIcon
    >;
    // Both directions have to compile. Every member is required, so the two types then have
    // the same members.
    const toEntry = (record: CoreRecord): MkiWindowEntry => record;
    const toRecord = (entry: MkiWindowEntry): CoreRecord => entry;

    const entry = TestBed.inject(MkiWindowManager).open(NoteComponent, { title: 'A' }).record();
    expect(toEntry(toRecord(entry))).toBe(entry);
    expect(Object.keys(entry).sort()).toEqual([
      'closeOnEscape',
      'content',
      'data',
      'icon',
      'id',
      'maxSize',
      'minSize',
      'movable',
      'order',
      'pinned',
      'position',
      'resizable',
      'resizeEdges',
      'size',
      'state',
      'title',
    ]);
  });

  it('W-123: exposes read-only signals and frozen window snapshots', () => {
    const manager = TestBed.inject(MkiWindowManager);
    const ref = manager.open(NoteComponent, { title: 'A' })!;
    const signals: unknown[] = [
      manager.windows,
      manager.openWindows,
      manager.minimizedWindows,
      manager.focusedWindow,
      ref.record,
      ref.title,
      ref.state,
      ref.data,
      ref.isClosed,
    ];

    for (const value of signals) {
      expect((value as { set?: unknown }).set).toBeUndefined();
      expect((value as { update?: unknown }).update).toBeUndefined();
    }
    expect(Object.isFrozen(manager.windows())).toBeTrue();
    expect(Object.isFrozen(manager.openWindows())).toBeTrue();
    expect(Object.isFrozen(ref.record())).toBeTrue();
    expect(Object.isFrozen(ref.position())).toBeTrue();
    expect(Object.isFrozen(ref.size())).toBeTrue();
  });
});

// ------------------------------------------------------------------ automatic host layer

@Component({
  selector: 'test-opens-early-centered',
  imports: [MkiWindowHost],
  template: `
    <div style="position: relative; width: 1000px; height: 800px">
      <mki-window-host boundary="parent" />
    </div>
  `,
})
class OpensEarlyCenteredComponent {
  readonly ref = inject(MkiWindowManager).open(NoteComponent, {
    title: 'Early',
    placement: centerPlacement(),
  });
  /** What the reference reports before any host layer has measured the boundary. */
  readonly provisional = this.ref.position();
}

@Component({
  selector: 'test-opens-early',
  imports: [MkiWindowHost],
  template: `<mki-window-host />`,
})
class OpensEarlyComponent {
  readonly ref = inject(MkiWindowManager).open(NoteComponent, { title: 'Early' });
}

@Component({
  selector: 'test-scope-late-host',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope()],
  template: `
    @if (showHost()) {
      <mki-window-host />
    }
  `,
})
class ScopeLateHostComponent {
  readonly manager = inject(MkiWindowManager);
  readonly showHost = signal(false);
}

/** Host layers added to the document body itself: the automatic ones. */
const automaticHosts = (): HTMLElement[] => [
  ...document.body.querySelectorAll<HTMLElement>(':scope > mki-window-host'),
];

describe('Window automatic host layer', () => {
  beforeEach(() => (NoteComponent.created = 0));

  it('W-94: open() without a host layer adds one over the viewport', async () => {
    TestBed.configureTestingModule({});
    const manager = TestBed.inject(MkiWindowManager);
    const ref = manager.open(NoteComponent, { title: 'A', position: { x: 40, y: 30 } });
    expect(ref).toBeInstanceOf(MkiWindowRef);
    await wait(0);

    const hosts = automaticHosts();
    expect(hosts.length).toBe(1);
    const host = hosts[0];
    expect(host.getAttribute('data-boundary')).toBe('viewport');
    expect(host.style.position).toBe('fixed');
    const frame = frameOf(host, 'A');
    expect(document.activeElement).toBe(frame);
    expect(manager._area()).toEqual({
      x: 0,
      y: 0,
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
    });
    expect(rectOf(frame)).toEqual({ x: 40, y: 30, width: 400, height: 300 });

    // Later windows go into the same layer.
    manager.open(NoteComponent, { title: 'B' });
    await wait(0);
    TestBed.inject(ApplicationRef).tick();
    expect(automaticHosts().length).toBe(1);
    expect(host.querySelectorAll('.mki-window').length).toBe(2);
  });

  it('W-19, W-94: the first windows get their place in the viewport before anything is painted', async () => {
    TestBed.configureTestingModule({});
    const manager = TestBed.inject(MkiWindowManager);
    const view = {
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
    };
    const centered = manager.open(NoteComponent, { title: 'Centered', placement: centerPlacement() });
    manager.open(NoteComponent, { title: 'Docked', placement: edgePlacement({ edge: 'right' }) });
    manager.open(NoteComponent, {
      title: 'Huge',
      position: { x: 50, y: 50 },
      size: { width: 9000, height: 9000 },
    });
    // Provisional: decided for made-up bounds of 1024 x 768.
    expect(centered.position()).toEqual({ x: 312, y: 234 });

    // The automatic host layer arrives in a microtask. Nothing else runs before the checks
    // below: no timer, no animation frame, no change detection started by the test.
    await Promise.resolve();

    const host = automaticHosts()[0];
    const center = {
      x: Math.round((view.width - 400) / 2),
      y: Math.round((view.height - 300) / 2),
    };
    expect(centered.position()).toEqual(center);
    expect(rectOf(frameOf(host, 'Centered'))).toEqual({ ...center, width: 400, height: 300 });
    expect(rectOf(frameOf(host, 'Docked'))).toEqual({
      x: view.width - 400 - 16,
      y: center.y,
      width: 400,
      height: 300,
    });
    // A given position is kept as far as the boundary allows, and the size is limited too.
    expect(rectOf(frameOf(host, 'Huge'))).toEqual({ x: 0, y: 0, ...view });
  });

  it('W-19: a window opened in a constructor is placed once the host layer of the template has measured', async () => {
    const fixture = setup(OpensEarlyCenteredComponent);
    const { ref, provisional } = fixture.componentInstance;

    expect(provisional).toEqual({ x: 312, y: 234 });
    expect(ref.position()).toEqual({ x: 300, y: 250 });
    expect(rectOf(frameOf(fixture.nativeElement, 'Early'))).toEqual({
      x: 300,
      y: 250,
      width: 400,
      height: 300,
    });
    await wait(0);
    expect(automaticHosts().length).toBe(0);
  });

  it('zoneless: W-19 holds without zone.js', async () => {
    TestBed.configureTestingModule({ providers: [provideExperimentalZonelessChangeDetection()] });
    const manager = TestBed.inject(MkiWindowManager);
    const ref = manager.open(NoteComponent, { title: 'A', placement: centerPlacement() });
    await Promise.resolve();

    const center = {
      x: Math.round((document.documentElement.clientWidth - 400) / 2),
      y: Math.round((document.documentElement.clientHeight - 300) / 2),
    };
    expect(ref.position()).toEqual(center);
    expect(rectOf(frameOf(automaticHosts()[0], 'A'))).toEqual({ ...center, width: 400, height: 300 });
  });

  it('W-94: the automatic host layer works without the stylesheet', async () => {
    const disabled = [...document.styleSheets].filter((sheet) => {
      try {
        return [...sheet.cssRules].some((rule) => rule.cssText.includes('.mki-window'));
      } catch {
        return false;
      }
    });
    disabled.forEach((sheet) => (sheet.disabled = true));
    try {
      expect(disabled.length).withContext('the stylesheet was found and turned off').toBeGreaterThan(0);
      TestBed.configureTestingModule({});
      const manager = TestBed.inject(MkiWindowManager);
      manager.open(NoteComponent, { title: 'A', position: { x: 40, y: 30 } });
      await wait(0);

      const host = automaticHosts()[0];
      const box = host.getBoundingClientRect();
      expect([host.style.top, host.style.right, host.style.bottom, host.style.left]).toEqual([
        '0px',
        '0px',
        '0px',
        '0px',
      ]);
      expect([box.left, box.top, box.width, box.height]).toEqual([
        0,
        0,
        document.documentElement.clientWidth,
        document.documentElement.clientHeight,
      ]);
      const frameBox = frameOf(host, 'A').getBoundingClientRect();
      expect([frameBox.left, frameBox.top, frameBox.width, frameBox.height]).toEqual([40, 30, 400, 300]);
    } finally {
      disabled.forEach((sheet) => (sheet.disabled = false));
    }
  });

  it('W-95: a host layer placed later takes over from the automatic one', async () => {
    const warn = spyOn(console, 'warn');
    TestBed.configureTestingModule({});
    const manager = TestBed.inject(MkiWindowManager);
    const ref = manager.open(NoteComponent, { title: 'A', position: { x: 40, y: 30 } });
    await wait(0);
    expect(automaticHosts().length).toBe(1);

    const fixture = TestBed.createComponent(ViewportComponent);
    fixture.detectChanges();
    await wait(0);
    fixture.detectChanges();

    expect(automaticHosts().length).toBe(0);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.mki-window').length).toBe(1);
    expect(ref.isClosed()).toBeFalse();
    expect(ref.position()).toEqual({ x: 40, y: 30 });
    // The window moved to the placed layer, so its content component was created again.
    expect(NoteComponent.created).toBe(2);
    expect(warn).not.toHaveBeenCalled();
  });

  it('W-95: when the last placed host layer goes away, the automatic one comes back', async () => {
    TestBed.configureTestingModule({});
    const manager = TestBed.inject(MkiWindowManager);
    const fixture = TestBed.createComponent(ViewportComponent);
    fixture.detectChanges();
    const ref = manager.open(NoteComponent, { title: 'A', position: { x: 40, y: 30 } });
    fixture.detectChanges();
    await wait(0);
    expect(automaticHosts().length).toBe(0);

    fixture.destroy();
    await wait(0);
    const hosts = automaticHosts();
    expect(hosts.length).toBe(1);
    expect(rectOf(frameOf(hosts[0], 'A'))).toEqual({ x: 40, y: 30, width: 400, height: 300 });
    expect(ref.isClosed()).toBeFalse();
  });

  it('W-95: without windows no automatic host layer comes back', async () => {
    TestBed.configureTestingModule({});
    const manager = TestBed.inject(MkiWindowManager);
    const fixture = TestBed.createComponent(ViewportComponent);
    fixture.detectChanges();
    manager.open(NoteComponent, { title: 'A' });
    manager.forceCloseAll();
    fixture.destroy();
    await wait(0);
    expect(automaticHosts().length).toBe(0);
  });

  it('W-95: no automatic host layer when the placed one arrives in the same task', async () => {
    const fixture = setup(OpensEarlyComponent);
    await wait(0);
    fixture.detectChanges();

    expect(automaticHosts().length).toBe(0);
    expect(frameOf(fixture.nativeElement, 'Early')).toBeTruthy();
    expect(NoteComponent.created).toBe(1);
  });

  it('W-96: a scope without a host layer creates none and reports it in development mode', async () => {
    const error = spyOn(console, 'error');
    const fixture = setup(ScopeLateHostComponent);
    const scoped = fixture.componentInstance.manager;
    const ref = scoped.open(NoteComponent, { title: 'Scoped' });
    await wait(0);

    expect(ref).toBeInstanceOf(MkiWindowRef);
    expect(scoped.windows().length).toBe(1);
    expect(document.querySelectorAll('mki-window-host').length).toBe(0);
    expect(error).toHaveBeenCalledOnceWith(jasmine.stringContaining('provideMkiWindowScope()'));
    expect(TestBed.inject(MkiWindowManager).windows().length).toBe(0);

    // The window shows up as soon as a host layer is placed inside the scope.
    fixture.componentInstance.showHost.set(true);
    fixture.detectChanges();
    expect(frameOf(fixture.nativeElement, 'Scoped')).toBeTruthy();
    expect(automaticHosts().length).toBe(0);
  });

  it('W-96: a scope whose host layer goes away keeps its windows hidden, without an error', async () => {
    const error = spyOn(console, 'error');
    const fixture = setup(ScopeLateHostComponent);
    fixture.componentInstance.showHost.set(true);
    fixture.detectChanges();
    const ref = fixture.componentInstance.manager.open(NoteComponent, { title: 'Scoped' });
    fixture.detectChanges();

    fixture.componentInstance.showHost.set(false);
    fixture.detectChanges();
    await wait(0);
    expect(ref.isClosed()).toBeFalse();
    expect(document.querySelectorAll('mki-window-host, .mki-window').length).toBe(0);
    expect(error).not.toHaveBeenCalled();
  });

  it('W-97: outside the browser open() works without creating any DOM', async () => {
    const error = spyOn(console, 'error');
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const manager = TestBed.inject(MkiWindowManager);
    const ref = manager.open<NoteComponent, string>(NoteComponent, { title: 'Server' });
    await wait(0);

    expect(ref).toBeInstanceOf(MkiWindowRef);
    expect(manager.windows().map((record) => record.title)).toEqual(['Server']);
    expect(document.querySelectorAll('mki-window-host, .mki-window').length).toBe(0);
    expect(error).not.toHaveBeenCalled();
    expect(await ref.close('done')).toBeTrue();
    expect(await ref.closed).toBe('done');
  });

  it('W-98: the automatic host layer is removed when the application is destroyed', async () => {
    TestBed.configureTestingModule({});
    const ref = TestBed.inject(MkiWindowManager).open(NoteComponent, { title: 'A' });
    await wait(0);
    expect(automaticHosts().length).toBe(1);

    TestBed.resetTestingModule();
    expect(automaticHosts().length).toBe(0);
    expect(document.querySelectorAll('.mki-window').length).toBe(0);
    expect(ref.isClosed()).toBeTrue();

    // Destroyed before the layer was due: it is never created.
    TestBed.configureTestingModule({});
    TestBed.inject(MkiWindowManager).open(NoteComponent, { title: 'B' });
    TestBed.resetTestingModule();
    await wait(0);
    expect(automaticHosts().length).toBe(0);
  });
});
