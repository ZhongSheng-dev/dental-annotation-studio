import json
import math
import shutil
from pathlib import Path
from zipfile import ZipFile

import pytest
from PIL import Image

CLASSES = ["caries", "gingivitis", "periodontitis", "retained_root"]


def dataset(client, folder):
    result = client.post("datasets/import/folder", json=dict(
        name="fixture", folder_path=str(folder), class_mapping={"0": "caries", "1": "gingivitis"}))
    result.raise_for_status()
    url = "datasets/" + result.json()["id"]
    return url, client.get(url+"/images").json()["items"]


def export(client, settings, url, mode, classes=None):
    args = dict(export_mode="yolo_"+mode)
    if mode == "custom":
        args["target_classes"] = classes
    summary = client.get(url+"/export/preview", params=args).json()
    key = client.post(url+"/export/per-image", json=args).json()["export_id"]
    with ZipFile(settings.storage/"exports"/(key+".zip")) as z:
        m = json.loads(z.read("export_manifest.json"))
        assert m == dict(summary, export_id=key)
        names = z.read("classes.txt").decode().splitlines()
        assert names == m["target_classes"] == (classes or (CLASSES[:3] if mode=="composite" else [mode]))
        assert m["class_id_map"] == {c:i for i,c in enumerate(names)}
        for split in ("train","val","test"):
            def stems(kind):
                prefix = kind+"/"+split+"/"
                assert prefix in z.namelist()
                return {Path(f[len(prefix):]).with_suffix("") for f in z.namelist()
                        if f.startswith(prefix) and not f.endswith("/")}
            assert stems("images") == stems("labels")
            assert len(stems("images")) == m["split_counts"][split]
        dest = settings.storage/key
        z.extractall(dest)
        return dest, m


def review(client, item, statuses, split="train"):
    uri = "images/"+item["id"]
    client.patch(uri,json=dict(dataset_split=split)).raise_for_status()
    for kind, status in zip(CLASSES, statuses):
        if status == "+":
            client.post(uri+"/lesions", json=dict(lesion_type=kind, bbox_x1=11,
                        bbox_y1=17,bbox_x2=161,bbox_y2=137)).raise_for_status()
        if status != "?":
            client.put(uri+"/class-reviews/"+kind,json=dict(
                status="positive" if status=="+" else "negative")).raise_for_status()


def test_mix(client, settings, source):
    Image.new("RGB",(400,200),"blue").save(source/"b.jpg")
    url, (a,b) = dataset(client,source)
    review(client,a,"+?++")
    review(client,b,"--+")
    for mode, classes, ids in [
        ("caries",None,[[0],[]]), ("gingivitis",None,[None,[]]),
        ("periodontitis",None,[[0],[0]]), ("combined",CLASSES[:2],[None,[]]),
        ("composite",CLASSES[:3],[None,[2]]),
        ("custom",CLASSES[::2],[[0,1],[1]]), ("custom",CLASSES[3:],[[0],None])]:
        root,m = export(client,settings,url,mode,classes)
        assert not m["training_readiness"]["ready_for_training"]
        assert m["training_readiness"]["warnings"]
        for row, expected in zip(m["images"],ids):
            if expected is None:
                assert row["status"] == "skipped"
                if row is m["images"][0]:
                    assert any(r["code"]=="class_unreviewed:gingivitis" for r in row["skip_reasons"])
                continue
            raw = (root/row["yolo_filename"]).read_bytes()
            assert [int(l.split()[0]) for l in raw.splitlines()] == expected
            if not expected:
                assert raw == b""
            for line in raw.splitlines():
                x,y,w,h = map(float,line.split()[1:])
                assert (x,y,w,h) == pytest.approx((86/400,77/200,150/400,120/200),abs=1e-6)
                assert ((x-w/2)*400,(y-h/2)*200,(x+w/2)*400,(y+h/2)*200) == pytest.approx((11,17,161,137),abs=1e-3)
    review(client,a,"?+")
    root, m = export(client,settings,url,"custom",CLASSES)
    assert m["box_counts"] == dict.fromkeys(CLASSES,1)
    assert m["co_occurrence_summary"] == {"+".join(CLASSES):1}
    assert m["images"][0]["label_classes_present"] == CLASSES
    assert m["training_readiness"]["ready_for_training"] is False
    for bad in ([],["caries"]*2,["unknown"]):
        assert client.post(url+"/export/per-image",json=dict(export_mode="yolo_custom",target_classes=bad)).status_code == 422


@pytest.mark.parametrize("mode", ["caries","composite"])
def test_epoch(client,settings,tmp_path,mode):
    from ultralytics import YOLO
    from ultralytics.data.utils import check_det_dataset
    folder = tmp_path/"examples"
    folder.mkdir()
    for index, view in enumerate(("front","left","right","upper","lower")):
        source = settings.segmentanytooth_repo_dir / "examples" / f"{view}.jpg"
        if source.is_file():
            shutil.copyfile(source, folder/source.name)
        else:
            # Distinct pixels keep SHA-256 split checks active.
            Image.new("RGB", (400, 200), (40 * index, 80, 120)).save(folder/source.name)
    url, items = dataset(client,folder)
    for i,item in enumerate(items):
        review(client,item,"+++","train" if i<3 else "test" if i==4 and mode=="composite" else "val")
    root,m = export(client,settings,url,mode)
    assert m["training_readiness"]["ready_for_training"]
    assert bool(m["training_readiness"]["warnings"]) == (mode=="caries")
    assert m["co_occurrence_summary"] == ({} if mode=="caries" else {"+".join(CLASSES[:3]):5})
    yaml = str(root/"data.yaml")
    parsed = check_det_dataset(yaml,autodownload=False)
    assert m["split_box_counts"]["train"] == dict.fromkeys(m["target_classes"],3)
    assert parsed["names"] == dict(enumerate(m["target_classes"]))
    assert bool(parsed.get("test")) == (mode=="composite")
    metrics = YOLO("yolo11n.yaml").train(data=yaml,epochs=1,imgsz=160,batch=2,workers=0,
        device="cpu",project=str(tmp_path),name="run",plots=False,amp=False,pretrained=False)
    for weight in ("last.pt","best.pt"):
        assert (tmp_path/"run"/"weights"/weight).stat().st_size
    assert len(metrics.box.mean_results()) == 4 and all(map(math.isfinite,metrics.box.mean_results()))


def test_benchmark(client,tmp_path):
    folder = tmp_path/"sample"/"valid"
    for kind in ("images","yolo"):
        (folder/kind).mkdir(parents=True)
    Image.new("RGB", (400, 200), "red").save(folder/"images"/"positive.jpg")
    Image.new("RGB", (400, 200), "blue").save(folder/"images"/"empty.jpg")
    (folder/"yolo"/"positive.txt").write_text("0 0.5 0.5 0.2 0.2")
    (folder/"yolo"/"empty.txt").write_bytes(b"")
    url,items = dataset(client,folder.parent)
    details = [client.get("images/"+i["id"]).json() for i in items]
    assert {Path(d["relative_path"]).stem: len(d["imported_annotations"]) for d in details} == {
        "positive": 1, "empty": 0}
    assert all(not d["class_reviews"] for d in details)
    for i in items:
        client.patch("images/"+i["id"],json=dict(dataset_split="val")).raise_for_status()
    assert client.get(url+"/export/preview?export_mode=yolo_caries").json()["skipped"]==2


def test_edge_precision():
    from types import SimpleNamespace
    from app.services.per_image_exporter import yolo_line
    image = SimpleNamespace(width=3871, height=2237)
    box = dict(bbox_x1=0,bbox_y1=213.123456,bbox_x2=155.123456,bbox_y2=2237)
    x,y,w,h = map(float,yolo_line(image,box,0).split()[1:])
    assert 0 <= x-w/2 < x+w/2 <= 1
    assert 0 <= y-h/2 < y+h/2 <= 1
    assert (x+w/2)*image.width == pytest.approx(box["bbox_x2"],abs=1e-3)
    assert (y-h/2)*image.height == pytest.approx(box["bbox_y1"],abs=1e-3)
