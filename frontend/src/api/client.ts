import type {Health,Entry,Dataset,ImageDetail,ImageSummary,Metadata,Imported,Audit,Changes,ToothRow,Lesion} from '../types/studio'
export const root='/api/v1'
async function request<T>(path:string,method='GET',data?:object):Promise<T>{
 const form=data instanceof FormData
 const r=await fetch(root+path,{method,headers:data&&!form?{'Content-Type':'application/json'}:{},body:form?data:JSON.stringify(data)})
 const result=await r.json().catch(()=>null)
 if(!r.ok||!result){
  const detail=result?.detail
  throw Error(detail?.current_version?'版本衝突，請重新載入影像':typeof detail==='string'?detail:JSON.stringify(detail??'無法連線至後端 '+r.status))
 }
 return result
}
export const api={
 health:()=>request<Health>('/health'),
 catalog:()=>request<Entry[]>('/fdi/catalog'),
 datasets:()=>request<Dataset[]>('/datasets'),
 images:(id:string,offset:number)=>request<{items:ImageSummary[],total:number}>('/datasets/'+id+'/images?limit=100&offset='+offset),
 image:(id:string)=>request<ImageDetail>('/images/'+id),
 logs:(id:string)=>request<Audit[]>('/images/'+id+'/audit-logs'),
 write:(path:string,method:string,data?:Changes & {expected_version?:number})=>request<ToothRow|Lesion|ImageDetail>(path,method,data),
 import:(meta:Metadata,source:string|File)=>{
  if(typeof source==='string')return request<Imported>('/datasets/import/folder','POST',{...meta,folder_path:source})
  const form=new FormData()
  form.append('metadata',JSON.stringify(meta))
  form.append('file',source)
  return request<Imported>('/datasets/import/zip','POST',form)
 }
}
