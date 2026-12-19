<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Landmark, ChartSpline, Download } from 'lucide-vue-next'
import { markets, monthly, move, policy, position, type Metal } from '@core/gold'
import { refs } from '@core/indicators'
import { age } from '@core/research'
import { fmt, pct, tone, csv } from '../format'
import GoldComparison from '../components/GoldComparison.vue'
import Chart from '../components/Chart.vue'
import { useStandard } from '../standard'
const std = useStandard()
onMounted(() => std.refreshGold())
const key = ref<Metal>('au'),
  month = ref(false),
  years = ref(1),
  days = ref(120)
const months: Record<number, number> = { 60: 12, 120: 24, 240: 36 }
const instruments: Metal[] = ['au', 'xau', 'etf']
const gold = computed(() => std.gold),
  market = computed(() => markets[key.value]),
  points = computed(() => gold.value.series[key.value])
const quote = computed(() => gold.value.quotes[key.value])
const stats = computed(() => position(points.value, years.value)),
  tech = computed(() => stats.value.technical)
const byMonth = computed(() => monthly(points.value))
const chart = computed(() =>
  month.value
    ? byMonth.value.slice(days.value === 60 ? -12 : days.value === 120 ? -24 : -36)
    : points.value.slice(-days.value),
)
const rows = computed(() => {
  const data = month.value ? byMonth.value : points.value
  return data
    .map(([date, v], i) => ({ date, v, delta: i ? (v / data[i - 1][1] - 1) * 100 : null }))
    .reverse()
})
const fed = computed(() => policy(gold.value.rates))
const macro = computed(() => {
  const r = gold.value.real,
    last = r.at(-1)!,
    bp = Math.round((last[1] - r.at(-21)![1]) * 100)
  return [
    {
      key: 'real',
      name: '美国 10 年期实际利率',
      value: fmt(last[1]) + '%',
      date: last[0],
      delta: (bp > 0 ? '+' : '') + bp + ' bp',
      effect:
        bp > 0
          ? '上升使持有黄金的机会成本提高。'
          : bp < 0
            ? '下降使持有黄金的机会成本降低。'
            : '近 20 个观测日变化很小。',
    },
    ...(['usd', 'cnh'] as const).map((k) => {
      const series = gold.value.series[k],
        change = move(series, 20)!
      return {
        key: k,
        name: markets[k].name,
        value: fmt(series.at(-1)![1], k === 'usd' ? 2 : 4),
        date: series.at(-1)![0],
        delta: pct(change),
        effect:
          Math.abs(change) < 0.001
            ? '相对稳定。'
            : k === 'usd'
              ? change > 0
                ? '美元走强，美元金价通常承压。'
                : '美元走弱，可能支持美元金价。'
              : change > 0
                ? '离岸人民币走弱，可能抬高人民币金价。'
                : '离岸人民币走强，可能抵消部分外盘涨幅。',
      }
    }),
  ]
})
const step = computed(() => {
  const d = fed.value.change
  return d == null ? '' : d === 0 ? '' : Math.abs(d) + ' 个基点'
})
const updated = computed(() => !gold.value.failed.includes(key.value) && age(stats.value.last) <= 7)
function download() {
  csv(market.value.label + '-' + (month.value ? '月线' : '日线'), [
    ['观测日', market.value.unit, '变化 %'],
    ...rows.value.map((x) => [x.date, x.v, x.delta]),
  ])
}
</script>
<template>
  <div class="goldPage stack">
    <div class="goldTabs">
      <button v-for="k in instruments" :key="k" :class="{ on: key === k }" @click="key = k">
        <span>{{ markets[k].name }}</span><b>{{
          fmt(gold.quotes[k]?.value ?? gold.series[k].at(-1)![1], markets[k].digits)
        }}</b>
        <small
          >{{ markets[k].unit }}
          {{ gold.failed.includes('tick-' + k) || !gold.quotes[k] ? '· 参考' : '' }}</small
        >
      </button>
    </div>
    <div class="overview">
      <section class="card stack goldChart">
        <div class="row space wrap">
          <h2>{{ market.label }}</h2>
          <div class="seg">
            <button @click="month = false" :class="{ selected: !month }">日线</button
            ><button @click="month = true" :class="{ selected: month }">月线</button>
          </div>
        </div>
        <div>
          <div class="row base wrap">
            <strong class="price">{{ fmt(quote?.value ?? stats.close, market.digits) }}</strong><span>{{
              market.unit
            }}</span>
            <b v-if="quote?.previous" :class="tone(quote.value - quote.previous)">{{
              pct((quote.value / quote.previous - 1) * 100)
            }}</b>
          </div>
          <small
            >北京时间 {{ quote?.time ?? stats.last }} ·
            {{ !quote || gold.failed.includes('tick-' + key) ? '历史参考' : '最近报价'
            }}{{ quote?.previous ? '，相对前收' : '' }} ·
            {{ quote?.source ?? (quote ? '东方财富' : (gold.barSources?.[key] ?? '东方财富')) }}</small
          >
        </div>
        <div class="row space wrap">
          <small
            >{{ month ? '每月最后可得价' : '已完成日线' }} · {{ stats.last }} ·
            {{ gold.barSources?.[key] ?? '东方财富' }}{{ updated ? '' : '快照' }}</small
          >
          <div class="seg">
            <button
              v-for="n in [60, 120, 240]"
              :key="n"
              @click="days = n"
              :class="{ selected: n === days }"
            >
              {{ month ? months[n] + '月' : n + '日' }}
            </button>
          </div>
        </div>
        <Chart :data="chart" :digits="market.digits" />
        <div class="stats">
          <div
            v-for="[label, n] in [
              ['收盘日涨跌', move(points, 1)],
              [stats.last.slice(0, 7) + ' 月涨跌', move(byMonth, 1)],
              ['近 3 个月', move(byMonth, 3)],
              ['近 12 个月', move(byMonth, 12)],
            ] as const"
            :key="label"
          >
            <small>{{ label }}</small><b :class="tone(n)">{{ pct(n) }}</b>
          </div>
        </div>
      </section>
      <section class="card stack goldRank">
        <div class="row space">
          <h2>价格位置</h2>
          <div class="seg">
            <button v-for="y in [1, 3]" :key="y" :class="{ selected: years === y }" @click="years = y">
              {{ y }}年
            </button>
          </div>
        </div>
        <div>
          <small>收盘价格分位</small><strong class="price">{{ fmt(stats.rank, 1) }}%</strong>
          <p>
            截至 {{ stats.last }}，近 {{ years }} 年有 {{ fmt(stats.rank, 1) }}% 的交易日收盘价不高于
            {{ fmt(stats.close, market.digits) }}。
          </p>
        </div>
        <div>
          <div class="track">
            <i :style="{ left: stats.range + '%' }" title="收盘价在区间最低价与最高价之间的位置" />
          </div>
          <div class="row space">
            <small>低 {{ fmt(stats.min, market.digits) }}</small
            ><small>高 {{ fmt(stats.max, market.digits) }}</small>
          </div>
        </div>
        <div>
          <div class="line">
            距区间高点<b>{{ pct(stats.highGap) }}</b>
          </div>
          <div class="line">
            200 日均线<b>{{ fmt(tech.sma200, market.digits) }}</b>
          </div>
          <div class="line">
            RSI 14<b>{{ fmt(tech.rsi, 1) }} · {{ tech.zone }}</b>
          </div>
          <div class="line">
            MACD<b>{{ tech.macd }}</b>
          </div>
        </div>
        <small
          >{{ stats.first }} 起共
          {{ stats.count }} 条日线。分位描述历史价格位置，不能判断内在价值。</small
        >
      </section>
    </div>
    <div v-if="!updated || gold.failed.includes('tick-' + key)" class="note warn">
      部分数据为历史参考，请核对报价时间与图表日期，稍后刷新。
    </div>
    <section class="card stack">
      <div class="row space wrap">
        <h2 class="row"><Landmark :size="19" />美联储与黄金</h2>
        <a :href="refs.fed" rel="noreferrer" target="_blank">核对议息日历</a>
      </div>
      <div class="stats goldStats">
        <div>
          <small>{{ fed.meeting }} 议息结果</small><b>{{ fed.label }} {{ step }}</b>
        </div>
        <div>
          <small>联邦基金目标区间</small><b>{{ fmt(fed.latest.low) }}% – {{ fmt(fed.latest.high) }}%</b>
        </div>
        <div>
          <small>有效联邦基金利率</small><b>{{ fmt(fed.latest.eff) }}%</b>
        </div>
        <div>
          <small>下次预定决议日</small><b>{{ fed.next ?? '待更新' }}</b>
        </div>
      </div>
      <div
        class="note"
        :class="{ warn: !fed.recent || gold.failed.includes('rates') || fed.change === null }"
      >
        {{
          gold.failed.includes('rates') || !fed.recent ? '历史利率参考，未核验最新决议。' : ''
        }}纽约联储数据截至 {{ fed.latest.date }}。{{
          fed.change === null
            ? '缺少可比较的会前和会后目标区间，请查看官方声明。'
            : fed.change === 0
              ? '目标区间维持不变。实际利率与汇率仍可能变化。'
              : fed.change > 0
                ? '加息可能抬高无息黄金的持有成本。市场预期、实际利率与避险需求可能改变结果。'
                : '降息可能降低持有黄金的机会成本，仍需结合实际利率与汇率。'
        }}
        <a
          v-if="fed.meeting === '2026-12-09'"
          href="https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm"
          target="_blank"
          rel="noreferrer"
          >查看本次声明</a
        >
      </div>
      <h3>影响因素 · 近 20 个观测日变化</h3>
      <div class="choices">
        <div class="factor" v-for="x in macro" :key="x.key">
          <small>{{ x.name }}</small>
          <div class="row space">
            <strong>{{ x.value }}</strong><span>{{ x.delta }}</span>
          </div>
          <p>{{ x.effect }}</p>
          <small
            >{{ x.date }}　{{
              gold.failed.includes(x.key) || age(x.date) > 7 ? '历史快照' : '已更新'
            }}</small
          >
        </div>
      </div>
      <small v-if="gold.failed.includes('real')"
        >美国财政部最新数据暂不可用，实际利率采用标注日期的快照，可点击下方来源核对。</small
      ><small
        >1 个基点等于 0.01
        个百分点。美联储政策方向按决议日与下一有效日的目标区间对比，数据可能延迟。未来日期按美东时间列示，不预测下一次决议。美元和离岸人民币采用各自收盘时点。</small
      >
    </section>
    <GoldComparison :gold="gold" />
    <section class="card stack">
      <div class="row space">
        <h2 class="row"><ChartSpline :size="19" />{{ month ? '月度' : '每日' }}数据</h2>
        <button @click="download"><Download :size="15" />导出数据</button>
      </div>
      <small
        >夜盘、盘中和跨时区的最新报价可能和收盘不同。日线只收录已完成的交易日，月线最后一项可能是未完月份。月度涨跌以相邻月末可得价为基准。</small
      >
      <div class="scroll goldTable">
        <table>
          <thead>
            <tr>
              <th>观测日</th>
              <th>{{ market.unit }}</th>
              <th>{{ month ? '月度' : '单日' }}涨跌</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.date">
              <td>{{ r.date }}</td>
              <td>{{ fmt(r.v, market.digits) }}</td>
              <td :class="tone(r.delta)">{{ pct(r.delta) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <section class="card stack prose">
      <div class="row space wrap">
        <h2>读懂三种金价</h2>
        <a :href="refs.sge" target="_blank" rel="noreferrer">核对上金所数据</a>
      </div>
      <p>
        国内现货显示上金所 Au99.99，按人民币每克报价。国际现货显示每金衡盎司美元价格。黄金 ETF
        是交易所基金的每份价格，可能有跟踪误差和折溢价。三者均不包含金店的工费或零售溢价。
      </p>
      <p>
        行情优先取东方财富。接口不可用时，国际报价可取 Gold API，黄金 ETF
        可取腾讯证券，本地服务可补取上金所收盘价。不同来源的时间和报价可能略有差异。黄金没有企业利润和股息，页面不套用股票综合分。利率、汇率、避险需求和资金流会同时影响价格，本页没有资金流或地缘风险的实时量化读数。
      </p>
      <div class="row wrap">
        <a
          v-for="[title, url] in [
            ['上金所', refs.sge],
            ['Gold API', 'https://gold-api.com/faqs'],
            ['腾讯证券', 'https://stock.qq.com/'],
            ['纽约联储', refs.ny],
            ['美国财政部', refs.real],
            ['世界黄金协会', refs.gold],
            [
              '华安基金',
              'https://www.huaan.com.cn/upload2010/2026/03/06/003018184_c304574a-d2b1-3dc4-b228-5395a8d0b389.pdf',
            ],
          ]"
          :key="title"
          :href="url"
          target="_blank"
          rel="noreferrer"
          >{{ title }}</a
        >
      </div>
    </section>
  </div>
</template>
<style scoped>
.goldTabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 15px;
}
.goldTabs button {
  display: grid;
  grid-template-columns: 1fr auto;
  justify-items: start;
  align-items: center;
  padding: 14px 20px;
  border-radius: 14px;
  gap: 1px 10px;
  color: #3f5055;
  font-weight: 500;
}
.goldTabs b {
  font-size: 1.38rem;
  grid-row: 1/3;
  grid-column: 2;
}
.goldTabs .on {
  color: #80551b;
  border-color: #c69744;
  background: #fffaf0;
  box-shadow: inset 0 0 0 1px #c69744;
}
.goldPage .chart {
  color: #bb862c;
  margin-top: 0;
}
.goldChart :deep(.plot) {
  height: 208px;
}
.goldRank p,
.factor p {
  font-size: 0.94rem;
  color: #50626a;
}
.track {
  height: 7px;
  background: linear-gradient(90deg, #c2ded6, #f9dfa4, #cc7f58);
  border-radius: 9px;
  margin: 9px 6px;
  position: relative;
}
.track i {
  position: absolute;
  top: -5px;
  transform: translateX(-50%);
  background: #784d13;
  border: 3px solid white;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  box-shadow: 0 1px 5px #14242055;
}
.factor {
  background: #f5f8f8;
  border-radius: 10px;
  padding: 16px;
  display: grid;
  gap: 10px;
}
.factor strong {
  font-size: 1.3rem;
}
.factor span {
  color: var(--muted);
}
.goldTable {
  max-height: 370px;
}
.goldTable th {
  position: sticky;
  top: 0;
}
.goldStats b {
  font-size: 1.02rem;
}
@media (max-width: 1100px) {
  .goldTabs button {
    display: flex;
    flex-direction: column;
    align-items: start;
    padding: 12px;
  }
  .goldTabs {
    gap: 8px;
  }
  .goldTabs b {
    font-size: 1.1rem;
  }
  .goldStats {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}
@media (max-width: 760px) {
  .goldTabs button {
    padding: 10px 5px;
    align-items: center;
  }
  .goldTabs small {
    white-space: normal;
    font-size: 0.79rem;
  }
  .goldTabs b {
    font-size: 1rem;
  }
  .goldChart :deep(.plot) {
    height: 160px;
  }
  .goldPage .choices {
    grid-template-columns: 1fr;
  }
  .goldTabs span {
    font-size: 0.84rem;
  }
  .goldTabs {
    gap: 6px;
  }
}
</style>
