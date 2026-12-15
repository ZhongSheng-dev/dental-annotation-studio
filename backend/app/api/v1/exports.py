from pydantic import ValidationError
from fastapi import Query, APIRouter, HTTPException
from fastapi.responses import FileResponse
from . import DB
from ...models.entities import Dataset, Image, ExportJob
from ...schemas.export import Mode, ExportRequest, ExportResponse, Preview
from ...services.annotation_service import get
from ...services.per_image_exporter import build, preview, export_dataset

router = APIRouter()


def selection(mode, classes):
    try:
        return ExportRequest(export_mode=mode, target_classes=classes)
    except ValidationError as exc:
        raise HTTPException(422, exc.errors()[0]["msg"]) from exc


@router.get("/images/{image_id}/export-label")
def label(image_id: str, db: DB, export_mode: Mode = "annotation_backup",
          target_classes: list[str] | None = Query(None)) -> Preview:
    return preview(db, get(db, Image, image_id), export_mode, selection(export_mode, target_classes).target_classes)[0]


@router.get("/datasets/{dataset_id}/export/preview")
def dataset_preview(dataset_id: str, db: DB, export_mode: Mode = "annotation_backup",
          target_classes: list[str] | None = Query(None)):
    return build(db, None, get(db, Dataset, dataset_id), "preview", selection(export_mode, target_classes))


@router.post("/datasets/{dataset_id}/export/per-image")
def export(dataset_id: str, db: DB, data: ExportRequest = ExportRequest()) -> ExportResponse:
    return export_dataset(db, dataset_id, data)


@router.get("/exports/{export_id}/download")
def download(export_id: str, db: DB):
    job = get(db, ExportJob, export_id)
    if job.status != "completed" or not job.output_path:
        raise HTTPException(404, "Export unavailable")
    path = db.info["storage"]/job.output_path
    if not path.is_file():
        raise HTTPException(404, "Archive missing")
    return FileResponse(path, media_type="application/zip", filename=path.name)
