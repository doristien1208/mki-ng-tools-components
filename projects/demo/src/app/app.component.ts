import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { LinkMapperPageComponent } from './link-mapper-page.component';
import { DemoNavigation } from './navigation';
import { OverflowTabPageComponent } from './overflow-tab-page.component';
import { TreePageComponent } from './tree-page.component';
import { WindowPageComponent } from './window-page.component';

/** One acceptance page per component. The switch at the top of each panel changes pages. */
@Component({
  selector: 'demo-root',
  imports: [LinkMapperPageComponent, OverflowTabPageComponent, TreePageComponent, WindowPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (navigation.page()) {
      @case ('tree') {
        <demo-tree-page />
      }
      @case ('overflow-tab') {
        <demo-overflow-tab-page />
      }
      @case ('link-mapper') {
        <demo-link-mapper-page />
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
