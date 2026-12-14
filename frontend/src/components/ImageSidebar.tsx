import { useState } from 'react'
import {
  AlertTriangle,
  Images,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { filtered, useStudioStore as useStudio, setStudio } from '../store/useStudioStore'
import { root } from '../api/client'
import { views, splits, stages } from '../types/studio'

export const names: Record<string, string> = {
  unknown: '未知',
  upper: '上顎',
  lower: '下顎',
  front: '正面',
  left: '左側',
  right: '右側',
  train: '訓練',
  val: '驗證',
  test: '測試',
  unassigned: '未分配',
  draft: '草稿',
  reviewed: '已審閱',
  verified: '已確認',
  needs_review: '待複核',
  caries: '齲齒',
  gingivitis: '牙齦炎',
  other_visible_finding: '其他可見病灶',
  positive: '陽性',
  negative: '陰性',
  uncertain: '不確定',
  unobservable: '無法觀察',
  unreviewed: '未評估',
  mapped: '已對應',
  unmapped: '未對應',
  present: '存在',
  missing: '缺牙',
  visible: '可見',
  partially_visible: '部分可見',
  not_visible: '不可見',
  none: '無幾何',
  bbox: '矩形框',
  lesion: '病灶',
  whole_tooth: '整牙',
  gingival_region: '牙齦區域',
}

export function Options({ values }: { values: readonly string[] }) {
  return (
    <>
      {values.map((v) => (
        <option key={v} value={v}>
          {names[v] ?? v}
        </option>
      ))}
    </>
  )
}

function statusPillClass(status: string) {
  if (status === 'verified') return 'bg-clinical-verifiedSoft text-clinical-verified'
  if (status === 'reviewed') return 'bg-accent-soft text-accent'
  if (status === 'needs_review') return 'bg-clinical-gingivitisSoft text-clinical-gingivitis'
  return 'bg-surface-elevated text-ink-secondary'
}

export function ImageSidebar() {
  const s = useStudio()
  const list = filtered(s)
  const [collapsed, setCollapsed] = useState(false)
  const [showFilters, setShowFilters] = useState(false)

  const activeFilterCount = [s.filters.view, s.filters.split, s.filters.status].filter(Boolean).length

  const updateFilter = (key: 'search' | 'view' | 'split' | 'status', value: string) =>
    setStudio({ filters: { ...s.filters, [key]: value } })

  const resetFilters = () =>
    setStudio({ filters: { search: '', view: '', split: '', status: '' } })

  if (collapsed) {
    return (
      <aside className="w-10 shrink-0 bg-surface-base border-r border-border-whisper flex flex-col items-center py-2.5 gap-3">
        <button
          type="button"
          data-testid="sidebar-toggle"
          className="btn-icon"
          title="展開影像清單"
          aria-label="展開影像清單"
          onClick={() => setCollapsed(false)}
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
        <div className="mono-num text-[11px] text-ink-secondary [writing-mode:vertical-rl]">
          {list.length}/{s.list.length}
        </div>
      </aside>
    )
  }

  return (
    <aside className="w-[232px] xl:w-[248px] shrink-0 bg-surface-base border-r border-border-whisper flex flex-col min-h-0">
      {/* Rail Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-whisper">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-primary">
          <Images className="w-3.5 h-3.5 text-ink-secondary" />
          <span>影像清單</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="mono-num text-[11.5px] text-ink-secondary">
            {list.length}/{s.list.length}
          </span>
          <button
            type="button"
            data-testid="sidebar-toggle"
            className="btn-icon h-6 w-6"
            title="收合影像清單"
            aria-label="收合影像清單"
            onClick={() => setCollapsed(true)}
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search + Collapsible Filters */}
      <div className="p-2.5 space-y-2 border-b border-border-whisper shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              aria-label="搜尋影像檔名"
              placeholder="搜尋檔名"
              value={s.filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="field-control pl-7 pr-6"
            />
            {s.filters.search && (
              <button
                type="button"
                aria-label="清除搜尋"
                onClick={() => updateFilter('search', '')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            title="切換篩選條件"
            aria-label="篩選條件"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
            className={`btn-secondary px-2 shrink-0 relative ${
              showFilters || activeFilterCount > 0 ? 'border-accent-focus text-accent' : ''
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {activeFilterCount > 0 && (
              <span className="mono-num text-[10.5px] font-semibold">{activeFilterCount}</span>
            )}
          </button>
        </div>

        {showFilters && (
          <div className="space-y-1.5 pt-1">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['view', '視角', views],
                  ['split', '分組', splits],
                  ['status', '狀態', stages],
                ] as const
              ).map(([key, label, opts]) => (
                <label key={key} className="flex flex-col gap-1 text-[11px] text-ink-secondary">
                  <span>{label}</span>
                  <select
                    aria-label={`篩選${label}`}
                    value={s.filters[key]}
                    onChange={(e) => updateFilter(key, e.target.value)}
                    className="field-select h-7 text-[11.5px] px-1.5 pr-4"
                  >
                    <option value="">全部</option>
                    <Options values={opts} />
                  </select>
                </label>
              ))}
            </div>
            {(activeFilterCount > 0 || s.filters.search) && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-ghost h-6 w-full text-[11.5px] text-ink-secondary"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重設篩選條件</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Image List */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
        {list.map((i) => {
          const active = i.id === s.image?.id
          const filename = i.relative_path.split('/').pop() ?? i.relative_path
          return (
            <button
              key={i.id}
              type="button"
              title={i.relative_path}
              data-testid="image-list-item"
              aria-pressed={active}
              onClick={() => s.open(i.id)}
              className={`relative w-full flex items-center gap-2.5 p-2 rounded-[6px] text-left transition-colors duration-150 ${
                active
                  ? 'bg-accent-soft text-ink-primary'
                  : 'bg-transparent text-ink-secondary hover:bg-surface-interactive/70 hover:text-ink-primary'
              }`}
            >
              {active && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-accent" />
              )}
              <img
                loading="lazy"
                alt={filename}
                src={`${root}/images/${i.id}/thumbnail`}
                className="w-[56px] h-[42px] shrink-0 rounded-[4px] object-contain bg-surface-well border border-border-whisper"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[12.5px] font-medium text-ink-primary truncate">{filename}</div>
                <div className="text-[11px] text-ink-secondary truncate">
                  {names[i.view] ?? i.view} · {names[i.dataset_split] ?? i.dataset_split}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center h-[18px] px-1.5 rounded-full text-[10.5px] font-medium ${statusPillClass(
                      i.annotation_status,
                    )}`}
                  >
                    {names[i.annotation_status] ?? i.annotation_status}
                  </span>
                  {i.duplicate_fdis.length > 0 && (
                    <span
                      title={`重複 FDI：${i.duplicate_fdis.join(', ')}`}
                      className="inline-flex items-center gap-0.5 text-[10.5px] mono-num text-clinical-gingivitis"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>{i.duplicate_fdis.join(',')}</span>
                    </span>
                  )}
                </div>
              </div>
            </button>
          )
        })}

        {!list.length && (
          <div className="px-3 py-8 text-center space-y-2">
            <p className="text-[12px] text-ink-secondary">
              {s.loading ? '載入影像中...' : s.list.length ? '沒有符合篩選條件的影像' : '尚未匯入影像資料集'}
            </p>
            {s.list.length > 0 && (
              <button type="button" className="btn-secondary h-7 text-[11.5px]" onClick={resetFilters}>
                清除篩選
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
