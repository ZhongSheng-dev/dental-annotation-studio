import { useState } from 'react'
import { MousePointer2, ScanLine, SquareDashed, Check, Undo2, Redo2, Menu, FolderInput } from 'lucide-react'
import { useStudioStore as useStudio, setStudio } from '../store/useStudioStore'
import { Sheet } from './Sheet'

const modes = [
  ['quick', '快速判讀', MousePointer2],
  ['lesion', '畫病灶', ScanLine],
  ['manual', '畫牙齒', SquareDashed],
] as const

const SHORTCUTS = [
  ['[ / ]', '切換上一張／下一張影像'],
  ['1 / 2 / 3', '快速判讀／畫病灶／畫牙齒'],
  ['0', '雙畫布符合視窗'],
  ['Space + 拖曳', '同步平移雙畫布'],
  ['Ctrl + Z / Y', '復原／重做'],
  ['Delete', '刪除目前選取標註'],
  ['C / G', '快速模式標記齲齒／牙齦炎陽性'],
  ['Esc', '結束全螢幕檢視'],
]

export function TopToolbar() {
  const s = useStudio()
  const [menu, show] = useState(false)
  return (
    <header className="mast">
      <div className="flex items-center gap-3">
        <svg width="27" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" className="text-accent" aria-hidden>
          <path d="M14 5C4 0 1 7 5 15C7 19 6 25 9 25S11 15 14 15S16 25 19 25S21 19 23 15C27 7 24 0 14 5ZM10 4L17 7"/>
        </svg>
        <h1>牙科影像標註</h1>
        <span className="divider-v"/>
        <select
          aria-label="選擇資料集"
          data-testid="dataset-select"
          value={s.dataset}
          disabled={s.loading}
          onChange={(e) => s.init(e.target.value)}
          className="dataset"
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
          className={s.dataset ? 'btn-ghost' : 'btn-primary'}
          disabled={s.loading}
          data-testid="open-import-modal"
          onClick={() => setStudio({ modal: 'import' })}
        >
          <FolderInput className="w-4 h-4" />
          <span>匯入</span>
        </button>

      </div>
      <div className="tools" role="group" aria-label="標註模式">
        {modes.map(([mode, label, Icon], index) =>
          <button key={mode} title={label + ' (' + (index + 1) + ')'} data-testid={'mode-' + mode}
            aria-pressed={s.mode === mode} onClick={() => setStudio({ mode })}><Icon/>{label}</button>)}
      </div>
      <div className="flex items-center justify-end gap-2">
        <span className={'save ' + (s.failed ? 'text-clinical-caries' : '')} data-testid="save-status" aria-live="polite">
          {!s.failed && !s.pending && <Check className="text-accent"/>}
          {s.pending ? '儲存中...' : s.failed ? '儲存失敗' : '已自動儲存'}
        </span>
        <span className="divider-v"/>
        <button className="btn-icon" title="復原 (Ctrl+Z)" disabled={!s.past.length} onClick={s.undo}><Undo2/></button>
        <button className="btn-icon" title="重做 (Ctrl+Y)" disabled={!s.future.length} onClick={s.redo}><Redo2/></button>
        <button className="btn-icon" title="匯入報告與快捷鍵" onClick={() => show(true)}><Menu/></button>
      </div>
      {menu && <Sheet title="工作站" close={() => show(false)}>
        <button className="btn-secondary" disabled={!s.dataset} onClick={() => { show(false); setStudio({ modal: 'report' }) }}>匯入報告</button>
        <h2 className="my-4">鍵盤快捷鍵</h2>
        <dl>{SHORTCUTS.map(([key, action]) => <div className="flex justify-between py-1" key={key}><dt>{key}</dt><dd>{action}</dd></div>)}</dl>
        <p className="mt-5 text-ink-secondary">Phase 1 僅支援手動標註。AI 預標註規劃於 Phase 2。</p>
      </Sheet>}
    </header>
  )
}
