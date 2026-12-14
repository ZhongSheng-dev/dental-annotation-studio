from fastapi import APIRouter, Request
from sqlalchemy import select
from . import DB
from ...models.entities import SchemaMetadata

router = APIRouter()


@router.get("/health")
def health(request: Request, db: DB):
    path = request.app.state.settings.segmentanytooth_weight_dir
    version = db.scalar(select(SchemaMetadata.annotation_schema_version))
    return dict(status="ok", database="ok", annotation_schema_version=version,
                host_policy="localhost-only", weights_dir_exists=path.is_dir(),
                segmentanytooth_weights_found=sorted(
                    p.relative_to(path).as_posix() for p in path.rglob("*")
                    if p.is_file() and p.suffix.lower() in {".pt", ".pth", ".ckpt", ".onnx", ".safetensors"}))
