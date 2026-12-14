from alembic import command
from alembic.config import Config
from fastapi import Request
from sqlalchemy import create_engine, event, URL, select
from sqlalchemy.orm import Session
from .config import ROOT
from ..models.entities import Annotation, Image, ToothInstance, Lesion, AuditLog


@event.listens_for(Session, "before_flush")
def capture_changes(db, context, instances):
    changes = []
    for obj in db.new | db.dirty | db.deleted:
        if not isinstance(obj, (Annotation, Image, ToothInstance, Lesion)):
            continue
        before = None
        if obj not in db.new:
            if obj not in db.deleted and not db.is_modified(obj):
                continue
            table = obj.__table__
            before = dict(db.connection().execute(
                select(table).where(table.c.id == obj.id)).mappings().one())
        changes.append((obj, before, obj in db.deleted))
    db.info["audit_changes"] = changes


@event.listens_for(Session, "after_flush")
def record_changes(db, context):
    # Use the current transaction so a failed edit also rolls back its audit.
    for obj, before, removed in db.info.pop("audit_changes", []):
        after = None if removed else {c.name: getattr(obj, c.name) for c in obj.__table__.columns}
        action = "delete" if removed or obj.deleted else "update" if before else "create"
        db.connection().execute(AuditLog.__table__.insert().values(
            image_id=obj.id if isinstance(obj, Image) else obj.image_id,
            entity_type=obj.__tablename__, entity_id=obj.id, action=action,
            before_json=before, after_json=after, reviewer_id=db.info.get("reviewer_id"),
            version_before=before["version"] if before else None, version_after=obj.version))



def make_engine(settings, url=None):
    if not url:
        settings.storage.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url or URL.create("sqlite", database=str(settings.storage / "studio.sqlite3")),
                           connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def configure(conn, _):
        conn.execute("PRAGMA busy_timeout=5000")
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA journal_mode=WAL").fetchone()

    return engine


def migrate(engine):
    config = Config(str(ROOT / "alembic.ini"))
    with engine.begin() as conn:
        config.attributes["connection"] = conn
        command.upgrade(config, "head")


def session(request: Request):
    with Session(request.app.state.engine, expire_on_commit=False) as db:
        db.info["storage"] = request.app.state.settings.storage
        # Acquire the SQLite writer lock before reading any version or subject.
        mode = "BEGIN" if request.method == "GET" else "BEGIN IMMEDIATE"
        db.connection().exec_driver_sql(mode)
        yield db
        db.commit()
