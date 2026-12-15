"""Clinical findings and immutable SegmentAnyTooth predictions."""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"

RUN = dict(view=(sa.String,"unknown"), is_mock=(sa.Boolean,"0"),
           created_at=(sa.String,""), adapter_name=(sa.String,None),
           device=(sa.String,None), precision=(sa.String,None),
           elapsed_ms=(sa.Integer,None), peak_vram_mb=(sa.Float,None))
CROP = dict.fromkeys(("offset_x","offset_y","mask_width","mask_height"), (sa.Integer,None))
TOOTH = dict(CROP, predicted_fdi=(sa.Integer,None), review_status=(sa.String,"confirmed"),
             is_from_mock=(sa.Boolean,"0"))


def change(table, fields, up, checks=(), remove=()):
    # Alembic normally discards unnamed SQLite checks on recreate.
    original = sa.Table(table, sa.MetaData(), autoload_with=op.get_bind())
    for constraint in list(original.constraints):
        if isinstance(constraint, sa.CheckConstraint) and str(constraint.sqltext).startswith(remove):
            original.constraints.remove(constraint)
    with op.batch_alter_table(table, recreate="always", copy_from=original) as batch:
        for name, (kind, default) in fields.items():
            if up:
                batch.add_column(sa.Column(name, kind, nullable=default is None, server_default=default))
            else:
                batch.drop_column(name)
        for name, expression in checks:
            batch.create_check_constraint(name, expression)


def migrate(up):
    # Stage descendants before replacing parents, keeping foreign_keys enabled.
    children = ("lesion_tooth_relations","lesions","tooth_instances","tooth_predictions")
    for table in children:
        op.execute(f"CREATE TEMP TABLE saved_{table} AS SELECT * FROM {table}")
        op.execute(f"DELETE FROM {table}")
    change("inference_runs", RUN, up)
    change("tooth_predictions", CROP, up)
    change("tooth_instances", TOOTH, up, [
        ("ck_source", "source_type IN ('manual','ai')"),
        ("ck_review", "review_status IN ('unreviewed','confirmed','corrected','rejected')")
    ] if up else [], ("source_type", "review_status"))
    kinds = "'caries','gingivitis','other_visible_finding'"
    excluded = "'gingivitis'"
    if up:
        kinds += ",'periodontitis','retained_root'"
        excluded += ",'periodontitis'"
    change("lesions", {}, up, [
        ("ck_kind", f"lesion_type IN ({kinds})"),
        ("ck_region", f"lesion_type NOT IN ({excluded}) OR granularity!='whole_tooth'")
    ], ("lesion_type",))
    for table in reversed(children):
        fields = CROP if table == "tooth_predictions" else TOOTH if table == "tooth_instances" else {}
        columns = ",".join(c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)
                           if c["name"] not in fields)
        op.execute(f"INSERT INTO {table} ({columns}) SELECT {columns} FROM saved_{table}")
        op.execute(f"DROP TABLE saved_{table}")
    if up:
        op.execute("UPDATE tooth_instances SET review_status='unreviewed', predicted_fdi="
                   "(SELECT predicted_fdi FROM tooth_predictions WHERE id=prediction_id) "
                   "WHERE source_type='ai' AND confirmed_fdi IS NULL")


def upgrade():
    migrate(True)


def downgrade():
    migrate(False)
