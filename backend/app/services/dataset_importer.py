import json
import shutil
from collections import defaultdict, Counter
from pathlib import Path
from fastapi import HTTPException
from PIL import Image as PILImage, ImageOps
from sqlalchemy import select
from ..core.atomic_io import save_pixels
from ..core.exif import transform
from ..core.hashing import hashes
from ..models.base import new_id
from ..models.entities import Dataset, Image, ImportedAnnotation
from .annotation_service import row


def reject_constant(value):
    raise ValueError(f"Invalid JSON number: {value}")


def coco_index(files, paths, root, errors):
    by_name = defaultdict(list)
    for image in paths:
        by_name[image.name].append(image)
    index = defaultdict(list)
    for path in files:
        if path.suffix.lower() != ".json":
            continue
        try:
            doc = json.loads(path.read_text("utf-8-sig"),
                             parse_constant=reject_constant)
            if not isinstance(doc, dict) or not {"images", "annotations"} <= doc.keys():
                continue
            names = {c["id"]: c["name"] for c in doc.get("categories", [])}
            images = {i["id"]: i["file_name"].replace(chr(92), "/") for i in doc["images"]}
            for ann in doc["annotations"]:
                key = Path(images[ann["image_id"]])
                candidates = by_name[key.name]
                exact = [p for p in candidates if p in (root / key, path.parent / key)]
                matches = exact or [p for p in candidates if p.parts[-len(key.parts):] == key.parts] or candidates
                if len(matches) != 1:
                    errors.append(f"{path.relative_to(root)}: ambiguous or missing image {key}")
                    continue
                cid = ann.get("category_id")
                index[matches[0]].append(("coco", str(cid) if cid is not None else None,
                                          names.get(cid), ann))
        except (ValueError, TypeError, KeyError, AttributeError) as exc:
            errors.append(f"{path.relative_to(root)}: {exc}")
    return index


def sources(path, root, index, unique):
    relative = path.relative_to(root)
    yield from index.get(path, [])
    for folder, ext in [("labels", ".txt"), ("masks", ".png")]:
        filename = path.stem + ext
        choices = [path.parent / folder / filename]
        if folder == "labels":
            choices.insert(0, path.with_suffix(ext))
        if len(relative.parts) > 1 and (unique or path.parent.name.lower() == "images"):
            choices.append(path.parent.parent / folder / filename)
        for i, part in enumerate(relative.parts[:-1]):
            if part.lower() == "images":
                choices.insert(0, root.joinpath(*relative.parts[:i], folder,
                                             *relative.parts[i+1:-1], filename))
                if folder == "labels":
                    choices.append(root.joinpath(*relative.parts[:i], "yolo",
                                                 *relative.parts[i+1:-1], filename))
        shared = root / folder / filename
        if unique:
            choices.append(shared)
        else:
            # Mirrored and sibling layouts can also resolve to the shared label.
            choices = [candidate for candidate in choices if candidate != shared]
        match = next((p for p in choices if p.is_file() and p.resolve().is_relative_to(root)), None)
        if not match:
            continue
        if folder == "labels":
            for line in match.read_text("utf-8-sig", errors="replace").splitlines():
                if line.strip():
                    yield "yolo", line.split()[0], None, {"line": line}
        else:
            yield "png_mask", None, None, {"path": match.relative_to(root).as_posix()}


def geometry(fmt, raw, size, orientation):
    w, h = size
    result = {}
    box = None
    polygons = []
    if fmt == "yolo":
        values = [float(v) for v in raw["line"].split()[1:]]
        if len(values) == 4:
            cx, cy, bw, bh = values
            box = ((cx-bw/2)*w, (cy-bh/2)*h, bw*w, bh*h)
        else:
            polygons = [[v * (h if i % 2 else w) for i, v in enumerate(values)]]
    else:
        box = raw.get("bbox")
        polygons = raw.get("segmentation", [])
        if isinstance(polygons, dict):
            if polygons.get("size") != [h, w]:
                raise ValueError("RLE dimensions mismatch")
            polygons = []
            result["rle_orientation"] = orientation
    if box is not None:
        x, y, bw, bh = box
        if not (bw > 0 and bh > 0):
            raise ValueError("Invalid box size")
        points = transform([(x, y), (x+bw, y+bh)], size, orientation)
        xs, ys = zip(*points)
        result["bbox"] = [min(xs), min(ys), max(xs), max(ys)]
    for polygon in polygons:
        if len(polygon) < 6 or len(polygon) % 2:
            raise ValueError("Invalid polygon")
        points = transform(zip(polygon[::2], polygon[1::2]), size, orientation)
        result.setdefault("polygons", []).append([v for pt in points for v in pt])
    if not result:
        raise ValueError("Missing geometry")
    return result


def preserve(db, image, meta, source, root, size, orientation, errors):
    fmt, cid, name, raw = source
    key = cid if cid in meta.class_mapping else name
    fallback = str(raw.get("granularity") or "unknown")
    granularity = meta.granularity_mapping.get(cid, meta.granularity_mapping.get(name, fallback))
    ann = ImportedAnnotation(image_id=image.id, source_format=fmt, original_class_id=cid,
                             original_class_name=name, original_annotation_json=raw,
                             original_granularity=granularity, normalized_class=meta.class_mapping.get(key),
                             source_dataset=meta.name, source_version=meta.source_version,
                             coord_space_uncertain=not image.exif_coord_confirmed)
    db.add(ann)
    normalized_size = (image.width, image.height)
    try:
        if fmt == "png_mask":
            mask = root / raw["path"]
            dest = Path("media", image.dataset_id, "masks", image.id + ".png")
            target = db.info["storage"] / dest
            target.parent.mkdir(exist_ok=True)
            shutil.copyfile(mask, target)
            raw["managed_path"] = dest.as_posix()
            with PILImage.open(mask) as pixels:
                pixels.load()
                if pixels.size != size and not (ann.coord_space_uncertain and pixels.size == normalized_size):
                    raise ValueError("Mask dimensions mismatch")
                if orientation != 1 and meta.exif_coords_pre_normalized is False:
                    # Keep the uploaded bytes even when the source was a temporary ZIP.
                    original = dest.with_suffix(".raw.png")
                    shutil.copyfile(mask, db.info["storage"] / original)
                    raw["original_path"] = original.as_posix()
                    pixels.getexif()[274] = orientation
                    save_pixels(ImageOps.exif_transpose(pixels), target, "PNG")
        elif ann.coord_space_uncertain:
            # Validate the entire annotation in one consistent coordinate space.
            try:
                geometry(fmt, raw, size, orientation)
            except ValueError:
                geometry(fmt, raw, normalized_size, 1)
        else:
            ann.normalized_annotation_json = geometry(fmt, raw, size, orientation)
    except (ValueError, TypeError, OSError, OverflowError) as exc:
        errors.append(f"{image.relative_path} ({fmt}): {exc}")


def import_folder(db, root, meta):
    root = root.resolve()
    storage = db.info["storage"]
    if not root.is_dir() or root.is_relative_to(storage / "media"):
        raise HTTPException(400, "Invalid source directory")
    files = sorted(p for p in root.rglob("*") if p.is_file()
                   and p.resolve().is_relative_to(root)
                   and not p.resolve().is_relative_to(storage / "media"))
    paths = [p for p in files if p.suffix.lower() in {".jpg", ".jpeg", ".png"}
             and "masks" not in [s.lower() for s in p.relative_to(root).parts[:-1]]]
    counts = Counter(p.stem.casefold() for p in paths)
    report = dict(errors=[], exact_duplicates=[], near_duplicates=[], image_count=0)
    index = coco_index(files, paths, root, report["errors"])
    dataset = Dataset(id=new_id(), name=meta.name, source_version=meta.source_version,
                      license=meta.license)
    existing = list(db.execute(select(Image.id, Image.sha256, Image.dhash).where(Image.deleted.is_(False))))
    db.add(dataset)
    db.flush()
    directory = Path("media", dataset.id)
    try:
        for path in paths:
            relative = path.relative_to(root).as_posix()
            try:
                with PILImage.open(path) as src:
                    raw_size = src.size
                    orientation = src.getexif().get(274, 1)
                    pixels = ImageOps.exif_transpose(src)
            except (OSError, ValueError, PILImage.DecompressionBombError) as exc:
                report["errors"].append(f"{relative}: {exc}")
                continue
            digest, dhash = hashes(path, pixels)
            labels = list(sources(path, root, index, counts[path.stem.casefold()] == 1))
            confirmed = not (orientation != 1 and labels and meta.exif_coords_pre_normalized is None)
            key = new_id()
            dest = directory / (key + path.suffix.lower())
            thumb = directory / "thumbs" / (key + ".jpg")
            if dest.suffix == ".png":
                save_pixels(pixels, storage / dest, "PNG")
            else:
                save_pixels(pixels.convert("RGB"), storage / dest, "JPEG")
            preview = pixels.convert("RGB")
            preview.thumbnail((320, 320))
            save_pixels(preview, storage / thumb, "JPEG")
            image = Image(id=key, dataset_id=dataset.id, relative_path=relative,
                          media_path=dest.as_posix(), thumbnail_path=thumb.as_posix(),
                          width=pixels.width, height=pixels.height, sha256=digest, dhash=dhash,
                          view=meta.default_view, dataset_split=meta.default_split,
                          annotation_status="draft" if confirmed else "needs_review",
                          exif_orientation=orientation, exif_coord_confirmed=confirmed)
            db.add(image)
            db.flush()
            for source in labels:
                normalized = meta.exif_coords_pre_normalized is True
                preserve(db, image, meta, source, root, pixels.size if normalized else raw_size,
                         1 if normalized else orientation, report["errors"])
            for other, sha, perceptual in existing:
                distance = (int(dhash, 16) ^ int(perceptual, 16)).bit_count()
                if sha == digest or distance <= 6:
                    group = "exact_duplicates" if sha == digest else "near_duplicates"
                    report[group].append(dict(image_id=key, other_image_id=other, distance=distance))
            existing.append((key, digest, dhash))
            report["image_count"] += 1
        if not report["image_count"]:
            raise HTTPException(400, report)
        dataset.import_report_json = report
        db.commit()
    except Exception:
        shutil.rmtree(storage / directory, ignore_errors=True)
        raise
    return dict(row(dataset), dataset_id=dataset.id)
