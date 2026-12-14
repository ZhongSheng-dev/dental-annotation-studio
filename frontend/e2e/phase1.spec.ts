import {test,expect} from '@playwright/test'
import type {ImageDetail} from '../src/types/studio'

test('live dental annotations persist across reload',async({page},info)=>{
 const by=(id:string)=>page.getByTestId(id)
 const name='Studio E2E '+Date.now()
 await page.goto('/')
 await by('open-import-modal').click()
 await by('import-folder-path').fill('D:\\SegmentAnyTooth\\examples')
 await by('import-dataset-name').fill(name)
 await by('submit-folder-import').click()
 await expect(page.getByRole('dialog')).toContainText('已匯入',{timeout:60000})
 await page.getByTitle('關閉').click()
 await expect(by('dataset-select').locator('option:checked')).toHaveText(name)
 await expect(by('image-list-item').first()).toHaveAttribute('aria-pressed','true')
 const pane=by('canvas-original')
 await expect(pane).toHaveAttribute('data-ready','true')
 const canvas=pane.locator('canvas').first()
 const zoom=await by('zoom-level').innerText()
 await by('zoom-in-btn').click()
 await expect(by('zoom-level')).not.toHaveText(zoom)
 await by('zoom-fit-btn').click()
 await expect(by('zoom-level')).toHaveText(zoom)
 async function save(action:()=>Promise<void>){
  const response=page.waitForResponse(r=>r.url().includes('/api/v1/')&&['PUT','PATCH','POST','DELETE'].includes(r.request().method()))
  await action()
  const r=await response
  expect(r.ok(),await r.text()).toBeTruthy()
  await expect(by('save-status')).toHaveText('已自動儲存')
  return r.json()
 }
 await save(()=>by('odontogram-tooth-16').click())
 await save(async()=>{await by('tooth-presence-select').selectOption('missing')})
 await page.getByText('＋ 新增牙位').click()
 await by('mode-manual').click()
 async function draw(radius:number){
  const b=(await canvas.boundingBox())!
  const x=b.x+b.width/2,y=b.y+b.height/2
  await page.mouse.move(x-radius,y-radius)
  await page.mouse.down()
  await page.mouse.move(x+radius,y+radius,{steps:8})
  await page.mouse.up()
 }
 const tooth=await save(()=>draw(50))
 await save(()=>by('odontogram-tooth-18').click())
 await expect(by('inspector-fdi-name')).toContainText('右上第三大臼齒')
 await by('mode-quick').click()
 await save(()=>by('quick-caries-positive').click())
 await save(()=>page.keyboard.press('Control+z'))
 await expect(by('quick-caries-positive')).toHaveAttribute('aria-pressed','false')
 await save(()=>page.keyboard.press('Control+y'))
 await expect(by('quick-caries-positive')).toHaveAttribute('aria-pressed','true')
 await by('mode-lesion').click()
 await by('lesion-type-select').selectOption('gingivitis')
 await save(()=>draw(18))
 await page.reload()
 await expect(by('canvas-overlay')).toHaveAttribute('data-ready','true')
 await page.getByLabel('選取標註').selectOption(tooth.id)
 await expect(by('quick-caries-positive')).toHaveAttribute('aria-pressed','true')
 const response=await page.request.get('/api/v1/images/'+tooth.image_id)
 const detail:ImageDetail=await response.json()
 expect(detail.teeth).toEqual(expect.arrayContaining([
  expect.objectContaining({confirmed_fdi:16,presence_status:'missing',geometry_type:'none',bbox_x1:null}),
  expect.objectContaining({confirmed_fdi:18,geometry_type:'bbox',bbox_x1:tooth.bbox_x1})
 ]))
 expect(detail.lesions).toContainEqual(expect.objectContaining({tooth_instance_id:tooth.id,lesion_type:'gingivitis',granularity:'lesion'}))
 await page.screenshot({path:info.outputPath('phase1-desktop.png')})
})
