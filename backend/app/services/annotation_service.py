from collections import Counter
from fastapi import HTTPException
from sqlalchemy import select
from ..models.entities import (Image, ToothInstance, Lesion, Subject,
                               ImportedAnnotation, ImageClassReview, InferenceRun, ToothPrediction)
from ..schemas.common import valid_box
from ..core.fdi_catalog import FDI_CATALOG

COORDS = ("bbox_x1", "bbox_y1", "bbox_x2", "bbox_y2")


def row(obj):
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns}


def get(db, model, key):
    obj = db.get(model, key)
    if not obj or getattr(obj, "deleted", False):
        raise HTTPException(404, model.__tablename__ + " not found")
    return obj


def check(obj, expected):
    if expected is not None and obj.version != expected:
        raise HTTPException(409, {"current_version": obj.version})


def bump(db, image, reviewer):
    db.info["reviewer_id"] = reviewer
    image.annotation_version += 1
    db.flush()


def update_image(db, image, edit):
    check(image, edit.expected_version)
    data = edit.changes()
    key = data.pop("external_subject_key", None)
    if key:
        subject = db.scalar(select(Subject).filter_by(external_subject_key=key))
        if "subject_id" in data and (not subject or subject.id != data["subject_id"]):
            raise HTTPException(409, "Subject identifiers disagree")
        if not subject:
            subject = Subject(external_subject_key=key)
            db.add(subject)
            db.flush()
        data["subject_id"] = subject.id
    for field, value in data.items():
        if value is None and field != "subject_id":
            raise HTTPException(422, field)
        setattr(image, field, value)
    if image.subject_id is not None:
        with db.no_autoflush:
            subject = get(db, Subject, image.subject_id)
        if subject.assigned_split and subject.assigned_split != "unassigned":
            if image.dataset_split == "unassigned" and "dataset_split" not in data:
                image.dataset_split = subject.assigned_split
            if image.dataset_split != subject.assigned_split:
                raise HTTPException(409, "Subject already assigned to " + subject.assigned_split)
        elif image.dataset_split != "unassigned":
            subject.assigned_split = image.dataset_split
    image.version += 1
    bump(db, image, edit.reviewer_id)
    return detail(db, image)


def validate(db, image, obj):
    if isinstance(obj, ToothInstance):
        if (obj.mapping_status == "mapped" and obj.confirmed_fdi not in FDI_CATALOG
                or obj.mapping_status != "mapped" and obj.confirmed_fdi is not None):
            raise HTTPException(422, "Invalid FDI mapping")
        if obj.geometry_type == "none":
            for name in COORDS:
                setattr(obj, name, None)
            return
    else:
        if not all((obj.lesion_type, obj.granularity, obj.status)):
            raise HTTPException(422, "Missing lesion fields")
        if obj.lesion_type in ("gingivitis", "periodontitis") and obj.granularity == "whole_tooth":
            raise HTTPException(422, f"{obj.lesion_type} cannot use whole_tooth")
        if obj.tooth_instance_id is not None:
            tooth = get(db, ToothInstance, obj.tooth_instance_id)
            if tooth.image_id != image.id:
                raise HTTPException(422, "Tooth belongs to another image")
        if obj.granularity == "tooth_level_only":
            if not obj.tooth_instance_id or any(getattr(obj, k) is not None for k in COORDS):
                raise HTTPException(422, "Finding requires a tooth and no box")
            other = db.scalar(select(Lesion).filter_by(
                tooth_instance_id=obj.tooth_instance_id, lesion_type=obj.lesion_type,
                granularity=obj.granularity, deleted=False).where(Lesion.id != obj.id))
            if other:
                raise HTTPException(409, "Finding already exists")
            return
    if not valid_box([getattr(obj, k) for k in COORDS], image.width, image.height):
        raise HTTPException(422, "Invalid bounding box")


def save(db, image, obj, edit):
    if obj.id:
        check(obj, edit.expected_version)
        data = edit.changes()
        obj.version += 1
    else:
        data = edit.model_dump(exclude={"reviewer_id", "expected_version"})
        obj.image_id = image.id
    if isinstance(obj, Lesion) and edit.reviewer_id is not None:
        obj.reviewer_id = edit.reviewer_id
    if isinstance(obj, ToothInstance):
        source = obj.source_type if obj.id else "manual"
        if data.get("source_type", source) != source:
            raise HTTPException(422, "Inference owns AI provenance")
        if source == "manual" and data.get("geometry_type") == "mask":
            raise HTTPException(422, "Manual masks unsupported")
        if source == "ai":
            if any(k in data and data[k] != getattr(obj, k) for k in (*COORDS, "geometry_type")):
                raise HTTPException(422, "Prediction geometry is immutable")
            if "confirmed_fdi" in data and data["confirmed_fdi"] is not None:
                data.setdefault("review_status", "confirmed" if data["confirmed_fdi"] ==
                                obj.predicted_fdi else "corrected")
    for name, value in data.items():
        setattr(obj, name, value)
    with db.no_autoflush:
        validate(db, image, obj)
    db.add(obj)
    bump(db, image, edit.reviewer_id)
    return row(obj)


def remove(db, obj, reviewer, expected):
    check(obj, expected)
    image = get(db, Image, obj.image_id)
    if isinstance(obj, ToothInstance):
        for lesion in db.scalars(select(Lesion).filter_by(tooth_instance_id=obj.id, deleted=False)):
            if lesion.granularity == "tooth_level_only":
                lesion.deleted = True
            else:
                lesion.tooth_instance_id = None
            lesion.version += 1
    obj.deleted = True
    obj.version += 1
    bump(db, image, reviewer)
    return row(obj)


def children(db, model, image, **filters):
    return [row(x) for x in db.scalars(select(model).filter_by(image_id=image.id, **filters))]


def summary(db, image):
    counts = Counter(db.scalars(select(ToothInstance.confirmed_fdi).filter_by(
        image_id=image.id, deleted=False)))
    subject = db.get(Subject, image.subject_id) if image.subject_id else None
    return dict(row(image),
                external_subject_key=subject.external_subject_key if subject else None,
                subject_assigned_split=subject.assigned_split if subject else None,
                duplicate_fdis=sorted(k for k, n in counts.items() if k and n > 1))


def detail(db, image):
    teeth = children(db, ToothInstance, image, deleted=False)
    lesions = children(db, Lesion, image, deleted=False)
    run = db.scalar(select(InferenceRun).filter_by(image_id=image.id)
                    .order_by(InferenceRun.created_at.desc()).limit(1))
    scores = dict(db.execute(select(ToothPrediction.id, ToothPrediction.confidence)
                  .join(InferenceRun).filter(InferenceRun.image_id == image.id)).all())
    for tooth in teeth:
        tooth.update(confidence=scores.get(tooth["prediction_id"]),
                     has_mask=bool(tooth["mask_path"] and tooth["geometry_type"] == "mask"))
        entry = FDI_CATALOG.get(tooth["confirmed_fdi"], {})
        tooth.update(fdi_zh_tw=entry.get("zh_tw"), fdi_en=entry.get("en"),
                     findings={l["lesion_type"]: l for l in lesions
                               if l["tooth_instance_id"] == tooth["id"]
                               and l["granularity"] == "tooth_level_only"})
    return dict(summary(db, image), teeth=teeth, lesions=lesions,
                inference_run=row(run) if run else None,
                imported_annotations=children(db, ImportedAnnotation, image),
                class_reviews=children(db, ImageClassReview, image))
