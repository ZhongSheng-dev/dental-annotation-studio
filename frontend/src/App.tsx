import { lazy, Suspense, useEffect } from 'react'
import { AlertCircle, X } from 'lucide-react'
import { api } from './api/client'
import { running } from './store/useStudioStore'
import { TopToolbar } from './components/TopToolbar'

import { DualCanvasWorkspace } from './components/DualCanvasWorkspace'
import { BottomInspector } from './components/BottomInspector'
import { useStudioStore as useStudio, setStudio } from './store/useStudioStore'

const RightInspector = lazy(() => import('./components/RightInspector').then(m=>({default:m.RightInspector})))
const ImportModal = lazy(() => import('./components/ImportModal').then(m=>({default:m.ImportModal})))
const InferenceModal = lazy(() => import('./components/InferenceModal').then(m=>({default:m.InferenceModal})))
const ExportModal = lazy(() => import('./components/ExportModal').then(m=>({default:m.ExportModal})))

export default function App() {
  const { modal, error, inspectorOpen, activeJob } = useStudio()

  useEffect(() => {
    if (!activeJob || !running(activeJob)) return
    let live = true
    let timer = setTimeout(poll, 900)
    async function poll() {
      try {
        const job = await api.job(activeJob!.job_id)
        if (!live) return
        setStudio({activeJob:job})
        const s = useStudio.getState()
        if (!running(job)) {
          await s.refreshList()
          const current=useStudio.getState()
          if(current.image && current.list.some(i=>i.id===current.image?.id && i.annotation_version!==current.image.annotation_version))
            await current.open(current.image.id)
        }
      } catch(e) {
        if (!live) return
        setStudio({error:String(e)})
        timer = setTimeout(poll, 3000)
      }
    }
    return () => { live=false; clearTimeout(timer) }
  }, [activeJob])

  useEffect(() => {
    void useStudio.getState().init()

    function key(e: KeyboardEvent) {
      const s = useStudio.getState()
      if (
        document.querySelector('dialog[open]') ||
        s.modal ||
        s.loading || e.isComposing || e.altKey ||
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
      if (k === 'enter') e.preventDefault()
      if (e.repeat) return
      if (k === 'h') setStudio({ hideOverlay: true, hoveredId: undefined })
      if (k === 'd') setStudio({ canvasLayout: s.canvasLayout === 'single' ? 'dual' : 'single' })
      if (k === 'q') s.prevTooth()
      if (k === 'e') s.nextTooth()
      if (k === 'n') s.nextUnreviewed()
      if (k === 'enter') s.confirmNext()
      if (k === 'a') s.accept()
      if (e.shiftKey && (k==='}' || k===']')) s.nextImage()
      else if (k === '[' || k === ']') s.step(k === '[' ? -1 : 1)
      if (['1', '2', '3'].includes(k)) {
        setStudio({ mode: (['quick', 'lesion', 'manual'] as const)[+k - 1] })
      }
      if (k === '0') s.fit()
      if (k === 'delete') s.remove()
      if (k === 'c' || k === 'g') {
        s.quick(k === 'c' ? 'caries' : 'gingivitis', e.shiftKey ? 'negative' : 'positive')
      }
    }

    const clear = () => setStudio({ space: false, hideOverlay: false, hoveredId: undefined })
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') setStudio({ space: false })
      if (e.key.toLowerCase() === 'h') setStudio({ hideOverlay: false })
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

        <DualCanvasWorkspace />
        {inspectorOpen && <Suspense fallback={<aside className="review w-[310px] shrink-0"/>}><RightInspector /></Suspense>}
      </main>
      <BottomInspector />
      <Suspense fallback={<span role="status" className="fixed top-14 right-4">載入中…</span>}>
        {(modal==='import'||modal==='report') && <ImportModal />}
        {modal==='inference' && <InferenceModal />}
        {modal==='export' && <ExportModal />}
      </Suspense>
      {error && (
        <div
          role="alert"
          className="fixed top-14 right-4 z-30 flex items-center gap-2.5 max-w-md rounded-lg border border-clinical-caries/40 bg-surface-elevated px-3.5 py-2.5 text-[13px] text-ink-primary shadow-overlay"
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
