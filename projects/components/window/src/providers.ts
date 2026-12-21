import { Provider } from '@angular/core';

import { MkiWindowConfigInput, provideMkiWindowConfig } from './config';
import { MkiWindowManager } from './window-manager';

/**
 * Creates a window manager of its own for a route or a component, optionally with settings.
 * Windows opened through it are destroyed together with that route or component.
 *
 * Put a `<mki-window-host>` inside the scope to render its windows.
 */
export function provideMkiWindowScope(config: MkiWindowConfigInput = {}): Provider[] {
  return [provideMkiWindowConfig(config), MkiWindowManager];
}
