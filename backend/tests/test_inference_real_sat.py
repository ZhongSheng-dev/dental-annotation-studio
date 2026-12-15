from types import SimpleNamespace

import cv2
import numpy as np
import pytest
from fastapi import HTTPException
from app.core.config import Settings
from app.services.inference.real_adapter import RealSegmentAnyToothAdapter, WEIGHTS, detections


def test_real(tmp_path, monkeypatch):
    monkeypatch.setenv("YOLO_CONFIG_DIR", str(tmp_path))
    settings = Settings(data_dir=tmp_path)
    adapter = RealSegmentAnyToothAdapter(settings)
    with pytest.raises(HTTPException) as error:
        adapter.predict_instances(None, "unknown")
    assert error.value.status_code == 422
    examples = settings.segmentanytooth_repo_dir / "examples"
    if not (examples/"upper.jpg").exists() or not all(
            (adapter.root/f).exists() for f in WEIGHTS):
        pytest.skip("External SAT fixtures unavailable")
    for view in ("upper","lower","front","left","right"):
        path = examples / (view+".jpg")
        if not path.exists():
            continue
        image = cv2.imread(str(path))
        result = adapter.predict_instances(image, view)
        print(view, result.device, len(result.instances), [i.predicted_fdi for i in result.instances],
              result.peak_vram_mb, flush=True)
        assert result.instances and not result.is_mock
        assert result.peak_vram_mb is None or result.peak_vram_mb < 8188
        for item in result.instances:
            assert item.mask.shape == image.shape[:2] and item.mask.dtype == np.uint8
            assert item.mask.max() == 1


def test_asymmetric_left(settings, monkeypatch):
    torch = pytest.importorskip("torch")
    adapter = RealSegmentAnyToothAdapter(settings, "cpu")
    settings.segmentanytooth_weight_dir.mkdir()
    for f in WEIGHTS:
        (adapter.root/f).touch()
    image = np.zeros((10,30,3), np.uint8)
    image[0,0,0] = 255

    def detect(bgr, view):
        assert view == "right" and bgr[0,-1,0] == 255
        return SimpleNamespace(boxes=SimpleNamespace(xyxy=torch.tensor([[2,1,7,6]]),
                               cls=torch.tensor([0]), conf=torch.tensor([.5])))

    def segment(rgb, boxes, size):
        assert rgb[0,0,2] == 255 and tuple(boxes[0]) == (23,1,28,6)
        mask = np.zeros((10,30),np.uint8)
        mask[2,24] = 1
        return [mask]

    monkeypatch.setattr(adapter,"_detect",detect)
    monkeypatch.setattr(adapter,"_segment",segment)
    tooth, = adapter.predict_instances(image,"left").instances
    assert tooth.predicted_fdi == 28 and tooth.mask[2,24]


def test_detection_shapes_and_order():
    torch = pytest.importorskip("torch")
    boxes = SimpleNamespace(xyxy=torch.empty((0, 4)), cls=torch.empty(0), conf=torch.empty(0))
    result = SimpleNamespace(boxes=boxes, names=["up11", "up12"])
    assert detections(result, 30, False) == []
    boxes.xyxy = torch.tensor([[1, 2, 3, 4], [5, 6, 7, 8]])
    boxes.cls = torch.tensor([1, 0])
    boxes.conf = torch.tensor([.25, .75])
    assert detections(result, 30, False) == [
        (11, .75, (5, 6, 7, 8)), (12, .25, (1, 2, 3, 4))]


def test_retry(settings, monkeypatch):
    torch = pytest.importorskip("torch")
    adapter = RealSegmentAnyToothAdapter(settings, fp16=True)
    attempts = []

    def segment(rgb, boxes, size):
        attempts.append((size, adapter.fp16))
        if size > 1:
            raise torch.cuda.OutOfMemoryError()
        if adapter.fp16:
            raise FloatingPointError()
        return []

    monkeypatch.setattr(adapter, "_segment", segment)
    assert adapter._retry(None, None) == []
    assert attempts == [(4, True), (2, True), (1, True), (1, False)]


def test_real_api_export(tmp_path, monkeypatch):
    from io import BytesIO
    from shutil import copyfile
    from zipfile import ZipFile
    from fastapi.testclient import TestClient
    from app.main import create_app

    monkeypatch.setenv("YOLO_CONFIG_DIR", str(tmp_path))
    settings = Settings(data_dir=tmp_path/"storage")
    upper = settings.segmentanytooth_repo_dir/"examples"/"upper.jpg"
    if not upper.exists() or not all((settings.segmentanytooth_weight_dir/f).exists()
                                     for f in WEIGHTS):
        pytest.skip("External SAT fixtures unavailable")
    source = tmp_path/"source"
    source.mkdir()
    copyfile(upper, source/"upper.jpg")
    with TestClient(create_app(settings), base_url="http://testserver/api/v1/") as client:
        dataset = client.post("datasets/import/folder", json=dict(
            name="SAT", folder_path=str(source), default_view="upper")).json()
        url = "datasets/"+dataset["id"]
        image = client.get(url+"/images").json()["items"][0]
        uri = "images/"+image["id"]
        response = client.post("inference/"+uri, json={})
        response.raise_for_status()
        assert not response.json()["is_mock"]
        assert client.post("inference/"+uri, json={}).json()["cached"]
        assert not client.get(uri+"/export-label").json()["has_valid_mask"]
        tooth = client.get(uri).json()["teeth"][0]
        fdi = tooth["predicted_fdi"]
        client.patch("teeth/"+tooth["id"], json=dict(
            mapping_status="mapped", confirmed_fdi=fdi)).raise_for_status()
        assert client.get(uri+"/export-label").json()["has_valid_mask"]
        job = client.post(url+"/export/per-image", json={}).json()
        content = client.get("exports/"+job["export_id"]+"/download").content
        with ZipFile(BytesIO(content)) as archive:
            mask = cv2.imdecode(np.frombuffer(archive.read("masks/upper_fdi.png"), np.uint8), 0)
            assert mask.shape == (image["height"], image["width"])
            assert set(np.unique(mask)) == {0, fdi}
        confirmed = next(t for t in client.get(uri).json()["teeth"] if t["id"] == tooth["id"])
        for _ in range(3):
            client.post("inference/"+uri, json=dict(force_rerun=True)).raise_for_status()
            assert confirmed in client.get(uri).json()["teeth"]
        with client.app.state.engine.connect() as conn:
            assert conn.exec_driver_sql("pragma journal_mode").scalar() == "wal"
            assert conn.exec_driver_sql("pragma integrity_check").all() == [("ok",)]
            assert not conn.exec_driver_sql("pragma foreign_key_check").all()
