import {afterEach,expect,test,vi} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {api} from '../api/client'
import {bitmapFor,consume,prefetch} from '../store/prefetch'
import {nextPending,setStudio,useStudioStore} from '../store/useStudioStore'
import {RightInspector} from '../components/RightInspector'
import type {ImageDetail,Tooth} from '../types/studio'

HTMLDialogElement.prototype.showModal ??= function(){this.open=true}
HTMLDialogElement.prototype.close ??= function(){this.open=false}

const tooth={id:'tooth',source_type:'ai',review_status:'unreviewed',predicted_fdi:11,
 confirmed_fdi:null,findings:{},version:1} as Tooth
const image={imported_annotations:[],class_reviews:[],id:'one',annotation_version:2,annotation_status:'draft',teeth:[tooth],lesions:[]} as unknown as ImageDetail
const state=useStudioStore.getState
afterEach(()=>{
 cleanup()
 setStudio(useStudioStore.getInitialState())
 vi.restoreAllMocks()
 prefetch()
})

test('prefetch shares bitmap, detail and masks, discards stale versions',async()=>{
 const detail=vi.spyOn(api,'image').mockResolvedValue(image)
 const masks=vi.spyOn(api,'masks').mockResolvedValue({image_id:image.id,masks:[],width:1,height:1})
 prefetch(image)
 const bitmap=bitmapFor(image.id)
 prefetch(image)
 expect(bitmapFor(image.id)).toBe(bitmap)
 await consume(image.id,2)
 expect(detail).toHaveBeenCalledTimes(1)
 expect(masks).toHaveBeenCalledTimes(1)
 prefetch(image)
 await consume(image.id,3)
 expect(detail).toHaveBeenCalledTimes(3)
})

test('pending navigation wraps and includes reviewed images with outstanding records',()=>{
 const rows=[image,{...image,id:'two',annotation_status:'reviewed' as const},
  {...image,id:'three',annotation_status:'reviewed' as const,pending_review:true}]
 expect(nextPending(rows,'one')?.id).toBe('three')
 expect(nextPending(rows,'three')?.id).toBe('one')
 expect(nextPending([image],'one')).toBeUndefined()
})

test('reject patches provenance-preserving status and removes active overlays',async()=>{
 setStudio({image,selected:tooth.id})
 const rejected={...tooth,review_status:'rejected' as const}
 const write=vi.spyOn(api,'write').mockResolvedValue(rejected)
 vi.spyOn(api,'image').mockResolvedValue({...image,teeth:[rejected]})
 vi.spyOn(api,'masks').mockResolvedValue({image_id:image.id,masks:[],width:1,height:1})
 state().remove()
 await vi.waitFor(()=>expect(state().pending).toBe(0))
 expect(write).toHaveBeenCalledWith('/teeth/tooth','PATCH',{review_status:'rejected',expected_version:1})
 expect(state().image?.teeth).toEqual([])
 expect(state().rejected).toEqual([rejected])
})

test('whole-image FDI does not fill findings and batch requires confirmation',async()=>{
 setStudio({image})
 const confirm=vi.spyOn(api,'confirmAll').mockResolvedValue(image)
 const fill=vi.spyOn(api,'batchFinding').mockResolvedValue(image)
 await state().bulk()
 expect(confirm).toHaveBeenCalledWith(image)
 expect(fill).not.toHaveBeenCalled()
 render(<RightInspector/>)
 fireEvent.click(screen.getByText('批次判讀'))
 const dialog=vi.spyOn(window,'confirm').mockReturnValue(false)
 fireEvent.click(screen.getByText('套用判讀'))
 expect(fill).not.toHaveBeenCalled()
 dialog.mockReturnValue(true)
 fireEvent.click(screen.getByText('套用判讀'))
 expect(fill).toHaveBeenCalledWith(image,'caries','negative')
 await vi.waitFor(()=>expect(state().loading).toBe(false))
})

test('latest open owns the masks even when an earlier response arrives last',async()=>{
 const pair={image_id:'old',width:10,height:10,masks:[]}
 let release!:(result:typeof pair)=>void
 const delayed=new Promise<typeof pair>(resolve=>{release=resolve})
 vi.spyOn(api,'image').mockImplementation(async id=>({...image,id,width:10,height:10}))
 const masks=vi.spyOn(api,'masks').mockImplementation(async id=>id==='old'?delayed:{...pair,image_id:id})
 setStudio({image,selected:tooth.id,hoveredId:tooth.id,overlapCandidates:[tooth,tooth]})
 const first=state().open('old')
 expect(state()).toMatchObject({selected:undefined,hoveredId:undefined,masks:[],overlapCandidates:[]})
 await vi.waitFor(()=>expect(masks).toHaveBeenCalledWith('old'))
 await state().open('new')
 const active=state().masks
 release(pair)
 await first
 expect(state().image?.id).toBe('new')
 expect(state().masks).toBe(active)
})
