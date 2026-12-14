import {rows} from '../utils/fdi'
import {useStudioStore as useStudio,setStudio,tooth} from '../store/useStudioStore'
export function FdiOdontogram(){
 const s=useStudio(),t=tooth(s)
 function assign(n:number){
  if(t?.confirmed_fdi===n)return
  s.edit({entity:'teeth',id:t?.id,data:{mapping_status:'mapped',confirmed_fdi:n}})
 }
 return <section className="chart">
 <h3>FDI 牙位圖<button className="ml-auto" onClick={()=>setStudio({selected:undefined})}>＋ 新增牙位</button></h3>
 <div className="sides"><span>R　患者右側</span><span>患者左側　L</span></div>
 {rows.map((row,i)=><div className="arch" key={i}>
 <small>{['恆上','恆下','乳上','乳下'][i]}</small>
 {row.map(n=>{
  const marked=s.image?.teeth.filter(x=>x.confirmed_fdi===n)??[]
  return <button key={n} disabled={!s.image} data-testid={'odontogram-tooth-'+n}
   title={s.catalog.find(x=>x.fdi===n)?.zh_tw}
   className={marked.length>1?'duplicate':marked[0]?.presence_status==='missing'?'missing':marked.length?'marked':''}
   aria-pressed={t?.confirmed_fdi===n} onClick={()=>assign(n)}>{n}</button>
 })}<small/>
 </div>)}
 <small>{t?'點選牙位以變更 FDI':'點選牙位以新增無框紀錄'}　·　橘色為重複牙位</small>
 </section>
}
