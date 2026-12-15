import time
from threading import Event
from app.services.inference.mock_adapter import MockToothSegmentationAdapter


def test_protection(client,uri):
    url = "inference/"+uri
    assert client.post(url,json={}).status_code==422
    client.patch(uri,json={"view":"upper"})
    assert client.post(url,json={}).status_code==503
    manual = client.post(uri+"/teeth",json={}).json()
    options = {"use_mock":True}
    first = client.post(url,json=options).json()
    assert first["is_mock"] and not first["cached"]
    assert first["inference_run"]["adapter_name"]=="mock_segmentanytooth"
    assert client.post(url,json=options).json()==dict(first,cached=True)
    teeth = [t for t in client.get(uri).json()["teeth"] if t["source_type"]=="ai"]
    for i,t in enumerate(teeth):
        assert t["review_status"]=="unreviewed" and t["confirmed_fdi"] is None
        assert t["has_mask"] and t["is_from_mock"] and t["confidence"]
        edit = dict(mapping_status="mapped",confirmed_fdi=48 if i else t["predicted_fdi"])
        result = client.patch("teeth/"+t["id"],json=edit).json()
        assert result["review_status"]==("corrected" if i else "confirmed")
    for _ in range(2):
        assert not client.post(url,json=dict(options,force_rerun=True)).json()["cached"]
    active = client.get(uri).json()["teeth"]
    assert len(active)==5
    assert {manual["id"],*(t["id"] for t in teeth)} <= {t["id"] for t in active}
    assert client.get("system/inference-status").json()["weights_ready"] is False


def test_batch(client,uri,monkeypatch):
    dataset = client.get(uri).json()["dataset_id"]
    url = f"inference/datasets/{dataset}/batch"
    started, release = Event(), Event()
    original = MockToothSegmentationAdapter.predict_instances

    def pause(*args):
        started.set()
        assert release.wait(10)
        return original(*args)

    monkeypatch.setattr(MockToothSegmentationAdapter,"predict_instances",pause)

    def submit():
        return "inference/jobs/"+client.post(url,json={"use_mock":True}).json()["job_id"]

    job = submit()
    try:
        assert started.wait(5)
        assert client.get(job).json()["current_image_id"] == uri.split("/")[-1]
        client.post(uri+"/teeth",json={}).raise_for_status()
        assert client.post(submit()+"/cancel").json()["status"] == "cancelled"
    finally:
        release.set()
    for field in ("completed","skipped"):
        for _ in range(100):
            data = client.get(job).json()
            if data["status"]=="completed":
                break
            time.sleep(.02)
        assert data[field]==data["total"]==1 and data["failed_count"]==0
        if field=="completed":
            job = submit()


def test_cache_tracks_only_latest_completed_run(client, uri, monkeypatch):
    from app.services.inference.real_adapter import RealSegmentAnyToothAdapter
    from app.services.inference.base import InferenceResult

    def empty_real(self, pixels, view):
        return InferenceResult(False, "test", "1", "cpu", "fp32", 1, None, [])

    monkeypatch.setattr(RealSegmentAnyToothAdapter, "predict_instances", empty_real)
    seen = set()
    for view, mock in [("upper", True), ("lower", True), ("upper", True),
                       ("upper", False), ("upper", True), ("upper", False)]:
        client.patch(uri, json={"view": view}).raise_for_status()
        options = {"use_mock": mock}
        run = client.post("inference/" + uri, json=options).json()
        assert not run["cached"] and run["inference_run_id"] not in seen
        seen.add(run["inference_run_id"])
        teeth = client.get(uri).json()["teeth"]
        assert {t["prediction_id"] for t in teeth} == {p["id"] for p in run["instances"]}
        assert bool(teeth) == mock
        assert client.post("inference/" + uri, json=options).json() == dict(run, cached=True)


def test_status_mode(client, settings, monkeypatch):
    from app.api.v1 import health
    from types import SimpleNamespace
    import sys

    monkeypatch.setitem(sys.modules, "torch", SimpleNamespace(
        cuda=SimpleNamespace(is_available=lambda: False)))
    monkeypatch.setattr(health, "find_spec", lambda name: True)
    url = "system/inference-status"
    assert client.get(url).json()["default_mode"] == "mock"
    root = settings.segmentanytooth_weight_dir
    root.mkdir()
    for name in health.WEIGHTS:
        (root / name).touch()
    assert client.get(url).json()["default_mode"] == "real"
    monkeypatch.setattr(health, "find_spec", lambda name: False)
    assert client.get(url).json()["default_mode"] == "mock"


def test_lifespan_cancels_running_and_queued_batches(settings, monkeypatch):
    from fastapi.testclient import TestClient
    from types import SimpleNamespace
    from app.main import create_app
    from app.schemas.inference import BatchRequest

    started, release = Event(), Event()
    processed = []

    def infer(key, options):
        processed.append(key)
        started.set()
        assert release.wait(10)
        return SimpleNamespace(cached=False)

    with TestClient(create_app(settings)) as client:
        runner = client.app.state.runner
        monkeypatch.setattr(runner.service, "infer", infer)
        shutdown = runner.worker.shutdown

        def finish_image(**kwargs):
            release.set()
            shutdown(**kwargs)

        monkeypatch.setattr(runner.worker, "shutdown", finish_image)
        running = runner.submit(["first", "second"], BatchRequest())
        assert started.wait(5)
        queued = runner.submit(["third"], BatchRequest())
    assert processed == ["first"]
    assert runner.snapshot(running.job_id).status == "cancelled"
    assert runner.snapshot(queued.job_id).status == "cancelled"
    assert runner.active_job_id is None
