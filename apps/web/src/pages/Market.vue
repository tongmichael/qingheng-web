<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Trash2, Search, Star, Download, ChartCandlestick, ListFilter, X } from 'lucide-vue-next'
import { useStandard, indices as official } from '../standard'
import { MODEL } from '@core/valuation'
import { isIndex } from '@core/types'
import { signals as labels } from '@core/research'
import ScoreHint from '../components/ScoreHint.vue'
import { useMarket, keyOf } from '../market'
import { fmt, pct, tone, badge, csv } from '../format'
import Chart from '../components/Chart.vue'
import Detail from '../components/Detail.vue'
const std = useStandard()
const member = ref('')
const m = useMarket(),
  route = useRoute(),
  router = useRouter()
const q = ref(''),
  group = ref('全部'),
  signal = ref('全部信号'),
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
      (signal.value === '全部信号' || signal.value === o.status) &&
      (o.code + o.name + o.etf).toLowerCase().includes(s),
  )
  if (sort.value === '默认排序') {
    const order = { rated: 0, conflict: 1, unavailable: 2, unsupported: 3 }
    a.sort((x, y) => order[x.rating.status] - order[y.rating.status])
  }
  if (sort.value === 'RSI 从低到高') a.sort((x, y) => (x.tech.rsi ?? 101) - (y.tech.rsi ?? 101))
  if (sort.value === '综合分从高到低') a.sort((x, y) => (y.points ?? -1) - (x.points ?? -1))
  if (sort.value === 'PE 分位从低到高') a.sort((x, y) => x.rank - y.rank)
  if (sort.value === '成交量从高到低')
    a.sort((x, y) => (y.quote?.volume ?? -1) - (x.quote?.volume ?? -1))
  if (sort.value === '总市值从高到低') a.sort((x, y) => (y.quote?.cap ?? -1) - (x.quote?.cap ?? -1))
  if (sort.value === '年初至今从高到低') a.sort((x, y) => (y.ytd ?? -Infinity) - (x.ytd ?? -Infinity))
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
      '研究信号',
      '估值交易日',
      '模型版本',
      '收盘评级来源',
      '参考价',
      '溢价率%',
      '历史估值分',
      '基本面分',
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
      x.status,
      x.rating.asOf,
      x.rating.version,
      x.published ? '收盘存档' : '行情计算',
      x.rating.reference?.base,
      x.rating.premiumPct,
      x.rating.history?.score,
      x.rating.fundamental?.score,
      x.rating.reasons.join('。'),
      x.tech.rsi,
      x.tech.macd,
      x.ma,
      std.membership(x).join('、'),
      x.fallback ? '是' : '否',
    ]),
  ])
}
function filterSignal(s: string) {
  const reset = signal.value === s
  clear()
  if (!reset) signal.value = s
}
function filterGroup(g: string) {
  group.value = g
  if (g === '全部') signal.value = '全部信号'
}
function clear() {
  member.value = ''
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
          <option value="sh000001">上证指数</option>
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
        <strong class="price" v-if="focus === 'sh000001'">{{ fmt(index.close) }}</strong>
        <button v-else class="plain price" @click="show(index.code)">{{ fmt(index.close) }}</button><b
          :class="tone(index.quote?.change)"
          >{{ pct(index.quote?.change) }}</b
        ><small>{{ index.date }} {{ index.fallback ? '快照' : index.quote?.time }}</small>
      </div>
      <Chart :data="index.series.slice(-period)" />
      <div v-if="!('rank' in index)" class="stats">
        <div>
          <small>开盘点位</small><b>{{ fmt(index.quote.open) }}</b>
        </div>
        <div>
          <small>最高点位</small><b>{{ fmt(index.quote.top) }}</b>
        </div>
        <div>
          <small>最低点位</small><b>{{ fmt(index.quote.bottom) }}</b>
        </div>
        <div>
          <small>市盈率 PE</small><b>{{ fmt(index.quote.pe) }}</b>
        </div>
      </div>
      <div v-else class="stats">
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
        <RouterLink to="/rules">方法说明</RouterLink>
      </div>
      <div class="row space ratingDay">
        <small>{{ m.ratingDay }} · {{ m.archiveMode ? '收盘存档' : '收盘估值' }}</small
        ><small>{{ m.list.filter((x) => x.points !== null).length }} 只已评分</small>
      </div>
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
      <small class="tip">个人偏好不改变评级。点击信号筛选。</small>
    </div>
  </section>
  <section class="card pool">
    <div class="row space wrap heading">
      <h2 class="row">
        <ChartCandlestick :size="20" />标的池 <small>{{ rows.length }}</small>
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
          :class="{ selected: group === g && signal === '全部信号' }"
          @click="filterGroup(g)"
        >
          {{ g }}
        </button>
      </div>
      <div class="row wrap">
        <select v-model="member" aria-label="官方成分筛选">
          <option value="">全部成分</option>
          <option v-for="s in official" :key="s.code" :value="s.code">{{ s.name }}</option>
        </select>
        <select v-model="signal" aria-label="筛选信号">
          <option v-for="s in ['全部信号', ...labels]" :key="s">{{ s }}</option>
        </select>
        <select v-model="sort" aria-label="排序">
          <option
            v-for="s in [
              '默认排序',
              '综合分从高到低',
              'RSI 从低到高',
              'PE 分位从低到高',
              '股息率从高到低',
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
    <div class="hintline">
      <span :title="MODEL"
        ><b>综合分 50 表示价格等于参考价</b
        >　分数越高，相对价格越低。分歧时保留两项分数。悬停或点按查看依据。</span
      ><small>{{
        std.bookBusy
          ? '核对名单中'
          : (std.books.some((b) => b.fallback) ? '含名单快照' : '中证名单') +
            ' · ' +
            std.books.map((b) => b.date).sort()[0]
      }}</small>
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
            <th title="相对上年最后收盘价的未复权涨跌幅">年初至今</th>
            <th title="当日累计成交量，按手计">成交量</th>
            <th title="股票总市值或指数成分总市值">总市值</th>
            <th>近 60 日</th>
            <th>市盈率</th>
            <th>日样本 PE 分位</th>
            <th>股息率</th>
            <th title="相对强弱指数，采用 Wilder 14 期平滑">RSI 14</th>
            <th>MACD</th>
            <th>200 日线</th>
            <th>中证样本</th>
            <th>操作</th>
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
            <td :class="tone(o.ytd)">{{ pct(o.ytd) }}</td>
            <td :title="o.quote?.volume == null ? '暂无数据' : fmt(o.quote.volume, 0) + ' 手'">
              {{ units(o.quote?.volume, '手') }}
            </td>
            <td :title="o.quote?.cap == null ? '暂无数据' : fmt(o.quote.cap) + ' 亿元'">
              {{ units(o.quote?.cap, '亿') }}
            </td>
            <td>
              <Chart :data="o.series.slice(-60)" small :class="tone(o.close - o.series.at(-60)![1])" />
            </td>
            <td>
              {{ fmt(o.pe) }}<small v-if="o.peDate !== o.date">{{ o.peDate.slice(5) }} 估值</small>
            </td>
            <td>
              {{ fmt(o.rank, 1) }}%
              <div class="bar tiny">
                <i :style="{ width: o.rank + '%' }" />
              </div>
            </td>
            <td>{{ fmt(o.dy) }}%</td>
            <td>
              {{ fmt(o.tech.rsi, 1) }}<small>{{ o.tech.zone }}</small>
            </td>
            <td>{{ o.tech.macd }}</td>
            <td>
              {{ fmt(o.ma) }}<small>{{ o.close >= o.ma ? '线上' : '线下' }}</small>
            </td>
            <td>
              <small style="white-space: normal; min-width: 92px; max-width: 145px">{{
                std.membership(o).join(' · ') || (isIndex(o) ? '指数' : '—')
              }}</small>
            </td>
            <td>
              <button
                class="plain remove"
                :aria-label="'移除标的' + o.name"
                title="移除标的"
                @click.stop="changePool(keyOf(o), o.name, true)"
              >
                <Trash2 :size="16" />移除
              </button>
            </td>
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
      成交量按手计，总市值按人民币计，指数采用成分合计口径。年初至今按上年最后收盘价计算，不含分红。<br />
      {{ m.report }} <span v-if="m.failed.length">· 未能载入 {{ m.failed.join('、') }}</span
      ><br />刷新会核对所有标的报价、估值和财报，历史回测样本独立维护。选择名称查看估值、风险与财报。输入池外股票的六位代码后点击查询。指数与
      ETF 分开计价。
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
