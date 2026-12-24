import { DOCUMENT, NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  AfterViewChecked,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  NgZone,
  OnDestroy,
  OnInit,
  TemplateRef,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';

import { constrainPosition, resizeRect } from './core/geometry';
import { MkiWindowPoint, MkiWindowRect, MkiWindowResizeEdge } from './core/types';
import { MKI_WINDOW_DRAG_TARGET, MkiWindowDragHandle, MkiWindowDragTarget } from './drag-handle';
import { trackPointer } from './pointer';
import type { MkiWindowManager } from './window-manager';
import {
  MKI_WINDOW_HOST_MANAGER,
  MkiWindowEntry,
  MkiWindowRef,
  MkiWindowRefImpl,
} from './window-ref';

/** Attribute on the document root while a window is being resized. Its value is the edge. */
const RESIZING_ATTRIBUTE = 'data-mki-window-resizing';
/** Attribute on the document root while a window is being dragged. */
const DRAGGING_ATTRIBUTE = 'data-mki-window-dragging';

let nextFrameId = 0;

/**
 * @internal
 * The frame of one window: title bar, controls, resize handles and the content.
 *
 * `<mki-window-host>` creates one per window. The component carries no appearance. It only
 * writes the classes and `data-*` attributes of the style contract, plus the inline geometry
 * (position, size, stacking) that the behaviour depends on.
 *
 * Change detection writes the stored geometry. While the pointer drags or resizes the window,
 * every move writes the geometry of the gesture straight to the element instead, outside the
 * Angular zone: a move must not make the application check for changes. When the gesture ends
 * the frame writes the stored geometry again, so the element and the state always agree.
 */
@Component({
  selector: 'mki-window',
  imports: [NgComponentOutlet, NgTemplateOutlet, MkiWindowDragHandle],
  providers: [{ provide: MKI_WINDOW_DRAG_TARGET, useExisting: forwardRef(() => MkiWindowFrame) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="mki-window-header"
      mkiWindowDragHandle
      role="group"
      [attr.aria-labelledby]="titleId"
      [attr.aria-describedby]="hintId"
    >
      @if (iconTemplate(); as template) {
        <span class="mki-window-icon" aria-hidden="true">
          <ng-container *ngTemplateOutlet="template" />
        </span>
      } @else if (iconText()) {
        <span class="mki-window-icon" aria-hidden="true">{{ iconText() }}</span>
      }
      <span class="mki-window-title" [id]="titleId" [attr.title]="record().title">{{
        record().title
      }}</span>
      <div class="mki-window-controls">
        <button
          type="button"
          class="mki-window-control"
          data-action="pin"
          [attr.aria-label]="labels.pin"
          [attr.aria-pressed]="record().pinned"
          [attr.title]="record().pinned ? labels.unpin : labels.pin"
          (click)="ref.togglePin()"
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
            <path
              d="M6 2h4l-.5 4 2.5 2.5v1H4v-1L6.5 6 6 2zM8 9.5V14"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          class="mki-window-control"
          data-action="minimize"
          [attr.aria-label]="labels.minimize"
          [attr.title]="labels.minimize"
          (click)="ref.minimize()"
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
            <path d="M3.5 11.5h9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
        </button>
        <button
          type="button"
          class="mki-window-control"
          data-action="close"
          [attr.aria-label]="labels.close"
          [attr.aria-disabled]="record().pinned ? 'true' : null"
          [attr.aria-describedby]="record().pinned ? closeHintId : null"
          [attr.title]="record().pinned ? labels.closeDisabled : labels.close"
          (click)="ref.close()"
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
            <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
        </button>
      </div>
      <span [id]="hintId" hidden>{{ labels.moveHint }}</span>
      <span [id]="closeHintId" hidden>{{ labels.closeDisabled }}</span>
    </div>
    <div class="mki-window-body">
      <ng-container
        *ngComponentOutlet="record().content; inputs: record().data; injector: contentInjector"
      />
    </div>
    @for (edge of edges(); track edge) {
      <div
        class="mki-window-resize-handle"
        aria-hidden="true"
        style="touch-action: none"
        [attr.data-edge]="edge"
        (pointerdown)="onResizeStart($event, edge)"
      ></div>
    }
  `,
  host: {
    class: 'mki-window',
    role: 'dialog',
    'aria-modal': 'false',
    tabindex: '-1',
    '[attr.aria-labelledby]': 'titleId',
    '[attr.data-state]': 'record().state',
    '[attr.data-focused]': 'ref.focused() ? "" : null',
    '[attr.data-pinned]': 'record().pinned ? "" : null',
    '[attr.data-dragging]': 'dragging() ? "" : null',
    '[attr.data-resizing]': 'resizing() ? "" : null',
    '[attr.inert]': 'minimized() ? "" : null',
    '[attr.aria-hidden]': 'minimized() ? "true" : null',
    '[style.position]': '"absolute"',
    '[style.left.px]': 'rect().x',
    '[style.top.px]': 'rect().y',
    '[style.width.px]': 'rect().width',
    '[style.height.px]': 'rect().height',
    '[style.z-index]': 'zIndex()',
    '[style.visibility]': 'minimized() ? "hidden" : null',
    '[style.pointer-events]': 'minimized() ? "none" : "auto"',
    '(pointerdown)': 'activate()',
    '(focusin)': 'activate()',
    '(keydown)': 'onKeydown($event)',
  },
})
export class MkiWindowFrame implements MkiWindowDragTarget, OnInit, AfterViewChecked, OnDestroy {
  /** Identifier of the window this frame shows. */
  readonly windowId = input.required<string>();

  readonly #manager = inject(MKI_WINDOW_HOST_MANAGER);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #injector = inject(Injector);
  readonly #document = inject(DOCUMENT);
  readonly #zone = inject(NgZone);

  protected readonly labels = this.#manager._config.labels;
  readonly #uid = ++nextFrameId;
  protected readonly titleId = `mki-window-title-${this.#uid}`;
  protected readonly hintId = `mki-window-hint-${this.#uid}`;
  protected readonly closeHintId = `mki-window-close-hint-${this.#uid}`;

  #cachedRef?: MkiWindowRefImpl;
  #cachedInjector?: Injector;
  #dragOrigin: MkiWindowPoint | null = null;
  /** Displacement of a drag in progress. Purely visual until the pointer is released. */
  #dragOffset: MkiWindowPoint | null = null;
  #ownsDocumentState = false;

  /**
   * Whether a drag or a resize is in progress. Only this is a signal: the geometry of the
   * gesture changes with every move and is written to the element without change detection.
   */
  protected readonly dragging = signal(false);
  protected readonly resizing = signal(false);

  protected get ref(): MkiWindowRefImpl {
    if (!this.#cachedRef) {
      const ref = this.#manager._getRef(this.windowId());
      if (!ref) {
        throw new Error(`[mki-window] No window with the id "${this.windowId()}".`);
      }
      this.#cachedRef = ref;
    }
    return this.#cachedRef;
  }

  /**
   * Injector of the content component. It adds the window reference to the frame injector.
   * These providers come first, so an injector passed to `open()` cannot replace them.
   */
  protected get contentInjector(): Injector {
    return (this.#cachedInjector ??= Injector.create({
      providers: [
        { provide: MkiWindowRef, useValue: this.ref },
        { provide: MKI_WINDOW_DRAG_TARGET, useValue: this },
      ],
      parent: this.ref.contentInjector ?? this.#injector,
    }));
  }

  protected readonly record = computed<MkiWindowEntry>(() => this.ref.record());
  protected readonly minimized = computed(() => this.record().state === 'minimized');
  /** The stored geometry. */
  protected readonly rect = computed<MkiWindowRect>(() => ({
    ...this.record().position,
    ...this.record().size,
  }));
  /** Stacking follows the list order of the manager, so the value never exceeds the count. */
  protected readonly zIndex = computed(
    () => this.#manager.windows().findIndex((record) => record.id === this.ref.id) + 1,
  );
  protected readonly edges = computed<readonly MkiWindowResizeEdge[]>(() =>
    this.record().resizable && !this.minimized() ? this.record().resizeEdges : [],
  );
  protected readonly iconText = computed(() => {
    const icon = this.record().icon;
    return typeof icon === 'string' ? icon : null;
  });
  protected readonly iconTemplate = computed(() => {
    const icon = this.record().icon;
    return icon instanceof TemplateRef ? icon : null;
  });

  ngOnInit(): void {
    this.#manager._attachFrame(this.ref.id, this.#element);
  }

  ngAfterViewChecked(): void {
    // Focus can only move in once the frame is on screen, so requests are picked up here.
    this.#manager._flushDomFocus(this.ref.id);
  }

  ngOnDestroy(): void {
    this.#clearDocumentState();
    if (this.#cachedRef) {
      this.#manager._detachFrame(this.#cachedRef.id, this.#element);
    }
  }

  /** Brings the window to the top without touching the keyboard focus. */
  protected activate(): void {
    this.#manager._activate(this.ref.id);
  }

  // ---------------------------------------------------------------- moving

  dragStart(): boolean {
    const record = this.record();
    if (!record.movable || record.pinned || record.state !== 'open' || this.resizing()) {
      return false;
    }
    this.#dragOrigin = record.position;
    this.#dragOffset = { x: 0, y: 0 };
    this.dragging.set(true);
    this.#setDocumentState(DRAGGING_ATTRIBUTE, '');
    return true;
  }

  dragMove(dx: number, dy: number): void {
    const origin = this.#dragOrigin;
    if (!origin) {
      return;
    }
    const target = constrainPosition(
      { x: origin.x + dx, y: origin.y + dy },
      this.record().size,
      this.#manager._area(),
    );
    const offset = { x: target.x - origin.x, y: target.y - origin.y };
    this.#dragOffset = offset;
    this.#element.style.transform = `translate3d(${offset.x}px, ${offset.y}px, 0)`;
  }

  dragEnd(commit: boolean): void {
    const origin = this.#dragOrigin;
    const offset = this.#dragOffset;
    this.#dragOrigin = null;
    this.#dragOffset = null;
    this.dragging.set(false);
    this.#clearDocumentState();
    if (commit && origin && offset && (offset.x !== 0 || offset.y !== 0)) {
      this.#manager._setPosition(this.ref.id, {
        x: origin.x + offset.x,
        y: origin.y + offset.y,
      });
    }
    // The displacement is folded into the position and removed in the same step. Keeping both
    // would shift the window twice.
    this.#element.style.removeProperty('transform');
    this.#showRect();
  }

  moveByKeyboard(directionX: number, directionY: number, large: boolean): void {
    const record = this.record();
    if (!record.movable || record.pinned || record.state !== 'open') {
      return;
    }
    const step = this.#keyboardStep(large);
    this.#manager._setPosition(record.id, {
      x: record.position.x + directionX * step,
      y: record.position.y + directionY * step,
    });
  }

  // ---------------------------------------------------------------- resizing

  protected onResizeStart(event: PointerEvent, edge: MkiWindowResizeEdge): void {
    const record = this.record();
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      !record.resizable ||
      record.state !== 'open' ||
      this.dragging() ||
      this.resizing()
    ) {
      return;
    }
    // Stops text selection. It also stops the default focus change, so focus is moved by hand.
    event.preventDefault();
    if (!this.#element.contains(this.#document.activeElement)) {
      this.#element.focus({ preventScroll: true });
    }

    const start: MkiWindowRect = { ...record.position, ...record.size };
    const limits = {
      minSize: record.minSize,
      maxSize: record.maxSize,
      area: this.#manager._area(),
    };
    // Geometry of the resize in progress. Purely visual until the pointer is released.
    let rect = start;
    this.resizing.set(true);
    // The stylesheet reads this to keep the resize cursor everywhere in the document.
    this.#setDocumentState(RESIZING_ATTRIBUTE, edge);

    trackPointer(event, event.currentTarget as HTMLElement, this.#zone, {
      move: (dx, dy) => {
        rect = resizeRect(start, edge, dx, dy, limits);
        this.#showRect(rect);
      },
      end: (commit) => {
        this.resizing.set(false);
        this.#clearDocumentState();
        if (commit) {
          this.#manager._setRect(record.id, rect);
        }
        // After a commit the stored geometry is the new one, as the limits of the state left
        // it. After a cancel it is the old one.
        this.#showRect();
      },
    });
  }

  resizeByKeyboard(directionX: number, directionY: number, large: boolean): void {
    const record = this.record();
    if (!record.resizable || record.state !== 'open') {
      return;
    }
    // The keyboard moves the right and the bottom edge. An axis needs at least one enabled edge.
    const horizontal = record.resizeEdges.some((edge) => edge.includes('e') || edge.includes('w'));
    const vertical = record.resizeEdges.some((edge) => edge.includes('n') || edge.includes('s'));
    const step = this.#keyboardStep(large);
    const rect = resizeRect(
      { ...record.position, ...record.size },
      'se',
      horizontal ? directionX * step : 0,
      vertical ? directionY * step : 0,
      { minSize: record.minSize, maxSize: record.maxSize, area: this.#manager._area() },
    );
    this.#manager._setRect(record.id, rect);
  }

  // ---------------------------------------------------------------- keyboard

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.record().closeOnEscape && !event.defaultPrevented) {
      event.preventDefault();
      void this.ref.close();
    }
  }

  #keyboardStep(large: boolean): number {
    const { keyboardStep, keyboardStepLarge } = this.#manager._config;
    return large ? keyboardStepLarge : keyboardStep;
  }

  /**
   * Writes a rectangle to the element: the one of a gesture in progress, or the stored one
   * when a gesture ends. Change detection writes the stored one as well, whenever it changes.
   */
  #showRect(rect: MkiWindowRect = this.rect()): void {
    const style = this.#element.style;
    style.left = `${rect.x}px`;
    style.top = `${rect.y}px`;
    style.width = `${rect.width}px`;
    style.height = `${rect.height}px`;
  }

  #setDocumentState(attribute: string, value: string): void {
    this.#ownsDocumentState = true;
    this.#document.documentElement.setAttribute(attribute, value);
  }

  #clearDocumentState(): void {
    if (!this.#ownsDocumentState) {
      return;
    }
    this.#ownsDocumentState = false;
    const root = this.#document.documentElement;
    root.removeAttribute(RESIZING_ATTRIBUTE);
    root.removeAttribute(DRAGGING_ATTRIBUTE);
  }
}
