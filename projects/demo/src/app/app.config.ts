import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { MkiWindowLabels, provideMkiWindowConfig } from '@mki-ng/components/window';

/**
 * The library ships English texts. The demo replaces all of them with different wording to
 * show the global config layer. The same setting is how the texts are localized.
 */
const LABELS: MkiWindowLabels = {
  close: 'Close window',
  closeDisabled: 'This window is pinned. Unpin it to close it.',
  minimize: 'Minimize window',
  pin: 'Pin window',
  unpin: 'Unpin window',
  pinned: 'Pinned window',
  moveHint: 'Use the arrow keys to move the window, with Shift for bigger steps. Add Alt to resize it.',
  dock: 'Minimized',
  restore: (title) => `Show ${title}`,
  closeWindow: (title) => `Close ${title} window`,
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideMkiWindowConfig({ labels: LABELS }),
  ],
};
