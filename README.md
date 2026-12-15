English | [繁體中文](README.zh-TW.md)

# AI-Assisted Dental Annotation Studio

[繁體中文醫師速查指南](docs/CLINICIAN_GUIDE.zh-TW.md) · After setup, double-click **Start_Dental_Studio.bat** in the project root. Keep the console open while annotating. Once saves and jobs finish, close it (X) or press Ctrl+C to stop both services and all their background processes. See `data/logs/` for diagnostics.

A local Windows workstation for curating intraoral photographs. Import a dataset, review individual teeth by FDI number, link findings to image regions and export annotations for research.

> **Research & non-diagnostic disclaimer** — This software is for research and dataset annotation only. It is **not a clinical diagnostic device** and does not provide medical advice.

## Annotation workflow

### 1. Import and inspect images

Import a local folder or ZIP. The importer preserves source files and original annotations (YOLO detection or segmentation, COCO JSON and PNG masks), checks EXIF orientation and uses SHA-256 and perceptual dHash to detect exact and near duplicates.

- Start with one large annotated canvas. Press **D** for synchronized original and overlay panes or to return to one canvas. Collapse the right inspector for more space.
- Click **顯示原圖** to keep the original visible and **返回標註** to restore overlays. For a quick comparison, hold **H** and release. Press **0** to fit the image.

### 2. Identify and review teeth

Annotate manually or open **AI 預標註**. In **Real Mode**, select the image view before running SegmentAnyTooth on CUDA or CPU. Batch jobs show progress and can be cancelled. Choose **Mock Mode** explicitly for simulated predictions.

- Click a colored tooth mask to select it. Pixel-exact hit testing uses the mask itself. Confirm or correct the predicted FDI number and resolve duplicate assignments.
- Switch the FDI odontogram between **Permanent**, **Deciduous** and **Mixed** dentition. It covers 32 permanent and 20 primary teeth from the patient’s perspective.
- Review **Caries**, **Gingivitis**, **Periodontitis** and **Retained Root** independently. The right inspector offers five one-click states for each finding — positive, negative, uncertain, unobservable and unreviewed.
- Record **Missing Tooth** separately. A missing tooth retains its confirmed FDI without geometry. A tooth outside the current view is never automatically marked missing.

| Key | Review action |
| --- | --- |
| **Q** / **E** | Previous / next tooth |
| **N** | Jump to the next pending tooth |
| **Enter** | Advance without filling in findings |
| **C** / **G** | Mark caries / gingivitis positive. Add **Shift** for negative. |

### 3. Link lesions and export

Record a tooth-level finding or draw a box in original image coordinates. Spatial matching suggests nearby teeth for review. A gingival region spanning several teeth can link to all of them. The studio supports undo/redo, local SQLite persistence, edit conflict checks and an audit log.

Click a tooth on the original image in dual or original-only view. Choose among overlapping candidates. Selection leaves annotations unchanged.

**Annotation backup** keeps drafts, source annotations, class reviews and optional FDI masks. **YOLO11 training** exports caries, gingivitis or periodontitis individually, the two- or three-class presets, or any custom subset including retained root. Custom IDs follow selection order. Every target needs explicit image review and either a positive lesion or gingival box or a confirmed negative. One unresolved target skips the image. Mixed exports keep overlapping boxes. Single-class exports ignore other known symptoms, so confirmed negatives can have other findings.

Import reads sibling `yolo/` labels. Assign `valid` to `val` manually. Missing and empty files require review. Group all views by subject ID and split. Check preview warnings for empty splits and missing training positives. Extract the sensitive image ZIP and pass the absolute `data.yaml` path to Ultralytics.

## Interface previews

These de-identified public dataset examples show the earlier dual-canvas layout. The current default is a single canvas.

![Dual-canvas workstation / 雙畫布工作站 1920×1080](docs/images/studio-preview-1920x1080.png)

![Laptop layout / 筆電版面 1366×768](docs/images/studio-preview-1366x768.png)

## Windows setup and launch

Use Windows 11, Python 3.11 with the Python launcher (`py`), Node.js 24 and npm 11. Run PowerShell from the repository root. Install frontend dependencies first because [setup_windows.ps1](scripts/setup_windows.ps1) checks for Vite.

```powershell
npm.cmd --prefix frontend ci
.\scripts\setup_windows.ps1
```

Setup creates `.venv` and installs backend requirements only if neither `.venv` nor `backend\.venv` contains a Python interpreter. The launcher prefers the root environment.

**Optional real inference.** Obtain the weights separately from [SegmentAnyTooth](https://github.com/thangngoc89/SegmentAnyTooth). In the root [`.env.example`](.env.example) you’ll find the settings to copy into a local `.env`. Set `SEGMENTANYTOOTH_WEIGHT_DIR` to the folder containing `segmentanytooth_vit_tiny.pt` and the four `segmentanytooth_yolo11_<view>.pt` files (`upper`, `lower`, `front`, `right`). Manual annotation and Mock Mode require no weights.

Run [Start_Dental_Studio.bat](Start_Dental_Studio.bat) to start the FastAPI backend on `127.0.0.1:8000` and the React/Vite frontend. The browser opens at [the local studio](http://127.0.0.1:5173) once the health check passes.

```powershell
.\Start_Dental_Studio.bat
```

For separate consoles, run [start_backend.ps1](scripts/start_backend.ps1) and [start_frontend.ps1](scripts/start_frontend.ps1) in two PowerShell windows, one command per window.

```powershell
.\scripts\start_backend.ps1
.\scripts\start_frontend.ps1
```

## Tests and build

```powershell
$python = if (Test-Path '.\.venv\Scripts\python.exe') { '.\.venv\Scripts\python.exe' } else { '.\backend\.venv\Scripts\python.exe' }
& $python -m pytest backend\tests
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

For Playwright, stop the regular API first. Start a test backend with a separate data directory in a fresh PowerShell window.

```powershell
$env:DATA_DIR = 'data\e2e'
.\scripts\start_backend.ps1
```

In a second window, run the following from the repository root. Playwright starts or reuses the frontend.

```powershell
Set-Location frontend
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

## Three-Tier Licensing & Generated Annotation Files Notice

### 1. This repository’s source code

The studio’s source code is released under the [MIT License](LICENSE). Third-party components retain their own licenses.

### 2. External pretrained models

[SegmentAnyTooth code](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/LICENSE) is MIT-licensed. Its pretrained weights (`segmentanytooth_*.pt`) are **not included**. The [SegmentAnyTooth Non-Commercial Use License](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/SegmentAnyTooth_license_agreement.pdf) permits research and other non-commercial use only. Commercial use requires explicit permission from the upstream authors.

### 3. Generated annotation files and source datasets

- **Images.** Original images remain subject to their public or institutional dataset licenses. The only dataset imagery included here appears in de-identified UI previews in `docs/images/`.
- **Human annotations.** Human-created annotations in `labels/<stem>.txt` and `annotations/<stem>.json` belong to the annotating user or institution. JSON records each tooth’s provenance and review state (`source_type`, `is_from_mock`, `review_status`) and the file’s `annotation_schema_version`.
- **Derived masks.** Treat `masks/<stem>_fdi.png` generated with SegmentAnyTooth pretrained weights as inheriting the weights’ non-commercial restrictions. For masks generated by an independently licensed model, follow that model’s terms.

## Design documents

[Design system](DESIGN.md) · [UI redesign plan](UI_REDESIGN_PLAN.md)

### Phase 2 batch review

Researchers can start a dataset batch in **AI 預標註**, inspect the latest 20 jobs, resume interrupted work and retry failed images. Run one backend process per SQLite database. Startup marks interrupted jobs as cancelled. Resume unfinished images before retrying failures. Force reruns preserve confirmed, corrected, manual and clinically linked teeth.

Clinicians can toggle **待審查佇列** and use **Shift + ]** to find the next pending image. The dataset, image and queue toggle restore automatically. **A** accepts the selected AI number. **Delete** rejects an AI prediction, which can be restored in the inspector. **確認全圖 AI 牙位** accepts valid pending numbers only. **完成本圖並下一張** marks the image reviewed. Neither action assigns findings. **批次判讀** requires explicit confirmation and only fills unassessed findings for present teeth with confirmed numbering.

Run the isolated mock workflow from `frontend` with `npm run test:e2e -- --config playwright.throughput.config.ts` with ports 8000 and 5173 free. Screenshots are written under `test-results`.
