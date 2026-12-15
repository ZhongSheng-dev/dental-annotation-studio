import json
from pathlib import Path, PureWindowsPath
import shutil
from tempfile import TemporaryDirectory

from fastapi import HTTPException
from PIL import Image as PNG
from sqlalchemy import select

from ..models.base import new_id
from ..models.entities import Image, Dataset, ExportJob
from ..schemas.export import Preview, Manifest, ExportResponse
from .annotation_service import detail, get, COORDS
from .mask_codec import flatten_fdi

CLASSES = ("caries","gingivitis","periodontitis","retained_root")


def yolo_line(image, lesion):
    x,y,r,b = (lesion[key] for key in COORDS)
    w,h = image.width, image.height
    coords = ((x+r)/(2*w), (y+b)/(2*h), (r-x)/w, (b-y)/h)
    return str(CLASSES.index(lesion["lesion_type"])) + " " + " ".join(
        f"{value:.10f}" for value in coords)


def preview(db, image, include_whole_tooth=False, include_unreviewed_ai=False, allow_mock=False):
    stem = PureWindowsPath(image.relative_path)
    if stem.drive or stem.anchor or ".." in stem.parts or not stem.name:
        raise HTTPException(422, "Unsafe image path")
    stem = stem.with_suffix("").as_posix()
    data = detail(db, image)
    teeth = [t for t in data["teeth"] if (allow_mock or not t["is_from_mock"])
             and (t["review_status"] in ("confirmed","corrected") or
                  (include_unreviewed_ai and t["review_status"] == "unreviewed"))]
    fdis = {t["id"]: t["confirmed_fdi"] for t in teeth}
    lesions = []
    for lesion in data["lesions"]:
        ids = [k for k in lesion["tooth_instance_ids"] if k in fdis]
        if not ids and lesion["granularity"] == "tooth_level_only":
            continue
        link = ids[0] if len(ids) == 1 else None
        lesion.pop("suggested_teeth")
        lesion.pop("suggested_tooth_ids")
        lesions.append(dict(lesion, tooth_instance_id=link, confirmed_fdi=fdis.get(link),
                            tooth_instance_ids=ids, linked_fdis=[fdis[k] for k in ids if fdis[k]]))
    masks = [t for t in teeth if t["has_mask"] and not t["is_from_mock"]
             and t["confirmed_fdi"] and t["review_status"] in ("confirmed","corrected")
             and t["presence_status"] == "present"]
    regions = {"lesion","gingival_region"}
    if include_whole_tooth:
        regions.add("whole_tooth")
    lines = [yolo_line(image,l) for l in lesions if l["status"] == "positive"
             and l["lesion_type"] in CLASSES and l["granularity"] in regions]
    negative = (image.annotation_status in ("reviewed","verified")
                and all(t["review_status"] in ("confirmed", "corrected")
                        and all(t["findings"].get(k, {}).get("status") == "negative" for k in CLASSES)
                        for t in data["teeth"] if t["review_status"] != "rejected")
                and not any(l["status"] != "negative"
                            for l in data["lesions"])
                and not any(r["status"] != "negative" for r in data["class_reviews"]))
    annotation = {key:data[key] for key in (
        "id","relative_path","dataset_id","dataset_split","sha256","view","width","height",
        "annotation_version","annotation_schema_version","annotation_status","class_reviews")}
    missing_fdis = [t["confirmed_fdi"] for t in teeth
                    if t["presence_status"] == "missing" and t["confirmed_fdi"] is not None]
    annotation.update(image_id=image.id, teeth=teeth, lesions=lesions,
                      missing=missing_fdis, missing_fdis=missing_fdis)
    return Preview(image_id=image.id, stem=stem, yolo_filename=f"labels/{stem}.txt",
                   yolo_lines=lines, yolo_eligible_for_negative=negative,
                   json_filename=f"annotations/{stem}.json", annotation_json=annotation,
                   has_valid_mask=bool(masks)), masks


def write(root, name, value):
    path = root/name
    path.parent.mkdir(parents=True, exist_ok=True)
    if not isinstance(value,str):
        value = json.dumps(value, ensure_ascii=False, indent=2)
    path.write_text(value, encoding="utf8")


def build(db, root, dataset, key, options):
    manifest = Manifest(export_id=key, options=options, source=dict(
        dataset_id=dataset.id, name=dataset.name, license=dataset.license,
        source_version=dataset.source_version, model="SegmentAnyTooth (MIT, Khoa D. Nguyen 2025)",
        weights="SegmentAnyTooth Non-Commercial Use License"))
    write(root,"classes.txt","\n".join(CLASSES)+"\n")
    write(root,"data.yaml","nc: 4\nnames: "+json.dumps(CLASSES)+"\n")
    seen = set()
    images = db.scalars(select(Image).filter_by(dataset_id=dataset.id, deleted=False)
                        .order_by(Image.relative_path))
    for image in images:
        p, masks = preview(db, image, options.include_whole_tooth, allow_mock=options.allow_mock)
        if p.stem.casefold() in seen:
            raise HTTPException(409, f"Duplicate relative stem: {p.stem}")
        seen.add(p.stem.casefold())
        write(root,p.json_filename,p.annotation_json)
        item = dict(image_id=image.id, relative_path=image.relative_path,
                    annotation_status=image.annotation_status, json_filename=p.json_filename,
                    overlap_pixels=0, status="skipped")
        if p.yolo_lines or p.yolo_eligible_for_negative:
            write(root,p.yolo_filename,"".join(line+"\n" for line in p.yolo_lines))
            manifest.exported_yolo_files.append(p.yolo_filename)
            item.update(status="positive" if p.yolo_lines else "negative",
                        yolo_filename=p.yolo_filename)
        elif image.annotation_status not in ("reviewed","verified"):
            manifest.skipped_unreviewed_images.append(image.id)
        if masks and options.include_fdi_masks:
            pixels, count = flatten_fdi(masks, db.info["storage"],image.width,image.height)
            name = f"masks/{p.stem}_fdi.png"
            (root/name).parent.mkdir(parents=True, exist_ok=True)
            PNG.fromarray(pixels).save(root/name)
            manifest.overlap_pixels += count
            item.update(mask_filename=name, overlap_pixels=count)
        manifest.images.append(item)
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
