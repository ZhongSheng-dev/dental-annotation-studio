# Phase 1 工作站增量優化

## 判讀流程

1. 預設單畫布。D 切換同步雙畫布，H 暫時隱藏疊圖。切換版面或收合右欄時保留縮放、影像中心與選取。首次量測、開圖與主動符合視窗才重新縮放。
2. 右欄集中逐牙導覽、雙語牙名與兩組五態判讀。牙位圖支援恆牙、乳牙與混合齒列。底欄僅保留影像導覽、清單與資訊。
3. 依 FDI 遞增循環，未指定者按框左緣排序。同位置保留原順序。任一判讀未評估或尚未指定 FDI 即為待審。確認並下一顆不寫入判讀；無其他待審時前進一顆。

## 驗證目標

保留原圖像素座標、缺牙牙號、可見性獨立、牙齦炎禁用整牙框、復原重做與重載持久化。Playwright 在 1920×1080、1600×900、1366×768 檢查版面並輸出截圖。僅限手動標註，沿用 Phase 1 API 與資料庫。

## 歷史紀錄（v2）

## 1. 上一版仍顯雜亂的根因診斷

1. **頂部三層堆疊工具列**：全域工具列、畫布工具列與窗格標題列上下堆疊，吃掉大量垂直空間。
2. **底部常駐按鈕牆**：同時常駐顯示 52 顆 FDI 牙位鍵、10 顆快速判讀鍵與 4 組下拉選單，造成強烈視覺疲勞與認知負擔。
3. **固定左側縮圖欄佔用寬度**：雙畫布被迫縮小（1366×768 下影像縮放僅約 51.8%），無法將注意力集中在口內牙齒細節。
4. **過多裝飾性膠囊標籤與邊框**：多個非互動狀態膠囊與多層框線分散醫師視線。

## 2. 參考網頁設計 Skills 與核心簡化策略

本次整合專案內 Google Stitch Skills（`taste-design`、`design-md`、`enhance-prompt`）、`gemini-frontend-design` 與 Modern Web Guidance（`dialog`、`css-layout`、`dark-mode`、`html`）核心規範：

1. **主視覺最大化**：將左側常駐清單改為按需開啟的原生 `<dialog>` 影像瀏覽清單（`Sheet.tsx`），讓左右雙畫布佔據超過 98% 視窗寬度與超過 65% 視窗高度（1080p 縮放達 89.1%、900p 達 74.2%、768p 達 63.4%）。
2. **頂部三區單列標頭**：左側品牌與資料集、中央最顯眼的「快速判讀／畫病灶／畫牙齒」三模式切換、右側自動儲存與復原／重做／工作站選單，徹底消除雙層工具列。
3. **畫布精簡底部 HUD**：中央放置縮放與符合視窗、右側將圖層開關與透明度收納進「圖層」面板、左側提供情境操作提示。
4. **底部單列漸進式操作列**：移除 70 顆按鈕牆，僅保留目前影像切換、目前標註選擇、醒目雙語牙齒名稱、簡潔的「齲齒／牙齦炎」原生下拉判讀、以及按需開啟的「新增／更改牙位（52 顆解剖方向 FDI 齒列圖）」、「牙齒狀態（解耦四狀態、整牙齲齒與備註）」與「影像資訊（視角、分組、審閱狀態、受試者代碼）」原生 `<dialog>` 面板。
5. **消除所有裝飾性雜訊**：移除多餘狀態膠囊、多餘框線與霓虹外發光，統一使用冷礦岩炭灰（`#101416` / `#1B2124` / `#272F33`）與單一主強調色（`#76D6C2`）。

## 3. 修改檔案清單

- `frontend/src/components/Sheet.tsx`（新增原生 `<dialog>` 通用彈出工作面板，支援 `showModal()`、Escape 與點擊背景關閉）
- `frontend/src/components/TopToolbar.tsx`
- `frontend/src/components/DualCanvasWorkspace.tsx`
- `frontend/src/components/KonvaImagePane.tsx`
- `frontend/src/components/BottomInspector.tsx`
- `frontend/src/components/FdiOdontogram.tsx`
- `frontend/src/components/ImageSidebar.tsx`
- `frontend/src/components/ImportModal.tsx`
- `frontend/src/App.tsx`
- `frontend/src/index.css`、`frontend/tailwind.config.ts`
- `frontend/src/__tests__/inspector.test.tsx`、`frontend/e2e/phase1.spec.ts`
- `DESIGN.md`、`UI_REDESIGN_PLAN.md`

## 4. 不可破壞契約驗證

全數保留 Phase 1 全部 12 項核心契約（FastAPI `/api/v1`、SQLite + Alembic、52 顆 FDI 與患者左右解剖方向、缺牙保留 `confirmed_fdi`、`not_visible` 獨立於 `missing`、禁止牙齦炎 `whole_tooth`、原圖像素座標與同步縮放平移、Undo/Redo、所有鍵盤快捷鍵、重整持久化恢復與誠實的 Phase 1 手動標註定位），並已於 1920×1080、1600×900 與 1366×768 三種桌面解析度實機通過 Playwright 驗證。
