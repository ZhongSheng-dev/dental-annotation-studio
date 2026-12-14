import {test,expect} from 'vitest'
import {fit,zoom,pan,toStage,stagePointerToImageCoords,clampBox,clampResize} from '../utils/coordinates'
const size={width:800,height:600}
test('resizing past the top-left boundary keeps the right and bottom edges anchored',()=>{
 const box=clampResize({x:-20,y:-10},{width:140,height:90},size)
 expect(box).toEqual({bbox_x1:0,bbox_y1:0,bbox_x2:120,bbox_y2:80})
})
test('fit centers original pixels and round trips after pan',()=>{
 const v=fit(size,{width:4000,height:2000})
 expect(toStage({x:2000,y:1000},v)).toEqual({x:400,y:300})
 const moved=pan(v,{x:-201,y:32})
 const p={x:2590,y:530}
 const q=stagePointerToImageCoords(toStage(p,moved),moved)
 expect(q.x).toBeCloseTo(p.x)
 expect(q.y).toBeCloseTo(p.y)
})
test('cursor remains anchored even at zoom limits',()=>{
 const p={x:0,y:211},v={x:14,y:-39,scale:.5}
 for(const factor of [.00001,1.2,1000]){
  const q=toStage(stagePointerToImageCoords(p,v),zoom(v,p,factor))
  expect(q.x).toBeCloseTo(p.x)
  expect(q.y).toBeCloseTo(p.y)
 }
})
test('reverse drag, clipped edges, zero area',()=>{
 expect(clampBox({x:900,y:700},{x:-30,y:20},size)).toEqual({bbox_x1:0,bbox_y1:20,bbox_x2:800,bbox_y2:600})
 expect(clampBox({x:-30,y:0},{x:0,y:80},size)).toBeNull()
})
