from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect
from fastapi.testclient import TestClient
from app.core.database import make_engine, migrate
from app.main import create_app
from app.models import Base


def test_fresh_migration(settings):
    engine = make_engine(settings)
    migrate(engine)
    migrate(engine)
    with engine.connect() as conn, engine.connect() as other:
        assert len(Base.metadata.tables) == 18
        assert set(inspect(conn).get_table_names()) == set(Base.metadata.tables) | {"alembic_version"}
        assert not compare_metadata(MigrationContext.configure(conn), Base.metadata)
        for c in (conn, other):
            assert c.exec_driver_sql("pragma foreign_keys").scalar() == 1
            assert c.exec_driver_sql("pragma journal_mode").scalar() == "wal"
            assert c.exec_driver_sql("pragma busy_timeout").scalar() == 5000
        assert conn.exec_driver_sql("select annotation_schema_version from schema_metadata").all() == [("1.0.0",)]
    engine.dispose()


def test_restart(settings, source):
    with TestClient(create_app(settings)) as c:
        assert c.get("/api/v1/health").json()["host_policy"] == "localhost-only"
        dataset = c.post("/api/v1/datasets/import/folder",
                         json=dict(name="restart", folder_path=str(source))).json()
        image = c.get("/api/v1/datasets/" + dataset["id"] + "/images").json()["items"][0]
        url = "/api/v1/images/" + image["id"]
        tooth = c.post(url + "/teeth", json={}).json()
    with TestClient(create_app(settings)) as c:
        assert c.get(url).json()["teeth"][0]["id"] == tooth["id"]
        assert c.get(url + "/file").headers["content-type"] == "image/jpeg"
