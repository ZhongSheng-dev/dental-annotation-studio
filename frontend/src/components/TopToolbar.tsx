import {Activity,FolderInput,FileText,Download,Undo2,Redo2,ChevronLeft,ChevronRight,Keyboard,CheckCircle2} from 'lucide-react'
import {filtered,useStudioStore as useStudio,setStudio} from '../store/useStudioStore'
export function TopToolbar(){
 const s=useStudio(),list=filtered(s),idx=list.findIndex(i=>i.id===s.image?.id)
 const done=s.list.filter(i=>['verified','reviewed'].includes(i.annotation_status)).length
 return <header>
 <div className="bar brand">
 <Activity/><strong>牙科影像標註工作站</strong>
 <span className="phase">Phase 1　人工標註 · AI 推論自 Phase 2 開始</span>
 <select className="ml-auto" data-testid="dataset-select" value={s.dataset} disabled={s.loading} onChange={e=>s.init(e.target.value)}>
 {!s.dataset&&<option>尚無資料集</option>}
 {s.datasets.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>
 <button className="primary" disabled={s.loading} data-testid="open-import-modal" onClick={()=>setStudio({modal:'import'})}><FolderInput/>匯入</button>
 <button disabled={!s.dataset} onClick={()=>setStudio({modal:'report'})}><FileText/>匯入報告</button>
 <button disabled title="後續階段開放"><Download/>匯出</button>
 <details><summary title="快捷鍵"><Keyboard/></summary><div>快捷鍵<br/>[ / ]　切換影像<br/>1 / 2 / 3　切換模式<br/>0　符合視窗<br/>空白鍵＋拖曳　平移<br/>Ctrl + Z / Y　復原 / 重做<br/>Delete　刪除標註<br/>C / G　快速標記齲齒 / 牙齦炎</div></details>
 </div>
 <div className="bar workflow">
 <button title="上一張" onClick={()=>s.step(-1)}><ChevronLeft/></button>{idx+1} / {list.length}
 <button title="下一張" onClick={()=>s.step(1)}><ChevronRight/></button>
 <div className="tabs">{(['quick','lesion','manual'] as const).map((mode,n)=><button key={mode} data-testid={'mode-'+mode} aria-pressed={mode===s.mode} onClick={()=>setStudio({mode})}>
 <small>{n+1}</small>{['快速牙齒','詳細病灶','手動牙齒'][n]}</button>)}</div>
 <span className="ml-auto">已審閱 {done} / {s.list.length}</span><progress max={s.list.length||1} value={done}/>
 <button title="復原" disabled={!s.past.length} onClick={s.undo}><Undo2/></button>
 <button title="重做" disabled={!s.future.length} onClick={s.redo}><Redo2/></button>
 <span className={'save '+(s.failed?'warn':'')} data-testid="save-status"><CheckCircle2/>{s.pending?'儲存中...':s.failed?'儲存失敗':'已自動儲存'}</span>
 </div></header>
}

