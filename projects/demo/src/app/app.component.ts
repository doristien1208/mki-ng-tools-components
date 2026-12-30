import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { DemoNavigation } from './navigation';

/** One acceptance page per component. The switch at the top of each panel changes pages. */
@Component({
  selector: 'demo-root',
  imports: [NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-container *ngComponentOutlet="navigation.component()" />`,
})
export class AppComponent {
  protected readonly navigation = inject(DemoNavigation);
}
