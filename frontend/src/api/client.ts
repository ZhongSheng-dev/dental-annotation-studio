import type {ExportMode,ExportSummary,Status,InferenceStatus,InferenceOptions,BatchOptions,RunResponse,InferenceJob,MaskEntry,Identity,ExportPreview,ExportOptions,ExportResponse,Health,Entry,Dataset,ImageDetail,ImageSummary,Metadata,Imported,Audit,Changes,ToothRow,Lesion} from '../types/studio'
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
function exportQuery(mode:ExportMode,classes?:string[]){
 const query=new URLSearchParams({export_mode:mode})
 classes?.forEach(c=>query.append('target_classes',c))
 return query.toString()
}
export const api={
 inferenceStatus:()=>request<InferenceStatus>('/system/inference-status'),
 runInference:(id:string,opts:InferenceOptions)=>request<RunResponse>('/inference/images/'+id,'POST',opts),
 startBatchInference:(id:string,opts:BatchOptions)=>request<InferenceJob>('/inference/datasets/'+id+'/batch','POST',opts),
 jobs:(dataset:string)=>request<InferenceJob[]>('/inference/jobs?dataset_id='+dataset),
 restart:(id:string,action:'retry-failed'|'resume')=>request<InferenceJob>('/inference/jobs/'+id+'/'+action,'POST'),
 confirmAll:(i:ImageDetail)=>request<ImageDetail>('/images/'+i.id+'/confirm-ai-teeth?expected_version='+i.annotation_version,'POST'),
 batchFinding:(i:ImageDetail,lesion_type:string,status:string)=>request<ImageDetail>('/images/'+i.id+'/batch-findings','POST',
  {lesion_type,status,confirmed:true,expected_version:i.annotation_version}),
 job:(id:string)=>request<InferenceJob>('/inference/jobs/'+id),
 cancelJob:(id:string)=>request<InferenceJob>('/inference/jobs/'+id+'/cancel','POST'),
 masks:(id:string)=>request<{image_id:string;width:number;height:number;masks:MaskEntry[]}>('/images/'+id+'/masks'),
 hitTest:(id:string,x:number,y:number)=>request<{image_id:string;hits:(Identity & {hit_source:'mask'|'bbox';area:number})[]}>('/images/'+id+'/hit-test','POST',{x,y}),
 reviewClass:(id:string,kind:string,status:Status)=>request<ImageDetail>('/images/'+id+'/class-reviews/'+kind,'PUT',{status}),
 resolveSource:(id:string,key:string,action:'adopt'|'reject')=>request<ImageDetail>('/images/'+id+'/imported-annotations/'+key+'/'+action,'POST'),
 exportLabel:(id:string,mode:ExportMode,classes?:string[])=>request<ExportPreview>('/images/'+id+'/export-label?'+exportQuery(mode,classes)),
 exportSummary:(id:string,mode:ExportMode,classes?:string[])=>request<ExportSummary>('/datasets/'+id+'/export/preview?'+exportQuery(mode,classes)),
 exportPerImage:(id:string,opts:ExportOptions)=>request<ExportResponse>('/datasets/'+id+'/export/per-image','POST',opts),
 async download(id:string){
  const response=await fetch(root+'/exports/'+id+'/download')
  if(!response.ok)throw Error('ZIP 下載失敗 '+response.status)
  return response.blob()
 },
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
