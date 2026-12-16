import { hitTestMasks, maskColor, renderMasks } from '../utils/maskOverlay'
import { Sheet } from './Sheet'
import { labelFdi, labelLayout, pill } from '../utils/labelLayout'
import { useMemo, useLayoutEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import { Stage, Layer, Group, Image, Rect, Transformer, Text } from 'react-konva'
import { useStudioStore as useStudio, setStudio, tooth } from '../store/useStudioStore'
import {
  clampBox,
  clampResize,
  pan,
  Point,
  stagePointerToImageCoords,
  zoom,
} from '../utils/coordinates'
import type { Box, Tooth, Lesion } from '../types/studio'

import { names } from './ImageSidebar'
import { allowed } from '../utils/fdi'

export const LESION_COLORS = {
  periodontitis: '#E36EA9',
  retained_root: '#56C6EC',
  caries: '#DC5353',
  gingivitis: '#D99335',
  other_visible_finding: '#8B74C9',
}

const ACCENT_TEAL = '#76D6C2'
const TOOTH_SKY = '#56A8D8'

function shape(b: Box) {
  return {
    x: b.bbox_x1,
    y: b.bbox_y1,
    width: b.bbox_x2 - b.bbox_x1,
    height: b.bbox_y2 - b.bbox_y1,
  }
}

function Mark({ row, badge, image: i }: { image: {width:number;height:number}; row: (Tooth | Lesion) & Box; badge?: Point }) {
  const s = useStudio()
  const k = 1 / s.view.scale
  const selected = s.selected === row.id
  const isTooth = 'confirmed_fdi' in row
  const show = (isTooth ? s.boxes : s.lesions)
  const label = badge && isTooth && s.labels && labelFdi(row)
  const predicted = isTooth && !row.confirmed_fdi && !!row.predicted_fdi
  const ref = useRef<Konva.Rect>(null)
  const tr = useRef<Konva.Transformer>(null)

  const editable =
    selected && show && !s.space && s.mode !== 'quick' && !(isTooth && row.source_type === 'ai') && (isTooth ? s.mode !== 'lesion' : s.mode !== 'manual')

  const baseColor = isTooth ? TOOTH_SKY : LESION_COLORS[row.lesion_type]
  const strokeColor = selected ? ACCENT_TEAL : baseColor
  const b = shape(row)
  const tag = isTooth ? '' : names[row.lesion_type]
  const tagWidth = tag.length * 14 + 14

  useLayoutEffect(() => {
    if (editable && tr.current && ref.current) {
      tr.current.nodes([ref.current])
    }
  }, [editable, row])

  const select = () => setStudio({ selected: row.id, overlapCandidates: [] })

  function commitDrag() {
    const n = ref.current!
    const x = Math.min(Math.max(0, n.x()), i.width - b.width)
    const y = Math.min(Math.max(0, n.y()), i.height - b.height)
    commit(clampBox({ x, y }, { x: x + b.width, y: y + b.height }, i))
  }

  function commitResize() {
    const n = ref.current!
    commit(
      clampResize(
        n.position(),
        { width: n.width() * n.scaleX(), height: n.height() * n.scaleY() },
        i,
      ),
    )
  }

  function commit(box: Box | null) {
    const n = ref.current!
    n.scale({ x: 1, y: 1 })
    n.setAttrs(b)
    if (box) {
      s.edit({ entity: isTooth ? 'teeth' : 'lesions', id: row.id, data: box })
    }
  }

  const hovered = s.hoveredId === row.id
  const hover = {
    onMouseEnter: () => setStudio({hoveredId:row.id}),
    onMouseLeave: () => setStudio({hoveredId:undefined}),
  }
  const badgeHeightPx = Math.min(pill.height, i.height / k)
  const badgeWidthPx = Math.min(pill.width, i.width / k)

  return (
    <>
      {show && (
        <Rect
          ref={ref}
          {...b}
          stroke={strokeColor}
          strokeWidth={(selected ? 2.4 : hovered ? 1.8 : 1.15) * k}
          opacity={selected ? 1 : hovered ? .88 : Math.min(s.opacity, .52)}
          {...hover}
          fill={selected ? 'rgba(43, 158, 155, 0.10)' : s.mode === 'quick' ? 'transparent' : undefined}
          listening={!s.space && s.mode !== 'quick' && !(isTooth && s.mode === 'lesion')}
          draggable={editable}
          onClick={select}
          onDragEnd={commitDrag}
          onTransformEnd={commitResize}
        />
      )}

      {show && tag && (
        <Group x={Math.max(0,Math.min(b.x,i.width-tagWidth*k))}
          y={b.y >= 24*k ? b.y-24*k : b.y+3*k} scaleX={k} scaleY={k}
          listening={!s.space} onClick={select}>
          <Rect width={tagWidth} height={22} fill={baseColor} stroke="#10151e" cornerRadius={4}/>
          <Text text={tag} x={7} y={4} fontStyle="bold" fontSize={14} fill="#090c12"/>
        </Group>
      )}
      {/* High-contrast FDI pill always stays at full opacity independent of mask opacity slider */}
      {label && (
        <Group
          {...badge}
          {...hover}
          scaleX={k}
          scaleY={k}
          opacity={1}
          onClick={e => {
            e.cancelBubble = true
            select()
          }}
          listening={!s.space}
        >
          <Rect
            width={badgeWidthPx}
            height={badgeHeightPx}
            cornerRadius={10}
            fill="rgba(11, 15, 23, 0.92)"
            stroke={predicted && !selected ? '#D99335' : ACCENT_TEAL}
            dash={predicted ? [4,3] : undefined}
            strokeWidth={1.5}
          />
          <Text
            text={String(label)}
            width={badgeWidthPx}
            height={badgeHeightPx}
            align="center"
            verticalAlign="middle"
            fontSize={Math.min(15, badgeWidthPx / 2, badgeHeightPx)}
            fontStyle="bold"
            fontFamily='"Segoe UI", sans-serif'
            fill="#FFFFFF"
          />
        </Group>
      )}

      {editable && (
        <Transformer
          ref={tr}
          rotateEnabled={false}
          flipEnabled={false}
          keepRatio={false}
          anchorSize={7}
          anchorCornerRadius={2}
          anchorFill="#E6ECF5"
          anchorStroke={ACCENT_TEAL}
          borderEnabled={false}
        />
      )}
    </>
  )
}

export function KonvaImagePane({
  left = false,
  bitmap,
}: {
  left?: boolean
  bitmap?: HTMLImageElement
}) {
  const s = useStudio()
  const i = s.image
  const hidden = s.hideOverlay || s.original
  const v = s.view
  const badges = useMemo(() => {
    if (!i || left || !s.labels || hidden) return new Map<string, Point>()
    const teeth = i.teeth.filter((t): t is Tooth & Box => t.bbox_x1 !== null && !!labelFdi(t))
    const positions = labelLayout(teeth, i, v.scale)
    return new Map(teeth.map((t, index) => [t.id, positions[index]]))
  }, [i, left, s.labels, hidden, v.scale])
  const visible = !left && s.masksVisible && !hidden
  // Finding-only saves replace the image object without changing mask pixels.
  const colors = i?.teeth.map(t=>t.id+":"+maskColor(t)).join(",")
  const overlay = useMemo(() => i && visible && s.masks.length
    ? renderMasks(i,s.masks,i.teeth,s.selected,s.hoveredId) : undefined,
    [i?.id,i?.width,i?.height,colors,visible,s.masks,s.selected,s.hoveredId])
  function hits(e: Konva.KonvaEventObject<MouseEvent>) {
    const {x,y} = stagePointerToImageCoords(pointer(e),v)
    return hitTestMasks(x,y,s.masks,i!.teeth)
  }
  const gesture = useRef<{ start: Point; pan: boolean; moved: boolean; pick: boolean; view: typeof v } | null>(null)
  const [draft, setDraft] = useState<Box | null>(null)

  useLayoutEffect(() => {
    gesture.current = null
    setDraft(null)
  }, [i?.id, hidden])

  const pointer = (e: Konva.KonvaEventObject<MouseEvent>) =>
    e.target.getStage()!.getPointerPosition()!

  function move(e: Konva.KonvaEventObject<MouseEvent>) {
    const g = gesture.current
    if (!s.loading && !hidden && !g && i && s.mode==='quick' && !s.space && e.target===e.target.getStage()) {
      const hoveredId = hits(e)[0]?.id
      if (hoveredId!==s.hoveredId) setStudio({hoveredId})
    }
    if (!g || !i) return null
    const p = pointer(e)
    g.moved ||= Math.hypot(p.x-g.start.x,p.y-g.start.y) >= 4
    if (g.pan) {
      setStudio({ view: pan(g.view, { x: p.x - g.start.x, y: p.y - g.start.y }) })
      return null
    }
    if (g.pick) return null
    const box = clampBox(
      stagePointerToImageCoords(g.start, g.view),
      stagePointerToImageCoords(p, g.view),
      i,
    )
    setDraft(box)
    return box
  }

  function finish(e: Konva.KonvaEventObject<MouseEvent>) {
    const g = gesture.current
    const b = move(e)
    gesture.current = null
    setDraft(null)
    if (g?.pick && !g.pan && !g.moved && e.evt.button === 0 && !s.loading) {
      const candidates = hits(e)
      setStudio({ selected: candidates.length===1 ? candidates[0].id : undefined,
        overlapCandidates: candidates.length>1 ? candidates : [] })
      return
    }
    if (!b || Math.min(b.bbox_x2 - b.bbox_x1, b.bbox_y2 - b.bbox_y1) * v.scale < 3) return
    const t = tooth(s)
    if (s.mode === 'manual') {
      const id = t?.geometry_type === 'none' ? t.id : undefined
      s.edit({
        entity: 'teeth',
        id,
        data: {
          ...b,
          geometry_type: 'bbox',
          ...(!id && { presence_status: 'present', visibility_status: 'visible' }),
        },
      })
    } else if (s.mode === 'lesion') {
      const gingival = !allowed(s.kind,'whole_tooth')
      s.edit({
        entity: 'lesions',
        data: {
          ...b,
          tooth_instance_id: gingival ? null : t?.id ?? null,
          lesion_type: s.kind,
          granularity: gingival ? 'gingival_region' : 'lesion',
          status: 'positive',
        },
      })
    }
  }



  return (
    <section
      className="flex flex-col bg-surface-well min-h-0 min-w-0"
      data-testid={left ? 'canvas-original' : 'canvas-overlay'}
      data-mask-count={overlay?s.masks.length:0} data-fdi-count={badges.size}
      data-selected={s.selected ?? ''} data-scale={v.scale} data-x={v.x} data-y={v.y}
      data-hidden={hidden} data-ready={!!bitmap}
    >
      <div className="caption">{left || hidden ? '原始影像' : '標註疊圖'}</div>
      {/* Imaging Viewport Well */}
      <div
        className="surface relative flex-1 min-h-0 overflow-hidden bg-surface-well"
        style={{
          cursor: s.space ? 'grab' : s.mode === 'quick' ? 'default' : 'crosshair',
        }}
      >
        {!bitmap && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-secondary">
            <span className="text-[13px]">
              {i || s.loading ? '載入影像中...' : left ? '請點選上方「匯入」載入影像' : '尚未選取影像'}
            </span>
          </div>
        )}

        {i && bitmap && (
          <Stage
            {...s.size}
            onWheel={(e) => {
              e.evt.preventDefault()
              if (!gesture.current) {
                setStudio({
                  view: zoom(v, pointer(e), e.evt.deltaY < 0 ? 1.15 : 1 / 1.15),
                })
              }
            }}
            onMouseDown={(e) => {
              if (s.loading || e.evt.button > 1 || e.target !== e.target.getStage()) return
              const drag = s.space || e.evt.button === 1
              gesture.current = { start: pointer(e), pan: drag, view: v, moved: false,
                pick: left || hidden || s.mode === 'quick' }
            }}
            onMouseMove={move}
            onMouseUp={finish}
            onMouseLeave={() => {
              setStudio({hoveredId:undefined})
              gesture.current = null
              setDraft(null)
            }}
          >
            <Layer>
              <Group x={v.x} y={v.y} scaleX={v.scale} scaleY={v.scale}>
                <Image image={bitmap} width={i.width} height={i.height} listening={false} />
                {overlay && <Image image={overlay} opacity={s.opacity} listening={false} />}
                {!left && !hidden && [...i.teeth, ...i.lesions]
                  .filter((r): r is (Tooth | Lesion) & Box => r.bbox_x1 !== null)
                  .map((r) => (
                    <Mark image={i} key={`${r.id}-${r.version}`} row={r} badge={badges.get(r.id)} />
                  ))}
                {!left && !hidden && s.lesions && i.imported_annotations.filter(a=>a.review_status==='pending').map((a,n)=>{
                  const box=(a.normalized_annotation_json as {bbox?:number[]}|null)?.bbox
                  if(a.source_format!=='dental_pipeline'||!box)return null
                  const [x,y,x2,y2]=box,color=a.normalized_class==='caries'?'#ffbc36':'#65ffff'
                  return <Group key={a.id} x={x} y={y} listening={false}>
                    <Rect width={x2-x} height={y2-y} stroke={color} strokeWidth={2/v.scale} dash={[6/v.scale,3/v.scale]}/>
                    <Text text={'#'+(n+1)} fill={color} stroke="#102134" strokeWidth={3/v.scale} fillAfterStrokeEnabled fontStyle="bold" fontSize={16/v.scale}/>
                  </Group>
                })}
                {!hidden && draft && (
                  <Rect
                    {...shape(draft)}
                    stroke={ACCENT_TEAL}
                    strokeWidth={2 / v.scale}
                    dash={[6 / v.scale, 4 / v.scale]}
                    fill="rgba(43, 158, 155, 0.14)"
                    listening={false}
                  />
                )}
              </Group>
            </Layer>
          </Stage>
        )}
      </div>
      {!left && s.overlapCandidates.length>1 && <Sheet width={310} title="選擇重疊牙齒"
        close={()=>setStudio({overlapCandidates:[]})}>
        <div className="grid gap-2">{s.overlapCandidates.map((t,n)=>
          <button key={t.id} className="btn-secondary" data-testid={'overlap-'+t.id}
            onClick={()=>setStudio({selected:t.id,overlapCandidates:[]})}>
            {n+1} · FDI {labelFdi(t)??'—'} {t.confirmed_fdi?'已確認':t.predicted_fdi?'AI 待審':'未指定'}
          </button>)}</div>
      </Sheet>}
    </section>
  )
}

