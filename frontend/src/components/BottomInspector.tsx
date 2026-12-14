import { useState, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Images, Info, Plus, Trash2, SlidersHorizontal } from 'lucide-react'
import { filtered } from '../store/useStudioStore'
import { Sheet } from './Sheet'
import { ImageSidebar } from './ImageSidebar'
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

export function BottomInspector() {
  const s = useStudio()
  const i = s.image
  const t = tooth(s)
  const l = lesion(s)
  const r = t ?? l

  const [panel, open] = useState('')
  const close = () => open('')
  const list = filtered(s)
  const index = list.findIndex(x => x.id === i?.id)
  const patch = (data: Changes) => s.edit({ entity: t ? 'teeth' : 'lesions', id: r?.id, data })
  const meta = (data: Changes) => s.edit({ entity: 'images', id: i?.id, data })
  const linked = i?.teeth.find((x) => x.id === l?.tooth_instance_id)
  const records = [
    ...(i?.teeth ?? []),
    ...(i?.lesions.filter((x) => x.granularity !== 'tooth_level_only') ?? []),
  ]

  return (
    <footer className="dock">
      <div className="navigator">
        <button className="btn-icon" title="上一張影像" disabled={index === 0 || !list.length} onClick={() => s.step(-1)}><ChevronLeft/></button>
        <button className="browse" data-testid="browse" onClick={() => open('images')}>
          <Images/>
          <span className="truncate">{i?.relative_path?.split('/').pop() ?? '影像清單'}</span>
          <span className="text-ink-secondary">{index < 0 ? '–' : index + 1} / {list.length}</span>
        </button>
        <button className="btn-icon" title="下一張影像" disabled={!list.length || index === list.length - 1} onClick={() => s.step(1)}><ChevronRight/></button>
        <button className="btn-ghost col-span-3" disabled={!i} data-testid="tab-metadata" onClick={() => open('meta')}>
          <Info/>影像資訊 {i && ' · ' + names[i.view] + ' · ' + names[i.annotation_status]}
        </button>
      </div>
      <div className="flex flex-col gap-2">
        <select
          aria-label="選取標註"
          value={s.selected ?? ''}
          onChange={(e) => { setStudio({ selected: e.target.value || undefined }); e.target.blur() }}
          className="field-select"
        >
          <option value="">選取標註 ({records.length})</option>
          {records.map((x, n) => (
            <option key={x.id} value={x.id}>
              {n + 1} ·{' '}
              {'confirmed_fdi' in x ? `FDI ${x.confirmed_fdi ?? '—'}` : names[x.lesion_type]}
            </option>
          ))}
        </select>

        <button className={r ? 'btn-ghost text-accent' : 'btn-primary'} disabled={!i} data-testid="add-tooth" onClick={() => open('new')}>
          <Plus/>新增牙位
        </button>
      </div>
      {t ? <>
        <div data-testid="inspector-fdi-name" className="identity">
          <h2>{t.fdi_zh_tw ?? '尚未指定牙位'}</h2>
          <span>{t.fdi_en}</span>
          <button data-testid="change-fdi" className="text-accent" onClick={() => open('change')}>{t.confirmed_fdi ? '更改牙位' : '指定 FDI 牙位'}</button>
        </div>
        {s.mode === 'quick' ? <div className="flex gap-5">
          {(['caries', 'gingivitis'] as const).map(k =>
            <label key={k} className="flex-1">{names[k]}
              <select className="field-select mt-2" data-testid={'quick-' + k}
                value={t.findings[k]?.status ?? 'unreviewed'}
                onChange={e => { s.quick(k, e.target.value as Status); e.target.blur() }}>
                <Options values={statuses}/>
              </select>
            </label>)}
        </div> : <p>{s.mode === 'manual' ? (t.geometry_type === 'none' ? '下一個牙齒框會套用至目前牙位' : '拖曳右圖控制點調整牙齒框') : '新病灶會連結至目前牙位'}</p>}
      </> : l ? <>
        <div className="identity"><h2>{names[l.lesion_type]} · {names[l.status]}</h2>
          {linked && <button className="text-accent" onClick={() => setStudio({selected: linked.id})}>返回 FDI {linked.confirmed_fdi ?? '—'} {linked.fdi_zh_tw}</button>}
        </div>
        <p>{names[l.granularity]}　{Object.values(coords(l)).map(v => v?.toFixed(1)).join(', ')} px</p>
      </> : <p className="col-span-2">{!i ? '匯入資料集後即可開始標註' : s.mode === 'quick' ? '新增牙位可直接記錄缺牙或不可見，無需畫框。' : '畫框後可在這裡編輯標註。'}</p>}
      {r && <div className="flex items-center gap-2">
        <button className="btn-secondary" data-testid="details" onClick={() => open('details')}><SlidersHorizontal/>{t ? '牙齒狀態' : '編輯病灶'}</button>
        <button className="btn-danger-ghost" title="刪除標註 (Delete)" aria-label="刪除" onClick={s.remove}><Trash2/></button>
      </div>}
      {panel === 'images' && <Sheet title="影像清單" close={close}><ImageSidebar close={close}/></Sheet>}
      {(panel === 'new' || panel === 'change') && <Sheet width={780} close={close} title={panel === 'new' ? '新增牙位' : '指定牙位'}>
        <FdiOdontogram change={panel === 'change'} close={close}/>
      </Sheet>}
      {panel === 'meta' && i && <Sheet title="影像資訊" close={close}>
        <p className="mb-4 break-words">{i.relative_path}　{i.width} × {i.height} px</p>
        <div className="grid grid-cols-2 gap-4">
          {(
            [
              ['view', '影像視角', views],
              ['dataset_split', '資料分組', splits],
              ['annotation_status', '審閱狀態', stages],
            ] as const
          ).map(([key, label, opts]) => (
            <label key={key} className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
              <span>{label}</span>
              <select
                aria-label={label}
                data-testid={`image-${key}-select`}
                value={i[key]}
                onChange={(e) => meta({ [key]: e.target.value })}
                className="field-select"
              >
                <Options values={opts} />
              </select>
            </label>
          ))}
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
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
      </Sheet>}
      {panel === 'details' && r && <Sheet title={t ? '牙齒狀態 · FDI ' + (t.confirmed_fdi ?? '—') : '編輯病灶'} close={close}>
        {t && <>
        <div className="grid grid-cols-2 gap-4 pt-0.5">
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>對應</span>
            <select
              value={t.mapping_status}
              onChange={(e) =>
                patch({
                  mapping_status: e.target.value as typeof t.mapping_status,
                  confirmed_fdi: null,
                })
              }
              className="field-select"
            >
              {t.confirmed_fdi && <option value="mapped">已對應</option>}
              <Options values={['unknown', 'unmapped']} />
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>存在</span>
            <select
              data-testid="tooth-presence-select"
              value={t.presence_status}
              onChange={(e) =>
                patch({
                  presence_status: e.target.value as typeof t.presence_status,
                })
              }
              className="field-select"
            >
              <Options values={['present', 'missing', 'unknown']} />
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>可見</span>
            <select
              data-testid="tooth-visibility-select"
              value={t.visibility_status}
              onChange={(e) =>
                patch({
                  visibility_status: e.target.value as typeof t.visibility_status,
                })
              }
              className="field-select"
            >
              <Options values={['unknown', 'visible', 'partially_visible', 'not_visible']} />
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>幾何</span>
            <select
              value={t.geometry_type}
              onChange={(e) =>
                e.target.value === 'none'
                  ? patch({ geometry_type: 'none' })
                  : (close(), setStudio({ mode: 'manual' }))
              }
              className="field-select"
            >
              {t.geometry_type === 'mask' && <option value="mask">遮罩</option>}
              <option value="none">無幾何</option>
              <option value="bbox">
                {t.geometry_type === 'none' ? '手動畫框' : '矩形框'}
              </option>
            </select>
          </label>
        </div>
        <button
          type="button"
          disabled={t.geometry_type !== 'bbox'}
          onClick={() => {
            close()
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
          }}
          className="btn-secondary my-4"
        >
          <Plus className="w-3 h-3" />
          <span>使用牙齒框標記整牙齲齒</span>
        </button>
        </>}
        {l && (
        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>病灶類型</span>
            <select
              aria-label="病灶類型"
              value={l.lesion_type}
              onChange={(e) => patch({ lesion_type: e.target.value as Kind })}
              className="field-select"
            >
              <Options values={kinds.filter((k) => allowed(k, l.granularity))} />
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>標註顆粒度</span>
            <select
              aria-label="標註顆粒度"
              value={l.granularity}
              onChange={(e) =>
                patch({ granularity: e.target.value as typeof l.granularity })
              }
              className="field-select"
            >
              <Options
                values={['lesion', 'gingival_region', 'whole_tooth'].filter((g) =>
                  allowed(l.lesion_type, g),
                )}
              />
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>判讀狀態</span>
            <select
              aria-label="病灶判讀狀態"
              value={l.status}
              onChange={(e) => patch({ status: e.target.value as Status })}
              className="field-select"
            >
              <Options values={statuses} />
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
            <span>關聯牙齒</span>
            <select
              aria-label="關聯牙齒"
              value={linked?.id ?? ''}
              onChange={(e) => patch({ tooth_instance_id: e.target.value || null })}
              className="field-select"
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
        )}
        <label className="block mt-4">臨床備註
          <TextEdit key={r.id} value={r.notes} save={notes => patch({notes})} label="臨床備註"/>
        </label>
      </Sheet>}
    </footer>
  )
}
