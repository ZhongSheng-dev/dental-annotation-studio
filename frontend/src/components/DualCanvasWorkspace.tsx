import { Sheet } from './Sheet'
import { useLayoutEffect, useRef, useState } from 'react'
import { Layers, Maximize, Minimize, Scan, ZoomIn, ZoomOut } from 'lucide-react'
import { useStudioStore as useStudio, setStudio } from '../store/useStudioStore'
import { fit, zoom } from '../utils/coordinates'
import { root } from '../api/client'
import { KonvaImagePane } from './KonvaImagePane'
import { Options } from './ImageSidebar'
import { kinds, Kind } from '../types/studio'

const OVERLAY_TOGGLES = [
  { key: 'labels' as const, label: 'FDI' },
  { key: 'boxes' as const, label: '牙齒框' },
  { key: 'lesions' as const, label: '病灶框' },
]

export function DualCanvasWorkspace() {
  const s = useStudio()
  const id = s.image?.id
  const ref = useRef<HTMLDivElement>(null)
  const [layers, display] = useState(false)
  const [full, toggle] = useState(false)
  const [bitmap, load] = useState<HTMLImageElement>()

  useLayoutEffect(() => {
    load(undefined)
    if (!id) return
    const img = new Image()
    img.onload = () => load(img)
    img.onerror = () => setStudio({ error: '無法讀取原始影像' })
    img.src = `${root}/images/${id}/file`
    return () => {
      img.onload = img.onerror = null
    }
  }, [id])

  useLayoutEffect(() => {
    let measured = false
    const observer = new ResizeObserver(([{ contentRect: r }]) => {
      const size = { width: Math.floor(r.width), height: Math.floor(r.height) }
      if (!size.width || !size.height) return
      const { image, size: previous } = useStudio.getState()
      if (measured && previous.width === size.width && previous.height === size.height) return
      setStudio(image ? { size, view: fit(size, image) } : { size })
      measured = true
    })
    const target = ref.current?.querySelector('.surface')
    if (target) observer.observe(target)
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) toggle(false)
    }
    window.addEventListener('keydown', exit)
    return () => {
      observer.disconnect()
      window.removeEventListener('keydown', exit)
    }
  }, [])

  function adjust(factor: number) {
    setStudio({
      view: zoom(s.view, { x: s.size.width / 2, y: s.size.height / 2 }, factor),
    })
  }

  return (
    <div
      className={
        full
          ? 'fixed inset-0 z-20 flex flex-col bg-surface-well'
          : 'flex-1 min-w-0 min-h-0 flex flex-col bg-surface-well'
      }
    >
      <div className="hud">
        <div className="flex items-center gap-3">
          {s.mode === 'lesion' &&
            <select aria-label="繪製病灶類別" data-testid="lesion-type-select" className="field-select w-auto"
              value={s.kind} onChange={e => setStudio({ kind: e.target.value as Kind })}><Options values={kinds}/></select>}
          {s.space ? '拖曳平移雙圖' : s.mode === 'quick' ? '點選右圖標註，或新增牙位開始判讀'
            : s.mode === 'manual' ? '在任一影像拖曳畫牙齒框，再指定牙位' : '在任一影像拖曳畫病灶框'}
        </div>
        {/* Viewport Controls */}
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title="縮小"
            aria-label="縮小"
            onClick={() => adjust(0.8)}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span
            data-testid="zoom-level"
            className="mono-num text-[14px] text-ink-primary min-w-[48px] text-center"
          >
            {+(100 * s.view.scale).toFixed(1)}%
          </span>
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title="放大"
            aria-label="放大"
            data-testid="zoom-in-btn"
            onClick={() => adjust(1.25)}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title="符合視窗 (0)"
            aria-label="符合視窗"
            data-testid="zoom-fit-btn"
            onClick={s.fit}
          >
            <Scan className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-3">
          <span className="text-ink-muted">Space 拖曳平移</span>
          <button className="btn-ghost" onClick={() => display(true)}><Layers/>圖層</button>
          {layers && <Sheet title="疊圖顯示" close={() => display(false)} width={340}>
            {OVERLAY_TOGGLES.map(({key, label}) =>
              <label key={key} className="flex items-center gap-3 py-2">
                <input type="checkbox" checked={s[key]} onChange={() => setStudio({[key]: !s[key]})}/>{label}
              </label>)}
            <label className="flex gap-3 mt-4">不透明度
              <input type="range" min="0" max="1" step="0.05" value={s.opacity} onChange={e => setStudio({opacity: +e.target.value})}/>
              {Math.round(100*s.opacity)}%
            </label>
          </Sheet>}
          <button
            type="button"
            className="btn-icon h-7 w-7"
            title={full ? '結束全螢幕 (Esc)' : '全螢幕'}
            aria-label={full ? '結束全螢幕' : '全螢幕'}
            onClick={() => toggle(!full)}
          >
            {full ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Synchronized Dual Panes */}
      <div ref={ref} className="flex-1 min-h-0 grid grid-cols-2 bg-surface-well">
        <KonvaImagePane left bitmap={bitmap} />
        <KonvaImagePane bitmap={bitmap} />
      </div>
    </div>
  )
}
