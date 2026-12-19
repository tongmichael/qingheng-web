<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { X, Link2, Plus, Trash2 } from 'lucide-vue-next'
import { factorNames, quality, type Analysis } from '@core/research'
import { isIndex } from '@core/types'
import { fmt, pct, tone, badge } from '../format'
import { useMarket, keyOf } from '../market'
import Chart from './Chart.vue'
const { item: o, error } = defineProps<{ item?: Analysis; error: string }>()
const emit = defineEmits(['close', 'pool'])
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
          ><span class="tag" :class="badge(o.status)">{{ o.status }}</span
          ><span>综合 {{ o.points }} 分</span>
        </div>
        <small
          >{{ o.sector || o.group }}　报价 {{ o.date }} {{ o.quote?.time }}　{{
            o.etf ? '对应 ETF ' + o.etf : ''
          }}</small
        >
        <div v-if="o.stale || o.deterioration || o.date !== o.peDate" class="note warn">
          {{ o.fallback ? '当前是历史快照。' : ''
          }}{{ o.stale ? '行情、估值或财报缺失或过期，暂停候选。' : ''
          }}{{ o.deterioration ? '利润非正、同比缺失或降幅超过 20%。' : ''
          }}{{ o.date !== o.peDate ? '请留意价格与估值的日期差异。' : '' }}
        </div>
        <div class="note">{{ o.reason }}。模型信号仅供研究，分数不能保证收益。</div>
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
          <h3>候选条件 · {{ o.checks.filter((x) => x[1]).length }} / 6 通过</h3>
          <div>
            <div class="line" v-for="([title, ok], i) in o.checks" :key="title">
              <span>{{ title }}</span><b :class="ok ? 'down' : 'amber'"
                >{{
                  [
                    fmt(o.rank, 1) + '%',
                    fmt(o.dy) + '%',
                    fmt(o.vol, 1) + '%',
                    fmt(-o.dd, 1) + '%',
                    fmt(o.ma),
                    o.points,
                  ][i]
                }}　{{ ok ? '通过' : '未过' }}</b
              >
            </div>
          </div>
        </template>
        <template v-if="tab === '估值'">
          <h3>历史 PE · {{ o.days }} 个正值样本</h3>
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
          <div v-for="model in o.models" :key="model.name">
            <div class="row space">
              <b>{{ model.name }}</b><b>{{ model.score }} 分</b>
            </div>
            <div class="bar"><i :style="{ width: model.score + '%' }" /></div>
            <small>{{
              model.weights
                .map((v, i) => (v ? factorNames[i] + ' ' + v + '%' : ''))
                .filter(Boolean)
                .join('　')
            }}</small>
          </div>
          <h3>原始因子分</h3>
          <div class="stats">
            <div v-for="(x, i) in o.factors" :key="i">
              <small>{{ factorNames[i] }}</small><b>{{ fmt(x, 1) }}</b>
            </div>
          </div>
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
              <h3>财务观察分 {{ quality(o) ?? '—' }} / 100</h3>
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
            {{ isIndex(o) ? '指数没有单一公司的财报，请核对成分股。' : '暂未取得报告，暂停财务评分。' }}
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
