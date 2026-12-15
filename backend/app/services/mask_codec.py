import math
from pathlib import Path
from tempfile import NamedTemporaryFile

import cv2
import numpy as np
from PIL import Image


def save_mask(path, mask):
    binary = np.ascontiguousarray(mask != 0, dtype=np.uint8)
    x, y, w, h = cv2.boundingRect(binary)
    if not w or not h:
        raise ValueError("Empty mask")
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        temp = Path(tmp.name)
    try:
        Image.fromarray(binary[y:y+h,x:x+w]*255).save(temp, format="PNG")
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)
    return dict(offset_x=x, offset_y=y, mask_width=w, mask_height=h)


def load_mask(path):
    with Image.open(path) as image:
        return (np.asarray(image.convert("L")) != 0).astype(np.uint8)


def encode_rle(mask):
    bits = (mask != 0).ravel()
    edges = np.flatnonzero(np.diff(bits)) + 1
    runs = np.diff(np.r_[0, edges, bits.size]).tolist()
    return [0]+runs if bits.size and bits[0] else runs


def decode_rle(runs, height, width):
    if sum(runs) != height*width or any(n < 0 for n in runs):
        raise ValueError("Invalid RLE")
    return np.repeat((np.arange(len(runs))%2).astype(np.uint8), runs).reshape(height,width)


def identity(t):
    return dict(tooth_instance_id=t.id, predicted_fdi=t.predicted_fdi,
                confirmed_fdi=t.confirmed_fdi, review_status=t.review_status,
                is_from_mock=t.is_from_mock)


def hit_test(teeth, storage, x, y):
    px, py = math.floor(x), math.floor(y)
    hits = []
    for t in teeth:
        if t.geometry_type == "mask":
            # SAM can extend past the detector box. Use the exact foreground bounds.
            u, v = px-t.offset_x, py-t.offset_y
            if not (0 <= u < t.mask_width and 0 <= v < t.mask_height):
                continue
            mask = load_mask(storage/t.mask_path)
            if not mask[v,u]:
                continue
            area = int(mask.sum())
        elif (t.geometry_type == "bbox" and t.bbox_x1 <= px < t.bbox_x2
              and t.bbox_y1 <= py < t.bbox_y2):
            area = (t.bbox_x2-t.bbox_x1)*(t.bbox_y2-t.bbox_y1)
        else:
            continue
        hits.append(dict(identity(t), hit_source=t.geometry_type, area=area))
    return sorted(hits, key=lambda hit: (hit["hit_source"] != "mask", hit["area"],
                                         hit["tooth_instance_id"]))


def flatten_fdi(teeth, storage, width, height):
    output = np.zeros((height,width), np.uint8)
    overlap = np.zeros_like(output, dtype=bool)
    for t in sorted(teeth, key=lambda t: (t["confirmed_fdi"], t["id"])):
        x, y = t["offset_x"], t["offset_y"]
        mask = load_mask(storage/t["mask_path"]).astype(bool)
        region = np.s_[y:y+mask.shape[0], x:x+mask.shape[1]]
        overlap[region] |= mask & (output[region] != 0)
        output[region][mask] = t["confirmed_fdi"]
    return output, int(overlap.sum())
