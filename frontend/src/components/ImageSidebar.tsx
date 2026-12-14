import {Images,Search} from 'lucide-react'
import {filtered,useStudioStore as useStudio,setStudio} from '../store/useStudioStore'
import {root} from '../api/client'
import {views,splits,stages} from '../types/studio'
export const names:Record<string,string>={
 unknown:'未知',upper:'上顎',lower:'下顎',front:'正面',left:'左側',right:'右側',
 train:'訓練',val:'驗證',test:'測試',unassigned:'未分配',draft:'草稿',reviewed:'已審閱',verified:'已確認',needs_review:'待複核',
 caries:'齲齒',gingivitis:'牙齦炎',other_visible_finding:'其他可見病灶',
 positive:'陽性',negative:'陰性',uncertain:'不確定',unobservable:'無法觀察',unreviewed:'未評估',
 mapped:'已對應',unmapped:'未對應',present:'存在',missing:'缺牙',visible:'可見',partially_visible:'部分可見',not_visible:'不可見',
 none:'無幾何',bbox:'矩形框',lesion:'病灶',whole_tooth:'整牙',gingival_region:'牙齦區域'
}
export function Options({values}:{values:readonly string[]}){
 return <>{values.map(v=><option key={v} value={v}>{names[v]??v}</option>)}</>
}
export function ImageSidebar(){
 const s=useStudio(),list=filtered(s)
 const filter=(key:string,value:string)=>setStudio({filters:{...s.filters,[key]:value}})
 return <aside>
 <h3><Images/>影像清單 <small className="ml-auto">{list.length} / {s.list.length}</small></h3>
 <label className="search"><Search/><input placeholder="搜尋檔名" value={s.filters.search} onChange={e=>filter('search',e.target.value)}/></label>
 <div className="filters">{(['view','split','status'] as const).map((key,i)=>
 <select key={key} value={s.filters[key]} onChange={e=>filter(key,e.target.value)}>
 <option value="">{['視角','分組','狀態'][i]}</option><Options values={[views,splits,stages][i]}/></select>)}</div>
 <div className="list">{list.map(i=><button key={i.id} title={i.relative_path} data-testid="image-list-item" aria-pressed={i.id===s.image?.id} onClick={()=>s.open(i.id)}>
 <img loading="lazy" src={root+'/images/'+i.id+'/thumbnail'}/>
 <div><strong>{i.relative_path.split('/').pop()}</strong>
 <small>{names[i.view]} · {i.dataset_split}</small>
 <em className={i.annotation_status}>{names[i.annotation_status]}</em>
 {!!i.duplicate_fdis.length&&<small className="warn"> ⚠ FDI {i.duplicate_fdis.join(',')}</small>}</div></button>)}
 {!list.length&&<p>{s.loading?'載入中…':'沒有符合的影像'}</p>}</div>
 </aside>
}
