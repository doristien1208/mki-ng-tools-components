# mki-ng-tools-components

Angular 的工具型 UI 元件庫。每個元件都依行為規格重新設計與實作，規格在 [`docs/specs`](docs/specs)，共用的設計約定在 [`docs/design-principles.md`](docs/design-principles.md)。

| 元件 | Entry point | 狀態 |
|---|---|---|
| Window（浮動視窗管理） | `@mki-ng/components/window` | 已實作，尚未發佈 |
| Tree（資料夾樹） | — | 規格階段 |

> 套件名稱 `@mki-ng/components` 是暫定的，尚未發佈到 npm。class、CSS 變數與 selector 的前綴固定是 `mki`，不受套件名稱影響。

## 需求

- Angular 19 以上（`@angular/core`、`@angular/common`、`@angular/cdk` 皆為 peer dependency，`>=19`）。
- 不依賴任何 CSS 框架。樣式是一份純 CSS，全部在 `@layer mki` 內。

## 安裝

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

## 引入 stylesheet

三選一。整包是 `mki.css`，只要 Window 就用 `window.css`（兩者都已包含主題變數）。

在全域 CSS 以 `@import` 引入（Tailwind v4 專案也是這樣）：

```css
@import '@mki-ng/components/styles/mki.css';
```

或在 `angular.json` 的 `styles` 加入：

```json
"styles": ["node_modules/@mki-ng/components/styles/window.css", "src/styles.css"]
```

所有規則都在 `@layer mki`，使用端沒有分層的 CSS 一定贏，覆寫時不必拼 specificity：

```css
:root {
  --mki-color-accent: #0d9488; /* 全域主題變數 */
  --mki-window-radius: 4px; /* Window 專屬變數 */
  --mki-window-host-z: 500; /* 整個視窗層的層級 */
}
```

明暗主題預設跟隨系統。在任一元素設 `data-mki-theme="light"` 或 `data-mki-theme="dark"` 可固定該元素以下的主題。完整的 class、狀態 attribute 與變數清單見 [`docs/specs/window.md`](docs/specs/window.md) 第 5 節。

不載入 stylesheet 時，視窗的位置、尺寸、堆疊、鍵盤操作照常運作，只是沒有外觀。

## Window 最小範例

1. 在根元件放一個宿主層。它蓋住整個 viewport，但不攔截指標事件。

```ts
import { Component, inject } from '@angular/core';
import { MkiWindowHost, MkiWindowManager } from '@mki-ng/components/window';

import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-root',
  imports: [MkiWindowHost],
  template: `
    <button type="button" (click)="openNotes()">Notes</button>
    <mki-window-host />
  `,
})
export class AppComponent {
  private readonly windows = inject(MkiWindowManager);

  openNotes(): void {
    const ref = this.windows.open<NotesComponent, string>(NotesComponent, {
      id: 'notes', // 同一個 id 再開一次只會聚焦，不會有第二個實例
      title: 'Notes',
      data: { text: 'hello' }, // 依 NotesComponent 的 input 做型別檢查
      size: { width: 420, height: 320 },
    });
    ref?.closed.then((result) => console.log('closed with', result));
  }
}
```

2. 內容是任意元件。它可以注入自己所在視窗的參照，不需要知道識別碼。

```ts
import { Component, inject, input } from '@angular/core';
import { MkiWindowRef } from '@mki-ng/components/window';

@Component({
  selector: 'app-notes',
  template: `
    <p>{{ text() }}</p>
    <button type="button" (click)="done()">Done</button>
  `,
})
export class NotesComponent {
  readonly text = input('');
  private readonly windowRef = inject<MkiWindowRef<NotesComponent, string>>(MkiWindowRef);

  done(): void {
    // 釘選中的視窗在動作完成後保留
    if (!this.windowRef.pinned()) {
      void this.windowRef.close('done');
    }
  }
}
```

`open()` 回傳視窗參照（`MkiWindowRef`）：`close(result?)`、`minimize()`、`restore()`、`focus()`、`togglePin()`、`setTitle()`、`setPosition()`、`setSize()`、`setData()`、`addCloseGuard()`，以及唯讀訊號 `title`、`state`、`pinned`、`position`、`size`、`focused`。淘汰策略拒絕開啟時回傳 `null`。

## 設定的三層

優先序由高到低：單次 `open()` 的 options、局部範圍、全域。沒寫的項目往下一層繼承。

```ts
// 1. 全域：app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideMkiWindowConfig, rejectWhenFull } from '@mki-ng/components/window';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMkiWindowConfig({
      maxWindows: 8,
      evictionStrategy: rejectWhenFull(),
      labels: { close: '關閉', minimize: '最小化' },
    }),
  ],
};
```

```ts
// 2. 局部範圍：掛在 route 或元件上。這個範圍有自己的管理器，
//    範圍銷毀時其下的視窗一併銷毀。
import { Component, inject } from '@angular/core';
import { MkiWindowHost, MkiWindowManager, provideMkiWindowScope } from '@mki-ng/components/window';

@Component({
  selector: 'app-editor',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope({ maxWindows: 3, dockPosition: 'top-right' })],
  template: `
    <div style="position: relative; height: 480px">
      <mki-window-host boundary="parent" />
    </div>
  `,
})
export class EditorComponent {
  private readonly windows = inject(MkiWindowManager); // 這個範圍自己的管理器
}
```

```ts
// 3. 單次開啟
import { centerPlacement } from '@mki-ng/components/window';

windows.open(NotesComponent, {
  placement: centerPlacement(),
  resizable: false,
  closeOnEscape: true,
});
```

設定項一覽見規格第 4 節。可替換的邏輯是函式：定位策略（內建 `cascadePlacement()`、`centerPlacement()`、`edgePlacement()`）與淘汰策略（內建 `evictOldestUnpinned()`、`rejectWhenFull()`）都可以換成自己的函式。

宿主層的 input：

| Input | 說明 |
|---|---|
| `boundary` | `'viewport'`（預設）、`'parent'`（填滿最近的定位祖先）或任一元素 |
| `insets` | 邊界內視窗不得進入的保留區域，例如 `{ top: 48 }` |
| `dockPosition` | 最小化清單所在角落 |

在 `<mki-window-host>` 內放 `<ng-template mkiWindowDock let-windows>` 可取代整個 Dock，放 `<ng-template mkiWindowDockItem let-window>` 可取代每一列。

## 鍵盤操作

| 按鍵 | 動作 |
|---|---|
| `F6`／`Shift`+`F6` | 切換到下一個／上一個視窗（`cycleShortcut` 可改） |
| 方向鍵（焦點在標題列） | 移動視窗；加 `Shift` 用較大步距 |
| `Alt`+方向鍵（焦點在標題列） | 調整視窗尺寸 |
| `Esc` | 關閉視窗（需開啟 `closeOnEscape`） |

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
