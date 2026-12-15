import {test,expect} from '@playwright/test'
import type {ImageDetail,ImageSummary,Dataset} from '../src/types/studio'

declare const process: {env:{SAT_AUDIT?:string}}

// Run only against the isolated database created by test_gpu_batch.
test('SAT continuous review',async({page},info)=>{
 test.skip(process.env.SAT_AUDIT!=='1')
 const datasets:Dataset[]=await (await page.request.get('/api/v1/datasets')).json()
 const dataset=datasets.find(d=>d.name==='SAT GPU')!
 const rows:ImageSummary[]=(await (await page.request.get('/api/v1/datasets/'+dataset.id+'/images')).json()).items
 expect(rows).toHaveLength(10)
 const errors:string[]=[],requests:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 page.on('request',r=>requests.push(r.url()))
 const by=(id:string)=>page.getByTestId(id)
 const press=(key:string)=>page.keyboard.press(key)
 const queue=page.getByRole('button',{name:'待審查佇列'})
 const select=page.getByLabel('選取標註')
 const saved=()=>expect(page.getByText('已自動儲存')).toBeVisible({timeout:45000})
 await page.addInitScript(id=>{localStorage.datasetId??=id},dataset.id)
 await page.goto('/')
 await expect(by('browse')).toContainText(rows[0].relative_path,{timeout:45000})
 await queue.click()
 let previous=0
 for(const index of [1,2,3,4,5,6,7,8,9,8,7,6,5,4,3,2]){
  const row=rows[index]
  await page.waitForLoadState('networkidle')
  const n=requests.length
  const start=performance.now()
  await press(index>previous?']':'[')
  previous=index
  await page.waitForFunction(id=>localStorage.imageId===id &&
    document.querySelector('[data-testid=canvas-overlay]')?.getAttribute('data-ready')==='true',row.id)
  await page.evaluate(()=>new Promise<void>(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
  console.log(row.relative_path,Math.round(performance.now()-start),'ms',requests.slice(n).filter(url=>url.includes(row.id)).length,'foreground')
  await expect(by('browse')).toContainText(row.relative_path)
 }
 const read=async():Promise<ImageDetail>=>(await page.request.get('/api/v1/images/'+rows[2].id)).json()
 const before=await read()
 expect(before.teeth.every(t=>!t.is_from_mock)).toBe(true)
 await press('e')
 const first=await select.inputValue()
 expect(first).toBeTruthy()
 await press('q')
 expect(await select.inputValue()).not.toBe(first)
 await press('e')
 await expect(select).toHaveValue(first)
 await press('n')
 expect(await select.inputValue()).not.toBe(first)
 await press('Enter')
 const id=await select.inputValue()
 await press('a')
 await saved()
 const confirmed=(await read()).teeth.find(t=>t.id===id)!
 expect(confirmed.review_status).toBe('confirmed')
 for(const [width,height] of [[1920,1080],[1366,768]]){
  await page.setViewportSize({width,height})
  await press('0')
  await expect(by('canvas-overlay')).toHaveAttribute('data-mask-count','26')
  await page.screenshot({path:info.outputPath('SAT-'+width+'x'+height+'.png')})
 }
 const start=performance.now()
 for(let i=0;i<20;i++)for(const key of ['c','g','Shift+c','Shift+g'])await press(key)
 await saved()
 const after=await read()
 console.log('80 edits ms',Math.round(performance.now()-start),'version delta',after.annotation_version-before.annotation_version)
 expect(after.annotation_version-before.annotation_version).toBe(81)
 const statuses=async()=> (await read()).lesions.map(l=>l.status).sort()
 expect(await statuses()).toEqual(['negative','negative'])
 for(const [key,status] of [['Control+z','positive'],['Control+y','negative']]){
  await press(key)
  await press(key)
  await saved()
  expect(await statuses()).toEqual([status,status])
 }
 await page.reload()
 await expect(by('browse')).toContainText(rows[2].relative_path)
 await expect(queue).toHaveAttribute('aria-pressed','true')
 expect(await page.evaluate(()=>[localStorage.datasetId,localStorage.imageId])).toEqual([dataset.id,rows[2].id])
 expect((await read()).teeth.find(t=>t.id===id)?.confirmed_fdi).toEqual(confirmed.confirmed_fdi)
 expect(errors).toEqual([])
})
