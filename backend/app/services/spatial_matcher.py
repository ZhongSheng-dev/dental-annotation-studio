"""Rank teeth by lesion coverage. Suggestions never modify clinician links."""
import math
import numpy as np
from .mask_codec import load_mask

GINGIVAL = {"gingivitis", "periodontitis"}


def metrics(box, bounds, mask=None):
    x, y, r, b = box
    left, top, right, bottom = bounds
    cx, cy = (x+r)/2, (y+b)/2
    if mask is None:
        area = max(0, min(right,r)-max(left,x))*max(0, min(bottom,b)-max(top,y))
        hit = left <= cx < right and top <= cy < bottom
        distance = math.hypot(max(left-r,x-right,0), max(top-b,y-bottom,0))
    else:
        # Foreground pixels are unit squares, including fractional box edges.
        v, u = np.nonzero(mask)
        u, v = u+left, v+top
        dx = np.maximum(u-r, x-u-1)
        dy = np.maximum(v-b, y-v-1)
        area = float(np.clip(-dx,0,min(1,r-x)) @ np.clip(-dy,0,min(1,b-y)))
        distance = float(np.hypot(dx.clip(0), dy.clip(0)).min())
        hit = left <= cx < right and top <= cy < bottom and bool(mask[int(cy-top),int(cx-left)])
    return dict(overlap_ratio=area/((r-x)*(b-y)), center_hit=hit, distance_px=distance)


def suggest_teeth(box, kind, teeth, storage, cache):
    many = kind in GINGIVAL
    candidates = []
    for t in teeth:
        if t["presence_status"] == "missing" or t["review_status"] == "rejected":
            continue
        bounds = tuple(t["bbox_"+k] for k in ("x1","y1","x2","y2"))
        mask = None
        if t["geometry_type"] == "mask" and t["mask_path"]:
            path = storage/t["mask_path"]
            if path not in cache:
                try:
                    pixels = load_mask(path)
                    cache[path] = pixels if pixels.any() else None
                except OSError:
                    cache[path] = None
            mask = cache[path]
            if mask is not None:
                x,y = t["offset_x"],t["offset_y"]
                bounds = x,y,x+mask.shape[1],y+mask.shape[0]
        if None in bounds:
            continue
        score = metrics(box, bounds, mask)
        # Scale adjacency with tooth size across image resolutions.
        margin = .2 * min(bounds[2]-bounds[0], bounds[3]-bounds[1])
        if many and score["distance_px"] > margin:
            continue
        candidates.append(dict(score, tooth_instance_id=t["id"],
                               confirmed_fdi=t["confirmed_fdi"], predicted_fdi=t["predicted_fdi"]))
    candidates.sort(key=lambda c: (-c["overlap_ratio"], not c["center_hit"],
                                   c["distance_px"], c["tooth_instance_id"]))
    return candidates if many else candidates[:1]
