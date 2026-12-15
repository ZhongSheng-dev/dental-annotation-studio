English | [繁體中文](README.zh-TW.md)

# AI-Assisted Dental Annotation Studio

[繁體中文醫師速查指南](docs/CLINICIAN_GUIDE.zh-TW.md) · [Architecture](docs/ARCHITECTURE.md) · [技術架構](docs/ARCHITECTURE.zh-TW.md)

A local Windows workstation for curating intraoral photographs. Import a dataset, review individual teeth by FDI number, link findings to image regions and export annotations for research.

> **Research & non-diagnostic disclaimer** — This software is for research and dataset annotation only. It is **not a clinical diagnostic device** and does not provide medical advice.
>
> All findings (`caries`, `gingivitis`, `periodontitis`, `retained_root`, `missing` tooth) record only visually observable signs on intraoral photographs. **They do not constitute formal clinical diagnoses.** Diagnosis requires an in-person examination by a licensed dentist and, as indicated, probing and/or radiographic confirmation.

**Privacy.** The standard launcher binds both services only to `127.0.0.1` and uses local SQLite and file storage. Research teams must de-identify data before import, verify consent and follow institutional ethics (IRB) requirements. Treat exported image ZIPs as sensitive. Restrict access and use approved encrypted transfer channels.

## Requirements for a clean Windows PC

Install Git, Python 3.11 with the `py` launcher, Node.js 24 and npm 11 on Windows 11. An NVIDIA GPU is optional for faster real inference.

## Installation

Clone in PowerShell and stay in the project root.

```powershell
git clone https://github.com/ZhongSheng-dev/dental-annotation-studio.git
cd dental-annotation-studio
```

### 1. Install frontend dependencies

```powershell
npm.cmd --prefix frontend ci
```

### 2. Create the backend environment and install dependencies

```powershell
.\scripts\setup_windows.ps1
```

On a clean PC this creates `.venv` and installs `backend/requirements.txt` with CPU PyTorch from PyPI. Setup skips installation if `.venv` or `backend\.venv` already exists with Python. The launcher prefers `.venv`.

### 3. Optional NVIDIA acceleration

With a CUDA 13.0-compatible driver, replace the CPU wheels using the [PyTorch wheel index](https://download.pytorch.org/whl/cu130).

```powershell
$python = if (Test-Path '.\.venv\Scripts\python.exe') { '.\.venv\Scripts\python.exe' } else { '.\backend\.venv\Scripts\python.exe' }
& $python -m pip install --force-reinstall --no-deps torch==2.14.1 torchvision==0.29.1 --index-url https://download.pytorch.org/whl/cu130
& $python -c "import torch; print(torch.cuda.is_available())"
```

## FDI tooth segmentation weights (not included)

Manual annotation, dataset import/export and Mock Mode need **no weights**.

This repository **does not include SegmentAnyTooth FDI weights**. The Non-Commercial License prohibits redistribution without prior written permission from the Principal Investigator. Review the [agreement](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/SegmentAnyTooth_license_agreement.pdf) and request the files through [SegmentAnyTooth](https://github.com/thangngoc89/SegmentAnyTooth).

Please cite the [SegmentAnyTooth paper](https://doi.org/10.1016/j.jds.2025.01.003) and acknowledge Dr. Khoa D. Nguyen and Assoc. Prof. Ding-Han Wang, Department of Dentistry, National Yang Ming Chiao Tung University.

```text
segmentanytooth_vit_tiny.pt
segmentanytooth_yolo11_front.pt
segmentanytooth_yolo11_lower.pt
segmentanytooth_yolo11_right.pt
segmentanytooth_yolo11_upper.pt
```

The `right` model also handles horizontally mirrored `left` views.

- **A (recommended)** Place all five files directly in the root `weights/` folder (`<repo>/weights/segmentanytooth_*.pt`).
- **B (external folder)** Keep all five together anywhere locally. Copy `.env.example` to `.env` in the root and set `SEGMENTANYTOOTH_WEIGHT_DIR=<path-to-folder>`. Relative paths start at the repository root.

An explicit `SEGMENTANYTOOTH_WEIGHT_DIR` takes priority. Without it, the studio checks for `weights/segmentanytooth_vit_tiny.pt` before trying an existing `D:\SegmentAnyTooth\weight` folder.

## Launch and stop

Double-click **Start_Dental_Studio.bat** in the root. Keep the console open while annotating. After saves and jobs finish, close it (X) or press **Ctrl+C** to stop the API (`127.0.0.1:8000`), [studio](http://127.0.0.1:5173) and their child processes. Check `data/logs/` if startup fails.

Developers can run `.\scripts\start_backend.ps1` and `.\scripts\start_frontend.ps1` in separate PowerShell windows. Stop each with Ctrl+C.

## Annotation, review and export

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

### 3. Batch AI and review queue

Start a dataset batch in **AI 預標註**. Resume unfinished images before retrying failures.

Clinicians can toggle **待審查佇列** and use **Shift + ]** to find the next pending image. The dataset, image and queue toggle restore automatically. **A** accepts the selected AI number. **Delete** rejects an AI prediction, which can be restored in the inspector. **確認全圖 AI 牙位** accepts valid pending numbers only. **完成本圖並下一張** marks the image reviewed. Neither action assigns findings. **批次判讀** requires explicit confirmation and only fills unassessed findings for present teeth with confirmed numbering.

### 4. Link lesions and export

Record a tooth-level finding or draw a box in original image coordinates. Spatial matching suggests nearby teeth for review. A gingival region spanning several teeth can link to all of them. The studio supports undo/redo, local SQLite persistence, edit conflict checks and an audit log.

Click a tooth on the original image in dual or original-only view. Choose among overlapping candidates. Selection leaves annotations unchanged.

**Annotation backup** keeps drafts, source annotations, class reviews and optional FDI masks. **YOLO11 training** exports caries, gingivitis or periodontitis individually, the two- or three-class presets, or any custom subset including retained root. Custom IDs follow selection order. Every target needs explicit image review and either a positive lesion or gingival box or a confirmed negative. One unresolved target skips the image. Mixed exports keep overlapping boxes. Single-class exports ignore other known symptoms, so confirmed negatives can have other findings.

Import reads sibling `yolo/` labels. Assign `valid` to `val` manually. Missing and empty files require review. Group all views by subject ID and split. Check preview warnings for empty splits and missing training positives. Extract the sensitive image ZIP and pass the absolute `data.yaml` path to Ultralytics.

## Interface previews

Syed Muhammad Faizan Ahmed, Huzaifa Ghori, Aamna Khalid, Ayesha Nooruddin, Niha Adnan, Abhishek Lal, Fahad Umer (2025). *Annotated intraoral image dataset for dental caries detection*. [Zenodo 14827784](https://zenodo.org/records/14827784) · [DOI 10.5281/zenodo.14827784](https://doi.org/10.5281/zenodo.14827784) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Dental Annotation Studio renders the same de-identified frontal photograph at two scales. Real SegmentAnyTooth CUDA inference produced 27 tooth masks and 27 distinct FDI numbers. All were accepted for display without correction, with tooth 11 selected. The caries box was adopted unchanged from Zenodo. The lower gingival margin box (`gingivitis`, `gingival_region`) was added manually for the UI demonstration and is absent from the original caries labels. These annotations illustrate visible signs only and do not establish a clinical diagnosis.

![Single-canvas workstation 1920×1080](docs/images/studio-preview-1920x1080.png)

![Dual-canvas laptop layout 1366×768](docs/images/studio-preview-1366x768.png)

For each occlusal photograph, SegmentAnyTooth ran on CUDA and produced 14 tooth masks with 14 distinct FDI numbers. All predictions were accepted without manual correction.

**Upper occlusal view** — 6 original Zenodo caries boxes adopted unchanged, 96.29% mean tooth confidence, tooth 26 selected.

![Upper occlusal view 1920×1080](docs/images/studio-preview-upper-1920x1080.png)

**Lower occlusal view** — 5 original Zenodo caries boxes adopted unchanged, 96.17% mean tooth confidence, tooth 36 selected.

![Lower occlusal view 1920×1080](docs/images/studio-preview-lower-1920x1080.png)

> **These screenshots are for system feature demonstration and reference only. The demonstration annotations were not performed by a licensed dentist and do not represent a formal clinical diagnosis or medical advice.**

## Three-Tier Licensing & Generated Annotation Files Notice

### 1. This repository’s source code

The studio’s source code is released under the [MIT License](LICENSE). Third-party components retain their own licenses.

Ultralytics YOLO uses AGPL-3.0 or a separate Enterprise license. Review source obligations before distributing a combined work or hosting a service. HQ-SAM uses Apache-2.0. See the [compliance record](docs/COMPLIANCE_AUDIT.md).

### 2. SegmentAnyTooth pretrained weights and derived mask overlays

[SegmentAnyTooth code](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/LICENSE) is MIT-licensed. Its pretrained weights (`segmentanytooth_*.pt`) are **not included**. The [SegmentAnyTooth Non-Commercial Use License](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/SegmentAnyTooth_license_agreement.pdf) allows only internal research, testing and evaluation. Commercial use requires a separate written agreement. Under §3.6, cite [Nguyen et al. (2025)](https://doi.org/10.1016/j.jds.2025.01.003) and acknowledge the creators in academic publications. Immediately forward public papers and reports to the PI upon release.

### 3. Showcase imagery (CC BY 4.0) and annotation files

CC BY 4.0 covers the preview photographs and source caries annotations credited above. Treat the pretrained weights and derived mask overlays under the SegmentAnyTooth Non-Commercial Use License. Confirm public reuse of overlays with the licensor before distribution.

- **Images.** Follow source dataset and institutional terms.
- **Human annotations.** Human-created annotations in `labels/<stem>.txt` and `annotations/<stem>.json` belong to the annotating user or institution. JSON records each tooth’s provenance and review state (`source_type`, `is_from_mock`, `review_status`) and the file’s `annotation_schema_version`.
- **Derived masks.** Clause 3.2 prohibits using outputs, including predictions and masks, to train your own similar algorithm. Review downstream lesion training with your institution and the principal investigator (PI) first.

## Development, architecture and testing

[Architecture](docs/ARCHITECTURE.md) · [技術架構](docs/ARCHITECTURE.zh-TW.md) · [Design](DESIGN.md) · [UI plan](UI_REDESIGN_PLAN.md)

```powershell
$python = if (Test-Path '.\.venv\Scripts\python.exe') { '.\.venv\Scripts\python.exe' } else { '.\backend\.venv\Scripts\python.exe' }
& $python -m pytest backend\tests
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```
