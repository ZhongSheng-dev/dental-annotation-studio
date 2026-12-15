import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ExportPreview } from '../types/studio'
import { setStudio, useStudioStore } from '../store/useStudioStore'
import { Sheet } from './Sheet'

export function ExportModal(){
  const image = useStudioStore(s=>s.image)!
  const [preview,setPreview] = useState<ExportPreview>()
  const [whole,setWhole] = useState(false)
  const [masks,setMasks] = useState(true)
  const [mock,setMock] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  useEffect(()=>{
    let live = true
    setPreview(undefined)
    setError('')
    api.exportLabel(image.id,whole).then(p=>{if(live)setPreview(p)})
      .catch(e=>{if(live)setError(String(e))})
    return ()=>{live=false}
  },[image,whole])
  async function download(){
    setBusy(true)
    setError('')
    try {
      const result = await api.exportPerImage(image.dataset_id,{include_whole_tooth:whole,include_fdi_masks:masks,allow_mock:mock})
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
      {preview ? <>
        <details><summary>{preview.yolo_filename} · {preview.yolo_lines.length ? preview.yolo_lines.length+' 筆' :
          preview.yolo_eligible_for_negative ? '陰性空檔' : '無符合條件的框，略過'}</summary>
          <pre>{preview.yolo_lines.join('\n')}</pre></details>
        <details><summary>{preview.json_filename}</summary><pre>{JSON.stringify(preview.annotation_json,null,2)}</pre></details>
        <p>有效 FDI 遮罩 · {preview.has_valid_mask?'有':'無'}</p>
      </> : !error && <p>讀取中…</p>}
      <h2 className="mt-2">整個資料集</h2>
      <label><input type="checkbox" checked={whole} onChange={e=>setWhole(e.target.checked)}/> 包含整牙框</label>
      <label><input type="checkbox" checked={masks} onChange={e=>setMasks(e.target.checked)}/> 包含 FDI 遮罩 PNG</label>
      <label><input type="checkbox" checked={mock} onChange={e=>setMock(e.target.checked)}/> 允許模擬資料（Mock Mode）</label>
      {mock && <p className="mock-note">預覽不含模擬資料。ZIP 可含模擬標註，遮罩仍限真實資料。</p>}
      <button data-testid="download-zip" className="btn-primary" onClick={download}>{busy?'正在匯出…':'下載資料集 ZIP'}</button>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  </Sheet>
}
