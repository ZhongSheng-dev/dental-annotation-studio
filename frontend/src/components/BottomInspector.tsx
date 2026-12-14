import {Check,Trash2} from 'lucide-react'
import {useState,useEffect} from 'react'
import {tooth,lesion,setStudio,useStudioStore as useStudio} from '../store/useStudioStore'
import {Changes,Kind,kinds,views,splits,stages,statuses} from '../types/studio'
import {coords} from '../utils/coordinates'
import {allowed} from '../utils/fdi'
import {Options,names} from './ImageSidebar'
import {FdiOdontogram} from './FdiOdontogram'

function TextEdit({value,save,label}:{value:string|null;save:(v:string)=>void;label:string}){
 const [text,set]=useState(value??'')
 useEffect(()=>set(value??''),[value])
 return <input aria-label={label} placeholder={label} value={text} onChange={e=>set(e.target.value)}
  onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur()}}
  onBlur={()=>{if(text!==(value??''))save(text)}}/>
}
export function BottomInspector(){
 const s=useStudio(),i=s.image,t=tooth(s),l=lesion(s),r=t??l
 const patch=(data:Changes)=>s.edit({entity:t?'teeth':'lesions',id:r?.id,data})
 const meta=(data:Changes)=>s.edit({entity:'images',id:i?.id,data})
 const linked=i?.teeth.find(x=>x.id===l?.tooth_instance_id)
 const records=[...i?.teeth??[],...i?.lesions.filter(x=>x.granularity!=='tooth_level_only')??[]]
 return <footer>
 <FdiOdontogram/>
 <section>
 <h3>標註詳情<select aria-label="選取標註" value={s.selected??''} onChange={e=>setStudio({selected:e.target.value||undefined})}>
 <option value="">選取標註 ({records.length})</option>
 {records.map((x,n)=><option key={x.id} value={x.id}>{n+1} · {'confirmed_fdi' in x?'FDI '+(x.confirmed_fdi??'—'):names[x.lesion_type]}</option>)}</select>
 {r&&<><button title="確認目前標註並取消選取" onClick={()=>{
  if(t)patch({confirmed_fdi:t.confirmed_fdi,mapping_status:t.mapping_status})
  else if(l)patch({status:l.status})
  setStudio({selected:undefined})
 }}><Check/>確認</button>
 <button title="刪除" onClick={s.remove}><Trash2/></button></>}</h3>
 {t&&<>
 <div data-testid="inspector-fdi-name"><small>AI FDI —　</small><b>FDI {t.confirmed_fdi??'—'}　{t.fdi_zh_tw}</b>　{t.fdi_en}</div>
 <div className="fields">
 <label>對應<select value={t.mapping_status} onChange={e=>patch({mapping_status:e.target.value as typeof t.mapping_status,confirmed_fdi:null})}>
 {t.confirmed_fdi&&<option value="mapped">已對應</option>}<Options values={['unknown','unmapped']}/></select></label>
 <label>存在<select data-testid="tooth-presence-select" value={t.presence_status} onChange={e=>patch({presence_status:e.target.value as typeof t.presence_status})}><Options values={['present','missing','unknown']}/></select></label>
 <label>可見<select value={t.visibility_status} onChange={e=>patch({visibility_status:e.target.value as typeof t.visibility_status})}><Options values={['unknown','visible','partially_visible','not_visible']}/></select></label>
 <label>幾何<select value={t.geometry_type} onChange={e=>e.target.value==='none'?patch({geometry_type:'none'}):setStudio({mode:'manual'})}>
 <option value="none">無幾何</option><option value="bbox">{t.geometry_type==='none'?'手動畫框':'矩形框'}</option></select></label>
 </div></>}
 {l&&<>
 <div className="fields">
 <select value={l.lesion_type} onChange={e=>patch({lesion_type:e.target.value as Kind})}><Options values={kinds.filter(k=>allowed(k,l.granularity))}/></select>
 <select value={l.granularity} onChange={e=>patch({granularity:e.target.value as typeof l.granularity})}><Options values={['lesion','gingival_region','whole_tooth'].filter(g=>allowed(l.lesion_type,g))}/></select>
 <select value={l.status} onChange={e=>patch({status:e.target.value as typeof l.status})}><Options values={statuses}/></select>
 <select value={linked?.id??''} onChange={e=>patch({tooth_instance_id:e.target.value||null})}><option value="">未連結牙齒</option>{i?.teeth.map((x,n)=><option key={x.id} value={x.id}>#{n+1} FDI {x.confirmed_fdi??'—'}</option>)}</select>
 </div><p>{linked?.fdi_zh_tw} {linked?.fdi_en}　{Object.values(coords(l)).map(v=>v?.toFixed(1)).join(', ')} px</p></>}
 {r?<TextEdit key={r.id} value={r.notes} save={notes=>patch({notes})} label="臨床備註"/>:<p>從清單選取標註、點選牙位或手動畫框。</p>}
 <div className="fields metadata" key={i?.id}>
 {i&&<>{(['view','dataset_split','annotation_status'] as const).map((key,n)=><label key={key}>{['視角','分組','審閱'][n]}
 <select value={i[key]} onChange={e=>meta({[key]:e.target.value})}><Options values={[views,splits,stages][n]}/></select></label>)}
 <TextEdit label="受試者代碼" value={i.external_subject_key} save={v=>meta(v.trim()?{external_subject_key:v.trim()}:{subject_id:null})}/></>}
 </div>
 </section>
 <section><h3>快速判讀 <small>牙齒層級</small></h3>
 {(['caries','gingivitis'] as const).map(k=><div key={k} className={'finding '+k}>
 <b>{names[k]} · {k==='caries'?'Caries':'Gingivitis'}</b>
 <div>{statuses.map(status=><button key={status} disabled={!t} data-testid={'quick-'+k+'-'+status}
 aria-pressed={!!t&&(t.findings[k]?.status??'unreviewed')===status} onClick={()=>s.quick(k,status)}>{names[status]}</button>)}</div></div>)}
 <button disabled={!t||t.geometry_type!=='bbox'} onClick={()=>t&&s.edit({entity:'lesions',data:{...coords(t),lesion_type:'caries',granularity:'whole_tooth',tooth_instance_id:t.id,status:'positive'}})}>＋ 使用牙齒框標記整牙齲齒</button>
 </section></footer>
}
