import pytest
from fastapi.testclient import TestClient
from PIL import Image
from app.main import create_app
from app.core.config import Settings


@pytest.fixture
def settings(tmp_path):
    return Settings(data_dir=tmp_path / "storage", segmentanytooth_weight_dir=tmp_path / "weights")


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings), base_url="http://testserver/api/v1/") as client:
        yield client


@pytest.fixture
def source(tmp_path):
    folder = tmp_path / "input"
    folder.mkdir()
    Image.new("RGB", (400, 200), "red").save(folder / "a.jpg")
    return folder


@pytest.fixture
def uri(client, source):
    result = client.post("datasets/import/folder", json={"name": "A", "folder_path": str(source)})
    assert result.status_code == 200, result.text
    items = client.get("datasets/" + result.json()["id"] + "/images").json()["items"]
    return "images/" + items[0]["id"]
