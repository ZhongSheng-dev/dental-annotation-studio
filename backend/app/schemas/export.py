from pydantic import BaseModel
from .common import Input


class ExportRequest(Input):
    include_whole_tooth: bool = False
    include_fdi_masks: bool = True
    allow_mock: bool = False


class Preview(BaseModel):
    image_id: str
    stem: str
    yolo_filename: str
    yolo_lines: list[str]
    yolo_eligible_for_negative: bool
    json_filename: str
    annotation_json: dict
    has_valid_mask: bool


class Manifest(BaseModel):
    export_id: str
    source: dict
    options: ExportRequest
    images: list[dict] = []
    exported_yolo_files: list[str] = []
    skipped_unreviewed_images: list[str] = []
    overlap_pixels: int = 0


class ExportResponse(BaseModel):
    export_id: str
    status: str
    summary: dict
    download_url: str
