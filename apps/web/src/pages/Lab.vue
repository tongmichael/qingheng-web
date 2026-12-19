<script setup lang="ts">
import { ref, computed, shallowRef, onMounted } from 'vue'
import { Download } from 'lucide-vue-next'
import { simulate } from '@core/backtest'
import type { ReturnRow, Point } from '@core/types'
import { history, useMarket } from '../market'
import { cash, pct, fmt, csv } from '../format'
import Chart from '../components/Chart.vue'
const m = useMarket(),
  data = shallowRef<ReturnRow[]>([]),
  fail = ref(false)
async function load() {
  fail.value = false
  try {
    data.value = await history()
  } catch {
    fail.value = true
  }
}
onMounted(load)
const years = Array.from({ length: 12 }, (_, i) => 2015 + i),
  start = ref(2015),
  end = ref(2026),
  asset = ref<1 | 2>(1),
  weight = ref(m.pref.max),
  defense = ref('fixed'),
  fee = ref(0.03),
  selected = ref(0),
  draw = ref(false)
const names = ['一次建仓', '分 12 个月建仓', '200 日趋势']
const runs = computed(() => {
  if (
    !data.value.length ||
    start.value > end.value ||
    !Number.isFinite(weight.value) ||
    weight.value < 0 ||
    weight.value > 100 ||
    !Number.isFinite(fee.value) ||
    fee.value < 0 ||
    fee.value > 5
  )
    return []
  return (['hold', 'dca', 'trend'] as const).map((mode) =>
    simulate(
      data.value,
      start.value,
      end.value,
      weight.value / 100,
      mode,
      asset.value,
      defense.value === 'bond' ? 'bond' : m.pref.benchmark,
      fee.value / 100,
    ),
  )
})
const current = computed(() => runs.value[selected.value])
const series = computed<Point[]>(() =>
  current.value.path.map((x) => [x[0], draw.value ? x[2] * 100 : x[1]]),
)
function download() {
  csv('青衡回测-' + start.value + '-' + end.value, [
    ['日期', ...names],
    ...current.value.path.map(([d], i) => [d, ...runs.value.map((r) => r.path[i][1])]),
  ])
}
</script>
<template>
  <section class="card stack">
    <h2>回测条件</h2>
    <div class="fields">
      <label
        >权益资产<select aria-label="权益资产" v-model="asset">
          <option :value="1">沪深 300 ETF · 510300</option>
          <option :value="2">红利 ETF · 510880</option>
        </select></label
      >
      <label
        >防守资产<select aria-label="防守资产" v-model="defense">
          <option value="fixed">固定年化 {{ m.pref.benchmark }}%</option>
          <option value="bond">国债 ETF · 511010</option>
        </select></label
      >
      <label
        >起始年份<select v-model="start">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select></label
      >
      <label
        >截止年份<select v-model="end">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select></label
      >
      <label>目标权益仓位 (%)<input type="number" min="0" max="100" v-model.number="weight" /></label>
      <label>单边费率 (%)<input type="number" step=".01" min="0" max="5" v-model.number="fee" /></label>
    </div>
    <small
      >2014 年用于计算均线，样本截至 2026-12-16。末年仅计算已覆盖部分。点击策略卡查看净值和回撤。</small
    >
  </section>
  <div class="card" v-if="fail">未能加载样本。<button @click="load">重新加载</button></div>
  <div class="card" v-else-if="!runs.length">
    {{ data.length ? '请检查起止年份、0–100% 仓位及 0–5% 费率。' : '正在加载历史样本…' }}
  </div>
  <template v-else>
    <section class="choices">
      <button
        v-for="(r, i) in runs"
        :key="i"
        class="card stack choice"
        :class="{ chosen: selected === i }"
        @click="selected = i"
      >
        <h3>{{ names[i] }}</h3>
        <div class="row space">
          <small>年化收益</small><b>{{ pct(100 * r.cagr) }}</b>
        </div>
        <div class="row space">
          <small>最大回撤</small><b>{{ pct(100 * r.dd) }}</b>
        </div>
        <span class="tag" :class="-100 * r.dd > m.pref.limit ? 'hot' : 'good'">{{
          -100 * r.dd > m.pref.limit ? '回撤超限' : '样本内未超限'
        }}</span>
      </button>
    </section>
    <section class="card stack">
      <div class="row space wrap">
        <h2>{{ names[selected] }}</h2>
        <div class="seg">
          <button @click="draw = false" :class="{ selected: !draw }">组合净值</button
          ><button @click="draw = true" :class="{ selected: draw }">历史回撤</button>
        </div>
      </div>
      <Chart :data="series" :digits="draw ? 1 : 3" :unit="draw ? '%' : ''" />
      <div class="stats">
        <div>
          <small>期末净值</small><b>{{ fmt(current.nav, 4) }}</b>
        </div>
        <div>
          <small>期末资产</small><b>{{ cash(current.nav * m.pref.amount, 0) }}</b>
        </div>
        <div>
          <small>交易次数</small><b>{{ current.trades }}</b>
        </div>
      </div>
      <small
        >最大回撤区间 {{ current.fall.join(' 至 ') || '无' }}。规划本金
        {{ cash(m.pref.amount, 0) }}，年初再平衡。趋势策略根据上月末收盘与 200
        日均线，在下个交易日收盘调整。分批策略从既有本金逐月调整至目标比例。历史回测未使用当前估值筛选结果。</small
      >
    </section>
    <section class="card">
      <div class="row space">
        <h2>年度收益</h2>
        <button @click="download"><Download :size="16" />导出净值</button>
      </div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>年份</th>
              <th v-for="n in names" :key="n">{{ n }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="([year], i) in current.years" :key="year">
              <td>{{ year }}{{ year === 2026 ? '（部分）' : '' }}</td>
              <td v-for="(r, j) in runs" :key="j">{{ pct(100 * r.years[i][1]) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </template>
</template>
