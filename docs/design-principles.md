# 設計原則

本文件是所有元件共用的設計約定。個別元件的行為寫在 `docs/specs/` 下。

## 1. 定位

- Angular 元件庫，提供工具型 UI 元件（浮動視窗、資料夾樹等）。
- 每個元件都是依行為規格重新設計與實作，不是從既有專案搬移程式碼。
- 規格只描述行為與需求，不含來源專案的程式碼、業務名詞或素材。

## 2. 三層分工

| 層 | 內容 | 可否單獨使用 |
|---|---|---|
| 行為層 | directive、component、service。處理狀態、互動、無障礙。不帶外觀。 | 可以。不載 stylesheet 時功能照常，只是沒有外觀。 |
| 樣式層 | 單一 stylesheet，以 class 呼叫（做法類似 DaisyUI）。 | 可以。純 HTML 套 class 也能得到外觀。 |
| 主題層 | CSS custom properties。 | 換主題只需覆寫變數。 |

約定：

- Angular 元件不內嵌外觀樣式。元件只負責輸出固定的 class 與狀態 attribute。
- 樣式層只讀 class 與 attribute，不依賴元件內部 DOM 結構以外的任何東西。
- 不依賴任何 CSS 框架，也不依賴使用端的全域 class。

## 3. 命名

品牌前綴：`mki`。

| 對象 | 規則 | 例 |
|---|---|---|
| 元件 class | `mki-<元件>` | `mki-window` |
| 部位 class | `mki-<元件>-<部位>` | `mki-window-header` |
| 修飾 class | `mki-<元件>-<修飾>` | `mki-window-sm` |
| 狀態 | `data-*` attribute，由行為層寫入 | `data-state="minimized"`、`data-focused` |
| CSS 變數 | `--mki-<元件>-<屬性>`；全域主題用 `--mki-<屬性>` | `--mki-window-radius`、`--mki-color-surface` |
| Angular selector | 元素 `mki-<元件>`；attribute `mki<Name>` | `mki-window-host`、`mkiWindowDragHandle` |

修飾 class 表達使用者選擇的外觀變體（尺寸、密度、色調）。狀態 attribute 表達執行期狀態。兩者不混用。

## 4. Stylesheet

- 純 CSS 出貨。可直接 `@import`，Tailwind v4 專案也能直接引入。
- 所有規則放在 `@layer mki` 內。使用端的 CSS 不需要拼 specificity 就能覆寫。
- 提供整包與各元件單檔兩種引入方式。
- 動畫尊重 `prefers-reduced-motion`。
- 支援明暗主題，透過變數切換，不寫死顏色。

## 5. 參數化

設定分三層，優先序由高到低：

1. 單次呼叫或單一實例（input、options）。
2. 局部範圍的 provider（掛在 route 或宿主元件上）。
3. 全域預設。

分流原則：

- 視覺類參數（尺寸、間距、顏色、圓角、陰影）走 CSS 變數，不做成 input。
- 行為類參數（上限、邊界、策略、驗證規則）走設定。
- 可替換的邏輯（定位、淘汰、命名、驗證）做成策略：內建幾個常用實作，也接受使用者自訂函式。
- 可替換的畫面（標頭、列、空狀態、載入狀態）做成 template slot。
- 所有顯示文字集中在一份可替換的文字設定，預設單一語言，不混語言。

## 6. 版本與相依

- `peerDependencies`：`@angular/core`、`@angular/common`、`@angular/cdk`，皆 `>=19`。
- 可使用：signal、`input()`、`output()`、`model()`、新版 control flow、standalone。
- 不使用在 Angular 19 仍屬實驗性的 API。
- 寫法保持 zoneless 相容，但不要求使用端啟用。
- 不直接存取全域 `window`／`document`；一律經由注入的 token，確保伺服器端渲染不出錯。

## 7. 無障礙

- 每個元件依對應的 WAI-ARIA 模式實作角色、狀態與鍵盤操作。
- 所有以指標完成的操作都要有鍵盤替代方式。
- 指標互動使用 Pointer Events，同時涵蓋滑鼠、觸控與筆。
- 焦點可見；焦點移入與歸還的行為寫在各元件規格中。

## 8. 專案結構（規劃）

- Angular workspace：一個 library 專案 + 一個展示用 app。
- Library 以 secondary entry point 分元件，使用端只打包用到的部分。
- 展示 app 同時作為文件與手動驗收環境。

## 9. 套件名稱

- npm 套件名稱待定。`@mki` scope 已被他人使用。候選：`@mki-ng/components`。
- 名稱不影響 class 前綴、CSS 變數前綴與 selector，這三者固定使用 `mki`。

## 10. 品質門檻

- 每條規格需求對應至少一個測試。規格的需求編號寫進測試名稱。
- 核心狀態邏輯與畫面分離，可在不渲染的情況下測試。
- 公開 API 變動依 semver；發佈 1.0 前允許破壞性調整。
