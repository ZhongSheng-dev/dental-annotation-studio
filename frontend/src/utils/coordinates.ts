import type {Box} from '../types/studio'
export interface Point{x:number;y:number}
export interface Viewport extends Point{scale:number}
export interface Size{width:number;height:number}
export const stagePointerToImageCoords=(p:Point,v:Viewport)=>({x:(p.x-v.x)/v.scale,y:(p.y-v.y)/v.scale})
export const toStage=(p:Point,v:Viewport)=>({x:p.x*v.scale+v.x,y:p.y*v.scale+v.y})
export const pan=(v:Viewport,d:Point)=>({...v,x:v.x+d.x,y:v.y+d.y})
export function zoom(v:Viewport,p:Point,factor:number){
 const anchor=stagePointerToImageCoords(p,v)
 const scale=Math.min(64,Math.max(.001,v.scale*factor))
 return {scale,x:p.x-anchor.x*scale,y:p.y-anchor.y*scale}
}
export function fit(s:Size,i:Size){
 const scale=.95*Math.min(s.width/i.width,s.height/i.height)
 return {scale,x:(s.width-i.width*scale)/2,y:(s.height-i.height*scale)/2}
}
export function clampBox(a:Point,b:Point,s:Size):Box|null{
 const bbox_x1=Math.max(0,Math.min(a.x,b.x)),bbox_y1=Math.max(0,Math.min(a.y,b.y))
 const bbox_x2=Math.min(s.width,Math.max(a.x,b.x)),bbox_y2=Math.min(s.height,Math.max(a.y,b.y))
 return bbox_x1<bbox_x2&&bbox_y1<bbox_y2?{bbox_x1,bbox_y1,bbox_x2,bbox_y2}:null
}
export function clampResize({x,y}:Point,{width,height}:Size,image:Size){
 return clampBox({x,y},{x:x+width,y:y+height},image)
}
export function coords({bbox_x1,bbox_y1,bbox_x2,bbox_y2}:Record<keyof Box,number|null>){
 return {bbox_x1,bbox_y1,bbox_x2,bbox_y2}
}
