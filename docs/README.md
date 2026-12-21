# 文件索引

| 文件 | 內容 |
|---|---|
| [design-principles.md](design-principles.md) | 全元件共用的設計約定：三層分工、命名、stylesheet、參數化、版本政策 |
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

| 元件 | 規格 | 實作 |
|---|---|---|
| Window | Draft | 未開始 |
| Tree | Draft | 未開始 |
