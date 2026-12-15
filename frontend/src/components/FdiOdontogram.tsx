import { useState } from 'react'
import { rows } from '../utils/fdi'
import { useStudioStore, tooth } from '../store/useStudioStore'

export function FdiOdontogram({ change, close }: { change: boolean; close: () => void }) {
  const s = useStudioStore()
  const current = change ? tooth(s) : undefined
  const fdi = current?.confirmed_fdi ?? current?.predicted_fdi
  const [mode, setMode] = useState(fdi != null && fdi >= 51 ? 'deciduous' : 'permanent')
  const selected = s.catalog.find(x => x.fdi === fdi)
  function assign(n: number) {
    if (current?.confirmed_fdi !== n) {
      s.edit({ entity: 'teeth', id: current?.id, data: { mapping_status: 'mapped', confirmed_fdi: n } })
    }
    close()
  }
  return (
    <>
      <div className="flex justify-between items-center mb-5">
        <h2>FDI 牙位圖</h2><span className="text-ink-secondary">目前選取：{fdi ?? '未選取'}</span>
      </div>
      <div className="tools w-fit">
        {Object.entries({permanent:'恆牙', deciduous:'乳牙', mixed:'混合齒列'}).map(([key,name]) =>
          <button key={key} data-testid={'dentition-' + key} aria-pressed={mode === key}
            onClick={() => setMode(key)}>{name}</button>)}
      </div>
      <div className="flex justify-between my-4 text-ink-secondary">
        <span>R · 病患右側</span><span>病患左側 · L</span>
      </div>
      {rows.slice(mode === 'deciduous' ? 2 : 0, mode === 'permanent' ? 2 : 4).map((row, index) =>
        <div className="arch" key={index} aria-label={index % 2 ? '下顎' : '上顎'} role="group">
          {row.map((n, col) => {
            const entry = s.catalog.find(x => x.fdi === n)
            const marks = s.image?.teeth.filter(x => x.confirmed_fdi === n) ?? []
            const missing = marks.some(t => t.presence_status === 'missing')
            const hidden = marks.some(t => t.visibility_status === 'not_visible')
            const state = [marks.length && '已標記', missing && '缺牙', hidden && '不可見', marks.length > 1 && '重複'].filter(Boolean).join(' ')
            return <button key={n} data-testid={'odontogram-tooth-' + n} data-state={state}
              className={col === row.length / 2 ? 'ml-5' : ''}
              title={`FDI ${n} ${entry?.zh_tw ?? ''} ${entry?.en ?? ''} ${state}`}
              aria-pressed={fdi === n} onClick={() => assign(n)}>{n}</button>
          })}
        </div>)}
      <p className="mt-5 text-ink-secondary">選取牙位：{fdi ?? '未選取'} {selected && <>· {selected.zh_tw}　{selected.en}</>}</p>
      <p className="mt-2 text-ink-muted">底線代表已標記，刪除線代表缺牙，虛線代表不可見。橙色框線表示重複牙位。</p>
    </>
  )
}
