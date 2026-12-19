<script setup lang="ts">
import { ref, computed, shallowRef, onMounted } from 'vue'
import { Download } from 'lucide-vue-next'
import { simulate } from '@core/backtest'
import type { ReturnRow, Point, Settings } from '@core/types'
import { history } from '../market'
import { cash, pct, fmt, csv } from '../format'
import Chart from '../components/Chart.vue'
const { settings } = defineProps<{ settings: Settings }>()
const loading = ref(false)
const data = shallowRef<ReturnRow[]>([]),
  fail = ref(false)
async function load() {
  loading.value = true
  fail.value = false
  try {
    data.value = await history()
    if (!end.value) end.value = +data.value.at(-1)![0].slice(0, 4)
  } catch {
    fail.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)
const years = computed(() =>
    Array.from(
      { length: Number(data.value.at(-1)?.[0].slice(0, 4) ?? 2026) - 2014 },
      (_, i) => 2015 + i,
    ),
  ),
  start = ref(2015),
  end = ref(0),
  asset = ref<1 | 2>(1),
  weight = computed(() => settings.max),
  defense = ref('fixed'),
  fee = ref(0.03),
  selected = ref(0),
  draw = ref(false)
const names = computed(() => ['一次建仓', '分 ' + settings.batch + ' 个月建仓', '200 日趋势'])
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
      defense.value === 'bond' ? 'bond' : settings.benchmark,
      fee.value / 100,
      settings.batch,
    ),
  )
})
const rolling = computed(() => {
  if (!runs.value.length) return null
  const dates = new Set(data.value.map((x) => x[0].slice(0, 7)))
  const values: number[] = []
  let over = 0
  for (const date of dates) {
    const y = Number(date.slice(0, 4)),
      month = Number(date.slice(5))
    const stop = String(y + 3) + date.slice(4)
    if (y < start.value || stop > String(end.value + 1) + '-01' || !dates.has(stop)) continue
    const result = simulate(
      data.value,
      y,
      end.value,
      weight.value / 100,
      (['hold', 'dca', 'trend'] as const)[selected.value],
      asset.value,
      defense.value === 'bond' ? 'bond' : settings.benchmark,
      fee.value / 100,
      settings.batch,
      month,
      stop,
    )
    if (-result.dd * 100 > settings.limit) over++
    values.push(result.cagr)
  }
  if (!values.length) return null
  values.sort((a, b) => a - b)
  const n = values.length
  return {
    n,
    worst: values[0],
    med: (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2,
    over,
  }
})
const current = computed(() => runs.value[selected.value])
const series = computed<Point[]>(() =>
  current.value.path.map((x) => [x[0], draw.value ? x[2] * 100 : x[1]]),
)
function download() {
  csv('青衡回测-' + start.value + '-' + end.value, [
    ['日期', ...names.value],
    ...current.value.path.map(([d], i) => [d, ...runs.value.map((r) => r.path[i][1])]),
  ])
}
</script>
<template>
  <section class="card stack">
    <div class="row space wrap">
      <h2>回测条件</h2>
      <button @click="load" :disabled="loading">{{ loading ? '更新中…' : '更新历史数据' }}</button>
    </div>
    <div class="fields">
      <label
        >权益资产<select aria-label="权益资产" v-model="asset">
          <option :value="1">沪深 300 ETF · 510300</option>
          <option :value="2">红利 ETF · 510880</option>
        </select></label
      >
      <label
        >防守资产<select aria-label="防守资产" v-model="defense">
          <option value="fixed">固定年化 {{ settings.benchmark }}%</option>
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
      <label
        >目标权益仓位 (%)<input type="number" :value="weight" readonly title="与上方权益上限联动"
      /></label>
      <label>单边费率 (%)<input type="number" step=".01" min="0" max="5" v-model.number="fee" /></label>
    </div>
    <small
      >2014 年用于计算均线，样本截至 {{ data.at(-1)?.[0] ?? '读取中' }}。{{
        data.at(-1)?.[0] === '2026-12-16' ? '当前为内置样本。' : '仅追加三只 ETF 都有完整数据的日期。'
      }}末年仅计算已覆盖部分。点击策略卡查看净值和回撤。</small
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
        <span class="tag" :class="-100 * r.dd > settings.limit ? 'hot' : 'good'">{{
          -100 * r.dd > settings.limit ? '回撤超限' : '样本内未超限'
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
          <small>期末资产</small><b>{{ cash(current.nav * settings.amount, 0) }}</b>
        </div>
        <div>
          <small>交易次数</small><b>{{ current.trades }}</b>
        </div>
      </div>
      <small
        >最大回撤区间 {{ current.fall.join(' 至 ') || '无' }}。规划本金
        {{ cash(settings.amount, 0) }}，每满一年恢复目标权重。趋势策略根据上月末收盘与 200
        日均线，在下个交易日收盘调整。分批策略从既有本金逐月调整至目标比例。历史回测未使用当前估值筛选结果。</small
      >
    </section>
    <section class="card stack">
      <h2>换个时间开始会怎样？</h2>
      <small
        >在所选区间逐月开始，用同样的仓位和策略持有 36 个完整自然月。窗口相互重叠，结果仅为历史观察。{{
          settings.batch > 36 ? '本次分批计划超过 36 个月，部分仓位尚未投入。' : ''
        }}</small
      >
      <div class="stats" v-if="rolling">
        <div>
          <small>有效起点</small><b>{{ rolling.n }} 个</b>
        </div>
        <div>
          <small>最差年化收益</small><b>{{ pct(rolling.worst * 100) }}</b>
        </div>
        <div>
          <small>年化收益中位数</small><b>{{ pct(rolling.med * 100) }}</b>
        </div>
        <div>
          <small>回撤超过 {{ settings.limit }}%</small><b>{{ rolling.over }} 次</b>
        </div>
      </div>
      <small v-else>完整样本不足三年，请扩大回测区间。</small>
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
              <td>{{ year }}{{ year === years.at(-1) ? '（截至样本日）' : '' }}</td>
              <td v-for="(r, j) in runs" :key="j">{{ pct(100 * r.years[i][1]) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </template>
</template>
