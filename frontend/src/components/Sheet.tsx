import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Sheet({ title, close, children, width = 480, busy = false }: {
  title: string
  close: () => void
  children: ReactNode
  width?: number
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} style={{ width }}
      onCancel={e => { e.preventDefault(); if (!busy) close() }}
      onClick={e => { if (!busy && e.target === e.currentTarget) close() }}>
      <div className="sheet">
        <div className="flex items-center justify-between mb-4">
          <h2>{title}</h2>
          <button className="btn-icon" disabled={busy} title="關閉" aria-label="關閉" onClick={close}><X /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
