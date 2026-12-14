import {useLayoutEffect,useRef,useState} from 'react'
import type Konva from 'konva'
import {Stage,Layer,Group,Image,Rect,Transformer,Text} from 'react-konva'
import {useStudioStore as useStudio,setStudio,tooth} from '../store/useStudioStore'
import {clampBox,clampResize,pan,Point,stagePointerToImageCoords,zoom} from '../utils/coordinates'
import type {Box,Tooth,Lesion} from '../types/studio'

const colors={caries:'#ef4444',gingivitis:'#f59e0b',other_visible_finding:'#a855f7'}
function shape(b:Box){
 return {x:b.bbox_x1,y:b.bbox_y1,width:b.bbox_x2-b.bbox_x1,height:b.bbox_y2-b.bbox_y1}
}
function Mark({row,left}:{row:(Tooth|Lesion)&Box;left:boolean}){
 const s=useStudio(),i=s.image!,k=1/s.view.scale
 const selected=s.selected===row.id,isTooth='confirmed_fdi' in row
 const show=!left&&(isTooth?s.boxes:s.lesions)
 const label=!left&&isTooth&&s.labels&&row.confirmed_fdi
 const ref=useRef<Konva.Rect>(null),tr=useRef<Konva.Transformer>(null)
 const editable=selected&&!left&&!s.space&&(isTooth?s.mode!=='lesion':s.mode!=='manual')
 const color=selected?'#22d3ee':isTooth?'#38bdf8':colors[row.lesion_type]
 const b=shape(row)
 useLayoutEffect(()=>{
  if(editable&&tr.current&&ref.current)tr.current.nodes([ref.current])
 },[editable,row])
 const select=()=>setStudio({selected:row.id})
 function commitDrag(){
  const n=ref.current!
  const x=Math.min(Math.max(0,n.x()),i.width-b.width)
  const y=Math.min(Math.max(0,n.y()),i.height-b.height)
  commit(clampBox({x,y},{x:x+b.width,y:y+b.height},i))
 }
 function commitResize(){
  const n=ref.current!
  commit(clampResize(n.position(),{
   width:n.width()*n.scaleX(),height:n.height()*n.scaleY()
  },i))
 }
 function commit(box:Box|null){
  const n=ref.current!
  n.scale({x:1,y:1})
  n.setAttrs(b)
  if(box){
   s.edit({entity:isTooth?'teeth':'lesions',id:row.id,data:box})
  }
 }
 return <>
 {(show||selected)&&<Rect ref={ref} {...b} stroke={color} strokeWidth={(selected?2.5:1.6)*k}
  shadowColor={color} shadowBlur={selected?7*k:0} opacity={selected?1:s.opacity}
  fill={selected?'#22d3ee12':undefined} listening={!left&&!s.space&&!(isTooth&&s.mode==='lesion')}
  draggable={editable} onClick={select} onDragEnd={commitDrag} onTransformEnd={commitResize}/>}
 {label&&<Group x={b.x} y={b.y} scaleX={k} scaleY={k} opacity={s.opacity} onClick={select} listening={!s.space}>
  <Rect width={30} height={20} cornerRadius={3} fill={color}/><Text text={String(label)} width={30} align="center" y={3} fontSize={14} fontStyle="bold" fill="#081320"/>
 </Group>}
 {editable&&<Transformer ref={tr} rotateEnabled={false} flipEnabled={false} keepRatio={false} anchorSize={8} anchorCornerRadius={2} borderEnabled={false} anchorStroke="#22d3ee"/>}
 </>
}
export function KonvaImagePane({left=false,bitmap}:{left?:boolean;bitmap?:HTMLImageElement}){
 const s=useStudio(),i=s.image,v=s.view
 const gesture=useRef<{start:Point;pan:boolean;view:typeof v}|null>(null)
 const [draft,setDraft]=useState<Box|null>(null)
 useLayoutEffect(()=>{
  gesture.current=null
  setDraft(null)
 },[i?.id])
 const pointer=(e:Konva.KonvaEventObject<MouseEvent>)=>e.target.getStage()!.getPointerPosition()!
 function move(e:Konva.KonvaEventObject<MouseEvent>){
  const g=gesture.current
  if(!g||!i)return null
  const p=pointer(e)
  if(g.pan){
   setStudio({view:pan(g.view,{x:p.x-g.start.x,y:p.y-g.start.y})})
   return null
  }
  const box=clampBox(stagePointerToImageCoords(g.start,g.view),stagePointerToImageCoords(p,g.view),i)
  setDraft(box)
  return box
 }
 function finish(e:Konva.KonvaEventObject<MouseEvent>){
  const b=move(e)
  gesture.current=null
  setDraft(null)
  if(!b||Math.min(b.bbox_x2-b.bbox_x1,b.bbox_y2-b.bbox_y1)*v.scale<3)return
  const t=tooth(s)
  if(s.mode==='manual'){
   const id=t?.geometry_type==='none'?t.id:undefined
   s.edit({entity:'teeth',id,data:{...b,geometry_type:'bbox',...(!id&&{presence_status:'present',visibility_status:'visible'})}})
  }else if(s.mode==='lesion'){
   s.edit({entity:'lesions',data:{...b,tooth_instance_id:t?.id??null,lesion_type:s.kind,granularity:'lesion',status:'positive'}})
  }
 }
 return <section className="pane" data-testid={left?'canvas-original':'canvas-overlay'} data-ready={!!bitmap}>
 <div className="paneTitle"><b>{left?'原始影像':'FDI 與病灶疊圖'}</b><span>{left?(i?i.width+' × '+i.height+' px':'ORIGINAL'):'OVERLAY'}</span></div>
 <div className="surface" style={{cursor:s.space?'grab':s.mode==='quick'?'default':'crosshair'}}>
 {!bitmap&&<div className="empty">{i||s.loading?'載入影像中…':left?'請匯入資料集':'尚無標註'}</div>}
 {i&&bitmap&&<Stage {...s.size} onWheel={e=>{
  e.evt.preventDefault()
  if(!gesture.current)setStudio({view:zoom(v,pointer(e),e.evt.deltaY<0?1.15:1/1.15)})
 }} onMouseDown={e=>{
  if(e.evt.button===2||e.target!==e.target.getStage())return
  const drag=s.space||e.evt.button===1
  if(!drag&&s.mode==='quick'){setStudio({selected:undefined});return}
  gesture.current={start:pointer(e),pan:drag,view:v}
 }} onMouseMove={move} onMouseUp={finish} onMouseLeave={()=>{gesture.current=null;setDraft(null)}}>
 <Layer><Group x={v.x} y={v.y} scaleX={v.scale} scaleY={v.scale}>
 <Image image={bitmap} width={i.width} height={i.height} listening={false}/>
 {[...i.teeth,...i.lesions].filter((r):r is (Tooth|Lesion)&Box=>r.bbox_x1!==null).map(r=>
 <Mark key={r.id+'-'+r.version} row={r} left={left}/>)}
 {draft&&<Rect {...shape(draft)} stroke="#22d3ee" strokeWidth={2/v.scale} fill="#22d3ee25" listening={false}/>}
 </Group></Layer></Stage>}
 </div></section>
}
