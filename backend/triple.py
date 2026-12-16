"""Run the existing isolated inference environment and commit only to an unchanged image."""
import hashlib,json,subprocess,threading,os
from pathlib import Path
from typing import Literal
import numpy as np
from PIL import Image as PIL
from fastapi import HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.models.entities import Image,ToothInstance,Lesion,ImportedAnnotation,ImageClassReview
from app.models.base import new_id

class Job(BaseModel):
    view: Literal['front','left','right','upper','lower']
    version:int
    annotation_version:int

def register(app,root,attach):
    lock=threading.Lock()
    py=Path(r'D:\SegmentAnyTooth\SegmentAnyTooth\.venv\Scripts\python.exe')
    weights=root/'output/runs/gingivitis_binary_balanced_yolo11n/weights/best.pt'
    @app.post('/api/v1/triple/{key}')
    def triple(key:str,job:Job):
        storage=app.state.settings.storage
        def check(db):
            row=db.get(Image,key)
            if not row or row.deleted:raise HTTPException(404,'找不到影像')
            if (row.version,row.annotation_version)!=(job.version,job.annotation_version):
                raise HTTPException(409,'影像已更新，請重新載入。')
            if row.annotation_status!='draft' or any(db.query(cls).filter_by(image_id=key).first() for cls in
                [ToothInstance,Lesion,ImportedAnnotation,ImageClassReview]):
                raise HTTPException(409,'已有標註或判讀，為保留紀錄請改用新匯入的空白影像。')
            return row
        if not lock.acquire(False):raise HTTPException(409,'已有三模型工作執行中，請稍後再試。')
        try:
            with Session(app.state.engine) as db:
                row=check(db)
                src=storage/row.media_path
                digest=hashlib.sha256(src.read_bytes()).hexdigest()
            if not py.is_file() or not weights.is_file():raise HTTPException(503,'缺少推論環境或牙齦模型，請檢查本機安裝。')
            out=storage/'runs'/new_id()
            out.mkdir(parents=True)
            try:
                with (out/'run.log').open('wb') as log:
                    subprocess.run([str(py),str(root/'dental_pipeline.py'),'--image',str(src),'--view',job.view,
                        '--output-root',str(out),'--gingivitis-weights',str(weights)],cwd=root,stdout=log,
                        stderr=subprocess.STDOUT,check=True,timeout=600,env={**os.environ,'PYTHONUTF8':'1','YOLO_OFFLINE':'true'})
                report=next(out.glob('*/report.json'))
                d=json.loads(report.read_text(encoding='utf8'))
                mask=np.asarray(PIL.open(report.with_name('fdi_mask_original.png')))
                with Session(app.state.engine) as db:
                    db.connection().exec_driver_sql('BEGIN IMMEDIATE')
                    row=check(db)
                    if d['source_sha256']!=digest or hashlib.sha256(src.read_bytes()).hexdigest()!=digest or d['view']!=job.view or mask.shape!=(row.height,row.width):
                        raise ValueError('Image geometry or source changed')
                    f,k=attach(db,key,'Dental AI '+out.name,d,mask,row.width,row.height,'bbox_original_xyxy')
                    row.view=job.view
                    row.version+=1
                    row.annotation_version+=1
                    db.commit()
                return dict(teeth=len(f),caries=k.count('caries'),gingivitis=k.count('gingivitis'))
            except HTTPException:raise
            except Exception as exc:
                import traceback
                traceback.print_exc()
                raise HTTPException(500,f'三模型執行失敗，請查看 {out}/run.log（{type(exc).__name__}）') from exc
        finally:lock.release()
