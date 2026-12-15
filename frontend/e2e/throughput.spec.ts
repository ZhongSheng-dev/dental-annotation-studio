import {test,expect} from '@playwright/test'
import type {ImageDetail} from '../src/types/studio'

test('batch to continuous clinical review',async({page},info)=>{
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)console.error(r.url(),r.status())})
 const by=(id:string)=>page.getByTestId(id)
 const button=(name:string)=>page.getByRole('button',{name})
 const folder=info.outputPath('input')
 await page.setContent('<canvas width=800 height=500></canvas>')
 for(const name of ['a','b','c']){
  await page.evaluate(name=>{
   const canvas=document.querySelector('canvas')!
   canvas.width=800
   canvas.height=500
   const ctx=canvas.getContext('2d')!
   ctx.fillStyle='#475965'
   ctx.fillRect(0,0,800,500)
   ctx.fillStyle='white'
   ctx.font='30px sans-serif'
   ctx.fillText('Mock '+name,40,60)
  },name)
  await page.locator('canvas').screenshot({path:folder+'/'+name+'.png'})
 }
 const single:string[]=[]
 page.on('request',r=>{if(r.url().includes('/inference/images/'))single.push(r.url())})
 await page.goto('/')
 await by('open-import-modal').click()
 await by('import-folder-path').fill(folder)
 await by('import-dataset-name').fill('Batch '+Date.now())
 await by('submit-folder-import').click()
 await expect(page.getByRole('dialog')).toContainText('已匯入')
 await page.getByTitle('關閉').click()
 await expect(by('open-inference-modal'),await page.locator('body').innerText()).toBeEnabled()
 await by('open-inference-modal').click()
 await button('Mock Mode').click()
 await button('開始批次預標註').click()
 await expect(page.getByRole('dialog')).toContainText('completed')
 await page.getByTitle('關閉').click()
 await expect(by('canvas-overlay')).toHaveAttribute('data-mask-count','2')
 await button('待審查佇列').click()
 const url=async()=>'/api/v1/images/'+await page.evaluate(()=>localStorage.imageId)
 const read=async():Promise<ImageDetail>=> (await page.request.get(await url())).json()
 const [a,b]=(await read()).teeth
 const select=page.getByLabel('選取標註')
 await select.selectOption(a.id)
 await page.keyboard.press('a')
 await expect.poll(async()=>(await read()).teeth.find(t=>t.id===a.id)?.review_status).toBe('confirmed')
 await select.selectOption(b.id)
 await by('change-fdi').click()
 await by('odontogram-tooth-16').click()
 await expect.poll(async()=>(await read()).teeth.find(t=>t.id===b.id)?.review_status).toBe('corrected')
 await button('拒絕 AI').click()
 await expect(by('canvas-overlay')).toHaveAttribute('data-mask-count','1')
 await page.getByText('已拒絕 AI',{exact:false}).click()
 await button('還原 FDI').click()
 await expect(by('canvas-overlay')).toHaveAttribute('data-mask-count','2')
 await button('完成本圖並下一張').click()
 await expect(by('browse')).toContainText('b.png')
 await button('確認全圖 AI 牙位').click()
 await expect.poll(async()=>(await read()).teeth.map(t=>t.review_status)).toEqual(['confirmed','confirmed'])
 expect((await read()).lesions).toEqual([])
 await page.reload()
 await expect(by('browse')).toContainText('b.png')
 await expect(button('待審查佇列')).toHaveAttribute('aria-pressed','true')
 await expect(by('canvas-overlay')).toHaveAttribute('data-mask-count','2')
 await page.keyboard.press('e')
 for(const [width,height] of [[1920,1080],[1366,768]]){
  await page.setViewportSize({width,height})
  await expect(by('canvas-overlay')).toBeVisible()
  await expect(button('完成本圖並下一張')).toBeInViewport()
  await by('zoom-fit-btn').click()
  await page.screenshot({path:info.outputPath('review-'+width+'x'+height+'.png')})
 }
 await page.keyboard.press('Shift+]')
 await expect(by('browse')).toContainText('c.png')
 expect(single).toEqual([])
 expect(errors).toEqual([])
})
