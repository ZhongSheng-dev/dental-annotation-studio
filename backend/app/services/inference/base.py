from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Literal

import numpy as np
from fastapi import HTTPException

View = Literal["upper", "lower", "front", "left", "right"]


def validate_view(view):
    if view not in ("upper", "lower", "front", "left", "right"):
        raise HTTPException(422, "請先設定影像視角（upper/lower/front/left/right）再執行 SegmentAnyTooth 推論")


@dataclass
class PredictedToothInstance:
    predicted_fdi: int
    confidence: float | None
    bbox_xyxy: tuple[float, float, float, float]
    mask: np.ndarray


@dataclass
class InferenceResult:
    is_mock: bool
    adapter_name: str
    model_version: str
    device: str
    precision: str
    elapsed_ms: int
    peak_vram_mb: float | None
    instances: list[PredictedToothInstance]


class ToothSegmentationAdapter(ABC):
    @abstractmethod
    def predict_instances(self, image_bgr: np.ndarray, view: View) -> InferenceResult:
        ...
