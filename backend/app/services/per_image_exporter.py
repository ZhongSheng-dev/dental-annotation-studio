import json
from typing import get_args
from pathlib import Path, PureWindowsPath
import shutil
from tempfile import TemporaryDirectory

from fastapi import HTTPException
from PIL import Image as PNG
from sqlalchemy import select

from ..schemas.annotation import Kind
from ..schemas.common import valid_box
from ..models.base import new_id
from ..models.entities import Image, Dataset, ExportJob
from ..schemas.export import Preview, Manifest, ExportResponse
from .annotation_service import detail, get, COORDS
from .mask_codec import flatten_fdi


TARGETS = {"yolo_periodontitis": ("periodontitis",),
           "yolo_composite": ("caries", "gingivitis", "periodontitis"),
           "annotation_backup": (), "yolo_caries": ("caries",),
           "yolo_gingivitis": ("gingivitis",), "yolo_combined": ("caries", "gingivitis")}
NAMES = {"caries": "齲齒", "gingivitis": "牙齦炎", "periodontitis": "牙周病", "retained_root": "殘根"}


def evaluate(image, data, targets):
    reasons, lines = [], []

    def skip(code, message, kind=None):
        reasons.append(dict(code=f"{code}:{kind}" if kind else code,
                            message=f"{NAMES[kind]}：{message}" if kind else message))

    if any(t["is_from_mock"] for t in data["teeth"]) or (data["inference_run"] or {}).get("is_mock"):
        skip("mock_data_not_allowed", "訓練不可使用模擬資料")
    if image.dataset_split == "unassigned":
        skip("unassigned_split", "尚未分配資料集分組")
    if image.annotation_status == "needs_review":
        skip("needs_review", "影像需要複查")
    reviews = {r["class_name"]: r["status"] for r in data["class_reviews"]}
    for index, kind in enumerate(targets):
        rows = [l for l in data["lesions"] if l["lesion_type"] == kind]
        positives = [l for l in rows if l["status"] == "positive"]
        if any(l["granularity"] == "whole_tooth" for l in positives):
            skip("whole_tooth_excluded", "整牙框不能作為病灶框", kind)
        if any(a["review_status"] == "pending" and (a["coord_space_uncertain"] or
               a["normalized_class"] == kind or a["normalized_class"] not in get_args(Kind))
               for a in data["imported_annotations"]):
            skip("unresolved_source_annotation", "來源標註待裁決", kind)
        if any(l["status"] not in ("positive", "negative") for l in rows):
            skip("unresolved_lesion_status", "仍有未確定的病灶", kind)
        boxes = [yolo_line(image, l, index) for l in positives
                 if l["granularity"] in ("lesion", "gingival_region")]
        status = reviews.get(kind, "unreviewed")
        if status == "negative":
            if any(l["status"] != "negative" for l in rows):
                skip("conflicting_positive_for_negative", "陰性覆核與標註衝突", kind)
        elif status == "positive":
            if not boxes:
                skip("missing_lesion_box", "缺少陽性病灶框", kind)
            lines.extend(boxes)
        else:
            skip("class_" + status, {"uncertain": "不確定", "unobservable": "無法觀察",
                                     "unreviewed": "尚未覆核"}[status], kind)
    return reasons, [] if reasons else lines


def yolo_line(image, lesion, index):
    x,y,r,b = (lesion[key] for key in COORDS)
    w,h = image.width, image.height
    if not valid_box((x,y,r,b), w, h):
        raise HTTPException(422, f"Invalid lesion bounds: {image.id}")
    # Quantize edges first so rounding cannot push a boundary box outside the image.
    scale = 10**9

    def axis(start, end, size):
        left = min(round(start / size * scale), scale - 1)
        right = max(left + 1, round(end / size * scale))
        return (left + right) / (2 * scale), (right - left) / scale

    cx, width = axis(x, r, w)
    cy, height = axis(y, b, h)
    coords = (cx, cy, width, height)
    return str(index) + " " + " ".join(
        f"{value:.10f}" for value in coords)


def preview(db, image, export_mode="annotation_backup", target_classes=None):
    if image.dataset_split not in ("train", "val", "test", "unassigned"):
        raise HTTPException(422, "Unknown split")
    stem = PureWindowsPath(image.relative_path)
    if (stem.drive or stem.anchor or not stem.name or
            any(part == ".." or ":" in part or part.endswith((" ", ".")) for part in stem.parts)):
        raise HTTPException(422, "Unsafe image path")
    stem = stem.with_suffix("").as_posix()
    data = detail(db, image)
    teeth = data["teeth"]
    targets = target_classes or TARGETS[export_mode]
    if targets:
        # Ultralytics replaces the last /images/ component to find labels.
        parts = stem.split("/")
        stem = "/".join(["_images" if p == "images" else p for p in parts[:-1]] + parts[-1:])
    if targets and data["subject_assigned_split"] in ("train", "val", "test") and (
            image.dataset_split not in ("unassigned", data["subject_assigned_split"])):
        raise HTTPException(409, "Subject split conflict")
    reasons, lines = evaluate(image, data, targets) if targets else ([], [])
    status = "skipped" if reasons else "positive" if lines else "negative" if targets else "backup"
    masks = [t for t in teeth if t["has_mask"] and not t["is_from_mock"]
             and t["confirmed_fdi"] and t["review_status"] in ("confirmed","corrected")
             and t["presence_status"] == "present"]
    annotation = data.copy()
    missing_fdis = [t["confirmed_fdi"] for t in teeth
                    if t["presence_status"] == "missing" and t["confirmed_fdi"] is not None]
    annotation.update(image_id=image.id, teeth=teeth,
                      missing=missing_fdis, missing_fdis=missing_fdis)
    split = image.dataset_split
    return Preview(export_mode=export_mode, eligible=not reasons, status=status, skip_reasons=reasons,
                   image_id=image.id, stem=stem, yolo_filename=f"labels/{split}/{stem}.txt",
                   yolo_lines=lines, yolo_eligible_for_negative=status == "negative",
                   json_filename=f"annotations/{stem}.json", annotation_json=annotation,
                   has_valid_mask=bool(masks)), masks


def write(root, name, value):
    path = root/name
    path.parent.mkdir(parents=True, exist_ok=True)
    if not isinstance(value,str):
        value = json.dumps(value, ensure_ascii=False, indent=2)
    path.write_text(value, encoding="utf8")


def build(db, root, dataset, key, options):
    targets = options.target_classes or TARGETS[options.export_mode]
    manifest = Manifest(export_mode=options.export_mode, classes=list(targets),
                        export_id=key, options=options, source=dict(
        dataset_id=dataset.id, name=dataset.name, license=dataset.license,
        source_version=dataset.source_version, model="SegmentAnyTooth (MIT, Khoa D. Nguyen 2025)",
        weights="SegmentAnyTooth Non-Commercial Use License"))
    splits = ("train", "val", "test")
    manifest.target_classes = list(targets)
    manifest.class_id_map = {name: i for i, name in enumerate(targets)}
    manifest.split_counts = dict.fromkeys(splits, 0)
    manifest.box_counts = dict.fromkeys(targets, 0)
    manifest.split_box_counts = {s: manifest.box_counts.copy() for s in splits}
    if root and targets:
        write(root, "classes.txt", "\n".join(targets)+"\n")
        for split in splits:
            for kind in ("images", "labels"):
                (root/kind/split).mkdir(parents=True)
    assignments = {}
    seen = set()
    images = db.scalars(select(Image).filter_by(dataset_id=dataset.id, deleted=False)
                        .order_by(Image.relative_path))
    for image in images:
        split = image.dataset_split
        if targets and split in splits:
            for field, value in (("subject", image.subject_id), ("sha256", image.sha256)):
                if value and assignments.setdefault((field, value), split) != split:
                    raise HTTPException(409, f"Cross-split {field} conflict")
        p, masks = preview(db, image, options.export_mode, options.target_classes)
        if p.stem.casefold() in seen:
            raise HTTPException(409, f"Duplicate relative stem: {p.stem}")
        seen.add(p.stem.casefold())
        item = dict(image_id=image.id, relative_path=image.relative_path, dataset_split=split,
                    status=p.status, skip_reasons=p.skip_reasons, label_classes_present=[])
        manifest.images.append(item)
        if not p.eligible:
            manifest.skipped += 1
            manifest.skipped_unreviewed_images.append(image.id)
            for reason in p.skip_reasons:
                code = reason["code"]
                counts = manifest.skip_reason_counts
                counts[code] = counts.get(code, 0) + 1
            continue
        if targets:
            manifest.split_counts[split] += 1
            present = item["label_classes_present"]
            for line in p.yolo_lines:
                kind = targets[int(line.split()[0])]
                manifest.box_counts[kind] += 1
                manifest.split_box_counts[split][kind] += 1
                if kind not in present:
                    present.append(kind)
            if len(present) > 1:
                combo = "+".join(present)
                counts = manifest.co_occurrence_summary
                counts[combo] = counts.get(combo, 0) + 1
            manifest.exported_positive += int(p.status == "positive")
            manifest.exported_negative += int(p.status == "negative")
            name = f"images/{split}/{p.stem}{Path(image.media_path).suffix}"
            item.update(image_filename=name, yolo_filename=p.yolo_filename)
            manifest.exported_yolo_files.append(p.yolo_filename)
            if root:
                (root/name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(db.info["storage"]/image.media_path, root/name)
                write(root, p.yolo_filename, "".join(line+"\n" for line in p.yolo_lines))
            continue
        item["json_filename"] = p.json_filename
        if not root:
            continue
        write(root, p.json_filename, p.annotation_json)
        if masks and options.include_fdi_masks:
            pixels, count = flatten_fdi(masks, db.info["storage"],image.width,image.height)
            name = f"masks/{p.stem}_fdi.png"
            (root/name).parent.mkdir(parents=True, exist_ok=True)
            PNG.fromarray(pixels).save(root/name)
            manifest.overlap_pixels += count
            item.update(mask_filename=name, overlap_pixels=count)
    if targets:
        populated = {s: bool(manifest.split_counts[s]) for s in splits}
        missing = [c for c in targets if not manifest.split_box_counts["train"][c]]
        warnings = [f"{s} 沒有可匯出的影像" for s in splits if not populated[s]]
        warnings.extend(f"train 缺少陽性框：{NAMES[c]}" for c in missing)
        manifest.training_readiness = dict(
            ready_for_training=populated["train"] and populated["val"] and not missing,
            populated_splits=populated, missing_train_classes=missing, warnings=warnings)
        if root:
            paths = "".join(f"{s}: images/{s}\n" for s in splits if s != "test" or populated[s])
            write(root, "data.yaml", paths + f"nc: {len(targets)}\nnames: "+json.dumps(targets)+"\n")
    if not root:
        return manifest
    write(root,"export_manifest.json",manifest.model_dump())
    return dict(images=len(manifest.images), yolo_files=len(manifest.exported_yolo_files),
                skipped_unreviewed=len(manifest.skipped_unreviewed_images),
                overlap_pixels=manifest.overlap_pixels)


def export_dataset(db, dataset_id, options):
    dataset = get(db, Dataset, dataset_id)
    key = new_id()
    parent = db.info["storage"]/"exports"
    parent.mkdir(parents=True,exist_ok=True)
    folder, archive = parent/key, parent/(key+".zip")
    with TemporaryDirectory(dir=parent) as tmp:
        root = Path(tmp)/"content"
        summary = build(db,root,dataset,key,options)
        zipped = Path(shutil.make_archive(str(Path(tmp)/key),"zip",root))
        db.add(ExportJob(id=key,dataset_id=dataset_id,status="completed",
                         options_json=options.model_dump(),output_path=f"exports/{key}.zip"))
        db.flush()
        root.rename(folder)
        try:
            zipped.rename(archive)
            db.commit()
        except Exception:
            archive.unlink(missing_ok=True)
            shutil.rmtree(folder)
            raise
    return ExportResponse(export_id=key,status="completed",summary=summary,
                          download_url=f"/api/v1/exports/{key}/download")
