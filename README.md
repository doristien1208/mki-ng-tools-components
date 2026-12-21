# mki-ng-tools-components

Angular 的工具型 UI 元件庫。每個元件都依行為規格重新設計與實作，規格在 [`docs/specs`](docs/specs)，共用的設計約定在 [`docs/design-principles.md`](docs/design-principles.md)。

| 元件 | Entry point | 狀態 | 文件 |
|---|---|---|---|
| Window（浮動視窗管理） | `@mki-ng/components/window` | 已實作，尚未發佈 | [使用說明](docs/guides/window.md)、[規格](docs/specs/window.md) |
| Tree（資料夾樹） | — | 規格階段 | [規格](docs/specs/tree.md) |

> 套件名稱 `@mki-ng/components` 是暫定的，尚未發佈到 npm。class、CSS 變數與 selector 的前綴固定是 `mki`，不受套件名稱影響。

## 需求

- Angular 19 以上（`@angular/core`、`@angular/common`、`@angular/cdk` 皆為 peer dependency，`>=19`）。
- 不依賴任何 CSS 框架。樣式是一份純 CSS，全部在 `@layer mki` 內。

## 快速開始

### 1. 安裝

```bash
npm install @mki-ng/components @angular/cdk
```

發佈前想在別的專案試用，可以先在本 repo 建置，再安裝產物資料夾：

```bash
npm run build
```

```bash
npm install /path/to/mki-ng-tools-components/dist/components
```

### 2. 引入樣式

在全域 CSS 加一行（整包，含主題變數與所有元件）：

```css
@import '@mki-ng/components/styles/mki.css';
```

只要 Window 時，改在 `angular.json` 的 `styles` 加入 `node_modules/@mki-ng/components/styles/window.css`（已包含主題變數）。

所有規則都在 `@layer mki`，自己沒有分層的 CSS 一定贏，覆寫時不必拼 specificity：

```css
:root {
  --mki-color-accent: #0d9488;
  --mki-window-radius: 4px;
}
```

明暗主題預設跟隨系統；在祖先元素設 `data-mki-theme="light"` 或 `"dark"` 可固定。

### 3. 開啟第一個視窗

在根元件放一個宿主層 `<mki-window-host>`，再以 `MkiWindowManager` 開啟視窗。宿主層蓋住整個 viewport，但不攔截指標事件。

```ts
import { Component, inject } from '@angular/core';
import { MkiWindowHost, MkiWindowManager } from '@mki-ng/components/window';

import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-root',
  imports: [MkiWindowHost],
  template: `
    <button type="button" (click)="openNotes()">開啟筆記</button>
    <mki-window-host />
  `,
})
export class AppComponent {
  private readonly windows = inject(MkiWindowManager);

  openNotes(): void {
    const ref = this.windows.open<NotesComponent, string>(NotesComponent, {
      title: '筆記',
      data: { text: 'hello' },
    });
    ref?.closed.then((result) => console.log('closed with', result));
  }
}
```

內容是任意元件。`data` 依它的 input 做型別檢查；它可以注入自己所在視窗的參照 `MkiWindowRef`。

```ts
import { Component, inject, input } from '@angular/core';
import { MkiWindowRef } from '@mki-ng/components/window';

@Component({
  selector: 'app-notes',
  template: `
    <p>{{ text() }}</p>
    <button type="button" (click)="done()">完成</button>
  `,
})
export class NotesComponent {
  readonly text = input('');
  private readonly windowRef = inject<MkiWindowRef<NotesComponent, string>>(MkiWindowRef);

  done(): void {
    void this.windowRef.close('done');
  }
}
```

### 接下來

[Window 使用說明](docs/guides/window.md) 有完整內容：

- 開啟選項與視窗參照的 API（關閉回傳值、關閉前檢查、標題、釘選）
- 設定的三層：全域 `provideMkiWindowConfig()`、局部範圍 `provideMkiWindowScope()`、單次 options
- 定位策略與淘汰策略：內建項目與自訂寫法
- Dock 的位置與 template 取代
- 樣式客製：class、`data-*` attribute、CSS 變數、明暗主題，以及不載入 stylesheet 時要補的規則
- 鍵盤操作（`F6` 切換視窗、方向鍵移動、`Alt`+方向鍵縮放）與無障礙
- 常見做法與已知限制

## 開發

需要 Node 22。

```bash
npm install
```

```bash
npm start
```

`npm start` 啟動展示 app（`projects/demo`），它同時是手動驗收頁，可走完規格第 8 節的 12 個情境。

```bash
npm test
```

```bash
npm run build
```

`npm test` 以 headless Chrome 跑 library 的測試；`npm run build` 把 library 建置到 `dist/components`。專案結構與新增元件的流程見 [`docs/README.md`](docs/README.md)。

## 授權

[MIT](LICENSE)
