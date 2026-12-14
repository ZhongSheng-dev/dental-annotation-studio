from typing import Literal
from pydantic import Field
from .common import Input, View, Split, Edit


class Metadata(Input):
    name: str = Field(min_length=1)
    source_version: str | None = None
    license: str | None = None
    default_view: View = "unknown"
    default_split: Split = "unassigned"
    class_mapping: dict[str, str] = {}
    granularity_mapping: dict[str, str] = {}
    exif_coords_pre_normalized: bool | None = None


class Folder(Metadata):
    folder_path: str


class ImagePatch(Edit):
    view: View | None = None
    dataset_split: Split | None = None
    subject_id: str | None = None
    external_subject_key: str | None = Field(None, min_length=1)
    annotation_status: Literal["draft", "reviewed", "verified", "needs_review"] | None = None
