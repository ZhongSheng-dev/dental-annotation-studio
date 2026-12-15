import { test,expect } from 'vitest'
import { decodeRle,hitTestMasks } from '../utils/maskOverlay'
import type { Tooth,MaskEntry } from '../types/studio'

test('row-major background-first runs, leading zero and invalid lengths',()=>{
 expect([...decodeRle([0,2,1,1,2],3,2)]).toEqual([1,1,0,1,0,0])
 expect(()=>decodeRle([1],2,2)).toThrow()
 expect(()=>decodeRle([5,-1],2,2)).toThrow()
})
test('pixel hits respect crop origins, holes, exclusive bounds and foreground area',()=>{
 const mask={tooth_instance_id:'large',offset_x:5,offset_y:7,width:3,height:2,rle:[0,2,1,2,1]} as MaskEntry
 const masks=[mask,{...mask,tooth_instance_id:'small',rle:[1,1,4]}]
 const teeth=masks.map(m=>({id:m.tooth_instance_id,geometry_type:'mask'} as Tooth))
 const hit=(x:number,y:number)=>hitTestMasks(x,y,masks,teeth).map(t=>t.id)
 expect(hit(6.9,7.1)).toEqual(['small','large'])
 expect(hit(5,8)).toEqual(['large'])
 expect(hit(7,7)).toEqual([])
 expect(hit(8,7)).toEqual([])
 expect(hit(4.99,8)).toEqual([])
})

import {stagePointerToImageCoords} from '../utils/coordinates'

test('masks take precedence and only unique manual geometry is a fallback',()=>{
 const box={id:'a',geometry_type:'bbox',bbox_x1:1,bbox_y1:1,bbox_x2:5,bbox_y2:5} as Tooth
 const masked={...box,id:'m',geometry_type:'mask'} as Tooth
 const mask={tooth_instance_id:'m',offset_x:2,offset_y:2,width:1,height:1,rle:[0,1]} as MaskEntry
 const {x,y}=stagePointerToImageCoords({x:1,y:12},{x:-4,y:7,scale:2})
 expect([x,y]).toEqual([2.5,2.5])
 expect(hitTestMasks(x,y,[mask],[masked,box])).toEqual([masked])
 expect(hitTestMasks(3,3,[mask],[masked])).toEqual([])
 expect(hitTestMasks(3,3,[mask],[masked,box])).toEqual([box])
 expect(hitTestMasks(3,3,[],[box,{...box,id:'b'}])).toEqual([])
 expect(hitTestMasks(0,0,[],[box])).toEqual([])
 expect(hitTestMasks(x,y,[mask],[masked,box].map(t=>({...t,review_status:'rejected'})))).toEqual([])
})
