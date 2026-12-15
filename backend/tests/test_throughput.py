import time

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy.orm import Session

from app.main import create_app
from app.models.entities import InferenceJob, InferenceJobItem, ToothPrediction, ToothInstance
from app.services.per_image_exporter import preview
from app.models.entities import Image as StudioImage


def wait(client, url):
    for _ in range(600):
        job = client.get(url).json()
        if job["status"] not in ("queued", "running"):
            return job
        time.sleep(.03)
    raise AssertionError(job)


def test_large_batch_retry(client, source, monkeypatch):
    for i in range(25):
        Image.new("RGB", (100, 80), (i, 100, 255)).save(source / f"{i}.png")
    dataset = client.post("datasets/import/folder", json=dict(name="batch", folder_path=str(source))).json()["id"]
    ids = [i["id"] for i in client.get(f"datasets/{dataset}/images").json()["items"]]
    assert len(ids) == 26
    uri = "images/" + ids[0]
    client.post(uri + "/teeth", json=dict(confirmed_fdi=15, mapping_status="mapped")).raise_for_status()
    client.post("inference/" + uri, json=dict(use_mock=True)).raise_for_status()
    before = client.post(uri + "/confirm-ai-teeth").json()["teeth"]
    service = client.app.state.runner.service
    original = service.infer
    calls = []

    def flaky(key, options):
        calls.append(key)
        if key == ids[1] and calls.count(key) == 1:
            raise RuntimeError("temporary error")
        return original(key, options)

    monkeypatch.setattr(service, "infer", flaky)
    job = client.post(f"inference/datasets/{dataset}/batch", json=dict(use_mock=True, force_rerun=True)).json()
    url = "inference/jobs/" + job["job_id"]
    result = wait(client, url)
    assert result["completed"] == 25 and result["status"] == "failed"
    assert result["errors"] == [dict(image_id=ids[1], error="temporary error")]
    client.post(url + "/retry-failed").raise_for_status()
    result = wait(client, url)
    assert result["completed"] == 26 and result["status"] == "completed"
    assert calls == ids + [ids[1]]
    assert all(t in client.get(uri).json()["teeth"] for t in before)
    for key in ids:
        data = client.get("images/" + key).json()
        assert all(t["confidence"] == .95 and t["has_mask"] and t["bbox_x2"] > t["bbox_x1"]
                   for t in data["teeth"] if t["source_type"] == "ai")
        assert len(client.get(f"images/{key}/masks").json()["masks"]) >= 2


def test_crash_restart(settings, source):
    with TestClient(create_app(settings), base_url="http://test/api/v1/") as c:
        dataset = c.post("datasets/import/folder", json=dict(name="a", folder_path=str(source))).json()["id"]
        key = c.get(f"datasets/{dataset}/images").json()["items"][0]["id"]
    from app.core.database import make_engine
    engine = make_engine(settings)
    with Session(engine) as db, db.begin():
        db.add(InferenceJob(id="j", dataset_id=dataset, status="running", current_image_id=key,
                            use_mock=True, force_rerun=False))
        db.flush()
        db.add(InferenceJobItem(job_id="j", image_id=key, status="queued"))
    engine.dispose()
    with TestClient(create_app(settings), base_url="http://test/api/v1/") as c:
        job, = c.get("inference/jobs?dataset_id=" + dataset).json()
        assert job["status"] == "cancelled" and not job["current_image_id"]
        c.post("inference/jobs/j/resume").raise_for_status()
        assert wait(c, "inference/jobs/j")["completed"] == 1


def test_reject_restore_confirm(client, uri, settings):
    client.post("inference/" + uri, json=dict(use_mock=True)).raise_for_status()
    a, b = client.get(uri).json()["teeth"]
    path = "teeth/" + a["id"]
    client.patch(path, json=dict(review_status="rejected")).raise_for_status()
    assert len(client.get(uri + "/masks").json()["masks"]) == 1
    assert any(log["after_json"]["review_status"] == "rejected"
               for log in client.get(uri + "/audit-logs").json() if log["entity_id"] == a["id"])
    with Session(client.app.state.engine) as db:
        db.info["storage"] = settings.storage
        assert db.get(ToothPrediction, a["prediction_id"]).confidence == .95
        export = preview(db, db.get(StudioImage, a["image_id"]), include_unreviewed_ai=True, allow_mock=True)[0]
        assert [t["id"] for t in export.annotation_json["teeth"]] == [b["id"]]
        db.get(ToothInstance, b["id"]).predicted_fdi = None
        db.commit()
    manual = client.post(uri + "/teeth", json={}).json()
    assert not any(t["confirmed_fdi"] for t in client.post(uri + "/confirm-ai-teeth").json()["teeth"])
    client.patch(path, json=dict(review_status="unreviewed")).raise_for_status()
    assert len(client.get(uri + "/masks").json()["masks"]) == 2
    result = client.post(uri + "/confirm-ai-teeth").json()
    teeth = {t["id"]: t for t in result["teeth"]}
    assert teeth[a["id"]]["confirmed_fdi"] == a["predicted_fdi"]
    assert teeth[b["id"]]["review_status"] == "unreviewed"
    assert teeth[manual["id"]]["version"] == manual["version"]
    assert not result["lesions"]


def test_safe_fill(client, uri):
    statuses = ["positive", "uncertain", "unobservable", "negative", "unreviewed", None]
    ids = []
    for fdi, status in enumerate(statuses, 11):
        key = client.post(uri + "/teeth", json=dict(confirmed_fdi=fdi, mapping_status="mapped",
                          presence_status="present")).json()["id"]
        ids.append(key)
        if status:
            client.put(uri + "/tooth-findings", json=dict(tooth_instance_id=key,
                       lesion_type="caries", status=status)).raise_for_status()
    client.post("inference/" + uri, json=dict(use_mock=True)).raise_for_status()
    data = dict(lesion_type="caries", status="negative")
    assert client.post(uri + "/batch-findings", json=data).status_code == 422
    result = client.post(uri + "/batch-findings", json=dict(data, confirmed=True)).json()
    assert {l["tooth_instance_id"]: l["status"] for l in result["lesions"]} == dict(
        zip(ids, statuses[:4] + ["negative", "negative"]))
    client.patch(uri, json=dict(annotation_status="reviewed")).raise_for_status()
    assert not client.get(uri + "/export-label").json()["yolo_eligible_for_negative"]
