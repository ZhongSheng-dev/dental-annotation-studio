# Design System: Dental Annotation Studio (Progressive-Disclosure Workstation)

**Project ID:** Local Phase 1 Research Workspace (Designed by Codex CLI using Google Stitch Skills, `gemini-frontend-design`, and Modern Web Guidance).

## 1. Visual Theme & Atmosphere

**Calm, High-Clarity Clinical Imaging Workstation.** One large annotated image opens by default. Dual mode shares a single viewport across the original and overlay. Secondary tools, image gallery browsing, the 52-tooth FDI odontogram, layer visibility controls, and decoupled tooth metadata use progressive disclosure via native `<dialog>` sheets so clinicians never face a wall of 70 simultaneous controls.

- **Density:** Calm Clinical Focus — only the immediate action for the active image and selected tooth stays on screen.
- **Hierarchy:** 56 px masthead, flexible canvas with a 46 px HUD, collapsible 310 px right inspector and 36 px image navigator.
- **Honest Scope:** Phase 1 manual annotation status is documented inside the workstation menu without noisy persistent banners or fabricated AI telemetry.

## 2. Color Palette & Roles

Calibrated cool mineral charcoal surfaces with zero pure black (`#000000`), zero neon glows, and one restrained clinical mint-teal accent.

| Semantic name | Exact value | Role |
| :--- | :--- | :--- |
| Deep Mineral Well | `#101416` | Recessed imaging stage behind oral photographs |
| Clinical Slate Base | `#1B2124` | Top masthead, bottom action bar, and `<dialog>` sheet surface |
| Elevated Control Surface | `#272F33` | Select inputs, segmented mode track, and hover surfaces |
| Interactive Surface | `#354146` | Active control hover and secondary fills |
| Whisper Structural Border | `rgba(148, 163, 184, 0.14)` | Subtle 1px structural dividers without nested card cages |
| Strong Hairline Border | `rgba(148, 163, 184, 0.24)` | Focused input border and modal edge |
| Chalk Primary Ink | `#F2F6F6` | Headings, active labels, and primary bilingual tooth names |
| Steel Secondary Ink | `#B9C6CA` | Secondary labels, English tooth names, and metadata |
| Muted Ink | `#9FADB2` | Subtle hints and inactive icon labels |
| Clinical Mint-Teal Accent | `#76D6C2` | Active workflow mode, primary CTA (when empty), tooth highlight, saved checkmark, and focus ring |
| Clinical Mint-Teal Hover | `#98E2D2` | Hover state for solid primary controls |
| Caries Crimson | `#FA8885` | Caries overlay stroke, missing-tooth marker, and error alerts |
| Gingivitis Amber | `#D99335` | Gingivitis overlay stroke and duplicate FDI warning |
| Other Finding Lavender | `#8B74C9` | Other visible finding bounding boxes |
| Tooth Box Sky | `#56A8D8` | Unselected tooth bounding box and FDI pill border |

## 3. Typography Rules

- **Single Versatile Sans Family:** `"Segoe UI", "Microsoft JhengHei UI", sans-serif` across all UI chrome with `font-variant-numeric: tabular-nums` for FDI numbers, zoom percentages, image counters, and coordinates (avoiding unnecessary extra font families per `gemini-frontend-design`).
- **Strict 3-Step Body Scale:** Distinct weight and luminance hierarchy without micro-text clutter (`< 13px` avoided on primary workflow controls).
- **Canvas FDI Labels:** High-contrast dark charcoal pill (`rgba(11, 15, 23, 0.92)`) with crisp `#FFFFFF` bold digits at full opacity (`opacity = 1`) independent of overlay opacity.

## 4. Component & Interaction Architecture

- **Native `<dialog>` Sheets (`Sheet.tsx`):** All secondary drawers and pickers (Image Gallery, 52-tooth FDI Odontogram, Decoupled Tooth Status & Notes, Image Metadata, Overlay Layers, Import/Report, Workstation Menu) use native `<dialog>` with `showModal()`, Escape dismissal, and backdrop light-dismiss (following Modern Web Guidance).
- **Top Masthead (`TopToolbar.tsx`):** Left bespoke tooth SVG mark + `牙科影像標註` + dataset selector + contextual `匯入` (solid primary CTA when no dataset exists, quiet ghost once loaded); Center 3-mode segmented switcher (`快速判讀` / `畫病灶` / `畫牙齒`); Right save status (`已自動儲存` / `儲存中...` / `儲存失敗`), Undo/Redo, and workstation menu `≡`.
- **Canvas** — Preserve image-space center and scale on resize. Use 1.15, 1.8 and 2.4 px strokes for idle, hovered and selected marks. Only the selected editable mark has handles. Prefer exterior FDI pills and keep their size stable during zoom. Hold H to inspect the raw image.
- **Right inspector** — Group previous, next and pending navigation with bilingual tooth identity. Present five explicit states per finding. Keep notes, geometry, lesion details and independent clinical fields in sheets.
- **FDI picker** — Permanent, deciduous and mixed rows use patient orientation. Underline marked teeth, strike missing teeth, dash invisible teeth and outline duplicate numbers in amber.
- **Footer** — Keep image navigation, gallery and metadata accessible even with the inspector closed.

## 5. Responsive Verification Targets

At 1920×1080, 1600×900 and 1366×768, check for overflow and keep the canvas above 65% of viewport height. Dual panes split the available workspace equally. Review controls scroll independently when necessary.

## 6. Anti-Patterns Eliminated

- Eliminated the 3-stacked top toolbar chrome.
- Eliminated the permanent 52-button + 10-button bottom wall.
- Eliminated decorative capsule chips, eyebrow kickers, neon `#22d3ee` glows, pure black `#000000`, and emojis.

### Continuous review

The bottom navigator owns the pending queue and image completion. Draft and needs-review images remain pending, as do images with unresolved AI teeth or explicitly unreviewed findings. The inspector separates numbering, reversible rejection and opt-in clinical batch edits. The workstation preloads one next detail and RLE response plus its bitmap. A running batch invalidates speculative reads.

Under `/api/v1`, researchers use `GET /inference/jobs?dataset_id=…` and `POST /inference/jobs/{job_id}/resume` or `/retry-failed`. Clinicians use `PATCH /teeth/{id}` for individual decisions and `POST /images/{image_id}/confirm-ai-teeth` or `/batch-findings` for image-wide actions. Batch findings require a condition, status and explicit `confirmed: true`. Both image-wide controls check the displayed annotation version.
