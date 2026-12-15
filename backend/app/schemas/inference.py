from typing import Literal
from pydantic import BaseModel, FiniteFloat
from .common import Input


class InferenceRequest(Input):
    use_mock: bool = False
    force_rerun: bool = False
    device: Literal["cpu","cuda"] | None = None


class BatchRequest(Input):
    image_ids: list[str] | None = None
    use_mock: bool = False
    force_rerun: bool = False


class RunResponse(BaseModel):
    image_id: str
    inference_run_id: str
    cached: bool
    is_mock: bool
    status: str
    inference_run: dict
    instances: list[dict]


class Job(BaseModel):
    job_id: str
    status: Literal["queued","running","completed","failed","cancelled"] = "queued"
    total: int
    completed: int = 0
    cached: int = 0
    remaining: int = 0
    skipped: int = 0
    failed_count: int = 0
    current_image_id: str | None = None
    errors: list[dict] = []
    is_mock: bool


class InferenceStatus(BaseModel):
    real_adapter_available: bool
    weights_ready: bool
    missing_weights: list[str]
    cuda_available: bool
    gpu_name: str | None
    default_mode: Literal["real","mock"]
    active_job_id: str | None


class Point(Input):
    x: FiniteFloat
    y: FiniteFloat


class Identity(BaseModel):
    tooth_instance_id: str
    predicted_fdi: int | None
    confirmed_fdi: int | None
    review_status: str
    is_from_mock: bool


class Hit(Identity):
    hit_source: Literal["mask","bbox"]
    area: float


class Hits(BaseModel):
    image_id: str
    hits: list[Hit]


class Mask(Identity):
    offset_x: int
    offset_y: int
    width: int
    height: int
    rle: list[int]


class Masks(BaseModel):
    image_id: str
    width: int
    height: int
    masks: list[Mask]
