import { api } from '../api/client'
import { useState } from 'react'
import { Plus, Trash2, SlidersHorizontal } from 'lucide-react'
import { Sheet } from './Sheet'
import { tooth, lesion, setStudio, useStudioStore as useStudio } from '../store/useStudioStore'
import { Changes, kinds, statuses, type Tooth } from '../types/studio'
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

  const [condition,choose]=useState<typeof kinds[number]>('caries')
  const [result,rate]=useState<typeof statuses[number]>('negative')
  const [expanded,expand] = useState(false)
  const [panel, open] = useState('')
  const close = () => open('')

  const patch = (data: Changes) => s.edit({ entity: t ? 'teeth' : 'lesions', id: r?.id, data })

  const ids = l?.tooth_instance_ids ?? []
  const suggested = l?.suggested_teeth ?? []
  const ranked = suggested.flatMap(c => i?.teeth.filter(x => x.id===c.tooth_instance_id) ?? [])
  const others = i?.teeth.filter(x => !ranked.includes(x)) ?? []
  const chip = (x: Tooth) => {
    const active = ids.includes(x.id)
    const hint = suggested.find(c=>c.tooth_instance_id===x.id)
    return <button key={x.id} aria-pressed={active} data-testid={'link-'+x.id}
      title={hint ? '重疊 '+Math.round(hint.overlap_ratio*100)+'% · '+hint.distance_px.toFixed(1)+' px' : undefined}
      onClick={()=>patch({tooth_instance_ids:active ? ids.filter(id=>id!==x.id) : [...ids,x.id]})}>
      {hint && '建議 '}{displayFdi(x)==='—' ? '#'+(i!.teeth.indexOf(x)+1) : displayFdi(x)}
    </button>
  }
  const pending = i?.imported_annotations.filter(a=>a.review_status==='pending') ?? []
  const records = [
    ...(i?.teeth ?? []),
    ...(i?.lesions.filter((x) => x.granularity !== 'tooth_level_only') ?? []),
  ]

  return (
    <aside className="review w-[310px] shrink-0 overflow-y-auto" aria-label="逐牙判讀">
      <div className="flex justify-between items-center">
        <h2>逐牙判讀</h2>
        {r && <button className="text-accent" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
          類別覆核{pending.length ? ' · 待裁決 '+pending.length : ''}
        </button>}<span className="text-ink-secondary">{i?.teeth.length ?? 0} 顆牙齒</span>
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
          {t.source_type==='ai' && <button className="text-clinical-caries" onClick={s.remove}>拒絕 AI</button>}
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
        {s.mode !== 'quick' && <p>{s.mode === 'lesion' ? '牙齦炎與牙周病預設不綁定牙齒' :
          t.source_type==='ai' ? 'AI 遮罩位置固定' : t.geometry_type === 'none' ? '下一個牙齒框會套用至目前牙位' : '拖曳控制點調整牙齒框'}</p>}
      </> : l ? <>
        <fieldset disabled={!!s.pending} className="lesion-edit">
          <legend>病灶類型</legend>
          <div className="choices">{kinds.map(k=>
            <button key={k} data-testid={'type-'+k} aria-pressed={l.lesion_type===k}
              onClick={()=>patch({lesion_type:k, granularity:allowed(k,'whole_tooth')?'lesion':'gingival_region'})}>
              {names[k]}</button>)}</div>
          <div className="choices" aria-label="標註顆粒度">
            {(['lesion','gingival_region','whole_tooth'] as const).map(g=>
              <button key={g} data-testid={'region-'+g} disabled={!allowed(l.lesion_type,g)}
                aria-pressed={l.granularity===g} onClick={()=>patch({granularity:g})}>
                {g==='lesion'?'病灶區域':names[g]}</button>)}
          </div>
          <div className="findings" aria-label="判讀狀態">{statuses.map(status=>
            <button key={status} aria-pressed={l.status===status}
              onClick={()=>patch({status})}>{names[status]}</button>)}</div>
          <strong>關聯牙齒 · 已選 {ids.length}</strong>
          <div className="choices">
            <button data-testid="unlink-all" aria-pressed={!ids.length}
              onClick={()=>patch({tooth_instance_ids:[]})}>不綁定牙齒（牙齦／黏膜區域）</button>
            {ranked.map(chip)}
            {others.filter(x=>ids.includes(x.id)).map(chip)}
          </div>
          {others.some(x=>!ids.includes(x.id)) && <details>
            <summary>其他牙齒</summary>
            <div className="choices">{others.filter(x=>!ids.includes(x.id)).map(chip)}</div>
          </details>}
        </fieldset>
        <TextEdit key={l.id} value={l.notes} save={notes => patch({notes})} label="臨床備註"/>
      </> : <p>{!i ? '匯入資料集後即可開始標註' : s.mode === 'quick' ? '新增牙位可直接記錄缺牙或不可見，無需畫框。' : '畫框後可在這裡編輯標註。'}</p>}
      {r && <div className="flex items-center gap-2">
        {t && <button className="btn-secondary flex-1" data-testid="details" onClick={() => open('details')}><SlidersHorizontal/>牙齒狀態</button>}
        {t?.source_type!=='ai' && <button className="btn-danger-ghost" title="刪除標註 (Delete)" aria-label="刪除" onClick={s.remove}><Trash2/></button>}
      </div>}
      {i && <div className="flex gap-2">
        <button className="btn-secondary flex-1" disabled={s.loading||!!s.pending||!i.teeth.some(x=>x.source_type==='ai'&&x.review_status==='unreviewed'&&x.predicted_fdi)}
          onClick={()=>s.bulk()}>確認全圖 AI 牙位</button>
        <button className="btn-ghost" onClick={()=>open('batch')}>批次判讀</button>
      </div>}
      {!!s.rejected.length && <details>
        <summary>已拒絕 AI · {s.rejected.length}</summary>
        {s.rejected.map(x=><button className="btn-ghost" key={x.id} onClick={()=>s.edit({entity:'teeth',id:x.id,
          data:{review_status:!x.confirmed_fdi?'unreviewed':x.confirmed_fdi===x.predicted_fdi?'confirmed':'corrected'}})}>
          還原 FDI {displayFdi(x)} · {x.bbox_x1}, {x.bbox_y1}</button>)}
      </details>}
      {i && (!r || expanded) && <fieldset disabled={s.loading || !!s.pending} className="grid gap-2 border-t pt-2">
        <h2>類別覆核</h2>
        {(['caries','gingivitis','periodontitis','retained_root'] as const).map(kind=>{
          const status=i.class_reviews.find(r=>r.class_name===kind)?.status ?? 'unreviewed'
          return <div key={kind} role="group" aria-label={names[kind]}>
            <strong>{names[kind]}</strong>
            <div className="flex flex-wrap gap-1">
              {(['unreviewed','positive','negative','uncertain','unobservable'] as const).map((v,n)=>
                <button key={v} className="rounded border px-1 text-xs aria-pressed:text-accent aria-pressed:border-current"
                  data-testid={'review-'+kind+'-'+v} aria-pressed={status===v}
                  onClick={()=>s.review(id=>api.reviewClass(id,kind,v))}>
                  {['未評估','已覆核有框','明確陰性','不確定','無法觀察'][n]}
                </button>)}
            </div>
          </div>
        })}
        {!!i.imported_annotations.length && <>
          <h2>來源標註待裁決 · 已處理 {i.imported_annotations.length-pending.length}</h2>
          {pending.map((a,n)=><div key={a.id} className="text-xs">
            {a.source_format==='dental_pipeline' ? '#'+(n+1)+' '+(a.normalized_class==='caries'?'疑似蛀牙':'疑似牙齦發炎')+' · FDI '+((a.normalized_annotation_json as any).fdi ?? '—')+' · '+Math.round((a.normalized_annotation_json as any).confidence*100)+'%' : a.normalized_class ?? a.original_class_name ?? a.original_class_id ?? '未知'}
            <div className="truncate" title={JSON.stringify(a.original_annotation_json)}>{JSON.stringify(a.normalized_annotation_json ?? a.original_annotation_json)}</div>
            <button className="btn-secondary" onClick={()=>s.review(id=>api.resolveSource(id,a.id,'adopt'))}>採用</button>
            <button className="btn-ghost" onClick={()=>s.review(id=>api.resolveSource(id,a.id,'reject'))}>駁回</button>
          </div>)}
        </>}
      </fieldset>}
      {panel==='batch' && <Sheet title="本圖批次判讀" close={close}>
        <div className="grid gap-3">
          <select className="field-select" aria-label="批次病症" value={condition} onChange={e=>choose(e.target.value as typeof condition)}><Options values={kinds}/></select>
          <select className="field-select" aria-label="批次結果" value={result} onChange={e=>rate(e.target.value as typeof result)}><Options values={statuses.filter(x=>x!=='unreviewed')}/></select>
          <p>僅套用於目前未評估之已確認且存在的牙齒，不覆寫既有陽性／陰性／不確定／無法觀察紀錄。</p>
          <button className="btn-primary" disabled={s.loading||!!s.pending} onClick={()=>{
            if(window.confirm('確認將本圖已確認且存在的牙齒中，尚未評估的「'+names[condition]+'」設為「'+names[result]+'」？')){
              void s.bulk(condition,result)
              close()
            }
          }}>套用判讀</button>
        </div>
      </Sheet>}
      {(panel === 'new' || panel === 'change') && <Sheet width={840} close={close} title={panel === 'new' ? '新增牙位' : '指定牙位'}>
        <FdiOdontogram change={panel === 'change'} close={close}/>
      </Sheet>}
      {panel === 'details' && t && <Sheet title={'牙齒狀態 · FDI ' + (t.confirmed_fdi ?? '—')} close={close}>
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
        <label className="block mt-4">臨床備註
          <TextEdit key={t.id} value={t.notes} save={notes => patch({notes})} label="臨床備註"/>
        </label>
      </Sheet>}
    </aside>
  )
}

