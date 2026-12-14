import {useLayoutEffect,useRef,useState} from 'react'
import {Maximize,Minimize,Scan,ZoomIn,ZoomOut} from 'lucide-react'
import {useStudioStore as useStudio,setStudio} from '../store/useStudioStore'
import {fit,zoom} from '../utils/coordinates'
import {root} from '../api/client'
import {KonvaImagePane} from './KonvaImagePane'
import {Options} from './ImageSidebar'
import {kinds,Kind} from '../types/studio'

export function DualCanvasWorkspace(){
 const s=useStudio(),id=s.image?.id
 const ref=useRef<HTMLDivElement>(null)
 const [full,toggle]=useState(false)
 const [bitmap,load]=useState<HTMLImageElement>()
 useLayoutEffect(()=>{
  load(undefined)
  if(!id)return
  const img=new Image()
  img.onload=()=>load(img)
  img.onerror=()=>setStudio({error:'無法讀取原始影像'})
  img.src=root+'/images/'+id+'/file'
  return ()=>{img.onload=img.onerror=null}
 },[id])
 useLayoutEffect(()=>{
  let measured=false
  const observer=new ResizeObserver(([{contentRect:r}])=>{
   const size={width:Math.floor(r.width),height:Math.floor(r.height)}
   if(!size.width||!size.height)return
   const {image,size:previous}=useStudio.getState()
   if(measured&&previous.width===size.width&&previous.height===size.height)return
   // open() fits each new image. Only correct an initial fit made before layout.
   setStudio(!measured&&image?{size,view:fit(size,image)}:{size})
   measured=true
  })
  observer.observe(ref.current!.querySelector('.surface')!)
  const exit=(e:KeyboardEvent)=>{if(e.key==='Escape')toggle(false)}
  window.addEventListener('keydown',exit)
  return ()=>{observer.disconnect();window.removeEventListener('keydown',exit)}
 },[])
 function adjust(f:number){setStudio({view:zoom(s.view,{x:s.size.width/2,y:s.size.height/2},f)})}
 return <div className={'workspace '+(full?'full':'')}>
 <div className="bar tools">
 <button title="縮小" onClick={()=>adjust(.8)}><ZoomOut/></button>
 <span data-testid="zoom-level">{+(100*s.view.scale).toFixed(1)}%</span>
 <button title="放大" data-testid="zoom-in-btn" onClick={()=>adjust(1.25)}><ZoomIn/></button>
 <button title="符合視窗 (0)" data-testid="zoom-fit-btn" onClick={s.fit}><Scan/></button>
 {(['labels','boxes','lesions'] as const).map((key,n)=><label key={key}><input type="checkbox" checked={s[key]} onChange={()=>setStudio({[key]:!s[key]})}/>{['FDI','牙齒框','病灶框'][n]}</label>)}
 <label>透明度<input type="range" min="0" max="1" step=".05" value={s.opacity} onChange={e=>setStudio({opacity:+e.target.value})}/></label>
 {s.mode==='lesion'&&<select data-testid="lesion-type-select" value={s.kind} onChange={e=>setStudio({kind:e.target.value as Kind})}><Options values={kinds}/></select>}
 <button className="ml-auto" title="全螢幕" onClick={()=>toggle(!full)}>{full?<Minimize/>:<Maximize/>}</button>
 </div>
 <div className="panes" ref={ref}><KonvaImagePane left bitmap={bitmap}/><KonvaImagePane bitmap={bitmap}/></div>
 <div className="caption"><span>{s.image?.relative_path}</span><span>{s.mode==='quick'?'點選疊圖或牙位':s.mode==='manual'?'拖曳框選牙齒':'拖曳框選病灶'}　·　空白鍵＋拖曳平移</span></div>
 </div>
}
