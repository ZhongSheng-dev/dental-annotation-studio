import { useState } from 'react'
import { MousePointer2, ScanLine, SquareDashed, Check, Undo2, Redo2, Menu, PanelRight, FolderInput } from 'lucide-react'
import { useStudioStore as useStudio, setStudio, mockActive, running } from '../store/useStudioStore'
import { Sheet } from './Sheet'

const modes = [
  ['quick', '快速判讀', MousePointer2],
  ['lesion', '畫病灶', ScanLine],
  ['manual', '畫牙齒', SquareDashed],
] as const

const SHORTCUTS = [
  ['[ / ]', '切換上一張／下一張影像'],
  ['1 / 2 / 3', '快速判讀／畫病灶／畫牙齒'],
  ['0', '符合視窗'],
  ['Space + 拖曳', '平移畫布'],
  ['Ctrl + Z / Y', '復原／重做'],
  ['A', '接受所選 AI 牙位'],
  ['Shift + ]', '下一張待審查影像'],
  ['Delete', '拒絕 AI 牙位或刪除手動標註'],
  ['D', '切換單畫布／雙畫布'],
  ['按住 H', '暫時隱藏疊圖'],
  ['Q / E', '上一顆／下一顆'],
  ['N', '下一顆待審'],
  ['Enter', '確認並下一顆（不補填判讀）'],
  ['C / G', '所選牙齒的齲齒／牙齦炎陽性'],
  ['Shift+C / Shift+G', '齲齒／牙齦炎陰性'],
  ['Esc', '關閉對話框／結束全螢幕'],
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

        <button className="btn-secondary" disabled={!s.inferenceStatus||!s.image||s.loading||!!s.pending}
          data-testid="open-inference-modal" onClick={()=>setStudio({modal:'inference'})}>AI 預標註{running(s.activeJob)?' · 執行中':''}</button>
        <button className="btn-ghost" disabled={!s.image||s.loading||!!s.pending||running(s.activeJob)}
          data-testid="open-export-modal" onClick={()=>setStudio({modal:'export'})}>匯出</button>
      </div>
      <div className="tools" role="group" aria-label="標註模式">
        {modes.map(([mode, label, Icon], index) =>
          <button key={mode} title={label + ' (' + (index + 1) + ')'} data-testid={'mode-' + mode}
            aria-pressed={s.mode === mode} onClick={() => setStudio({ mode })}><Icon/>{label}</button>)}
      </div>
      <div className="flex items-center justify-end gap-2">
        {mockActive(s) && <span className="mock-note">Mock Mode</span>}
        <span className={'save ' + (s.failed ? 'text-clinical-caries' : '')} data-testid="save-status" aria-live="polite">
          {!s.failed && !s.pending && <Check className="text-accent"/>}
          {s.pending ? '儲存中...' : s.failed ? '儲存失敗' : '已自動儲存'}
        </span>
        <span className="divider-v"/>
        <button className="btn-icon" title="復原 (Ctrl+Z)" disabled={!s.past.length} onClick={s.undo}><Undo2/></button>
        <button className="btn-icon" title="重做 (Ctrl+Y)" disabled={!s.future.length} onClick={s.redo}><Redo2/></button>
        <button className="btn-icon" data-testid="inspector-toggle" title="切換判讀面板"
          aria-expanded={s.inspectorOpen} onClick={() => setStudio({ inspectorOpen: !s.inspectorOpen })}><PanelRight/></button>
        <button className="btn-icon" title="匯入報告與快捷鍵" onClick={() => show(true)}><Menu/></button>
      </div>
      {menu && <Sheet title="工作站" close={() => show(false)}>
        <button className="btn-secondary" disabled={!s.dataset} onClick={() => { show(false); setStudio({ modal: 'report' }) }}>匯入報告</button>
        <h2 className="my-4">鍵盤快捷鍵</h2>
        <dl>{SHORTCUTS.map(([key, action]) => <div className="flex justify-between py-1" key={key}><dt>{key}</dt><dd>{action}</dd></div>)}</dl>
        <p className="mt-5 text-ink-secondary">Phase 2 · SegmentAnyTooth 支援單張與批次預標註。橙色虛線牙位須由醫師確認。</p>
      </Sheet>}
    </header>
  )
}
