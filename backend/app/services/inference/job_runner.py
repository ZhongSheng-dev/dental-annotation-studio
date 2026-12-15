from concurrent.futures import ThreadPoolExecutor
from threading import Lock

from fastapi import HTTPException
from ...models.base import new_id
from ...schemas.inference import Job, InferenceRequest
from .service import InferenceService


class JobRunner:
    def __init__(self, engine, settings):
        self.service = InferenceService(engine, settings)
        self.worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sat")
        self.jobs = {}
        self.lock = Lock()
        self.active_job_id = None

    def shutdown(self):
        with self.lock:
            for job in self.jobs.values():
                if job.status in ("queued", "running"):
                    job.status = "cancelled"
        # The in-flight image needs the lock to finish updating progress.
        self.worker.shutdown(cancel_futures=True)

    def single(self, image_id, options):
        return self.worker.submit(self.service.infer, image_id, options).result()

    def submit(self, ids, options):
        job = Job(job_id=new_id(), total=len(ids), is_mock=options.use_mock)
        with self.lock:
            self.jobs[job.job_id] = job
            self.worker.submit(self._run, job, ids, InferenceRequest(
                use_mock=options.use_mock, force_rerun=options.force_rerun))
            return job.model_copy(deep=True)

    def snapshot(self, key, cancel=False):
        with self.lock:
            job = self.jobs.get(key)
            if not job:
                raise HTTPException(404, "Unknown job")
            if cancel and job.status in ("queued","running"):
                job.status = "cancelled"
            return job.model_copy(deep=True)

    def _run(self, job, ids, options):
        with self.lock:
            if job.status == "cancelled":
                return
            self.active_job_id = job.job_id
            job.status = "running"
        for key in ids:
            with self.lock:
                if job.status == "cancelled":
                    break
                job.current_image_id = key
            try:
                result = self.service.infer(key, options)
            except Exception as error:
                with self.lock:
                    job.failed_count += 1
                    job.errors.append(dict(image_id=key, error=str(error)))
            else:
                with self.lock:
                    if result.cached:
                        job.skipped += 1
                    else:
                        job.completed += 1
        with self.lock:
            job.current_image_id = self.active_job_id = None
            if job.status != "cancelled":
                job.status = "failed" if job.failed_count else "completed"
