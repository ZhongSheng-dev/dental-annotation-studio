import {useState,FormEvent} from 'react'
import {X} from 'lucide-react'
import {api} from '../api/client'
import {useStudioStore as useStudio,setStudio} from '../store/useStudioStore'
import {views,splits,Metadata} from '../types/studio'
import {Options} from './ImageSidebar'

export function ImportModal(){
 const s=useStudio()
 const [zip,setZip]=useState(false),[path,setPath]=useState(''),[busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const d=s.datasets.find(x=>x.id===s.dataset),report=d?.import_report_json
 function switchTab(useZip:boolean){
  setError('')
  setZip(useZip)
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  setError('')
  const form=new FormData(e.currentTarget)
  const field=(k:string)=>String(form.get(k)??'').trim()
  setBusy(true)
  try{
   const meta:Metadata={name:field('name'),source_version:field('version')||null,license:field('license')||null,
    default_view:field('view') as Metadata['default_view'],default_split:field('split') as Metadata['default_split'],
    class_mapping:JSON.parse(field('mapping')||'{}')}
   const result=await api.import(meta,zip?form.get('file') as File:path.trim())
   await s.init(result.dataset_id)
   setStudio({modal:'report'})
  }catch(err){setError(String(err))}finally{setBusy(false)}
 }
 return <div className="shade"><div role="dialog" aria-modal="true">
 <h2>{s.modal==='report'?'匯入報告':'匯入資料集'}<button disabled={busy} className="ml-auto" title="關閉" onClick={()=>setStudio({modal:undefined})}><X/></button></h2>
 {s.modal==='report'?report&&<>
 <h3>{d?.name}</h3><p>已匯入 {report.image_count} 張　重複 {report.exact_duplicates.length}　近似 {report.near_duplicates.length}　錯誤 {report.errors.length}</p>
 {report.errors.map((x,n)=><p className="warn" key={n}>{x}</p>)}</>:
 <form onSubmit={submit}><fieldset disabled={busy}>
 <div className="bar"><button type="button" aria-pressed={!zip} onClick={()=>switchTab(false)}>本機資料夾</button>
 <button type="button" aria-pressed={zip} onClick={()=>switchTab(true)}>上傳 ZIP</button></div>
 {zip?<input type="file" name="file" accept=".zip" required/>:<>
 <label>資料夾路徑<input required data-testid="import-folder-path" value={path} onChange={e=>setPath(e.target.value)}/></label>
 <button type="button" onClick={()=>setPath('D:\\SegmentAnyTooth\\examples')}>使用 SegmentAnyTooth 範例路徑</button></>}
 <label>資料集名稱<input required name="name" data-testid="import-dataset-name"/></label>
 <div className="fields"><label>版本<input name="version"/></label><label>授權<input name="license"/></label></div>
 <div className="fields"><label>預設視角<select name="view"><Options values={views}/></select></label>
 <label>預設分組<select name="split"><Options values={splits}/></select></label></div>
 <label>類別對應 JSON（選填）<textarea name="mapping" placeholder='{"0":"caries"}'/></label>
 {error&&<p className="warn">{error}</p>}
 <button className="primary" data-testid={zip?'submit-zip-import':'submit-folder-import'}>{busy?'匯入中…':'開始匯入'}</button>
 </fieldset></form>}
 </div></div>
}
