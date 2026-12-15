from typing import Literal
from .common import Edit

Kind = Literal["caries", "gingivitis", "periodontitis", "retained_root", "other_visible_finding"]
Status = Literal["positive", "negative", "uncertain", "unobservable", "unreviewed"]
Granularity = Literal["lesion", "whole_tooth", "gingival_region", "tooth_level_only"]


class Box(Edit):
    bbox_x1: float | None = None
    bbox_y1: float | None = None
    bbox_x2: float | None = None
    bbox_y2: float | None = None
    notes: str | None = None


class Tooth(Box):
    source_type: Literal["manual", "ai"] = "manual"
    review_status: Literal["unreviewed", "confirmed", "corrected", "rejected"] = "confirmed"
    confirmed_fdi: int | None = None
    mapping_status: Literal["mapped", "unknown", "unmapped"] = "unknown"
    presence_status: Literal["present", "missing", "unknown"] = "unknown"
    visibility_status: Literal["visible", "partially_visible", "not_visible", "unknown"] = "unknown"
    geometry_type: Literal["bbox", "none", "mask"] = "none"


class LesionPatch(Box):
    tooth_instance_ids: list[str] | None = None
    lesion_type: Kind | None = None
    granularity: Granularity | None = None
    status: Status | None = None
    tooth_instance_id: str | None = None


class LesionCreate(LesionPatch):
    lesion_type: Kind
    granularity: Granularity = "lesion"
    status: Status = "positive"


class Finding(Edit):
    tooth_instance_id: str
    lesion_type: Kind
    status: Status
    granularity: Literal["tooth_level_only"] = "tooth_level_only"
    notes: str | None = None


class BatchFinding(Edit):
    confirmed: Literal[True]
    lesion_type: Kind
    status: Literal["negative", "positive", "uncertain", "unobservable"]


class ClassReview(Edit):
    status: Status
