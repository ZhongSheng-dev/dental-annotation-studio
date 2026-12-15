from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from . import DB
from ...models.entities import Image, ExportJob
from ...schemas.export import ExportRequest, ExportResponse, Preview
from ...services.annotation_service import get
from ...services.per_image_exporter import preview, export_dataset

router = APIRouter()


@router.get("/images/{image_id}/export-label")
def label(image_id: str, db: DB, include_whole_tooth: bool = False,
          include_unreviewed_ai: bool = False) -> Preview:
    return preview(db, get(db, Image, image_id), include_whole_tooth, include_unreviewed_ai)[0]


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
