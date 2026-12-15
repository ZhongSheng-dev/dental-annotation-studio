# AI-Assisted Dental Annotation Studio

A local-first Windows 11 desktop web workstation for annotating intraoral dental photographs, confirming FDI tooth numbering, and recording caries, gingivitis, periodontitis, retained roots and missing teeth for preoperative oral risk screening research.

> **Research Tool Disclaimer:** This software is a research dataset curation and annotation tool. It is **not** a clinical diagnostic system.

## Interface Preview (earlier dual-canvas layout)

Sample intraoral photographs shown below are de-identified images from public research datasets.

### Full HD Workstation View (1920×1080)

![AI-Assisted Dental Annotation Studio 1920x1080](docs/images/studio-preview-1920x1080.png)

### Compact Laptop View (1366×768)

![AI-Assisted Dental Annotation Studio 1366x768](docs/images/studio-preview-1366x768.png)

## Phase 2 workstation

Use **AI 預標註** to select Real Mode and set the image view before running SegmentAnyTooth. Batch jobs show progress and support cancellation. Mock Mode produces simulated data. Click a colored mask to confirm or correct its amber FDI prediction. Record 齲齒, 牙齦炎, 牙周病 and 殘根 independently, or mark 缺牙 while retaining the confirmed FDI.

**匯出** previews the current image and downloads a dataset ZIP with per-image JSON, eligible YOLO TXT files and optional confirmed FDI PNG masks. Tooth-level findings alone do not produce YOLO boxes. Mock data is excluded by default.

## Implemented in Phase 1

- **Local-First Architecture:** FastAPI + SQLAlchemy 2.x + Alembic + SQLite (WAL mode and foreign keys enabled), bound strictly to `127.0.0.1`.
- **Dataset Ingestion & Integrity:** Import local folders or ZIP archives (with Zip Slip path-traversal and size-limit protection), EXIF orientation normalization with coordinate safety checks, SHA-256 and perceptual dHash duplicate detection, raw annotation preservation (YOLO Det/Seg, COCO JSON, PNG masks), and read-only preservation of source files.
- **Decoupled FDI & Clinical Status Model:** Full 52-tooth bilingual catalog (32 permanent FDI 11–48 and 20 deciduous FDI 51–85) with patient anatomical right/left orientation. `confirmed_fdi`, `mapping_status`, `presence_status`, `visibility_status`, and `geometry_type` are stored independently (for example, a confirmed missing FDI 16 retains `confirmed_fdi=16` with `presence_status=missing` and `geometry_type=none`; single-view `not_visible` never auto-implies `missing`).
- **Progressive-Disclosure Annotation Studio:** React + TypeScript + Vite + Tailwind CSS + `react-konva` workspace with a single annotated canvas by default, optional synchronized Original and Overlay panes, original-pixel coordinate invariance, quick tooth-level caries/gingivitis findings, detailed lesion bounding boxes, native `<dialog>` sheets for the 52-tooth FDI odontogram, image browser, layers, and tooth status, keyboard shortcuts, Undo/Redo, optimistic concurrency control, audit logs, and automatic SQLite persistence across reloads.

### Tooth review

Press **D** to switch layouts or use the top bar to collapse the 310 px inspector. Both preserve zoom, center and selection. Hold **H** for the raw image and use **0** to fit. The 36 px footer opens the gallery and image metadata.

Use **Q/E** for previous/next tooth, **N** for the next pending tooth and **Enter** to advance without filling findings. **C/G** record positive caries/gingivitis and **Shift+C/G** record negative. All five states are available directly in the inspector. The FDI picker switches between permanent, deciduous and mixed dentition. The workstation menu lists all shortcuts.

## Windows Setup and Launch

Tested on Windows 11 with Python 3.11, Node.js 24, and npm 11.

```powershell
# 1. Install frontend packages and prepare the Python 3.11 virtual environment
npm.cmd --prefix frontend ci
.\scripts\setup_windows.ps1

# 2. Launch both localhost services (127.0.0.1:8000 API and 127.0.0.1:5173 UI)
.\scripts\start_studio.bat
```

Or launch each service in a separate PowerShell window and open `http://127.0.0.1:5173`:

```powershell
.\scripts\start_backend.ps1
.\scripts\start_frontend.ps1
```

## Running Tests

```powershell
# Backend Pytest (45 tests)
.\backend\.venv\Scripts\python.exe -m pytest backend\tests

# Frontend TypeScript check, Vitest, and production build
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

For live Playwright end-to-end verification (with an isolated `DATA_DIR`):

```powershell
$env:DATA_DIR = 'data\e2e'
.\scripts\start_backend.ps1
# In a second terminal:
Set-Location frontend
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

## Roadmap

| Phase | Scope |
| :--- | :--- |
| Phase 1 (Completed) | Local-first backend, 18-table SQLite schema & Alembic migrations, dataset import & deduplication, single/dual canvas workstation, decoupled FDI & manual/lesion annotations, Pytest + Vitest + Playwright E2E |
| Phase 2 | Standalone SegmentAnyTooth inference adapter (Real GPU/CPU fallback + explicit Mock Mode), per-instance tooth mask overlay, mask hit testing, duplicate FDI review, batch pre-annotation |
| Phase 3 | Spatial lesion-to-tooth matching, multi-tooth gingivitis relations, blind dual-reviewer workflow, disagreement adjudication, five-view subject inspection |
| Phase 4 | YOLO11 detection dataset exports (caries/gingivitis/combined), whole-image eligibility filtering, independent reverse-read OpenCV export verifier, tooth-level JSON/CSV & FDI mask PNG, data leakage guard |
| Phase 5 | Performance tuning, complete 12-item QA suite, full API & database documentation, Windows deployment polish |

## Design & Architecture Documents

- [DESIGN.md](DESIGN.md) — Progressive-disclosure clinical design system
- [UI_REDESIGN_PLAN.md](UI_REDESIGN_PLAN.md) — UI/UX simplification rationale and responsive targets

## Data Privacy & Git Hygiene

Runtime databases (`data/`, `*.db`), imported media, mask caches, exported datasets, model weights (`*.pt`), `.venv/`, `node_modules/`, and `.env` secrets are excluded via `.gitignore`. Only source code, tests, documentation, and de-identified UI preview screenshots are tracked.

## Third-Party Model Notice

Phase 2 uses [SegmentAnyTooth](https://github.com/thangngoc89/SegmentAnyTooth) as an external read-only dependency. SegmentAnyTooth code is licensed under MIT; its pretrained weights are distributed separately under a Non-Commercial Use License and are not included in this repository.
