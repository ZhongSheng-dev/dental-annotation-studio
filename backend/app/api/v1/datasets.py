from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, BadZipFile
from fastapi import APIRouter, Form, UploadFile, HTTPException, Query
from sqlalchemy import select, func
from pydantic import ValidationError
from . import DB
from ...core.atomic_io import extract
from ...models.entities import Dataset, Image
from ...schemas.dataset import Folder, Metadata
from ...services.annotation_service import get, row, summary
from ...services.dataset_importer import import_folder

router = APIRouter(prefix="/datasets")


@router.get("")
def datasets(db: DB):
    progress = {
        d.id: dict(row(d), image_count=0,
                   status_counts=dict(draft=0, reviewed=0, verified=0, needs_review=0))
        for d in db.scalars(select(Dataset))
    }
    counts = (select(Image.dataset_id, Image.annotation_status, func.count())
              .where(Image.deleted.is_(False))
              .group_by(Image.dataset_id, Image.annotation_status))
    for dataset_id, status, count in db.execute(counts):
        progress[dataset_id]["status_counts"][status] = count
        progress[dataset_id]["image_count"] += count
    return list(progress.values())


@router.post("/import/folder")
def folder(data: Folder, db: DB):
    return import_folder(db, Path(data.folder_path), data)


@router.post("/import/zip")
def upload(file: UploadFile, db: DB, metadata: str = Form(...)):
    try:
        meta = Metadata.model_validate_json(metadata)
    except ValidationError as exc:
        raise HTTPException(422, str(exc)) from exc
    with TemporaryDirectory() as tmp:
        try:
            with ZipFile(file.file) as archive:
                extract(archive, Path(tmp))
        except (BadZipFile, OSError, RuntimeError, ValueError) as exc:
            raise HTTPException(400, "Invalid ZIP") from exc
        return import_folder(db, Path(tmp), meta)


@router.get("/{dataset_id}/import-report")
def report(dataset_id: str, db: DB):
    return get(db, Dataset, dataset_id).import_report_json


@router.get("/{dataset_id}/images")
def images(dataset_id: str, db: DB, search: str = "", view: str | None = None,
           split: str | None = None, status: str | None = None,
           limit: int = Query(100, ge=1, le=1000), offset: int = Query(0, ge=0)):
    get(db, Dataset, dataset_id)
    query = select(Image).filter_by(dataset_id=dataset_id, deleted=False)
    if search:
        query = query.where(Image.relative_path.icontains(search, autoescape=True))
    for field, value in [(Image.view, view), (Image.dataset_split, split),
                         (Image.annotation_status, status)]:
        if value:
            query = query.where(field == value)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    page = query.order_by(Image.relative_path).limit(limit).offset(offset)
    return dict(total=total, items=[summary(db, i) for i in db.scalars(page)])
