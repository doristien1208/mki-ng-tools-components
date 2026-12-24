import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

/** Zero-dependency minimalist code block with copy-to-clipboard button. */
@Component({
  selector: 'site-code-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="code-shell">
      @if (filename() || lang()) {
        <div class="code-bar">
          <span class="code-label">{{ filename() || lang().toUpperCase() }}</span>
          <button type="button" class="copy-btn" (click)="copy()">
            {{ copied() ? 'COPIED!' : 'COPY' }}
          </button>
        </div>
      } @else {
        <button type="button" class="copy-btn copy-float" (click)="copy()">
          {{ copied() ? 'COPIED!' : 'COPY' }}
        </button>
      }
      <pre class="code-pre"><code>{{ trimmed() }}</code></pre>
    </div>
  `,
  styles: `
    .code-shell {
      position: relative;
      background: var(--site-code-bg);
      color: var(--site-code-fg);
      border: 2px solid var(--site-border);
      overflow: hidden;
    }

    .code-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.4rem 0.75rem;
      border-bottom: 1.5px solid rgb(255 255 255 / 0.14);
      background: rgb(255 255 255 / 0.04);
    }

    .code-label {
      font: 700 10px / 1 var(--site-font-pixel);
      color: var(--site-code-muted);
      letter-spacing: 0.05em;
    }

    .copy-btn {
      padding: 0.2rem 0.5rem;
      border: 1.5px solid rgb(255 255 255 / 0.35);
      background: transparent;
      color: var(--site-code-fg);
      font: 700 10px / 1 var(--site-font-pixel);
      cursor: pointer;
    }

    .copy-btn:hover {
      border-color: var(--site-accent);
      color: var(--site-accent);
    }

    .copy-float {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
    }

    .code-pre {
      margin: 0;
      padding: 1rem 1.1rem;
      overflow-x: auto;
      font: 400 13px / 1.6 var(--site-font-mono);
      tab-size: 2;
    }
  `,
})
export class CodeBlockComponent {
  readonly code = input.required<string>();
  readonly lang = input<string>('ts');
  readonly filename = input<string>('');

  readonly #document = inject(DOCUMENT);
  protected readonly copied = signal(false);
  protected readonly trimmed = computed(() => this.code().trim());

  protected copy(): void {
    const view = this.#document.defaultView;
    const text = this.trimmed();
    if (!view?.navigator?.clipboard) {
      return;
    }
    void view.navigator.clipboard.writeText(text).then(() => {
      this.copied.set(true);
      view.setTimeout(() => this.copied.set(false), 1400);
    });
  }
}
