import { useState } from 'react'
import { rows } from '../utils/fdi'
import { useStudioStore, tooth } from '../store/useStudioStore'

export function FdiOdontogram({ change, close }: { change: boolean; close: () => void }) {
  const s = useStudioStore()
  const current = change ? tooth(s) : undefined
  const [child, switchArch] = useState((current?.confirmed_fdi ?? 0) >= 51)
  function assign(n: number) {
    if (current?.confirmed_fdi !== n) {
      s.edit({ entity: 'teeth', id: current?.id, data: { mapping_status: 'mapped', confirmed_fdi: n } })
    }
    close()
  }
  return (
    <>
      <div className="tools w-fit mx-auto">
        <button aria-pressed={!child} onClick={() => switchArch(false)}>恆牙</button>
        <button aria-pressed={child} onClick={() => switchArch(true)}>乳牙</button>
      </div>
      <div className="flex justify-between my-4 text-ink-secondary">
        <span>R 患者右側</span><span>患者左側 L</span>
      </div>
      {rows.slice(child ? 2 : 0, child ? 4 : 2).map((row, index) =>
        <div className="arch" key={index} aria-label={index ? '下顎' : '上顎'} role="group">
          {row.map((n, col) => {
            const entry = s.catalog.find(x => x.fdi === n)
            const marks = s.image?.teeth.filter(x => x.confirmed_fdi === n) ?? []
            const state = marks.length > 1 ? '重複' : marks[0]?.presence_status === 'missing' ? '缺牙'
              : marks[0]?.visibility_status === 'not_visible' ? '不可見' : marks.length ? '已標記' : ''
            return <button key={n} data-testid={'odontogram-tooth-' + n} data-state={state}
              className={col === row.length / 2 ? 'ml-5' : ''}
              title={`FDI ${n} ${entry?.zh_tw ?? ''} ${entry?.en ?? ''} ${state}`}
              aria-pressed={current?.confirmed_fdi === n} onClick={() => assign(n)}>{n}</button>
          })}
        </div>)}
      <p className="mt-5 text-ink-secondary">底線代表已標記，刪除線代表缺牙，虛線代表不可見。橙色數字表示重複牙位。</p>
    </>
  )
}
