<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { X, Link2, Plus, Trash2 } from 'lucide-vue-next'
import { type Analysis } from '@core/research'
import { isIndex } from '@core/types'
import { fmt, pct, tone, badge } from '../format'
import { useStandard, indices } from '../standard'
import { consUrl } from '../../../../packages/market/members'
import { useMarket, keyOf } from '../market'
import Chart from './Chart.vue'
const { item: o, error } = defineProps<{ item?: Analysis; error: string }>()
const emit = defineEmits(['close', 'pool'])
const std = useStandard()
const m = useMarket(),
  tab = ref('概览'),
  panel = ref<HTMLDialogElement>(),
  share = ref('')
onMounted(() => panel.value?.showModal())
onBeforeUnmount(() => panel.value?.close())
async function copy() {
  const url = location.origin + location.pathname + '#/market/' + (o ? keyOf(o) : '')
  try {
    await navigator.clipboard.writeText(url)
    share.value = '已复制研究链接，仅包含证券代码。'
  } catch {
    share.value = url
  }
}
const yi = (x: number | null) => (x == null ? '—' : fmt(x / 1e8))
</script>
<template>
  <dialog ref="panel" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <section class="detail stack">
      <div class="row space">
        <h2>
          {{ o?.name ?? '单股研究' }} <small>{{ o?.code }}</small>
        </h2>
        <button class="icon" aria-label="关闭详情" @click="emit('close')"><X :size="20" /></button>
      </div>
      <template v-if="o">
        <div class="row base wrap">
          <strong class="price">{{ fmt(o.close) }}</strong><b :class="tone(o.quote?.change)">{{
            pct(o.quote?.change)
          }}</b
          ><span class="tag" :class="badge(o.status)">{{ o.status }}</span>
          <span>综合分 {{ fmt(o.points, 1) }}</span>
        </div>
        <small
          >{{ o.sector || o.group }}　报价 {{ o.date }} {{ o.quote?.time }}　{{
            o.etf ? '对应 ETF ' + o.etf : ''
          }}</small
        >
        <div
          class="note"
          :class="{ warn: o.rating.status === 'conflict' || o.rating.status === 'unavailable' }"
        >
          <b>{{ o.rating.asOf }} · {{ o.published ? '收盘存档' : '统一估值' }}</b
          >　
          <template v-if="o.rating.reference"
            >收盘 {{ fmt(o.rating.close) }} 元，基准价 {{ fmt(o.rating.reference.base) }} 元，溢价率
            {{ pct(o.rating.premiumPct, 1) }}。</template
          >
          <template v-else-if="o.rating.status === 'conflict'"
            >历史估值 {{ fmt(o.rating.history?.score, 1) }} 分，基本面
            {{ fmt(o.rating.fundamental?.score, 1) }} 分。分歧较大，暂停合成。</template
          >
          <template v-else>{{
            isIndex(o) ? '指数不适用个股盈利模型，可核对估值与波动。' : o.rating.reasons.at(-1)
          }}</template>
          <small v-if="o.priceStale || o.date !== o.rating.asOf"
            >报价与收盘评级分别标注日期。{{ o.priceStale ? '报价为历史参考。' : '' }}</small
          >
        </div>
        <div class="tabs">
          <button
            v-for="t in ['概览', '估值', '多策略', '风险', '财报']"
            :key="t"
            :class="{ selected: t === tab }"
            @click="tab = t"
          >
            {{ t }}
          </button>
        </div>
        <template v-if="tab === '概览'">
          <Chart :data="o.series.slice(-240)" :digits="2" />
          <div class="stats">
            <div>
              <small>PE</small><b>{{ fmt(o.pe) }}</b>
            </div>
            <div>
              <small>PB</small><b>{{ fmt(o.pb) }}</b>
            </div>
            <div>
              <small>股息率</small><b>{{ fmt(o.dy) }}%</b>
            </div>
            <div>
              <small>PE 分位</small><b>{{ fmt(o.rank, 1) }}%</b>
            </div>
          </div>
          <small>PE {{ o.peDate }}　PB {{ o.pbDate || o.ref }}　股息 {{ o.ref }}</small>
          <template v-if="o">
            <h3>公开技术指标</h3>
            <div class="metrics">
              <div
                v-for="[k, v] in [
                  ['50 日均线', fmt(o.tech.sma50)],
                  ['200 日均线', fmt(o.tech.sma200)],
                  ['MACD 快线', fmt(o.tech.dif, 3)],
                  ['信号线', fmt(o.tech.dea, 3)],
                ]"
                :key="k"
              >
                <small>{{ k }}</small><b>{{ v }}</b>
              </div>
            </div>
            <small>位置采用近 241 条未复权收盘价。分红、拆股和盘中价格都会影响短期信号。</small>
            <template v-if="!isIndex(o)"
              ><h3>中证指数官方样本</h3>
              <div>
                <div v-for="(s, i) in indices" :key="s.code" class="line">
                  <a :href="consUrl(s.code)" rel="noreferrer" target="_blank"
                    >{{ s.name
                    }}<small>{{ std.books[i].date }} {{ std.books[i].fallback ? '快照' : '' }}</small></a
                  >
                  <b :class="{ down: std.books[i].members.includes(o.code) }">{{
                    std.books[i].members.includes(o.code) ? '入选' : '未入选'
                  }}</b>
                </div>
              </div>
              <small
                >名单按表中日期核对。样本可能在定期调仓时变化，入选只说明属于该指数。</small
              ></template
            ></template
          >
        </template>
        <template v-if="tab === '估值'">
          <section v-if="!isIndex(o)" class="stack">
            <div class="row space wrap">
              <h3>综合分依据 · {{ o.rating.tag }}</h3>
              <small>{{ o.rating.version }} · {{ o.rating.asOf }}</small>
            </div>
            <div v-if="o.rating.history || o.rating.fundamental" class="scroll">
              <table>
                <thead>
                  <tr>
                    <th>方法</th>
                    <th>分数</th>
                    <th>低情景</th>
                    <th>基准价</th>
                    <th>高情景</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="item in [
                      { title: '历史 PE', v: o.rating.history?.prices, s: o.rating.history?.score },
                      {
                        title: o.rating.fundamental?.method === 'bankPB' ? '银行 PB' : '两阶段盈利',
                        v: o.rating.fundamental?.prices,
                        s: o.rating.fundamental?.score,
                      },
                      { title: '合成估值', v: o.rating.reference, s: o.points },
                    ].filter((x) => x.v)"
                    :key="item.title"
                  >
                    <td>{{ item.title }}</td>
                    <td>{{ fmt(item.s, 1) }}</td>
                    <td>{{ fmt(item.v?.low) }}</td>
                    <td>
                      <b>{{ fmt(item.v?.base) }}</b>
                    </td>
                    <td>{{ fmt(item.v?.high) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <small v-if="o.rating.history"
              >历史 PE 按月取样，{{ o.rating.history.start }} 至
              {{ o.rating.history.end }}。情景价格单位为元。</small
            >
            <p v-for="text in o.rating.reasons" :key="text">{{ text }}</p>
            <small v-if="o.rating.fundamental"
              >最新报告 {{ o.rating.fundamental.latest }}，公告于
              {{ o.rating.fundamental.disclosed }}。模型 ROE {{ o.rating.fundamental.roePct }}%，增长率
              {{ o.rating.fundamental.growthPct }}%，稳态增速
              {{ o.rating.fundamental.terminalGrowthPct }}%。</small
            >
            <small v-for="text in o.rating.warnings" :key="text" class="note warn">{{ text }}</small>
            <RouterLink to="/rules">查看算法、假设与限制</RouterLink>
          </section>
          <h3>日样本 PE · {{ o.days }} 个正值样本</h3>
          <small>{{ o.pes[0][0] }} 至 {{ o.peDate }}，曲线为抽样展示</small>
          <Chart
            :data="o.pes.filter((x) => x[1] != null && x[1] > 0).map((x) => [x[0], x[1]!])"
            :digits="1"
          />
          <div class="stats">
            <div v-for="(v, i) in [o.p20, o.p50, o.p80]" :key="i">
              <small>{{ [20, 50, 80][i] }}% 分位</small><b>{{ fmt(v) }}</b>
            </div>
          </div>
          <div class="note">
            假设盈利不变，PE 回落到历史 20% 分位对应约 {{ fmt((o.close * o.p20) / o.pe) }}
            {{ isIndex(o) ? '点' : '元' }}。若价格不变、盈利下降 20%，PE 将升至
            {{ fmt(o.pe / 0.8) }} 倍。以下情景假设每股盈利和分红不变，仅作换算。
          </div>
          <div class="scroll">
            <table>
              <thead>
                <tr>
                  <th>价格变化</th>
                  <th>价格 / 点位</th>
                  <th>PE</th>
                  <th>股息率</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="n in [-20, -10, 0, 10, 20]" :key="n">
                  <td>{{ n }}%</td>
                  <td>{{ fmt(o.close * (1 + n / 100)) }}</td>
                  <td>{{ fmt(o.pe * (1 + n / 100)) }}</td>
                  <td>{{ fmt(o.dy / (1 + n / 100)) }}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
        <template v-if="tab === '多策略'">
          <template v-if="o"
            ><h3>从四个角度看 {{ o.name }}</h3>
            <div class="note">
              趋势 · {{ o.tech.trend }}，50 日均线{{ o.tech.sma50 >= o.ma ? '不低于' : '低于' }}200
              日均线。
            </div>
            <p>
              动量 · RSI 为 {{ fmt(o.tech.rsi, 1) }}，{{ o.tech.zone }}。MACD 为
              {{ o.tech.macd }}，只在交叉当天标示金叉或死叉。
            </p>
            <p>
              估值 · 在 {{ o.days }} 个正市盈率样本中，{{ fmt(o.rank, 1) }}% 的交易日 PE
              不高于本次估值。股息率为 {{ fmt(o.dy) }}%。
            </p>
            <p>风险 · 近 240 日最大回撤 {{ fmt(o.dd) }}%，历史年化波动率 {{ fmt(o.vol) }}%。</p>
            <RouterLink to="/rules">查看原始方法和计算口径</RouterLink></template
          >
        </template>
        <template v-if="tab === '风险'">
          <div class="metrics">
            <div
              v-for="[k, v] in [
                ['年化波动率', fmt(o.vol) + '%'],
                ['240 日回撤', fmt(o.dd) + '%'],
                ['200 日均线', fmt(o.ma)],
                ['相对均线', pct((o.close / o.ma - 1) * 100)],
                ['最高', fmt(o.quote?.top)],
                ['最低', fmt(o.quote?.bottom)],
                ['换手率', isIndex(o) || o.quote?.turn == null ? '—' : fmt(o.quote.turn) + '%'],
                ['总市值（亿元）', fmt(o.quote?.cap)],
                ['成交量（手）', fmt(o.quote?.volume, 0)],
                ['年初至今', pct(o.ytd)],
              ]"
              :key="k"
            >
              <small>{{ k }}</small><b>{{ v }}</b>
            </div>
          </div>
          <div>
            <div v-for="n in [5, 20, 60, 120, 240]" :key="n" class="line">
              近 {{ n }} 个交易日 <b>{{ pct((o.close / o.series.at(-n - 1)![1] - 1) * 100) }}</b>
            </div>
          </div>
          <div class="note">
            使用未复权收盘价，分红和拆股等会影响测算。{{
              isIndex(o)
                ? '请另查成分股集中度和 ETF 跟踪误差。'
                : o.group === '银行'
                  ? '银行还需查看净息差、拨备和不良贷款。'
                  : '请核对公司盈利质量和负债变化。'
            }}
          </div>
        </template>
        <template v-if="tab === '财报'">
          <template v-if="o.reports?.length">
            <div v-for="a in o.reports.slice(0, 1)" :key="a.date" class="stack">
              <small>报告期 {{ a.date }}　公告 {{ a.notice }}　累计口径</small>
              <div class="metrics">
                <div
                  v-for="[k, v] in [
                    ['营收（亿）', yi(a.revenue)],
                    ['归母利润（亿）', yi(a.profit)],
                    ['营收同比', pct(a.sales)],
                    ['利润同比', pct(a.growth)],
                    ['加权 ROE (%)', fmt(a.roe)],
                    ['每股收益', fmt(a.eps)],
                    ['每股经营现金流', fmt(a.cash)],
                    ['毛利率 (%)', fmt(a.margin)],
                  ]"
                  :key="k"
                >
                  <small>{{ k }}</small><b>{{ v }}</b>
                </div>
              </div>
              <h3>同报告期对比</h3>
              <div class="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>期间</th>
                      <th>营收 / 亿</th>
                      <th>利润 / 亿</th>
                      <th>ROE %</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="v in o.reports.filter((x) => x.date.slice(5) === a.date.slice(5))"
                      :key="v.date"
                    >
                      <td>{{ v.date }}</td>
                      <td>{{ yi(v.revenue) }}</td>
                      <td>{{ yi(v.profit) }}</td>
                      <td>{{ fmt(v.roe) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div></template
          >
          <p v-else>
            {{ isIndex(o) ? '指数没有单一公司的财报，请核对成分股。' : '暂未取得报告。' }}
          </p>
        </template>
        <a
          :href="
            isIndex(o)
              ? 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=' + o.code
              : 'https://data.eastmoney.com/gzfx/detail/' + o.code + '.html'
          "
          rel="noreferrer"
          target="_blank"
          >核对原始数据</a
        >
        <small v-if="share" class="note">{{ share }}</small>
        <div class="row actions wrap">
          <button
            v-if="!m.contains(keyOf(o))"
            class="primary"
            @click="emit('pool', keyOf(o), o.name, false)"
          >
            <Plus :size="16" />加入标的
          </button>
          <button v-else @click="emit('pool', keyOf(o), o.name, true)">
            <Trash2 :size="16" />移除标的</button
          ><button @click="copy"><Link2 :size="16" />分享</button
          ><RouterLink
            class="button"
            :class="{ primary: m.contains(keyOf(o)) }"
            :to="'/paper/' + (o.etf || o.code)"
            >模拟交易</RouterLink
          >
        </div>
      </template>
      <p v-else>{{ error || '正在读取行情和财报…' }}</p>
    </section>
  </dialog>
</template>
