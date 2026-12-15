import {api,root} from '../api/client'
import type {ImageSummary} from '../types/studio'

const bitmaps=new Map<string,HTMLImageElement>()
export function bitmapFor(id:string){
 let img=bitmaps.get(id)
 if(!img || (img.complete && !img.naturalWidth)){
  img=new Image()
  img.src=root+'/images/'+id+'/file'
 }
 bitmaps.delete(id)
 bitmaps.set(id,img)
 if(bitmaps.size>2)bitmaps.delete(bitmaps.keys().next().value!)
 return img
}

const fetchPair=(id:string)=>Promise.all([api.image(id),api.masks(id)])
let next:{id:string;version:number;pair:ReturnType<typeof fetchPair>}|undefined
export function prefetch(row?:ImageSummary){
 if(!row){next=undefined;return}
 const {id,annotation_version:version}=row
 if(next?.id===id && next.version===version)return
 bitmapFor(id)
 const pair=fetchPair(id)
 next={id,version,pair}
 void pair.catch(()=>{if(next?.pair===pair)next=undefined})
}
export async function consume(id:string,version?:number){
 const cached=next
 next=undefined
 if(cached?.id===id && cached.version===version){
  try{return await cached.pair}catch{/* Retry on foreground load. */}
 }
 return fetchPair(id)
}
