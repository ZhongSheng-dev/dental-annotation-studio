import gc
from collections import defaultdict
import cv2
import numpy as np
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from ...models.base import new_id
from ...models.entities import Image, InferenceRun, Lesion, ToothPrediction, ToothInstance
from ...schemas.inference import RunResponse
from ..annotation_service import COORDS, get, row
from ..mask_codec import save_mask
from .base import validate_view
from .mock_adapter import MockToothSegmentationAdapter
from .real_adapter import RealSegmentAnyToothAdapter


def response(db, run, cached):
    predictions = db.scalars(select(ToothPrediction).filter_by(inference_run_id=run.id))
    return RunResponse(image_id=run.image_id, inference_run_id=run.id, cached=cached,
                       is_mock=run.is_mock, status=run.status, inference_run=row(run),
                       instances=[row(p) for p in predictions])


def retire_unreviewed(db, image_id):
    linked = defaultdict(list)
    for lesion in db.scalars(select(Lesion).filter_by(image_id=image_id, deleted=False)
                             .where(Lesion.tooth_instance_id.is_not(None))):
        linked[lesion.tooth_instance_id].append(lesion)
    for tooth in db.scalars(select(ToothInstance).filter_by(
            image_id=image_id, source_type="ai", review_status="unreviewed", deleted=False)):
        lesions = linked[tooth.id]
        # A tooth-level finding has no independent geometry, so keep its anchor.
        if any(l.granularity == "tooth_level_only" for l in lesions):
            continue
        for lesion in lesions:
            lesion.tooth_instance_id = None
            lesion.version += 1
        tooth.deleted = True
        tooth.version += 1


class InferenceService:
    def __init__(self, engine, settings):
        self.engine = engine
        self.settings = settings
        self.real = None
        self.device = None

    def adapter(self, options):
        if options.use_mock:
            return MockToothSegmentationAdapter()
        if self.real is None or self.device != options.device:
            if self.real is not None:
                import torch
                self.real = None
                gc.collect()
                torch.cuda.empty_cache()
            self.device = options.device
            self.real = RealSegmentAnyToothAdapter(self.settings, self.device)
        return self.real

    def infer(self, image_id, options):
        storage = self.settings.storage
        with Session(self.engine) as db:
            image = get(db, Image, image_id)
            view = image.view
            if not options.use_mock:
                validate_view(view)
            if not options.force_rerun:
                run = db.scalar(select(InferenceRun).filter_by(
                    image_id=image_id, status="completed")
                    .order_by(InferenceRun.created_at.desc(), InferenceRun.id.desc()).limit(1))
                if run and run.view == view and run.is_mock == options.use_mock:
                    return response(db, run, True)
            path = storage / image.media_path

        pixels = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_COLOR)
        if pixels is None:
            raise HTTPException(422, "Unreadable image")
        try:
            result = self.adapter(options).predict_instances(pixels, view)
        except ImportError as error:
            raise HTTPException(503, "SegmentAnyTooth dependencies unavailable") from error

        if result.is_mock != options.use_mock:
            raise HTTPException(500, "Unexpected inference provenance")
        run = InferenceRun(id=new_id(), image_id=image_id, view=view, status="completed",
                           parameters_json=options.model_dump(),
                           **{k:v for k,v in vars(result).items() if k != "instances"})
        files, predictions, teeth = [], [], []
        try:
            for instance in result.instances:
                key = new_id()
                relative = f"masks/{image_id}/{key}.png"
                files.append(storage / relative)
                crop = save_mask(files[-1], instance.mask)
                fields = dict(zip(COORDS, instance.bbox_xyxy), **crop, mask_path=relative,
                              predicted_fdi=instance.predicted_fdi)
                predictions.append(ToothPrediction(id=key, inference_run_id=run.id,
                                   confidence=instance.confidence, **fields))
                teeth.append(ToothInstance(image_id=image_id, prediction_id=key, source_type="ai",
                             confirmed_fdi=None, mapping_status="unknown", presence_status="present",
                             visibility_status="visible", geometry_type="mask", review_status="unreviewed",
                             is_from_mock=result.is_mock, **fields))

            with Session(self.engine) as db:
                db.connection().exec_driver_sql("BEGIN IMMEDIATE")
                image = get(db, Image, image_id)
                if image.view != view:
                    raise HTTPException(409, "View changed during inference")
                db.add(run)
                db.flush()
                db.add_all(predictions)
                db.flush()
                retire_unreviewed(db, image_id)
                db.add_all(teeth)
                image.annotation_version += 1
                db.flush()
                payload = response(db, run, False)
                db.commit()
                return payload
        except Exception:
            for path in files:
                path.unlink(missing_ok=True)
            raise
