import { useLayoutEffect, useRef, useState } from 'react'
import { Maximize, Minimize, Scan, ZoomIn, ZoomOut } from 'lucide-react'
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
      setStudio(!measured && image ? { size, view: fit(size, image) } : { size })
      measured = true
    })
    const target = ref.current?.querySelector('.surface')
    if (target) observer.observe(target)
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false)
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
      {/* Focused 36px Canvas Control Bar */}
      <div className="h-9 shrink-0 flex items-center gap-2 px-3 bg-surface-base border-b border-border-whisper select-none">
        {/* Viewport Controls */}
        <div className="flex items-center gap-0.5">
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
            className="mono-num text-[12px] text-ink-primary min-w-[48px] text-center"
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

        <span className="divider-v" />

        {/* Overlay Visibility Controls */}
        <div className="flex items-center gap-1" role="group" aria-label="疊圖顯示控制">
          {OVERLAY_TOGGLES.map(({ key, label }) => {
            const checked = s[key]
            return (
              <button
                key={key}
                type="button"
                aria-pressed={checked}
                onClick={() => setStudio({ [key]: !checked })}
                className={`h-6 px-2 rounded-[5px] text-[12px] font-medium transition-colors duration-150 border ${
                  checked
                    ? 'bg-accent-soft border-accent-focus text-ink-primary'
                    : 'bg-transparent border-transparent text-ink-secondary hover:bg-surface-interactive hover:text-ink-primary'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        {/* Opacity Slider with Numeric Readout */}
        <label className="flex items-center gap-2 ml-1 text-[12px] text-ink-secondary">
          <span>透明度</span>
          <input
            type="range"
            aria-label="疊圖透明度"
            min="0"
            max="1"
            step="0.05"
            value={s.opacity}
            onChange={(e) => setStudio({ opacity: +e.target.value })}
            className="w-20 xl:w-24 h-1.5 cursor-pointer"
          />
          <span className="mono-num text-[11.5px] text-ink-primary min-w-[34px] text-right">
            {Math.round(s.opacity * 100)}%
          </span>
        </label>

        {/* Contextual Lesion Type Selector */}
        {s.mode === 'lesion' && (
          <>
            <span className="divider-v" />
            <div className="flex items-center gap-1.5">
              <span className="text-[12px] text-ink-secondary">病灶類別</span>
              <select
                aria-label="繪製病灶類別"
                data-testid="lesion-type-select"
                value={s.kind}
                onChange={(e) => setStudio({ kind: e.target.value as Kind })}
                className="field-select h-7 w-auto text-[12px]"
              >
                <Options values={kinds} />
              </select>
            </div>
          </>
        )}

        {/* Right Edge: Fullscreen */}
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden xl:inline text-[11.5px] text-ink-muted">
            {s.mode === 'quick'
              ? '點選疊圖或牙位判讀'
              : s.mode === 'manual'
                ? '拖曳繪製手動牙齒框'
                : '拖曳繪製病灶框'}
            {' · Space 拖曳平移'}
          </span>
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
      <div ref={ref} className="flex-1 min-h-0 grid grid-cols-2 gap-px bg-border-whisper">
        <KonvaImagePane left bitmap={bitmap} />
        <KonvaImagePane bitmap={bitmap} />
      </div>
    </div>
  )
}
