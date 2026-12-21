import { test, expect, type Page } from '@playwright/test'
const errors: string[] = []
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
// Keep legacy grids for scenarios exercising the original indices, banks and long scroll.
async function oldPool(p: Page) {
  await p.addInitScript(() => {
    if (!localStorage.getItem('qh1poolVersion')) localStorage.setItem('qh1stars', '[]')
  })
}
test.beforeEach(async ({ page }, info) => {
  if (/^(看分数提示|两位访客|标的池横向|买入建议)/.test(info.title)) await oldPool(page)
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  if (!process.env.LIVE)
    await page.route(
      /https:\/\/[^/]*(?:gtimg\.cn|csindex\.com\.cn|eastmoney\.com|gold-api\.com|sge\.com\.cn|newyorkfed\.org|treasury\.gov)\//,
      (route) => route.abort(),
    )
})
test.afterEach(() => expect(errors).toEqual([]))
test('看分数提示、筛选、同码和单股详情', async ({ page: p }) => {
  await p.goto('/')
  await expect(p.locator('.research tbody tr')).toHaveCount(16)
  await expect(p.locator('.research thead th')).toHaveCount(10)
  await expect(p.locator('.research thead')).toContainText('当前估值')
  await expect(p.locator('.research thead')).toContainText('综合分')
  await expect(p.locator('main')).not.toContainText(
    /研究信号|RSI|MACD|市盈率|股息率|倍数分歧|历史中枢|PE 分位/,
  )
  await expect(p.getByLabel('筛选信号')).toHaveCount(0)
  await expect(p.locator('main')).not.toContainText('自定义')
  await p.getByLabel('官方成分筛选').selectOption('H30269')
  await expect(p.locator('.research tbody')).toContainText('招商银行')
  await expect(p.locator('.research tbody .name').filter({ hasText: '沪深300' })).toHaveCount(0)
  await p.getByLabel('官方成分筛选').selectOption('')
  await btn(p, '综合分').hover()
  await expect(p.getByRole('tooltip')).toContainText('50 分')
  await btn(p, '银行').click()
  await expect(p.locator('.research tbody tr')).toHaveCount(6)
  await btn(p, '全部').click()
  await p.getByLabel('搜索标的').fill('000510')
  await expect(btn(p, '深市 000510 股票')).toBeVisible()
  await p.getByLabel('搜索标的').fill('600036')
  await btn(p, '查询').click()
  const d = p.getByRole('dialog')
  await expect(d).toContainText('招商银行')
  await expect(d).toContainText('估值合理')
  await expect(d.locator('.oneLine')).toContainText('接近平常水平')
  for (const field of ['当前估值', 'RSI 14', 'MACD', '股息率', 'PE 分位', '中证指数官方样本'])
    await expect(d).toContainText(field)
  await d.getByRole('button', { name: '60日' }).click()
  await expect(d.locator('.seg .selected')).toHaveText('60日')
  await btn(p, '估值').click()
  await expect(d).toContainText('qh-industry')
  await expect(d).toContainText('银行修正')
  for (const name of ['多策略', '风险', '财报']) await btn(p, name).click()
  await expect(d).toContainText('加权 ROE')
  await btn(p, '关闭详情').click()
  await btn(p, '加入自选招商银行').click()
  await p.reload()
  await btn(p, '自选').click()
  await expect(p.locator('.research tbody tr')).toHaveCount(1)
  await expect(p.locator('.research tbody')).toContainText('招商银行')
})
test('普通用户从指数进入 ETF，确认交易，刷新、限仓、T+1、卖出及导出', async ({ page: p }) => {
  await p.goto('/#/market/000300')
  await p.getByRole('link', { name: '模拟交易' }).click()
  await expect(p.getByLabel('交易标的')).toHaveValue('510300')
  const qty = p.getByLabel('数量（股 / 份）')
  await qty.fill('10000')
  await expect(btn(p, '模拟买入')).toBeDisabled()
  await qty.fill('100')
  await expect(p.getByLabel(/只允许/)).toHaveCount(0)
  p.once('dialog', (d) => d.dismiss())
  await btn(p, '模拟买入').click()
  await expect(p.getByText('暂无持仓。', { exact: false })).toBeVisible()
  p.on('dialog', (d) => d.accept())
  await btn(p, '模拟买入').click()
  await expect(p.getByText(/已模拟成交/)).toBeVisible()
  await p.reload()
  await expect(p.locator('tbody').first()).toContainText('510300')
  await p.getByLabel(/开启 T\+1/).check()
  await btn(p, '卖出').last().click()
  await expect(btn(p, '模拟卖出')).toBeDisabled()
  await p.getByLabel(/开启 T\+1/).uncheck()
  await btn(p, '模拟卖出').click()
  await expect(p.locator('tbody tr')).toHaveCount(2)
  const result = p.waitForEvent('download')
  await btn(p, '导出流水').click()
  expect((await result).suggestedFilename()).toMatch(/csv$/)
})
test('修改风险参数、验证保存和回测切换', async ({ page: p }) => {
  await p.goto('/#/plan')
  await p.getByLabel('权益上限 (%)', { exact: true }).fill('23')
  await btn(p, '保存参数').click()
  await p.reload()
  await expect(p.getByLabel('权益上限 (%)', { exact: true })).toHaveValue('23')
  await btn(p, '压力测试').click()
  await expect(p.locator('main')).toContainText('按权益上限测算')
  await btn(p, '策略回测').click()
  await p.getByLabel('分批次数').fill('8')
  await expect(p.locator('.choice').nth(1)).toContainText('分 8 个月建仓')
  await expect(p.getByLabel('目标权益仓位')).toHaveValue('23')
  await p.getByLabel('权益资产', { exact: true }).selectOption('2')
  await p.getByLabel('防守资产', { exact: true }).selectOption('bond')
  await p.getByLabel('起始年份').selectOption('2020')
  await p.locator('.choice').last().click()
  await btn(p, '历史回撤').click()
  await expect(p.locator('tbody tr')).toHaveCount(7)
  await expect(p.locator('main')).not.toContainText('NaN')
})
test('黄金切换、报价时间、美元与利率、明细和导出', async ({ page: p }) => {
  await p.goto('/#/gold')
  await expect(p.locator('.goldChart h2')).toContainText('Au99.99')
  await expect(p.locator('.goldRank')).toContainText('价格分位')
  await expect(p.locator('.goldStats')).toContainText('联邦基金')
  await expect(p.locator('.goldPage')).toContainText('实际利率')
  if (process.env.LIVE) {
    await expect(p.locator('.sync')).not.toContainText('正在更新', { timeout: 24000 })
    if ((await p.locator('.goldChart').innerText()).includes('历史参考'))
      await expect(p.locator('.goldPage')).toContainText('请核对报价时间')
    await expect(p.locator('.goldStats')).not.toContainText('NaN')
  } else {
    await expect(p.locator('.goldChart')).toContainText('历史参考')
  }
  await btn(p, '近 5 日').click()
  await expect(p.locator('.goldPage')).toContainText('5 个交易区间')
  await btn(p, '近 60 日').click()
  await expect(p.locator('.comparison')).toHaveCount(5)
  await btn(p, '月线').click()
  await btn(p, '36月').click()
  await btn(p, '3年').click()
  expect(await p.locator('.goldTable tbody tr').count()).toBeGreaterThan(36)
  await p.locator('.goldTabs button').nth(1).click()
  await expect(p.locator('.goldChart h2')).toContainText('XAU/USD')
  await p.locator('.goldTabs button').nth(2).click()
  await expect(p.locator('.goldChart h2')).toContainText('518880')
  if (process.env.LIVE) await expect(p.locator('.goldChart')).toContainText('最近报价')
  const data = p.waitForEvent('download')
  await btn(p, '导出数据').click()
  expect((await data).suggestedFilename()).toContain('月线')
  await btn(p, '日线').click()
  await expect(p.locator('main')).not.toContainText('NaN')
  await expect(p.locator('.goldPage')).toContainText('核对上金所数据')
})
test('旧分享地址兼容、独立访客账户互不可见', async ({ page: p, browser }) => {
  await p.goto('/?symbol=600036')
  await expect(p.getByRole('dialog')).toContainText('招商银行')
  await btn(p, '关闭详情').click()
  await btn(p, '加入自选招商银行').click()
  const guest = await browser.newPage()
  await guest.goto(p.url())
  await expect(guest.getByRole('button', { name: '加入自选招商银行', exact: true })).toBeVisible()
  await guest.close()
})
test.describe('手机触屏', () => {
  test.use({ hasTouch: true, isMobile: true })
  test('手机可操作，无页面横向溢出', async ({ page: p }) => {
    await p.setViewportSize({ width: 375, height: 810 })
    await p.goto('/')
    await p.locator('.research tr').filter({ hasText: '招商银行' }).locator('.name').tap()
    await expect(p.getByRole('dialog')).toContainText('当前估值')
    await btn(p, '关闭详情').tap()
    for (const name of ['市场观察', '黄金', '模拟盘', '我的策略管理', '策略说明']) {
      await p.getByRole('navigation').getByRole('link', { name, exact: true }).click()
      await expect(p.locator('h1')).toHaveText(name)
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0)
    }
  })
})
test('上证指数默认、三列行情、移除和跨刷新恢复', async ({ page: p }) => {
  await p.goto('/')
  await expect(p.getByLabel('查看指数')).toHaveValue('sh000001')
  await p.getByLabel('查看指数').selectOption('000300')
  await expect(p.locator('.plain.price')).toBeVisible()
  const row = p.locator('.research tr').filter({ hasText: '招商银行' })
  if (!process.env.LIVE) {
    for (const val of ['75.90万手', '1.08万亿', '+1.62%']) await expect(row).toContainText(val)
  }
  p.once('dialog', (d) => d.accept())
  await btn(p, '移除标的招商银行').click()
  await p.reload()
  await expect(row).toHaveCount(0)
  await p.locator('.restores summary').click()
  await btn(p, '恢复招商银行').click()
  await expect(row).toHaveCount(1)
})
test('实时取数、添加池外股票、刷新并复查标的', async ({ page: p }) => {
  test.skip(!process.env.LIVE, '需要联网')
  const requests: string[] = []
  p.on('request', (r) => requests.push(r.url()))
  await p.goto('/')
  await expect(p.locator('.sync')).toContainText('16/16', { timeout: 50000 })
  const from = requests.length
  await p.getByLabel('搜索标的').fill('600519')
  await btn(p, '查询').click()
  await expect(p.getByRole('dialog')).toContainText('贵州茅台', { timeout: 30000 })
  expect(requests.slice(from).some((r) => r.includes('600036') || r.includes('/api/pool'))).toBeFalsy()
  await btn(p, '关闭详情').click()
  await expect(p.locator('.research tbody tr')).toHaveCount(0)
  await btn(p, '查询').click()
  await btn(p, '加入标的').click()
  await expect(p.locator('.research tbody tr')).toHaveCount(11)
  await btn(p, '刷新行情').click()
  await expect(p.locator('.sync')).toContainText('17/17', { timeout: 50000 })
  await expect(p.locator('.footnote')).toContainText('未更新 0 项')
  await p.getByLabel('搜索标的').fill('000001')
  await btn(p, '查询').click()
  await expect(p.getByRole('dialog')).toContainText('平安银行', { timeout: 25000 })
  await btn(p, '关闭详情').click()
  await p.getByLabel('搜索标的').fill('000510')
  await btn(p, '中证A500 指数').click()
  await expect(p.getByRole('dialog')).toContainText('对应 ETF 512050')
  await p.goto('/#/')
  await p.reload()
  await expect(p.locator('.sync')).toContainText('17/17', { timeout: 45000 })
  await expect(p.locator('.research tbody')).toContainText('贵州茅台')
})

test('两位访客偏好和持仓不同，16 个标的综合分与个股详情中的研究信号一致', async ({
  page: p,
  browser,
}) => {
  const getBook = async (t: Page) => {
    await t.goto('/#/market')
    await expect(t.locator('.research tbody tr')).toHaveCount(16)
    await expect(t.locator('.sync')).not.toContainText('正在更新', { timeout: 50000 })
    const scores = await t
      .locator('.research tbody tr')
      .evaluateAll((rows) =>
        rows.map((r) => [
          r.querySelector('.name')?.textContent?.trim(),
          r.querySelector('.scoreValue')?.textContent?.trim(),
          r.querySelector('.buyAdvice')?.textContent?.trim(),
        ]),
      )
    await t.locator('.name').filter({ hasText: '东山精密' }).first().click()
    const signal = await t.getByRole('dialog').locator('.tag').first().innerText()
    await btn(t, '关闭详情').click()
    return { scores, signal }
  }
  const original = await getBook(p)
  expect(original.scores.filter((r) => /\d/.test(r[1] ?? ''))).toHaveLength(10)
  expect(original.signal).toBe('估值偏高')
  const second = await browser.newPage()
  await oldPool(second)
  try {
    await second.goto('/#/plan')
    await second.getByLabel('权益上限 (%)', { exact: true }).fill('77')
    await second.getByLabel('组合回撤容忍度 (%)').fill('39')
    await btn(second, '保存参数').click()
    await second.goto('/#/paper/600036')
    await expect(second.getByLabel('交易标的')).toHaveValue('600036')
    second.once('dialog', (d) => d.accept())
    await btn(second, '模拟买入').click()
    await expect(second.getByText(/已模拟成交/)).toBeVisible()
    expect(await getBook(second)).toEqual(original)
    await second.reload()
    expect(await getBook(second)).toEqual(original)
    await second.getByLabel('排序', { exact: true }).selectOption('综合分从高到低')
    await expect(second.locator('.research tbody tr').first().locator('.scoreValue')).not.toHaveText('—')
    await expect(second.locator('.research tbody tr').last().locator('.scoreValue')).toHaveText('—')
    await second.goto('/#/rules')
    await expect(second.locator('main')).toContainText('综合分与当前估值')
    await expect(second.locator('main')).not.toContainText('自定义')
  } finally {
    await second.close()
  }
})

test('策略说明可验算、切换行业、切换股票和查看研究结果', async ({ page: p }) => {
  await p.goto('/#/rules')
  await expect(p.locator('main')).not.toContainText('黄金')
  await expect(p.locator('.tryResult')).toContainText('70.94')
  await btn(p, '回到 10 元').click()
  await expect(p.locator('.tryResult')).toContainText('50.00')
  await expect(p.getByLabel('选择估值行业').locator('option')).toHaveCount(32)
  await p.getByLabel('选择估值行业').selectOption('食品饮料')
  await expect(p.locator('.metric').first()).toContainText('55%')
  await expect(p.locator('.worked')).toContainText('46.30')
  await p.getByLabel('选择换算示例').selectOption('002384')
  await expect(p.locator('.worked')).toContainText('估值偏高')
  await expect(p.locator('.worked')).toContainText('倍数分歧')
  await expect(p.locator('.worked')).toContainText('24.93')
  const pagePromise = p.waitForEvent('popup')
  await p.getByRole('link', { name: '看分组与行业结果' }).click()
  const lab = await pagePromise
  await expect(lab.locator('body')).toContainText('540', { timeout: 12000 })
  await lab.close()
})
for (const width of [320, 375, 430, 1024, 1366])
  test('标的池横向、纵向滚动时首尾和表头固定 ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 820 })
    await p.goto('/#/market')
    const grid = p.locator('.research')
    await expect(grid.locator('tbody tr')).toHaveCount(16)
    await p.locator('.poolGrid').evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await expect(p.locator('.poolSummary')).toBeInViewport({ ratio: 0.99 })
    if (width < 980) {
      const summary = (await p.locator('.poolSummary').boundingBox())!
      expect(summary.y + summary.height).toBeLessThan((await p.locator('aside').boundingBox())!.y)
    }
    const wrap = grid.locator('.el-scrollbar__wrap')
    const overflow = await wrap.evaluate((e) => e.scrollWidth - e.clientWidth)
    if (width < 1200) expect(overflow).toBeGreaterThan(60)
    else expect(overflow).toBeLessThan(2)
    const first = grid.locator('tbody tr').nth(5)
    const pos = async () =>
      Promise.all(
        [
          first.locator('td').first(),
          first.locator('td').last(),
          first.locator('td').nth(3),
          grid.locator('thead th').first(),
          p.locator('.poolSummary'),
        ].map(async (l) => (await l.boundingBox())!),
      )
    if (width < 600) {
      const headers = grid.locator('thead th')
      const right = (await headers.last().boundingBox())!.x
      const visibleEnd = width >= 414 ? 3 : 2
      await expect
        .poll(async () => {
          const last = (await headers.nth(visibleEnd).boundingBox())!
          return Math.abs(right - last.x - last.width)
        })
        .toBeLessThan(2)
    }
    const a = await pos()
    await wrap.evaluate((e) => e.scrollTo(475, 240))
    if (overflow > 60) await expect.poll(() => wrap.evaluate((e) => e.scrollLeft)).toBeGreaterThan(60)
    await expect.poll(() => wrap.evaluate((e) => e.scrollTop)).toBeGreaterThan(100)
    await expect(p.getByRole('tooltip')).toHaveCount(0)
    const b = await pos()
    expect(Math.abs(a[0].x - b[0].x)).toBeLessThan(2)
    expect(Math.abs(a[1].x - b[1].x)).toBeLessThan(2)
    expect(Math.abs(a[3].y - b[3].y)).toBeLessThan(2)
    expect(Math.abs(a[4].y - b[4].y)).toBeLessThan(2)
    if (overflow > 60) expect(a[2].x - b[2].x).toBeGreaterThan(60)
    expect(a[2].y - b[2].y).toBeGreaterThan(100)
    expect(b[1].x - b[0].x - b[0].width).toBeGreaterThan(140)
    await expect(p.locator('.poolSummary')).toContainText('16 个标的')
  })

test('按需展示科技股增长测算，价格标签与分歧分开', async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 812 })
  const calls: string[] = []
  p.on('request', (r) => {
    if (r.url().includes('RPT_F10_FINANCE_G')) calls.push(r.url())
  })
  await p.goto('/#/market')
  await expect(p.locator('.research tbody tr')).toHaveCount(10)
  await expect(p.locator('.sync')).not.toContainText('正在更新', { timeout: 50000 })
  await p.locator('.name').filter({ hasText: '东山精密' }).first().click()
  const dialog = p.getByRole('dialog')
  await expect(dialog.locator('.tag')).toHaveText('估值偏高')
  await expect(dialog).toContainText('倍数分歧')
  await expect(dialog.locator('.oneLine')).toContainText('不同指标的判断不一致')
  expect(calls.length).toBe(0)
  await btn(p, '查看增长测算 →').click()
  const tech = dialog.locator('.techReview')
  if (process.env.LIVE) {
    await expect(tech.locator('.growthCases > div')).toHaveCount(3, { timeout: 25000 })
    await expect(tech).toContainText('报表期末')
    await expect(tech).toContainText('企业质量')
    await expect(tech).toContainText('支撑现价')
    if ((await tech.innerText()).includes('2026-12-18'))
      await expect(tech.locator('.central')).toContainText('39.78%')
    expect(calls.length).toBe(3)
    await btn(p, '概览').click()
    await btn(p, '估值').click()
    await expect(tech.locator('.growthCases')).toBeVisible()
    expect(calls.length).toBe(3)
  } else {
    await expect(tech).toContainText('未能核对')
    await expect(tech).toContainText('同日测算存档')
    await expect(tech.locator('.growthCases > div')).toHaveCount(3)
    await expect(tech).toContainText('企业质量')
    await expect(tech).toContainText('支撑现价')
  }
  await expect(dialog.locator('.worked')).toContainText('估值偏高')
  expect(await tech.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThan(2)
  await btn(p, '关闭详情').click()
  await p.goto('/#/rules')
  for (const label of ['估值过低', '估值偏低', '估值合理', '估值偏高', '估值过高'])
    await expect(p.locator('.signalsGuide')).toContainText(label)
  await p.locator('.techGuide summary').first().click()
  await expect(p.locator('.techGuide')).toContainText('第六年现金流')
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThan(2)
  const popup = p.waitForEvent('popup')
  await p.getByRole('link', { name: '试算增长与查看检验' }).click()
  const lab = await popup
  await expect(lab.locator('#answer')).toContainText('%')
  await expect(lab.locator('#qualityResult')).toContainText('12.32')
  await lab.locator('#anchor').press('End')
  await expect(lab.locator('#stress')).toContainText('40%')
  await lab.close()
})

test('买入建议与个股依据一致，指数不套用，手机可点击', async ({ page: p }) => {
  if (!process.env.LIVE) await p.clock.setFixedTime(new Date('2026-12-19T04:00:00Z'))
  await p.goto('/#/market')
  const grid = p.locator('.research')
  await expect(grid.locator('thead')).toContainText('买入建议')
  await expect(grid.locator('tbody .buyAdvice')).toHaveCount(16)
  const row = (name: string) => grid.locator('tbody tr').filter({ hasText: name })
  await expect(row('沪深300').locator('.buyAdvice')).toHaveText('不适用')
  const advice = row('招商银行').locator('.buyAdvice')
  if (!process.env.LIVE) {
    await expect(advice).toHaveText('继续观察')
    await expect(row('工商银行').locator('.buyAdvice')).toHaveText('等待回落')
    await expect(row('东山精密').locator('.buyAdvice')).toHaveText('先核实')
  }
  const label = await advice.innerText()
  const reason = await advice.getAttribute('title')
  await p.setViewportSize({ width: 375, height: 812 })
  const wrap = grid.locator('.el-scrollbar__wrap')
  await wrap.evaluate((e) => (e.scrollLeft = 250))
  await advice.click({ timeout: 5500 })
  const dialog = p.getByRole('dialog')
  await expect(dialog.locator('.adviceDetail .buyAdvice')).toHaveText(label)
  await expect(dialog.locator('.adviceDetail p')).toHaveText(reason!)
  await btn(p, '关闭详情').click()
  await p.goto('/#/rules')
  await expect(p.locator('.adviceGuide')).toContainText('65 分')
})

test('过期的收盘存档不继续给出买入候选或观察意见', async ({ page: p }) => {
  await p.route(/https:\/\/[^/]*(?:gtimg\.cn|csindex\.com\.cn|eastmoney\.com)\//, (route) =>
    route.abort(),
  )
  await p.clock.setFixedTime(new Date('2027-01-05T04:00:00Z'))
  await p.goto('/#/market')
  const row = p.locator('.research tbody tr').filter({ hasText: '招商银行' })
  await expect(row.locator('.scoreValue')).toHaveText('46.30')
  await expect(row.locator('.buyAdvice')).toHaveText('暂不判断')
  await row.locator('.buyAdvice').click()
  await expect(p.locator('.adviceDetail')).toContainText('估值已过期')
  await expect(p.locator('.oneLine')).toContainText('已过期')
})

test('当前估值和反向测算使用同日价格，合成财报可显示经营检查', async ({ page: p }) => {
  test.skip(!!process.env.LIVE)
  await p.goto('/#/market')
  const row = p.locator('.research tbody tr').filter({ hasText: '东山精密' })
  await expect(row.locator('.tag')).toHaveText('估值偏高')
  await row.locator('.name').click()
  await p.route('**/api/data/v1/get?**', (route) => {
    const key = new URL(route.request().url()).searchParams.get('reportName') || ''
    const common = { SECURITY_CODE: '002384', CURRENCY: 'CNY' }
    const data =
      key === 'RPT_VALUEANALYSIS_DET'
        ? [
            {
              ...common,
              TRADE_DATE: '2026-12-18',
              CLOSE_PRICE: 78.42,
              PS_TTM: 2.6129567,
              TOTAL_MARKET_CAP: 152684416921.44,
            },
          ]
        : [2025, 2024, 2023].map((y) => ({
            ...common,
            REPORT_DATE: y + '-12-31',
            NOTICE_DATE: y + 1 + '-03-12',
            UPDATE_DATE: y + 1 + '-03-13',
            TOTAL_OPERATE_INCOME: 5e10,
            OPERATE_COST: 4e10,
            OPERATE_PROFIT: 5e9,
            FINANCE_EXPENSE: 0,
            PARENT_NETPROFIT: 4e9,
            NETCASH_OPERATE: 5e9,
            CONSTRUCT_LONG_ASSET: 1e9,
            MONETARYFUNDS: 3e9,
            TOTAL_PARENT_EQUITY: 4e10,
          }))
    return route.fulfill({ json: { result: { data } } })
  })
  await btn(p, '查看增长测算 →').click()
  const section = p.locator('.techReview')
  await expect(section).toContainText('企业质量')
  await expect(section).toContainText('支撑现价')
  await expect(section).toContainText('8/8')
  await expect(section).toContainText('2025-12-31')
  await expect(section).not.toContainText('同日测算存档')
})

test('电力企业使用营业质量检查，银行使用专属指标', async ({ page: p }) => {
  test.skip(!!process.env.LIVE)
  await p.goto('/#/market')
  for (const [name, label] of [
    ['长江电力', '质量分'],
    ['招商银行', '银行质量'],
  ]) {
    await p.locator('.research tbody tr').filter({ hasText: name }).locator('.name').click()
    await btn(p, '查看企业质量 →').click()
    const d = p.getByRole('dialog')
    await expect(d).toContainText(label)
    await expect(d.locator('.growthCases')).toHaveCount(0)
    await btn(p, '关闭详情').click()
  }
})

test('顶部添加股票支持简称和代码，防重复、可恢复，不误选同码指数', async ({ page: p }) => {
  test.skip(!!process.env.LIVE)
  await p.setViewportSize({ width: 375, height: 800 })
  await p.goto('/#/market')
  const box = p.getByRole('region', { name: '添加股票' })
  const input = box.getByRole('textbox')
  await expect(input).toBeInViewport()
  await input.fill('茅台')
  await expect(box.getByRole('button', { name: '加入标的池 贵州茅台' })).toBeVisible()
  await input.fill('000001')
  await expect(box).toContainText('平安银行')
  await expect(box).not.toContainText('上证指数')
  await input.fill('招商银行')
  await expect(box).toContainText('已在池中')
  await expect(p.locator('.research tbody tr')).toHaveCount(10)
  p.once('dialog', (d) => d.accept())
  await btn(p, '移除标的招商银行').click()
  await expect(p.locator('.research tbody tr')).toHaveCount(9)
  await btn(p, '加入标的池 招商银行').click()
  await expect(box).toContainText('已在池中')
  await expect(p.locator('.research tbody tr')).toHaveCount(10)
  await input.fill('999999')
  await expect(box).toContainText('未匹配')
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThan(2)
})
test('顶部直接添加池外个股，刷新后仍在池中', async ({ page: p }) => {
  test.skip(!process.env.LIVE)
  await p.goto('/#/market')
  await expect(p.locator('.sync')).not.toContainText('正在更新', { timeout: 50000 })
  const box = p.getByRole('region', { name: '添加股票' })
  await box.getByRole('textbox').fill('600519')
  await btn(p, '加入标的池 贵州茅台').click()
  await expect(box).toContainText('已在池中', { timeout: 40000 })
  await expect(p.locator('.research tbody tr')).toHaveCount(11)
  await p.reload()
  await expect(p.locator('.research tbody')).toContainText('贵州茅台', { timeout: 50000 })
})

test('行业回测切换和逐行业结果', async ({ page: p }) => {
  await p.goto('/#/rules')
  const e = p.locator('.evidence')
  await expect(e).toContainText('53.81%')
  await e.locator('summary').click()
  await expect(e.locator('tbody tr')).toHaveCount(32)
  await e.getByLabel('行业回测周期').selectOption('63')
  await e.getByLabel('行业回测指标').selectOption('diff')
  await expect(e.locator('.scoreGrid')).toContainText('2.67')
})

test('新访客十个行业，已有标的池保留旧名单与增删', async ({ page: p }) => {
  await p.goto('/#/market')
  const grid = p.locator('.research tbody')
  await expect(grid.locator('tr')).toHaveCount(10)
  for (const name of [
    '招商银行',
    '中国移动',
    '中国神华',
    '长江电力',
    '东山精密',
    '五粮液',
    '宁德时代',
    '美的集团',
    '恒瑞医药',
    '比亚迪',
  ])
    await expect(grid).toContainText(name)
  await expect(p.getByLabel('查看指数').locator('option')).toHaveCount(7)
  await btn(p, '加入自选五粮液').click()
  await p.reload()
  await expect(grid.locator('tr')).toHaveCount(10)
  await expect(btn(p, '移出自选五粮液')).toBeVisible()
  await p.evaluate(() => {
    localStorage.removeItem('qh1poolVersion')
    localStorage.setItem('qh1stars', JSON.stringify(['601398']))
    localStorage.setItem('qh1removed', JSON.stringify([{ key: '600036', name: '招商银行' }]))
  })
  await p.reload()
  await expect(grid.locator('tr')).toHaveCount(15)
  await expect(grid).not.toContainText('招商银行')
  await expect(btn(p, '移出自选工商银行')).toBeVisible()
  await expect(grid).toContainText('沪深300')
})
