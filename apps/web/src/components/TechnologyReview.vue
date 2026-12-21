<script lang="ts">
import {
  fetchTechnologyInputs,
  checkCompany,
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
import { ref, computed, shallowRef, watch } from 'vue'
import type { Rating } from '@core/research'
import type { Root } from '@core/tech-dcf'
import type { CompanyReview } from '@core/security-review'
import archived from '../../../../packages/market/data/quality-book.json'
import { fmt, pct, percent } from '../format'
const { rating } = defineProps<{ rating: Rating }>()
const company = shallowRef<CompanyReview | null>(null)
const result = computed(() => company.value?.technology)
const quality = computed(() => company.value?.quality)
const saved = ref(false)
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
    company.value = null
    saved.value = false
    error.value = ''
    const s = r.source
    if (!s) {
      error.value = '缺少可核对的收盘记录，暂不测算。'
      return
    }
    try {
      const inputs = await requestInputs(s.code, r.asOf)
      if (!active) return
      company.value = checkCompany(s, r.asOf, inputs)
    } catch (e) {
      if (!active) return
      const match = archived.find(
        (a) =>
          a.code === s.code &&
          a.sector === s.sector &&
          a.date === r.asOf &&
          s.date === a.date &&
          s.current[0] === a.date &&
          a.close === s.close &&
          a.ps === s.current[4],
      )
      if (
        match &&
        !s.fallback &&
        !s.quoteOnly &&
        !s.riskWarning &&
        !(e instanceof Error && e.message.includes('不一致'))
      ) {
        company.value = match as CompanyReview
        saved.value = true
        return
      }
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
    <h3>企业质量与经营风险</h3>
    <div v-if="error" class="note warn" role="status">
      {{ error }} <button class="plain" @click="retry++">重试</button>
    </div>
    <template v-else-if="company">
      <small
        >收盘 {{ company.date }} · 报表期末 {{ company.period
        }}{{ company.stale ? ' · 报表偏旧' : '' }}</small
      >
      <small v-if="saved" role="status"
        >未能核对联网数据，使用同日测算存档。<button class="plain" @click="retry++">重试</button></small
      >
      <div v-if="quality" class="qualityCard">
        <div class="row space wrap">
          <b>质量分 {{ fmt(quality.score) }} / 100</b><small>有效 {{ quality.coverage }}/8 项</small>
        </div>
        <div class="qualityBar"><span :style="{ width: quality.score + '%' }"></span></div>
        <p>
          {{
            quality.flag
              ? '多项经营指标走弱，低估时需进一步核查。'
              : quality.risks.length
                ? '有一项经营指标需核查。'
                : '六项风险检查未触发提示。'
          }}{{ quality.risks.join('、') }}
        </p>
        <details>
          <summary>质量检查明细</summary>
          <div class="line" v-for="(value, key) in quality.checks" :key="key">
            <span>{{ key }}</span
            ><b>{{ value === null ? '缺数据' : value ? '通过' : '未通过' }}</b>
          </div>
        </details>
        <small
          >通过项占有效项的比例。债务明细缺项按零近似。风险提示未能稳定识别未来大跌，不计入综合分。</small
        >
      </div>
      <div v-if="result && !result.available" class="note warn">{{ result.reason }}</div>
      <template v-if="result?.available">
        <h3>当前股价需要多快的营收增长？</h3>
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
              : (result.gapPp > 0 ? '比基准高 ' : '比基准低 ') +
                fmt(Math.abs(result.gapPp)) +
                ' 个百分点'
          }}。
        </p>
        <small
          >{{ result.profile }} · {{ result.stage }}<br />收盘 {{ result.asOf }}　报表期末
          {{ result.period }}</small
        >
        <p>
          税后经营利润率从 {{ percent(result.params.startMargin * 100) }} 逐年过渡至
          {{ percent(result.params.endMargin * 100) }}。每再投入 1 元，假设新增
          {{ fmt(result.params.turnover) }} 元收入。长期增速
          {{ percent(result.params.terminal * 100) }}。
        </p>
        <p v-if="result.stress">
          按历史基准年增速 {{ percent(result.stress.anchorPct) }} 和 10%
          折现率，支撑现价所需的第五年税后经营利润率约为
          {{ percent(result.stress.requiredMarginPct) }}。{{
            result.stress.requiredMarginPct >= result.grossMarginPct
              ? '已达到或超过当期毛利率，假设承压。'
              : ''
          }}若改用模型预设的目标利润率，{{
            result.stress.years === null
              ? '1 至 20 年内没有达标情景。'
              : '最短达标预测期为 ' + result.stress.years + ' 年。'
          }}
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
            <span>{{ key }}</span><b>{{ fmt(v / 1e8) }} 亿元</b>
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
    </template>
    <small v-else role="status">正在核对市值、利润表、资产负债表和现金流量表…</small>
  </section>
</template>
<style scoped>
.qualityCard {
  border: 1px solid var(--line);
  background: #f6f9f9;
  border-radius: 12px;
  padding: 14px;
}
.qualityCard summary {
  cursor: pointer;
  color: #00675c;
  font-weight: 600;
}
.qualityCard small {
  display: block;
  margin-top: 6px;
}
.qualityBar {
  height: 6px;
  margin: 10px 0;
  background: #dce9e7;
  overflow: hidden;
  border-radius: 6px;
}
.qualityBar span {
  display: block;
  height: 100%;
  background: #00786b;
}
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
