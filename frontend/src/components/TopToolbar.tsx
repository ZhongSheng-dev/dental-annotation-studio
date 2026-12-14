import { useState, useRef, useEffect } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FolderInput,
  Keyboard,
  Loader2,
  Redo2,
  Undo2,
} from 'lucide-react'
import { filtered, useStudioStore as useStudio, setStudio } from '../store/useStudioStore'

const MODES = [
  { id: 'quick' as const, key: '1', label: '快速牙齒' },
  { id: 'lesion' as const, key: '2', label: '詳細病灶' },
  { id: 'manual' as const, key: '3', label: '手動牙齒' },
]

const SHORTCUTS = [
  ['[ / ]', '切換上一張／下一張影像'],
  ['1 / 2 / 3', '快速牙齒／詳細病灶／手動牙齒'],
  ['0', '雙畫布符合視窗'],
  ['Space + 拖曳', '同步平移雙畫布'],
  ['Ctrl + Z / Y', '復原／重做'],
  ['Delete', '刪除目前選取標註'],
  ['C / G', '快速模式標記齲齒／牙齦炎陽性'],
  ['Esc', '結束全螢幕檢視'],
]

export function TopToolbar() {
  const s = useStudio()
  const list = filtered(s)
  const idx = list.findIndex((i) => i.id === s.image?.id)
  const done = s.list.filter((i) => ['verified', 'reviewed'].includes(i.annotation_status)).length
  const total = s.list.length
  const [showKeys, setShowKeys] = useState(false)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showKeys) return
    const close = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowKeys(false)
      }
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowKeys(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [showKeys])

  const saveLabel = s.pending ? '儲存中...' : s.failed ? '儲存失敗' : '已自動儲存'

  return (
    <header className="h-12 shrink-0 flex items-center gap-2.5 px-3 bg-surface-base border-b border-border-whisper select-none">
      {/* Brand + Honest Phase Badge */}
      <div className="flex items-center gap-2 shrink-0">
        <Activity className="w-[18px] h-[18px] text-accent shrink-0" />
        <span className="text-[14px] font-semibold tracking-[-0.01em] text-ink-primary whitespace-nowrap">
          <span className="hidden xl:inline">牙科影像標註工作站</span>
          <span className="xl:hidden">牙科標註</span>
        </span>
        <span
          title="目前為 Phase 1 手動標註階段，SegmentAnyTooth AI 預標註將於 Phase 2 啟用"
          className="hidden lg:inline-flex items-center h-5 px-2 rounded-full bg-surface-elevated border border-border-whisper text-[11px] font-medium text-ink-secondary whitespace-nowrap"
        >
          Phase 1 · 手動標註
        </span>
      </div>

      <span className="divider-v" />

      {/* Image Stepping */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          className="btn-icon"
          title="上一張影像 ([)"
          aria-label="上一張影像"
          disabled={list.length <= 1}
          onClick={() => s.step(-1)}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="mono-num text-[12px] text-ink-secondary min-w-[44px] text-center">
          {list.length ? `${idx + 1}/${list.length}` : '0/0'}
        </span>
        <button
          type="button"
          className="btn-icon"
          title="下一張影像 (])"
          aria-label="下一張影像"
          disabled={list.length <= 1}
          onClick={() => s.step(1)}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Workflow Mode Switcher */}
      <div className="segmented-track shrink-0" role="group" aria-label="標註模式">
        {MODES.map((m) => {
          const active = s.mode === m.id
          return (
            <button
              key={m.id}
              type="button"
              data-testid={`mode-${m.id}`}
              aria-pressed={active}
              onClick={() => setStudio({ mode: m.id })}
              className={`segmented-item ${active ? 'segmented-item-active' : ''}`}
            >
              <span
                className={`mono-num text-[10.5px] px-1 rounded ${
                  active ? 'bg-surface-well/20 text-surface-well' : 'bg-surface-interactive text-ink-muted'
                }`}
              >
                {m.key}
              </span>
              <span>{m.label}</span>
            </button>
          )
        })}
      </div>

      {/* Right Utility Cluster */}
      <div className="ml-auto flex items-center gap-2 min-w-0">
        {/* Dataset Selector + Single Primary CTA */}
        <select
          aria-label="選擇資料集"
          data-testid="dataset-select"
          value={s.dataset}
          disabled={s.loading}
          onChange={(e) => s.init(e.target.value)}
          className="field-select w-[140px] lg:w-[175px] xl:w-[210px] shrink"
        >
          {!s.dataset && <option value="">尚無資料集</option>}
          {s.datasets.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn-primary shrink-0"
          disabled={s.loading}
          data-testid="open-import-modal"
          onClick={() => setStudio({ modal: 'import' })}
        >
          <FolderInput className="w-4 h-4" />
          <span>匯入</span>
        </button>

        <span className="divider-v" />

        {/* Progress */}
        <div
          className="hidden lg:flex items-center gap-2 shrink-0 text-[12px] text-ink-secondary"
          title={`已完成審閱 ${done} / ${total} 張`}
        >
          <span className="mono-num">
            {done}/{total}
          </span>
          <div className="hidden 2xl:block w-14 h-1.5 rounded-full bg-surface-elevated overflow-hidden">
            <div
              className="h-full bg-clinical-verified transition-all duration-150"
              style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }}
            />
          </div>
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            className="btn-icon"
            title="復原 (Ctrl+Z)"
            aria-label="復原"
            disabled={!s.past.length}
            onClick={s.undo}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title="重做 (Ctrl+Y)"
            aria-label="重做"
            disabled={!s.future.length}
            onClick={s.redo}
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* 3-State Semantic Save Status */}
        <div
          data-testid="save-status"
          aria-live="polite"
          className={`flex items-center justify-center gap-1.5 min-w-[92px] h-7 px-2 rounded-full text-[12px] font-medium shrink-0 ${
            s.failed
              ? 'bg-clinical-cariesSoft text-clinical-caries'
              : s.pending
                ? 'bg-accent-soft text-accent'
                : 'text-clinical-verified'
          }`}
        >
          {s.failed ? (
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          ) : s.pending ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="whitespace-nowrap">{saveLabel}</span>
        </div>

        <span className="divider-v" />

        {/* Quiet Secondary Actions */}
        <div className="flex items-center gap-0.5 shrink-0" ref={popoverRef}>
          <button
            type="button"
            className="btn-icon"
            title="檢視匯入報告"
            aria-label="匯入報告"
            disabled={!s.dataset}
            onClick={() => setStudio({ modal: 'report' })}
          >
            <FileText className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="btn-icon"
            title="資料集匯出將於 Phase 4 開放"
            aria-label="匯出資料集（後續階段開放）"
            disabled
          >
            <Download className="w-4 h-4" />
          </button>
          <div className="relative">
            <button
              type="button"
              className="btn-icon"
              title="鍵盤快捷鍵"
              aria-label="鍵盤快捷鍵"
              aria-expanded={showKeys}
              onClick={() => setShowKeys((v) => !v)}
            >
              <Keyboard className="w-4 h-4" />
            </button>
            {showKeys && (
              <div className="absolute right-0 top-9 z-30 w-72 rounded-lg border border-border-strong bg-surface-elevated p-3.5 shadow-overlay">
                <div className="text-[12px] font-semibold text-ink-primary mb-2.5">鍵盤快捷鍵</div>
                <dl className="space-y-1.5 text-[12px]">
                  {SHORTCUTS.map(([combo, desc]) => (
                    <div key={combo} className="flex items-center justify-between gap-3">
                      <dt className="mono-num px-1.5 py-0.5 rounded bg-surface-base border border-border-whisper text-[11px] text-ink-primary">
                        {combo}
                      </dt>
                      <dd className="text-ink-secondary text-right">{desc}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
