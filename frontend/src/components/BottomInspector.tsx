import { useState, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Images, Info } from 'lucide-react'
import { filtered, pendingImage, setStudio } from '../store/useStudioStore'
import { Sheet } from './Sheet'
import { ImageSidebar } from './ImageSidebar'
import { useStudioStore as useStudio } from '../store/useStudioStore'
import { Changes, views, splits, stages } from '../types/studio'
import { Options, names } from './ImageSidebar'

export function TextEdit({
  value,
  save,
  label,
}: {
  value: string | null
  save: (v: string) => void
  label: string
}) {
  const [text, set] = useState(value ?? '')
  useEffect(() => set(value ?? ''), [value])
  return (
    <input
      aria-label={label}
      placeholder={label}
      value={text}
      onChange={(e) => set(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
      }}
      onBlur={() => {
        if (text !== (value ?? '')) save(text)
      }}
      className="field-control"
    />
  )
}

export function BottomInspector() {
  const s = useStudio()
  const i = s.image
  const [panel, open] = useState('')
  const close = () => open('')
  const list = filtered(s)
  const index = list.findIndex(x => x.id === i?.id)
  const meta = (data: Changes) => s.edit({ entity: 'images', id: i?.id, data })
  return (
    <footer className="dock">
      <div className="navigator">
        <button className="btn-icon" title="上一張影像" disabled={index === 0 || !list.length} onClick={() => s.step(-1)}><ChevronLeft/></button>
        <button className="browse" data-testid="browse" onClick={() => open('images')}>
          <Images/>
          <span className="truncate">{i?.relative_path?.split('/').pop() ?? '影像清單'}</span>
          <span className="text-ink-secondary">{index < 0 ? '–' : index + 1} / {list.length}</span>
        </button>
        <button className="btn-icon" title="下一張影像" disabled={!list.length || index === list.length - 1} onClick={() => s.step(1)}><ChevronRight/></button>
        <button className="btn-ghost col-span-3" disabled={!i} data-testid="tab-metadata" onClick={() => open('meta')}>
          <Info/>影像資訊 {i && ' · ' + names[i.view] + ' · ' + names[i.annotation_status]}
        </button>
        <button className="btn-secondary" aria-pressed={s.pendingOnly} onClick={()=>setStudio({pendingOnly:!s.pendingOnly})}>
          待審查佇列 · {s.list.filter(pendingImage).length}</button>
        <button className="btn-ghost" title="Shift+]" onClick={s.nextImage}>下一張待審查影像</button>
        <button className="btn-primary" disabled={!i||s.loading||!!s.pending||s.failed} onClick={s.finish}>完成本圖並下一張</button>
      </div>
      {panel === 'images' && <Sheet title="影像清單" close={close}><ImageSidebar close={close}/></Sheet>}
      {panel === 'meta' && i && <Sheet title="影像資訊" close={close}>
        <p className="mb-4 break-words">{i.relative_path}　{i.width} × {i.height} px</p>
        <div className="grid grid-cols-2 gap-4">
          {(
            [
              ['view', '影像視角', views],
              ['dataset_split', '資料分組', splits],
              ['annotation_status', '審閱狀態', stages],
            ] as const
          ).map(([key, label, opts]) => (
            <label key={key} className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
              <span>{label}</span>
              <select
                aria-label={label}
                data-testid={`image-${key}-select`}
                value={i[key]}
                onChange={(e) => meta({ [key]: e.target.value })}
                className="field-select"
              >
                <Options values={opts} />
              </select>
            </label>
          ))}
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>受試者代碼</span>
            <TextEdit
              label="受試者代碼"
              value={i.external_subject_key}
              save={(v) =>
                meta(v.trim() ? { external_subject_key: v.trim() } : { subject_id: null })
              }
            />
          </label>
        </div>
      </Sheet>}
    </footer>
  )
}
