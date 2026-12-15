import type { MaskEntry, Tooth } from '../types/studio'
import type { Size } from './coordinates'

export function decodeRle(runs: number[], width: number, height: number) {
  const pixels = new Uint8Array(width * height)
  let offset = 0
  runs.forEach((length, i) => {
    if (!Number.isSafeInteger(length) || length < 0) throw Error('Invalid RLE run')
    if (i % 2) pixels.fill(1, offset, offset + length)
    offset += length
  })
  if (offset !== pixels.length) throw Error('Invalid RLE size')
  return pixels
}

// Mask entries are immutable for the lifetime of an image snapshot.
const decoded = new WeakMap<MaskEntry, { pixels: Uint8Array; area: number }>()
function decode(m: MaskEntry) {
  let result = decoded.get(m)
  if (!result) {
    const pixels = decodeRle(m.rle, m.width, m.height)
    result = { pixels, area: m.rle.reduce((sum, n, i) => sum + (i % 2 ? n : 0), 0) }
    decoded.set(m, result)
  }
  return result
}

export function hitTestMasks(x: number, y: number, masks: MaskEntry[], teeth: Tooth[]) {
  const hits: { tooth: Tooth; area: number }[] = []
  const px = Math.floor(x), py = Math.floor(y)
  for (const m of masks) {
    const u = px - m.offset_x, v = py - m.offset_y
    if (u < 0 || v < 0 || u >= m.width || v >= m.height) continue
    const { pixels, area } = decode(m)
    if (!pixels[v * m.width + u]) continue
    const tooth = teeth.find(t => t.id === m.tooth_instance_id)
    if (tooth) hits.push({ tooth, area })
  }
  // Preserve selection of hand-drawn boxes without approximating mask geometry.
  for (const tooth of teeth) {
    const { bbox_x1:l, bbox_y1:t, bbox_x2:r, bbox_y2:b } = tooth
    if (tooth.geometry_type === 'bbox' && l != null && r != null && t != null && b != null &&
        px >= l && px < r && py >= t && py < b) hits.push({ tooth, area: (r-l)*(b-t) })
  }
  return hits.sort((a,b) => Number(a.tooth.geometry_type === 'bbox') - Number(b.tooth.geometry_type === 'bbox')
    || a.area - b.area || a.tooth.id.localeCompare(b.tooth.id)).map(h => h.tooth)
}

const palette = [0x40dbc3,0xf6af57,0x6299ff,0xf481a2,0x97da69,0xb499ff,0x4ccdf2,0xff8464]
export function maskColor(t: Tooth) {
  const key = t.confirmed_fdi ?? t.predicted_fdi ?? Array.from(t.id).reduce((a,c) => (a*31+c.charCodeAt(0))>>>0,0)
  return palette[key % palette.length]
}

const tiles = new WeakMap<MaskEntry, { color: number; tile: HTMLCanvasElement }>()
function coloredTile(m: MaskEntry, color: number) {
  const cached = tiles.get(m)
  if (cached?.color === color) return cached.tile
  const tile = document.createElement('canvas')
  tile.width = m.width
  tile.height = m.height
  const ctx = tile.getContext('2d')!
  const data = ctx.createImageData(m.width, m.height)
  const { pixels } = decode(m)
  for (let i=0; i<pixels.length; i++) {
    if (!pixels[i]) continue
    data.data[i*4] = color >> 16
    data.data[i*4+1] = (color >> 8) & 255
    data.data[i*4+2] = color & 255
    data.data[i*4+3] = 255
  }
  ctx.putImageData(data,0,0)
  tiles.set(m,{color,tile})
  return tile
}

export function renderMasks(size: Size, masks: MaskEntry[], teeth: Tooth[], selected?: string, hovered?: string) {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')!
  const alpha = (m: MaskEntry) => m.tooth_instance_id === selected ? .76 : m.tooth_instance_id === hovered ? .59 : .36
  for (const m of [...masks].sort((a,b) => alpha(a)-alpha(b))) {
    const t = teeth.find(t => t.id === m.tooth_instance_id)
    if (!t) continue
    ctx.globalAlpha = alpha(m)
    ctx.drawImage(coloredTile(m,maskColor(t)),m.offset_x,m.offset_y)
  }
  return canvas
}
