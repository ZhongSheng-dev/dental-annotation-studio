from fastapi import APIRouter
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
    return select(ToothInstance).filter_by(image_id=image_id, deleted=False)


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
