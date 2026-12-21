# 文件索引

| 文件 | 內容 |
|---|---|
| [design-principles.md](design-principles.md) | 全元件共用的設計約定：三層分工、命名、stylesheet、參數化、版本政策 |
| [guides/window.md](guides/window.md) | Window 的使用說明：安裝、API、設定、樣式客製、常見做法 |
| [specs/window.md](specs/window.md) | 浮動視窗管理的行為規格 |
| [specs/tree.md](specs/tree.md) | 資料夾樹的行為規格 |
| [specs/_template.md](specs/_template.md) | 新元件規格的範本 |

## 新增元件的流程

1. 從參考來源整理行為：功能、邊界情況、踩過的問題。只記行為，不帶程式碼。
2. 複製 `specs/_template.md`，寫成來源中立的規格。
3. 對照 `design-principles.md` 補上設定項與樣式契約。
4. 規格定稿後才開始實作。實作只依據規格。
5. 每條需求編號對應到測試。

## 狀態

| 元件 | 規格 | 實作 | 測試 |
|---|---|---|---|
| Window | Draft（待決事項已寫回規格第 10 節） | 已實作，`projects/components/window`；尚未發佈到 npm | 66 條 `W-xx` 皆有對應測試，共 125 個測試 |
| Tree | Draft | 未開始 | — |

## 專案結構

| 路徑 | 內容 |
|---|---|
| `projects/components` | Library。`package.json` 的 `name` 是套件名稱（暫用 `@mki-ng/components`） |
| `projects/components/window` | Window 的 secondary entry point。`src/core` 是不依賴 Angular 的狀態核心 |
| `projects/components/styles` | 樣式層：`theme.css`（主題變數）、`window.css`（Window 單檔）、`mki.css`（整包） |
| `projects/components/README.md` | npm 套件頁面的說明，建置時一併打包進 `dist/components` |
| `projects/components/LICENSE` | 根目錄 `LICENSE` 的複本。ng-packagr 只能從 library 目錄複製檔案，所以兩份要保持一致 |
| `projects/demo` | 展示 app，同時是手動驗收頁（規格第 8 節的 12 個情境） |

套件名稱出現的位置（改名時一併修改）：`projects/components/package.json`、根目錄 `tsconfig.json` 的 `paths`、`projects/demo` 內的 import、根目錄 `README.md`、`projects/components/README.md`、`docs/guides/window.md`。
