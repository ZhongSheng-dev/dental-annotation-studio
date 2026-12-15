import cv2
import numpy as np
from .base import InferenceResult, PredictedToothInstance, ToothSegmentationAdapter


class MockToothSegmentationAdapter(ToothSegmentationAdapter):
    def predict_instances(self, image_bgr, view):
        h, w = image_bgr.shape[:2]
        instances = []
        for i, fdi in enumerate((41, 31) if view == "lower" else (11, 21)):
            mask = np.zeros((h, w), np.uint8)
            cv2.ellipse(mask, (w*(4+i*2)//10, h//2), (w//6, h//3), 0, 0, 360, 1, -1)
            x, y, a, b = cv2.boundingRect(mask)
            instances.append(PredictedToothInstance(fdi, .95, (x, y, x+a, y+b), mask))
        return InferenceResult(True, "mock_segmentanytooth", "synthetic-1", "cpu",
                               "fp32", 0, None, instances)
