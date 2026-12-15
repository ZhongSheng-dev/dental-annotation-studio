from pathlib import Path
from io import BytesIO
import json
from zipfile import ZipFile
import numpy as np
from PIL import Image
from sqlalchemy.orm import Session
from app.models.entities import ToothInstance
from app.services.mask_codec import save_mask

BOX = dict(bbox_x1=50,bbox_y1=20,bbox_x2=250,bbox_y2=120)


def archive(client,uri,**options):
    dataset = client.get(uri).json()["dataset_id"]
    response = client.post(f"datasets/{dataset}/export/per-image",json=options)
    response.raise_for_status()
    return ZipFile(BytesIO(client.get("exports/"+response.json()["export_id"]+"/download").content))


def test_clinical_export(client,uri):
    for kind in ("caries","gingivitis","periodontitis","retained_root","other_visible_finding"):
        data = dict(BOX,lesion_type=kind)
        if kind in ("gingivitis","periodontitis"):
            assert client.post(uri+"/lesions",json=dict(data,granularity="whole_tooth")).status_code==422
        client.post(uri+"/lesions",json=data).raise_for_status()
    client.post(uri+"/teeth",json=dict(confirmed_fdi=36,mapping_status="mapped",
                                      presence_status="missing")).raise_for_status()
    client.post("inference/"+uri,json={"use_mock":True}).raise_for_status()
    ai = next(t for t in client.get(uri).json()["teeth"] if t["is_from_mock"])
    client.patch("teeth/"+ai["id"],json=dict(confirmed_fdi=11,mapping_status="mapped")).raise_for_status()
    with archive(client,uri) as z:
        assert "masks/a_fdi.png" not in z.namelist()
        annotation = json.loads(z.read("annotations/a.json"))
        assert annotation["missing"]==[36] and len(annotation["teeth"])==1
        lines = z.read("labels/a.txt").decode().splitlines()
        assert lines==client.get(uri+"/export-label").json()["yolo_lines"]
        assert len(lines)==4
        for i,line in enumerate(lines):
            kind,x,y,w,h = map(float,line.split())
            assert kind==i
            assert np.allclose([(x-w/2)*400,(y-h/2)*200,(x+w/2)*400,(y+h/2)*200],list(BOX.values()))
    with archive(client,uri,allow_mock=True) as z:
        assert len(json.loads(z.read("annotations/a.json"))["teeth"])==2
        assert "masks/a_fdi.png" not in z.namelist()


def test_negative(client,uri):
    for status,eligible in (("draft",False),("reviewed",True),("verified",True)):
        client.patch(uri,json={"annotation_status":status}).raise_for_status()
        with archive(client,uri) as z:
            assert ("labels/a.txt" in z.namelist())==eligible
            if eligible:
                assert not z.read("labels/a.txt")
    client.post(uri+"/lesions",json=dict(BOX,lesion_type="caries",status="uncertain")).raise_for_status()
    with archive(client,uri) as z:
        assert "labels/a.txt" not in z.namelist()


def test_mask_export(client,source,settings):
    (source/"nested").mkdir()
    Image.new("RGB",(400,200),"blue").save(source/"nested/a.jpg")
    dataset = client.post("datasets/import/folder",json=dict(name="B",folder_path=str(source))).json()
    images = client.get("datasets/"+dataset["id"]+"/images").json()["items"]
    for image in images:
        uri = "images/"+image["id"]
        client.post(uri+"/lesions",json=dict(BOX,lesion_type="retained_root",
                                            granularity="whole_tooth")).raise_for_status()
        assert not client.get(uri+"/export-label").json()["yolo_lines"]
        with Session(client.app.state.engine) as db:
            for fdi in (11,12,13):
                path = f"masks/{image['id']}/{fdi}.png"
                mask = np.zeros((200,400),np.uint8)
                mask[10:20,20:30]=1
                db.add(ToothInstance(image_id=image["id"],source_type="ai",geometry_type="mask",
                       confirmed_fdi=fdi,mapping_status="mapped",presence_status="present",
                       review_status="confirmed",mask_path=path,**save_mask(settings.storage/path,mask)))
            db.commit()
    with archive(client,uri,include_whole_tooth=True) as z:
        assert json.loads(z.read("export_manifest.json"))["overlap_pixels"]==200
        for stem in ("a","nested/a"):
            assert z.read(f"labels/{stem}.txt") and z.read(f"annotations/{stem}.json")
            mask = Image.open(BytesIO(z.read(f"masks/{stem}_fdi.png")))
            assert mask.size==(400,200) and mask.getpixel((21,11))==13


def test_rerun_preserves_findings_and_box_links(client, uri):
    client.post("inference/" + uri, json={"use_mock": True}).raise_for_status()
    first, second = client.get(uri).json()["teeth"]
    finding = client.put(uri + "/tooth-findings", json=dict(
        tooth_instance_id=first["id"], lesion_type="caries", status="positive")).json()
    box = client.post(uri + "/lesions", json=dict(
        BOX, tooth_instance_id=second["id"], lesion_type="retained_root")).json()
    client.post("inference/" + uri, json=dict(use_mock=True, force_rerun=True)).raise_for_status()
    data = client.get(uri).json()
    ids = {t["id"] for t in data["teeth"]}
    assert first["id"] in ids and second["id"] in ids
    lesions = {l["id"]: l for l in data["lesions"]}
    assert lesions[finding["id"]]["tooth_instance_id"] == first["id"]
    assert lesions[box["id"]]["tooth_instance_id"] == second["id"]
    assert lesions[box["id"]]["version"] == box["version"]
    for key, lesion in lesions.items():
        client.patch("lesions/" + key, json=dict(
            expected_version=lesion["version"], notes="updated")).raise_for_status()
    with archive(client, uri) as z:
        exported, = json.loads(z.read("annotations/a.json"))["lesions"]
        assert exported["id"] == box["id"] and exported["notes"] == "updated"
        assert z.read("labels/a.txt").startswith(b"3 ")


def test_box_survives_exclusion_of_unreviewed_tooth(client, uri):
    client.post("inference/" + uri, json={"use_mock": True}).raise_for_status()
    tooth = client.get(uri).json()["teeth"][0]["id"]
    box = client.post(uri + "/lesions", json=dict(
        BOX, tooth_instance_id=tooth, lesion_type="caries")).json()
    for allow_mock in (False, True):
        with archive(client, uri, allow_mock=allow_mock) as z:
            annotation = json.loads(z.read("annotations/a.json"))
            assert not annotation["teeth"] and "masks/a_fdi.png" not in z.namelist()
            lesion, = annotation["lesions"]
            assert lesion["id"] == box["id"] and lesion["confirmed_fdi"] is None
            assert lesion["tooth_instance_id"] is None
            assert z.read("labels/a.txt").startswith(b"0 ")
    assert client.get(uri).json()["lesions"][0]["tooth_instance_id"] == tooth


def test_missing_fdis_exclude_unmapped(client, uri):
    for mapping in ({}, dict(mapping_status="mapped", confirmed_fdi=36)):
        client.post(uri + "/teeth", json=dict(mapping, presence_status="missing")).raise_for_status()
    with archive(client, uri) as z:
        annotation = json.loads(z.read("annotations/a.json"))
        assert annotation["missing_fdis"] == annotation["missing"] == [36]
        assert len(annotation["teeth"]) == 2


def test_drive_relative_export_rejected(client, uri):
    from app.models.entities import Image as ImageRow

    with Session(client.app.state.engine) as db:
        image = db.get(ImageRow, uri.split("/")[-1])
        image.relative_path = "C:escape.jpg"
        dataset = image.dataset_id
        db.commit()
    assert client.get(uri + "/export-label").status_code == 422
    assert client.post(f"datasets/{dataset}/export/per-image", json={}).status_code == 422


def test_region_export(client, uri):
    ids = [client.post(uri+"/teeth", json=dict(confirmed_fdi=fdi, mapping_status="mapped"))
           .json()["id"] for fdi in (11, 12)]
    for kind, links in [("gingivitis", ids), ("periodontitis", [])]:
        data = dict(BOX, lesion_type=kind, tooth_instance_ids=links)
        client.post(uri+"/lesions", json=data).raise_for_status()
    with archive(client, uri) as z:
        regions = json.loads(z.read("annotations/a.json"))["lesions"]
        assert [(l["tooth_instance_ids"], l["linked_fdis"]) for l in regions] == [
            (ids, [11, 12]), ([], [])]
        assert len(z.read("labels/a.txt").splitlines()) == 2

def test_yolo_training_roundtrip(client, source, tmp_path, monkeypatch):
    from ultralytics.data import utils
    from app.models.entities import Lesion

    monkeypatch.setattr(utils, "check_font", lambda *a: None)
    for name, color in (("b", "blue"), ("c", "green")):
        Image.new("RGB", (400, 200), color).save(source/f"{name}.jpg")
    dataset = client.post("datasets/import/folder", json=dict(name="training", folder_path=str(source))).json()["id"]
    images = client.get(f"datasets/{dataset}/images").json()["items"]
    splits = ("train", "val", "test")
    kinds = ["caries", "gingivitis", "periodontitis", "retained_root"]
    for image, split in zip(images, splits, strict=True):
        uri = "images/"+image["id"]
        client.patch(uri, json=dict(dataset_split=split, external_subject_key=split)).raise_for_status()
        for i, kind in enumerate(kinds):
            client.post(uri+"/lesions", json=dict(BOX, lesion_type=kind, bbox_x1=i+0.25)).raise_for_status()
        client.patch(uri, json=dict(annotation_status="reviewed")).raise_for_status()
    assert client.patch(uri, json=dict(dataset_split="train", subject_id=None)).status_code == 409
    root = tmp_path/"relocated"
    with archive(client, uri) as z:
        z.extractall(root)
    resolved = utils.check_det_dataset(str(root/"data.yaml"), autodownload=False)
    assert resolved["names"] == dict(enumerate(kinds))
    with Session(client.app.state.engine) as db:
        for image, split in zip(images, splits, strict=True):
            folder = Path(resolved[split])
            assert folder == root/"images"/split
            photo, = folder.glob("*.jpg")
            assert photo.name == image["relative_path"]
            with Image.open(photo) as pixels:
                w, h = pixels.size
            label, = utils.img2label_paths([str(photo)])
            truth = {l.lesion_type: [getattr(l,k) for k in BOX]
                     for l in db.query(Lesion).filter_by(image_id=image["id"])}
            for line in Path(label).read_text().splitlines():
                cls, *coords = line.split()
                x,y,a,b = map(float, coords)
                assert all(0 <= v <= 1 for v in (x,y,a,b))
                assert np.allclose([(x-a/2)*w,(y-b/2)*h,(x+a/2)*w,(y+b/2)*h],
                                   truth.pop(kinds[int(cls)]), atol=1e-6, rtol=0)
            assert not truth


def test_training_negative_gate(client, uri):
    client.patch(uri, json=dict(dataset_split="train", annotation_status="draft")).raise_for_status()

    def check(eligible):
        with archive(client, uri, allow_mock=True) as z:
            for path in ("images/train/a.jpg", "labels/train/a.txt"):
                assert (path in z.namelist()) == eligible
            if eligible:
                assert z.read("labels/train/a.txt") == b""

    check(False)
    client.patch(uri, json=dict(annotation_status="reviewed")).raise_for_status()
    check(True)
    tooth = client.post(uri+"/teeth", json=dict(confirmed_fdi=11, mapping_status="mapped")).json()
    for kind in ("gingivitis", "periodontitis", "retained_root", "caries"):
        data = dict(tooth_instance_id=tooth["id"], lesion_type=kind)
        client.put(uri+"/tooth-findings", json=dict(data, status="negative")).raise_for_status()
    for status in ("unreviewed", "uncertain", "unobservable", "negative"):
        client.put(uri+"/tooth-findings", json=dict(data, status=status)).raise_for_status()
        client.patch(uri, json=dict(annotation_status="reviewed")).raise_for_status()
        check(status == "negative")
    client.post("inference/"+uri, json=dict(use_mock=True)).raise_for_status()
    client.post(uri+"/confirm-ai-teeth").raise_for_status()
    for kind in ("gingivitis", "periodontitis", "retained_root", "caries"):
        client.post(uri+"/batch-findings", json=dict(lesion_type=kind, status="negative",
                    confirmed=True)).raise_for_status()
    client.patch(uri, json=dict(annotation_status="verified")).raise_for_status()
    check(False)
