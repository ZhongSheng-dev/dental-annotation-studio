from concurrent.futures import ThreadPoolExecutor
import pytest

BOX = dict(bbox_x1=0, bbox_y1=1, bbox_x2=400, bbox_y2=200)
MISSING = dict(mapping_status="mapped", confirmed_fdi=16, presence_status="missing")


@pytest.mark.parametrize("data", [dict(mapping_status="mapped"), dict(confirmed_fdi=16),
    dict(mapping_status="mapped", confirmed_fdi=56), dict(geometry_type="mask"),
    dict(geometry_type="bbox"), dict(BOX, geometry_type="bbox", bbox_y2=201)])
def test_invalid_tooth(client, uri, data):
    assert client.post(uri + "/teeth", json=data).status_code == 422
    assert client.get(uri).json()["annotation_version"] == 0


def test_teeth(client, uri):
    first = client.post(uri + "/teeth", json=MISSING).json()
    assert first["geometry_type"] == "none"
    second = client.post(uri + "/teeth", json=dict(BOX, geometry_type="bbox",
                         confirmed_fdi=16, mapping_status="mapped")).json()
    assert client.get(uri).json()["duplicate_fdis"] == [16]
    url = "teeth/" + second["id"]
    edit = dict(expected_version=1, visibility_status="not_visible", reviewer_id="r")
    result = client.patch(url, json=edit).json()
    assert result["presence_status"] == "unknown" and result["version"] == 2
    assert client.patch(url, json=edit).status_code == 409
    assert client.delete(url).status_code == 200
    assert not client.get(uri).json()["duplicate_fdis"]
    logs = client.get(uri + "/audit-logs").json()
    assert len(logs) == 9
    change = next(l for l in logs if l["entity_id"] == second["id"] and l["action"] == "update")
    assert change["before_json"]["version"] == 1 and change["after_json"]["version"] == 2
    assert change["reviewer_id"] == "r"


def test_lesions(client, uri):
    data = dict(BOX, lesion_type="gingivitis")
    for bad in [dict(granularity="whole_tooth"), dict(bbox_x2=401), dict(bbox_y1=-1)]:
        assert client.post(uri + "/lesions", json=data | bad).status_code == 422
    lesion = client.post(uri + "/lesions", json=data).json()
    url = "lesions/" + lesion["id"]
    assert client.patch(url, json={"granularity": "whole_tooth"}).status_code == 422
    assert client.patch(url, json={"bbox_x1": 12}).json()["version"] == 2
    assert client.patch(url, json={"expected_version": 1}).status_code == 409
    assert client.delete(url).status_code == 200
    assert not client.get(uri).json()["lesions"]


def test_findings(client, uri):
    tooth = client.post(uri + "/teeth", json={}).json()
    for kind, status in [("caries", "positive"), ("gingivitis", "negative"), ("caries", "uncertain")]:
        response = client.put(uri + "/tooth-findings", json=dict(tooth_instance_id=tooth["id"],
                              lesion_type=kind, status=status, reviewer_id="r"))
        assert response.status_code == 200, response.text
    image = client.get(uri).json()
    findings = image["teeth"][0]["findings"]
    assert len(image["lesions"]) == 2 and findings["caries"]["version"] == 2
    assert findings["gingivitis"]["status"] == "negative"
    client.delete("teeth/" + tooth["id"])
    assert not client.get(uri).json()["lesions"]


def test_split_and_concurrent_update(client, uri):
    data = dict(external_subject_key="s", dataset_split="train", expected_version=1)
    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(lambda _: client.patch(uri, json=data), range(2)))
    assert sorted(r.status_code for r in responses) == [200, 409]
    assert client.patch(uri, json={"dataset_split": "val"}).status_code == 409
    image = client.get(uri).json()
    assert image["dataset_split"] == "train" and image["version"] == 2
    url = "datasets/" + image["dataset_id"] + "/images?split=train&status=draft&view=unknown&search=a."
    assert client.get(url).json()["total"] == 1


def test_generic_annotation_audit(client, uri):
    from sqlalchemy import select
    from sqlalchemy.orm import Session
    from app.models.entities import Annotation, AuditLog

    with Session(client.app.state.engine) as db:
        db.info["reviewer_id"] = "alice"
        obj = Annotation(image_id=uri.split("/")[-1], payload_json={"test": 1})
        db.add(obj)
        db.flush()
        obj.payload_json = {"test": 2}
        obj.version += 1
        db.flush()
        db.delete(obj)
        db.flush()
        logs = list(db.scalars(select(AuditLog).filter_by(entity_id=obj.id).order_by(AuditLog.created_at)))
        assert [log.action for log in logs] == ["create", "update", "delete"]
        assert logs[1].before_json["payload_json"] == {"test": 1}
        assert logs[1].after_json["payload_json"] == {"test": 2}
        assert all(log.reviewer_id == "alice" for log in logs)


def test_subject_link_and_foreign_tooth(client, uri, source):
    image = client.patch(uri, json=dict(external_subject_key="same", dataset_split="test")).json()
    dataset = client.post("datasets/import/folder", json=dict(name="copy", folder_path=str(source))).json()
    other = "images/" + client.get("datasets/" + dataset["id"] + "/images").json()["items"][0]["id"]
    assert client.patch(other, json=dict(subject_id=image["subject_id"], dataset_split="val")).status_code == 409
    assert client.patch(other, json=dict(external_subject_key="same")).json()["dataset_split"] == "test"
    tooth = client.post(uri + "/teeth", json={}).json()
    finding = dict(tooth_instance_id=tooth["id"], lesion_type="caries", status="positive")
    assert client.put(other + "/tooth-findings", json=finding).status_code == 422


@pytest.mark.parametrize("origin,allowed", [
    ("http://localhost:5173", True), ("https://127.0.0.1", True),
    ("https://localhost.example.org", False), ("http://127.0.0.10:5173", False),
    ("https://example.org", False),
])
def test_cors(client, origin, allowed):
    headers = {"Origin": origin}
    simple = client.get("health", headers=headers)
    preflight = client.options("health", headers=headers | {
        "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "content-type,x-reviewer",
    })
    assert preflight.status_code == (200 if allowed else 400)
    for response in (simple, preflight):
        assert response.headers.get("access-control-allow-origin") == (origin if allowed else None)
        assert "access-control-allow-credentials" not in response.headers


def test_child_edits_keep_metadata_version(client, uri):
    initial = client.get(uri).json()
    tooth = client.post(uri + "/teeth", json={}).json()
    tooth_url = "teeth/" + tooth["id"]
    assert client.patch(tooth_url, json={"notes": "test"}).json()["version"] == 2
    lesion = client.post(uri + "/lesions", json=dict(BOX, lesion_type="caries")).json()
    lesion_url = "lesions/" + lesion["id"]
    assert client.patch(lesion_url, json={"status": "negative"}).json()["version"] == 2
    finding = dict(tooth_instance_id=tooth["id"], lesion_type="caries", status="positive")
    assert client.put(uri + "/tooth-findings", json=finding).json()["version"] == 1
    assert client.put(uri + "/tooth-findings", json=finding).json()["version"] == 2
    assert client.delete(lesion_url).status_code == 200
    assert client.delete(tooth_url).status_code == 200
    current = client.get(uri).json()
    assert current["annotation_version"] == initial["annotation_version"] + 8
    assert current["version"] == initial["version"]
    edit = dict(expected_version=initial["version"], view="front")
    assert client.patch(uri, json=edit).json()["version"] == initial["version"] + 1
    assert client.patch(uri, json=edit).status_code == 409


def test_subject_reload_and_progress(client, uri):
    before = client.get(uri).json()
    assert before["external_subject_key"] is None and before["subject_assigned_split"] is None
    assert client.get("datasets").json()[0]["status_counts"]["draft"] == 1
    edit = dict(external_subject_key="subject-A", dataset_split="val", annotation_status="verified")
    assert client.patch(uri, json=edit).status_code == 200
    page = client.get("datasets/" + before["dataset_id"] + "/images").json()
    for image in (page["items"][0], client.get(uri).json()):
        assert image["external_subject_key"] == "subject-A"
        assert image["subject_assigned_split"] == "val"
    dataset, = client.get("datasets").json()
    assert dataset["image_count"] == 1
    assert dataset["status_counts"] == dict(draft=0, reviewed=0, verified=1, needs_review=0)


def test_region_links(client, uri):
    ids = [client.post(uri+"/teeth", json=dict(BOX, bbox_x1=x, bbox_x2=x+40,
           geometry_type="bbox", mapping_status="mapped", confirmed_fdi=fdi)).json()["id"]
           for x, fdi in [(0,11),(42,12)]]
    region = client.post(uri+"/lesions", json=dict(BOX, bbox_x2=40, lesion_type="gingivitis")).json()
    assert region["granularity"] == "gingival_region"
    assert region["suggested_tooth_ids"] == ids and region["tooth_instance_ids"] == []
    url = "lesions/"+region["id"]
    linked = client.patch(url, json=dict(tooth_instance_ids=ids)).json()
    assert linked["linked_fdis"] == [11,12] and linked["tooth_instance_id"] is None
    assert client.patch(url, json=dict(status="negative")).json()["tooth_instance_ids"] == ids
    assert client.delete("teeth/"+ids[0]).is_success
    assert client.get(uri).json()["lesions"][0]["tooth_instance_id"] == ids[1]
    assert client.patch(url, json=dict(tooth_instance_id=None)).json()["linked_fdis"] == []


def test_mask_matching():
    import numpy as np
    from app.services.spatial_matcher import metrics
    mask = np.zeros((10,10), dtype=np.uint8)
    mask[:, 7:] = 1
    assert metrics((10,10,15,15), (10,10,20,20), mask) == dict(
        overlap_ratio=0, center_hit=False, distance_px=2)
    assert metrics((16,10,18,15), (10,10,20,20), mask) == dict(
        overlap_ratio=.5, center_hit=True, distance_px=0)
