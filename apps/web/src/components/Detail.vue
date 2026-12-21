<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { X, Link2, Plus, Trash2 } from 'lucide-vue-next'
import { type Analysis } from '@core/research'
import { isIndex } from '@core/types'
import { fmt, pct, percent, tone, badge } from '../format'
import { useStandard, indices } from '../standard'
import { consUrl } from '../../../../packages/market/members'
import { useMarket, keyOf } from '../market'
import Chart from './Chart.vue'
import { qualityScope } from '@core/security-review'
import { techProfile } from '@core/tech-dcf'
import TechnologyReview from './TechnologyReview.vue'
import RatingSteps from './RatingSteps.vue'
const { item: o, error } = defineProps<{ item?: Analysis; error: string }>()
const emit = defineEmits(['close', 'pool'])
const std = useStandard()
const m = useMarket(),
  tab = ref('概览'),
  period = ref(240),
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
          ><span v-if="!isIndex(o)" class="row"
            ><small>{{ o.published ? '当前估值（存档）' : '当前估值' }}</small
            ><span class="tag" :class="badge(o.status)">{{ o.status }}</span></span
          >
          <span v-if="!isIndex(o)">综合分 {{ fmt(o.points) }}</span>
        </div>
        <small
          >{{ o.sector || o.group }}　报价 {{ o.date }} {{ o.quote?.time }}　{{
            o.etf ? '对应 ETF ' + o.etf : ''
          }}</small
        >
        <div class="oneLine">
          <b>一句话评估</b>
          <p>{{ o.summary }}</p>
        </div>
        <div v-if="!isIndex(o)" class="adviceDetail">
          <div class="row">
            <b>买入建议</b><span class="buyAdvice" :class="o.advice.tone">{{ o.advice.label }}</span
            ><small>仅按收盘估值初筛</small>
          </div>
          <p>{{ o.advice.reason }}</p>
        </div>
        <div class="note" :class="{ warn: o.rating.status !== 'ok' && !isIndex(o) }">
          <b>{{ o.rating.asOf }} · {{ o.published ? '收盘存档' : '统一估值' }}</b
          >　
          <template v-if="o.rating.reference"
            >收盘 {{ fmt(o.rating.close) }} 元，基准价 {{ fmt(o.rating.reference) }} 元，溢价率
            {{ pct(o.rating.premiumPct) }}。</template
          >
          <template v-else>{{ o.rating.notes.at(-1) }}</template>
          <small v-if="!isIndex(o)"
            >数据核验 · {{ o.labels.condition
            }}<template v-if="o.rating.status === 'limited'"
              >　{{ o.labels.notes.join('。') }}</template
            ></small
          >
          <button
            v-if="
              !isIndex(o) && qualityScope(o.rating.source?.sector || o.sector || '') && tab !== '估值'
            "
            class="plain"
            @click="tab = '估值'"
          >
            {{
              techProfile(o.rating.source?.sector || o.sector || '')
                ? '查看增长测算 →'
                : '查看企业质量 →'
            }}
          </button>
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
          <div class="row space">
            <h3>价格走势</h3>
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
          <Chart :data="o.series.slice(-period)" :digits="2" />
          <div class="stats">
            <div>
              <small>PE</small><b>{{ fmt(o.pe) }}</b>
            </div>
            <div>
              <small>PB</small><b>{{ fmt(o.pb) }}</b>
            </div>
            <div>
              <small>股息率</small><b>{{ percent(o.dy) }}</b>
            </div>
            <div>
              <small>PE 分位</small><b>{{ percent(o.rank, 1) }}</b>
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
                  ['RSI 14', fmt(o.tech.rsi, 1)],
                  ['相对 200 日线', o.close >= o.ma ? '线上' : '线下'],
                  ['MACD 快线', fmt(o.tech.dif, 3)],
                  ['信号线', fmt(o.tech.dea, 3)],
                  ['MACD', o.tech.macd],
                  ['动量', o.tech.zone],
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
          <template v-if="!isIndex(o)">
            <TechnologyReview
              v-if="qualityScope(o.rating.source?.sector || o.sector || '') === 'corporate'"
              :rating="o.rating"
            />
            <section class="stack bankQuality" v-if="o.rating.industry === '银行'">
              <h3>银行质量 · 同期变化</h3>
              <template v-if="o.rating.bank">
                <small>{{ o.rating.bank.period }} 对比 {{ o.rating.bank.prior }} · 单位为百分点</small>
                <div v-for="(change, i) in o.rating.bank.changes" :key="i" class="line">
                  <span>{{ ['不良贷款率', '拨备覆盖率', '核心一级资本充足率', '净息差'][i] }}</span>
                  <b>{{
                    change == null
                      ? '缺数据'
                      : (change > 0 ? '+' : '') +
                        fmt(change) +
                        ' · ' +
                        (change === 0 ? '持平' : change * (i === 0 ? -1 : 1) > 0 ? '改善' : '走弱')
                  }}</b>
                </div>
                <small>不良贷款率下降为改善，其余三项上升为改善。已计入银行参考价，不重复加分。</small>
              </template>
              <small v-else>同期银行财报不足，暂不判断。银行沿用专属指标。</small>
            </section>
            <RatingSteps :rating="o.rating" />
            <RouterLink to="/rules">查看行业权重、公式和历史检验</RouterLink></template
          >
          <h3>日样本 PE · {{ o.days }} 个正值样本</h3>
          <template v-if="o.pe != null && o.pe > 0 && o.p20 != null && o.rank != null"
            ><small>{{ o.pes[0][0] }} 至 {{ o.peDate }}，曲线为抽样展示</small>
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
                    <td>{{ o.dy == null ? '—' : percent(o.dy / (1 + n / 100)) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <p v-else class="note">
            当前市盈率缺失、非正或正值样本不足 120 天，暂不展示 PE
            分位和价格试算。行业评分会单独检查其他指标。
          </p>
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
            <p v-if="o.rank != null">
              估值 · 在 {{ o.days }} 个正市盈率样本中，{{ percent(o.rank, 1) }} 的交易日 PE
              不高于本次估值。股息率为 {{ percent(o.dy) }}。
            </p>
            <p v-else>估值 · {{ o.status }}。PE 分位暂不可用，详见「估值」。</p>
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

<style scoped>
.oneLine {
  padding: 13px 16px;
  border-radius: 11px;
  background: #e7f5f1;
  color: #164c46;
  line-height: 1.65;
}
.oneLine b {
  font-size: 0.81rem;
  color: #06665a;
}
.oneLine p {
  margin-top: 3px;
  font-size: 1rem;
  overflow-wrap: anywhere;
}
</style>
