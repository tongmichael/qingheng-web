<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, Star, Download, ChartCandlestick, ListFilter, X } from 'lucide-vue-next'
import { signals as labels } from '@core/research'
import ScoreHint from '../components/ScoreHint.vue'
import { useMarket, keyOf } from '../market'
import { fmt, pct, tone, badge, csv } from '../format'
import Chart from '../components/Chart.vue'
import Detail from '../components/Detail.vue'
const m = useMarket(),
  route = useRoute(),
  router = useRouter()
const q = ref(''),
  group = ref('全部'),
  signal = ref('全部信号'),
  sort = ref('默认排序'),
  period = ref(120),
  focus = ref('000300')
const code = computed(() => String(route.params.code || ''))
const picked = computed(() => m.list.find((x) => keyOf(x) === code.value))
const error = ref('')
watch(
  code,
  async (c) => {
    error.value = ''
    if (c && !picked.value) {
      if (c.startsWith('sz') && !m.pool.rows.some((o) => o.etf && 'sz' + o.code === c)) {
        error.value = '请直接输入该股的六位代码'
        return
      }
      try {
        await m.lookup(c)
      } catch {
        if (c === code.value) error.value = '没有取得完整数据，请检查 6 位 A 股代码、网络或估值样本。'
      }
    }
  },
  { immediate: true },
)
const indices = computed(() => m.list.filter((x) => x.etf))
const index = computed(() => indices.value.find((x) => x.code === focus.value)!)
const dual = computed(() => indices.value.find((o) => o.code === q.value.trim()))
const rows = computed(() => {
  const s = q.value.trim().toLowerCase()
  const a = m.list.filter(
    (o) =>
      (group.value === '全部' ||
        group.value === o.group ||
        (group.value === '自选' && m.stars.includes(keyOf(o)))) &&
      (signal.value === '全部信号' || signal.value === o.status) &&
      (o.code + o.name + o.etf).toLowerCase().includes(s),
  )
  if (sort.value === '综合分从高到低') a.sort((x, y) => y.points - x.points)
  if (sort.value === 'PE 分位从低到高') a.sort((x, y) => x.rank - y.rank)
  if (sort.value === '股息率从高到低') a.sort((x, y) => y.dy - x.dy)
  return a
})
function show(c: string) {
  router.push('/market/' + c)
}
function find() {
  const v = q.value.trim()
  if (dual.value) return m.notify('同码标的，请在搜索框下方选择指数或深市股票')
  if (/^\d{6}$/.test(v)) return show(m.list.find((x) => x.etf === v)?.code ?? v)
  if (rows.value.length && v) return show(keyOf(rows.value[0]))
  m.notify('请输入池内名称或 6 位 A 股代码')
}
function download() {
  csv('青衡研究池-' + m.latest, [
    ['名称', '代码', '日期', '价格', 'PE', 'PE分位%', '股息率%', '评分', '状态', '快照'],
    ...rows.value.map((x) => [
      x.name,
      x.code,
      x.date,
      x.close,
      x.pe,
      x.rank,
      x.dy,
      x.points,
      x.status,
      x.fallback ? '是' : '否',
    ]),
  ])
}
function filterSignal(s: string) {
  clear()
  signal.value = s
}
function filterGroup(g: string) {
  group.value = g
  if (signal.value === '建议买入' || g === '全部') signal.value = '全部信号'
}
function clear() {
  q.value = ''
  group.value = '全部'
  signal.value = '全部信号'
}
</script>
<template>
  <section class="overview">
    <div class="card">
      <div class="row space">
        <select aria-label="查看指数" class="bare" v-model="focus">
          <option v-for="o in indices" :key="keyOf(o)" :value="o.code">{{ o.name }}</option>
        </select>
        <div class="seg">
          <button
            v-for="n in [60, 120, 240]"
            :key="n"
            :class="{ selected: n === period }"
            @click="period = n"
          >
            {{ n }}日
          </button>
        </div>
      </div>
      <div class="row base">
        <button class="plain price" @click="show(index.code)">{{ fmt(index.close) }}</button><b
          :class="tone(index.quote?.change)"
          >{{ pct(index.quote?.change) }}</b
        ><small>{{ index.date }} {{ index.fallback ? '快照' : index.quote?.time }}</small>
      </div>
      <Chart :data="index.series.slice(-period)" />
      <div class="stats">
        <div>
          <small>市盈率 PE {{ index.peDate !== index.date ? index.peDate.slice(5) : '' }}</small
          ><b>{{ fmt(index.pe) }}</b>
        </div>
        <div>
          <small>PE 分位</small><b>{{ fmt(index.rank, 1) }}%</b>
        </div>
        <div>
          <small>股息率</small><b>{{ fmt(index.dy) }}%</b>
        </div>
        <div>
          <small>240 日回撤</small><b>{{ fmt(index.dd, 1) }}%</b>
        </div>
      </div>
    </div>
    <div class="card summary">
      <div class="row space">
        <h2>研究信号</h2>
        <RouterLink to="/rules">评分规则</RouterLink>
      </div>
      <small>共 {{ m.list.length }} 个标的 · 按综合条件筛选</small>
      <div class="distribution">
        <i
          v-for="s in labels"
          :key="s"
          :class="badge(s)"
          :style="{ flexGrow: m.list.filter((x) => x.status === s).length }"
        />
      </div>
      <button
        class="plain count"
        v-for="s in labels"
        :key="s"
        @click="filterSignal(s)"
        :class="{ chosen: signal === s }"
      >
        <i :class="badge(s)" />{{ s }}<strong>{{ m.list.filter((x) => x.status === s).length }}</strong>
      </button>
      <small class="tip">点击信号查看标的，点按分数了解原因。</small>
    </div>
  </section>
  <section class="card pool">
    <div class="row space wrap heading">
      <h2 class="row">
        <ChartCandlestick :size="20" />标的研究 <small>{{ rows.length }}</small>
      </h2>
      <form class="row" @submit.prevent="find">
        <label class="search"
          ><Search :size="17" /><input
            v-model="q"
            placeholder="名称、股票或 ETF 代码"
            aria-label="搜索标的"
            maxlength="24" /><button
            type="button"
            class="plain"
            aria-label="清空搜索"
            v-if="q"
            @click="q = ''"
          >
            <X :size="16" /></button></label
        ><button class="primary">查询</button>
      </form>
    </div>
    <div v-if="dual" class="row wrap dual">
      同码请选择 <button @click="show(dual.code)">{{ dual.name }} 指数</button
      ><button @click="show('sz' + dual.code)">深市 {{ dual.code }} 股票</button>
    </div>
    <div class="row space wrap filters">
      <div class="tabs">
        <button
          class="buyTab"
          :class="{ selected: signal === '建议买入' }"
          @click="filterSignal('建议买入')"
        >
          建议买入 {{ m.list.filter((x) => x.status === '建议买入').length }}</button
        ><button
          v-for="g in [
            '全部',
            '自选',
            '宽基',
            '红利',
            '银行',
            '央企',
            '科技',
            ...(m.list.some((x) => x.group === '个股') ? ['个股'] : []),
          ]"
          :key="g"
          :class="{ selected: group === g && signal !== '建议买入' }"
          @click="filterGroup(g)"
        >
          {{ g }}
        </button>
      </div>
      <div class="row wrap">
        <select v-model="signal" aria-label="筛选信号">
          <option v-for="s in ['全部信号', ...labels]" :key="s">{{ s }}</option>
        </select>
        <select v-model="sort" aria-label="排序">
          <option
            v-for="s in ['默认排序', '综合分从高到低', 'PE 分位从低到高', '股息率从高到低']"
            :key="s"
          >
            {{ s }}
          </option>
        </select>
        <button
          class="icon"
          title="导出研究池"
          aria-label="导出研究池"
          :disabled="!rows.length"
          @click="download"
        >
          <Download :size="16" />
        </button>
      </div>
    </div>
    <div class="hintline">
      <span><b>建议买入 ≥ 70 分</b>　还需六项全过、财报与数据有效。仅作分批研究参考。</span
      ><small>悬停或点按分数查看原因</small>
    </div>
    <div class="scroll">
      <table class="research">
        <thead>
          <tr>
            <th>标的 / 代码</th>
            <th><ScoreHint /></th>
            <th>研究信号</th>
            <th>最新价</th>
            <th>涨跌幅</th>
            <th>近 60 日</th>
            <th>市盈率</th>
            <th>PE 分位</th>
            <th>股息率</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in rows" :key="keyOf(o)" @click="show(keyOf(o))">
            <td>
              <div class="row">
                <button
                  class="plain star"
                  :aria-label="(m.stars.includes(keyOf(o)) ? '移出自选' : '加入自选') + o.name"
                  @click.stop="m.toggle(keyOf(o))"
                >
                  <Star :size="17" :class="{ gold: m.stars.includes(keyOf(o)) }" /></button
                ><button class="plain name" @click.stop="show(keyOf(o))">
                  {{ o.name }}<small>{{ o.code }}　{{ o.group }}</small>
                </button>
              </div>
            </td>
            <td><ScoreHint :item="o" /></td>
            <td>
              <span class="tag" :class="badge(o.status)">{{ o.status }}</span>
            </td>
            <td>
              {{ fmt(o.close)
              }}<small v-if="o.fallback || o.date !== m.latest"
                >{{ o.date.slice(5) }} {{ o.fallback ? '快照' : '' }}</small
              >
            </td>
            <td :class="tone(o.quote?.change)">{{ pct(o.quote?.change) }}</td>
            <td>
              <Chart :data="o.series.slice(-60)" small :class="tone(o.close - o.series.at(-60)![1])" />
            </td>
            <td>
              {{ fmt(o.pe) }}<small v-if="o.peDate !== o.date">{{ o.peDate.slice(5) }} 估值</small>
            </td>
            <td>
              {{ fmt(o.rank, 1) }}%
              <div class="bar tiny">
                <i :style="{ width: o.rank + '%' }" :class="{ hot: o.rank >= m.pref.high }" />
              </div>
            </td>
            <td>{{ fmt(o.dy) }}%</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="empty" v-if="!rows.length">
      <ListFilter :size="24" />
      <p>
        {{
          /^\d{6}$/.test(q)
            ? '点击查询可尝试读取池外个股。'
            : signal === '建议买入'
              ? '当前没有符合全部条件的标的，无需为凑数降低标准。'
              : group === '自选'
                ? '点击标的左侧的星号，加入自选。'
                : '当前条件下没有匹配标的。'
        }}
      </p>
      <button @click="clear">清除筛选</button>
    </div>
    <p class="footnote">
      {{ m.report }} <span v-if="m.failed.length">· 未能载入 {{ m.failed.join('、') }}</span
      ><br />刷新会核对所有标的报价、估值和财报，历史回测样本独立维护。选择名称查看估值、风险与财报。输入池外股票的六位代码后点击查询。指数与
      ETF 分开计价。
    </p>
  </section>
  <Detail v-if="code" :key="code" :item="picked" :error="error" @close="router.replace('/market')" />
</template>
