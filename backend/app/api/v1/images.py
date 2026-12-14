from fastapi import APIRouter
from fastapi.responses import FileResponse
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
