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
        assert len(Base.metadata.tables) == 20
        assert set(inspect(conn).get_table_names()) == set(Base.metadata.tables) | {"alembic_version"}
        assert not compare_metadata(MigrationContext.configure(conn), Base.metadata)
        for c in (conn, other):
            assert c.exec_driver_sql("pragma foreign_keys").scalar() == 1
            assert c.exec_driver_sql("pragma journal_mode").scalar() == "wal"
            assert c.exec_driver_sql("pragma busy_timeout").scalar() == 5000
        assert conn.exec_driver_sql("select annotation_schema_version from schema_metadata").all() == [("1.0.0",)]
    engine.dispose()


def test_upgrade_with_links(settings):
    from alembic import command
    from alembic.config import Config
    from app.core.config import ROOT
    from app.models.entities import Dataset, Image
    import pytest
    from sqlalchemy.exc import IntegrityError

    engine = make_engine(settings)
    with engine.begin() as conn:
        config = Config(str(ROOT/"alembic.ini"))
        config.attributes["connection"] = conn
        command.upgrade(config, "0001")
        conn.execute(Dataset.__table__.insert().values(id="d",name="test"))
        conn.execute(Image.__table__.insert().values(id="i",dataset_id="d",relative_path="a.jpg",
                     media_path="a",thumbnail_path="b",width=1,height=1,sha256="a",dhash="b"))
        conn.exec_driver_sql("INSERT INTO tooth_instances (id,image_id,source_type,mapping_status,"
                             "presence_status,visibility_status,geometry_type,version,deleted) "
                             "VALUES ('t','i','manual','unknown','present','visible','none',1,0)")
        conn.exec_driver_sql("INSERT INTO lesions (id,image_id,tooth_instance_id,lesion_type,"
                             "granularity,status,version,deleted) "
                             "VALUES ('l','i','t','caries','tooth_level_only','positive',1,0)")
        conn.exec_driver_sql("INSERT INTO lesion_tooth_relations VALUES ('l','t','r')")
        command.upgrade(config, "0002")
        conn.exec_driver_sql("INSERT INTO image_class_reviews (id,image_id,class_name,status) "
                             "VALUES ('a','i','caries','positive'), ('b','i','caries','negative')")
        assert "inference_jobs" not in inspect(conn).get_table_names()
    migrate(engine)
    with engine.begin() as conn:
        assert conn.exec_driver_sql("SELECT version_num FROM alembic_version").scalar()=="0004"
        assert conn.exec_driver_sql("SELECT status FROM image_class_reviews").all()==[("unreviewed",)]
        config.attributes["connection"] = conn
        command.downgrade(config, "0003")
        assert "review_status" not in {c["name"] for c in inspect(conn).get_columns("imported_annotations")}
        command.upgrade(config, "head")
        assert conn.exec_driver_sql("PRAGMA foreign_key_check").all()==[]
        assert conn.exec_driver_sql("SELECT * FROM lesion_tooth_relations").all()==[("l","t","r")]
        with pytest.raises(IntegrityError):
            conn.exec_driver_sql("UPDATE tooth_instances SET geometry_type='mask'")
        with pytest.raises(IntegrityError):
            conn.exec_driver_sql("UPDATE lesions SET lesion_type='periodontitis',granularity='whole_tooth'")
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
