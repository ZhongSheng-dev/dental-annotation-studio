# UI/UX 重構計畫：Dental Annotation Studio（Phase 1 視覺與資訊架構整理）

本計畫依據專案內安裝的 Google Stitch Skills（`.agents/skills/taste-design/SKILL.md`、`.agents/skills/design-md/SKILL.md`、`.agents/skills/enhance-prompt/SKILL.md`）與 `DESIGN.md`，針對 Phase 1 實機介面（1600×960 截圖與原始碼盤點）進行系統性重構。目標是將介面從高密度開發者工具轉化為適合醫師長時間專注判讀的專業醫療影像標註工作站，同時嚴格保留全部 Phase 1 後端契約、資料模型與互動能力。

## 1. 現有介面問題盤點

依據 Phase 1 實機截圖與 `frontend/src/` 原始碼分析，現有介面存在六項核心問題：

1. **頂部工具列層級不清且佔用過多垂直空間**
   - `TopToolbar.tsx` 疊加兩層 header（品牌/資料集列 + 導覽/模式/進度列），加上 `DualCanvasWorkspace.tsx` 的第三層畫布控制列與底部 caption，在 1600×900 與 1366×768 視窗下吃掉超過 160px 高度，擠壓口內影像可視區域。
   - 頂部所有按鈕（匯入、匯入報告、匯出、快捷鍵、上下張、模式切換）視覺權重接近，缺乏清楚的主次操作階層。
   - 儲存狀態在失敗時仍沿用 `CheckCircle2` 圖示（`TopToolbar.tsx:26`），錯誤回饋不夠醒目。
2. **左側影像清單擁擠且無法收合**
   - `ImageSidebar.tsx` 固定佔用約 232px–272px，缺少收合切換鈕，在 1366×768 螢幕上大幅壓縮中央雙畫布寬度。
   - 視角、分組、狀態三個篩選器硬塞同一列，小視窗單欄寬度不到 70px，選取後難以辨識欄位語意；且 `dataset_split` 顯示英文原文 `unassigned`。
   - `.list button` 樣式覆蓋了 `aria-pressed="true"` 的背景與邊框，使目前選取影像不易一眼辨認；重複 FDI 提示使用 emoji（`⚠`），違反 `taste-design` 專業醫療介面規範。
3. **中央雙畫布控制項未分組且 FDI 標註對比與可讀性不足**
   - 縮放按鈕、三項顯示開關、透明度滑桿（無數值百分比顯示）、病灶下拉與全螢幕按鈕排成單一無分組長列。
   - `KonvaImagePane.tsx` 使用高飽和霓虹青 `#22d3ee` 搭配 `7px` 外發光（`shadowBlur`），干擾牙釉質與牙齦真實色澤判讀。
   - FDI 標籤固定為 `30×20px` 且綁定全域透明度滑桿，降低透明度時數字會變得模糊難辨。
4. **下方資訊區三欄硬切導致極度擁擠**
   - `BottomInspector.tsx` 以固定 `42% / 31% / 27%` 三等分式塞入 FDI 牙位圖、標註詳情、影像中繼資料與快速判讀十顆按鈕。
   - 在 1600×900 與 1366×768 視窗下，三個區塊同時出現各自獨立捲軸，常用操作（快速判讀、FDI 選取）與低頻欄位（受試者代碼、備註、視角分組）互相排擠。
   - 無法依醫師習慣調整下方工作區高度或暫時收合以專注看圖。
5. **設計系統未統一**
   - `frontend/tailwind.config.ts` 未定義任何設計 Token，`frontend/src/index.css` 採 91 行高度壓縮的手寫 CSS，邊框過多、按鈕高度與字重不統一，僅縮放百分比使用等寬對齊數字。
6. **多解析度驗證不足**
   - 既有 Playwright 僅測單一 `1600×960` 解析度，未驗證 `1920×1080`、`1600×900` 與 `1366×768` 的無裁切、無水平溢出與操作流暢性。

## 2. Google Stitch Skills 導入與設計原則

專案已以官方 CLI（`npx skills add google-labs-code/stitch-skills --skill taste-design --skill design-md --skill enhance-prompt -a codex`）於專案範圍（`.agents/skills/`）安裝並驗證以下規範，完整收錄於 `DESIGN.md`：

- **色彩克制（taste-design）**：全介面統一單一冷灰黑階（Deep Obsidian `#0B0F17` → Midnight Surface `#111622` → Elevated Slate `#182030` → Interactive Slate `#212C40`），停用純黑 `#000000`、霓虹青 `#22d3ee` 與外發光。唯一主強調色為低飽和 Clinical Teal（`#2B9E9B`）；臨床語意色（Caries Crimson `#DC5353`、Gingivitis Amber `#D99335`、Verified Sage `#34A372`、Other Lavender `#8B74C9`、Tooth Sky `#56A8D8`）僅用於標註與判讀狀態。
- **字體與數值清晰度（taste-design + design-md）**：Sans-Serif 使用 `IBM Plex Sans / Noto Sans TC / Microsoft JhengHei UI`（停用 `Inter` 與襯線字）；所有 FDI 編號、縮放與透明度百分比、像素尺寸與進度數值全面採用等寬對齊數字（`JetBrains Mono / Cascadia Mono` + `tabular-nums`）。
- **結構減噪（design-md）**：以 1px Whisper Structural Border（`rgba(148, 163, 184, 0.14)`）與灰階明度層次取代層層框線，移除所有 UI emoji，為臨床操作建立明確的 Primary / Secondary / Ghost / Destructive 按鈕層級。

## 3. 版面與元件重構藍圖

| 區域 | 目標元件 | 重構重點 |
| :--- | :--- | :--- |
| 設計系統與樣式 | `frontend/tailwind.config.ts`、`frontend/src/index.css`、`frontend/index.html` | 將 `DESIGN.md` 色彩、字體、間距與圓角完整寫入 Tailwind Tokens，以語意化元件樣式取代壓縮手寫 CSS，根容器改用 `h-[100dvh]`。 |
| 頂部單列工作列（48px） | `frontend/src/components/TopToolbar.tsx` | 合併原本雙列為單一 48px 標頭：左側為品牌與誠實的 `Phase 1 · 手動標註` 標記；中段為上下張導覽與分段式模式切換（快速牙齒／詳細病灶／手動牙齒）；右側為資料集選擇、唯一高權重主按鈕「匯入」、精簡審閱進度、Undo/Redo、三態準確儲存指示（成功 Sage / 儲存中 Teal / 失敗 Crimson）與次要工具按鈕（匯入報告、後續階段匯出、快捷鍵說明）。 |
| 可收合左側影像清單 | `frontend/src/components/ImageSidebar.tsx` | 展開寬度 `236px`、收合為 `36px` 窄欄切換按鈕。搜尋欄下方提供可展開／收合的繁體中文篩選器（含作用中條件數與重置鍵）。縮圖固定 `56×42px`，選取列以 `3px` Clinical Teal 左側指示條與抬升底色清楚標示，補齊分組繁體中文顯示並改用 `AlertTriangle` 圖示標示重複 FDI。 |
| 中央雙畫布主工作區 | `frontend/src/components/DualCanvasWorkspace.tsx`、`frontend/src/components/KonvaImagePane.tsx` | 單一 `36px` 分組畫布控制列：視窗群組（縮小／縮放％／放大／符合視窗）｜分隔線｜疊圖群組（FDI／牙齒框／病灶框／透明度滑桿＋數值％）｜情境病灶類別（僅於病灶模式顯示）｜右側全螢幕鈕。移除多餘底部 caption，將檔名與操作提示整併至精簡 `26px` 畫布標題列，為影像爭取最大面積（1080p ≥ 68%、900p ≥ 64%、768p ≥ 61%）。Konva 疊圖停用霓虹外發光，升級 FDI 標籤為高對比深底白字圓角藥丸（螢幕空間至少 `36×24px`、粗體等寬數字、`opacity=1` 不受遮罩透明度影響）。 |
| 可調高度與可收合下方臨床工作面板 | `frontend/src/components/BottomInspector.tsx`、`frontend/src/components/FdiOdontogram.tsx` | 改為頂部附拖曳調高把手與收合鈕的雙區結構，消除舊版三欄硬切與雙重捲軸：左區為標準解剖方向 FDI 牙位圖（明確標示上顎／下顎、患者右側 R／患者左側 L，52 顆恆牙與乳牙皆可直接點擊，獨立標示存在點、缺牙刪除線、不可見虛線與重複橘框）；右區為整合式標註詳情與快速判讀面板，頂列常駐「選取標註」下拉、醒目雙語牙名、確認與刪除鈕，並分為「標註與快速判讀」（預設顯示齲齒／牙齦炎五態分段控制、四項解耦狀態與整牙齲齒按鈕）與「影像屬性與備註」（收納視角、分組、審閱狀態、受試者代碼與臨床備註）兩分頁。 |
| 匯入與報告視窗 | `frontend/src/components/ImportModal.tsx` | 依 `DESIGN.md` 重整對話框間距、標籤置頂、錯誤行內回饋與分段切換頁籤，保留資料夾路徑、範例快捷填入、ZIP 上傳與類別對應 JSON。 |

## 4. 三種目標解析度版面策略

| 目標視窗 | 頂部列 | 畫布控制與標題 | 下方預設高度 | 影像可繪製高度佔比 | 關鍵檢查 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1920×1080 | 48px | 62px | 232px（可拖曳／收合） | 約 68%（738px） | 左側清單展開、雙畫布寬裕、雙區下方零捲軸 |
| 1600×900 | 48px | 62px | 212px（可拖曳／收合） | 約 64%（578px） | 頂部不折行、52 顆牙位鍵清晰可點、快速判讀完整呈現 |
| 1366×768 | 48px | 62px | 190px（可拖曳／收合） | 約 61%（468px） | 頂部精簡品牌與圖示提示、左側可一鍵收合、關鍵按鈕無裁切且零水平溢出 |

## 5. 不可破壞的功能與測試契約

本次重構嚴格遵守以下 12 項不變量，不動任何後端程式碼、資料庫遷移、Windows 腳本與 `D:\SegmentAnyTooth`：

1. FastAPI `/api/v1` 契約與 localhost 綁定。
2. SQLite WAL / 外鍵與 Alembic 遷移。
3. `annotation_schema_version` 與樂觀鎖 `expected_version`。
4. 完整 32 顆恆牙與 20 顆乳牙 FDI 雙語目錄。
5. `confirmed_fdi`、`mapping_status`、`presence_status`、`visibility_status`、`geometry_type` 獨立狀態模型（缺牙保留 `confirmed_fdi`，禁止牙齦炎套用 `whole_tooth`）。
6. 原始影像唯讀與 SHA-256 / dHash 重複檢查。
7. 原始影像像素座標轉換與 `[0, w) × [0, h)` 邊界鉗制。
8. 左右雙畫布同步縮放與平移（含 ResizeObserver 在切換影像與收合面板後持續生效）。
9. Undo / Redo 與全部既有鍵盤快捷鍵（`[`、`]`、`1`、`2`、`3`、`0`、`Space`、`Ctrl+Z/Y`、`Delete`、`C`、`G`、`Escape`、`Enter`）。
10. 快速逐牙判讀與自動儲存。
11. SQLite 持久化與重新整理後狀態恢復。
12. Phase 1 誠實標示手動標註狀態，不偽造 SegmentAnyTooth AI 推論。
