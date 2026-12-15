from fastapi import APIRouter, HTTPException
from ...core.fdi_catalog import FDI_CATALOG
from ...models.entities import Lesion
from ...schemas.annotation import ClassReview, Kind, BatchFinding, LesionCreate, LesionPatch
from ...services.annotation_service import bump, save, resolve_source, review_class
from fastapi.responses import FileResponse
from sqlalchemy import select
from ...models.entities import ToothInstance
from ...schemas.inference import Point, Hits, Masks
from ...services import mask_codec
from . import DB
from ...models.entities import Image, AuditLog
from ...schemas.dataset import ImagePatch
from ...services.annotation_service import get, detail, children, update_image

router = APIRouter(prefix="/images/{image_id}")


@router.get("")
def image(image_id: str, db: DB):
    return detail(db, get(db, Image, image_id))


@router.patch("")
def patch(image_id: str, data: ImagePatch, db: DB):
    return update_image(db, get(db, Image, image_id), data)


@router.get("/file")
def file(image_id: str, db: DB):
    return FileResponse(db.info["storage"] / get(db, Image, image_id).media_path)


@router.get("/thumbnail")
def thumbnail(image_id: str, db: DB):
    return FileResponse(db.info["storage"] / get(db, Image, image_id).thumbnail_path,
                        media_type="image/jpeg")


@router.get("/audit-logs")
def logs(image_id: str, db: DB):
    return children(db, AuditLog, get(db, Image, image_id))


def active(image_id):
    return select(ToothInstance).filter_by(image_id=image_id, deleted=False).where(
        ToothInstance.review_status != "rejected")


@router.get("/masks")
def masks(image_id: str, db: DB) -> Masks:
    image = get(db, Image, image_id)
    items = []
    for t in db.scalars(active(image_id).filter_by(geometry_type="mask")):
        mask = mask_codec.load_mask(db.info["storage"]/t.mask_path)
        items.append(dict(mask_codec.identity(t), offset_x=t.offset_x, offset_y=t.offset_y,
                          width=t.mask_width, height=t.mask_height, rle=mask_codec.encode_rle(mask)))
    return Masks(image_id=image_id, width=image.width, height=image.height, masks=items)


@router.post("/hit-test")
def hit_test(image_id: str, data: Point, db: DB) -> Hits:
    get(db, Image, image_id)
    hits = mask_codec.hit_test(db.scalars(active(image_id)), db.info["storage"], data.x, data.y)
    return Hits(image_id=image_id, hits=hits)


def review_image(db, image_id, expected):
    image = get(db, Image, image_id)
    if expected is not None and expected != image.annotation_version:
        raise HTTPException(409, "Annotations changed, reload before applying")
    return image


@router.post("/confirm-ai-teeth")
def confirm_ai(image_id: str, db: DB, expected_version: int | None = None):
    image = review_image(db, image_id, expected_version)
    changed = False
    for tooth in db.scalars(active(image_id).filter_by(
            source_type="ai", review_status="unreviewed", confirmed_fdi=None)):
        if tooth.predicted_fdi in FDI_CATALOG:
            tooth.confirmed_fdi = tooth.predicted_fdi
            tooth.mapping_status = "mapped"
            tooth.review_status = "confirmed"
            tooth.version += 1
            changed = True
    if changed:
        bump(db, image, None)
    return detail(db, image)


@router.post("/batch-findings")
def batch_findings(image_id: str, data: BatchFinding, db: DB):
    image = review_image(db, image_id, data.expected_version)
    current = detail(db, image)
    protected = {key for lesion in current["lesions"]
                 if lesion["lesion_type"] == data.lesion_type and lesion["status"] != "unreviewed"
                 for key in lesion["tooth_instance_ids"]}
    for tooth in current["teeth"]:
        if (tooth["id"] in protected or not tooth["confirmed_fdi"]
                or tooth["review_status"] not in ("confirmed", "corrected")
                or tooth["presence_status"] != "present"):
            continue
        finding = tooth["findings"].get(data.lesion_type)
        if finding:
            if finding["status"] == "unreviewed":
                save(db, image, get(db, Lesion, finding["id"]),
                     LesionPatch(status=data.status, reviewer_id=data.reviewer_id))
        else:
            save(db, image, Lesion(), LesionCreate(tooth_instance_id=tooth["id"],
                 lesion_type=data.lesion_type, granularity="tooth_level_only",
                 status=data.status, reviewer_id=data.reviewer_id))
    return detail(db, image)


@router.post("/imported-annotations/{imported_id}/adopt")
def adopt(image_id: str, imported_id: str, db: DB):
    return resolve_source(db, get(db, Image, image_id), imported_id, True)


@router.post("/imported-annotations/{imported_id}/reject")
def reject(image_id: str, imported_id: str, db: DB):
    return resolve_source(db, get(db, Image, image_id), imported_id, False)


@router.put("/class-reviews/{class_name}")
def class_review(image_id: str, class_name: Kind, data: ClassReview, db: DB):
    return review_class(db, get(db, Image, image_id), class_name, data)
