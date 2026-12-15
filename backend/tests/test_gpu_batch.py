import shutil
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.inference.real_adapter import RealSegmentAnyToothAdapter, WEIGHTS


def test_gpu_batch(tmp_path, monkeypatch):
    monkeypatch.setenv("YOLO_CONFIG_DIR", str(tmp_path))
    settings = Settings(data_dir=tmp_path/"storage")
    views = ("upper", "lower", "front", "left", "right")
    examples = settings.segmentanytooth_repo_dir/"examples"
    if not all((examples/f"{v}.jpg").exists() for v in views) or not all(
            (settings.segmentanytooth_weight_dir/f).exists() for f in WEIGHTS):
        pytest.skip("External SAT fixtures unavailable")
    torch = pytest.importorskip("torch")
    psutil = pytest.importorskip("psutil")
    if not torch.cuda.is_available():
        pytest.skip("CUDA unavailable")
    source = tmp_path/"input"
    source.mkdir()
    for i, view in enumerate(views*2):
        shutil.copyfile(examples/f"{view}.jpg", source/f"{i}-{view}.jpg")
    predict = RealSegmentAnyToothAdapter.predict_instances
    results = []

    def measured(self, image, view):
        torch.cuda.synchronize()
        start = time.perf_counter()
        result = predict(self, image, view)
        torch.cuda.synchronize()
        assert result.device == "cuda" and result.instances and not result.is_mock
        results.append(view)
        print(view, len(result.instances), "ms alloc reserved rss MiB",
              *(round(x, 2) for x in ((time.perf_counter()-start)*1000,
                torch.cuda.max_memory_allocated()/2**20, torch.cuda.max_memory_reserved()/2**20,
                psutil.Process().memory_info().rss/2**20)), flush=True)
        return result

    monkeypatch.setattr(RealSegmentAnyToothAdapter, "predict_instances", measured)
    with TestClient(create_app(settings), base_url="http://test/api/v1/") as c:
        dataset = c.post("datasets/import/folder", json=dict(name="SAT GPU", folder_path=str(source))).json()["id"]
        rows = c.get(f"datasets/{dataset}/images").json()["items"]
        assert len(rows) == 10
        for row in rows:
            view = Path(row["relative_path"]).stem.split("-")[1]
            c.patch("images/"+row["id"], json=dict(view=view)).raise_for_status()
        service = c.app.state.runner.service
        infer = service.infer
        calls = []

        def interrupted(key, options):
            calls.append(key)
            if len(calls) == 4:
                raise RuntimeError("injected failure")
            return infer(key, options)

        monkeypatch.setattr(service, "infer", interrupted)
        job = c.post(f"inference/datasets/{dataset}/batch", json=dict(force_rerun=True)).json()
        url = "inference/jobs/"+job["job_id"]

        def wait():
            for _ in range(2400):
                result = c.get(url).json()
                if result["status"] not in ("queued", "running") and not result["current_image_id"]:
                    print(result, flush=True)
                    return result
                time.sleep(.05)
            pytest.fail("timeout")

        for _ in range(1000):
            if calls:
                break
            time.sleep(.01)
        assert calls
        c.post(url+"/cancel").raise_for_status()
        assert wait()["remaining"] > 0
        c.post(url+"/resume").raise_for_status()
        assert wait()["completed"] == 9
        c.post(url+"/retry-failed").raise_for_status()
        assert wait()["completed"] == 10
        assert sorted(results) == sorted(views*2)
        print(settings.storage)
