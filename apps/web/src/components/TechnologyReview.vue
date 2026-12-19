<script lang="ts">
import {
  fetchTechnologyInputs,
  reviewTechnology,
  type TechnologyInputs,
} from '../../../../packages/market/technology'
import { standalone } from '../market'
const cache = new Map<string, { at: number; value: Promise<TechnologyInputs> }>()
async function requestInputs(code: string, day: string) {
  const query = new URLSearchParams({ code, day }).toString()
  const hit = cache.get(query)
  if (hit && Date.now() - hit.at < 300000) return hit.value
  const value: Promise<TechnologyInputs> = standalone
    ? fetchTechnologyInputs(code, day)
    : fetch('/api/technology?' + query, { signal: AbortSignal.timeout(18000) }).then((res) => {
        if (!res.ok) throw Error('财报服务暂不可用')
        return res.json()
      })
  if (cache.size >= 24) cache.delete(cache.keys().next().value!)
  cache.set(query, { at: Date.now(), value })
  try {
    return await value
  } catch (e) {
    cache.delete(query)
    throw e
  }
}
</script>
<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import type { Rating } from '@core/research'
import type { Root, TechResult } from '@core/tech-dcf'
import { fmt, pct, percent } from '../format'
const { rating } = defineProps<{ rating: Rating }>()
const result = shallowRef<TechResult | null>(null)
const error = ref('')
const retry = ref(0)
const growth = (r: Root) =>
  r.state === 'solved'
    ? percent(r.growthPct)
    : {
        above: '高于 100%',
        below: '低于 −20%',
        ambiguous: '无法唯一确定',
        invalid: '假设无效',
      }[r.state]
watch(
  [() => rating, retry],
  async ([r], _, onCleanup) => {
    let active = true
    onCleanup(() => {
      active = false
    })
    result.value = null
    error.value = ''
    const s = r.source
    if (!s) {
      error.value = '缺少可核对的收盘记录，暂不测算。'
      return
    }
    try {
      const inputs = await requestInputs(s.code, r.asOf)
      if (!active) return
      const study = reviewTechnology(s, r.asOf, inputs)
      if (!study) error.value = '暂未覆盖这个细分行业。'
      else if (!study.available) error.value = study.reason
      else result.value = study
    } catch (e) {
      if (active)
        error.value =
          e instanceof Error && e.message.includes('不一致')
            ? e.message
            : '未能核对同日市值和三张财报，请稍后重试。'
    }
  },
  { immediate: true },
)
</script>
<template>
  <section class="techReview stack">
    <div class="row wrap space">
      <h3>当前股价需要多快的营收增长？</h3>
      <small>科技股 · 反向现金流折现</small>
    </div>
    <div v-if="error" class="note warn" role="status">
      {{ error }} <button class="plain" @click="retry++">重试</button>
    </div>
    <template v-else-if="result?.available">
      <div class="growthCases">
        <div v-for="s in result.scenarios" :key="s.waccPct" :class="{ central: s.waccPct === 10 }">
          <small>折现率 {{ fmt(s.waccPct, 1) }}%</small><b>{{ growth(s) }}</b>
        </div>
      </div>
      <p>
        上表是按收盘市值倒推的未来五年营收年均增速。假设会影响结果，数字不代表业绩预测，也不计入综合分。
      </p>
      <p v-if="result.gapPp !== null">
        历史增长基准为 {{ percent(result.benchmarkGrowthPct) }}。按 10% 折现，模型需要的增速{{
          result.gapPp === 0
            ? '与基准持平'
            : (result.gapPp > 0 ? '比基准高 ' : '比基准低 ') + fmt(Math.abs(result.gapPp)) + ' 个百分点'
        }}。
      </p>
      <small
        >{{ result.profile }} · {{ result.stage }}<br />收盘 {{ result.asOf }}　报表期末
        {{ result.period }}</small
      >
      <p>
        税后经营利润率从 {{ percent(result.params.startMargin * 100) }} 逐年过渡至
        {{ percent(result.params.endMargin * 100) }}。每再投入 1 元，假设新增
        {{ fmt(result.params.turnover) }} 元收入。长期增速 {{ percent(result.params.terminal * 100) }}。
      </p>
      <div v-if="result.warnings.length" class="note warn">{{ result.warnings.join('。') }}。</div>
      <details>
        <summary>核对市值和财报数据</summary>
        <div
          v-for="[key, v] in [
            ['总市值', result.marketCap],
            ['净负债', result.netDebt],
            ['企业价值', result.enterpriseValue],
            ['倒推起始收入', result.params.sales],
            ['财报近一年营收', result.reportedSales],
            ['经营现金流', result.cfo],
            ['资本开支', result.capex],
            ['归母净利润', result.profit],
          ] as const"
          :key="key"
          class="line"
        >
          <span>{{ key }}</span
          ><b>{{ fmt(v / 1e8) }} 亿元</b>
        </div>
        <p>
          营收同比 {{ pct(result.salesYoYPct) }}，近两年复合增速
          {{ percent(result.twoYearCagrPct) }}，毛利率 {{ percent(result.grossMarginPct) }}，研发费率
          {{ percent(result.rdPct) }}。
        </p>
        <small
          >东方财富合并财报。公告和修订均早于收盘日，缺失债务项和少数股东权益按零近似。{{
            result.version
          }}</small
        >
      </details>
    </template>
    <small v-else role="status">正在核对市值、利润表、资产负债表和现金流量表…</small>
  </section>
</template>
<style scoped>
.techReview {
  border-top: 1px solid var(--line);
  padding-top: 16px;
  gap: 11px;
  line-height: 1.68;
}
.techReview p {
  font-size: 0.9rem;
}
.growthCases {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.growthCases > div {
  background: #f3f6f7;
  border-radius: 10px;
  text-align: center;
  padding: 12px 2px;
}
.growthCases .central {
  background: #e2f5f0;
  color: #076758;
}
.growthCases small {
  font-size: clamp(11px, 2.7vw, 14px);
}
.growthCases b {
  font-size: clamp(13px, 3.4vw, 18px);
  display: block;
  margin-top: 4px;
}
</style>
