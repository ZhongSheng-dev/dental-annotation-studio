import { test, expect } from '@playwright/test'
import type { ImageDetail } from '../src/types/studio'

const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1600x900', width: 1600, height: 900 },
  { name: '1366x768', width: 1366, height: 768 },
] as const

test('live dental annotations, responsive viewports, and reload persistence', async ({ page }, info) => {
  const by = (id: string) => page.getByTestId(id)
  const name = 'Studio Redesign E2E ' + Date.now()

  await page.setViewportSize({ width: 1600, height: 900 })
  await page.addInitScript(()=>{
    const proto = CanvasRenderingContext2D.prototype
    const draw = proto.fillText
    proto.fillText = function(text,x,y,maxWidth){
      if (['牙齦炎','齲齒'].includes(text)) this.canvas.dataset.lesion = text
      draw.call(this,text,x,y,maxWidth)
    }
  })
  await page.goto('/')

  // 1. Import 5 real intraoral images from D:\SegmentAnyTooth\examples
  await by('open-import-modal').click()
  const browse = () => by('browse').click()
  const close = () => page.getByTitle('關閉').click()
  await page.getByText('使用 SegmentAnyTooth 範例路徑').click()
  await expect(by('import-folder-path')).toHaveValue('D:\\SegmentAnyTooth\\examples')
  await by('import-dataset-name').fill(name)
  await by('submit-folder-import').click()
  await expect(page.getByRole('dialog')).toContainText('已匯入', { timeout: 60000 })
  await page.getByTitle('關閉').click()

  await expect(by('dataset-select').locator('option:checked')).toHaveText(name)
  await browse()
  await expect(by('image-list-item')).toHaveCount(5)
  await expect(by('image-list-item').first()).toHaveAttribute('aria-pressed', 'true')

  await close()
  const pane = by('canvas-original')
  const overlayPane = by('canvas-overlay')
  await expect(pane).toHaveCount(0)
  await by('toggle-canvas-layout').click()
  await expect(pane).toHaveAttribute('data-ready', 'true')
  await by('zoom-fit-btn').click()
  await expect(overlayPane).toHaveAttribute('data-ready', 'true')
  const canvas = overlayPane.locator('canvas').first()

  // 2. Synchronized dual-canvas zoom & fit
  const initialZoom = await by('zoom-level').innerText()
  await by('zoom-in-btn').click()
  await expect(by('zoom-level')).not.toHaveText(initialZoom)
  const scale = await pane.getAttribute('data-scale')
  await expect(overlayPane).toHaveAttribute('data-scale', scale!)
  await page.keyboard.down('Space')
  await page.mouse.move(300, 300)
  await page.mouse.down()
  await page.mouse.move(330, 320)
  await page.mouse.up()
  await page.keyboard.up('Space')
  await expect(overlayPane).toHaveAttribute('data-x', (await pane.getAttribute('data-x'))!)
  await by('zoom-fit-btn').click()
  await expect(by('zoom-level')).toHaveText(initialZoom)

  async function save(action: () => Promise<void>) {
    const response = page.waitForResponse(
      (r) =>
        r.url().includes('/api/v1/') &&
        ['PUT', 'PATCH', 'POST', 'DELETE'].includes(r.request().method()),
    )
    await action()
    const r = await response
    expect(r.ok(), await r.text()).toBeTruthy()
    await expect(by('save-status')).toHaveText('已自動儲存')
    return r.json()
  }

  // 3. Switch image view metadata in image information
  await by('tab-metadata').click()
  await save(async () => {
    await by('image-view-select').selectOption('front')
  })
  await close()

  // 4. Mark FDI 16 missing (retaining confirmed_fdi=16, geometry_type=none)
  await by('add-tooth').click()
  const teeth = page.getByTestId(/^odontogram-tooth-/)
  await expect(teeth).toHaveCount(32)
  await by('dentition-deciduous').click()
  await expect(teeth).toHaveCount(20)
  await by('dentition-mixed').click()
  await expect(teeth).toHaveCount(52)
  await by('dentition-permanent').click()
  await save(() => by('odontogram-tooth-16').click())
  await by('details').click()
  await save(async () => {
    await by('tooth-presence-select').selectOption('missing')
  })

  // 5. Mark FDI 26 not_visible (independent of missing!)
  await close()
  await by('add-tooth').click()
  await save(() => by('odontogram-tooth-26').click())
  await by('details').click()
  await save(async () => {
    await by('tooth-visibility-select').selectOption('not_visible')
  })

  // 6. Draw a manual tooth bbox on overlay canvas, assign FDI 18
  await close()
  await page.getByLabel('選取標註').selectOption('')
  await by('mode-manual').click()

  async function draw(radius: number, dx = 0, dy = 0) {
    const b = (await canvas.boundingBox())!
    const x = b.x + b.width / 2 + dx
    const y = b.y + b.height / 2 + dy
    await page.mouse.move(x - radius, y - radius)
    await page.mouse.down()
    await page.mouse.move(x + radius, y + radius, { steps: 8 })
    await page.mouse.up()
  }

  const tooth = await save(() => draw(55))
  await by('change-fdi').click()
  await save(() => by('odontogram-tooth-17').click())
  await by('change-fdi').click()
  await by('dentition-mixed').click()
  await expect(teeth).toHaveCount(52)
  await expect(by('odontogram-tooth-17')).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: info.outputPath('after-fdi-chart.png'), animations: 'disabled' })
  await save(() => by('odontogram-tooth-18').click())
  await expect(by('inspector-fdi-name')).toContainText('右上第三大臼齒')

  // 7. Quick Caries & Gingivitis findings + Undo/Redo
  await by('mode-quick').click()
  await save(() => by('quick-caries-positive').click())
  await save(() => by('quick-gingivitis-negative').click())
  await expect(by('quick-gingivitis-negative')).toHaveAttribute('aria-pressed','true')

  await save(() => page.keyboard.press('Control+z'))
  await expect(by('quick-gingivitis-unreviewed')).toHaveAttribute('aria-pressed','true')
  await save(() => page.keyboard.press('Control+y'))
  await expect(by('quick-gingivitis-negative')).toHaveAttribute('aria-pressed','true')

  await save(() => by('quick-periodontitis-negative').click())
  await save(() => by('quick-retained_root-negative').click())
  const record = page.getByLabel('選取標註')
  const current = (n:number) => expect(record.locator('option:checked')).toContainText('FDI ' + n)
  await by('prev-tooth').click()
  await current(16)
  await by('next-tooth').click()
  await current(18)
  await by('next-unreviewed-tooth').click()
  await current(26)
  await by('confirm-next-tooth').click()
  await current(16)
  await page.keyboard.press('n')
  await current(26)
  await page.keyboard.press('Enter')
  await current(16)
  await page.keyboard.press('q')
  await current(26)
  await page.keyboard.press('e')
  await current(16)
  await page.keyboard.press('e')
  await current(18)
  await save(() => page.keyboard.press('Shift+c'))
  await save(() => page.keyboard.press('g'))
  await expect(by('quick-caries-negative')).toHaveAttribute('aria-pressed','true')
  await expect(by('quick-gingivitis-positive')).toHaveAttribute('aria-pressed','true')
  await save(() => page.keyboard.press('c'))
  await save(() => page.keyboard.press('Shift+g'))
  await page.keyboard.down('h')
  await expect(overlayPane).toHaveAttribute('data-hidden','true')
  await expect(page.getByText(/已暫時隱藏疊圖/)).toBeVisible()
  await page.keyboard.up('h')
  await expect(overlayPane).toHaveAttribute('data-hidden','false')
  await by('zoom-in-btn').click()
  await page.keyboard.down('Space')
  await page.mouse.move(300, 300)
  await page.mouse.down()
  await page.mouse.move(320, 315)
  await page.mouse.up()
  await page.keyboard.up('Space')
  const observation = () => overlayPane.evaluate(el => {
    const surface = el.querySelector('canvas')!.getBoundingClientRect()
    const scale = Number(el.dataset.scale)
    return [scale, (surface.width/2 - Number(el.dataset.x))/scale,
      (surface.height/2 - Number(el.dataset.y))/scale].map(v => v.toFixed(4))
  })
  const before = await observation()
  await by('toggle-original').click()
  await page.keyboard.press('h')
  await expect(overlayPane).toHaveAttribute('data-hidden','true')
  await expect(overlayPane).toHaveAttribute('data-fdi-count','0')
  await by('toggle-original').click()
  await expect(overlayPane).toHaveAttribute('data-hidden','false')
  await expect(record).toHaveValue(tooth.id)
  await expect.poll(observation).toEqual(before)
  await page.keyboard.press('d')
  await expect(pane).toHaveCount(0)
  await expect.poll(observation).toEqual(before)
  await by('inspector-toggle').click()
  await expect(record).toHaveCount(0)
  await expect.poll(observation).toEqual(before)
  await by('inspector-toggle').click()
  await expect(record).toHaveValue(tooth.id)
  await by('toggle-canvas-layout').click()
  await expect(pane).toBeVisible()
  await expect.poll(observation).toEqual(before)
  await expect(record).toHaveValue(tooth.id)
  await page.keyboard.press('0')

  // 8. Detailed Gingivitis lesion bbox
  await by('mode-manual').click()
  const adjacent = await save(()=>draw(32,100))
  await by('mode-lesion').click()
  await by('draw-caries').click()
  await by('draw-gingivitis').click()
  const lesion = await save(() => draw(20, 4, 6))
  await expect(page.getByLabel('選取標註')).toHaveValue(lesion.id)
  const stage = (await overlayPane.locator('canvas').first().boundingBox())!
  const x = stage.x + Number(await overlayPane.getAttribute('data-x')) + lesion.bbox_x2 * Number(await overlayPane.getAttribute('data-scale'))
  const y = stage.y + Number(await overlayPane.getAttribute('data-y')) + lesion.bbox_y2 * Number(await overlayPane.getAttribute('data-scale'))
  const resized = await save(async () => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 14, y + 12, { steps: 6 })
    await page.mouse.up()
  })
  expect(resized.id).toBe(lesion.id)
  expect(resized.bbox_x2).toBeGreaterThan(lesion.bbox_x2)
  expect(lesion.granularity).toBe('gingival_region')
  expect(lesion.tooth_instance_ids).toEqual([])
  const overlay = overlayPane.locator('canvas').first()
  await expect(overlay).toHaveAttribute('data-lesion','牙齦炎')
  await save(()=>by('type-caries').click())
  await expect(overlay).toHaveAttribute('data-lesion','齲齒')
  await save(()=>by('type-gingivitis').click())
  await expect(overlay).toHaveAttribute('data-lesion','牙齦炎')
  await expect(by('region-whole_tooth')).toBeDisabled()
  await save(()=>by('link-'+tooth.id).click())
  if (!await by('link-'+adjacent.id).isVisible()) await page.getByText('其他牙齒').click()
  const multi = await save(()=>by('link-'+adjacent.id).click())
  expect(multi.tooth_instance_ids).toEqual([tooth.id,adjacent.id])
  expect((await save(()=>by('unlink-all').click())).tooth_instance_ids).toEqual([])

  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp)
    await by('zoom-fit-btn').click()
    await expect(by('unlink-all')).toBeInViewport()
    await expect(by('draw-other_visible_finding')).toBeInViewport()
    expect(await page.locator('.review,.hud,.lesion-tools').evaluateAll(nodes =>
      nodes.every(n => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight))).toBe(true)
    await page.screenshot({path:info.outputPath('lesion-'+vp.name+'.png')})
  }

  // 9. Switch to second image and back to verify navigation
  for (const index of [1, 0]) {
    await browse()
    const item = by('image-list-item').nth(index)
    const filename = await item.locator('img').getAttribute('alt')
    await item.click()
    await expect(by('browse')).toContainText(filename!)
    await expect(pane).toHaveAttribute('data-ready', 'true')
    await browse()
    await expect(item).toHaveAttribute('aria-pressed', 'true')
    await close()
  }

  // 10. Reload browser and verify full SQLite persistence
  await page.reload()
  await expect(by('canvas-overlay')).toHaveAttribute('data-ready', 'true')
  await page.getByLabel('選取標註').selectOption(tooth.id,{timeout:10000})
  await expect(by('quick-caries-positive')).toHaveAttribute('aria-pressed','true')
  await expect(by('quick-gingivitis-negative')).toHaveAttribute('aria-pressed','true')

  const response = await page.request.get('/api/v1/images/' + tooth.image_id)
  const detail: ImageDetail = await response.json()
  expect(detail.view).toBe('front')
  expect(detail.teeth).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        confirmed_fdi: 16,
        presence_status: 'missing',
        geometry_type: 'none',
        bbox_x1: null,
      }),
      expect.objectContaining({
        confirmed_fdi: 26,
        visibility_status: 'not_visible',
        presence_status: 'unknown',
      }),
      expect.objectContaining({
        confirmed_fdi: 18,
        geometry_type: 'bbox',
        bbox_x1: tooth.bbox_x1,
      }),
    ]),
  )
  expect(detail.lesions).toContainEqual(
    expect.objectContaining({
      bbox_x2: resized.bbox_x2,
      tooth_instance_id: null, tooth_instance_ids: [],
      lesion_type: 'gingivitis',
      granularity: 'gingival_region',
    }),
  )

  // 11. Verify layout integrity & capture screenshots at 1920x1080, 1600x900, 1366x768
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await by('zoom-fit-btn').click()
    await page.waitForTimeout(250)

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflow, `Horizontal overflow detected at ${vp.name}`).toBe(false)

    const overBox = (await overlayPane.boundingBox())!
    expect(overBox.width).toBeGreaterThanOrEqual(vp.width - 311)
    expect(overBox.height).toBeGreaterThan(vp.height * .65)
    await expect(by('open-import-modal')).toBeInViewport()
    await expect(by('save-status')).toBeInViewport()
    await expect(by('change-fdi')).toBeInViewport()
    await expect(by('quick-caries-positive')).toBeInViewport()
    expect(await page.locator('header, footer, main, .hud').evaluateAll(nodes =>
      nodes.every(n => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight))).toBe(true)

    await page.screenshot({ path: info.outputPath(`after-${vp.name}.png`) })
    await page.keyboard.press('d')
    await expect(pane).toBeVisible()
    const original = (await pane.boundingBox())!
    expect(original.width).toBeGreaterThan(350)
    expect(original.height).toBeGreaterThan(vp.height * .65)
    expect(Math.abs(original.width - (await overlayPane.boundingBox())!.width)).toBeLessThanOrEqual(2)
    await page.keyboard.press('d')
    await expect(pane).toHaveCount(0)
  }
})
