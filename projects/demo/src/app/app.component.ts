import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { DemoNavigation } from './navigation';
import { TreePageComponent } from './tree-page.component';
import { WindowPageComponent } from './window-page.component';

/** One acceptance page per component. The switch at the top of each panel changes pages. */
@Component({
  selector: 'demo-root',
  imports: [TreePageComponent, WindowPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (navigation.page()) {
      @case ('tree') {
        <demo-tree-page />
      }
      @default {
        <demo-window-page />
      }
    }
  `,
})
export class AppComponent {
  protected readonly navigation = inject(DemoNavigation);
}
