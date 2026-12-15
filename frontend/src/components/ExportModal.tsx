import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ExportPreview, ExportSummary, ExportMode } from '../types/studio'
import { setStudio, useStudioStore } from '../store/useStudioStore'
import { names } from './ImageSidebar'
import { Sheet } from './Sheet'

export function ExportModal(){
  const image = useStudioStore(s=>s.image)!
  const [preview,setPreview] = useState<ExportPreview>()
  const [mode,setMode] = useState<ExportMode>('annotation_backup')
  const [summary,setSummary] = useState<ExportSummary>()
  const [selected,setSelected] = useState(['caries'])
  const classes = mode==='yolo_custom' ? selected : undefined
  const backup = mode==='annotation_backup'
  const [masks,setMasks] = useState(true)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  useEffect(()=>{
    let live = true
    setPreview(undefined)
    setError('')
    setSummary(undefined)
    if(classes?.length===0){setError('請至少選擇一個類別');return}
    Promise.all([api.exportLabel(image.id,mode,classes),api.exportSummary(image.dataset_id,mode,classes)])
      .then(([p,d])=>{if(live){setPreview(p);setSummary(d)}})
      .catch(e=>{if(live)setError(String(e))})
    return ()=>{live=false}
  },[image,mode,classes])
  async function download(){
    setBusy(true)
    setError('')
    try {
      const result = await api.exportPerImage(image.dataset_id,{export_mode:mode,target_classes:classes,include_fdi_masks:backup && masks})
      const url = URL.createObjectURL(await api.download(result.export_id))
      const link = document.createElement('a')
      link.href = url
      link.download = result.export_id+'.zip'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),60000)
    } catch(e){setError(String(e))} finally {setBusy(false)}
  }
  return <Sheet title="逐張匯出 · 目前影像預覽" busy={busy} close={()=>setStudio({modal:undefined})}>
    <fieldset disabled={busy} className="grid gap-3 min-w-0">
      <div className="tools">
        <button aria-pressed={backup} onClick={()=>setMode('annotation_backup')}>標註備份</button>
        <button aria-pressed={!backup} onClick={()=>setMode('yolo_caries')}>YOLO 訓練匯出</button>
      </div>
      {!backup && <select aria-label="訓練類別" value={mode} onChange={e=>setMode(e.target.value as ExportMode)}>
        <optgroup label="單類切分">
        <option value="yolo_caries">齲齒單類</option>
        <option value="yolo_gingivitis">牙齦炎單類</option>
        <option value="yolo_periodontitis">牙周病單類</option>
        </optgroup>
        <optgroup label="多類混用">
        <option value="yolo_combined">齲齒 + 牙齦炎</option>
        <option value="yolo_composite">齲齒 + 牙齦炎 + 牙周病</option>
        <option value="yolo_custom">自選類別組合</option>
        </optgroup>
      </select>}
      {classes && <div className="flex flex-wrap gap-3">
        {['caries','gingivitis','periodontitis','retained_root'].map(c=>
          <label key={c}><input type="checkbox" checked={classes.includes(c)}
            onChange={e=>setSelected(e.target.checked?[...classes,c]:classes.filter(v=>v!==c))}/> {names[c]}</label>)}
      </div>}
      {preview && summary && summary.export_mode===mode ? <>
        <h2>{image.relative_path}</h2>
        {backup ? <>
          <details><summary>{preview.json_filename}</summary><pre>{JSON.stringify(preview.annotation_json,null,2)}</pre></details>
          <p>有效 FDI 遮罩 · {preview.has_valid_mask?'有':'無'}</p>
          <label><input type="checkbox" checked={masks} onChange={e=>setMasks(e.target.checked)}/> 包含 FDI 遮罩 PNG</label>
          <p>備份全部 {summary.images.length} 張標註，含草稿與來源標註。</p>
        </> : <>
          <p>{summary.target_classes.map((c,i)=>i+': '+names[c]).join(' · ')}</p>
          {summary.training_readiness.warnings.map(w=><p key={w} className="text-amber-700">{w}</p>)}
          {preview.eligible ? <details><summary>{preview.yolo_filename} · {preview.yolo_lines.length ? preview.yolo_lines.length+' 筆':'陰性空檔'}</summary>
            <pre>{preview.yolo_lines.join('\n')}</pre></details> :
            <p>略過 · {preview.skip_reasons.map(r=>r.message).join('、')}</p>}
          <h2>整個資料集</h2>
          <p>可匯出 {summary.exported_positive+summary.exported_negative} · 陽性 {summary.exported_positive} · 陰性 {summary.exported_negative} · 略過 {summary.skipped}</p>
          <div className="max-h-40 overflow-auto">{summary.images.filter(i=>i.status==='skipped').map(i=>
            <p key={i.relative_path}>{i.relative_path} · {i.skip_reasons.map(r=>r.message).join('、')}</p>)}</div>
        </>}
      </> : !error && <p>讀取中…</p>}
      <button disabled={!preview} data-testid="download-zip" className="btn-primary" onClick={download}>{busy?'正在匯出…':'下載資料集 ZIP'}</button>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  </Sheet>
}
