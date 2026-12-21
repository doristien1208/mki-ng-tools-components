# Window 使用說明

浮動視窗管理：在頁面上開啟可移動、可縮放、可最小化、可釘選的視窗，內容是任意 Angular 元件。

這份文件寫給使用元件的開發者。行為的完整定義（每條需求、驗收情境、設計取捨）在 [規格](../specs/window.md)。

- [1. 安裝](#1-安裝)
- [2. 引入 stylesheet](#2-引入-stylesheet)
- [3. 快速開始](#3-快速開始)
- [4. 開啟選項](#4-開啟選項)
- [5. 視窗參照](#5-視窗參照)
- [6. 視窗管理器](#6-視窗管理器)
- [7. 宿主層](#7-宿主層)
- [8. 設定的三層](#8-設定的三層)
- [9. 定位策略與淘汰策略](#9-定位策略與淘汰策略)
- [10. Dock](#10-dock)
- [11. 自訂拖曳把手](#11-自訂拖曳把手)
- [12. 樣式客製](#12-樣式客製)
- [13. 鍵盤操作與無障礙](#13-鍵盤操作與無障礙)
- [14. 常見做法](#14-常見做法)
- [15. 不透過 Angular 使用狀態核心](#15-不透過-angular-使用狀態核心)
- [16. 已知限制](#16-已知限制)

## 1. 安裝

```bash
npm install @mki-ng/components @angular/cdk
```

| Peer dependency | 版本 | 用途 |
|---|---|---|
| `@angular/core` | `>=19.0.0` | |
| `@angular/common` | `>=19.0.0` | |
| `@angular/cdk` | `>=19.0.0` | 目前 Window 只用到 `@angular/cdk/platform` 判斷是否在瀏覽器執行 |

所有 API 都從 secondary entry point `@mki-ng/components/window` 匯入。元件與指令都是 standalone，用到哪個就放進該元件的 `imports`。

> 套件名稱 `@mki-ng/components` 是暫定的，尚未發佈到 npm。發佈前可以在本 repo 執行 `npm run build`，再以 `npm install <repo 路徑>/dist/components` 安裝建置產物。

## 2. 引入 stylesheet

Angular 元件本身不帶任何外觀，只輸出 class 與 `data-*` attribute。外觀來自套件附帶的純 CSS，全部包在 `@layer mki` 內。

| 檔案 | 內容 |
|---|---|
| `styles/mki.css` | 整包：主題變數加上所有元件 |
| `styles/theme.css` | 只有主題變數（`--mki-*`） |
| `styles/window.css` | Window 的規則；檔案開頭已 `@import './theme.css'` |

**方式一：整包。** 在全域 CSS 加一行：

```css
@import '@mki-ng/components/styles/mki.css';
```

**方式二：只引入 Window。** 在 `angular.json` 的 `styles` 列出需要的檔案：

```json
"styles": [
  "node_modules/@mki-ng/components/styles/theme.css",
  "node_modules/@mki-ng/components/styles/window.css",
  "src/styles.css"
]
```

`window.css` 已經引入 `theme.css`，所以只列 `window.css` 也可以；兩個都列不會重複輸出（Angular 建置時會合併相同的檔案）。同樣的檔案也可以在全域 CSS 用 `@import '@mki-ng/components/styles/window.css'` 引入。

### 不載入 stylesheet 時

以下行為由元件以 inline style 寫入，不依賴 stylesheet：宿主層蓋住邊界、視窗的位置、尺寸、堆疊順序、宿主層讓指標事件穿透、最小化時隱藏、拖曳標題列移動、所有鍵盤操作。

缺少的是外觀與縮放把手的幾何：把手是空的 `div`，沒有位置與尺寸，就無法用指標縮放。要自己寫外觀時，至少補上這些規則：

```css
.mki-window {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  background: Canvas;
  border: 1px solid GrayText;
}
.mki-window-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.mki-window-resize-handle {
  position: absolute;
}
.mki-window-resize-handle[data-edge='n'] { top: -4px; left: 8px; right: 8px; height: 8px; cursor: ns-resize; }
.mki-window-resize-handle[data-edge='s'] { bottom: -4px; left: 8px; right: 8px; height: 8px; cursor: ns-resize; }
.mki-window-resize-handle[data-edge='e'] { right: -4px; top: 8px; bottom: 8px; width: 8px; cursor: ew-resize; }
.mki-window-resize-handle[data-edge='w'] { left: -4px; top: 8px; bottom: 8px; width: 8px; cursor: ew-resize; }
.mki-window-resize-handle[data-edge='ne'] { top: -4px; right: -4px; width: 12px; height: 12px; cursor: nesw-resize; }
.mki-window-resize-handle[data-edge='se'] { bottom: -4px; right: -4px; width: 12px; height: 12px; cursor: nwse-resize; }
.mki-window-resize-handle[data-edge='sw'] { bottom: -4px; left: -4px; width: 12px; height: 12px; cursor: nesw-resize; }
.mki-window-resize-handle[data-edge='nw'] { top: -4px; left: -4px; width: 12px; height: 12px; cursor: nwse-resize; }
.mki-window-dock {
  position: absolute;
  right: 16px;
  bottom: 16px;
  background: Canvas;
}
```

`.mki-window-body` 的三條規則讓內容在視窗內捲動；最後一段把 Dock 放到右下角（不寫的話 Dock 會出現在宿主層左上角，仍可使用）。

## 3. 快速開始

**步驟 1：放置宿主層。** 宿主層是所有視窗繪製的地方。在根元件放一個 `<mki-window-host>`；它蓋住整個 viewport，但不攔截指標事件，底下的內容照常可以操作。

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

**步驟 2：寫內容元件。** 內容是一般的元件。`data` 的每個 key 對應它的一個 input，編譯期會檢查名稱與型別。內容元件可以注入自己所在視窗的參照 `MkiWindowRef`，不需要知道識別碼。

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

`open()` 的第二個型別參數（這裡是 `string`）是關閉時回傳值的型別。按「完成」時，開啟端的 `ref.closed` 會收到 `'done'`；從標題列的關閉鈕關閉時收到 `undefined`。

## 4. 開啟選項

`MkiWindowManager.open(component, options)` 的 `options` 全部可省略。標示「設定」的預設值來自[設定的三層](#8-設定的三層)，括號內是內建預設。

| 選項 | 型別 | 預設 | 說明 |
|---|---|---|---|
| `id` | `string` | 自動產生（`mki-window-1`、`mki-window-2`……） | 視窗識別碼。以已存在的 id 再次開啟時不會建立第二個實例，見下方「重複開啟」 |
| `title` | `string` | `''` | 標題列文字，也是視窗的無障礙名稱 |
| `data` | 內容元件 input 的部分集合 | 不傳 | 交給內容元件的 input。不是 input 的 key 會在執行期丟出錯誤 |
| `icon` | `string \| TemplateRef<unknown>` | 無 | 標題列與 Dock 的圖示：文字（emoji、icon font 的 ligature）或 template |
| `position` | `{ x: number; y: number }` | 由 `placement` 決定 | 左上角在邊界內的座標，會被限制在邊界內 |
| `size` | `{ width: number; height: number }` | 設定 `defaultSize`（400×300） | 會被限制在 `minSize`、`maxSize` 與邊界內 |
| `pinned` | `boolean` | `false` | 開啟時就釘選 |
| `movable` | `boolean` | 設定 `movable`（`true`） | 是否可移動 |
| `resizable` | `boolean` | 設定 `resizable`（`true`） | 是否可縮放 |
| `resizeEdges` | `readonly MkiWindowResizeEdge[]` | 設定 `resizeEdges`（八向） | 啟用的縮放方向：`'n'`、`'ne'`、`'e'`、`'se'`、`'s'`、`'sw'`、`'w'`、`'nw'` |
| `minSize` | `{ width; height }` | 設定 `minSize`（200×150） | 最小尺寸。與邊界衝突時以最小尺寸為準 |
| `maxSize` | `{ width; height } \| null` | 設定 `maxSize`（`null`） | 最大尺寸；`null` 表示以邊界為上限 |
| `placement` | `MkiWindowPlacementStrategy` | 設定 `placement`（`cascadePlacement()`） | 沒給 `position` 時用來決定位置 |
| `reopenBehavior` | `'focus' \| 'update'` | 設定 `reopenBehavior`（`'focus'`） | 重複開啟時是否換成這次的 `data` |
| `closeOnEscape` | `boolean` | 設定 `closeOnEscape`（`false`） | 焦點在視窗內時按 `Esc` 是否關閉 |
| `injector` | `Injector` | 視窗外框的 injector | 內容元件的父 injector，見下方說明 |

**回傳值。** 視窗參照 `MkiWindowRef<C, R>`。已達 `maxWindows` 且淘汰策略拒絕時回傳 `null`。

**例外。** 第一個參數不是元件，或 `data` 有不是 input 的 key，`open()` 會丟出 `Error`，視窗不會開啟。

**重複開啟。** 以已存在的 `id` 呼叫 `open()`：最小化中的會還原，視窗移到最上層並取得焦點，回傳同一個參照。`reopenBehavior` 為 `'update'` 且這次有傳 `data` 時才換成新的資料；標題、尺寸等其他選項一律不變。

**`injector`。** 預設情況下，內容元件從 `<mki-window-host>` 所在位置往上找 service，而不是從呼叫 `open()` 的元件。要讓內容元件取得開啟端的 providers，把開啟端的 injector 傳進來；`MkiWindowRef` 仍然可以注入。

```ts
private readonly injector = inject(Injector);

openWithMyProviders(): void {
  // 內容元件改從這個元件的 injector 往上找 service
  this.windows.open(NotesComponent, { title: '筆記', injector: this.injector });
}
```

**`data` 的型別。** 依內容元件推導：`input()`、`model()` 宣告的 signal input 以寫入型別檢查；其他公開、不是 signal、output 或方法的成員（例如 `@Input()` 欄位）在編譯期也接受，開啟時再檢查它是不是 input。必填 input（`input.required()`）有沒有傳，編譯期無法檢查。

## 5. 視窗參照

`MkiWindowRef<C, R>` 是一個視窗的操作介面。`C` 是內容元件，`R` 是關閉時回傳值的型別。取得方式有三種：

- 開啟端：`open()` 的回傳值。
- 內容元件內：`inject(MkiWindowRef)`。要型別時寫成 `inject<MkiWindowRef<MyContent, MyResult>>(MkiWindowRef)`。
- 任何地方：`MkiWindowManager.get(id)`。

### 唯讀狀態（signal）

| 成員 | 型別 | 說明 |
|---|---|---|
| `id` | `string` | 識別碼（一般屬性，不是 signal） |
| `title` | `Signal<string>` | 標題 |
| `state` | `Signal<'open' \| 'minimized'>` | 開啟中或最小化。關閉後視窗不存在，沒有「已關閉」狀態 |
| `pinned` | `Signal<boolean>` | 是否釘選 |
| `position` | `Signal<{ x; y }>` | 左上角座標 |
| `size` | `Signal<{ width; height }>` | 尺寸 |
| `data` | `Signal<…>` | 目前交給內容元件的資料 |
| `focused` | `Signal<boolean>` | 是否為最上層的開啟中視窗 |
| `isClosed` | `Signal<boolean>` | 是否已關閉 |
| `record` | `Signal<MkiWindowEntry>` | 完整的視窗紀錄；關閉後保留最後的值 |
| `closed` | `Promise<R \| undefined>` | 視窗消失後 resolve，值是 `close()` 帶的回傳值 |

### 操作

| 方法 | 說明 |
|---|---|
| `close(result?: R): Promise<boolean>` | 要求關閉。釘選中、或關閉前檢查不通過時 resolve `false`，視窗留著 |
| `minimize()` | 最小化到 Dock |
| `restore()` | 從 Dock 還原，位置、尺寸、捲動位置與內容狀態都保留 |
| `focus()` | 移到最上層並取得焦點；最小化中的會先還原 |
| `setPinned(pinned: boolean)`、`togglePin()` | 設定或切換釘選 |
| `setTitle(title: string)` | 變更標題 |
| `setPosition({ x, y })` | 移動，會被限制在邊界內 |
| `setSize({ width, height })` | 以左上角為基準改尺寸，套用尺寸限制與邊界 |
| `setData(data)` | 換掉交給內容元件的資料 |
| `addCloseGuard(guard): () => void` | 加入關閉前檢查，回傳移除這個檢查的函式 |

### 開啟端的用法

```ts
async openAndWait(): Promise<void> {
  const ref = this.windows.open<NotesComponent, string>(NotesComponent, {
    id: 'notes',
    title: '筆記',
  });
  if (!ref) {
    return; // 已達上限，且淘汰策略拒絕開啟
  }

  ref.setTitle('筆記（編輯中）');
  ref.setPinned(true);
  console.log(ref.state(), ref.pinned(), ref.position(), ref.size());

  console.log(await ref.close('bye')); // false：釘選中的視窗不會關閉
  ref.setPinned(false);
  console.log(await ref.close('bye')); // true
  console.log(await ref.closed); // 'bye'
}
```

### 內容元件內的用法

見[快速開始](#3-快速開始)的 `NotesComponent`，以及[常見做法](#14-常見做法)的關閉前檢查與自動關閉。

### 關閉回傳值

`closed` 一定會 resolve，值依關閉方式而定：

| 關閉方式 | `closed` 的值 |
|---|---|
| `ref.close(result)`、`manager.close(id, result)` | `result` |
| 標題列或 Dock 的關閉鈕、`Esc`、`closeAll()` | `undefined` |
| 被淘汰、`forceCloseAll()`、局部範圍銷毀 | `undefined` |

### 關閉前檢查

`addCloseGuard(guard)` 的 `guard` 是 `() => boolean | Promise<boolean>`。回傳 `false`、resolve `false` 或丟出例外都會讓視窗留著。同一個視窗可以加多個檢查，依加入順序執行，任一個不通過就停止。

- 會經過檢查：`close()`、標題列與 Dock 的關閉鈕、`Esc`、`manager.close()`、`manager.closeAll()`。
- 不經過檢查：被淘汰、`forceCloseAll()`、局部範圍銷毀。
- 釘選中的視窗不會執行檢查，直接回報未關閉。
- 視窗關閉後它的檢查自動移除，內容元件不需要自己清理。

## 6. 視窗管理器

`MkiWindowManager` 管理一組視窗。根 injector 有一個全域實例；`provideMkiWindowScope()` 會在它所在的 injector 另建一個。

| 成員 | 說明 |
|---|---|
| `open(component, options?)` | 開啟視窗，見[開啟選項](#4-開啟選項) |
| `get(id)` | 取得視窗參照，不存在時為 `undefined` |
| `close(id, result?)` | 等同 `ref.close()` |
| `minimize(id)`、`restore(id)`、`focus(id)` | 等同視窗參照的同名方法 |
| `activate(id)` | 移到最上層，但不移動鍵盤焦點 |
| `setData(id, data)` | 等同 `ref.setData()`（不做編譯期型別檢查） |
| `minimizeAll()` | 全部最小化 |
| `closeAll(): Promise<void>` | 關閉所有未釘選的視窗，關閉前檢查照常執行 |
| `forceCloseAll()` | 關閉全部，包含釘選與最小化的視窗，不經過關閉前檢查 |
| `cycle(direction?: 1 \| -1): boolean` | 焦點移到下一個（`1`）或上一個（`-1`）開啟中的視窗；沒有視窗時回傳 `false` |
| `windows`、`openWindows`、`minimizedWindows` | `Signal` 形式的視窗清單，依堆疊順序，最後一個在最上層 |
| `focusedWindow` | 最上層的開啟中視窗，或 `null` |
| `config` | 這個管理器實際使用的設定 |
| `store` | 背後不依賴 Angular 的狀態核心，見[第 15 節](#15-不透過-angular-使用狀態核心) |

```ts
async tidyUp(): Promise<void> {
  this.windows.minimizeAll();
  await this.windows.closeAll(); // 釘選的留下；關閉前檢查照常執行
  this.windows.forceCloseAll(); // 全部關閉，不經過關閉前檢查
}
```

## 7. 宿主層

`<mki-window-host>` 繪製一個管理器的所有視窗與 Dock。每個管理器放一個：根元件放一個給全域管理器；每個局部範圍內再各放一個。同一個管理器放了兩個宿主層時，開發模式會在 console 警告。

| Input | 型別 | 預設 | 說明 |
|---|---|---|---|
| `boundary` | `'viewport' \| 'parent' \| HTMLElement \| ElementRef<HTMLElement> \| (() => HTMLElement \| ElementRef<HTMLElement> \| null \| undefined)` | 設定 `boundary`（`'viewport'`） | 視窗的活動範圍。`'parent'` 填滿最近的定位祖先；元素則跟隨該元素的 padding box |
| `insets` | `Partial<{ top; right; bottom; left }>` | 設定 `insets`（全為 0） | 邊界內視窗不得進入的保留區域，與設定逐項合併 |
| `dockPosition` | `'top-left' \| 'top-right' \| 'bottom-left' \| 'bottom-right'` | 設定 `dockPosition`（`'bottom-right'`） | Dock 所在角落 |

邊界或保留區域變動時（視窗縮放、元素尺寸改變、input 改變），所有視窗會重新限制在範圍內。

以某個元素為邊界，並保留上方 48px 給工具列：

```ts
@Component({
  selector: 'app-workspace-layout',
  imports: [MkiWindowHost],
  template: `
    <div class="layout">
      <aside>側欄</aside>
      <main #workspace class="workspace">工作區</main>
    </div>
    <mki-window-host [boundary]="workspace" [insets]="{ top: 48 }" />
  `,
})
export class WorkspaceLayoutComponent {}
```

宿主層的層級由 CSS 變數 `--mki-window-host-z`（預設 `1000`）決定。所有視窗都在這一層之內排序，不會和頁面其他元素的 `z-index` 互相競爭。

## 8. 設定的三層

設定由外而內合併，內層蓋過外層，沒寫的項目往外繼承：

1. 內建預設值（`MKI_WINDOW_DEFAULT_CONFIG`）。
2. **全域**：`provideMkiWindowConfig()` 放在 application providers。
3. **局部範圍**：`provideMkiWindowScope()` 放在元件或 route 的 providers（兩者的生命週期不同，見[常見做法](#綁在某個頁面或區塊的局部範圍)）。巢狀的範圍繼承外層範圍。
4. **宿主層 input**：只有 `boundary`、`insets`、`dockPosition`。
5. **單次 `open()` options**：只有開啟選項表中有的項目。

`insets` 與 `labels` 逐項合併，其他項目整個取代。

設定在管理器建立時讀取一次，之後不會再變。另外，`provideMkiWindowConfig()` 只影響在它之下建立的管理器：放在一般元件的 providers 而沒有同時建立範圍，全域管理器看不到它。要讓某個區塊有不同設定，用 `provideMkiWindowScope()`。

### 設定項一覽

| 設定項 | 型別 | 內建預設 | 可設定的位置 |
|---|---|---|---|
| `maxWindows` | `number \| null` | `null`（無上限） | 全域、範圍 |
| `evictionStrategy` | `MkiWindowEvictionStrategy` | `evictOldestUnpinned()` | 全域、範圍 |
| `reopenBehavior` | `'focus' \| 'update'` | `'focus'` | 全域、範圍、單次 |
| `defaultSize` | `{ width; height }` | 400×300 | 全域、範圍（單次用 `size`） |
| `minSize` | `{ width; height }` | 200×150 | 全域、範圍、單次 |
| `maxSize` | `{ width; height } \| null` | `null`（以邊界為上限） | 全域、範圍、單次 |
| `placement` | `MkiWindowPlacementStrategy` | `cascadePlacement()` | 全域、範圍、單次 |
| `boundary` | 見[宿主層](#7-宿主層) | `'viewport'` | 全域、範圍、宿主層 |
| `insets` | `Partial<{ top; right; bottom; left }>` | 全為 0 | 全域、範圍、宿主層 |
| `movable` | `boolean` | `true` | 全域、範圍、單次 |
| `resizable` | `boolean` | `true` | 全域、範圍、單次 |
| `resizeEdges` | `readonly MkiWindowResizeEdge[]` | 八向 | 全域、範圍、單次 |
| `keyboardStep` | `number` | `10`（px） | 全域、範圍 |
| `keyboardStepLarge` | `number` | `50`（px） | 全域、範圍 |
| `closeOnEscape` | `boolean` | `false` | 全域、範圍、單次 |
| `cycleShortcut` | `string \| null` | `'F6'` | 全域、範圍 |
| `dockPosition` | `'top-left' \| 'top-right' \| 'bottom-left' \| 'bottom-right'` | `'bottom-right'` | 全域、範圍、宿主層 |
| `labels` | `Partial<MkiWindowLabels>` | 英文，見下表 | 全域、範圍 |

`cycleShortcut` 的寫法：最後一段是按鍵（`KeyboardEvent.key`，不分大小寫），前面可加 `ctrl`、`alt`、`meta`（或 `cmd`），以 `+` 連接，例如 `'ctrl+F6'`、`'alt+w'`。加按 `Shift` 一律反向切換。`null` 停用。

### 顯示文字（`labels`）

| Key | 內建值 | 用途 |
|---|---|---|
| `close` | `Close` | 關閉鈕名稱 |
| `closeDisabled` | `Pinned windows cannot be closed. Unpin the window first.` | 釘選時關閉鈕的說明 |
| `minimize` | `Minimize` | 最小化鈕名稱 |
| `pin`／`unpin` | `Pin`／`Unpin` | 釘選鈕名稱與提示 |
| `pinned` | `Pinned` | Dock 內釘選標記的替代文字 |
| `moveHint` | `Arrow keys move the window. Hold Shift for larger steps. Hold Alt to resize instead.` | 拖曳把手的鍵盤說明 |
| `dock` | `Minimized windows` | Dock 的名稱與標題 |
| `restore` | `(title) => 'Restore ' + title` | Dock 還原鈕名稱 |
| `closeWindow` | `(title) => 'Close ' + title` | Dock 關閉鈕名稱 |

### 全域

```ts
// app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideMkiWindowConfig } from '@mki-ng/components/window';

export const appConfig: ApplicationConfig = {
  providers: [
    provideMkiWindowConfig({
      maxWindows: 8,
      defaultSize: { width: 480, height: 360 },
      labels: {
        close: '關閉',
        closeDisabled: '已釘選的視窗無法關閉，請先取消釘選。',
        minimize: '最小化',
        pin: '釘選',
        unpin: '取消釘選',
        pinned: '已釘選',
        moveHint: '方向鍵移動視窗，按住 Shift 移動較大距離，按住 Alt 改為調整尺寸。',
        dock: '已最小化的視窗',
        restore: (title) => `還原 ${title}`,
        closeWindow: (title) => `關閉 ${title}`,
      },
    }),
  ],
};
```

### 局部範圍

`provideMkiWindowScope(config)` 建立一個新的管理器，並可同時覆寫設定。範圍內注入 `MkiWindowManager` 會拿到這個管理器；在範圍內放一個宿主層來繪製它的視窗。範圍所在的元件銷毀時，它的視窗一併關閉（不經過關閉前檢查）。

```ts
import { Component, inject } from '@angular/core';
import {
  MkiWindowHost,
  MkiWindowManager,
  centerPlacement,
  provideMkiWindowScope,
} from '@mki-ng/components/window';

import { NotesComponent } from './notes.component';

@Component({
  selector: 'app-editor-page',
  imports: [MkiWindowHost],
  providers: [provideMkiWindowScope({ maxWindows: 3, dockPosition: 'top-right' })],
  template: `
    <section class="editor-area">
      <button type="button" (click)="openNotes()">開啟筆記</button>
      <mki-window-host boundary="parent" />
    </section>
  `,
  styles: `
    .editor-area {
      position: relative; /* boundary="parent" 填滿最近的定位祖先 */
      height: 480px;
    }
  `,
})
export class EditorPageComponent {
  private readonly windows = inject(MkiWindowManager); // 這個範圍自己的管理器

  openNotes(): void {
    this.windows.open(NotesComponent, {
      title: '筆記',
      placement: centerPlacement(), // 單次 options 優先於範圍與全域設定
      resizable: false,
    });
  }
}
```

### 單次

上例 `openNotes()` 的 `placement` 與 `resizable` 只影響這一個視窗。

## 9. 定位策略與淘汰策略

兩者都是函式，可以直接換成自己寫的。

### 定位策略

沒有指定 `position` 時，由定位策略決定新視窗的左上角。

| 內建 | 參數與預設 | 行為 |
|---|---|---|
| `cascadePlacement(options?)` | `origin`：`{ x: 24, y: 24 }`；`offset`：`{ x: 28, y: 28 }` | 階梯排列：從 `origin` 起每格往右下偏移 `offset`，使用第一個沒有被佔用的位置；關閉視窗後該位置可再使用 |
| `centerPlacement()` | — | 置中 |
| `edgePlacement(options)` | `edge`：`'top' \| 'right' \| 'bottom' \| 'left'`（必填）；`margin`：`16`；`align`：`'start' \| 'center' \| 'end'`，預設 `'center'` | 貼齊可用區域的一邊 |

```ts
cascadePlacement({ origin: { x: 40, y: 40 }, offset: { x: 32, y: 32 } });
edgePlacement({ edge: 'right', margin: 24, align: 'start' });
```

自訂策略的型別是 `MkiWindowPlacementStrategy`：接收一個 context，回傳 `{ x, y }`。

| Context 欄位 | 內容 |
|---|---|
| `size` | 新視窗的尺寸（已套用尺寸限制） |
| `bounds` | 邊界尺寸 |
| `insets` | 保留區域 |
| `area` | 可用區域（邊界扣掉保留區域），`{ x, y, width, height }`，座標以邊界左上角為原點 |
| `windows` | 已存在的視窗紀錄（含最小化的），依堆疊順序 |

回傳值會先取整數，再限制在邊界內，所以策略不需要自己處理超出範圍。

```ts
import { MkiWindowPlacementStrategy } from '@mki-ng/components/window';

/** 沿可用區域的右緣由上往下排，每多一個視窗往下錯開 40px。 */
export function rightColumnPlacement(gap = 16): MkiWindowPlacementStrategy {
  return ({ size, area, windows }) => ({
    x: area.x + area.width - size.width - gap,
    y: area.y + gap + windows.length * 40,
  });
}
```

### 淘汰策略

只在設定了 `maxWindows`、且視窗數（含最小化的）已達上限時，開啟新視窗前呼叫。

| 內建 | 行為 |
|---|---|
| `evictOldestUnpinned()` | 預設。依開啟順序關閉最舊的未釘選視窗，直到新視窗放得下。全部都釘選時沒有可關閉的，允許超過上限 |
| `rejectWhenFull()` | 拒絕開啟，`open()` 回傳 `null` |

自訂策略的型別是 `MkiWindowEvictionStrategy`：接收 `{ windows, maxWindows }`，回傳以下其一：

| 回傳 | 結果 |
|---|---|
| `{ action: 'evict', ids: [...] }` | 關閉這些視窗（不經過關閉前檢查），再開啟新視窗 |
| `{ action: 'reject' }` | 不開啟，`open()` 回傳 `null` |
| `{ action: 'allow' }` | 照樣開啟，允許超過上限 |

```ts
import { MkiWindowEvictionStrategy } from '@mki-ng/components/window';

/** 先淘汰最小化的視窗，再淘汰最舊的；騰不出空間就拒絕開啟。 */
export function evictMinimizedFirst(): MkiWindowEvictionStrategy {
  return ({ windows, maxWindows }) => {
    const needed = windows.length - maxWindows + 1;
    const ids = windows
      .filter((record) => !record.pinned)
      .sort((a, b) =>
        a.state !== b.state ? (a.state === 'minimized' ? -1 : 1) : a.order - b.order,
      )
      .slice(0, needed)
      .map((record) => record.id);
    return ids.length >= needed ? { action: 'evict', ids } : { action: 'reject' };
  };
}
```

視窗紀錄的 `order` 是建立順序（越小越舊），與堆疊順序無關。

兩個自訂策略都透過設定使用：

```ts
provideMkiWindowConfig({
  maxWindows: 5,
  placement: rightColumnPlacement(),
  evictionStrategy: evictMinimizedFirst(),
});
```

## 10. Dock

有最小化的視窗時，宿主層顯示 Dock：一份可收合的清單，每列有還原與關閉兩個按鈕，釘選的視窗有標記、關閉鈕停用。

位置用設定 `dockPosition` 或宿主層 input `dockPosition` 指定四個角落之一。Dock 會避開 `insets` 保留的區域。

### 取代每一列

在宿主層內放 `<ng-template mkiWindowDockItem let-window>`。`window` 是該列視窗的 `MkiWindowRef`。Dock 的外框、標題與收合仍由元件提供，列裡的按鈕由你負責。

```ts
import { Component } from '@angular/core';
import { MkiWindowDockItemTemplate, MkiWindowHost } from '@mki-ng/components/window';

@Component({
  selector: 'app-dock-rows',
  imports: [MkiWindowHost, MkiWindowDockItemTemplate],
  template: `
    <mki-window-host dockPosition="bottom-left">
      <ng-template mkiWindowDockItem let-window>
        <button type="button" class="mki-window-dock-restore" (click)="window.restore()">
          <span class="mki-window-dock-title">{{ window.title() }}</span>
        </button>
        <button type="button" [disabled]="window.pinned()" (click)="window.close()">關閉</button>
      </ng-template>
    </mki-window-host>
  `,
})
export class DockRowsComponent {}
```

### 取代整個 Dock

放 `<ng-template mkiWindowDock let-windows let-position="position">`。`windows` 是所有最小化視窗的 `MkiWindowRef` 陣列，`position` 是解析後的 `dockPosition`。外觀、定位與無障礙都由你負責。

宿主層本身不接收指標事件，但 template 外面有一層由元件渲染的 `display: contents; pointer-events: auto` 容器，所以自訂 Dock 不需要額外設定就能點擊；這層容器沒有方框，不會擋住底下的內容。

```ts
import { Component } from '@angular/core';
import { MkiWindowDockTemplate, MkiWindowHost } from '@mki-ng/components/window';

@Component({
  selector: 'app-task-bar',
  imports: [MkiWindowHost, MkiWindowDockTemplate],
  template: `
    <mki-window-host [insets]="{ bottom: 40 }">
      <ng-template mkiWindowDock let-windows let-position="position">
        <nav class="task-bar" [attr.data-position]="position" aria-label="已最小化的視窗">
          @for (window of windows; track window.id) {
            <button type="button" (click)="window.restore()">{{ window.title() }}</button>
          }
        </nav>
      </ng-template>
    </mki-window-host>
  `,
  styles: `
    .task-bar {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: var(--mki-window-inset-bottom); /* 用 insets 保留的空間，視窗不會蓋住它 */
      display: flex;
      gap: 4px;
    }
  `,
})
export class TaskBarComponent {}
```

宿主層會寫入 `--mki-window-inset-top`、`-right`、`-bottom`、`-left` 四個變數（值為 px），自訂 Dock 可以用它們定位。

## 11. 自訂拖曳把手

標題列本身就是拖曳把手。要在內容裡多提供一個（例如工具列），在該元素加上 `mkiWindowDragHandle`。它和標題列的行為相同：指標拖曳移動，取得焦點時方向鍵移動、`Alt`+方向鍵縮放。

把手內的按鈕、連結、輸入欄位、`contenteditable` 不會開始拖曳；其他元素要排除時加上 `data-mki-no-drag`。

```ts
import { Component } from '@angular/core';
import { MkiWindowDragHandle } from '@mki-ng/components/window';

@Component({
  selector: 'app-viewer',
  imports: [MkiWindowDragHandle],
  template: `
    <div class="toolbar" mkiWindowDragHandle>
      <span>拖曳工具列也能移動視窗</span>
      <button type="button">按鈕不會開始拖曳</button>
      <span data-mki-no-drag>標了 data-mki-no-drag 的區塊也不會</span>
    </div>
  `,
})
export class ViewerComponent {}
```

這個指令只能用在視窗的內容元件裡。

## 12. 樣式客製

### 結構與 class

```
mki-window-host                  [data-boundary]
├─ mki-window                    [data-state] [data-focused] [data-pinned] [data-dragging] [data-resizing]
│  ├─ mki-window-header          拖曳把手
│  │  ├─ mki-window-icon
│  │  ├─ mki-window-title
│  │  └─ mki-window-controls
│  │     └─ mki-window-control   [data-action]（三個）
│  ├─ mki-window-body            內容元件
│  └─ mki-window-resize-handle   [data-edge]（每個啟用的方向一個）
└─ mki-window-dock               [data-expanded] [data-position]
   ├─ mki-window-dock-header
   │  ├─ mki-window-dock-label
   │  └─ mki-window-dock-count
   └─ mki-window-dock-list
      └─ mki-window-dock-item    [data-pinned]
         ├─ mki-window-dock-restore
         │  ├─ mki-window-icon
         │  └─ mki-window-dock-title
         ├─ mki-window-dock-pin
         └─ mki-window-dock-close
```

### 狀態 attribute

| Attribute | 所在元素 | 值 |
|---|---|---|
| `data-state` | `.mki-window` | `open`、`minimized` |
| `data-focused` | `.mki-window` | 存在時為最上層的開啟中視窗 |
| `data-pinned` | `.mki-window`、`.mki-window-dock-item` | 存在時為釘選 |
| `data-dragging` | `.mki-window` | 存在時正在以指標拖曳 |
| `data-resizing` | `.mki-window` | 存在時正在以指標縮放 |
| `data-action` | `.mki-window-control` | `pin`、`minimize`、`close` |
| `data-edge` | `.mki-window-resize-handle` | `n`、`ne`、`e`、`se`、`s`、`sw`、`w`、`nw` |
| `data-boundary` | `.mki-window-host` | `viewport`、`parent`、`element` |
| `data-expanded` | `.mki-window-dock` | 存在時清單展開 |
| `data-position` | `.mki-window-dock` | `top-left`、`top-right`、`bottom-left`、`bottom-right` |
| `data-mki-window-resizing` | 文件根元素（`<html>`） | 縮放進行中才存在，值為方向 |
| `data-mki-window-dragging` | 文件根元素（`<html>`） | 拖曳進行中才存在 |

布林狀態以 attribute 是否存在表達，請用 `[data-pinned]` 而不是 `[data-pinned='true']`。停用的控制鈕以 `aria-disabled="true"` 表達，釘選鈕的狀態以 `aria-pressed` 表達。

### CSS 變數

Window 專屬變數，未設定時退回主題變數：

| 變數 | 預設 | 用途 |
|---|---|---|
| `--mki-window-host-z` | `1000` | 宿主層的層級 |
| `--mki-window-bg`／`--mki-window-fg` | `--mki-color-surface`／`--mki-color-on-surface` | 視窗與 Dock 的底色、文字色 |
| `--mki-window-border` | `--mki-color-border` | 邊框與分隔線 |
| `--mki-window-radius` | `--mki-radius` | 圓角 |
| `--mki-window-shadow`／`--mki-window-shadow-focused` | `--mki-shadow`／`--mki-shadow-raised` | 一般與焦點視窗的陰影 |
| `--mki-window-accent` | `--mki-color-accent` | 焦點與釘選標示 |
| `--mki-window-header-height` | `2.25rem` | 標題列高度 |
| `--mki-window-header-bg`／`--mki-window-header-fg` | `--mki-color-surface-muted`／`--mki-color-muted` | 標題列底色、非焦點時的文字色 |
| `--mki-window-body-padding` | `0.75rem` | 內容區內距 |
| `--mki-window-resize-handle-size` | `8px` | 縮放把手的感應寬度 |
| `--mki-window-dock-width`／`--mki-window-dock-max-height`／`--mki-window-dock-offset` | `15rem`／`15rem`／`1rem` | Dock 寬度、清單最大高度、與邊界的距離 |

主題變數（`theme.css`，所有元件共用）：`--mki-font`、`--mki-font-size`、`--mki-radius`、`--mki-radius-small`、`--mki-duration`、`--mki-easing`、`--mki-color-surface`、`--mki-color-surface-muted`、`--mki-color-on-surface`、`--mki-color-muted`、`--mki-color-border`、`--mki-color-hover`、`--mki-color-accent`、`--mki-color-on-accent`、`--mki-color-danger`、`--mki-color-on-danger`、`--mki-shadow`、`--mki-shadow-raised`。

### 明暗主題

預設跟隨系統（`prefers-color-scheme`）。要固定時，在宿主層的任一祖先元素設 `data-mki-theme`：

```html
<html data-mki-theme="dark">
```

值為 `light` 或 `dark`。視窗繪製在宿主層之內，所以這個 attribute 要放在宿主層的祖先上才有效。

使用者開啟「減少動態效果」（`prefers-reduced-motion: reduce`）時，開啟動畫與過場效果會關閉。

### 用自己的 CSS 覆寫

所有規則都在 `@layer mki`。沒有分層的 CSS 一定贏過分層的 CSS，所以覆寫時不需要提高 specificity。

```css
/* 全站：主題變數與 Window 變數 */
:root {
  --mki-color-accent: #0d9488;
  --mki-window-radius: 4px;
}

/* 只影響某個區塊裡的視窗：變數設在該區塊宿主層的祖先上 */
.editor-area {
  --mki-window-header-height: 2rem;
  --mki-window-body-padding: 0;
}

/* 直接改規則 */
.mki-window[data-pinned] .mki-window-title {
  font-style: italic;
}
```

注意：

- 覆寫要寫在全域 stylesheet。視窗外框屬於套件元件的 view，元件內 `styles` 的 CSS（預設的 emulated encapsulation）碰不到 `.mki-window-*`。內容元件自己的 `styles` 照常作用在內容上。
- 你的 CSS 如果也使用 `@layer`，先宣告的 layer 優先序最低。要讓自己的 layer 都贏過 mki，在最前面宣告順序，例如 `@layer mki, base, components;`。

## 13. 鍵盤操作與無障礙

| 按鍵 | 焦點位置 | 動作 |
|---|---|---|
| `F6`／`Shift`+`F6`（`cycleShortcut`） | 任何位置 | 依開啟順序切換到下一個／上一個開啟中的視窗；焦點在所有視窗之外時，進入最上層視窗 |
| `Tab`／`Shift`+`Tab` | 視窗內 | 依序為拖曳把手（標題列）、釘選、最小化、關閉、內容 |
| 方向鍵 | 拖曳把手 | 移動 `keyboardStep`（10px）；加 `Shift` 移動 `keyboardStepLarge`（50px） |
| `Alt`+方向鍵 | 拖曳把手 | 調整右緣與下緣，步距同上；加 `Shift` 使用較大步距 |
| `Enter`／`Space` | 控制鈕、Dock 的列 | 啟動該控制 |
| `Esc` | 視窗內 | `closeOnEscape` 為 `true` 時關閉視窗 |

無障礙：

- 視窗是 `role="dialog"`、`aria-modal="false"`，以標題為名稱（`aria-labelledby`）。
- 開啟與還原時，焦點移到視窗本身。關閉後焦點回到開啟前的元素；該元素已不存在時，交給下一個最上層視窗。最小化時焦點同樣移出。
- 控制鈕都是原生 `<button>`，名稱來自 `labels`。釘選中的關閉鈕以 `aria-disabled` 表達停用，並以 `aria-describedby` 說明原因。
- 拖曳把手的鍵盤操作說明以 `aria-describedby` 提供（`labels.moveHint`）。
- 最小化的視窗設為 `inert` 與 `aria-hidden`，不會被 Tab 或螢幕閱讀器讀到。
- Dock 是 `role="region"` 的清單，每列的還原與關閉是兩個獨立按鈕。
- 鍵盤焦點移入某個視窗時，該視窗也會移到最上層。
- 有多個宿主層時，切換快捷鍵由焦點所在的宿主層處理，只在它自己的視窗之間切換。焦點不在任何視窗內時，由最早建立、且有開啟中視窗的宿主層處理。

## 14. 常見做法

### 單一實例視窗

給固定的 `id`。再次開啟只會聚焦既有的視窗；要換成新資料時加 `reopenBehavior: 'update'`。

```ts
import { Component, inject, input } from '@angular/core';
import { MkiWindowManager } from '@mki-ng/components/window';

export interface Item {
  readonly id: string;
  readonly name: string;
}

@Component({ selector: 'app-inspector', template: `{{ item().name }}` })
export class InspectorComponent {
  readonly item = input.required<Item>();
}

@Component({ selector: 'app-item-list', template: '' })
export class ItemListComponent {
  private readonly windows = inject(MkiWindowManager);

  inspect(item: Item): void {
    this.windows.open(InspectorComponent, {
      id: 'inspector', // 固定的 id：整個 app 只有一個屬性視窗
      title: '屬性',
      data: { item },
      reopenBehavior: 'update', // 已開啟時換成新的 item；預設的 'focus' 只聚焦、不換資料
    });
  }

  inspectEach(item: Item): void {
    this.windows.open(InspectorComponent, {
      id: `inspector-${item.id}`, // 每個項目各一個視窗
      title: item.name,
      data: { item },
    });
  }
}
```

### 有未儲存的變更時擋下關閉

在內容元件的建構式加入關閉前檢查。檢查也可以回傳 `Promise<boolean>`，例如等待自己的確認對話框。

```ts
import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MkiWindowRef } from '@mki-ng/components/window';

@Component({
  selector: 'app-draft',
  template: `
    <textarea (input)="dirty.set(true)"></textarea>
    <button type="button" (click)="save()">儲存</button>
  `,
})
export class DraftComponent {
  protected readonly dirty = signal(false);
  private readonly windowRef = inject(MkiWindowRef);
  private readonly document = inject(DOCUMENT);

  constructor() {
    // 標題列與 Dock 的關閉鈕、close()、closeAll()、Esc 都會先經過這裡
    this.windowRef.addCloseGuard(
      () =>
        !this.dirty() ||
        (this.document.defaultView?.confirm('有未儲存的變更，確定要關閉嗎？') ?? false),
    );
  }

  save(): void {
    // ……寫回資料……
    this.dirty.set(false);
  }
}
```

被淘汰、`forceCloseAll()` 與局部範圍銷毀不會經過這個檢查。需要保證不被淘汰的視窗，請釘選它或改用 `rejectWhenFull()`。

### 動作完成後自動關閉，釘選時保留

釘選表示使用者想讓視窗留著。`close()` 對釘選的視窗本來就會回報 `false`，明確判斷 `pinned()` 能讓意圖更清楚。

```ts
import { Component, inject } from '@angular/core';
import { MkiWindowManager, MkiWindowRef } from '@mki-ng/components/window';

@Component({
  selector: 'app-color-picker',
  template: `
    @for (color of colors; track color) {
      <button type="button" (click)="pick(color)">{{ color }}</button>
    }
  `,
})
export class ColorPickerComponent {
  protected readonly colors = ['red', 'green', 'blue'];
  private readonly windowRef = inject<MkiWindowRef<ColorPickerComponent, string>>(MkiWindowRef);

  pick(color: string): void {
    // ……套用顏色……
    // 選完就關閉；使用者釘選了視窗，代表想連續套用，就留著
    if (!this.windowRef.pinned()) {
      void this.windowRef.close(color);
    }
  }
}

@Component({ selector: 'app-toolbar', template: '' })
export class ToolbarComponent {
  private readonly windows = inject(MkiWindowManager);

  async chooseColor(): Promise<void> {
    const ref = this.windows.open<ColorPickerComponent, string>(ColorPickerComponent, {
      id: 'color-picker',
      title: '選擇顏色',
    });
    const color = await ref?.closed; // 從標題列關閉時是 undefined
    console.log(color);
  }
}
```

### 綁在某個頁面或區塊的局部範圍

把 `provideMkiWindowScope()` 放在頁面元件的 `providers`，並在頁面內放宿主層，見[第 8 節的局部範圍範例](#局部範圍)。離開頁面時元件銷毀，這個範圍的視窗一起關閉；全域的視窗不受影響。

也可以放在 route 的 `providers`，但生命週期不同：Angular 不會在離開頁面時銷毀 route 的 injector，所以視窗會留在管理器裡，回到該頁面時再次出現，直到整個 app 結束。兩種掛法的行為都有測試驗證（`W-04`）。

| 掛法 | 離開頁面時 | 回到頁面時 |
|---|---|---|
| 元件的 `providers` | 視窗關閉（不經過關閉前檢查），`closed` 收到 `undefined` | 新的管理器，沒有視窗 |
| route 的 `providers` | 視窗留在管理器裡，畫面上不顯示 | 同一個管理器，原本的視窗再次出現 |

```ts
import { Component } from '@angular/core';
import { Routes } from '@angular/router';
import { MkiWindowHost, provideMkiWindowScope } from '@mki-ng/components/window';

import { EditorPageComponent } from '../editor-page.component';

@Component({
  selector: 'app-board-page',
  imports: [MkiWindowHost],
  template: `<mki-window-host />`,
})
export class BoardPageComponent {}

export const routes: Routes = [
  // 範圍寫在元件的 providers：離開頁面時元件銷毀，視窗一起關閉
  { path: 'editor', component: EditorPageComponent },
  // 範圍寫在 route 的 providers：Angular 不會在離開頁面時銷毀 route 的 injector，
  // 視窗會留著，回到這個頁面時再次出現
  { path: 'board', component: BoardPageComponent, providers: provideMkiWindowScope({ maxWindows: 5 }) },
];
```

## 15. 不透過 Angular 使用狀態核心

`MkiWindowStore` 是不依賴 Angular 的狀態核心：視窗清單（清單順序就是堆疊順序）、開啟與淘汰、限制在邊界內、關閉前檢查。它和 Angular 層一起從 `@mki-ng/components/window` 匯出，所以專案仍需安裝 Angular，但核心本身不使用 Angular API，可以在測試或其他框架中使用。

```ts
import {
  MKI_WINDOW_DEFAULT_CONFIG,
  MKI_WINDOW_NO_INSETS,
  MkiWindowRecord,
  MkiWindowStore,
} from '@mki-ng/components/window';

function render(windows: readonly MkiWindowRecord<string>[]): void {
  console.log(windows.map((record) => `${record.title} ${record.state}`));
}

const store = new MkiWindowStore<string>(MKI_WINDOW_DEFAULT_CONFIG);
store.setBounds({ width: 1280, height: 800 }, MKI_WINDOW_NO_INSETS);
const unsubscribe = store.subscribe(render);
store.onClosed((event) => console.log('closed', event.record.id, event.reason));

const result = store.open({ content: 'notes', title: 'Notes' });
if (result.status === 'created') {
  store.minimize(result.record.id);
  void store.requestClose(result.record.id);
}
unsubscribe();
```

`content` 可以是任何值（Angular 層放的是元件類別）。`store.open()` 回傳 `{ status: 'created' | 'existing' | 'rejected' }`。關閉的原因 `reason` 為 `'close'`、`'evict'`、`'force'` 或 `'destroy'`。

## 16. 已知限制

- **邊界縮小時只移動、不縮小（W-43）**：視窗會被移回邊界內；比邊界還大的視窗貼齊左上角，右側與下方會超出邊界，但標題列一定抓得到。
- **`data` 的編譯期檢查範圍（W-11）**：只有 signal input 能精確檢查型別；`@Input()` 欄位與其他公開成員在編譯期都會接受，開啟時才檢查是不是 input。必填 input 漏傳在編譯期檢查不到。
- **伺服器端渲染（SSR）尚未驗證**：程式碼沒有直接存取全域 `window`／`document`，但沒有實際跑過 SSR。
- **一個管理器只能有一個宿主層**：要在多個區塊顯示各自的視窗，每個區塊用一個 `provideMkiWindowScope()`。
- **設定只在管理器建立時讀取**：之後改變 provider 的值不會生效；宿主層的三個 input 可以隨時改。
- **外框不能依視窗個別客製**：開啟選項沒有 class 或標題列 template，個別視窗只能透過內容元件改變外觀。
- **焦點落在視窗本身**：開啟時不會自動聚焦內容裡的第一個欄位，需要時由內容元件自行處理。
- **不經過關閉前檢查的情況**：被淘汰、`forceCloseAll()`、局部範圍銷毀。
- **以指標縮放需要 stylesheet**：或自行提供把手幾何，見[第 2 節](#不載入-stylesheet-時)。
- **觸控與觸控筆**：以模擬的 Pointer Events 測試過，尚未在實體裝置上驗證。

仍在討論的設計問題列在[規格第 10.2 節](../specs/window.md#102-尚未決定)。
