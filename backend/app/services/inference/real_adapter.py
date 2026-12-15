# SPDX-License-Identifier: MIT
# Adapted from SegmentAnyTooth, Copyright 2025 Khoa D. Nguyen.
# Weights: SegmentAnyTooth Non-Commercial Use License.
import gc
import os
from time import perf_counter

import cv2
import numpy as np
from fastapi import HTTPException
from .base import InferenceResult, PredictedToothInstance, ToothSegmentationAdapter, validate_view

LEFT_CLASSES = [f"le{i}" for i in (
    28,27,26,25,24,23,22,21,38,37,36,35,34,33,32,31,11,12,13,14,41,42,43,44)]
WEIGHTS = ["segmentanytooth_vit_tiny.pt"] + [
    f"segmentanytooth_yolo11_{v}.pt" for v in ("upper","lower","front","right")]


def detections(result, width, left):
    if result.boxes is None:
        return []
    b = result.boxes
    boxes = b.xyxy.cpu().numpy().reshape(-1, 4).copy()
    classes = b.cls.cpu().numpy().reshape(-1).astype(int)
    scores = b.conf.cpu().numpy().reshape(-1)
    if left:
        boxes[:, [0, 2]] = width - boxes[:, [2, 0]]
    names = LEFT_CLASSES if left else result.names
    return [(int(names[classes[i]][-2:]), float(scores[i]), tuple(map(float, boxes[i])))
            for i in np.argsort(classes, kind="stable")]


class RealSegmentAnyToothAdapter(ToothSegmentationAdapter):
    def __init__(self, settings, device=None, *, fp16=None):
        self.root = settings.segmentanytooth_weight_dir
        self.device = device
        if fp16 is None:
            fp16 = os.getenv("SEGMENTANYTOOTH_FP16", "").lower() in ("true", "1")
        self.fp16 = fp16
        self.sam = self.yolo = self.active = None

    def _detect(self, image, view):
        import torch
        from ultralytics import YOLO

        if view != self.active:
            self.yolo = self.active = None
            gc.collect()
            if self.device == "cuda":
                torch.cuda.empty_cache()
            self.yolo = YOLO(str(self.root / f"segmentanytooth_yolo11_{view}.pt"))
            self.active = view
        return self.yolo.predict(image, device=self.device, batch=1, save=False, verbose=False)[0]

    def _segment(self, rgb, boxes, size):
        import torch
        from segment_anything_hq import sam_model_registry
        from segment_anything_hq.utils.transforms import ResizeLongestSide

        if self.sam is None:
            self.sam = sam_model_registry["vit_tiny"](
                checkpoint=str(self.root / WEIGHTS[0])).to(self.device).eval()
        model = self.sam
        side = model.image_encoder.img_size
        transform = ResizeLongestSide(side)
        pixels = torch.as_tensor(transform.apply_image(rgb), device=self.device)
        h, w = pixels.shape[:2]
        tensor = pixels.permute(2,0,1)[None].contiguous().float() / 255
        padded = torch.nn.functional.pad(tensor, (0, side-w, 0, side-h))
        masks = []
        with torch.autocast("cuda", enabled=self.fp16):
            features, intermediate = model.image_encoder(padded)
            for chunk in boxes.split(size):
                prompts = transform.apply_boxes_torch(chunk, rgb.shape[:2]).to(self.device)
                sparse, dense = model.prompt_encoder(points=None, boxes=prompts, masks=None)
                logits, _ = model.mask_decoder(
                    image_embeddings=features, image_pe=model.prompt_encoder.get_dense_pe(),
                    sparse_prompt_embeddings=sparse, dense_prompt_embeddings=dense,
                    multimask_output=False, hq_token_only=False, interm_embeddings=intermediate)
                if not torch.isfinite(logits).all():
                    raise FloatingPointError("Non-finite SAM logits")
                full = model.postprocess_masks(logits.float(), (h,w), rgb.shape[:2])
                masks.extend((full[:,0] > model.mask_threshold).byte().cpu().numpy())
        return masks

    def _retry(self, rgb, boxes):
        import torch
        size = 4
        while True:
            try:
                return self._segment(rgb, boxes, size)
            except torch.cuda.OutOfMemoryError:
                if size == 1:
                    raise
                size //= 2
            except (RuntimeError, FloatingPointError):
                if not self.fp16:
                    raise
                self.fp16 = False
            torch.cuda.empty_cache()

    def predict_instances(self, image_bgr, view):
        validate_view(view)
        start = perf_counter()
        if any(not (self.root / f).is_file() for f in WEIGHTS):
            raise HTTPException(503, "Missing SegmentAnyTooth weights")
        import torch
        cuda = self.device != "cpu" and torch.cuda.is_available()
        self.device = "cuda" if cuda else "cpu"
        self.fp16 = self.fp16 and cuda
        if cuda:
            torch.cuda.reset_peak_memory_stats()
        instances = []
        with torch.inference_mode():
            left = view == "left"
            result = self._detect(cv2.flip(image_bgr, 1) if left else image_bgr,
                                  "right" if left else view)
            items = detections(result, image_bgr.shape[1], left)
            if items:
                boxes = torch.tensor([item[2] for item in items], dtype=torch.float32)
                masks = self._retry(cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB), boxes)
                instances = [PredictedToothInstance(*item, mask)
                             for item, mask in zip(items, masks, strict=True) if mask.any()]
        return InferenceResult(False, "segmentanytooth", "yolo11+vit_tiny", self.device,
                               "fp16" if self.fp16 else "fp32", int((perf_counter()-start)*1000),
                               torch.cuda.max_memory_allocated()/2**20 if cuda else None, instances)
