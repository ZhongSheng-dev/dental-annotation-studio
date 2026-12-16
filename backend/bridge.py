from pathlib import Path
import json,sys,hashlib,webbrowser,threading
import numpy as np
from PIL import Image as PIL
from sqlalchemy.orm import Session
from fastapi.staticfiles import StaticFiles
from app.main import create_app
from app.core.config import Settings
from app.core.database import make_engine,migrate
from app.services.dataset_importer import hashes,new_id,save_pixels,Dataset,Image,ImportedAnnotation
from app.services.mask_codec import save_mask
from app.models.entities import ToothInstance
ROOT=Path(__file__).resolve().parents[2]
settings=Settings(data_dir=ROOT/'output/studio_review')
def load(p):return json.loads(p.read_text(encoding='utf8'))
def ingest(path):
    case=load(path)
    entries=case.get('views') or {case['view']:{'model_report':str(path)}}
    files=[]
    for view in ['front','left','right','upper','lower']:
        if not (ref:=(entries.get(view) or {}).get('model_report')):continue
        p=Path(ref)
        if not p.is_absolute():p=path.parent/p
        d=load(p)
        if d['view']!=view:raise ValueError(view)
        files.append((view,p,d))
    if not files:raise ValueError('No view reports')
    signature=hashlib.sha256(b''.join(p.read_bytes() for _,p,d in files)).hexdigest()
    engine=make_engine(settings)
    migrate(engine)
    with Session(engine) as db:
        db.connection().exec_driver_sql('BEGIN IMMEDIATE')
        if db.query(Dataset).filter_by(source_version=signature).first():
            print('Already imported. Keeping reviews.');return
        ds=Dataset(id=new_id(),name='Dental AI '+signature[:10],source_version=signature)
        db.add(ds);db.flush()
        for view,p,d in files:
            src=p.with_name('working.png')
            pix=PIL.open(src).convert('RGB')
            mask=np.asarray(PIL.open(p.with_name('fdi_mask_working.png')))
            w,h=pix.size
            if mask.shape!=(h,w) or [w,h]!=d['geometry']['working_size']:raise ValueError('Geometry mismatch')
            key=new_id()
            media=f'media/{ds.id}/{key}.png'
            thumb=f'media/{ds.id}/thumbs/{key}.jpg'
            sha,dh=hashes(src,pix)
            save_pixels(pix,settings.storage/media,'PNG')
            pix.thumbnail((320,320));save_pixels(pix,settings.storage/thumb,'JPEG')
            db.add(Image(id=key,dataset_id=ds.id,relative_path=view+'.png',media_path=media,thumbnail_path=thumb,
                         width=w,height=h,sha256=sha,dhash=dh,view=view))
            db.flush()
            fdis,kinds=attach(db,key,ds.name,d,mask,w,h,"bbox_working_xyxy")
            print(view,len(fdis),'teeth',kinds.count('gingivitis'),'gingivitis',kinds.count('caries'),'caries')
        db.commit()
    engine.dispose()
def attach(db,key,dataset_name,d,mask,w,h,box_field):
    fdis=set(map(int,np.unique(mask)))-{0}
    if fdis!={int(t['fdi']) for t in d['teeth']}:raise ValueError('FDI mismatch')
    for f in sorted(fdis):
        rel=f'masks/{key}/{new_id()}_{f}.png'
        crop=save_mask(settings.storage/rel,mask==f)
        x,y=crop['offset_x'],crop['offset_y']
        db.add(ToothInstance(image_id=key,source_type='ai',predicted_fdi=f,review_status='unreviewed',
            presence_status='present',visibility_status='visible',geometry_type='mask',mask_path=rel,
            bbox_x1=x,bbox_y1=y,bbox_x2=x+crop['mask_width'],bbox_y2=y+crop['mask_height'],**crop))
    kinds=[]
    for item in d['detections']:
        task=item['task']
        if task=='caries':kind='caries'
        elif task in ('mgi','gingival_inflammation'):
            present=item.get('inflammation_present')
            if present is None:present=item['mgi_grade']>0
            if not present:continue
            kind='gingivitis'
        else:raise ValueError(task)
        box=item[box_field]
        a,b,c,e=box
        if not (0<=a<c<=w and 0<=b<e<=h):raise ValueError(box)
        kinds.append(kind)
        db.add(ImportedAnnotation(image_id=key,source_format='dental_pipeline',source_dataset=dataset_name,
            original_class_name=item['class_name'],original_annotation_json=item,original_granularity='lesion',
            normalized_class=kind,normalized_annotation_json={'bbox':box,'fdi':item['association'].get('tooth_fdi'),
            'confidence':item['confidence'],'candidate':item['id']}))
    return fdis,kinds

app=create_app(settings)
from triple import register
register(app,ROOT,attach)
app.mount('/',StaticFiles(directory=ROOT/'studio/frontend/dist',html=True))
if __name__=='__main__':
    import uvicorn
    args=[Path(i).resolve() for i in sys.argv[1:] if not i.startswith('--')]
    ingest(args[0] if args else next(ROOT.glob('output/screening_research/final_demo/*/screening.json')))
    if '--import-only' not in sys.argv:
        if '--quiet' not in sys.argv:threading.Timer(2,webbrowser.open,args=['http://127.0.0.1:8768']).start()
        uvicorn.run(app,host='127.0.0.1',port=8768)
