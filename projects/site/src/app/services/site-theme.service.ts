import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type SiteTheme = 'light' | 'dark';
export type SiteStyleMode = 'pixel' | 'default' | 'raw';

/**
 * Controls the site light/dark theme (`data-mki-theme`) and the live style mode:
 * - `pixel`: loads mki.css and applies the site's minimalist pixel overrides
 * - `default`: loads mki.css with zero site overrides (stock component appearance)
 * - `raw`: disables the separate `mki-styles` stylesheet to demonstrate headless behavior
 */
@Injectable({ providedIn: 'root' })
export class SiteThemeService {
  readonly #document = inject(DOCUMENT);

  readonly theme = signal<SiteTheme>('light');
  readonly styleMode = signal<SiteStyleMode>('pixel');

  constructor() {
    this.#apply();
  }

  toggleTheme(): void {
    this.setTheme(this.theme() === 'light' ? 'dark' : 'light');
  }

  setTheme(theme: SiteTheme): void {
    this.theme.set(theme);
    this.#apply();
  }

  setStyleMode(mode: SiteStyleMode): void {
    this.styleMode.set(mode);
    this.#apply();
  }

  #apply(): void {
    const root = this.#document.documentElement;
    const theme = this.theme();
    const mode = this.styleMode();

    root.setAttribute('data-mki-theme', theme);
    if (mode === 'pixel') {
      root.setAttribute('data-site-style', 'pixel');
    } else {
      root.removeAttribute('data-site-style');
    }

    // Toggle only the dedicated `mki-styles` bundle so the site chrome stays styled in RAW mode.
    const disableMki = mode === 'raw';
    for (const sheet of Array.from(this.#document.styleSheets)) {
      if (this.#isMkiBundle(sheet)) {
        sheet.disabled = disableMki;
      }
    }
  }

  #isMkiBundle(sheet: CSSStyleSheet): boolean {
    if (sheet.href && /mki-styles(?:-[A-Za-z0-9]+)?\.css(?:\?|$)/.test(sheet.href)) {
      return true;
    }
    const owner = sheet.ownerNode as Element | null;
    if (owner?.tagName === 'LINK') {
      const href = owner.getAttribute('href') ?? '';
      if (href.includes('mki-styles')) {
        return true;
      }
    }
    return false;
  }
}
