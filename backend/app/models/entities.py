from datetime import datetime, timezone
from sqlalchemy import (JSON, Boolean, CheckConstraint, Column, Float, ForeignKey,
                        Integer, String, UniqueConstraint, Index)
from .base import Base
from ..core.fdi_catalog import FDI_CATALOG


def ref(table, optional=False):
    return Column(String, ForeignKey(table + ".id"), nullable=optional)


def required(kind=String, default=None):
    return Column(kind, nullable=False, default=default)


def schema_version():
    return Column(String, nullable=False, default="1.0.0", server_default="1.0.0")


class Versioned:
    version = required(Integer, 1)
    deleted = required(Boolean, False)


class Box:
    bbox_x1 = Column(Float)
    bbox_y1 = Column(Float)
    bbox_x2 = Column(Float)
    bbox_y2 = Column(Float)


class SchemaMetadata(Base):
    __tablename__ = "schema_metadata"
    annotation_schema_version = schema_version()


class Dataset(Base):
    __tablename__ = "datasets"
    name = required()
    source_version = Column(String)
    license = Column(String)
    import_report_json = required(JSON, dict)


class Subject(Base):
    __tablename__ = "subjects"
    external_subject_key = Column(String, unique=True)
    assigned_split = Column(String)


class SubjectToothStatus(Base):
    __tablename__ = "subject_tooth_status"
    subject_id = ref("subjects")
    fdi = required(Integer)
    presence_status = required()
    __table_args__ = (UniqueConstraint("subject_id", "fdi"),)


class Image(Versioned, Base):
    __tablename__ = "images"
    dataset_id = ref("datasets")
    subject_id = ref("subjects", True)
    relative_path = required()
    media_path = required()
    thumbnail_path = required()
    width = required(Integer)
    height = required(Integer)
    sha256 = required()
    dhash = required()
    view = required(String, "unknown")
    dataset_split = required(String, "unassigned")
    annotation_status = required(String, "draft")
    annotation_schema_version = schema_version()
    annotation_version = required(Integer, 0)
    exif_coord_confirmed = required(Boolean, True)
    exif_orientation = required(Integer, 1)


class ImportedAnnotation(Base):
    review_status = Column(String(24), nullable=False, default="pending", server_default="pending")

    def __init__(self, **kwargs):
        # Column defaults apply at INSERT, after pre-flush review checks.
        kwargs.setdefault("review_status", "pending")
        super().__init__(**kwargs)

    resolved_lesion_id = Column(String(36))
    __table_args__ = (CheckConstraint("review_status IN ('pending','adopted','rejected')", name="source_status"),)
    __tablename__ = "imported_annotations"
    image_id = ref("images")
    source_format = required()
    original_class_id = Column(String)
    original_class_name = Column(String)
    original_annotation_json = required(JSON)
    original_granularity = required()
    normalized_class = Column(String)
    normalized_annotation_json = Column(JSON)
    source_dataset = required()
    source_version = Column(String)
    coord_space_uncertain = required(Boolean, False)


class InferenceRun(Base):
    __tablename__ = "inference_runs"
    image_id = ref("images")
    model_version = required()
    status = required()
    view = required(String, "unknown")
    is_mock = required(Boolean, False)
    adapter_name = Column(String)
    device = Column(String)
    precision = Column(String)
    elapsed_ms = Column(Integer)
    peak_vram_mb = Column(Float)
    created_at = required(String, lambda: datetime.now(timezone.utc).isoformat())
    parameters_json = Column(JSON)


class ToothPrediction(Box, Base):
    __tablename__ = "tooth_predictions"
    inference_run_id = ref("inference_runs")
    predicted_fdi = Column(Integer)
    confidence = Column(Float)
    mask_path = Column(String)
    offset_x = Column(Integer)
    offset_y = Column(Integer)
    mask_width = Column(Integer)
    mask_height = Column(Integer)


class ToothInstance(Versioned, Box, Base):
    __tablename__ = "tooth_instances"
    image_id = ref("images")
    prediction_id = ref("tooth_predictions", True)
    source_type = required(String, "manual")
    predicted_fdi = Column(Integer)
    review_status = required(String, "confirmed")
    is_from_mock = required(Boolean, False)
    confirmed_fdi = Column(Integer)
    mapping_status = required(String, "unknown")
    presence_status = required(String, "unknown")
    visibility_status = required(String, "unknown")
    geometry_type = required(String, "none")
    mask_path = Column(String)
    offset_x = Column(Integer)
    offset_y = Column(Integer)
    mask_width = Column(Integer)
    mask_height = Column(Integer)
    notes = Column(String)
    __table_args__ = (
        CheckConstraint("source_type IN ('manual','ai')"),
        CheckConstraint("review_status IN ('unreviewed','confirmed','corrected','rejected')"),
        CheckConstraint("(mapping_status='mapped' AND confirmed_fdi IS NOT NULL AND "
                        f"confirmed_fdi IN {tuple(FDI_CATALOG)}) OR "
                        "(mapping_status IN ('unknown','unmapped') AND confirmed_fdi IS NULL)"),
        CheckConstraint("presence_status IN ('present','missing','unknown')"),
        CheckConstraint("visibility_status IN ('visible','partially_visible','not_visible','unknown')"),
        CheckConstraint("geometry_type IN ('none','bbox','mask') AND "
                        "(source_type!='manual' OR geometry_type!='mask')"),
        CheckConstraint("geometry_type!='bbox' OR (bbox_x1 IS NOT NULL AND bbox_y1 IS NOT NULL "
                        "AND bbox_x2 IS NOT NULL AND bbox_y2 IS NOT NULL AND bbox_x1>=0 "
                        "AND bbox_y1>=0 AND bbox_x2>bbox_x1 AND bbox_y2>bbox_y1)"),
    )


class Lesion(Versioned, Box, Base):
    __tablename__ = "lesions"
    image_id = ref("images")
    tooth_instance_id = ref("tooth_instances", True)
    lesion_type = required()
    granularity = required()
    status = required()
    notes = Column(String)
    reviewer_id = Column(String)
    __table_args__ = (
        CheckConstraint("lesion_type IN ('caries','gingivitis','periodontitis','retained_root','other_visible_finding')"),
        CheckConstraint("granularity IN ('lesion','whole_tooth','gingival_region','tooth_level_only')"),
        CheckConstraint("status IN ('positive','negative','uncertain','unobservable','unreviewed')"),
        CheckConstraint("lesion_type NOT IN ('gingivitis','periodontitis') OR granularity!='whole_tooth'"),
    )


class LesionToothRelation(Base):
    __tablename__ = "lesion_tooth_relations"
    lesion_id = ref("lesions")
    tooth_instance_id = ref("tooth_instances")
    __table_args__ = (UniqueConstraint("lesion_id", "tooth_instance_id"),)


class ReviewSession(Base):
    __tablename__ = "review_sessions"
    image_id = ref("images")
    reviewer_id = required()


class Annotation(Versioned, Base):
    __tablename__ = "annotations"
    image_id = ref("images")
    review_session_id = ref("review_sessions", True)
    payload_json = required(JSON)


class ImageClassReview(Base):
    __table_args__ = (UniqueConstraint("image_id", "class_name", name="image_class"),
                      CheckConstraint("status IN ('unreviewed','positive','negative','uncertain','unobservable')", name="class_status"))
    __tablename__ = "image_class_reviews"
    image_id = ref("images")
    class_name = required()
    status = required()
    reviewer_id = Column(String)


class AnnotationReview(Base):
    __tablename__ = "annotation_reviews"
    annotation_id = ref("annotations")
    reviewer_id = required()
    status = required()


class PublishedRevision(Base):
    __tablename__ = "published_revisions"
    image_id = ref("images")
    version = required(Integer)
    snapshot_json = required(JSON)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    image_id = ref("images")
    entity_type = required()
    entity_id = required()
    action = required()
    before_json = Column(JSON)
    after_json = Column(JSON)
    reviewer_id = Column(String)
    version_before = Column(Integer)
    version_after = required(Integer)
    created_at = required(String, lambda: datetime.now(timezone.utc).isoformat())


class ExportJob(Base):
    __tablename__ = "export_jobs"
    dataset_id = ref("datasets")
    status = required()
    options_json = Column(JSON)
    output_path = Column(String)


class InferenceJob(Base):
    __tablename__ = "inference_jobs"
    dataset_id = ref("datasets", optional=True)
    status = required()
    use_mock = required(Boolean)
    force_rerun = required(Boolean)
    current_image_id = Column(String)


class InferenceJobItem(Base):
    __tablename__ = "inference_job_items"
    job_id = ref("inference_jobs")
    image_id = required()
    status = required()
    error = Column(String)
    __table_args__ = (UniqueConstraint("job_id", "image_id"),)


# Bound gallery summaries, per-image reads and cache checks to one image.
Index("ix_teeth_image", ToothInstance.image_id)
Index("ix_lesions_image", Lesion.image_id)
Index("ix_runs_image", InferenceRun.image_id)
Index("ix_predictions_run", ToothPrediction.inference_run_id)
