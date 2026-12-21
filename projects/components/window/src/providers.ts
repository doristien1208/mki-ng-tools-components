import { Provider } from '@angular/core';

import { MKI_WINDOW_SCOPE, MkiWindowConfig, provideMkiWindowConfig } from './config';
import { MkiWindowManager } from './window-manager';

/**
 * Creates a window manager of its own, optionally with settings. Put a `<mki-window-host>`
 * inside the scope to render its windows: unlike the global manager, a scope never creates
 * a host layer by itself.
 *
 * Where the providers go decides how long the windows live:
 *
 * - In the `providers` of a component: the windows close (without asking the close guards)
 *   when that component is destroyed, for example when the user leaves its page.
 * - In the `providers` of a route: Angular keeps the injector of a route after navigating
 *   away, so the windows stay and show up again when the route is visited again.
 */
export function provideMkiWindowScope(config: MkiWindowConfig = {}): Provider[] {
  return [
    provideMkiWindowConfig(config),
    { provide: MKI_WINDOW_SCOPE, useValue: true },
    MkiWindowManager,
  ];
}
