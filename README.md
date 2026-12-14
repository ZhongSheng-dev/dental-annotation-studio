# AI-Assisted Dental Annotation Studio

Phase 1 is a local-first Windows 11 workspace for manually annotating dental images for research. **It is not a clinical diagnostic system.** Phase 1 runs without a GPU or pretrained weights.

## What works in Phase 1

- Import a local image folder as a dataset and browse its images.
- Compare the original image and annotation overlay with synchronized zoom and pan.
- Use the FDI tooth chart to record tooth presence, mark missing teeth and assign tooth numbers to manually drawn boxes.
- Record tooth-level findings and draw lesion boxes for visible findings such as caries and gingivitis.
- Undo and redo edits. The FastAPI backend autosaves annotations to local SQLite storage and applies migrations on startup.

## Windows setup and launch

Verified environment on Windows 11 includes Python 3.11.17, uv 0.12.23, Node.js 24.20.0 and npm 11.19.0. The setup script uses the Python launcher (py -3.11) and pip. It also accepts an existing virtual environment in .venv or backend\.venv, in that order. uv is optional.

From PowerShell, install the frontend dependencies on a fresh checkout before running setup. Setup checks for Vite and installs Python dependencies only when creating a new environment.

~~~powershell
Set-Location D:\Human-in-the-loop
npm.cmd --prefix frontend ci
.\scripts\setup_windows.ps1
~~~

For normal startup, run the launcher from the repository root. It repeats the setup check, starts both services in separate windows and opens [the studio](http://127.0.0.1:5173) once the proxied health check passes.

~~~powershell
.\scripts\start_studio.bat
~~~

To start manually, run each line in a separate PowerShell window from the repository root, then open the studio link above.

~~~powershell
.\scripts\start_backend.ps1
.\scripts\start_frontend.ps1
~~~

Vite listens on 127.0.0.1:5173 and forwards /api requests to FastAPI on 127.0.0.1:8000. Check [API health](http://127.0.0.1:8000/api/v1/health) directly if startup stalls. Press Ctrl+C in each service window to stop it.

## Tests

Run Pytest and Vitest from the repository root after setup.

~~~powershell
$python = if (Test-Path .\.venv\Scripts\python.exe) { '.\.venv\Scripts\python.exe' } else { '.\backend\.venv\Scripts\python.exe' }
& $python -m pytest backend\tests
npm.cmd --prefix frontend test
~~~

The Playwright E2E test imports images from D:\SegmentAnyTooth\examples and writes annotations. Stop the normal backend first. In a dedicated PowerShell window at the repository root, start the API with separate test storage.

~~~powershell
$env:DATA_DIR = 'data\e2e'
.\scripts\start_backend.ps1
~~~

From a second window at the repository root, run the following commands. Playwright starts or reuses Vite. The Chromium installation is needed only once per browser version.

~~~powershell
Set-Location frontend
npx.cmd playwright install chromium
npm.cmd run test:e2e
~~~

## Local data and Git hygiene

Keep both services bound to 127.0.0.1 and avoid exposing them to the network. The default data directory is data\ at the repository root. Git ignores runtime data, datasets, SQLite databases, caches, exports, model weights and local .env files. Keep research images and masks in ignored storage and check git status before staging changes.

## Planned work

| Phase | Goal |
| --- | --- |
| 2 | Add local SegmentAnyTooth inference for FDI predictions and masks, targeting an RTX 4060 Laptop GPU with 8 GB VRAM. |
| 3 | Let annotators select teeth by mask and review suggested tooth links for lesion boxes. |
| 4 | Add independent dual review and resolve disagreements before accepting ground truth. |
| 5 | Export YOLO11 detection datasets, tooth-level JSON/CSV and FDI masks. |

## SegmentAnyTooth licensing

SegmentAnyTooth code is MIT-licensed. Its pretrained weights have a separate **Non-Commercial Use License**. Commercial use requires explicit permission. Reference D:\SegmentAnyTooth\weight read-only and keep the weights outside this repository. See LICENSE and SegmentAnyTooth_license_agreement.pdf in D:\SegmentAnyTooth for the respective terms.
