from concurrent.futures import ThreadPoolExecutor
from threading import Lock

from fastapi import HTTPException
from sqlalchemy import func, literal_column, select, update
from sqlalchemy.orm import Session

from ...models.entities import InferenceJob as Batch, InferenceJobItem as Item
from ...schemas.inference import Job, InferenceRequest
from .service import InferenceService

ACTIVE = ("queued", "running")


class BatchOptions(InferenceRequest):
    # Internal only, never accepted from clients or serialized into model parameters.
    _item_id: str



class JobRunner:
    """One workstation process owns the serial GPU worker and all job transitions."""

    def __init__(self, engine, settings):
        self.engine = engine
        self.service = InferenceService(engine, settings)
        self.worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sat")
        self.lock = Lock()
        self.active_job_id = None
        with Session(engine) as db, db.begin():
            db.execute(update(Batch).where(Batch.status.in_(ACTIVE)).values(status="cancelled"))
            db.execute(update(Batch).where(Batch.current_image_id.is_not(None)).values(current_image_id=None))

    def shutdown(self):
        with self.lock, Session(self.engine) as db, db.begin():
            db.execute(update(Batch).where(Batch.status.in_(ACTIVE)).values(status="cancelled"))
        self.worker.shutdown(cancel_futures=True)

    def single(self, image_id, options):
        return self.worker.submit(self.service.infer, image_id, options).result()

    def submit(self, ids, options, dataset_id=None):
        with self.lock, Session(self.engine) as db:
            batch = Batch(dataset_id=dataset_id, status="queued", use_mock=options.use_mock,
                          force_rerun=options.force_rerun)
            db.add(batch)
            db.flush()
            key = batch.id
            db.add_all(Item(job_id=key, image_id=i, status="queued") for i in ids)
            db.commit()
            self.worker.submit(self._run, key)
            return Job(job_id=key, total=len(ids), remaining=len(ids), is_mock=options.use_mock)

    @staticmethod
    def _get(db, key):
        batch = db.get(Batch, key)
        if not batch:
            raise HTTPException(404, "Unknown job")
        return batch

    @staticmethod
    def _report(db, batch):
        items = select(Item).filter_by(job_id=batch.id)
        counts = dict(db.execute(items.with_only_columns(Item.status, func.count())
                                 .group_by(Item.status)).all())
        errors = [dict(image_id=i.image_id, error=i.error)
                  for i in db.scalars(items.filter_by(status="failed"))]
        cached = counts.get("cached", 0)
        return Job(job_id=batch.id, status=batch.status, is_mock=batch.use_mock,
                   current_image_id=batch.current_image_id, total=sum(counts.values()),
                   completed=counts.get("completed", 0), remaining=counts.get("queued", 0),
                   skipped=cached, cached=cached, failed_count=len(errors), errors=errors)

    def recent(self, dataset_id):
        with self.lock, Session(self.engine) as db:
            jobs = select(Batch).filter_by(dataset_id=dataset_id).order_by(literal_column("rowid").desc())
            return [self._report(db, b) for b in db.scalars(jobs.limit(20))]

    def snapshot(self, key, cancel=False):
        with self.lock, Session(self.engine) as db, db.begin():
            batch = self._get(db, key)
            if cancel and batch.status in ACTIVE:
                batch.status = "cancelled"
            return self._report(db, batch)

    def restart(self, key, retry=False):
        with self.lock, Session(self.engine) as db:
            batch = self._get(db, key)
            if batch.status in ACTIVE or batch.current_image_id:
                raise HTTPException(409, "Job still active")
            if retry and self._report(db, batch).remaining:
                raise HTTPException(409, "Resume unfinished images first")
            if retry:
                if not db.execute(update(Item).filter_by(job_id=key, status="failed")
                                  .values(status="queued", error=None)).rowcount:
                    raise HTTPException(409, "No failed images")
            elif batch.status != "cancelled":
                raise HTTPException(409, "Job was not interrupted")
            batch.status = "queued"
            report = self._report(db, batch)
            db.commit()
            self.worker.submit(self._run, key)
            return report

    def _run(self, key):
        try:
            with self.lock, Session(self.engine) as db, db.begin():
                batch = self._get(db, key)
                if batch.status != "queued":
                    return
                self.active_job_id = key
                batch.status = "running"
                options = BatchOptions(use_mock=batch.use_mock, force_rerun=batch.force_rerun)
                items = db.execute(select(Item.id, Item.image_id).filter_by(
                    job_id=key, status="queued").order_by(literal_column("rowid"))).all()
            for item_id, image_id in items:
                with self.lock, Session(self.engine) as db, db.begin():
                    batch = self._get(db, key)
                    if batch.status == "cancelled":
                        break
                    batch.current_image_id = image_id
                # Leave the item queued until its outcome is durable.
                try:
                    options._item_id = item_id
                    result = self.service.infer(image_id, options)
                    status, reason = ("cached" if result.cached else "completed"), None
                except Exception as error:
                    status, reason = "failed", str(error) or type(error).__name__
                with self.lock, Session(self.engine) as db, db.begin():
                    item = db.get(Item, item_id)
                    item.status, item.error = status, reason
                    self._get(db, key).current_image_id = None
        finally:
            with self.lock, Session(self.engine) as db, db.begin():
                self.active_job_id = None
                batch = self._get(db, key)
                batch.current_image_id = None
                if batch.status == "running":
                    report = self._report(db, batch)
                    batch.status = ("cancelled" if report.remaining else
                                    "failed" if report.failed_count else "completed")
