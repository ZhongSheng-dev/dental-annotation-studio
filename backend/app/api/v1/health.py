from fastapi import APIRouter, Request
from sqlalchemy import select
from importlib.util import find_spec
from ...schemas.inference import InferenceStatus
from ...services.inference.real_adapter import WEIGHTS
from . import DB
from ...models.entities import SchemaMetadata

router = APIRouter()


@router.get("/system/inference-status")
def inference_status(request: Request) -> InferenceStatus:
    state = request.app.state
    root = state.settings.segmentanytooth_weight_dir
    missing = [name for name in WEIGHTS if not (root/name).is_file()]
    try:
        import torch
        cuda = torch.cuda.is_available()
        available = all(find_spec(name) for name in
                        ("torchvision","timm","ultralytics","segment_anything_hq"))
    except (ImportError, OSError):
        cuda = available = False
    ready = available and not missing
    return InferenceStatus(real_adapter_available=ready,
                           weights_ready=not missing, missing_weights=missing,
                           cuda_available=cuda, gpu_name=torch.cuda.get_device_name() if cuda else None,
                           default_mode="real" if ready else "mock", active_job_id=state.runner.active_job_id)


@router.get("/health")
def health(request: Request, db: DB):
    path = request.app.state.settings.segmentanytooth_weight_dir
    version = db.scalar(select(SchemaMetadata.annotation_schema_version))
    return dict(status="ok", database="ok", annotation_schema_version=version,
                host_policy="localhost-only", weights_dir_exists=path.is_dir(),
                segmentanytooth_weights_found=sorted(
                    p.relative_to(path).as_posix() for p in path.rglob("*")
                    if p.is_file() and p.suffix.lower() in {".pt", ".pth", ".ckpt", ".onnx", ".safetensors"}))
