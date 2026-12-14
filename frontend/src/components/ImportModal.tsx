import { useState, FormEvent } from 'react'
import { AlertCircle, FolderOpen, Upload, X } from 'lucide-react'
import { api } from '../api/client'
import { useStudioStore as useStudio, setStudio } from '../store/useStudioStore'
import { views, splits, Metadata } from '../types/studio'
import { Options } from './ImageSidebar'

export function ImportModal() {
  const s = useStudio()
  const [zip, setZip] = useState(false)
  const [path, setPath] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const d = s.datasets.find((x) => x.id === s.dataset)
  const report = d?.import_report_json

  function switchTab(useZip: boolean) {
    setError('')
    setZip(useZip)
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const form = new FormData(e.currentTarget)
    const field = (k: string) => String(form.get(k) ?? '').trim()
    setBusy(true)
    try {
      const meta: Metadata = {
        name: field('name'),
        source_version: field('version') || null,
        license: field('license') || null,
        default_view: field('view') as Metadata['default_view'],
        default_split: field('split') as Metadata['default_split'],
        class_mapping: JSON.parse(field('mapping') || '{}'),
      }
      const result = await api.import(meta, zip ? (form.get('file') as File) : path.trim())
      await s.init(result.dataset_id)
      setStudio({ modal: 'report' })
    } catch (err) {
      setError(String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-30 bg-surface-well/75 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-[480px] max-w-full max-h-[90dvh] overflow-y-auto rounded-lg border border-border-strong bg-surface-elevated p-5 shadow-overlay"
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-border-whisper">
          <h2 className="text-[15px] font-semibold text-ink-primary">
            {s.modal === 'report' ? '匯入報告' : '匯入資料集'}
          </h2>
          <button
            type="button"
            disabled={busy}
            title="關閉"
            aria-label="關閉"
            onClick={() => setStudio({ modal: undefined })}
            className="btn-icon h-7 w-7"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {s.modal === 'report' ? (
          report && (
            <div className="space-y-4">
              <div>
                <div className="text-[14px] font-semibold text-ink-primary mb-2">{d?.name}</div>
                <div className="grid grid-cols-4 gap-2">
                  <div className="rounded-[6px] bg-surface-base border border-border-whisper p-2.5 text-center">
                    <div className="text-[11px] text-ink-secondary">已匯入</div>
                    <div className="mono-num text-[16px] font-bold text-clinical-verified mt-0.5">
                      {report.image_count}
                    </div>
                  </div>
                  <div className="rounded-[6px] bg-surface-base border border-border-whisper p-2.5 text-center">
                    <div className="text-[11px] text-ink-secondary">完全重複</div>
                    <div className="mono-num text-[16px] font-bold text-ink-primary mt-0.5">
                      {report.exact_duplicates.length}
                    </div>
                  </div>
                  <div className="rounded-[6px] bg-surface-base border border-border-whisper p-2.5 text-center">
                    <div className="text-[11px] text-ink-secondary">近似影像</div>
                    <div className="mono-num text-[16px] font-bold text-clinical-gingivitis mt-0.5">
                      {report.near_duplicates.length}
                    </div>
                  </div>
                  <div className="rounded-[6px] bg-surface-base border border-border-whisper p-2.5 text-center">
                    <div className="text-[11px] text-ink-secondary">錯誤數</div>
                    <div className="mono-num text-[16px] font-bold text-clinical-caries mt-0.5">
                      {report.errors.length}
                    </div>
                  </div>
                </div>
                <p className="text-[12px] text-ink-secondary mt-2.5">
                  已匯入 {report.image_count} 張影像，原始檔案採唯讀保留且未將無標註影像自動視為負樣本。
                </p>
              </div>
              {report.errors.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto rounded-[6px] border border-clinical-caries/30 bg-clinical-cariesSoft p-3">
                  <div className="text-[12px] font-semibold text-clinical-caries">錯誤明細</div>
                  {report.errors.map((x, n) => (
                    <p key={n} className="text-[12px] text-ink-primary break-words">
                      {x}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )
        ) : (
          <form onSubmit={submit}>
            <fieldset disabled={busy} className="space-y-3.5">
              {/* Source Switcher */}
              <div className="segmented-track w-full grid grid-cols-2">
                <button
                  type="button"
                  aria-pressed={!zip}
                  onClick={() => switchTab(false)}
                  className={`segmented-item ${!zip ? 'segmented-item-active' : ''}`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>本機資料夾</span>
                </button>
                <button
                  type="button"
                  aria-pressed={zip}
                  onClick={() => switchTab(true)}
                  className={`segmented-item ${zip ? 'segmented-item-active' : ''}`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>上傳 ZIP</span>
                </button>
              </div>

              {zip ? (
                <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                  <span>ZIP 壓縮檔</span>
                  <input
                    type="file"
                    name="file"
                    accept=".zip"
                    required
                    className="field-control py-1 file:mr-2 file:rounded file:border-0 file:bg-surface-interactive file:px-2 file:py-0.5 file:text-[12px] file:text-ink-primary"
                  />
                </label>
              ) : (
                <div className="space-y-1.5">
                  <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                    <span>資料夾路徑</span>
                    <input
                      required
                      data-testid="import-folder-path"
                      placeholder="例如 D:\SegmentAnyTooth\examples"
                      value={path}
                      onChange={(e) => setPath(e.target.value)}
                      className="field-control mono-num"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPath('D:\\SegmentAnyTooth\\examples')}
                    className="btn-ghost h-6 px-2 text-[11.5px] text-accent hover:text-accent-hover"
                  >
                    使用 SegmentAnyTooth 範例路徑
                  </button>
                </div>
              )}

              <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                <span>資料集名稱</span>
                <input
                  required
                  name="name"
                  data-testid="import-dataset-name"
                  placeholder="輸入資料集名稱"
                  className="field-control"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                  <span>版本（選填）</span>
                  <input name="version" placeholder="v1.0" className="field-control" />
                </label>
                <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                  <span>授權條款（選填）</span>
                  <input name="license" placeholder="CC-BY / Research" className="field-control" />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                  <span>預設視角</span>
                  <select name="view" className="field-select">
                    <Options values={views} />
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                  <span>預設分組</span>
                  <select name="split" className="field-select">
                    <Options values={splits} />
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1 text-[12px] text-ink-secondary">
                <span>類別對應 JSON（選填）</span>
                <textarea
                  name="mapping"
                  rows={2}
                  placeholder='{"0":"caries"}'
                  className="field-control h-auto py-1.5 mono-num resize-none"
                />
              </label>

              {error && (
                <div className="flex items-start gap-2 rounded-[6px] border border-clinical-caries/40 bg-clinical-cariesSoft p-2.5 text-[12px] text-clinical-caries">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-border-whisper">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStudio({ modal: undefined })}
                  className="btn-secondary"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="btn-primary px-4"
                  data-testid={zip ? 'submit-zip-import' : 'submit-folder-import'}
                >
                  {busy ? '匯入中...' : '開始匯入'}
                </button>
              </div>
            </fieldset>
          </form>
        )}
      </div>
    </div>
  )
}
