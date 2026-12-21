import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { MkiWindowLabels, provideMkiWindowConfig } from '@mki-ng/components/window';

/** The library ships English texts. The demo replaces all of them (global config layer). */
const LABELS: MkiWindowLabels = {
  close: '關閉',
  closeDisabled: '已釘選的視窗無法關閉，請先取消釘選。',
  minimize: '最小化',
  pin: '釘選',
  unpin: '取消釘選',
  pinned: '已釘選',
  moveHint: '方向鍵移動視窗；按住 Shift 使用較大步距；按住 Alt 改為調整尺寸。',
  dock: '最小化的視窗',
  restore: (title) => `還原 ${title}`,
  closeWindow: (title) => `關閉 ${title}`,
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideMkiWindowConfig({ labels: LABELS }),
  ],
};
