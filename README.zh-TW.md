[English](README.md) | 繁體中文

# AI 輔助牙科影像標註工作站

[醫師速查指南](docs/CLINICIAN_GUIDE.zh-TW.md) · [Architecture](docs/ARCHITECTURE.md) · [技術架構](docs/ARCHITECTURE.zh-TW.md)

在 Windows 本機整理口內照片。從匯入資料集、依 FDI 牙位逐顆複核，到將病灶區域連結至相關牙齒，最後匯出研究用標註。

> **研究用途與非診斷聲明** — 本軟體僅供研究與資料集標註，**並非臨床診斷醫療器材**，亦不提供醫療建議。
>
> 所有標註（`caries`、`gingivitis`、`periodontitis`、`retained_root`、`missing`）僅記錄口內影像上肉眼可見之徵象，**不代表正式臨床診斷**。正式診斷須由合格牙醫師親自檢查，並視需要進行探診及／或放射線影像確認。

**資料保護**：預設啟動時前後端僅綁定 `127.0.0.1`，使用本機 SQLite 與檔案儲存。研究團隊須於匯入前去識別化，確認同意範圍並遵循機構倫理審查（IRB）要求。匯出的影像 ZIP 仍屬敏感資料，請限制存取並僅透過核准的加密管道傳送。

## 全新 Windows 電腦的環境需求

請在 Windows 11 安裝 Git、含 `py` 啟動器的 Python 3.11、Node.js 24 與 npm 11。選用 NVIDIA GPU 可加速真實推論。

## 安裝步驟

在 PowerShell 複製專案，後續指令均在專案根目錄執行。

```powershell
git clone https://github.com/ZhongSheng-dev/dental-annotation-studio.git
cd dental-annotation-studio
```

### 1. 安裝前端相依套件

```powershell
npm.cmd --prefix frontend ci
```

### 2. 建立後端虛擬環境並安裝套件

```powershell
.\scripts\setup_windows.ps1
```

首次安裝會建立 `.venv`，依 `backend/requirements.txt` 從 PyPI 安裝 CPU 版 PyTorch 等套件。若 `.venv` 或 `backend\.venv` 已有 Python，安裝程式會跳過套件安裝。啟動時優先使用 `.venv`。

### 3. 選用 NVIDIA GPU 加速

若驅動程式支援 CUDA 13.0，可從 [PyTorch 套件庫](https://download.pytorch.org/whl/cu130) 安裝 GPU 版。

```powershell
$python = if (Test-Path '.\.venv\Scripts\python.exe') { '.\.venv\Scripts\python.exe' } else { '.\backend\.venv\Scripts\python.exe' }
& $python -m pip install --force-reinstall --no-deps torch==2.14.1 torchvision==0.29.1 --index-url https://download.pytorch.org/whl/cu130
& $python -c "import torch; print(torch.cuda.is_available())"
```

## FDI 牙齒分割模型權重（未隨附）

手動標註、資料集匯入與匯出、Mock Mode 模擬模式均**不需權重**。

本專案**未附 SegmentAnyTooth FDI 權重**。非商業授權禁止在未取得計畫主持人事先書面許可的情況下重新散布權重。請先閱讀 [授權協議](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/SegmentAnyTooth_license_agreement.pdf)，並向 [SegmentAnyTooth](https://github.com/thangngoc89/SegmentAnyTooth) 申請取得檔案。

請引用 [SegmentAnyTooth 論文](https://doi.org/10.1016/j.jds.2025.01.003) 並致謝 Dr. Khoa D. Nguyen and Assoc. Prof. Ding-Han Wang, Department of Dentistry, National Yang Ming Chiao Tung University.

```text
segmentanytooth_vit_tiny.pt
segmentanytooth_yolo11_front.pt
segmentanytooth_yolo11_lower.pt
segmentanytooth_yolo11_right.pt
segmentanytooth_yolo11_upper.pt
```

`right` 模型也用於水平翻轉後的 `left` 視角。

- **A（建議）** 將五個檔案直接放入根目錄的 `weights/`，即 `<repo>/weights/segmentanytooth_*.pt`。
- **B（自訂資料夾）** 將五個檔案集中存放於任一本機資料夾。在根目錄複製 `.env.example` 為 `.env`，設定 `SEGMENTANYTOOTH_WEIGHT_DIR=<path-to-folder>`。相對路徑以專案根目錄為準。

若已設定 `SEGMENTANYTOOTH_WEIGHT_DIR`，此設定優先。未設定時，若 `weights/` 缺少 `segmentanytooth_vit_tiny.pt`，工作站會嘗試使用既有的 `D:\SegmentAnyTooth\weight`。

## 啟動與停止

雙擊根目錄的 **Start_Dental_Studio.bat**。標註期間請保持主控台開啟。儲存與批次作業完成後，關閉視窗（X）或按 **Ctrl+C** 即可停止後端（`127.0.0.1:8000`）、[前端](http://127.0.0.1:5173) 及其所有子程序。若啟動失敗，請查看 `data/logs/`。

開發時可在兩個 PowerShell 視窗分別執行 `.\scripts\start_backend.ps1` 與 `.\scripts\start_frontend.ps1`，各自按 Ctrl+C 停止。

## 標註、審查與匯出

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

### 3. 批次 AI 與待審查佇列

在 **AI 預標註** 啟動資料集批次推論。中斷後先繼續未完成項目，再重試失敗影像。

開啟 **待審查佇列**，按 **Shift + ]** 前往下一張待審影像。重新開啟會自動還原資料集、影像與佇列篩選。按 **A** 接受選取的 AI 牙位，**Delete** 拒絕 AI 預測，可從右側清單還原。**確認全圖 AI 牙位** 只確認有效且未審查的 AI 牙位。**完成本圖並下一張** 只變更影像審閱狀態。兩者都不補填病症。**批次判讀** 需另行確認，僅套用於已確認牙位、存在且該病症尚未評估的牙齒。

### 4. 連結病灶與匯出標註

可直接記錄單顆牙的發現，或依原圖座標框選病灶。系統根據空間位置建議相關牙位，供人工確認。若牙齦區域橫跨多顆牙，可同時連結至這些牙位。工作站支援復原與重做，並以本機 SQLite 儲存資料、檢查編輯衝突及保留異動紀錄。

在雙畫布原圖或「顯示原圖」中點選牙齒，重疊時從候選清單選取。選取不會修改標註。

**標註備份**保留草稿、來源標註、類別覆核與選用的 FDI 遮罩。**YOLO11 訓練匯出**可單獨訓練齲齒、牙齦炎、牙周病，或自選混合（含殘根）。請逐圖覆核每個目標類別，陽性須有病灶或牙齦區域框，陰性須明確確認。任一目標未完成就略過整張圖。混合匯出保留重疊框，單類只輸出該類。其他病灶陽性時，已確認陰性的目標仍可單獨輸出空標籤。

同一受試者的所有視角請填相同代碼並分到同一組。匯出前檢查類別編號、略過原因與訓練警告。

匯入時可讀取 `images/` 旁的 `yolo/` 資料夾。請手動將 valid 指派為 val，空檔或缺檔均須覆核。解壓縮後，將 `data.yaml` 絕對路徑傳給 Ultralytics。訓練 ZIP 含敏感影像，請妥善保管。

## 介面預覽

Syed Muhammad Faizan Ahmed, Huzaifa Ghori, Aamna Khalid, Ayesha Nooruddin, Niha Adnan, Abhishek Lal, Fahad Umer (2025). *Annotated intraoral image dataset for dental caries detection*. [Zenodo 14827784](https://zenodo.org/records/14827784) · [DOI 10.5281/zenodo.14827784](https://doi.org/10.5281/zenodo.14827784) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Dental Annotation Studio 以兩種比例呈現同一張去識別化正面口內照。SegmentAnyTooth 實際透過 CUDA 推論產生 27 個牙齒遮罩與 27 個相異的 FDI 牙位編號。示範時全數確認，未更改編號，並選取 11 號牙。齲齒框直接採用 Zenodo 原始標註。下前牙牙齦邊緣的牙齦炎區域框（`gingivitis`、`gingival_region`）為手動新增的介面示範，原始資料集僅標註齲齒。標註僅呈現可見徵象，不構成臨床診斷。

![單畫布工作站 1920×1080](docs/images/studio-preview-1920x1080.png)

![雙畫布筆電版面 1366×768](docs/images/studio-preview-1366x768.png)

兩張咬合面照片分別經 SegmentAnyTooth 實際 CUDA 推論，各產生 14 個牙齒遮罩與 14 個相異的 FDI 牙位編號，皆全數確認，未手動修正。

**上顎咬合面**　採用 6 個 Zenodo 原始齲齒框，平均信心分數為 96.29%，選取 26 號牙。

![上顎咬合面 1920×1080](docs/images/studio-preview-upper-1920x1080.png)

**下顎咬合面**　採用 5 個 Zenodo 原始齲齒框，平均信心分數為 96.17%，選取 36 號牙。

![下顎咬合面 1920×1080](docs/images/studio-preview-lower-1920x1080.png)

> **以上截圖僅為系統功能示範與參考，所有示範標註皆非專業牙醫師標註，不代表正式臨床診斷或醫療建議。**

## 三層授權與產生的標註檔案說明

### 1. 本專案原始碼

工作站原始碼採用 [MIT 授權條款](LICENSE)。第三方元件各自適用原有授權。

Ultralytics YOLO 採 AGPL-3.0（或另購企業授權）。散布整合作品或提供網路服務前，請確認原始碼提供義務。HQ-SAM 採 Apache-2.0。詳見[合規紀錄](docs/COMPLIANCE_AUDIT.md)。

### 2. SegmentAnyTooth 預訓練權重與衍生遮罩

[SegmentAnyTooth 原始碼](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/LICENSE) 採用 MIT 授權。本專案**未附預訓練權重**（`segmentanytooth_*.pt`）。依 [SegmentAnyTooth 非商業使用授權條款](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/SegmentAnyTooth_license_agreement.pdf)，權重僅供內部研究、測試及評估。商用須另訂書面協議。依第 3.6 條，學術發表須引用 [Nguyen et al. (2025)](https://doi.org/10.1016/j.jds.2025.01.003) 並致謝開發者，公開論文及報告須於發布時立即送交計畫主持人。

### 3. 預覽影像（CC BY 4.0）與標註檔案

上方署名的預覽照片與原始齲齒框適用 CC BY 4.0。預訓練權重與衍生遮罩依 SegmentAnyTooth 非商業使用授權處理。公開散布遮罩前，請向授權方確認使用範圍。

- **影像**：請遵守來源資料集及機構的授權條款。
- **人工標註**：`labels/<stem>.txt` 與 `annotations/<stem>.json` 中的人工標註歸標註者或其所屬機構所有。JSON 記錄每顆牙的標註來源、是否為模擬資料及複核狀態（`source_type`、`is_from_mock`、`review_status`），以及檔案的標註結構版本（`annotation_schema_version`）。
- **衍生遮罩**：第 3.2 條禁止以輸出（含預測及遮罩）訓練自己的相似演算法。用於下游病灶偵測訓練前，請與機構及計畫主持人確認適用範圍。

## 開發、架構與測試

[Architecture](docs/ARCHITECTURE.md) · [技術架構](docs/ARCHITECTURE.zh-TW.md) · [Design](DESIGN.md) · [UI plan](UI_REDESIGN_PLAN.md)

```powershell
$python = if (Test-Path '.\.venv\Scripts\python.exe') { '.\.venv\Scripts\python.exe' } else { '.\backend\.venv\Scripts\python.exe' }
& $python -m pytest backend\tests
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```
