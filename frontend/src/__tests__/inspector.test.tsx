import {test,expect,vi,afterEach} from 'vitest'
import {cleanup,render,screen,fireEvent} from '@testing-library/react'
import {RightInspector} from '../components/RightInspector'
import {orderedTeeth,isToothUnreviewed,setStudio,useStudioStore} from '../store/useStudioStore'
import type {ImageDetail,Lesion} from '../types/studio'
import {api} from '../api/client'
// jsdom lacks the native dialog methods used by Sheet.
HTMLDialogElement.prototype.showModal ??= function(){ this.open=true }
HTMLDialogElement.prototype.close ??= function(){ this.open=false }
const image={imported_annotations:[],class_reviews:[],id:'i',view:'front',dataset_split:'train',annotation_status:'draft',teeth:[{
 id:'t',confirmed_fdi:18,geometry_type:'bbox',mapping_status:'mapped',presence_status:'present',visibility_status:'visible',
 fdi_zh_tw:'右上第三大臼齒',fdi_en:'Upper right third molar',findings:{},bbox_x1:2,bbox_y1:4,bbox_x2:9,bbox_y2:12
}],lesions:[]} as unknown as ImageDetail
afterEach(()=>{cleanup();vi.restoreAllMocks();setStudio(useStudioStore.getInitialState())})
test('geometry-free FDI creation',()=>{
 const edit=vi.fn()
 setStudio({image,edit})
 render(<RightInspector/>)
 fireEvent.click(screen.getByTestId('add-tooth'))
 expect(screen.queryByTestId('odontogram-tooth-51')).toBeNull()
 fireEvent.click(screen.getByText('乳牙'))
 expect(screen.getByTestId('odontogram-tooth-51')).toBeTruthy()
 fireEvent.click(screen.getByTestId('dentition-mixed'))
 expect(screen.getAllByTestId(/^odontogram-tooth-/)).toHaveLength(52)
 fireEvent.click(screen.getByText('恆牙'))
 fireEvent.click(screen.getByTestId('odontogram-tooth-16'))
 expect(edit).toHaveBeenCalledWith({entity:'teeth',data:{confirmed_fdi:16,mapping_status:'mapped'}})
})
test('shows bilingual name and keeps tooth-level findings separate from boxes',()=>{
 const edit=vi.fn(),quick=vi.fn()
 setStudio({image,edit,quick,selected:'t'})
 render(<RightInspector/>)
 expect(screen.getByTestId('inspector-fdi-name').textContent).toContain('右上第三大臼齒')
 expect(screen.getByTestId('inspector-fdi-name').textContent).toContain('Upper right third molar')
 fireEvent.click(screen.getByTestId('quick-caries-positive'))
 expect(edit).not.toHaveBeenCalled()
 fireEvent.click(screen.getByTestId('details'))
 expect(quick).toHaveBeenCalledWith('caries','positive')
 fireEvent.click(screen.getByText(/使用牙齒框/))
 expect(edit).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({granularity:'whole_tooth',bbox_x1:2,lesion_type:'caries'})}))
})
test('queued edits, undo and redo use fresh versions',async()=>{
 let current=image
 const write=vi.spyOn(api,'write').mockImplementation(async(_path,_method,data)=>{
  const row={...current.teeth[0],notes:data?.notes??null,version:(current.teeth[0].version??0)+1}
  current={...image,teeth:[row]}
  return row
 })
 vi.spyOn(api,'image').mockImplementation(async()=>current)
 setStudio({image,selected:'t'})
 const s=useStudioStore.getState()
 for(const notes of ['a','b'])s.edit({entity:'teeth',id:'t',data:{notes}})
 s.undo()
 s.redo()
 await vi.waitFor(()=>expect(useStudioStore.getState().pending).toBe(0))
 expect(write.mock.calls.map(c=>c[2]?.notes)).toEqual(['a','b','a','b'])
 expect(write.mock.calls[3][2]?.expected_version).toBe(3)
})
test('undoing deletion reconnects detailed lesions and recreates findings with the new tooth ID',async()=>{
 const original=image.teeth[0]
 const finding={id:'f',tooth_instance_id:'t',granularity:'tooth_level_only',lesion_type:'caries',status:'positive'} as Lesion
 const box={...finding,id:'b',granularity:'lesion' as const,version:3}
 const detached={...box,tooth_instance_id:null,version:4}
 const restored={...original,id:'new'}
 const write=vi.spyOn(api,'write')
  .mockResolvedValueOnce({...original,deleted:true})
  .mockResolvedValueOnce(restored)
  .mockResolvedValueOnce({...finding,id:'new-f'})
  .mockResolvedValueOnce({...box,version:5})
 vi.spyOn(api,'image')
  .mockResolvedValueOnce({...image,teeth:[],lesions:[detached]})
  .mockResolvedValue({...image,teeth:[restored],lesions:[detached]})
 setStudio({image:{...image,lesions:[finding,box]},selected:'t'})
 const s=useStudioStore.getState()
 s.remove()
 s.undo()
 await vi.waitFor(()=>expect(useStudioStore.getState().pending).toBe(0))
 expect(write.mock.calls[2]).toEqual(['/images/i/lesions','POST',expect.objectContaining({tooth_instance_id:'new',granularity:'tooth_level_only'})])
 expect(write.mock.calls[3]).toEqual(['/lesions/b','PATCH',{expected_version:4,tooth_instance_id:'new'}])
})

test('review wraps, skips reviewed teeth, and never writes findings',()=>{
 const t=image.teeth[0]
 const reviewed={...t,findings:{caries:{status:'uncertain'} as Lesion,gingivitis:{status:'unobservable'} as Lesion,periodontitis:{status:'negative'} as Lesion,retained_root:{status:'negative'} as Lesion}}
 const teeth=[{...reviewed,id:'b',confirmed_fdi:null,bbox_x1:80},reviewed,
   {...t,id:'first',confirmed_fdi:11},{...t,id:'a',confirmed_fdi:null}]
 expect(orderedTeeth(teeth).map(t=>t.id)).toEqual(['first','t','a','b'])
 expect(teeth.map(isToothUnreviewed)).toEqual([true,false,true,true])
 setStudio({image:{...image,teeth},selected:'first'})
 const state=useStudioStore.getState
 state().nextUnreviewed()
 expect(state().selected).toBe('a')
 state().confirmNext()
 expect(state().selected).toBe('b')
 state().nextTooth()
 expect(state().selected).toBe('first')
 state().prevTooth()
 expect(state().selected).toBe('b')
 setStudio({image:{...image,teeth:[reviewed,{...reviewed,id:'last',confirmed_fdi:28}]},selected:'t'})
 state().confirmNext()
 expect(state().selected).toBe('last')
 expect(state().pending).toBe(0)
})

test('four independent finding groups and missing toggle preserve FDI',()=>{
 const edit=vi.fn(),quick=vi.fn()
 setStudio({image,edit,quick,selected:'t'})
 render(<RightInspector/>)
 for(const k of ['caries','gingivitis','periodontitis','retained_root']){
  expect(screen.getAllByTestId(new RegExp('^quick-'+k+'-'))).toHaveLength(5)
  fireEvent.click(screen.getByTestId('quick-'+k+'-positive'))
  expect(quick).toHaveBeenCalledWith(k,'positive')
 }
 fireEvent.click(screen.getByTestId('toggle-missing-tooth'))
 expect(edit).toHaveBeenCalledWith({entity:'teeth',id:'t',data:{presence_status:'missing'}})
})
test('AI FDI requires explicit confirmation',()=>{
 const edit=vi.fn()
 const ai={...image.teeth[0],confirmed_fdi:null,predicted_fdi:12,confidence:.93,source_type:'ai' as const}
 setStudio({image:{...image,teeth:[ai]},edit,selected:'t'})
 render(<RightInspector/>)
 expect(screen.getByText('AI 預測 FDI 12 · 93%')).toBeTruthy()
 expect(edit).not.toHaveBeenCalled()
 fireEvent.click(screen.getByTestId('confirm-ai-fdi'))
 expect(edit).toHaveBeenCalledWith({entity:'teeth',id:'t',data:{confirmed_fdi:12,mapping_status:'mapped'}})
})
