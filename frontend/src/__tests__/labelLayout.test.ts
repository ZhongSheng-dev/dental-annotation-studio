import { test, expect } from 'vitest'
import { labelLayout, pill } from '../utils/labelLayout'
import { resizeView } from '../store/useStudioStore'
import { stagePointerToImageCoords } from '../utils/coordinates'

const size = {width:300,height:200}
const box = {bbox_x1:80,bbox_x2:130,bbox_y1:60,bbox_y2:100}
test('prefer top, bottom, left and right within bounds', () => {
  const tall = {...box,bbox_y1:0,bbox_y2:200}
  expect(labelLayout([box],size,1)[0].y + pill.height).toBeLessThan(60)
  expect(labelLayout([{...box,bbox_y1:0}],size,1)[0].y).toBeGreaterThan(100)
  expect(labelLayout([tall],size,1)[0].x + pill.width).toBeLessThan(80)
  expect(labelLayout([{...tall,bbox_x1:0}],size,1)[0].x).toBeGreaterThan(130)
})
test('adjacent labels avoid collisions at different scales', () => {
  for (const scale of [.6,1,3]) {
    const points = labelLayout([box,box,{...box,bbox_x2:300,bbox_x1:298}],size,scale)
    points.forEach(({x,y},index) => {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x*scale+pill.width).toBeLessThanOrEqual(size.width*scale)
      expect(y*scale+pill.height).toBeLessThanOrEqual(size.height*scale)
      for (const p of points.slice(0,index))
        expect(Math.abs(p.x-x)*scale >= pill.width || Math.abs(p.y-y)*scale >= pill.height).toBe(true)
    })
  }
})
test('single, dual and inspector resize retain panned center and zoom', () => {
  const initial = {scale:2.5,x:-135,y:30}
  let previous = size, view = initial
  for (const next of [{width:150,height:200},{width:460,height:210},size]) {
    view = resizeView(previous,next,view)
    expect(view.scale).toBe(initial.scale)
    expect(stagePointerToImageCoords({x:next.width/2,y:next.height/2},view))
      .toEqual(stagePointerToImageCoords({x:150,y:100},initial))
    previous = next
  }
})
