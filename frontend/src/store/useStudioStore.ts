import {create} from 'zustand'
import {api} from '../api/client'
import type {InferenceStatus,InferenceOptions,BatchOptions,InferenceJob,MaskEntry,Changes,Dataset,Entity,Entry,ImageDetail,ImageSummary,Kind,Status,Tooth,Lesion} from '../types/studio'
import {coords,fit,stagePointerToImageCoords,Size,Viewport} from '../utils/coordinates'
import {allowed} from '../utils/fdi'

type Command={entity:Entity;id?:string;data?:Changes;restore?:Lesion[];alias?:string;finding?:boolean}
type Mode='quick'|'lesion'|'manual'
export function resizeView(previous: Size, size: Size, view: Viewport) {
 const center = stagePointerToImageCoords({x:previous.width/2, y:previous.height/2}, view)
 return {scale:view.scale, x:size.width/2-center.x*view.scale, y:size.height/2-center.y*view.scale}
}
export function orderedTeeth(teeth: Tooth[]) {
 return [...teeth].sort((a,b) =>
  (a.confirmed_fdi ?? Number.MAX_SAFE_INTEGER) - (b.confirmed_fdi ?? Number.MAX_SAFE_INTEGER) ||
  (a.bbox_x1 ?? Number.MAX_SAFE_INTEGER) - (b.bbox_x1 ?? Number.MAX_SAFE_INTEGER))
}
export function isToothUnreviewed(t: Tooth) {
 return t.review_status==='unreviewed' || t.confirmed_fdi == null ||
  (['caries','gingivitis','periodontitis','retained_root'] as const).some(k=>
   (t.findings[k]?.status ?? 'unreviewed') === 'unreviewed')
}
export function running(job?:InferenceJob){
 return job?.status==='queued'||job?.status==='running'||(job?.status==='cancelled'&&!!job.current_image_id)
}
export function mockActive(s:State){
 return s.mockRunning || (running(s.activeJob)&&s.activeJob?.is_mock) || s.image?.teeth.some(t=>t.is_from_mock)
}
interface State {
 inferenceStatus?:InferenceStatus; activeJob?:InferenceJob; mockRunning:boolean
 masks:MaskEntry[]; masksVisible:boolean; overlapCandidates:Tooth[]
 runInference:(opts:InferenceOptions,view?:ImageDetail['view'])=>Promise<void>
 startBatchInference:(opts:BatchOptions)=>Promise<void>
 cancelBatchInference:()=>Promise<void>
 canvasLayout:'single'|'dual'; original:boolean; hideOverlay:boolean; inspectorOpen:boolean; hoveredId?:string
 prevTooth:()=>void; nextTooth:()=>void; nextUnreviewed:()=>void; confirmNext:()=>void
 datasets:Dataset[];dataset:string;catalog:Entry[];list:ImageSummary[];image?:ImageDetail;selected?:string
 mode:Mode;kind:Kind;space:boolean;view:Viewport;size:Size;opacity:number;labels:boolean;boxes:boolean;lesions:boolean
 modal?:'import'|'report'|'inference'|'export';error?:string;pending:number;loading:boolean;failed:boolean
 past:Command[];future:Command[];filters:{search:string;view:string;split:string;status:string}
 init:(id?:string)=>Promise<void>;open:(id:string)=>Promise<void>;step:(direction:number)=>void;fit:()=>void
 edit:(command:Command)=>void;undo:()=>void;redo:()=>void;remove:()=>void;quick:(kind:Kind,status:Status)=>void
}
const empty={search:'',view:'',split:'',status:''}
export function filtered(s:State){
 const f=s.filters
 return s.list.filter(i=>i.relative_path.toLowerCase().includes(f.search.toLowerCase())&&(!f.view||i.view===f.view)&&(!f.split||i.dataset_split===f.split)&&(!f.status||i.annotation_status===f.status))
}
export const tooth=(s:State)=>s.image?.teeth.find(t=>t.id===s.selected)
export const lesion=(s:State)=>s.image?.lesions.find(t=>t.id===s.selected)
const aliases=new Map<string,string>()
function resolve(id:string):string{
 while(aliases.has(id))id=aliases.get(id)!
 return id
}
function fields(row:Tooth|Lesion):Changes{
 const common={...coords(row),notes:row.notes}
 if('confirmed_fdi' in row){
  const {confirmed_fdi,mapping_status,presence_status,visibility_status,geometry_type}=row
  return {...common,...(row.source_type==='ai' && {review_status:row.review_status}),confirmed_fdi,mapping_status,presence_status,visibility_status,geometry_type}
 }
 const {tooth_instance_id,lesion_type,granularity,status,reviewer_id}=row
 return {...common,...(row.tooth_instance_ids ? {tooth_instance_ids:row.tooth_instance_ids} : {tooth_instance_id}),lesion_type,granularity,status,reviewer_id}
}

// Execute against the latest versions and return the inverse for the opposite stack.
async function perform(image:ImageDetail,c:Command){
 const {entity,restore,alias}=c
 const data=c.data&&{...c.data}
 if(data?.tooth_instance_ids)data.tooth_instance_ids=data.tooth_instance_ids.map(resolve)
 if(data?.tooth_instance_id)data.tooth_instance_id=resolve(data.tooth_instance_id)
 if(data&&!allowed(data.lesion_type??'',data.granularity??''))throw Error('牙齦炎與牙周病不可使用整牙框')
 const id=c.id&&resolve(c.id)
 const base='/images/'+image.id
 const row=entity==='images'?image:image[entity].find(r=>r.id===id)
 if(id&&!row)throw Error('找不到標註，請重新載入')
 let inverse:Command
 if(row&&'teeth' in row){
  const {view,dataset_split,subject_id,annotation_status}=row
  inverse={entity,id:row.id,data:{view,dataset_split,subject_id,annotation_status}}
 }else if(row){
  inverse={entity,id:data?id:undefined,data:fields(row),alias:data?undefined:id,
   restore:!data&&entity==='teeth'?image.lesions.filter(l=>l.tooth_instance_ids?.includes(id!) || l.tooth_instance_id===id):undefined}
 }else inverse={entity}
 const path='/'+entity+'/'+id
 const result=!data?await api.write(path+'?expected_version='+row!.version,'DELETE'):
  c.finding?await api.write(base+'/tooth-findings','PUT',{...data,expected_version:row?.version}):
  row?await api.write(path,'PATCH',{...data,expected_version:row.version}):
  await api.write(base+'/'+entity,'POST',data)
 if(!row)inverse.id=result.id
 // Soft deletes cannot be reversed in place. Redirect older stack entries to new IDs.
 if(alias)aliases.set(resolve(alias),result.id)
 if(restore?.length){
  const current=await api.image(image.id)
  for(const l of restore){
   const finding=l.granularity==='tooth_level_only'
   await perform(current,finding?{entity:'lesions',alias:l.id,data:fields(l)}:
    {entity:'lesions',id:l.id,data:l.tooth_instance_ids?{tooth_instance_ids:l.tooth_instance_ids}:{tooth_instance_id:result.id}})
  }
 }
 const parent=row&&'granularity' in row&&row.granularity==='tooth_level_only'?row.tooth_instance_id:undefined
 return {inverse,selected:data?result.id:parent??undefined}
}

let queue=Promise.resolve()
export const useStudioStore=create<State>((set,get)=>{
 function update(image:ImageDetail){
  const {teeth,lesions,imported_annotations,class_reviews,...summary}=image
  set(s=>({image,list:s.list.map(i=>i.id===image.id?summary:i)}))
 }
 function enqueue(command?:Command,direction?:'past'|'future'){
  if(!get().image||get().loading)return
  const selectionAtEdit=get().selected
  set(s=>({pending:s.pending+1,failed:false}))
  queue=queue.then(async()=>{
   const s=get(), image=s.image!
   let c=direction?s[direction].at(-1):command
   if(!c)return
   if(c.finding){
    const existing=image.lesions.find(l=>l.tooth_instance_id===c!.data?.tooth_instance_id&&l.lesion_type===c!.data?.lesion_type&&l.granularity==='tooth_level_only')
    c={...c,id:existing?.id}
   }
   const {inverse,selected}=await perform(image,c)
   const fresh=await api.image(image.id)
   update(fresh)
   const history=direction==='past'?{past:s.past.slice(0,-1),future:[...s.future,inverse]}:
    {past:[...s.past,inverse].slice(-100),future:direction?s.future.slice(0,-1):[]}
   // The manual creation endpoint cannot reconstruct an AI prediction or its mask.
   const removedAI = !c.data && c.entity==='teeth' && image.teeth.some(t=>t.id===c!.id && t.source_type==='ai')
   if(removedAI)set({past:[],future:[],masks:get().masks.filter(m=>m.tooth_instance_id!==c!.id)})
   else set(history)
   const changesSelection=direction||!c.id||!c.data
   if(changesSelection&&!c.finding&&c.entity!=='images'&&get().selected===selectionAtEdit){
    set({selected:fresh.lesions.find(l=>l.id===selected&&l.granularity==='tooth_level_only')?.tooth_instance_id??selected})
   }
  }).catch(async e=>{
   set({error:String(e),failed:true})
   try{
    const old=get().image!,fresh=await api.image(old.id)
    if(old.annotation_version!==fresh.annotation_version)set({past:[],future:[]})
    update(fresh)
   }catch{set({past:[],future:[]})}
  }).finally(()=>set(s=>({pending:s.pending-1})))
 }
 function navigate(direction: number, pendingOnly = false, fallback = false) {
  const {image, selected, loading} = get()
  if (!image?.teeth.length || loading) return
  const rows = orderedTeeth(image.teeth)
  const index = rows.findIndex(t => t.id === selected)
  const start = index < 0 && direction < 0 ? 0 : index
  const next = rows[(start + direction + rows.length) % rows.length]
  const candidates = [...rows.slice(index + 1), ...rows.slice(0, Math.max(index, 0))]
  const target = pendingOnly ? candidates.find(isToothUnreviewed) ?? (fallback ? next : undefined) : next
  if (target) set({selected: target.id})
 }
 return {
  masks:[],masksVisible:true,overlapCandidates:[],mockRunning:false,
  canvasLayout:'single', original:false, hideOverlay:false, inspectorOpen:true, hoveredId:undefined,
  prevTooth:()=>navigate(-1), nextTooth:()=>navigate(1),
  nextUnreviewed:()=>navigate(1,true), confirmNext:()=>navigate(1,true,true),
  datasets:[],dataset:'',catalog:[],list:[],filters:empty,mode:'quick',kind:'caries',space:false,
  size:{width:1,height:1},view:{scale:1,x:0,y:0},opacity:.9,labels:true,boxes:true,lesions:true,
  past:[],future:[],pending:0,loading:false,failed:false,
  async init(id){
   if(get().loading)return
   set({loading:true})
   await queue
   try{
    const [datasets,catalog,inferenceStatus]=await Promise.all([api.datasets(),api.catalog(),api.inferenceStatus().catch(e=>{
     set({error:String(e)})
     return undefined
    })])
    set({inferenceStatus})
    if(inferenceStatus?.active_job_id)set({activeJob:await api.job(inferenceStatus.active_job_id).catch(()=>undefined)})
    const dataset=datasets.find(d=>d.id===(id??localStorage.datasetId))?.id??datasets[0]?.id??''
    const list:ImageSummary[]=[]
    if(dataset)while(true){
     const page=await api.images(dataset,list.length)
     list.push(...page.items)
     if(list.length>=page.total||!page.items.length)break
    }
    set({dataset,datasets,catalog,list,filters:empty,image:undefined,masks:[],overlapCandidates:[],
     selected:undefined,hoveredId:undefined,past:[],future:[],loading:false})
    localStorage.datasetId=dataset
    const first=list.find(i=>i.id===localStorage.imageId)??list[0]
    if(first)await get().open(first.id)
   }catch(e){set({error:String(e),loading:false})}
  },
  async open(id){
   if(get().loading)return
   set({loading:true})
   await queue
   try{
    const [image,{masks}]=await Promise.all([api.image(id),api.masks(id).catch(e=>{
     set({error:String(e)})
     return {masks:[]}
    })])
    aliases.clear()
    localStorage.imageId=id
    update(image)
    set({masks,overlapCandidates:[],selected:undefined,hoveredId:undefined,past:[],future:[],view:fit(get().size,image),failed:false})
   }catch(e){set({error:String(e)})}finally{set({loading:false})}
  },
  async runInference(opts,view){
   await queue
   const image=get().image!
   set({loading:true,mockRunning:!!opts.use_mock})
   try{
    if(image.view==='unknown' && view && view!=='unknown'){
     await api.write('/images/'+image.id,'PATCH',{view,expected_version:image.version})
     update(await api.image(image.id))
    }
    await api.runInference(image.id,opts)
    const [fresh,{masks}]=await Promise.all([api.image(image.id),api.masks(image.id)])
    update(fresh)
    set({masks,selected:undefined,hoveredId:undefined,overlapCandidates:[],past:[],future:[],mode:'quick',masksVisible:true,labels:true})
   }finally{set({loading:false,mockRunning:false})}
  },
  async startBatchInference(opts){
   await queue
   set({activeJob:await api.startBatchInference(get().dataset,opts)})
  },
  async cancelBatchInference(){
   const job=get().activeJob
   if(job)set({activeJob:await api.cancelJob(job.job_id)})
  },
  step(d){
   const list=filtered(get()),index=list.findIndex(i=>i.id===get().image?.id)
   const next=list[index<0?(d>0?0:list.length-1):index+d]
   if(next)void get().open(next.id)
  },
  fit(){const {image,size}=get();if(image)set({view:fit(size,image)})},
  edit:c=>enqueue(c),undo:()=>enqueue(undefined,'past'),redo:()=>enqueue(undefined,'future'),
  remove(){
   const s=get()
   if(tooth(s)?.source_type==='ai' && !window.confirm('刪除 AI 牙齒會清除復原紀錄，且無法復原。確定刪除？'))return
   if(tooth(s)||lesion(s))enqueue({entity:tooth(s)?'teeth':'lesions',id:s.selected})
  },
  quick(lesion_type,status){
   const t=tooth(get())
   if(t)enqueue({entity:'lesions',finding:true,data:{tooth_instance_id:t.id,lesion_type,status,granularity:'tooth_level_only'}})
  }
 }
})
export const setStudio=useStudioStore.setState
