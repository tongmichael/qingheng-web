<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Chart from '../components/Chart.vue'
import { Download, Wallet } from 'lucide-vue-next'
import { eligible } from '@core/research'
import { createAccount, processOrder } from '@core/trading'
import type { Account, Price, Side } from '@core/types'
import { useMarket, keyOf } from '../market'
import { cash, fmt, pct, tone, csv } from '../format'
const m = useMarket(),
  route = useRoute()
const code = ref('510300'),
  side = ref<Side>('buy'),
  qty = ref(100),
  why = ref(''),
  initial = ref(m.account.start),
  message = ref(''),
  error = ref('')
watch(
  () => route.params.code,
  (c) => {
    if (c && /^\d{6}$/.test(String(c))) code.value = String(c)
  },
  { immediate: true },
)
const marked = computed<Account>(() => {
  const holdings = { ...m.account.holdings }
  for (const [id, h] of Object.entries(holdings)) {
    const p = m.prices.find((x) => x.code === id)
    holdings[id] =
      p && p.date >= h.date
        ? { ...h, close: p.close, date: p.date, fallback: p.fallback }
        : { ...h, fallback: true }
  }
  return { ...m.account, holdings }
})
const positions = computed(() => Object.values(marked.value.holdings))
const value = computed(() => positions.value.reduce((sum, h) => sum + h.qty * h.close, 0))
const net = computed(() => marked.value.cash + value.value)
const price = computed<Price | undefined>(() => m.prices.find((x) => x.code === code.value))
const signal = computed(() =>
  m.inventory.find((o) => (o.etf || o.code) === code.value && (!o.etf || price.value?.fund)),
)
const preview = computed(() => {
  try {
    const p = price.value
    if (!p) throw Error('当前无法取得标的报价，请先查询或刷新行情')
    if (m.strict && side.value === 'buy' && !eligible(signal.value, p))
      throw Error('仅允许建议买入的标的，且交易报价须有效、同日。')
    if (p.date < (marked.value.holdings[p.code]?.date ?? '')) throw Error('报价早于持仓记录，暂停模拟')
    const a = processOrder(
      marked.value,
      p,
      side.value,
      qty.value,
      m.pref.max,
      why.value,
      Date.now(),
      m.t1,
    )
    return { entry: a.logs.at(-1)!, a }
  } catch (e) {
    return { error: (e as Error).message }
  }
})
function submit() {
  const a = preview.value.a
  if (!a) return
  try {
    const fill = a.logs.at(-1)!
    const confirmText =
      '确认模拟' +
      (fill.side === 'buy' ? '买入' : '卖出') +
      fill.name +
      ' ' +
      fill.qty +
      ' 份？\n报价 ' +
      fill.date +
      ' · ' +
      cash(fill.price, 3) +
      '　费用 ' +
      cash(fill.fee) +
      (price.value?.fallback ? '\n使用历史快照练习。' : '')
    if (!confirm(confirmText)) return
    fill.time = Date.now()
    m.commit(a)
    if (
      !price.value?.fund &&
      signal.value &&
      m.contains(keyOf(signal.value)) &&
      !m.stars.includes(keyOf(signal.value))
    )
      m.toggle(keyOf(signal.value))
    why.value = ''
    message.value = '已模拟成交 · ' + fill.name + ' ' + fill.qty + ' 份'
    error.value = ''
  } catch (e) {
    error.value = (e as Error).message
  }
}
function sell(c: string, n: number) {
  code.value = c
  side.value = 'sell'
  qty.value = n
  document.getElementById('ticket')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
function reset() {
  if (!Number.isFinite(initial.value) || initial.value < 1000 || initial.value > 1e9) return
  if (confirm('清空全部模拟持仓和流水，并重置为 ' + cash(initial.value) + '？此操作无法撤销。')) {
    try {
      m.commit(createAccount(initial.value))
      message.value = '已重置模拟账户'
      error.value = ''
    } catch (e) {
      error.value = (e as Error).message
    }
  }
}
function download() {
  csv('青衡模拟流水', [
    [
      '下单时间',
      '行情日',
      '代码',
      '名称',
      '方向',
      '价格',
      '数量',
      '费用',
      '已实现盈亏',
      '余额',
      '净值',
      '备注',
    ],
    ...m.account.logs.map((v) => [
      new Date(v.time).toLocaleString('zh-CN'),
      v.date,
      v.code,
      v.name,
      v.side === 'buy' ? '买入' : '卖出',
      v.price,
      v.qty,
      v.fee,
      v.realized,
      v.cash,
      v.net,
      v.reason,
    ]),
  ])
}
</script>
<template>
  <section class="card stack">
    <div class="row space wrap">
      <h2 class="row"><Wallet :size="20" />虚拟账户</h2>
      <small>初始资金 {{ cash(m.account.start, 0) }} · 仅本浏览器可见</small>
    </div>
    <div class="stats big">
      <div>
        <small>总资产</small><b>{{ cash(net) }}</b>
      </div>
      <div>
        <small>可用现金</small><b>{{ cash(m.account.cash) }}</b>
      </div>
      <div>
        <small>累计收益</small
        ><b :class="tone(net - m.account.start)">{{ pct((net / m.account.start - 1) * 100) }}</b>
      </div>
      <div>
        <small>持仓占比 / 上限</small><b>{{ fmt((value / net) * 100, 1) }}% / {{ m.pref.max }}%</b>
      </div>
    </div>
    <div class="row space wrap">
      <small>累计费用 {{ cash(m.account.logs.reduce((sum, x) => sum + x.fee, 0)) }}</small
      ><small>累计已实现盈亏 {{ cash(m.account.logs.reduce((sum, x) => sum + x.realized, 0)) }}</small>
    </div>
    <details v-if="m.account.logs.length > 1">
      <summary>查看成交时净值</summary>
      <Chart :data="m.account.logs.map((x) => [x.date, x.net / m.account.start])" :digits="4" />
    </details>
  </section>
  <div class="tradegrid">
    <form id="ticket" class="card stack" @submit.prevent="submit">
      <h2>模拟交易</h2>
      <div class="seg wide">
        <button type="button" :class="{ selected: side === 'buy' }" @click="side = 'buy'">买入</button
        ><button type="button" :class="{ selected: side === 'sell' }" @click="side = 'sell'">
          卖出
        </button>
      </div>
      <label
        >交易标的<select v-model="code">
          <option v-for="p in m.prices" :value="p.code" :key="p.code">{{ p.code }}　{{ p.name }}</option>
        </select></label
      >
      <div class="row space" v-if="price">
        <b>{{ cash(price.close, price.fund ? 3 : 2) }}</b><small
          >{{ price.date }} {{ price.fallback ? '历史快照' : '参考价' }}</small
        >
      </div>
      <small
        >研究信号 · {{ signal?.name }} {{ signal?.status ?? '未取得' }}　{{
          m.strict ? '已限制买入' : '自由练习'
        }}</small
      ><label
        >数量（股 / 份）<input type="number" v-model.number="qty" min="100" step="100" required
      /></label>
      <label>交易理由<input v-model="why" placeholder="选填，例如按计划分批" maxlength="120" /></label>
      <div class="note" v-if="preview.entry">
        成交额 {{ cash(preview.entry.value) }}　费用 {{ cash(preview.entry.fee) }}<br />成交后仓位
        {{ fmt(preview.entry.weight) }}%
      </div>
      <div class="note warn" v-else>{{ preview.error }}</div>
      <button class="primary" :disabled="!preview.a">模拟{{ side === 'buy' ? '买入' : '卖出' }}</button>
      <div v-if="error || message" role="status" :class="error ? 'up' : 'down'">
        {{ error || message }}
      </div>
    </form>
    <div class="stack">
      <section class="card">
        <h2>当前持仓</h2>
        <div class="scroll" v-if="positions.length">
          <table>
            <thead>
              <tr>
                <th>证券</th>
                <th>数量</th>
                <th>成本价</th>
                <th>参考价</th>
                <th>浮动盈亏</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="h in positions" :key="h.code">
                <td>
                  {{ h.name }}<small>{{ h.code }}</small>
                </td>
                <td>{{ h.qty }}</td>
                <td>{{ fmt(h.basis / h.qty, 3) }}</td>
                <td>
                  {{ fmt(h.close, 3) }}<small>{{ h.date }} {{ h.fallback ? '快照' : '' }}</small>
                </td>
                <td :class="tone(h.qty * h.close - h.basis)">{{ cash(h.qty * h.close - h.basis) }}</td>
                <td><button @click="sell(h.code, h.qty)">卖出</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty">
          <Wallet :size="30" />
          <p>暂无持仓。选择标的，模拟第一笔买入。</p>
        </div>
      </section>
      <section class="card stack">
        <h2>交易规则</h2>
        <label class="row"
          ><input
            type="checkbox"
            :checked="m.strict"
            @change="m.restrict(!m.strict)"
          />只允许“建议买入”的标的买入</label
        ><small>至少 70 分且六项均通过。ETF 参照对应指数，卖出不受限制。关闭后可自由模拟。</small>
        <label class="row"
          ><input type="checkbox" :checked="m.t1" @change="m.lock(!m.t1)" />开启 T+1 练习限制</label
        >
        <small
          >同一行情日新买的份额开启后不可卖出。模拟按显示价格立即成交，休市也可练习。佣金 0.03%，每笔最低
          5 元，卖出股票另计 0.05%。未模拟真实撮合、分红、停牌、滑点或拆股。</small
        >
        <details>
          <summary>重置虚拟账户</summary>
          <form class="stack" @submit.prevent="reset">
            <label
              >初始资金（元）<input
                v-model.number="initial"
                type="number"
                min="1000"
                max="1000000000"
                required /></label
            ><button>清空并重置</button>
          </form>
        </details>
      </section>
    </div>
  </div>
  <section class="card">
    <div class="row space">
      <h2>交易流水</h2>
      <button :disabled="!m.account.logs.length" @click="download">
        <Download :size="16" />导出流水
      </button>
    </div>
    <div class="scroll" v-if="m.account.logs.length">
      <table>
        <thead>
          <tr>
            <th>行情日</th>
            <th>证券</th>
            <th>方向</th>
            <th>成交价</th>
            <th>数量</th>
            <th>费用</th>
            <th>已实现盈亏</th>
            <th>交易理由</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(x, i) in m.account.logs.slice().reverse()" :key="i">
            <td>
              {{ x.date }}<small>{{ new Date(x.time).toLocaleString('zh-CN') }}</small>
            </td>
            <td>{{ x.name }}</td>
            <td>{{ x.side === 'buy' ? '买入' : '卖出' }}</td>
            <td>{{ fmt(x.price, 3) }}</td>
            <td>{{ x.qty }}</td>
            <td>{{ cash(x.fee) }}</td>
            <td>{{ x.side === 'sell' ? cash(x.realized) : '—' }}</td>
            <td>{{ x.reason || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="empty">成交后会在这里记录流水。</p>
  </section>
</template>
