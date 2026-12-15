import {test,expect,type Page,type Locator} from '@playwright/test'
import type {ImageSummary,MaskEntry,RunResponse} from '../src/types/studio'
import {decodeRle} from '../src/utils/maskOverlay'

const filesystem='node:fs'
declare const process: {env:{SEGMENTANYTOOTH_EXAMPLES_DIR?:string}}
const examples=process.env.SEGMENTANYTOOTH_EXAMPLES_DIR || 'D:/SegmentAnyTooth/examples'
test.beforeEach(async()=>{
  const fs=await import(filesystem)
  test.skip(!fs.existsSync(examples), 'SegmentAnyTooth examples directory is missing')
})
const api='/api/v1/'
async function dataset(page:Page,folder_path:string){
  const result=await page.request.post(api+'datasets/import/folder',{data:{
    folder_path,name:'P0P1 '+Date.now(),default_split:'train',class_mapping:{0:'caries'}
  }})
  expect(result.ok()).toBeTruthy()
  const {id}=await result.json()
  await page.addInitScript(id=>{localStorage.datasetId=id},id)
  return (await (await page.request.get(api+'datasets/'+id+'/images')).json()).items as ImageSummary[]
}

test('workflow completion does not clear pending source gates',async({page},info)=>{
  const folder=info.outputPath('input'), fs=await import(filesystem)
  fs.mkdirSync(folder)
  fs.copyFileSync(examples+'/upper.jpg',folder+'/upper.jpg')
  fs.writeFileSync(folder+'/upper.txt','0 .5 .5 .2 .2')
  await dataset(page,folder)
  await page.goto('/')
  const by=(id:string)=>page.getByTestId(id)
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await expect(button('採用')).toBeVisible()
  const patch=page.waitForResponse(r=>r.request().method()==='PATCH')
  await button('完成本圖並下一張').click()
  expect((await (await patch).json()).annotation_status).toBe('reviewed')
  await expect(by('save-status')).toHaveText('已自動儲存')
  await by('open-export-modal').click()
  const dialog=page.getByRole('dialog')
  const zip=async()=>{
    const download=page.waitForEvent('download')
    const response=page.waitForResponse(r=>r.url().endsWith('/download'))
    await by('download-zip').click()
    expect(await (await download).failure()).toBeNull()
    return (await response).body()
  }
  const backup=await zip()
  expect(backup.includes('annotations/upper.json')).toBeTruthy()
  expect(backup.includes('labels/train/upper.txt')).toBeFalsy()
  await button('YOLO 訓練匯出').click()
  await expect(dialog).toContainText('齲齒：來源標註待裁決')
  const skipped=await zip()
  expect(skipped.includes('labels/train/upper.txt')).toBeFalsy()
  expect(skipped.includes('images/train/upper.jpg')).toBeFalsy()
  await page.getByTitle('關閉').click()
  await button('採用').click()
  await expect(button('採用')).toHaveCount(0)
  await by('review-periodontitis-negative').click()
  await expect(by('review-periodontitis-negative')).toHaveAttribute('aria-pressed','true')
  await by('review-caries-positive').click()
  await expect(by('review-caries-positive')).toHaveAttribute('aria-pressed','true')
  await by('open-export-modal').click()
  await button('YOLO 訓練匯出').click()
  await expect(dialog).toContainText('陽性 1')
  expect((await zip()).includes('labels/train/upper.txt')).toBeTruthy()
  const mode = page.getByLabel('訓練類別')
  await mode.selectOption('yolo_periodontitis')
  await expect(dialog).toContainText('陰性 1')
  await mode.selectOption('yolo_composite')
  await expect(dialog).toContainText('2: 牙周病')
  await expect(dialog).toContainText('牙齦炎：尚未覆核')
  await mode.selectOption('yolo_custom')
  await dialog.getByRole('checkbox',{name:'牙周病'}).check()
  await expect(dialog).toContainText('1: 牙周病')
  await expect(dialog).toContainText('val 沒有可匯出的影像')
  expect((await zip()).includes('labels/train/upper.txt')).toBeTruthy()
  await mode.selectOption('yolo_combined')
  await expect(dialog).toContainText('牙齦炎：尚未覆核')
  expect((await zip()).includes('labels/train/upper.txt')).toBeFalsy()
})

async function point(pane:Locator,x:number,y:number){
  return pane.evaluate((el,[x,y])=>{
    const rect=el.querySelector('canvas')!.getBoundingClientRect()
    return {x:rect.left+Number(el.dataset.x)+x*Number(el.dataset.scale),
            y:rect.top+Number(el.dataset.y)+y*Number(el.dataset.scale)}
  },[x,y])
}
test('five real CUDA views, shared original selection and no edits',async({page})=>{
  test.setTimeout(360000)
  const rows=await dataset(page,examples)
  expect(rows.map(i=>i.relative_path).sort()).toEqual(['front.jpg','left.jpg','lower.jpg','right.jpg','upper.jpg'])
  for(const i of rows){
    const view=i.relative_path.split('.')[0]
    expect((await page.request.patch(api+'images/'+i.id,{data:{view}})).ok()).toBeTruthy()
    const r=await page.request.post(api+'inference/images/'+i.id,{data:{use_mock:false,device:'cuda'},timeout:180000})
    const run:RunResponse=await r.json()
    expect(run).toMatchObject({status:'completed',is_mock:false,inference_run:{device:'cuda'}})
    console.log(view,run.instances.length,run.inference_run.device)
  }
  const writes:string[]=[]
  page.on('request',r=>{if(r.method()!=='GET' && r.url().includes(api))writes.push(r.url())})
  await page.goto('/')
  const by=(id:string)=>page.getByTestId(id)
  const overlay=by('canvas-overlay'), left=by('canvas-original'), select=page.getByLabel('選取標註')
  await expect(overlay).toHaveAttribute('data-ready','true')
  await by('toggle-canvas-layout').click()
  for(const i of rows){
    await by('browse').click()
    await by('image-list-item').filter({hasText:i.relative_path}).click()
    await expect(by('browse')).toContainText(i.relative_path)
    await expect(left).toHaveAttribute('data-ready','true')
    await expect(select).toHaveValue('')
    const {masks}:{masks:MaskEntry[]}=await (await page.request.get(api+'images/'+i.id+'/masks')).json()
    expect(masks.length).toBeGreaterThan(0)
    expect(masks.every(m=>!m.is_from_mock)).toBeTruthy()
    await expect(overlay).toHaveAttribute('data-mask-count',String(masks.length))
    await expect(left).toHaveAttribute('data-mask-count','0')
    await expect(left).toHaveAttribute('data-fdi-count','0')
    const m=masks.filter(m=>m.predicted_fdi).sort((a,b)=>b.width*b.height-a.width*a.height)[0]
    let best=Infinity,x=0,y=0
    decodeRle(m.rle,m.width,m.height).forEach((v,n)=>{
      const u=n%m.width,w=Math.floor(n/m.width),d=Math.hypot(u-m.width/2,w-m.height/2)
      if(v && d<best){best=d;x=m.offset_x+u+.5;y=m.offset_y+w+.5}
    })
    const pick=async(p:Locator)=>{
      const pos=await point(p,x,y)
      await page.mouse.click(pos.x,pos.y)
      await expect(select).toHaveValue(m.tooth_instance_id)
      await expect(overlay).toHaveAttribute('data-selected',m.tooth_instance_id)
      await expect(by('inspector-fdi-name')).toContainText(String(m.predicted_fdi))
    }
    await pick(left)
    if(i!==rows[0])continue
    await by('change-fdi').click()
    await expect(by('odontogram-tooth-'+m.predicted_fdi)).toHaveAttribute('aria-pressed','true')
    await page.getByTitle('關閉').click()
    const clear=async()=>{
      await left.locator('canvas').first().click({position:{x:3,y:3}})
      await expect(select).toHaveValue('')
    }
    await clear()
    await pick(overlay)
    await page.setViewportSize({width:1366,height:768})
    await by('zoom-fit-btn').click()
    await by('zoom-in-btn').click()
    const start=await point(left,x,y)
    await page.mouse.move(start.x,start.y)
    await page.keyboard.down('Space')
    await page.mouse.down()
    await page.mouse.move(start.x+8,start.y+10)
    await page.mouse.up()
    await page.keyboard.up('Space')
    await expect(select).toHaveValue(m.tooth_instance_id)
    await clear()
    await pick(left)
    await clear()
    await pick(overlay)
    await clear()
    await by('toggle-canvas-layout').click()
    await by('zoom-fit-btn').click()
    await page.keyboard.down('h')
    await pick(overlay)
    await page.keyboard.up('h')
    await by('toggle-original').click()
    await expect(overlay).toHaveAttribute('data-fdi-count','0')
    await expect(overlay).toHaveAttribute('data-mask-count','0')
    for(const mode of ['manual','lesion','quick']){
      await by('mode-'+mode).click()
      await overlay.locator('canvas').first().click({position:{x:3,y:3}})
      await expect(select).toHaveValue('')
      const pos=await point(overlay,x,y)
      await page.mouse.move(pos.x-15,pos.y-15)
      await page.mouse.down()
      await page.mouse.move(pos.x,pos.y)
      await page.mouse.up()
      await expect(select).toHaveValue('')
      await pick(overlay)
    }
    await by('toggle-original').click()
    await by('toggle-canvas-layout').click()
  }
  expect(writes).toEqual([])
})

test('manual boxes and controlled overlapping mask fixture',async({page})=>{
  const [image]=await dataset(page,examples)
  const url=api+'images/'+image.id
  const ids:string[]=[]
  for(const x of [100,200]){
    const r=await page.request.post(url+'/teeth',{data:{geometry_type:'bbox',
      bbox_x1:x,bbox_x2:x+200,bbox_y1:100,bbox_y2:300}})
    expect(r.ok()).toBeTruthy()
    ids.push((await r.json()).id)
  }
  const by=(id:string)=>page.getByTestId(id)
  const select=page.getByLabel('選取標註')
  const click=async(pane:Locator,x:number)=>{
    await expect(pane).toHaveAttribute('data-ready','true')
    await by('zoom-fit-btn').click()
    const pos=await point(pane,x,180)
    await page.mouse.click(pos.x,pos.y)
  }
  await page.goto('/')
  await by('toggle-canvas-layout').click()
  const left=by('canvas-original')
  await by('mode-manual').click()
  await click(left,150)
  await expect(select).toHaveValue(ids[0])
  await click(left,250)
  await expect(select).toHaveValue('')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Deterministic UI fixture only. The CUDA test above uses untouched inference responses.
  await page.route('**/'+image.id+'/masks',route=>route.fulfill({json:{
    image_id:image.id,width:image.width,height:image.height,masks:ids.map(tooth_instance_id=>({
      tooth_instance_id,offset_x:200,offset_y:100,width:100,height:200,rle:[0,20000]
    }))
  }}))
  await page.reload()
  await by('toggle-canvas-layout').click()
  await click(left,250)
  await expect(by('overlap-'+ids[0])).toBeVisible()
  await expect(select).toHaveValue('')
  await by('overlap-'+ids[0]).click()
  await expect(select).toHaveValue(ids[0])
  await by('toggle-canvas-layout').click()
  await by('toggle-original').click()
  await click(by('canvas-overlay'),250)
  await expect(by('overlap-'+ids[1])).toBeVisible()
  await expect(select).toHaveValue('')
})
