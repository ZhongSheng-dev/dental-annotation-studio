import json
import shutil
from zipfile import ZipFile

import pytest
from PIL import Image as PILImage
from sqlalchemy.orm import Session
from app.models.entities import Image, Subject


@pytest.mark.parametrize("action", ["adopt", "reject"])
def test_source(client,tmp_path,settings,action):
    folder=tmp_path/"upper"
    folder.mkdir()
    upper = settings.segmentanytooth_repo_dir / "examples" / "upper.jpg"
    if upper.is_file():
        shutil.copyfile(upper, folder/"upper.jpg")
    else:
        PILImage.new("RGB", (400, 200), "red").save(folder/"upper.jpg")
    (folder/"upper.txt").write_text("0 0.5 0.5 0.2 0.2")
    d=client.post("datasets/import/folder",json=dict(name="upper",folder_path=str(folder),class_mapping={"0":"caries"})).json()["id"]
    url=f"datasets/{d}"
    uri="images/"+client.get(url+"/images").json()["items"][0]["id"]
    client.patch(uri,json=dict(dataset_split="train")).raise_for_status()
    client.patch(uri,json=dict(annotation_status="reviewed")).raise_for_status()
    data=client.get(uri).json()
    assert data["imported_annotations"][0]["normalized_class"]=="caries" and not data["class_reviews"]
    def check(mode, status, ids=()):
        params = dict(export_mode=mode)
        preview = client.get(uri+"/export-label",params=params).json()
        summary = client.get(url+"/export/preview",params=params).json()
        key = client.post(url+"/export/per-image",json=params).json()["export_id"]
        with ZipFile(settings.storage/"exports"/(key+".zip")) as z:
            manifest = json.loads(z.read("export_manifest.json"))
            assert manifest["images"] == summary["images"]
            item, = manifest["images"]
            assert item["status"] == preview["status"] == status
            assert item["skip_reasons"] == preview["skip_reasons"]
            if status == "backup":
                backup = json.loads(z.read("annotations/upper.json"))
                current = client.get(uri).json()
                for k in ("imported_annotations","lesions","class_reviews"):
                    assert backup[k] == current[k]
                assert not any(p.startswith(("labels/","images/")) for p in z.namelist())
                return
            classes = mode[5:].split() if mode != "yolo_combined" else ["caries","gingivitis"]
            assert z.read("classes.txt").decode().splitlines() == classes
            assert f"nc: {len(classes)}\nnames: {json.dumps(classes)}" in z.read("data.yaml").decode().replace("\r","")
            path = "labels/train/upper.txt"
            assert ("images/train/upper.jpg" in z.namelist()) == (status != "skipped")
            if status == "skipped":
                assert path not in z.namelist() and not preview["yolo_lines"]
                return manifest["skip_reason_counts"]
            assert manifest["exported_"+status] == 1
            assert [int(l.split()[0]) for l in z.read(path).splitlines()] == list(ids)
            if not ids:
                assert z.getinfo(path).file_size == 0

    car, ging, both = "yolo_caries", "yolo_gingivitis", "yolo_combined"
    for mode in (car,both):
        assert "unresolved_source_annotation:caries" in check(mode,"skipped")
    check("annotation_backup","backup")
    ann, = data["imported_annotations"]
    updated = client.post(uri+"/imported-annotations/"+ann["id"]+"/"+action).json()
    source, = updated["imported_annotations"]
    positive = action == "adopt"
    if positive:
        assert source["resolved_lesion_id"] == updated["lesions"][0]["id"]
    assert source["review_status"] == ("adopted" if positive else "rejected")
    assert not updated["class_reviews"]
    check("annotation_backup","backup")
    for mode in (car,both):
        assert "class_unreviewed:caries" in check(mode,"skipped")

    def review(kind,status):
        client.put(uri+"/class-reviews/"+kind,json=dict(status=status)).raise_for_status()

    review("caries","positive" if positive else "negative")
    status, ids = ("positive",[0]) if positive else ("negative",[])
    check(car,status,ids)
    for mode in (ging,both):
        assert "class_unreviewed:gingivitis" in check(mode,"skipped")
    review("gingivitis","negative")
    check(both,status,ids)
    review("gingivitis","positive")
    assert "missing_lesion_box:gingivitis" in check(both,"skipped")
    box = dict(bbox_x1=5,bbox_y1=5,bbox_x2=25,bbox_y2=25)
    client.post(uri+"/lesions",json=dict(box,lesion_type="gingivitis")).raise_for_status()
    check(ging,"positive",[0])
    check(both,"positive",ids+[1])
    client.post(uri+"/lesions",json=dict(box,lesion_type="caries",granularity="whole_tooth")).raise_for_status()
    assert "whole_tooth_excluded:caries" in check(car,"skipped")
    assert {"imported_annotations","image_class_reviews"} <= {r["entity_type"] for r in client.get(uri+"/audit-logs").json()}


@pytest.mark.parametrize("guard", ["sha256", "subject", "assignment", "stem", "split"])
def test_dataset_guards(client, source, guard):
    shutil.copyfile(source/"a.jpg", source/"b.jpg")
    dataset = client.post("datasets/import/folder", json=dict(
        name="guards", folder_path=str(source))).json()["id"]
    with Session(client.app.state.engine) as db:
        a, b = db.query(Image).filter_by(dataset_id=dataset).order_by(Image.relative_path)
        a.dataset_split, b.dataset_split = "train", "val"
        if guard != "sha256":
            b.sha256 = "different"
        if guard == "stem":
            b.relative_path = "A.png"
        elif guard == "split":
            b.dataset_split = "unknown"
        elif guard in ("subject", "assignment"):
            subject = Subject(assigned_split="train" if guard == "assignment" else None)
            db.add(subject)
            db.flush()
            a.subject_id = b.subject_id = subject.id
            if guard == "assignment":
                a.subject_id = None
        db.commit()
    url = f"datasets/{dataset}/export/"
    params = dict(export_mode="yolo_combined")
    expected = 422 if guard == "split" else 409
    assert client.get(url+"preview", params=params).status_code == expected
    assert client.post(url+"per-image", json=params).status_code == expected


def test_exclusions(client, uri):
    def reasons():
        result = client.get(uri+"/export-label?export_mode=yolo_caries").json()
        assert not result["eligible"] and not result["yolo_lines"]
        return {r["code"] for r in result["skip_reasons"]}

    assert "unassigned_split" in reasons()
    client.patch(uri, json=dict(dataset_split="train", annotation_status="needs_review")).raise_for_status()
    for status in ("uncertain", "unobservable", "unreviewed"):
        client.put(uri+"/class-reviews/caries", json=dict(status=status)).raise_for_status()
        assert {"needs_review", "class_"+status+":caries"} <= reasons()
    client.put(uri+"/class-reviews/caries", json=dict(status="negative")).raise_for_status()
    client.post(uri+"/lesions", json=dict(lesion_type="caries", status="uncertain",
                bbox_x1=10, bbox_y1=10, bbox_x2=20, bbox_y2=20)).raise_for_status()
    assert {"unresolved_lesion_status:caries", "conflicting_positive_for_negative:caries"} <= reasons()
    client.post("inference/"+uri, json=dict(use_mock=True)).raise_for_status()
    assert "mock_data_not_allowed" in reasons()
