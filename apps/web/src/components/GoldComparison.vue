<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChartColumnIncreasing } from 'lucide-vue-next'
import { compareGold } from '@core/gold-comparison'
import type { GoldData } from '@core/gold'
import { fmt, pct, tone } from '../format'
const { gold } = defineProps<{ gold: GoldData }>()
const periods = ref(20)
const info = computed(() => compareGold(gold.series, periods.value))
const bars = computed(() => {
  const x = info.value
  if (!x) return []
  const series: [string, number][] = [
    ['国际金价', x.global],
    ['美元兑离岸人民币', x.fx],
    ['折算人民币金价', x.proxy],
    ['国内现货', x.domestic],
    ['黄金 ETF', x.etf],
  ]
  const max = Math.max(0.01, ...series.map((t) => Math.abs(t[1])))
  return series.map(([name, v]) => ({ name, v, width: (Math.abs(v) / max) * 48 }))
})
</script>
<template>
  <section class="card stack">
    <div class="row space wrap">
      <h2 class="row"><ChartColumnIncreasing :size="20" />金价变化来自哪里？</h2>
      <div class="seg">
        <button
          v-for="n in [5, 20, 60]"
          :key="n"
          :class="{ selected: periods === n }"
          @click="periods = n"
        >
          近 {{ n }} 日
        </button>
      </div>
    </div>
    <template v-if="info">
      <small
        >{{ info.from }} 至 {{ info.to }} · 取各市场都有收盘价的 {{ periods }} 个交易区间{{
          ['au', 'xau', 'cnh', 'etf'].some((k) => gold.failed.includes(k)) ? ' · 含历史快照' : ''
        }}</small
      >
      <div class="compare">
        <div>
          <div v-for="b in bars" :key="b.name" class="comparison">
            <span>{{ b.name }}</span>
            <div class="baseline">
              <i
                :class="tone(b.v)"
                :style="{ width: b.width + '%', left: (b.v > 0 ? 50 : 50 - b.width) + '%' }"
              ></i>
            </div>
            <b :class="tone(b.v)">{{ pct(b.v) }}</b>
          </div>
        </div>
        <div class="explain">
          <h3>
            {{
              Math.abs(info.fx) < 0.005
                ? '汇率影响较小'
                : info.fx > 0
                  ? '人民币走弱，抬高折算价'
                  : '人民币走强，压低折算价'
            }}
          </h3>
          <p>
            国际金价变动 {{ pct(info.global) }}，计入汇率变化后为 {{ pct(info.proxy) }}。国内现货同期变动
            {{ pct(info.domestic) }}，比折算结果{{ info.delta >= 0 ? '高' : '低' }}
            {{ fmt(Math.abs(info.delta)) }} 个百分点。
          </p>
          <p>
            黄金 ETF 比国内现货{{ info.tracking >= 0 ? '多' : '少' }}
            {{ fmt(Math.abs(info.tracking)) }} 个百分点。
          </p>
        </div>
      </div>
      <details>
        <summary>怎么计算？</summary>
        <p>
          折算涨跌幅 =（1 + 国际金价涨跌幅）×（1 + 美元兑离岸人民币涨跌幅）−
          1。使用同日收盘，时区、交易时段、离岸与在岸汇率差异都会影响结果。差值不能直接当作国内溢价或交易收益。
        </p>
      </details>
    </template>
    <p v-else class="note warn">各市场的共同交易日不足，请改用较短区间。</p>
  </section>
</template>
<style scoped>
.compare {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 32px;
  align-items: center;
}
.comparison {
  display: grid;
  grid-template-columns: 135px minmax(55px, 1fr) 78px;
  gap: 10px;
  align-items: center;
  font-size: 0.92rem;
  padding: 10px 0;
}
.comparison b {
  text-align: right;
}
.baseline {
  height: 9px;
  position: relative;
}
.baseline:before {
  content: '';
  position: absolute;
  left: 50%;
  height: 40px;
  top: -15px;
  border-left: 1px solid #cbd8d5;
}
.baseline i {
  position: absolute;
  height: 100%;
  background: currentColor;
  border-radius: 3px;
}
.explain {
  display: grid;
  gap: 10px;
  background: #fbf8f0;
  padding: 18px;
  border-radius: 12px;
}
.explain h3 {
  color: #775514;
}
p {
  color: #455963;
  font-size: 0.92rem;
  line-height: 1.78;
}
details p {
  padding-top: 10px;
}
@media (max-width: 1100px) {
  .compare {
    grid-template-columns: 1fr;
    gap: 14px;
  }
}
@media (max-width: 550px) {
  .comparison {
    grid-template-columns: 110px 1fr 62px;
    gap: 5px;
    font-size: 0.86rem;
  }
  .explain {
    padding: 14px;
  }
}
</style>
