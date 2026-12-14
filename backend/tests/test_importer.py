import io
import json
import stat
import zipfile
import pytest
from PIL import Image


def load(client, source, **kw):
    result = client.post("datasets/import/folder", json=dict(name="A", folder_path=str(source), **kw))
    assert result.status_code == 200, result.text
    url = "datasets/" + result.json()["id"]
    report = client.get(url + "/import-report").json()
    items = client.get(url + "/images").json()["items"]
    return report, [client.get("images/" + x["id"]).json() for x in items]


def test_unlabeled_duplicates(client, source):
    original = (source / "a.jpg").read_bytes()
    (source / "b.jpeg").write_bytes(original)
    Image.new("RGB", (200, 100), "blue").save(source / "c.png")
    report, images = load(client, source)
    assert len(report["exact_duplicates"]) == 1 and len(report["near_duplicates"]) == 2
    assert all(not i["class_reviews"] and i["annotation_status"] == "draft"
               and i["subject_id"] is None for i in images)
    assert (source / "a.jpg").read_bytes() == original
    thumb = client.get("images/" + images[0]["id"] + "/thumbnail")
    assert Image.open(io.BytesIO(thumb.content)).size == (320, 160)


def test_raw(client, source, settings):
    (source / "images").mkdir()
    (source / "a.jpg").rename(source / "images/a.jpg")
    (source / "labels").mkdir()
    (source / "labels/a.txt").write_text("0 .5 .5 .2 .2\n1 0 0 1 0 1 1\n2 1 1 1 1")
    (source / "masks").mkdir()
    mask = source / "masks/a.png"
    Image.new("L", (400, 200)).save(mask)
    (source / "c.json").write_text(json.dumps(dict(images=[dict(id=1, file_name="a.jpg")],
        categories=[dict(id=3, name="Normal")],
        annotations=[dict(image_id=1, category_id=3, bbox=[1, 2, 30, 40])])))
    report, (image,) = load(client, source, class_mapping={"0": "caries"}, source_version="1")
    assert len(report["errors"]) == 1
    assert image["relative_path"] == "images/a.jpg"
    coco, box, poly, bad, png = image["imported_annotations"]
    assert coco["original_class_name"] == "Normal" and not coco["normalized_class"]
    assert not image["lesions"] and not image["class_reviews"]
    assert box["normalized_class"] == "caries" and box["source_version"] == "1"
    assert poly["normalized_annotation_json"]["polygons"] == [[0, 0, 400, 0, 400, 200]]
    assert bad["normalized_annotation_json"] is None
    assert (settings.storage / png["original_annotation_json"]["managed_path"]).read_bytes() == mask.read_bytes()


@pytest.mark.parametrize("flag", [None, False, True])
def test_exif(client, source, flag):
    exif = Image.Exif()
    exif[274] = 6
    Image.new("RGB", (400, 200)).save(source / "a.jpg", exif=exif)
    (source / "a.txt").write_text("0 .25 .25 .5 .5\n1 0 0 1 0 1 1")
    report, (image,) = load(client, source, exif_coords_pre_normalized=flag)
    assert not report["errors"]
    assert (image["width"], image["height"]) == (200, 400)
    box, poly = image["imported_annotations"]
    assert image["exif_coord_confirmed"] == (flag is not None)
    assert box["coord_space_uncertain"] == (flag is None)
    if flag is None:
        assert image["annotation_status"] == "needs_review"
        assert not box["normalized_annotation_json"]
    else:
        assert box["normalized_annotation_json"]["bbox"] == ([0, 0, 100, 200] if flag else [100, 0, 200, 200])
        if not flag:
            assert poly["normalized_annotation_json"]["polygons"] == [[200, 0, 200, 400, 0, 400]]


@pytest.mark.parametrize("name", ["../evil", "/absolute", "D:bad", "dir/../../bad",
                                  "..\\bad", "link", "nested/a.jpg"])
def test_zip(client, source, name):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        entry = zipfile.ZipInfo(name)
        if name == "link":
            entry.external_attr = stat.S_IFLNK << 16
        archive.writestr(entry, (source / "a.jpg").read_bytes())
    result = client.post("datasets/import/zip", files={"file": ("a.zip", buf.getvalue())},
                         data={"metadata": '{"name":"zip"}'})
    assert result.status_code == (200 if name == "nested/a.jpg" else 400)
    if result.status_code == 400:
        assert not client.get("datasets").json()


def test_nested_label_paths(client, source):
    for group in ("train", "val"):
        images = source / "images" / group
        labels = source / "labels" / group
        images.mkdir(parents=True)
        labels.mkdir(parents=True)
        (images / "same.jpg").write_bytes((source / "a.jpg").read_bytes())
        (labels / "same.txt").write_text(("1" if group == "train" else "2") + " .5 .5 1 1")
    report, images = load(client, source)
    assert not report["errors"]
    assert [i["imported_annotations"][0]["original_class_id"] for i in images[1:]] == ["1", "2"]


def test_coco_rotated(client, source):
    exif = Image.Exif()
    exif[274] = 8
    Image.new("RGB", (400, 200)).save(source / "a.jpg", exif=exif)
    raw = dict(image_id=1, category_id=0, bbox=[10, 20, 30, 40],
               segmentation=[[10, 20, 40, 20, 10, 60]], granularity="lesion")
    (source / "labels.json").write_text(json.dumps(dict(
        images=[dict(id=1, file_name="a.jpg")], annotations=[raw])))
    report, (image,) = load(client, source, exif_coords_pre_normalized=False)
    assert not report["errors"]
    ann, = image["imported_annotations"]
    assert ann["original_annotation_json"] == raw
    assert ann["original_granularity"] == "lesion"
    assert ann["normalized_annotation_json"] == dict(
        bbox=[20, 360, 60, 390], polygons=[[20, 390, 20, 360, 60, 390]])


def test_uncertain_exif_bounds(client, source):
    exif = Image.Exif()
    exif[274] = 6
    Image.new("RGB", (400, 200)).save(source / "a.jpg", exif=exif)
    boxes = [[300, 10, 10, 10], [10, 300, 10, 10], [300, 300, 10, 10]]
    (source / "c.json").write_text(json.dumps(dict(
        images=[dict(id=1, file_name="a.jpg")],
        annotations=[dict(image_id=1, bbox=box) for box in boxes])))
    (source / "masks").mkdir()
    Image.new("L", (200, 400)).save(source / "masks/a.png")
    report, (image,) = load(client, source)
    assert len(report["errors"]) == 1 and "Point outside image" in report["errors"][0]
    assert image["annotation_status"] == "needs_review"
    assert len(image["imported_annotations"]) == 4
    assert all(a["coord_space_uncertain"] and a["normalized_annotation_json"] is None
               for a in image["imported_annotations"])


@pytest.mark.parametrize("orientation,point", [(2, (3, 0)), (6, (1, 0)), (8, (0, 3))])
def test_mask_transpose(client, source, settings, orientation, point):
    exif = Image.Exif()
    exif[274] = orientation
    Image.new("RGB", (4, 2)).save(source / "a.jpg", exif=exif)
    (source / "masks").mkdir()
    path = source / "masks/a.png"
    mask = Image.new("L", (4, 2))
    mask.putpixel((0, 0), 17)
    mask.save(path)
    original = path.read_bytes()
    report, (image,) = load(client, source, exif_coords_pre_normalized=False)
    assert not report["errors"]
    raw = image["imported_annotations"][0]["original_annotation_json"]
    assert (settings.storage / raw["original_path"]).read_bytes() == original == path.read_bytes()
    with Image.open(settings.storage / raw["managed_path"]) as managed:
        assert managed.size == (image["width"], image["height"])
        assert managed.getpixel(point) == 17


def test_windows_directory_zip(client, source):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        archive.writestr("folder" + chr(92), b"")
        archive.writestr("folder/a.jpg", (source / "a.jpg").read_bytes())
    response = client.post("datasets/import/zip", files={"file": ("test.zip", buf.getvalue())},
                           data={"metadata": '{"name":"windows"}'})
    assert response.status_code == 200
    assert response.json()["import_report_json"]["image_count"] == 1


@pytest.mark.parametrize("limit", ["MAX_ZIP_BYTES", "MAX_ZIP_ENTRIES"])
def test_zip_limits(client, source, monkeypatch, limit):
    from app.core import atomic_io
    monkeypatch.setattr(atomic_io, limit, 1)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("dir/", b"")
        archive.writestr("dir/a.jpg", (source / "a.jpg").read_bytes())
    with zipfile.ZipFile(buf) as archive, pytest.raises(ValueError, match="limit exceeded"):
        atomic_io.extract(archive, source)
    assert not (source / "dir").exists()
    response = client.post("datasets/import/zip", files={"file": ("test.zip", buf.getvalue())},
                           data={"metadata": '{"name":"limit"}'})
    assert response.status_code == 400


def test_ambiguous_stem(client, source):
    (source / "images").mkdir()
    Image.new("RGB", (400, 200)).save(source / "images/a.png")
    (source / "labels").mkdir()
    (source / "labels/a.txt").write_text("0 .5 .5 1 1")
    _, images = load(client, source)
    assert len(images) == 2
    assert all(not image["imported_annotations"] for image in images)


def test_deleted_duplicate_and_progress(client, source):
    from sqlalchemy.orm import Session
    from app.models.entities import Image as StoredImage
    _, (first,) = load(client, source)
    with Session(client.app.state.engine) as db:
        db.get(StoredImage, first["id"]).deleted = True
        db.commit()
    dataset, = client.get("datasets").json()
    assert dataset["image_count"] == sum(dataset["status_counts"].values()) == 0
    Image.new("RGB", (200, 100), "blue").save(source / "b.png")
    report, _ = load(client, source)
    assert not report["exact_duplicates"]
    assert len(report["near_duplicates"]) == 1
    assert first["id"] not in report["near_duplicates"][0].values()
