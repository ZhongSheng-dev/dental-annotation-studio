import { useState } from 'react'
import { Plus, Trash2, SlidersHorizontal } from 'lucide-react'
import { Sheet } from './Sheet'
import { tooth, lesion, setStudio, useStudioStore as useStudio } from '../store/useStudioStore'
import { Changes, Kind, kinds, statuses, Status, type Tooth } from '../types/studio'
import { coords } from '../utils/coordinates'
import { allowed } from '../utils/fdi'
import { Options, names } from './ImageSidebar'
import { FdiOdontogram } from './FdiOdontogram'
import { TextEdit } from './BottomInspector'

function displayFdi(t: Tooth) {
  return t.confirmed_fdi ?? (t.predicted_fdi != null ? `${t.predicted_fdi} · AI` : '—')
}

export function RightInspector() {
  const s = useStudio()
  const i = s.image
  const t = tooth(s)
  const l = lesion(s)
  const r = t ?? l

  const [panel, open] = useState('')
  const close = () => open('')

  const patch = (data: Changes) => s.edit({ entity: t ? 'teeth' : 'lesions', id: r?.id, data })

  const linked = i?.teeth.find((x) => x.id === l?.tooth_instance_id)
  const records = [
    ...(i?.teeth ?? []),
    ...(i?.lesions.filter((x) => x.granularity !== 'tooth_level_only') ?? []),
  ]

  return (
    <aside className="review w-[310px] shrink-0 overflow-y-auto" aria-label="逐牙判讀">
      <div className="flex justify-between items-center">
        <h2>逐牙判讀</h2><span className="text-ink-secondary">{i?.teeth.length ?? 0} 顆牙齒</span>
      </div>
      <fieldset disabled={!i?.teeth.length} className="grid grid-cols-2 gap-2">
        <button className="btn-secondary" data-testid="prev-tooth" onClick={s.prevTooth}>上一顆 <kbd>Q</kbd></button>
        <button className="btn-secondary" data-testid="next-tooth" onClick={s.nextTooth}>下一顆 <kbd>E</kbd></button>
        <button className="btn-ghost col-span-2" data-testid="next-unreviewed-tooth" onClick={s.nextUnreviewed}>下一顆待審 <kbd>N</kbd></button>
      </fieldset>
      <div className="flex gap-2">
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
              {'confirmed_fdi' in x ? `FDI ${displayFdi(x)}` : names[x.lesion_type]}
            </option>
          ))}
        </select>

        <button className={r ? 'btn-ghost text-accent' : 'btn-primary'} disabled={!i} data-testid="add-tooth" onClick={() => open('new')}>
          <Plus/>新增牙位
        </button>
      </div>
      {t ? <>
        <div data-testid="inspector-fdi-name" className="identity">
          <h2>FDI {t.confirmed_fdi ?? "—"} · {t.fdi_zh_tw ?? '尚未指定牙位'}</h2>
          <span>{t.fdi_en}</span>
          {t.predicted_fdi != null && <span>AI 預測 FDI {t.predicted_fdi}{t.confidence!=null && ' · '+Math.round(t.confidence*100)+'%'}</span>}
          <div className="flex gap-3 items-center">
          {t.predicted_fdi != null && !t.confirmed_fdi &&
            <button className="text-accent font-semibold" data-testid="confirm-ai-fdi"
              onClick={()=>patch({confirmed_fdi:t.predicted_fdi,mapping_status:'mapped'})}>確認 AI 牙位</button>}
          <button data-testid="change-fdi" className="text-accent" onClick={() => open('change')}>{t.confirmed_fdi || t.predicted_fdi ? '更改牙位' : '指定 FDI 牙位'}</button>
          <button data-testid="toggle-missing-tooth" className="missing" disabled={!t.confirmed_fdi}
            title={t.confirmed_fdi?'切換缺牙狀態':'請先指定牙位'} aria-pressed={t.presence_status==='missing'}
            onClick={()=>patch({presence_status:t.presence_status==='missing'?'present':'missing'})}>缺牙</button>
          </div>
        </div>
        {(['caries', 'gingivitis', 'periodontitis', 'retained_root'] as const).map(k =>
          <fieldset key={k}>
            <legend className="mb-2 font-semibold">{names[k]} {(k==='caries'||k==='gingivitis') && <kbd>{k === 'caries' ? 'C' : 'G'}</kbd>}</legend>
            <div className="findings">
              {statuses.map(status =>
                <button key={status} data-testid={'quick-' + k + '-' + status}
                  aria-pressed={(t.findings[k]?.status ?? 'unreviewed') === status}
                  onClick={() => s.quick(k, status)}>{names[status]}</button>)}
            </div>
          </fieldset>)}
        <button className="btn-primary w-full" data-testid="confirm-next-tooth" onClick={s.confirmNext}>確認並下一顆 <kbd>Enter</kbd></button>
        {s.mode !== 'quick' && <p>{s.mode === 'lesion' ? '新病灶會連結至目前牙位' :
          t.source_type==='ai' ? 'AI 遮罩位置固定' : t.geometry_type === 'none' ? '下一個牙齒框會套用至目前牙位' : '拖曳控制點調整牙齒框'}</p>}
      </> : l ? <>
        <div className="identity"><h2>{names[l.lesion_type]} · {names[l.status]}</h2>
          {linked && <button className="text-accent" onClick={() => setStudio({selected: linked.id})}>返回 FDI {displayFdi(linked)} {linked.fdi_zh_tw}</button>}
        </div>
        <p>{names[l.granularity]}　{Object.values(coords(l)).map(v => v?.toFixed(1)).join(', ')} px</p>
      </> : <p>{!i ? '匯入資料集後即可開始標註' : s.mode === 'quick' ? '新增牙位可直接記錄缺牙或不可見，無需畫框。' : '畫框後可在這裡編輯標註。'}</p>}
      {r && <div className="flex items-center gap-2">
        <button className="btn-secondary flex-1" data-testid="details" onClick={() => open('details')}><SlidersHorizontal/>{t ? '牙齒狀態' : '編輯病灶'}</button>
        <button className="btn-danger-ghost" title="刪除標註 (Delete)" aria-label="刪除" onClick={s.remove}><Trash2/></button>
      </div>}
      {(panel === 'new' || panel === 'change') && <Sheet width={840} close={close} title={panel === 'new' ? '新增牙位' : '指定牙位'}>
        <FdiOdontogram change={panel === 'change'} close={close}/>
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
                  ...(t.source_type==='ai' && {review_status:'unreviewed'}),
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
              disabled={t.source_type==='ai'} value={t.geometry_type}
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
          disabled={t.bbox_x1 == null}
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
                  #{n + 1} FDI {displayFdi(x)}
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
    </aside>
  )
}
