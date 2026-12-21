# @mki-ng/components

Angular 的工具型 UI 元件庫。元件只負責行為與無障礙，外觀來自一份純 CSS（全部在 `@layer mki` 內），可用 CSS 變數或自己的規則覆寫。

| 元件 | Entry point |
|---|---|
| Window（浮動視窗管理） | `@mki-ng/components/window` |

> 套件名稱是暫定的，尚未發佈到 npm。

## 安裝

```bash
npm install @mki-ng/components @angular/cdk
```

Peer dependency：`@angular/core`、`@angular/common`、`@angular/cdk`，皆 `>=19.0.0`。

## 快速開始

在全域 CSS 引入樣式：

```css
@import '@mki-ng/components/styles/mki.css';
```

在根元件放宿主層，再開啟視窗：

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

`NotesComponent` 是任意元件；`data` 依它的 input 做型別檢查，它可以注入 `MkiWindowRef` 來關閉自己或讀取視窗狀態。

## 文件

- [Window 使用說明](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/guides/window.md)
- [Window 行為規格](https://github.com/doristien1208/mki-ng-tools-components/blob/main/docs/specs/window.md)
- [原始碼與所有文件](https://github.com/doristien1208/mki-ng-tools-components)

## 授權

MIT
