"""Explicit source disposition and image class review."""
from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"


def upgrade():
    with op.batch_alter_table("imported_annotations") as batch:
        batch.add_column(sa.Column("review_status", sa.String(24), nullable=False, server_default="pending"))
        batch.add_column(sa.Column("resolved_lesion_id", sa.String(36)))
        batch.create_check_constraint("source_status", "review_status IN ('pending','adopted','rejected')")
    # Conflicting historical decisions must be reviewed again.
    op.execute("""UPDATE image_class_reviews SET status='unreviewed'
        WHERE status NOT IN ('unreviewed','positive','negative','uncertain','unobservable')
        OR (image_id,class_name) IN (SELECT image_id,class_name FROM image_class_reviews
            GROUP BY image_id,class_name HAVING COUNT(DISTINCT status)>1)""")
    op.execute("""DELETE FROM image_class_reviews WHERE id NOT IN
        (SELECT MIN(id) FROM image_class_reviews GROUP BY image_id,class_name)""")
    with op.batch_alter_table("image_class_reviews") as batch:
        batch.create_unique_constraint("image_class", ["image_id", "class_name"])
        batch.create_check_constraint("class_status", "status IN ('unreviewed','positive','negative','uncertain','unobservable')")


def downgrade():
    with op.batch_alter_table("image_class_reviews") as batch:
        batch.drop_constraint("class_status", type_="check")
        batch.drop_constraint("image_class", type_="unique")
    with op.batch_alter_table("imported_annotations") as batch:
        batch.drop_constraint("source_status", type_="check")
        batch.drop_column("resolved_lesion_id")
        batch.drop_column("review_status")
