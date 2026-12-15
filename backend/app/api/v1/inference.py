from fastapi import APIRouter, Request, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from ...schemas.inference import BatchRequest, InferenceRequest, Job, RunResponse
from ...models.entities import Dataset, Image
from ...services.annotation_service import get

router = APIRouter(prefix="/inference")


@router.post("/images/{image_id}")
def infer(request: Request, image_id: str, data: InferenceRequest = InferenceRequest()) -> RunResponse:
    return request.app.state.runner.single(image_id, data)


@router.post("/datasets/{dataset_id}/batch")
def batch(request: Request, dataset_id: str, data: BatchRequest = BatchRequest()) -> Job:
    with Session(request.app.state.engine) as db:
        get(db, Dataset, dataset_id)
        ids = list(db.scalars(select(Image.id).filter_by(dataset_id=dataset_id, deleted=False)
                              .order_by(Image.relative_path)))
    if data.image_ids is not None:
        if set(data.image_ids).difference(ids):
            raise HTTPException(422, "Image outside dataset")
        ids = list(dict.fromkeys(data.image_ids))
    return request.app.state.runner.submit(ids, data, dataset_id)


@router.get("/jobs/{job_id}")
def job(request: Request, job_id: str) -> Job:
    return request.app.state.runner.snapshot(job_id)


@router.post("/jobs/{job_id}/cancel")
def cancel(request: Request, job_id: str) -> Job:
    return request.app.state.runner.snapshot(job_id, cancel=True)


@router.get("/jobs")
def recent(request: Request, dataset_id: str) -> list[Job]:
    return request.app.state.runner.recent(dataset_id)


@router.post("/jobs/{job_id}/resume")
def resume(request: Request, job_id: str) -> Job:
    return request.app.state.runner.restart(job_id)


@router.post("/jobs/{job_id}/retry-failed")
def retry(request: Request, job_id: str) -> Job:
    return request.app.state.runner.restart(job_id, retry=True)
