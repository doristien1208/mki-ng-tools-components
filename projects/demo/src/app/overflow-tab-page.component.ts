import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  MkiOverflowTab,
  MkiOverflowTabActivation,
  MkiOverflowTabEdgeButtons,
  MkiOverflowTabIconTemplate,
  MkiOverflowTabId,
  MkiOverflowTabItem,
  MkiOverflowTabPanel,
  MkiOverflowTabStrategy,
  compactOverflow,
  menuOverflow,
  slideOverflow,
} from '@mki-ng/components/overflow-tab';

import { PageSwitchComponent } from './navigation';

type Theme = 'system' | 'light' | 'dark';

/** A tab of the page. `icon` is the name of a drawing of the page, or a letter. */
interface DemoTab extends MkiOverflowTabItem {
  readonly icon?: string;
}

/** The drawings the icon template of the page knows, as paths on a 16 by 16 grid. */
const DRAWINGS: Readonly<Record<string, string>> = {
  list: 'M3 4h10M3 8h10M3 12h10',
  swap: 'M3 5h8l-2-2M13 11H5l2 2',
  grid: 'M2.5 2.5H7V7H2.5zM9 2.5h4.5V7H9zM2.5 9H7v4.5H2.5zM9 9h4.5v4.5H9z',
  clock: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11zM8 5v3l2 1.5',
  file: 'M4 2h5l3 3v9H4zM9 2v3h3',
  user: 'M8 8a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5zM3 13.5c.6-2.3 2.6-3.5 5-3.5s4.4 1.2 5 3.5',
  chat: 'M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z',
  tag: 'M2.5 2.5h5l6 6-5 5-6-6z',
  star: 'M8 2l1.8 3.7 4.1.6-3 2.9.7 4.1L8 11.4l-3.6 1.9.7-4.1-3-2.9 4.1-.6z',
  chart: 'M2.5 13.5h11M4.5 11V8M8 11V4M11.5 11V6.5',
  gear: 'M8 5.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2',
};

const PAIR: readonly DemoTab[] = [
  { id: 'details', label: 'Details', icon: 'list' },
  { id: 'changes', label: 'Changes', icon: 'swap', badge: 25 },
];

const MANY: readonly DemoTab[] = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'activity', label: 'Activity', icon: 'clock', badge: 3 },
  { id: 'files', label: 'Files', icon: 'file' },
  { id: 'members', label: 'Members', icon: 'user' },
  { id: 'reviews', label: 'Reviews', icon: 'chat', badge: 12 },
  { id: 'labels', label: 'Labels', icon: 'tag' },
  { id: 'starred', label: 'Starred', icon: 'star' },
  { id: 'insights', label: 'Insights', icon: 'chart' },
  { id: 'archive', label: 'Archive', icon: 'file', disabled: true },
  { id: 'settings', label: 'Settings', icon: 'gear' },
];

/** Letters as icons, and one tab without an icon: it has no compact form. */
const MIXED: readonly DemoTab[] = [
  { id: 'inbox', label: 'Inbox', icon: 'I', badge: 7 },
  { id: 'drafts', label: 'Drafts', icon: 'D' },
  { id: 'plain', label: 'No icon' },
  { id: 'sent', label: 'Sent', icon: 'S' },
  { id: 'history', label: 'History', icon: 'H' },
];

/**
 * A strategy that is wrong on purpose: it puts the selected tab in the menu and forgets the
 * last tab. The strip corrects both.
 */
const careless: MkiOverflowTabStrategy = ({ tabs }) =>
  tabs.slice(0, -1).map((tab, index) => ({ id: tab.id, form: tab.selected || index > 2 ? 'menu' : 'full' }));

/** Acceptance page of the overflow tab: every strategy in a frame whose width the page sets. */
@Component({
  selector: 'demo-overflow-tab-page',
  imports: [MkiOverflowTab, MkiOverflowTabIconTemplate, MkiOverflowTabPanel, PageSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './overflow-tab-page.component.html',
  styleUrls: ['./window-page.component.css', './overflow-tab-page.component.css'],
})
export class OverflowTabPageComponent {
  private readonly document = inject(DOCUMENT);

  protected readonly drawings = DRAWINGS;
  protected readonly strategies = {
    compact: compactOverflow(),
    slide: slideOverflow(),
    menu: menuOverflow(),
    careless,
  };

  // ---------------------------------------------------------------- settings

  protected readonly theme = signal<Theme>(
    (this.document.documentElement.getAttribute('data-mki-theme') as Theme | null) ?? 'system',
  );
  /** Width of every frame, in pixels. */
  protected readonly width = signal(420);
  protected readonly direction = signal<'ltr' | 'rtl'>('ltr');
  protected readonly edgeButtons = signal<MkiOverflowTabEdgeButtons>('auto');
  protected readonly activation = signal<MkiOverflowTabActivation>('auto');
  protected readonly small = signal(false);
  /** Whether the page gives the strip it controls the tab the user asked for. */
  protected readonly passBack = signal(true);

  // ---------------------------------------------------------------- data, owned by the page

  private readonly bigBadge = signal(false);
  private readonly mixed = signal<readonly DemoTab[]>(MIXED);
  private added = 0;

  protected readonly pair = computed<readonly DemoTab[]>(() =>
    this.bigBadge() ? PAIR.map((tab) => (tab.badge === undefined ? tab : { ...tab, badge: '1,250' })) : PAIR,
  );
  protected readonly mixedTabs = this.mixed.asReadonly();
  protected readonly many = MANY;

  /** The selection of the first strip is controlled by the page. The other strips manage theirs. */
  protected readonly pairView = signal<MkiOverflowTabId | null>('details');
  protected readonly views = signal<Readonly<Record<string, MkiOverflowTabId | null>>>({});
  protected readonly log = signal<readonly string[]>([]);

  // ---------------------------------------------------------------- handlers

  protected setTheme(theme: Theme): void {
    this.theme.set(theme);
    const root = this.document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-mki-theme');
    } else {
      root.setAttribute('data-mki-theme', theme);
    }
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  /** The strip the page controls asked for a tab. */
  protected onPairRequest(id: MkiOverflowTabId | null): void {
    this.record('controlled', id);
    if (this.passBack()) {
      this.pairView.set(id);
    }
  }

  /** A strip that manages its own selection reported a change. */
  protected onChange(strip: string, id: MkiOverflowTabId | null): void {
    this.record(strip, id);
    this.views.update((views) => ({ ...views, [strip]: id }));
  }

  protected labelOf(tabs: readonly DemoTab[], id: MkiOverflowTabId | null | undefined): string {
    return tabs.find((tab) => tab.id === id)?.label ?? 'no tab';
  }

  protected toggleBadge(): void {
    this.bigBadge.update((big) => !big);
  }

  protected addTab(): void {
    this.added++;
    this.mixed.update((tabs) => [...tabs, { id: `added-${this.added}`, label: `Added ${this.added}`, icon: 'A' }]);
  }

  protected removeSelected(): void {
    const selected = this.views()['mixed'];
    this.mixed.update((tabs) => tabs.filter((tab) => tab.id !== selected));
  }

  protected toggleDisabled(): void {
    this.mixed.update((tabs) => tabs.map((tab) => (tab.id === 'history' ? { ...tab, disabled: !tab.disabled } : tab)));
  }

  protected reset(): void {
    this.bigBadge.set(false);
    this.mixed.set(MIXED);
    this.log.set([]);
  }

  private record(strip: string, id: MkiOverflowTabId | null): void {
    this.log.update((log) => [`${strip}: selectedChange ${id === null ? 'null' : id}`, ...log].slice(0, 12));
  }
}
