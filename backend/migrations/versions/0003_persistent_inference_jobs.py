"""Persist batch options and per-image outcomes."""
from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"


def upgrade():
    op.create_index("ix_teeth_image", "tooth_instances", ["image_id"])
    op.create_index("ix_lesions_image", "lesions", ["image_id"])
    op.create_index("ix_runs_image", "inference_runs", ["image_id"])
    op.create_index("ix_predictions_run", "tooth_predictions", ["inference_run_id"])
    op.create_table("inference_jobs",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("dataset_id", sa.String, sa.ForeignKey("datasets.id")),
        sa.Column("status", sa.String, nullable=False),
        sa.Column("use_mock", sa.Boolean, nullable=False),
        sa.Column("force_rerun", sa.Boolean, nullable=False),
        sa.Column("current_image_id", sa.String))
    op.create_table("inference_job_items",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("job_id", sa.String, sa.ForeignKey("inference_jobs.id"), nullable=False),
        sa.Column("image_id", sa.String, nullable=False),
        sa.Column("status", sa.String, nullable=False),
        sa.Column("error", sa.String),
        sa.UniqueConstraint("job_id", "image_id"))


def downgrade():
    for name in ("ix_teeth_image", "ix_lesions_image", "ix_runs_image", "ix_predictions_run"):
        op.drop_index(name)
    op.drop_table("inference_job_items")
    op.drop_table("inference_jobs")
