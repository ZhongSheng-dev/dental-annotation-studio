import { useEffect } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { TopToolbar } from './components/TopToolbar'
import { ImageSidebar } from './components/ImageSidebar'
import { DualCanvasWorkspace } from './components/DualCanvasWorkspace'
import { BottomInspector } from './components/BottomInspector'
import { ImportModal } from './components/ImportModal'
import { useStudioStore as useStudio, setStudio } from './store/useStudioStore'

export default function App() {
  const { modal, error } = useStudio()

  useEffect(() => {
    void useStudio.getState().init()

    function key(e: KeyboardEvent) {
      const s = useStudio.getState()
      if (
        s.modal ||
        s.loading ||
        (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')
      ) {
        return
      }
      const k = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' || k === 'y') {
          e.preventDefault()
          if (!e.repeat) (k === 'y' ? s.redo : s.undo)()
        }
        return
      }
      if (k === ' ') {
        e.preventDefault()
        setStudio({ space: true })
      }
      if (e.repeat) return
      if (k === '[' || k === ']') s.step(k === '[' ? -1 : 1)
      if (['1', '2', '3'].includes(k)) {
        setStudio({ mode: (['quick', 'lesion', 'manual'] as const)[+k - 1] })
      }
      if (k === '0') s.fit()
      if (k === 'delete') s.remove()
      if (s.mode === 'quick' && (k === 'c' || k === 'g')) {
        s.quick(k === 'c' ? 'caries' : 'gingivitis', 'positive')
      }
    }

    const clear = () => setStudio({ space: false })
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') clear()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [])

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-surface-well text-ink-primary">
      <TopToolbar />
      <main className="flex flex-1 min-h-0 overflow-hidden">
        <ImageSidebar />
        <DualCanvasWorkspace />
      </main>
      <BottomInspector />
      {modal && <ImportModal />}
      {error && (
        <div
          role="alert"
          className="fixed top-14 right-4 z-30 flex items-center gap-2.5 max-w-md rounded-lg border border-clinical-caries/40 bg-surface-elevated px-3.5 py-2.5 text-[12.5px] text-ink-primary shadow-overlay"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-clinical-caries" />
          <span className="flex-1 break-words">{error}</span>
          <button
            type="button"
            aria-label="關閉錯誤訊息"
            className="btn-icon h-6 w-6 text-ink-secondary hover:text-ink-primary"
            onClick={() => setStudio({ error: undefined })}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
