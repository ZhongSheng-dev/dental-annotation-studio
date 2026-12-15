import { test, expect } from '@playwright/test'
import type { MaskEntry, ImageDetail, RunResponse } from '../src/types/studio'
import { decodeRle } from '../src/utils/maskOverlay'

test('real SegmentAnyTooth front image, clinical review and per-image ZIP', async ({page}, info) => {
  test.setTimeout(360000)
  const by = (id:string) => page.getByTestId(id)
  const pane = by('canvas-overlay')
  const canvas = pane.locator('canvas').first()
  // Record actual Konva text draws, including the screen-independent font size.
  await page.addInitScript(()=>{
    const proto = CanvasRenderingContext2D.prototype
    const draw = proto.fillText
    proto.fillText = function(text,x,y,maxWidth){
      if (/^\d{2}$/.test(text) && /(bold|700) 15px/.test(this.font)) this.canvas.dataset['fdi'+text] = 'drawn'
      draw.call(this,text,x,y,maxWidth)
    }
  })
  await page.goto('/')
  await by('open-import-modal').click()
  await page.getByText('使用 SegmentAnyTooth 範例路徑').click()
  await expect(by('import-folder-path')).toHaveValue('D:\\SegmentAnyTooth\\examples')
  await by('import-dataset-name').fill('SAT real '+Date.now())
  await by('submit-folder-import').click()
  await expect(page.getByRole('dialog')).toContainText('已匯入',{timeout:60000})
  await page.getByTitle('關閉').click()
  await by('browse').click()
  await by('image-list-item').filter({hasText:'front.jpg'}).click()
  await expect(by('browse')).toContainText('front.jpg')
  await by('open-inference-modal').click()
  await page.getByRole('button',{name:'Real Mode'}).click()
  await by('inference-view').selectOption('front')
  const response = page.waitForResponse(r=>r.url().includes('/inference/images/'),{timeout:240000})
  await by('run-inference').click()
  const result:RunResponse = await (await response).json()
  expect(result).toMatchObject({is_mock:false,cached:false,status:'completed'})
  const url = '/api/v1/images/'+result.image_id
  await expect(pane).toHaveAttribute('data-mask-count',/^[1-9]/)
  await expect(pane).toHaveAttribute('data-fdi-count',/^[1-9]/)
  const {masks}:{masks:MaskEntry[]} = await (await page.request.get(url+'/masks')).json()
  expect(masks.every(m=>!m.is_from_mock)).toBe(true)
  const m = masks.filter(m=>m.predicted_fdi).sort((a,b)=>b.width*b.height-a.width*a.height)[0]
  await expect(canvas).toHaveAttribute('data-fdi'+m.predicted_fdi,'drawn')
  const pixels = decodeRle(m.rle,m.width,m.height)
  let best = Infinity, u = 0, v = 0
  pixels.forEach((p,n)=>{
    if(!p)return
    const x=n%m.width, y=Math.floor(n/m.width)
    const distance=(x-m.width/2)**2+(y-m.height/2)**2
    if(distance<best){best=distance;u=x;v=y}
  })
  const scale=Number(await pane.getAttribute('data-scale'))
  const x=Number(await pane.getAttribute('data-x'))+(m.offset_x+u+.5)*scale
  const y=Number(await pane.getAttribute('data-y'))+(m.offset_y+v+.5)*scale
  const sample=()=>canvas.evaluate((el:HTMLCanvasElement,[x,y])=>{
    const factor=el.width/el.clientWidth
    return [...el.getContext('2d')!.getImageData(x*factor,y*factor,1,1).data]
  },[x,y])
  const colored=await sample()
  await page.keyboard.down('h')
  await expect.poll(sample).not.toEqual(colored)
  await page.keyboard.up('h')
  await expect.poll(sample).toEqual(colored)
  await canvas.click({position:{x,y}})
  const choice=by('overlap-'+m.tooth_instance_id)
  if(await choice.isVisible())await choice.click()
  await expect(page.getByLabel('選取標註')).toHaveValue(m.tooth_instance_id)
  await expect(by('confirm-ai-fdi')).toBeVisible()
  for(const [width,height] of [[1920,1080],[1366,768]]){
    await page.setViewportSize({width,height})
    await expect.poll(()=>pane.evaluate(el=>el.clientWidth)).toBe(width-310)
    await by('zoom-fit-btn').click()
    await expect(by('quick-retained_root-positive')).toBeInViewport()
    expect(await page.locator('header,footer,.review,.hud').evaluateAll(nodes=>
      nodes.every(n=>n.scrollWidth<=n.clientWidth && n.scrollHeight<=n.clientHeight))).toBe(true)
    await page.screenshot({path:info.outputPath('sat-'+width+'x'+height+'.png')})
  }
  async function save(id:string){
    await by(id).click()
    await expect(by('save-status')).toHaveText('已自動儲存')
  }
  await save('confirm-ai-fdi')
  await expect(by('inspector-fdi-name')).toContainText('FDI '+m.predicted_fdi)
  for(const k of ['caries','gingivitis','periodontitis','retained_root']) await save('quick-'+k+'-positive')
  // Create an exportable positive box as well as tooth-level findings.
  await by('details').click()
  await page.getByText('使用牙齒框標記整牙齲齒').click()
  await expect(by('save-status')).toHaveText('已自動儲存')
  const missing=m.predicted_fdi===18?28:18
  await by('add-tooth').click()
  await save('odontogram-tooth-'+missing)
  await save('toggle-missing-tooth')
  const image:ImageDetail=await (await page.request.get(url)).json()
  expect(image.view).toBe('front')
  expect(image.teeth).toContainEqual(expect.objectContaining({confirmed_fdi:missing,presence_status:'missing'}))
  const t=image.teeth.find(t=>t.id===m.tooth_instance_id)!
  expect(t.confirmed_fdi).toBe(m.predicted_fdi)
  expect(Object.values(t.findings).filter(l=>l.status==='positive')).toHaveLength(4)
  await by('open-export-modal').click()
  await page.getByLabel('包含整牙框').check()
  await expect(page.getByRole('dialog')).toContainText('labels/front.txt · 1 筆')
  await expect(page.getByRole('dialog')).toContainText('annotations/front.json')
  await expect(page.getByRole('dialog')).toContainText('有效 FDI 遮罩 · 有')
  const download=page.waitForEvent('download')
  const archive=page.waitForResponse(r=>r.url().endsWith('/download'))
  await by('download-zip').click()
  expect(await (await download).failure()).toBeNull()
  const zip=await (await archive).body()
  expect(zip.readUInt32LE(0)).toBe(0x04034b50)
  for(const path of ['labels/front.txt','annotations/front.json','masks/front_fdi.png'])expect(zip.includes(path)).toBe(true)
})
