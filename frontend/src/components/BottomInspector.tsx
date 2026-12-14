import { useState, useEffect, useRef } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
} from 'lucide-react'
import { tooth, lesion, setStudio, useStudioStore as useStudio } from '../store/useStudioStore'
import { Changes, Kind, kinds, views, splits, stages, statuses, Status } from '../types/studio'
import { coords } from '../utils/coordinates'
import { allowed } from '../utils/fdi'
import { Options, names } from './ImageSidebar'
import { FdiOdontogram } from './FdiOdontogram'

function TextEdit({
  value,
  save,
  label,
}: {
  value: string | null
  save: (v: string) => void
  label: string
}) {
  const [text, set] = useState(value ?? '')
  useEffect(() => set(value ?? ''), [value])
  return (
    <input
      aria-label={label}
      placeholder={label}
      value={text}
      onChange={(e) => set(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
      }}
      onBlur={() => {
        if (text !== (value ?? '')) save(text)
      }}
      className="field-control"
    />
  )
}

function findingActiveClass(kind: 'caries' | 'gingivitis', status: Status) {
  if (status === 'positive') {
    return kind === 'caries'
      ? 'bg-clinical-cariesSoft text-clinical-caries border-clinical-caries/45 font-semibold'
      : 'bg-clinical-gingivitisSoft text-clinical-gingivitis border-clinical-gingivitis/45 font-semibold'
  }
  if (status === 'negative') {
    return 'bg-clinical-verifiedSoft text-clinical-verified border-clinical-verified/45 font-semibold'
  }
  if (status === 'uncertain') {
    return 'bg-clinical-gingivitisSoft/70 text-clinical-gingivitis border-clinical-gingivitis/35 font-medium'
  }
  return 'bg-surface-interactive text-ink-primary border-border-strong font-medium'
}

function defaultDockHeight() {
  if (typeof window === 'undefined') return 224
  if (window.innerHeight <= 800) return 196
  if (window.innerHeight <= 940) return 216
  return 234
}

export function BottomInspector() {
  const s = useStudio()
  const i = s.image
  const t = tooth(s)
  const l = lesion(s)
  const r = t ?? l

  const [collapsed, setCollapsed] = useState(false)
  const [height, setHeight] = useState<number>(defaultDockHeight)
  const [tab, setTab] = useState<'clinical' | 'metadata'>('clinical')
  const dragging = useRef<{ startY: number; startH: number } | null>(null)

  useEffect(() => {
    const onResize = () => {
      setHeight((prev) => Math.min(prev, Math.max(176, Math.floor(window.innerHeight * 0.42))))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function startDragResize(e: React.MouseEvent) {
    e.preventDefault()
    dragging.current = { startY: e.clientY, startH: height }
    const onMove = (ev: MouseEvent) => {
      if (!dragging.current) return
      const delta = dragging.current.startY - ev.clientY
      const maxH = Math.max(200, Math.floor(window.innerHeight * 0.44))
      setHeight(Math.min(maxH, Math.max(168, dragging.current.startH + delta)))
    }
    const onUp = () => {
      dragging.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const patch = (data: Changes) => s.edit({ entity: t ? 'teeth' : 'lesions', id: r?.id, data })
  const meta = (data: Changes) => s.edit({ entity: 'images', id: i?.id, data })
  const linked = i?.teeth.find((x) => x.id === l?.tooth_instance_id)
  const records = [
    ...(i?.teeth ?? []),
    ...(i?.lesions.filter((x) => x.granularity !== 'tooth_level_only') ?? []),
  ]

  if (collapsed) {
    return (
      <footer className="h-9 shrink-0 bg-surface-base border-t border-border-whisper px-3 flex items-center justify-between select-none">
        <div className="flex items-center gap-3 text-[12px] text-ink-secondary min-w-0">
          <span className="font-semibold text-ink-primary">FDI 牙位圖與標註面板</span>
          {t && (
            <span className="truncate">
              <span className="mono-num font-bold text-ink-primary">
                FDI {t.confirmed_fdi ?? '—'}
              </span>{' '}
              {t.fdi_zh_tw}
            </span>
          )}
          <span className="mono-num text-ink-muted">共 {records.length} 筆標註</span>
        </div>
        <button
          type="button"
          data-testid="dock-toggle"
          onClick={() => setCollapsed(false)}
          className="btn-ghost h-7 text-[12px]"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          <span>展開面板</span>
        </button>
      </footer>
    )
  }

  return (
    <footer
      style={{ height }}
      className="shrink-0 bg-surface-base border-t border-border-whisper flex flex-col min-h-0"
    >
      {/* Draggable Resize Handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="調整下方工作面板高度"
        onMouseDown={startDragResize}
        className="h-[4px] shrink-0 cursor-row-resize bg-transparent hover:bg-accent/40 transition-colors"
      />

      {/* Two-Region Balanced Dock (FDI Chart Left | Clinical Inspector & Quick Findings Right) */}
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(420px,45%)_minmax(0,1fr)]">
        <FdiOdontogram />

        {/* Right Region: Inspector & Quick Findings */}
        <section className="flex flex-col min-w-0 min-h-0">
          {/* Compact Inline Header Bar */}
          <div className="h-9 shrink-0 flex items-center gap-2 px-3 border-b border-border-whisper">
            <select
              aria-label="選取標註"
              value={s.selected ?? ''}
              onChange={(e) => setStudio({ selected: e.target.value || undefined })}
              className="field-select h-7 w-[150px] xl:w-[175px] text-[12px]"
            >
              <option value="">選取標註 ({records.length})</option>
              {records.map((x, n) => (
                <option key={x.id} value={x.id}>
                  {n + 1} ·{' '}
                  {'confirmed_fdi' in x ? `FDI ${x.confirmed_fdi ?? '—'}` : names[x.lesion_type]}
                </option>
              ))}
            </select>

            {/* Primary / Secondary Tab Switcher */}
            <div className="segmented-track" role="tablist" aria-label="標註面板分頁">
              <button
                type="button"
                role="tab"
                data-testid="tab-clinical"
                aria-selected={tab === 'clinical'}
                onClick={() => setTab('clinical')}
                className={`segmented-item h-[22px] px-2 text-[11.5px] ${
                  tab === 'clinical' ? 'bg-surface-interactive text-ink-primary font-semibold' : ''
                }`}
              >
                標註與快速判讀
              </button>
              <button
                type="button"
                role="tab"
                data-testid="tab-metadata"
                aria-selected={tab === 'metadata'}
                onClick={() => setTab('metadata')}
                className={`segmented-item h-[22px] px-2 text-[11.5px] ${
                  tab === 'metadata' ? 'bg-surface-interactive text-ink-primary font-semibold' : ''
                }`}
              >
                影像屬性與備註
              </button>
            </div>

            {/* Record Actions + Dock Collapse */}
            <div className="ml-auto flex items-center gap-1 shrink-0">
              {r && (
                <>
                  <button
                    type="button"
                    className="btn-secondary h-7 px-2 text-[12px]"
                    title="確認目前標註並取消選取"
                    onClick={() => {
                      if (t) {
                        patch({
                          confirmed_fdi: t.confirmed_fdi,
                          mapping_status: t.mapping_status,
                        })
                      } else if (l) {
                        patch({ status: l.status })
                      }
                      setStudio({ selected: undefined })
                    }}
                  >
                    <Check className="w-3.5 h-3.5 text-clinical-verified" />
                    <span>確認</span>
                  </button>
                  <button
                    type="button"
                    className="btn-danger-ghost h-7 w-7 p-0"
                    title="刪除標註 (Delete)"
                    aria-label="刪除"
                    onClick={s.remove}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="dock-toggle"
                className="btn-icon h-7 w-7"
                title="收合下方工作面板"
                aria-label="收合下方工作面板"
                onClick={() => setCollapsed(true)}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Tab Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2">
            {tab === 'clinical' ? (
              t ? (
                <div className="space-y-2">
                  {/* Prominent FDI + Bilingual Name + Whole-tooth Caries CTA */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div
                      data-testid="inspector-fdi-name"
                      className="flex items-baseline gap-2 min-w-0 truncate"
                    >
                      <span className="mono-num text-[16px] font-bold text-ink-primary">
                        FDI {t.confirmed_fdi ?? '—'}
                      </span>
                      <span className="text-[13px] font-medium text-ink-primary truncate">
                        {t.fdi_zh_tw ?? '未指定牙位'}
                      </span>
                      {t.fdi_en && (
                        <span className="text-[12px] text-ink-secondary truncate hidden lg:inline">
                          {t.fdi_en}
                        </span>
                      )}
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-elevated border border-border-whisper text-ink-muted shrink-0">
                        AI FDI：未推論
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={t.geometry_type !== 'bbox'}
                      onClick={() =>
                        s.edit({
                          entity: 'lesions',
                          data: {
                            ...coords(t),
                            lesion_type: 'caries',
                            granularity: 'whole_tooth',
                            tooth_instance_id: t.id,
                            status: 'positive',
                          },
                        })
                      }
                      className="btn-secondary h-6 px-2 text-[11.5px] shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>使用牙齒框標記整牙齲齒</span>
                    </button>
                  </div>

                  {/* Quick Tooth-level Findings (Caries & Gingivitis) */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                    {(['caries', 'gingivitis'] as const).map((k) => (
                      <div key={k} className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[11.5px] font-semibold w-[40px] shrink-0 whitespace-nowrap ${
                            k === 'caries' ? 'text-clinical-caries' : 'text-clinical-gingivitis'
                          }`}
                        >
                          {names[k]}
                        </span>
                        <div className="flex-1 grid grid-cols-5 gap-1 p-0.5 rounded-[6px] bg-surface-elevated border border-border-whisper">
                          {statuses.map((status) => {
                            const active = (t.findings[k]?.status ?? 'unreviewed') === status
                            return (
                              <button
                                key={status}
                                type="button"
                                data-testid={`quick-${k}-${status}`}
                                aria-pressed={active}
                                onClick={() => s.quick(k, status)}
                                className={`h-6 rounded-[4px] border text-[11px] px-1 truncate transition-colors duration-150 ${
                                  active
                                    ? findingActiveClass(k, status)
                                    : 'border-transparent text-ink-secondary hover:bg-surface-interactive hover:text-ink-primary'
                                }`}
                              >
                                {names[status]}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Decoupled 4-Status Model */}
                  <div className="grid grid-cols-4 gap-2 pt-0.5">
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>對應</span>
                      <select
                        value={t.mapping_status}
                        onChange={(e) =>
                          patch({
                            mapping_status: e.target.value as typeof t.mapping_status,
                            confirmed_fdi: null,
                          })
                        }
                        className="field-select h-7 text-[12px]"
                      >
                        {t.confirmed_fdi && <option value="mapped">已對應</option>}
                        <Options values={['unknown', 'unmapped']} />
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>存在</span>
                      <select
                        data-testid="tooth-presence-select"
                        value={t.presence_status}
                        onChange={(e) =>
                          patch({
                            presence_status: e.target.value as typeof t.presence_status,
                          })
                        }
                        className="field-select h-7 text-[12px]"
                      >
                        <Options values={['present', 'missing', 'unknown']} />
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>可見</span>
                      <select
                        data-testid="tooth-visibility-select"
                        value={t.visibility_status}
                        onChange={(e) =>
                          patch({
                            visibility_status: e.target.value as typeof t.visibility_status,
                          })
                        }
                        className="field-select h-7 text-[12px]"
                      >
                        <Options values={['unknown', 'visible', 'partially_visible', 'not_visible']} />
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>幾何</span>
                      <select
                        value={t.geometry_type}
                        onChange={(e) =>
                          e.target.value === 'none'
                            ? patch({ geometry_type: 'none' })
                            : setStudio({ mode: 'manual' })
                        }
                        className="field-select h-7 text-[12px]"
                      >
                        <option value="none">無幾何</option>
                        <option value="bbox">
                          {t.geometry_type === 'none' ? '手動畫框' : '矩形框'}
                        </option>
                      </select>
                    </label>
                  </div>
                </div>
              ) : l ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-semibold text-ink-primary">
                      病灶標註 · {names[l.lesion_type]}
                      {linked && (
                        <span className="ml-2 font-normal text-ink-secondary">
                          關聯 FDI {linked.confirmed_fdi ?? '—'} {linked.fdi_zh_tw}
                        </span>
                      )}
                    </div>
                    <span className="mono-num text-[11.5px] text-ink-secondary">
                      {Object.values(coords(l))
                        .map((v) => v?.toFixed(1))
                        .join(', ')}{' '}
                      px
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>病灶類型</span>
                      <select
                        aria-label="病灶類型"
                        value={l.lesion_type}
                        onChange={(e) => patch({ lesion_type: e.target.value as Kind })}
                        className="field-select h-7 text-[12px]"
                      >
                        <Options values={kinds.filter((k) => allowed(k, l.granularity))} />
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>標註顆粒度</span>
                      <select
                        aria-label="標註顆粒度"
                        value={l.granularity}
                        onChange={(e) =>
                          patch({ granularity: e.target.value as typeof l.granularity })
                        }
                        className="field-select h-7 text-[12px]"
                      >
                        <Options
                          values={['lesion', 'gingival_region', 'whole_tooth'].filter((g) =>
                            allowed(l.lesion_type, g),
                          )}
                        />
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>判讀狀態</span>
                      <select
                        aria-label="病灶判讀狀態"
                        value={l.status}
                        onChange={(e) => patch({ status: e.target.value as Status })}
                        className="field-select h-7 text-[12px]"
                      >
                        <Options values={statuses} />
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>關聯牙齒</span>
                      <select
                        aria-label="關聯牙齒"
                        value={linked?.id ?? ''}
                        onChange={(e) => patch({ tooth_instance_id: e.target.value || null })}
                        className="field-select h-7 text-[12px]"
                      >
                        <option value="">未連結牙齒</option>
                        {i?.teeth.map((x, n) => (
                          <option key={x.id} value={x.id}>
                            #{n + 1} FDI {x.confirmed_fdi ?? '—'}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center py-4 gap-1.5">
                  <p className="text-[12.5px] text-ink-primary font-medium">
                    尚未選取牙齒或病灶標註
                  </p>
                  <p className="text-[12px] text-ink-secondary max-w-md">
                    點選左側 FDI 牙位圖建立牙齒紀錄，或於頂部切換「手動牙齒」與「詳細病灶」模式在影像上拖曳畫框。
                  </p>
                </div>
              )
            ) : (
              /* Tab 2: Image Metadata & Clinical Notes */
              <div className="space-y-2.5" key={i?.id}>
                {i ? (
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        ['view', '影像視角', views],
                        ['dataset_split', '資料分組', splits],
                        ['annotation_status', '審閱狀態', stages],
                      ] as const
                    ).map(([key, label, opts]) => (
                      <label key={key} className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                        <span>{label}</span>
                        <select
                          aria-label={label}
                          data-testid={`image-${key}-select`}
                          value={i[key]}
                          onChange={(e) => meta({ [key]: e.target.value })}
                          className="field-select h-7 text-[12px]"
                        >
                          <Options values={opts} />
                        </select>
                      </label>
                    ))}
                    <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                      <span>受試者代碼</span>
                      <TextEdit
                        label="受試者代碼"
                        value={i.external_subject_key}
                        save={(v) =>
                          meta(v.trim() ? { external_subject_key: v.trim() } : { subject_id: null })
                        }
                      />
                    </label>
                  </div>
                ) : (
                  <p className="text-[12px] text-ink-secondary">請先載入影像。</p>
                )}

                {r ? (
                  <label className="flex flex-col gap-0.5 text-[11px] text-ink-secondary">
                    <span>臨床備註（目前選取標註）</span>
                    <TextEdit
                      key={r.id}
                      value={r.notes}
                      save={(notes) => patch({ notes })}
                      label="臨床備註"
                    />
                  </label>
                ) : (
                  <p className="text-[11.5px] text-ink-muted">
                    選取牙齒或病灶後可在此記錄臨床備註。
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </footer>
  )
}
