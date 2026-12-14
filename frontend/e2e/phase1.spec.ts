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
  await page.goto('/')

  // 1. Import 5 real intraoral images from D:\SegmentAnyTooth\examples
  await by('open-import-modal').click()
  await by('import-folder-path').fill('D:\\SegmentAnyTooth\\examples')
  await by('import-dataset-name').fill(name)
  await by('submit-folder-import').click()
  await expect(page.getByRole('dialog')).toContainText('已匯入', { timeout: 60000 })
  await page.getByTitle('關閉').click()

  await expect(by('dataset-select').locator('option:checked')).toHaveText(name)
  await expect(by('image-list-item')).toHaveCount(5)
  await expect(by('image-list-item').first()).toHaveAttribute('aria-pressed', 'true')

  const pane = by('canvas-original')
  const overlayPane = by('canvas-overlay')
  await expect(pane).toHaveAttribute('data-ready', 'true')
  await expect(overlayPane).toHaveAttribute('data-ready', 'true')
  const canvas = pane.locator('canvas').first()

  // 2. Synchronized dual-canvas zoom & fit
  const initialZoom = await by('zoom-level').innerText()
  await by('zoom-in-btn').click()
  await expect(by('zoom-level')).not.toHaveText(initialZoom)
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

  // 3. Switch image view metadata via Metadata tab, then switch back to Clinical tab
  await by('tab-metadata').click()
  await save(async () => {
    await by('image-view-select').selectOption('front')
  })
  await by('tab-clinical').click()

  // 4. Mark FDI 16 missing (retaining confirmed_fdi=16, geometry_type=none)
  await save(() => by('odontogram-tooth-16').click())
  await save(async () => {
    await by('tooth-presence-select').selectOption('missing')
  })

  // 5. Mark FDI 26 not_visible (independent of missing!)
  await page.getByText('＋ 新增牙位').click()
  await save(() => by('odontogram-tooth-26').click())
  await save(async () => {
    await by('tooth-visibility-select').selectOption('not_visible')
  })

  // 6. Draw a manual tooth bbox on original canvas, assign FDI 18
  await page.getByText('＋ 新增牙位').click()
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
  await save(() => by('odontogram-tooth-18').click())
  await expect(by('inspector-fdi-name')).toContainText('右上第三大臼齒')

  // 7. Quick Caries & Gingivitis findings + Undo/Redo
  await by('mode-quick').click()
  await save(() => by('quick-caries-positive').click())
  await save(() => by('quick-gingivitis-negative').click())
  await expect(by('quick-gingivitis-negative')).toHaveAttribute('aria-pressed', 'true')

  await save(() => page.keyboard.press('Control+z'))
  await expect(by('quick-gingivitis-negative')).toHaveAttribute('aria-pressed', 'false')
  await save(() => page.keyboard.press('Control+y'))
  await expect(by('quick-gingivitis-negative')).toHaveAttribute('aria-pressed', 'true')

  // 8. Detailed Gingivitis lesion bbox
  await by('mode-lesion').click()
  await by('lesion-type-select').selectOption('gingivitis')
  await save(() => draw(20, 4, 6))

  // 9. Switch to second image and back to verify navigation
  await by('image-list-item').nth(1).click()
  await expect(by('image-list-item').nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(pane).toHaveAttribute('data-ready', 'true')
  await by('image-list-item').nth(0).click()
  await expect(by('image-list-item').nth(0)).toHaveAttribute('aria-pressed', 'true')
  await expect(pane).toHaveAttribute('data-ready', 'true')

  // 10. Reload browser and verify full SQLite persistence
  await page.reload()
  await expect(by('canvas-overlay')).toHaveAttribute('data-ready', 'true')
  await page.getByLabel('選取標註').selectOption(tooth.id)
  await expect(by('quick-caries-positive')).toHaveAttribute('aria-pressed', 'true')
  await expect(by('quick-gingivitis-negative')).toHaveAttribute('aria-pressed', 'true')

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
      tooth_instance_id: tooth.id,
      lesion_type: 'gingivitis',
      granularity: 'lesion',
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

    const origBox = (await pane.boundingBox())!
    const overBox = (await overlayPane.boundingBox())!
    expect(origBox.width, `Original pane width at ${vp.name}`).toBeGreaterThan(350)
    expect(origBox.height, `Original pane height at ${vp.name}`).toBeGreaterThan(350)
    expect(Math.abs(origBox.width - overBox.width)).toBeLessThanOrEqual(2)

    await expect(by('open-import-modal')).toBeInViewport()
    await expect(by('save-status')).toBeInViewport()
    await expect(by('odontogram-tooth-16')).toBeInViewport()
    await expect(by('odontogram-tooth-18')).toBeInViewport()
    await expect(by('quick-caries-positive')).toBeInViewport()

    await page.screenshot({ path: info.outputPath(`after-${vp.name}.png`) })
  }
})
