# Design System: Dental Annotation Studio

**Project ID:** Unavailable. This specification applies to the local Phase 1 research workspace.

## 1. Visual Theme & Atmosphere

**Professional Medical Imaging Workstation.** A low-glare dark surround holds two equally prominent images. The original provides a quiet reference while the overlay carries the edit. Keep the patient orientation, selected record and save state legible at a glance. The visible phase badge reads “Phase 1 · 手動標註”. This tool supports manual research annotation only.

- **Density 6–7/10** keeps frequent actions within reach. Give the image pair the largest uninterrupted area.
- **Variance 3/10** aligns controls on stable baselines. Switching records leaves navigation and the chart in place.
- **Motion 2/10** gives a short tactile response to input. The image stays still until the user moves it.

## 2. Color Palette & Roles

Use one cool Obsidian/Slate ramp. Flat surfaces step gently lighter as they become interactive. Clinical Teal is the sole interface accent (about 57% HSL saturation, below 80%).

| Semantic name | Exact value | Role |
|---|---|---|
| Deep Obsidian Well | `#0B0F17` | Recessed viewport surround to minimize distracting contrast around enamel and gingiva. Preserve source pixels without tint or filters. |
| Midnight Clinical Surface | `#111622` | Header, image rail and dock |
| Elevated Slate Surface | `#182030` | Controls, inputs, segmented tracks, popovers and dialogs |
| Interactive Slate Surface | `#212C40` | Row hover and secondary button fill |
| Whisper Structural Border | `rgba(148, 163, 184, 0.14)` | Single 1px shared divider between regions |
| Strong Hairline Border | `rgba(148, 163, 184, 0.24)` | 1px focused input edge and subtle separation for floating containers |
| Clinical Chalk | `#E6ECF5` | Headings, primary text and active labels on dark surfaces |
| Cool Steel | `#94A3B8` | Metadata, secondary labels and inactive tabs |
| Slate Muted | `#64748B` | Disabled text, decorative captions and redundant hints only |
| Clinical Teal Accent | `#2B9E9B` | Primary action, active mode, selected image bar, tooth indicator and keyboard ring |
| Clinical Teal Hover | `#36B3B0` | Hover on solid primary actions |
| Clinical Teal Soft | `rgba(43, 158, 155, 0.16)` | Selected row or tooth wash |
| Clinical Teal Focus | `rgba(43, 158, 155, 0.50)` | Inner focus border |

Reserve the following colors for clinical overlays and meaningful status. Pair color with text, an icon or a line pattern. Use Chalk text on tinted tracks.

| Semantic name | Stroke or icon | Soft fill | Meaning |
|---|---|---|---|
| Caries / Alert Crimson | `#DC5353` | `rgba(220, 83, 83, 0.16)` | Caries, failure or destructive warning |
| Gingivitis / Warning Amber | `#D99335` | `rgba(217, 147, 53, 0.16)` | Gingivitis, uncertainty or duplicate warning |
| Verified / Healthy Negative Sage | `#34A372` | `rgba(52, 163, 114, 0.16)` | Verified, negative or saved |
| Other Visible Finding Lavender | `#8B74C9` | `rgba(139, 116, 201, 0.16)` | Other visible findings only |
| Tooth Box Sky | `#56A8D8` | Transparent | Tooth bounds and FDI stroke without glow |

## 3. Typography Rules

**UI Sans** uses `"IBM Plex Sans", "Noto Sans TC", "Microsoft JhengHei UI", "Segoe UI", sans-serif`. Keep Traditional Chinese glyphs at natural spacing. Use local fallbacks when offline.

**Clinical Numeric Mono** uses `"JetBrains Mono", "Cascadia Mono", ui-monospace, Consolas, monospace` with `tabular-nums` for every FDI number, zoom and opacity percentage, pixel dimension, coordinate, counter and progress metric. Use the same fixed-width digits in canvas text.

| Role | Size at 16px per rem | Line height | Weight and tracking |
|---|---|---|---|
| App title | 14px / 0.875rem | 20px | 600, −0.01em |
| Section heading | 12px / 0.75rem | 16px | 600, uppercase Latin with 0.06em spacing |
| Body and controls | 13px / 0.8125rem | 18px | 400 body, 500 controls, normal spacing |
| Compact metadata | 11.5–12px / 0.71875–0.75rem | 16px | 400 |
| Canvas FDI | 14–16px / 0.875–1rem | 18–20px | 700 mono |
| Selected inspector FDI | 18px / 1.125rem | 24px | 700 mono |

Limit explanatory prose to 65ch. Let paths wrap in reports. Expose truncated filenames and bilingual names in full on focus and hover.

## 4. Component Stylings

- **Buttons.** Use subtly rounded 6px corners, 30px compact toolbar controls, 32px standard buttons and inputs, and 28px segmented options. Give the primary action in each active context (匯入 or dialog confirmation) a solid Teal fill and Obsidian text. Use Interactive Slate for secondary actions, transparent ghost controls for quiet icon or text actions, and a muted Crimson wash on destructive hover. Give 16px icons accessible names. Disable unavailable actions visibly and functionally.
- **Modes and Quick Findings.** Seat adjoining options in a continuous Elevated Slate track with 2px inset. Raise the active mode through solid Teal contrast. For findings use the corresponding semantic tint, a check and pressed state. Use neutral treatments for unobservable and unreviewed. No outer glow.
- **Panels and forms.** Join flat regions with shared dividers. Use 8px corners on detached panels and modals, square image edges and 9999px status pills. Only floating surfaces cast a soft shadow (`0 8px 24px rgba(11, 15, 23, 0.40)`). The 480px import dialog has 20px padding. Place persistent labels 4px above fields, errors below, and leave 12px between groups. Pair the focused hairline with a Teal Focus border and a solid 2px Teal keyboard outline offset 2px.
- **Canvas labels.** Set white (`#FFFFFF`) bold mono digits on a charcoal pill (`rgba(11, 15, 23, 0.90)`) with a 1.5px semantic stroke, normally Tooth Box Sky. Allow at least 36×24px in screen space. Keep the label layer at full opacity even at 0% mask opacity. Only the FDI toggle controls label visibility for eligible teeth. Keep pills clear of adjacent numbers and edit handles.
- **Save status.** Pair Sage `CheckCircle2` with 已自動儲存, Teal `Loader2` with 儲存中 and Crimson `AlertCircle` with 儲存失敗. Announce changes and prioritize unresolved errors. Reserve the same width for each state.
- **Loading and recovery.** Use static placeholders matching the thumbnail or pane bounds. For empty datasets point to 匯入, for empty results offer filter reset, and for failed imports retain input and show the error inline. Keep alerts away from image detail.

## 5. Layout Principles & Responsive Strategy

Use a desktop-first full viewport shell (`h-[100dvh] overflow-hidden flex flex-col`). Inside, align regions on a grid with 4px increments, 8px group gaps and 12px outer insets. Let the image pair absorb free space. Reserve at least 55% of viewport height for drawable space during resizing and aim for 65% or more at defaults.

| CSS viewport | Header | Tools | Shared pane title height | Full-width dock | Drawable height per pane |
|---|---|---|---|---|---|
| 1920×1080 | 48px | 36px | 24px | 235px | 737px (68.2%) |
| 1600×900 | 48px | 36px | 24px | 215px | 577px (64.1%) |
| 1366×768 | 48px | 36px | 24px | 190px | 470px (61.2%) |

1. **Top header.** Keep brand and phase badge, dataset selector and 匯入, three modes, previous/next, Undo/Redo, compact progress, save status and report/shortcuts overflow on one row. At 1366px use a short brand and icon actions with tooltips. Keep mode and save text visible.
2. **Left image rail.** Switch between 236px expanded and a 36px toggle strip. Place search above collapsible 視角 / 切分 / 狀態 filters. Each row aligns a 56×42px contained thumbnail with filename and status. A 3px Teal leading bar marks the active image.
3. **Dual canvas.** Separate Zoom Out / % / Zoom In / Fit from FDI / Tooth / Lesion / Opacity with numeric %. Show the lesion kind only in Lesion mode. Anchor Fullscreen at the end. Align 原始影像 and dimensions with FDI 與病灶疊圖 above equal panes. Place path and mode help in available title space or a disclosure.
4. **Clinical dock.** Include a draggable separator and collapse button. Keep two balanced regions across the full shell width. On the left, label upper and lower arches, Patient R on screen left and Patient L on screen right. Center two deciduous rows under the permanent rows. All 52 teeth remain directly accessible. Distinguish present (solid dot), missing (strike), not_visible (eye-off) and duplicate (count badge) independently of the Teal selection outline.
5. **Right inspector.** Keep 選取標註, prominent FDI, zh-TW/EN tooth name, Confirm and Delete inline. Default to 標註與快速判讀 with five choices each for caries and gingivitis, separate mapping, presence, visibility and geometry controls, and a whole-tooth caries action. Show lesion fields in context. Place view, split, review status, subject key and record notes under 影像屬性與備註.

Below desktop widths collapse the rail first. Below 768px switch to a single scrollable column with stacked synchronized panes, a navigation menu, wrapping groups, 14px body and 44px touch targets. Keep patient sides and tooth order intact by grouping each arch into labeled quadrants. Avoid horizontal page scrolling.

## 6. Motion & Interaction

Use 120ms ease-out for chrome background-color and border-color, and 160ms ease-out for opacity and transform. Give buttons a 1px press displacement. Change grid sizes directly and follow drag input without easing. Honor reduced motion with immediate state changes. Keep saving feedback static. No loops, animated overlays, image fades, delayed list reveals or spring motion over medical imagery.

## 7. Anti-Patterns (Banned)

- No pure black `#000000`, neon cyan `#22d3ee`, AI purple, neon or outer glows, gradient text, competing accents or decorative use of finding colors.
- No Inter, serif fonts, emojis in UI chrome, custom cursors, decorative hero imagery or filler instructions.
- No overlapping chrome, three equal cards, cramped three-column footer, heavy nested boxes or unlabeled icon-only state changes.
- No fabricated AI metrics, fake AI predictions, invented statistics, generic sample identities, stock image substitutes or diagnostic claims in Phase 1.
