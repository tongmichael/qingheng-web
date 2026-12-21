<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { ElTable, ElTableColumn as BaseColumn } from 'element-plus/es/components/table/index'
import 'element-plus/es/components/table/style/css'
import type { Analysis } from '@core/research'
import { useRoute, useRouter } from 'vue-router'
import { Trash2, Search, Star, Download, ChartCandlestick, ListFilter, X } from 'lucide-vue-next'
import { useStandard, indices as official } from '../standard'
import { isIndex } from '@core/types'
import ScoreHint from '../components/ScoreHint.vue'
import { useMarket, keyOf } from '../market'
import { fmt, pct, tone, csv, badge } from '../format'
import Chart from '../components/Chart.vue'
import AddStock from '../components/AddStock.vue'
import Detail from '../components/Detail.vue'
const ElTableColumn = BaseColumn<Analysis>
const std = useStandard()
const width = ref(window.innerWidth),
  height = ref(window.innerHeight)
const small = computed(() => width.value < 600)
const symbolWidth = computed(() => (small.value ? (width.value < 365 ? 104 : 119) : 166))
const actionWidth = computed(() => (small.value ? 46 : 80))
const grid = ref<HTMLElement>()
const gridWidth = ref(0)
watch(grid, (el, _, onCleanup) => {
  if (!el) return
  const observe = new ResizeObserver(([entry]) => {
    gridWidth.value = Math.floor(entry.contentRect.width)
  })
  observe.observe(el)
  onCleanup(() => observe.disconnect())
})
// 手机首屏按整列分配余宽，防止右侧操作栏盖住涨跌幅或半个标题。
const columns = computed(() => {
  if (!small.value) return [94, 88, 98, 104, 108, 98, 112, 112]
  const sizes = [76, 68, 76, 92, 86, 80, 96, 96]
  let free = gridWidth.value - symbolWidth.value - actionWidth.value
  let count = 0
  while (count < sizes.length && free >= sizes[count]) free -= sizes[count++]
  for (let i = 0; i < count; i++) {
    const extra = Math.floor(free / (count - i))
    sizes[i] += extra
    free -= extra
  }
  return sizes
})
function screenSize() {
  width.value = window.innerWidth
  height.value = window.innerHeight
}
onMounted(() => window.addEventListener('resize', screenSize))
onBeforeUnmount(() => window.removeEventListener('resize', screenSize))
function openRow(o: Analysis) {
  show(keyOf(o))
}
const member = ref('')
const m = useMarket(),
  route = useRoute(),
  router = useRouter()
const q = ref(''),
  group = ref('全部'),
  sort = ref('默认排序'),
  period = ref(120),
  focus = ref('sh000001')
const code = computed(() => String(route.params.code || ''))
const picked = computed(() => m.inventory.find((x) => keyOf(x) === code.value))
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
const indices = computed(() => m.inventory.filter((x) => x.etf))
const index = computed(() => indices.value.find((x) => x.code === focus.value) ?? m.pool.benchmark)
function changePool(key: string, name: string, remove: boolean) {
  if (remove) {
    if (!confirm('从标的池移除 ' + name + '？模拟持仓和流水会保留。')) return
    m.remove(key, name)
  } else {
    m.add(key)
    clear()
    m.notify('已加入标的池 · ' + name)
  }
  if (code.value) router.replace('/market')
}
const dual = computed(() => indices.value.find((o) => o.code === q.value.trim()))
const rows = computed(() => {
  const s = q.value.trim().toLowerCase()
  const a = m.list.filter(
    (o) =>
      (group.value === '全部' ||
        group.value === o.group ||
        (group.value === '自选' && m.stars.includes(keyOf(o)))) &&
      (!member.value ||
        (!isIndex(o) && std.books.some((b) => b.id === member.value && b.members.includes(o.code)))) &&
      (o.code + o.name + o.etf).toLowerCase().includes(s),
  )
  if (sort.value === '默认排序') a.sort((x, y) => Number(isIndex(x)) - Number(isIndex(y)))
  if (sort.value === '涨跌幅从高到低')
    a.sort((x, y) => (y.quote?.change ?? -Infinity) - (x.quote?.change ?? -Infinity))
  if (sort.value === '综合分从高到低') a.sort((x, y) => (y.points ?? -1) - (x.points ?? -1))
  if (sort.value === '成交量从高到低')
    a.sort((x, y) => (y.quote?.volume ?? -1) - (x.quote?.volume ?? -1))
  if (sort.value === '总市值从高到低') a.sort((x, y) => (y.quote?.cap ?? -1) - (x.quote?.cap ?? -1))
  if (sort.value === '年初至今从高到低') a.sort((x, y) => (y.ytd ?? -Infinity) - (x.ytd ?? -Infinity))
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
function units(n: number | null | undefined, unit: string) {
  if (n == null || n < 0) return '—'
  if (unit === '手' && n >= 1e8) return fmt(n / 1e8) + '亿手'
  return n >= 10000 ? fmt(n / 10000) + '万' + unit : fmt(n, unit === '手' ? 0 : 2) + unit
}
function download() {
  csv('青衡研究池-' + m.latest, [
    [
      '名称',
      '代码',
      '日期',
      '价格',
      '成交量（手）',
      '总市值（亿元）',
      '年初至今（%）',
      'PE',
      'PE分位%',
      '股息率%',
      '综合分',
      '买入建议',
      '建议依据',
      m.archiveMode ? '当前估值（存档）' : '当前估值',
      '数据核验',
      '标签版本',
      '估值交易日',
      '模型版本',
      '收盘评级来源',
      '参考价',
      '溢价率%',
      '估值行业',
      '收盘价（估值日）',
      '有效指标与权重',
      '银行修正（%）',
      '评级说明',
      'RSI(14)',
      'MACD',
      '200 日均线',
      '指数样本',
      '快照',
    ],
    ...rows.value.map((x) => [
      x.name,
      x.code,
      x.date,
      x.close,
      x.quote?.volume,
      x.quote?.cap,
      x.ytd,
      x.pe,
      x.rank,
      x.dy,
      x.points,
      x.advice.label,
      x.advice.reason,
      x.labels.price,
      isIndex(x) ? '暂不适用' : x.labels.condition,
      isIndex(x) ? '' : x.labels.version,
      x.rating.asOf,
      x.rating.version,
      x.published ? '收盘存档' : '行情计算',
      x.rating.reference,
      x.rating.premiumPct,
      x.rating.industry,
      x.rating.close,
      x.rating.parts.map((v) => v.metric + ' ' + v.weight + '%').join('、'),
      x.rating.bank?.adjustmentPct,
      x.rating.notes.join('。'),
      x.tech.rsi,
      x.tech.macd,
      x.ma,
      std.membership(x).join('、'),
      x.fallback ? '是' : '否',
    ]),
  ])
}
function clear() {
  member.value = ''
  q.value = ''
  group.value = '全部'
}
</script>
<template>
  <AddStock @added="(key, name) => changePool(key, name, false)" @open="show" />
  <section class="card indexPanel">
    <div class="indexIntro">
      <select aria-label="查看指数" class="bare" v-model="focus">
        <option value="sh000001">上证指数</option>
        <option v-for="o in indices" :key="keyOf(o)" :value="o.code">{{ o.name }}</option>
      </select>
      <div class="row base">
        <strong class="price" v-if="focus === 'sh000001'">{{ fmt(index.close) }}</strong>
        <button v-else class="plain price" @click="show(index.code)">{{ fmt(index.close) }}</button>
        <b :class="tone(index.quote?.change)">{{ pct(index.quote?.change) }}</b>
      </div>
      <small>{{ index.date }} {{ index.fallback ? '快照' : index.quote?.time }}</small>
      <div class="stats">
        <div>
          <small>今开</small><b>{{ fmt(index.quote?.open) }}</b>
        </div>
        <div>
          <small>最高</small><b>{{ fmt(index.quote?.top) }}</b>
        </div>
        <div>
          <small>最低</small><b>{{ fmt(index.quote?.bottom) }}</b>
        </div>
      </div>
    </div>
    <div class="indexGraph">
      <div class="row space">
        <small>指数走势</small>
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
      <Chart :data="index.series.slice(-period)" />
    </div>
  </section>
  <section class="card pool">
    <div class="row space wrap heading">
      <h2 class="row"><ChartCandlestick :size="20" />标的池</h2>
      <form class="row" @submit.prevent="find">
        <label class="search"
          ><Search :size="17" /><input
            v-model="q"
            placeholder="筛选池内标的或 ETF"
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
          v-for="g in [
            '全部',
            '自选',
            ...['宽基', '红利'].filter((g) => m.list.some((o) => o.group === g) || group === g),
            '银行',
            '央企',
            '科技',
            ...(m.list.some((x) => x.group === '个股') ? ['个股'] : []),
          ]"
          :key="g"
          :class="{ selected: group === g }"
          @click="group = g"
        >
          {{ g }}
        </button>
      </div>
      <div class="row wrap">
        <select v-model="member" aria-label="官方成分筛选">
          <option value="">全部成分</option>
          <option v-for="s in official" :key="s.code" :value="s.code">{{ s.name }}</option>
        </select>
        <select v-model="sort" aria-label="排序">
          <option
            v-for="s in [
              '默认排序',
              '综合分从高到低',
              '涨跌幅从高到低',
              '成交量从高到低',
              '总市值从高到低',
              '年初至今从高到低',
            ]"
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
    <div v-if="rows.length" ref="grid" class="poolGrid">
      <ElTable
        class="research"
        :data="rows"
        :row-key="keyOf"
        :max-height="Math.min(650, Math.max(250, Math.floor(height * 0.67)))"
        scrollbar-always-on
        :scrollbar-tabindex="0"
        @row-click="openRow"
        aria-label="标的行情"
      >
        <ElTableColumn label="标的 / 代码" fixed="left" :width="symbolWidth" align="left">
          <template #default="{ row: o }"
            ><div class="row symbol">
              <button
                class="plain star"
                :aria-label="(m.stars.includes(keyOf(o)) ? '移出自选' : '加入自选') + o.name"
                @click.stop="m.toggle(keyOf(o))"
              >
                <Star :size="small ? 15 : 17" :class="{ gold: m.stars.includes(keyOf(o)) }" />
              </button>
              <button class="plain name" @click.stop="show(keyOf(o))">
                {{ o.name }}<small>{{ o.code }}{{ small ? '' : '　' + o.group }}</small>
              </button>
            </div></template
          >
        </ElTableColumn>
        <ElTableColumn label="最新价" align="right" :min-width="columns[0]"
          ><template #default="{ row: o }"
            >{{ fmt(o.close)
            }}<small v-if="o.fallback || o.date !== m.latest"
              >{{ o.date.slice(5) }} {{ o.fallback ? '快照' : '' }}</small
            ></template
          ></ElTableColumn
        >
        <ElTableColumn label="涨跌幅" :min-width="columns[1]" align="right"
          ><template #default="{ row: o }"
            ><span :class="tone(o.quote?.change)">{{ pct(o.quote?.change) }}</span></template
          ></ElTableColumn
        >
        <ElTableColumn label="综合分" :min-width="columns[2]" align="right">
          <template #header><ScoreHint /></template>
          <template #default="{ row: o }"
            ><b class="scoreValue">{{ fmt(o.points) }}</b></template
          >
        </ElTableColumn>
        <ElTableColumn label="当前估值" :min-width="columns[3]" align="center">
          <template #default="{ row: o }"
            ><span
              v-if="!isIndex(o)"
              class="tag"
              :class="badge(o.status)"
              :title="o.rating.asOf + ' · ' + o.labels.condition + ' · ' + pct(o.rating.premiumPct)"
              >{{ o.status }}</span
            ><span v-else>—</span></template
          >
        </ElTableColumn>
        <ElTableColumn label="买入建议" :min-width="columns[4]" align="center">
          <template #default="{ row: o }">
            <button
              class="plain buyAdvice"
              :class="o.advice.tone"
              :aria-label="o.name + '买入建议，' + o.advice.label"
              :title="o.advice.reason"
              @click.stop="openRow(o)"
            >
              {{ o.advice.label }}
            </button>
          </template>
        </ElTableColumn>
        <ElTableColumn label="年初至今" :min-width="columns[5]" align="right"
          ><template #default="{ row: o }"
            ><span :class="tone(o.ytd)">{{ pct(o.ytd) }}</span></template
          ></ElTableColumn
        >
        <ElTableColumn label="成交量" :min-width="columns[6]" align="right"
          ><template #default="{ row: o }"
            ><span :title="o.quote?.volume == null ? '暂无数据' : fmt(o.quote.volume, 0) + ' 手'">{{
              units(o.quote?.volume, '手')
            }}</span></template
          ></ElTableColumn
        >
        <ElTableColumn label="总市值" :min-width="columns[7]" align="right"
          ><template #default="{ row: o }"
            ><span :title="o.quote?.cap == null ? '暂无数据' : fmt(o.quote.cap) + ' 亿元'">{{
              units(o.quote?.cap, '亿')
            }}</span></template
          ></ElTableColumn
        >
        <ElTableColumn label="操作" fixed="right" :width="actionWidth" align="center"
          ><template #default="{ row: o }">
            <button
              class="plain remove"
              :aria-label="'移除标的' + o.name"
              title="移除标的"
              @click.stop="changePool(keyOf(o), o.name, true)"
            >
              <Trash2 :size="16" /><span v-if="!small">移除</span>
            </button>
          </template></ElTableColumn
        >
      </ElTable>
      <div class="row space poolSummary">
        <span>共 {{ rows.length }} 个标的</span>
        <span>{{ m.archiveMode ? '收盘存档' : '估值日' }} {{ m.ratingDay }}</span>
      </div>
    </div>
    <div class="empty" v-if="!rows.length">
      <ListFilter :size="24" />
      <p>
        {{
          /^\d{6}$/.test(q)
            ? '点击查询可尝试读取池外个股。'
            : group === '自选'
              ? '点击标的左侧的星号，加入自选。'
              : '当前条件下没有匹配标的。'
        }}
      </p>
      <button @click="clear">清除筛选</button>
    </div>
    <details v-if="m.removed.length" class="restores">
      <summary>已移除 {{ m.removed.length }} 个标的 · 点击恢复</summary>
      <div class="row wrap">
        <button v-for="r in m.removed" :key="r.key" @click="m.restore(r.key)">恢复{{ r.name }}</button>
      </div>
    </details>
    <p class="footnote">
      标的池、自选和模拟记录仅保存在当前浏览器，换浏览器或设备不会自动同步。<br />
      {{ m.report }} <span v-if="m.failed.length">· 未能载入 {{ m.failed.join('、') }}</span>
    </p>
  </section>
  <Detail
    v-if="code"
    :key="code"
    :item="picked"
    :error="error"
    @pool="changePool"
    @close="router.replace('/market')"
  />
</template>
