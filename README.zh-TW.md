[English](README.md) | 繁體中文

# AI 輔助牙科影像標註工作站

[醫師速查指南](docs/CLINICIAN_GUIDE.zh-TW.md) · 初次設定後雙擊 `scripts/start_studio.bat`。等儲存與批次工作結束後，雙擊 `scripts/stop_studio.bat` 關閉服務。啟動紀錄位於 `data/logs/`。

在 Windows 本機整理口內照片。從匯入資料集、依 FDI 牙位逐顆複核，到將病灶區域連結至相關牙齒，最後匯出研究用標註。

> **研究用途與非診斷聲明** — 本軟體僅供研究與資料集標註，**並非臨床診斷醫療器材**，亦不提供醫療建議。

## 標註流程

### 1. 匯入與檢視影像

匯入本機資料夾或 ZIP 壓縮檔。系統保留來源檔案與原始標註（YOLO 偵測或分割、COCO JSON、PNG 遮罩），檢查 EXIF 方向，並以 SHA-256 和感知雜湊 dHash 找出重複或相似的影像。

- 預設使用單一大畫布顯示標註。按 **D** 切換為同步顯示原圖與疊圖的雙畫布，再按一次即可切回。收合右側檢視面板可增加畫布空間。
- 點選 **顯示原圖** 可持續查看原圖，點選 **返回標註** 即可恢復疊圖。按住 **H** 可暫看原圖，放開即恢復。按 **0** 讓影像符合畫布大小。

### 2. 辨識牙位與逐顆複核

可手動標註，或開啟 **AI 預標註**。使用 **Real Mode（真實推論）** 時，先選擇拍攝視角，再以 CUDA 或 CPU 執行 SegmentAnyTooth。批次作業可查看進度並隨時取消。如需模擬預測，請明確選擇 **Mock Mode（模擬模式）**。

- 點選彩色遮罩即可選取牙齒。系統逐像素判斷點擊位置是否落在遮罩內。請確認或修正預測的 FDI 牙位，並處理重複編號。
- FDI 牙位圖可切換 **恆牙列、乳牙列、混合齒列**，依患者左右側排列，涵蓋 32 顆恆牙與 20 顆乳牙。
- **齲齒、牙齦炎、牙周炎、殘根** 可分別記錄。每項皆可在右側檢視面板一鍵選擇五種狀態之一，包括陽性、陰性、不確定、無法觀察、尚未複核。
- **缺牙** 另行記錄。缺牙保留已確認的 FDI 牙位，無須繪製幾何範圍。單一視角看不到的牙齒不會自動判定為缺牙。

| 按鍵 | 複核操作 |
| --- | --- |
| **Q** / **E** | 上一顆／下一顆牙 |
| **N** | 跳至下一顆待複核的牙 |
| **Enter** | 前進至下一顆，保留未填項目 |
| **C** / **G** | 將齲齒／牙齦炎標為陽性。搭配 **Shift** 則標為陰性。 |

### 3. 連結病灶與匯出標註

可直接記錄單顆牙的發現，或依原圖座標框選病灶。系統根據空間位置建議相關牙位，供人工確認。若牙齦區域橫跨多顆牙，可同時連結至這些牙位。工作站支援復原與重做，並以本機 SQLite 儲存資料、檢查編輯衝突及保留異動紀錄。

開啟 **匯出** 即可預覽目前影像的標註並下載資料集 ZIP。預設排除模擬及尚未複核的 AI 牙齒紀錄。各影像的匯出檔以相同的主檔名對應。

| 路徑 | 內容 |
| --- | --- |
| `annotations/<stem>.json` | 影像資訊、牙齒紀錄、缺牙牙位、病灶及關聯牙位 |
| `labels/<stem>.txt` | 符合匯出條件的 YOLO 標註框。僅有牙齒層級的紀錄不會產生標註框。 |
| `masks/<stem>_fdi.png` | 選用的 FDI 遮罩，僅納入實際存在、牙位已確認且遮罩已複核的牙齒，排除模擬遮罩 |

訓練 YOLO11 前請先設定受試者代碼與資料分組。解壓縮後，將 `data.yaml` 的絕對路徑傳給 Ultralytics。符合條件的影像與標籤分別放在 `images/<split>/`、`labels/<split>/`，請確認 train、val 都有樣本。測試組會鎖定，未分組的標籤只供查閱，模擬影像不進入訓練資料夾。ZIP 含影像，請依敏感資料規範保管。

## 介面預覽

以下截圖使用公開資料集的去識別化影像，呈現早期的雙畫布配置。目前預設為單一畫布。

![Dual-canvas workstation / 雙畫布工作站 1920×1080](docs/images/studio-preview-1920x1080.png)

![Laptop layout / 筆電版面 1366×768](docs/images/studio-preview-1366x768.png)

## Windows 安裝與啟動

建議使用 Windows 11、含啟動器（`py`）的 Python 3.11、Node.js 24 與 npm 11。在專案根目錄開啟 PowerShell。[setup_windows.ps1](scripts/setup_windows.ps1) 會檢查 Vite，因此請先安裝前端套件。

```powershell
npm.cmd --prefix frontend ci
.\scripts\setup_windows.ps1
```

若 `.venv` 與 `backend\.venv` 都沒有 Python 執行檔，安裝腳本才會建立根目錄下的 `.venv` 並安裝後端相依套件。啟動時優先使用根目錄的環境。

**選用真實推論時**，請向 [SegmentAnyTooth](https://github.com/thangngoc89/SegmentAnyTooth) 另行取得權重。參照根目錄的 [`.env.example`](.env.example) 建立本機 `.env`，將 `SEGMENTANYTOOTH_WEIGHT_DIR` 設為存放 `segmentanytooth_vit_tiny.pt` 及四個 `segmentanytooth_yolo11_<view>.pt` 檔案（`upper`、`lower`、`front`、`right`）的資料夾。手動標註與模擬模式均無須權重。

執行 [start_studio.bat](scripts/start_studio.bat) 啟動 FastAPI 後端（`127.0.0.1:8000`）與 React/Vite 前端。健康檢查通過後，瀏覽器會自動開啟[本機工作站](http://127.0.0.1:5173)。

```powershell
.\scripts\start_studio.bat
```

如需分開查看服務紀錄，請在兩個 PowerShell 視窗分別執行 [start_backend.ps1](scripts/start_backend.ps1) 與 [start_frontend.ps1](scripts/start_frontend.ps1)，每個視窗執行一行。

```powershell
.\scripts\start_backend.ps1
.\scripts\start_frontend.ps1
```

## 測試與建置

```powershell
$python = if (Test-Path '.\.venv\Scripts\python.exe') { '.\.venv\Scripts\python.exe' } else { '.\backend\.venv\Scripts\python.exe' }
& $python -m pytest backend\tests
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

執行 Playwright 前，請先停止平常使用的 API 服務。另開 PowerShell 視窗，以獨立資料目錄啟動測試後端。

```powershell
$env:DATA_DIR = 'data\e2e'
.\scripts\start_backend.ps1
```

在第二個視窗從專案根目錄執行下列指令。Playwright 會啟動前端或沿用現有服務。

```powershell
Set-Location frontend
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

## 三層授權與產生的標註檔案說明

### 1. 本專案原始碼

工作站原始碼採用 [MIT 授權條款](LICENSE)。第三方元件各自適用原有授權。

### 2. 外部預訓練模型

[SegmentAnyTooth 原始碼](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/LICENSE) 採用 MIT 授權。本專案**未附預訓練權重**（`segmentanytooth_*.pt`）。依 [SegmentAnyTooth 非商業使用授權條款](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/SegmentAnyTooth_license_agreement.pdf)，權重僅供研究及其他非商業用途。商業使用須事先取得原作者明確許可。

### 3. 產生的標註檔案與來源資料集

- **影像**：原始影像仍受各公開資料集或所屬機構的授權條款規範。本專案僅在 `docs/images/` 的去識別化介面截圖中呈現資料集影像。
- **人工標註**：`labels/<stem>.txt` 與 `annotations/<stem>.json` 中的人工標註歸標註者或其所屬機構所有。JSON 記錄每顆牙的標註來源、是否為模擬資料及複核狀態（`source_type`、`is_from_mock`、`review_status`），以及檔案的標註結構版本（`annotation_schema_version`）。
- **衍生遮罩**：使用 SegmentAnyTooth 預訓練權重產生的 `masks/<stem>_fdi.png`，請比照權重的非商業使用限制處理。若由另有獨立授權的模型產生，則依該模型的條款辦理。

## 設計文件

[設計系統](DESIGN.md) · [介面改版計畫](UI_REDESIGN_PLAN.md)

### 第二階段批次審查

研究人員可在 **AI 預標註** 查看最近 20 筆批次。每個 SQLite 資料庫僅啟動一個後端程序。重新啟動後，中斷批次標示為 cancelled，請先繼續未完成項目，再重試失敗影像。強制重跑會保留手動、已確認、已更正或已關聯臨床紀錄的牙齒。

開啟 **待審查佇列**，按 **Shift + ]** 前往下一張待審影像。重新開啟會自動還原資料集、影像與佇列篩選。按 **A** 接受選取的 AI 牙位，**Delete** 拒絕 AI 預測，可從右側清單還原。**確認全圖 AI 牙位** 只確認有效且未審查的 AI 牙位。**完成本圖並下一張** 只變更影像審閱狀態。兩者都不補填病症。**批次判讀** 需另行確認，僅套用於已確認牙位、存在且該病症尚未評估的牙齒。
