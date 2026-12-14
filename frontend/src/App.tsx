import {useEffect} from 'react'
import {TopToolbar} from './components/TopToolbar'
import {ImageSidebar} from './components/ImageSidebar'
import {DualCanvasWorkspace} from './components/DualCanvasWorkspace'
import {BottomInspector} from './components/BottomInspector'
import {ImportModal} from './components/ImportModal'
import {useStudioStore as useStudio,setStudio} from './store/useStudioStore'

export default function App(){
 const {modal,error}=useStudio()
 useEffect(()=>{
  void useStudio.getState().init()
  function key(e:KeyboardEvent){
   const s=useStudio.getState()
   if(s.modal||s.loading||(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]'))return
   const k=e.key.toLowerCase()
   if(e.ctrlKey||e.metaKey){
    if(k==='z'||k==='y'){e.preventDefault();if(!e.repeat)(k==='y'?s.redo:s.undo)()}
    return
   }
   if(k===' '){e.preventDefault();setStudio({space:true})}
   if(e.repeat)return
   if(k==='['||k===']')s.step(k==='['?-1:1)
   if(['1','2','3'].includes(k))setStudio({mode:(['quick','lesion','manual'] as const)[+k-1]})
   if(k==='0')s.fit()
   if(k==='delete')s.remove()
   if(s.mode==='quick'&&(k==='c'||k==='g'))s.quick(k==='c'?'caries':'gingivitis','positive')
  }
  const clear=()=>setStudio({space:false})
  const up=(e:KeyboardEvent)=>{if(e.key===' ')clear()}
  window.addEventListener('keydown',key)
  window.addEventListener('keyup',up)
  window.addEventListener('blur',clear)
  return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear)}
 },[])
 return <div className="h-screen overflow-hidden flex flex-col">
 <TopToolbar/><main><ImageSidebar/><DualCanvasWorkspace/></main><BottomInspector/>
 {modal&&<ImportModal/>}
 {error&&<button className="toast" role="alert" onClick={()=>setStudio({error:undefined})}>{error}　×</button>}
 </div>
}
