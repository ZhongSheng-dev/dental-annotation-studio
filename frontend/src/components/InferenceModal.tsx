import { useState } from 'react'
import { running, setStudio, useStudioStore } from '../store/useStudioStore'
import { views } from '../types/studio'
import { Options, names } from './ImageSidebar'
import { Sheet } from './Sheet'

export function InferenceModal() {
  const s = useStudioStore()
  const status = s.inferenceStatus!
  const image = s.image!
  const job = s.activeJob
  const [mock, setMock] = useState(running(job) ? !!job?.is_mock : status.default_mode === 'mock')
  const [view, setView] = useState(image.view)
  const [force, setForce] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const close = () => setStudio({modal:undefined})
  const disabled = busy || running(job) || (!mock && !status.real_adapter_available)
  const options = {use_mock:mock, force_rerun:force}
  async function execute(action:()=>Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch(e) { setError(String(e)) } finally { setBusy(false) }
  }
  return <Sheet title="SegmentAnyTooth · AI 預標註" close={close} busy={busy}>
    <div className="grid gap-4">
      <div className="tools w-fit">
        <button disabled={busy||running(job)} aria-pressed={!mock} onClick={()=>setMock(false)}>Real Mode</button>
        <button disabled={busy||running(job)} aria-pressed={mock} onClick={()=>setMock(true)}>Mock Mode</button>
      </div>
      {mock ? <p className="mock-note">Mock Mode · 僅產生模擬資料，請勿用於臨床判讀。</p> :
        <p>{status.real_adapter_available ? 'Real Mode · '+(status.gpu_name || 'CPU') :
          '模型或相依套件未就緒 '+status.missing_weights.join('、')}</p>}
      <label><input type="checkbox" checked={force} onChange={e=>setForce(e.target.checked)}/> 強制重新推論（取代未審核的 AI 牙齒）</label>
      <h2 className="break-all">目前影像 · {image.relative_path}</h2>
      {image.view==='unknown' ? <label>請先選擇拍攝視角
        <select className="field-select" data-testid="inference-view" value={view}
          onChange={e=>setView(e.target.value as typeof view)}><Options values={views}/></select>
      </label> : <p>拍攝視角 · {names[image.view]}</p>}
      <button className="btn-primary" data-testid="run-inference" disabled={disabled || view==='unknown'}
        onClick={()=>execute(async()=>{await s.runInference(options,view); close()})}>
        {busy ? '處理中…' : '執行單張預標註'}</button>
      <h2>整個資料集 · {s.list.length} 張</h2>
      {!mock && s.list.some(i=>i.view==='unknown') && <p>請先在影像資訊設定視角。未知視角的影像會推論失敗。</p>}
      {job && <div aria-live="polite">
        <p>{job.is_mock?'Mock Mode':'Real Mode'} · {job.status} · 成功 {job.completed} · 快取 {job.skipped} · 失敗 {job.failed_count} / {job.total}</p>
        <progress className="w-full accent-accent" max={job.total||1} value={job.completed+job.failed_count+job.skipped}/>
        {job.errors.length>0 && <details><summary>查看錯誤</summary>{job.errors.map(e=><p key={e.image_id}>{s.list.find(i=>i.id===e.image_id)?.relative_path??e.image_id} · {e.error}</p>)}</details>}
      </div>}
      {running(job) ? <button className="btn-secondary" disabled={busy||job?.status==='cancelled'}
        onClick={()=>execute(s.cancelBatchInference)}>取消批次預標註</button> :
        <button className="btn-secondary" disabled={disabled} onClick={()=>execute(()=>s.startBatchInference(options))}>開始批次預標註</button>}
      {error && <p role="alert" className="break-words">{error}</p>}
    </div>
  </Sheet>
}
