# Studio architecture

[Setup and workflow](../README.md) · [繁體中文](ARCHITECTURE.zh-TW.md)

## Local workstation

React, TypeScript and Konva render the canvas. FastAPI handles imports, edits, inference and exports through SQLAlchemy and SQLite. Bind both services to `127.0.0.1` only. Keep the database, image files, logs and export archives on protected local storage.

Channel A uses SegmentAnyTooth for tooth masks and FDI proposals. Human review supplies localized findings for Channel B, where researchers train YOLO11 lesion detectors separately using exported datasets. Tooth identity alone supplies no lesion label.

## Persistence and migrations

| Revision | Responsibility |
| --- | --- |
| `0001` | `datasets`, `subjects` and `images` organize views. `imported_annotations` preserves source labels. `inference_runs` records executions. `tooth_instances`, `lesions` and `lesion_tooth_relations` support many-to-many links. `audit_logs` and `export_jobs` track changes and outputs. |
| `0002` | Extends tooth, clinical and SegmentAnyTooth state. |
| `0003` | `inference_jobs` stores batch state and `inference_job_items` tracks each image. |
| `0004` | `image_class_reviews` records explicit decisions per image and target. |

Optimistic locking compares `version` for individual records and `annotation_version` for image-wide edits. Reload after conflicts before reapplying changes. `confirmed_fdi` records identity, `mapping_status` the assignment decision, `presence_status` physical presence, `visibility_status` observability and `geometry_type` the spatial representation. Missing teeth can retain identity without geometry. An obscured tooth need not be missing.

## Inference lifecycle

An explicit weight directory wins. Relative paths resolve from the project root. Otherwise the local SAM file selects `weights/`, followed by the existing legacy directory `D:\SegmentAnyTooth\weight` and finally `weights/` for a clean install.

The real adapter keeps one SAM and one active view-specific YOLO resident, swapping detectors on view changes. It uses CUDA when available and CPU otherwise. Mirror `left` horizontally for the right detector and map results back to original coordinates. `mask_codec.py` preserves binary masks with cropped lossless PNG and run-length encoding (RLE). Mock predictions retain distinct provenance. Real inference failures never silently produce mock results.

Run one backend per database. The background runner persists progress. Startup cancels interrupted jobs. Use `resume` for unfinished items, then `retry-failed` for errors. Forced reruns preserve manual, confirmed, corrected and clinically linked teeth.

## P0 · Training export gates

`annotation_status='reviewed'` closes a workflow item. It cannot establish absence of a symptom. `annotation_backup` preserves drafts and provenance. YOLO11 requires explicit review for every selected class plus an eligible positive lesion or gingival box or confirmed negative. `whole_tooth` geometry cannot localize a lesion. One unresolved target excludes the image.

For a photograph with caries and gingivitis, separate single-class exports each keep their own boxes. A confirmed negative for another target may yield an empty label. Mixed presets and custom sets retain overlapping positives for all selected classes. Custom class IDs follow selection order.

Keep each subject and each SHA-256 image digest in one split to prevent leakage. Check `export_manifest.json` for skips and `training_readiness`. Readiness requires populated train and val splits and positive training boxes for every target. Test is optional. Use the extracted `data.yaml` for training.

## P1 · Original-image selection

Both panes share zoom and pan. `stagePointerToImageCoords` reverses the stage transform before `hitTestMasks` checks foreground pixels. Resolve overlapping hits through the candidate picker. If no mask hits, allow only one unambiguous bounding box belonging to a maskless tooth. Never guess among boxes. Dragging, panning and drawing must not trigger selection. Discard stale asynchronous mask responses after the active image or mask changes.

## Windows process lifetime

[Start_Dental_Studio.bat](../Start_Dental_Studio.bat) keeps [run_studio.py](../scripts/run_studio.py) in the foreground. The supervisor starts services with `CREATE_SUSPENDED`, assigns them to a Windows Job Object and resumes them only after assignment. This prevents early descendants escaping supervision. `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` terminates the entire job when the last handle closes on Ctrl+C or console exit. Wait for saves before closing.
