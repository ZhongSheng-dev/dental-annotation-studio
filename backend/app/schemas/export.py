from typing import Literal
from pydantic import BaseModel, model_validator
from .common import Input


Mode = Literal["annotation_backup", "yolo_caries", "yolo_gingivitis", "yolo_combined",
               "yolo_periodontitis", "yolo_composite", "yolo_custom"]
Target = Literal["caries", "gingivitis", "periodontitis", "retained_root"]


class ExportRequest(Input):
    export_mode: Mode = "annotation_backup"
    include_whole_tooth: bool = False
    include_fdi_masks: bool = True
    allow_mock: bool = False
    target_classes: list[Target] | None = None

    @model_validator(mode="after")
    def validate_selection(self):
        selected = self.target_classes
        if self.export_mode == "yolo_custom":
            if not selected or len(set(selected)) != len(selected):
                raise ValueError("Select one or more distinct classes")
        elif selected is not None:
            raise ValueError("target_classes requires yolo_custom")
        return self


class Decision(BaseModel):
    export_mode: Mode
    eligible: bool
    status: str
    skip_reasons: list[dict[str, str]]


class Preview(Decision):
    image_id: str
    stem: str
    yolo_filename: str
    yolo_lines: list[str]
    yolo_eligible_for_negative: bool
    json_filename: str
    annotation_json: dict
    has_valid_mask: bool


class Manifest(BaseModel):
    export_mode: Mode
    classes: list[str]
    target_classes: list[str] = []
    class_id_map: dict[str, int] = {}
    split_counts: dict[str, int] = {}
    box_counts: dict[str, int] = {}
    split_box_counts: dict[str, dict[str, int]] = {}
    co_occurrence_summary: dict[str, int] = {}
    training_readiness: dict = {}
    exported_positive: int = 0
    exported_negative: int = 0
    skipped: int = 0
    skip_reason_counts: dict[str, int] = {}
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
