# Design System: Dental Annotation Studio (v2 Progressive-Disclosure Workstation)

**Project ID:** Local Phase 1 Research Workspace (Designed by Codex CLI using Google Stitch Skills, `gemini-frontend-design`, and Modern Web Guidance).

## 1. Visual Theme & Atmosphere

**Calm, High-Clarity Clinical Imaging Workstation.** Two large, unobstructed intraoral photographs command over 65% of the viewport height and nearly the full viewport width. Secondary tools, image gallery browsing, the 52-tooth FDI odontogram, layer visibility controls, and decoupled tooth metadata use progressive disclosure via native `<dialog>` sheets so clinicians never face a wall of 70 simultaneous controls.

- **Density:** Calm Clinical Focus — only the immediate action for the active image and selected tooth stays on screen.
- **Hierarchy:** Single 52px top masthead, full-bleed synchronized dual canvas with a minimal bottom HUD strip, and a clean single-row contextual bottom action bar.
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
- **Dual Canvas Stage (`DualCanvasWorkspace.tsx`, `KonvaImagePane.tsx`):** Side-by-side equal-width panes (`>= 49%` viewport width each, `> 65%` viewport height) with clean `原始影像` and `標註疊圖` labels and a slim bottom HUD strip (contextual tip, centered `- / zoom% / + / Fit`, right `Space 拖曳平移`, `圖層` popover, and Fullscreen toggle).
- **Contextual Bottom Action Bar (`BottomInspector.tsx`):** Left prev/next + image gallery trigger (`front.jpg 1/5`) + image info trigger (`影像資訊 · 正面 · 草稿`); Center-left record switcher (`3 · FDI 18`) + `＋ 新增牙位`; Center prominent bilingual tooth name + `更改牙位` odontogram trigger; Center-right clean native `<select>` dropdowns for `齲齒` and `牙齦炎` (replacing the 10-button wall); Right `牙齒狀態` sheet button (decoupled `mapping/presence/visibility/geometry`, whole-tooth caries action, clinical notes) and delete icon.

## 5. Responsive Verification Targets

Verified via Playwright across `1920×1080`, `1600×900`, and `1366×768`:
- Zero horizontal page overflow (`scrollWidth <= clientWidth`).
- Zero internal overflow inside `header`, `footer`, `main`, and `.hud`.
- Each canvas pane occupies `>= 49%` of viewport width and `> 65%` of viewport height.
- All primary controls (`dataset-select`, `open-import-modal`, `save-status`, `change-fdi`, `quick-caries`) remain cleanly in viewport.

## 6. Anti-Patterns Eliminated

- Eliminated the 3-stacked top toolbar chrome.
- Eliminated the permanent 52-button + 10-button bottom wall.
- Eliminated decorative capsule chips, eyebrow kickers, neon `#22d3ee` glows, pure black `#000000`, and emojis.
