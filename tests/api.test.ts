import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../apps/api/src/app'
test('NestJS 离线接口和路由边界', async () => {
  process.env.MARKET_OFFLINE = '1'
  const app = await createApp()
  try {
    await app.listen(0, '127.0.0.1')
    const root = await app.getUrl()
    const get = (path: string) => fetch(root + path)
    assert.equal((await (await get('/api/health')).json()).version, 'v1')
    const pool = await (await get('/api/pool')).json()
    assert.equal(pool.rows.length, 16)
    assert.equal(pool.rows[0].fallback, true)
    assert((await (await get('/api/history')).json()).length > 2000)
    const gold = await (await get('/api/gold')).json()
    assert.ok(gold.failed.includes('rates'))
    assert.ok(gold.series.au.length >= 720)
    assert.equal((await (await get('/api/members')).json()).length, 4)
    for (const path of ['', '?code=abc', '?code=600036&code=600037', '?code=600036%27'])
      assert.equal((await get('/api/stock' + path)).status, 400)
    assert.equal((await get('/api/stock?code=600036')).status, 503)
    assert.equal((await get('/api/technology?code=002384&day=2026-02-30')).status, 400)
    assert.equal((await get('/api/technology?code=002384&day=2026-12-18')).status, 503)
    assert.equal((await get('/.env')).status, 404)
    assert.equal((await get('/apps/api/src/main.ts')).status, 404)
  } finally {
    await app.close()
  }
})
