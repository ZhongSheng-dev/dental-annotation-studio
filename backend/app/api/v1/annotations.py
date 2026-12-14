from fastapi import APIRouter
from sqlalchemy import select
from . import DB
from ...models.entities import ToothInstance, Image, Lesion
from ...schemas.annotation import Tooth, LesionCreate, LesionPatch, Finding
from ...services.annotation_service import save, get, remove

router = APIRouter()


@router.post("/images/{image_id}/teeth")
def add_tooth(image_id: str, data: Tooth, db: DB):
    return save(db, get(db, Image, image_id), ToothInstance(), data)


@router.patch("/teeth/{tooth_id}")
def patch_tooth(tooth_id: str, data: Tooth, db: DB):
    tooth = get(db, ToothInstance, tooth_id)
    return save(db, get(db, Image, tooth.image_id), tooth, data)


@router.delete("/teeth/{tooth_id}")
def delete_tooth(tooth_id: str, db: DB, reviewer_id: str | None = None,
                 expected_version: int | None = None):
    return remove(db, get(db, ToothInstance, tooth_id), reviewer_id, expected_version)


@router.post("/images/{image_id}/lesions")
def add_lesion(image_id: str, data: LesionCreate, db: DB):
    return save(db, get(db, Image, image_id), Lesion(), data)


@router.patch("/lesions/{lesion_id}")
def patch_lesion(lesion_id: str, data: LesionPatch, db: DB):
    lesion = get(db, Lesion, lesion_id)
    return save(db, get(db, Image, lesion.image_id), lesion, data)


@router.delete("/lesions/{lesion_id}")
def delete_lesion(lesion_id: str, db: DB, reviewer_id: str | None = None,
                  expected_version: int | None = None):
    return remove(db, get(db, Lesion, lesion_id), reviewer_id, expected_version)


@router.put("/images/{image_id}/tooth-findings")
def finding(image_id: str, data: Finding, db: DB):
    image = get(db, Image, image_id)
    obj = db.scalar(select(Lesion).filter_by(image_id=image_id, deleted=False,
                    tooth_instance_id=data.tooth_instance_id, lesion_type=data.lesion_type,
                    granularity="tooth_level_only"))
    return save(db, image, obj or Lesion(), data)
