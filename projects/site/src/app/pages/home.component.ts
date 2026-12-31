import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MkiTree, MkiTreeFolder, MkiTreeNodeEvent } from '@mki-ng/components/tree';
import {
  MkiWindowHost,
  MkiWindowManager,
  MkiWindowRef,
  centerPlacement,
  edgePlacement,
  provideMkiWindowScope,
} from '@mki-ng/components/window';

import { COMPONENT_REGISTRY } from '../registry/components.registry';
import { SiteTocService } from '../services/site-toc.service';

@Component({
  selector: 'site-hero-window',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mini-win">
      <p class="mini-copy">{{ body() }}</p>
      <div class="mini-actions">
        <button type="button" class="px-btn px-btn-sm" (click)="windowRef.togglePin()">
          {{ windowRef.pinned() ? 'UNPIN' : 'PIN' }}
        </button>
        <button type="button" class="px-btn px-btn-sm" (click)="windowRef.minimize()">
          MINIMIZE
        </button>
      </div>
    </div>
  `,
  styles: `
    .mini-win {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .mini-copy {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
    }
    .mini-actions {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
  `,
})
class HeroWindowContentComponent {
  readonly body = input('');
  protected readonly windowRef = inject(MkiWindowRef);
}

/** Interactive hero stage: scoped MkiWindowHost + MkiTree working together live. */
@Component({
  selector: 'site-hero-stage',
  imports: [MkiTree, MkiWindowHost],
  providers: [provideMkiWindowScope({ defaultSize: { width: 310, height: 186 }, minSize: { width: 220, height: 150 } })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stage">
      <div class="stage-bar">
        <span class="stage-title">LIVE PLAYGROUND</span>
        <span class="stage-hint">CLICK A FILE · DRAG OR RESIZE WINDOWS · MINIMIZE TO DOCK</span>
      </div>
      <div class="stage-grid">
        <div class="stage-tree">
          <mki-tree
            label="Demo files"
            class="mki-tree-lines mki-tree-compact"
            selectionMode="single"
            [nodes]="folders"
            (activate)="openFromNode($event)"
          />
        </div>
        <div class="stage-canvas px-dots">
          <div class="stage-bg-label">MKI-WINDOW-HOST (BOUNDARY="PARENT")</div>
          <mki-window-host boundary="parent" />
        </div>
      </div>
    </div>
  `,
  styles: `
    .stage {
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow);
    }

    .stage-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
      padding: 0.5rem 0.85rem;
      background: var(--site-surface-muted);
      border-bottom: 2px solid var(--site-border);
    }

    .stage-title {
      font: 700 11px / 1 var(--site-font-pixel);
    }

    .stage-hint {
      font: 500 11px / 1.2 var(--site-font-mono);
      color: var(--site-muted);
    }

    .stage-grid {
      display: grid;
      grid-template-columns: 210px minmax(0, 1fr);
      min-height: 290px;
    }

    .stage-tree {
      padding: 0.5rem 0.35rem;
      border-right: 2px solid var(--site-border);
      background: var(--site-surface);
      overflow: auto;
    }

    .stage-canvas {
      position: relative;
      min-height: 290px;
      overflow: hidden;
      isolation: isolate;
      z-index: 0;
    }

    .stage-bg-label {
      position: absolute;
      left: 12px;
      bottom: 10px;
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-muted);
      opacity: 0.65;
      pointer-events: none;
    }

    @media (max-width: 720px) {
      .stage-grid {
        grid-template-columns: 1fr;
      }

      .stage-tree {
        border-right: 0;
        border-bottom: 2px solid var(--site-border);
      }
    }
  `,
})
class HeroStageComponent implements AfterViewInit {
  readonly #windows = inject(MkiWindowManager);

  readonly folders: readonly MkiTreeFolder[] = [
    {
      id: 'workspace',
      name: 'mki-ng',
      items: [
        { id: 'welcome', name: 'welcome.txt' },
        { id: 'layers', name: 'three-layers.md' },
        { id: 'shortcuts', name: 'keyboard.cfg' },
      ],
    },
  ];

  readonly #notes: Readonly<Record<string, { title: string; body: string }>> = {
    welcome: {
      title: 'welcome.txt',
      body: 'Drag this title bar, resize any edge, or minimize me to the dock. No CSS framework required.',
    },
    layers: {
      title: 'three-layers.md',
      body: 'Behavior in Angular, styling in @layer mki CSS, theme via --mki-* custom properties. Toggle RAW on any component page!',
    },
    shortcuts: {
      title: 'keyboard.cfg',
      body: 'Focus a title bar and press Arrow keys to move, Shift+Arrow for larger steps, Alt+Arrow to resize, F6 to cycle.',
    },
  };

  ngAfterViewInit(): void {
    this.#windows.open(HeroWindowContentComponent, {
      id: 'welcome',
      title: 'welcome.txt',
      data: { body: this.#notes['welcome'].body },
      placement: centerPlacement(),
    });
  }

  protected openFromNode(event: MkiTreeNodeEvent): void {
    if (event.node.kind !== 'item') {
      return;
    }
    const id = String(event.node.id);
    const note = this.#notes[id];
    if (!note) {
      return;
    }
    this.#windows.open(HeroWindowContentComponent, {
      id,
      title: note.title,
      data: { body: note.body },
      placement: id === 'shortcuts' ? edgePlacement({ edge: 'right', margin: 16 }) : undefined,
    });
  }
}

@Component({
  selector: 'site-home',
  imports: [RouterLink, HeroStageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="home">
      <section class="hero">
        <div class="hero-kicker">
          <span class="px-badge px-badge-accent">ANGULAR 19 TO 22</span>
          <span class="px-badge">PLAIN CSS &#64;LAYER MKI</span>
          <span class="px-badge">MIT LICENSE</span>
        </div>

        <h1 class="hero-title">MKI-NG / COMPONENTS</h1>
        <p class="hero-sub">
          Utility UI components for Angular built on three clean layers: headless behavior,
          optional plain CSS in <code>&#64;layer mki</code>, and CSS custom properties for instant theming.
        </p>
        <p class="hero-origin">
          Curated, refined, and rebuilt from components originally crafted across my past personal projects.
        </p>

        <div class="hero-actions">
          <a class="px-btn px-btn-primary" routerLink="/docs/installation">GET STARTED →</a>
          <a class="px-btn" routerLink="/components/window">BROWSE COMPONENTS</a>
          <button type="button" class="install-box" (click)="copyInstall()">
            <span class="install-prompt">$</span>
            <code>{{ installCmd }}</code>
            <span class="install-copy">{{ copied() ? 'COPIED!' : 'COPY' }}</span>
          </button>
        </div>

        <div class="hero-stage">
          <site-hero-stage />
        </div>
      </section>

      <section class="pillars" aria-label="Design principles">
        <article class="pillar">
          <div class="pillar-num">01 / THREE LAYERS</div>
          <h2>BEHAVIOR, STYLE, THEME</h2>
          <p>
            Components embed zero appearance styles. Override any rule without specificity battles
            or swap the entire look using <code>--mki-*</code> variables.
          </p>
        </article>
        <article class="pillar">
          <div class="pillar-num">02 / ZERO CONFIG</div>
          <h2>WORKS OUT OF THE BOX</h2>
          <p>
            Inject <code>MkiWindowManager</code> and call <code>open()</code>, or drop in
            <code>&lt;mki-tree [nodes]="..." /&gt;</code>. No required providers or boilerplate.
          </p>
        </article>
        <article class="pillar">
          <div class="pillar-num">03 / MODULAR</div>
          <h2>SECONDARY ENTRY POINTS</h2>
          <p>
            Every component ships as its own entry point (<code>/window</code>, <code>/tree</code>,
            <code>/overflow-tab</code>, <code>/link-mapper</code>, <code>/facet-filter</code>),
            keeping your bundle lean and tree-shakeable.
          </p>
        </article>
      </section>

      <section class="showcase">
        <div class="showcase-head">
          <h2>COMPONENTS</h2>
          <span class="px-badge">{{ components.length }} AVAILABLE</span>
        </div>
        <div class="showcase-grid">
          @for (comp of components; track comp.id) {
            <a class="comp-card" [routerLink]="comp.path">
              <div class="comp-top">
                <span class="comp-name">{{ comp.title }}</span>
                <span class="px-badge">{{ comp.entryPoint }}</span>
              </div>
              <p class="comp-summary">{{ comp.summary }}</p>
              <div class="comp-tags">
                @for (tag of comp.tags; track tag) {
                  <span class="tag">{{ tag }}</span>
                }
              </div>
              <div class="comp-cta">OPEN DOCS &amp; EXAMPLES →</div>
            </a>
          }
        </div>
      </section>

      <footer class="home-footer">
        <span>&#64;mki-ng/components · MIT License</span>
        <span>
          Works with Angular 19 to 22 + &#64;angular/cdk ·
          <a
            href="https://www.npmjs.com/package/@mki-ng/components"
            target="_blank"
            rel="noopener noreferrer"
          >npm</a>
          ·
          <a
            href="https://github.com/doristien1208/mki-ng-tools-components"
            target="_blank"
            rel="noopener noreferrer"
          >GitHub</a>
        </span>
      </footer>
    </div>
  `,
  styles: `
    .home {
      max-width: 1120px;
      margin: 0 auto;
      padding: 3rem 1.5rem 4rem;
    }

    .hero-kicker {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }

    .hero-title {
      margin: 0 0 0.8rem;
      font: 700 clamp(28px, 4.5vw, 46px) / 1.12 var(--site-font-pixel);
    }

    .hero-sub {
      margin: 0 0 0.6rem;
      max-width: 62ch;
      font-size: 16px;
      color: var(--site-muted);
    }

    .hero-origin {
      margin: 0 0 1.5rem;
      padding-left: 0.75rem;
      max-width: 62ch;
      font: 400 13.5px / 1.55 var(--site-font-mono);
      color: var(--site-muted);
      border-left: 3px solid var(--site-accent);
    }

    .hero-actions {
      display: flex;
      align-items: stretch;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-bottom: 2.25rem;
    }

    .install-box {
      display: inline-flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.35rem 0.75rem;
      background: var(--site-code-bg);
      color: var(--site-code-fg);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
      cursor: pointer;
    }

    .install-box code {
      background: transparent;
      border: 0;
      padding: 0;
      font-size: 12.5px;
      color: inherit;
    }

    .install-prompt {
      color: var(--site-accent);
      font-family: var(--site-font-mono);
      font-weight: 700;
    }

    .install-copy {
      padding-left: 0.5rem;
      border-left: 1px solid rgb(255 255 255 / 0.2);
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-accent);
    }

    .pillars {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1.15rem;
      margin: 3rem 0;
    }

    .pillar {
      padding: 1.2rem;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow-sm);
    }

    .pillar-num {
      margin-bottom: 0.45rem;
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-accent);
    }

    .pillar h2 {
      margin: 0 0 0.5rem;
      font: 700 14px / 1.3 var(--site-font-pixel);
    }

    .pillar p {
      margin: 0;
      font-size: 14px;
      color: var(--site-muted);
    }

    .showcase {
      margin-top: 3rem;
    }

    .showcase-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 1.1rem;
      padding-bottom: 0.5rem;
      border-bottom: 2px solid var(--site-border);
    }

    .showcase-head h2 {
      margin: 0;
      font: 700 18px / 1 var(--site-font-pixel);
    }

    .showcase-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 1.25rem;
    }

    .comp-card {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      padding: 1.25rem;
      text-decoration: none;
      background: var(--site-surface);
      border: 2px solid var(--site-border);
      box-shadow: var(--site-shadow);
      transition: transform 70ms steps(2), box-shadow 70ms steps(2);
    }

    .comp-card:hover {
      transform: translate(-2px, -2px);
      box-shadow: 6px 6px 0 var(--site-border);
    }

    .comp-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .comp-name {
      font: 700 18px / 1.2 var(--site-font-pixel);
    }

    .comp-summary {
      margin: 0;
      font-size: 14px;
      color: var(--site-muted);
    }

    .comp-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .tag {
      padding: 0.15rem 0.45rem;
      font: 500 11px / 1.2 var(--site-font-mono);
      background: var(--site-surface-muted);
      border: 1px solid var(--site-border-soft);
    }

    .comp-cta {
      margin-top: auto;
      padding-top: 0.4rem;
      font: 700 11px / 1 var(--site-font-pixel);
      color: var(--site-accent);
    }

    .home-footer {
      margin-top: 4rem;
      padding-top: 1.25rem;
      border-top: 2px solid var(--site-border);
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      font: 500 12px / 1.4 var(--site-font-mono);
      color: var(--site-muted);
    }

    @media (max-width: 860px) {
      .pillars,
      .showcase-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class HomeComponent implements OnInit {
  protected readonly components = COMPONENT_REGISTRY;
  protected readonly installCmd = 'ng add @angular/cdk && npm install @mki-ng/components';
  protected readonly copied = signal(false);

  readonly #toc = inject(SiteTocService);
  readonly #document = inject(DOCUMENT);

  ngOnInit(): void {
    this.#toc.clear();
  }

  protected copyInstall(): void {
    const view = this.#document.defaultView;
    if (!view?.navigator?.clipboard) {
      return;
    }
    void view.navigator.clipboard.writeText(this.installCmd).then(() => {
      this.copied.set(true);
      view.setTimeout(() => this.copied.set(false), 1400);
    });
  }
}
