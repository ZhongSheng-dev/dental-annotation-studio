import type { Box, Tooth } from '../types/studio'
import type { Size, Point } from './coordinates'

export const labelFdi = (t: Tooth) => t.confirmed_fdi ?? t.predicted_fdi
export const pill = { width: 36, height: 24 }

// Work in screen pixels so zoom never changes the pill size or clearance.
export function labelLayout(boxes: Box[], image: Size, scale: number): Point[] {
  const width = image.width * scale, height = image.height * scale
  const w = Math.min(width, pill.width), h = Math.min(height, pill.height)
  const placed: Point[] = []
  for (const box of boxes) {
    const l = box.bbox_x1 * scale, r = box.bbox_x2 * scale
    const t = box.bbox_y1 * scale, b = box.bbox_y2 * scale
    const cx = (l + r - w) / 2, cy = (t + b - h) / 2
    let best = { x: 0, y: 0 }, cost = Infinity
    search: for (const offset of [0, .5, -.5, 1, -1, 1.5, -1.5, 2, -2]) {
      const dx = offset * (w + 4), dy = offset * (h + 4)
      for (const [a, z] of [[cx+dx,t-h-6],[cx+dx,b+6],[l-w-6,cy+dy],[r+6,cy+dy]]) {
        const x = Math.max(0, Math.min(width-w, a))
        const y = Math.max(0, Math.min(height-h, z))
        const inside = boxes.some(q => x < q.bbox_x2*scale && x+w > q.bbox_x1*scale &&
          y < q.bbox_y2*scale && y+h > q.bbox_y1*scale)
        const collisions = placed.filter(p => Math.abs(x-p.x) < w+2 && Math.abs(y-p.y) < h+2).length
        const score = collisions * 4 + Number(inside) + Number(x < r && x+w > l && y < b && y+h > t)
        if (score < cost) { best = {x,y}; cost = score }
        if (!cost) break search
      }
    }
    placed.push(best)
  }
  return placed.map(p => ({ x: p.x / scale, y: p.y / scale }))
}
