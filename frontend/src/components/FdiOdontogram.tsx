import { rows } from '../utils/fdi'
import { useStudioStore as useStudio, setStudio, tooth } from '../store/useStudioStore'

const ARCH_LABELS = ['恆上', '恆下', '乳上', '乳下']

export function FdiOdontogram() {
  const s = useStudio()
  const t = tooth(s)

  function assign(n: number) {
    if (t?.confirmed_fdi === n) return
    s.edit({
      entity: 'teeth',
      id: t?.id,
      data: { mapping_status: 'mapped', confirmed_fdi: n },
    })
  }

  return (
    <section className="flex flex-col min-w-0 min-h-0 px-3 py-2 border-r border-border-whisper overflow-y-auto">
      {/* Odontogram Header + Compact Legend */}
      <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="text-[12px] font-semibold text-ink-primary whitespace-nowrap">FDI 牙位圖</h3>
          <div className="hidden xl:flex items-center gap-2 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-clinical-tooth" />
              已標記
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="line-through text-clinical-caries">16</span>
              缺牙
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-[2px] border border-dashed border-ink-muted" />
              不可見
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-clinical-gingivitis" />
              重複
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStudio({ selected: undefined })}
          className="btn-secondary h-6 px-2 text-[11.5px] shrink-0"
        >
          <span>＋ 新增牙位</span>
        </button>
      </div>

      {/* Patient Anatomical Orientation Bar */}
      <div className="flex items-center justify-between px-8 mb-1 text-[11px] font-medium text-ink-secondary shrink-0">
        <span>R 患者右側</span>
        <span className="text-ink-muted text-[10.5px]">中線</span>
        <span>患者左側 L</span>
      </div>

      {/* 4 Arch Rows (All 52 Teeth Directly Accessible) */}
      <div className="flex flex-col gap-1 my-auto">
        {rows.map((row, rowIdx) => {
          const half = row.length / 2
          const isDeciduous = rowIdx >= 2
          return (
            <div
              key={rowIdx}
              className={`flex items-center gap-1 ${rowIdx === 2 ? 'mt-0.5 pt-1 border-t border-border-whisper/60' : ''}`}
            >
              <span className="w-9 shrink-0 whitespace-nowrap text-[11px] text-ink-muted text-right pr-1.5">
                {ARCH_LABELS[rowIdx]}
              </span>
              <div className="flex-1 flex items-center justify-center gap-[3px] min-w-0">
                {row.map((n, colIdx) => {
                  const marked = s.image?.teeth.filter((x) => x.confirmed_fdi === n) ?? []
                  const isSelected = t?.confirmed_fdi === n
                  const isDuplicate = marked.length > 1
                  const isMissing = !isDuplicate && marked[0]?.presence_status === 'missing'
                  const isNotVisible =
                    !isDuplicate && !isMissing && marked[0]?.visibility_status === 'not_visible'
                  const isMarked = marked.length > 0

                  const catalogEntry = s.catalog.find((x) => x.fdi === n)
                  const titleText = catalogEntry
                    ? `FDI ${n} · ${catalogEntry.zh_tw} (${catalogEntry.en})`
                    : `FDI ${n}`

                  let stateCls =
                    'bg-surface-elevated border-border-whisper text-ink-secondary hover:bg-surface-interactive hover:text-ink-primary'
                  if (isSelected) {
                    stateCls =
                      'bg-accent-soft border-accent text-ink-primary font-bold'
                  } else if (isDuplicate) {
                    stateCls =
                      'bg-clinical-gingivitisSoft border-clinical-gingivitis text-clinical-gingivitis font-semibold'
                  } else if (isMissing) {
                    stateCls =
                      'bg-clinical-cariesSoft/60 border-clinical-caries/40 text-clinical-caries line-through'
                  } else if (isNotVisible) {
                    stateCls =
                      'bg-surface-elevated/60 border-dashed border-ink-muted/70 text-ink-muted'
                  } else if (isMarked) {
                    stateCls =
                      'bg-surface-interactive border-border-strong border-b-2 border-b-clinical-tooth text-ink-primary font-semibold'
                  }

                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={!s.image}
                      data-testid={`odontogram-tooth-${n}`}
                      title={titleText}
                      aria-pressed={isSelected}
                      onClick={() => assign(n)}
                      className={`mono-num relative h-[26px] ${
                        isDeciduous ? 'w-[30px]' : 'flex-1 max-w-[32px]'
                      } min-w-[22px] rounded-[4px] border text-[11.5px] leading-none flex items-center justify-center transition-colors duration-150 disabled:opacity-40 ${
                        colIdx === half ? 'ml-2' : ''
                      } ${stateCls}`}
                    >
                      {n}
                    </button>
                  )
                })}
              </div>
              <span className="w-2 shrink-0" />
            </div>
          )
        })}
      </div>
    </section>
  )
}
