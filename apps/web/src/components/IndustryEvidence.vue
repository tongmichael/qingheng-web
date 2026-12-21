<script setup lang="ts">
import { computed, ref } from 'vue'
import evidence from './industry-result.json'
const period = ref<'63' | '252'>('252')
const metric = ref<'diff' | 'aboveMedian'>('aboveMedian')
const view = computed(() => evidence[period.value])
const display = (v: { diff: number; aboveMedian: number } | null) =>
  v == null ? '—' : v[metric.value].toFixed(2) + (metric.value === 'aboveMedian' ? '%' : '')
</script>
<template>
  <section class="card stack prose evidence">
    <div class="row space wrap">
      <h2>32 个行业的评分检验</h2>
      <div class="row wrap">
        <select aria-label="行业回测周期" v-model="period">
          <option value="63">63 个交易日</option>
          <option value="252">252 个交易日</option>
        </select>
        <select aria-label="行业回测指标" v-model="metric">
          <option value="aboveMedian">跑赢中位数比例</option>
          <option value="diff">高低组收益差</option>
        </select>
      </div>
    </div>
    <small>771 只沪深股票 · 2021 年起月末评分 · 行情截至 2026-12-18</small>
    <p v-if="metric === 'aboveMedian'">
      每月按分数分五组，统计最高分组中有多少股票跑赢同期样本收益中位数，再对月份等权。50%
      表示大约一半跑赢。
    </p>
    <p v-else>最高分组的平均收益减去最低分组的平均收益，单位为百分点。负值表示高分组落后。</p>
    <div class="scoreGrid">
      <div>
        <small>原行业分</small><strong>{{ display(view.base) }}</strong>
      </div>
      <div>
        <small>加入同行市净率</small><strong>{{ display(view.peer) }}</strong>
      </div>
    </div>
    <p>
      同行试验用原分的 80% 加同行低市净率分位的 20%。在 2024 年起的复核组，所选指标从
      {{ display(view.late) }} 变为 {{ display(view.latePeer) }}。表现随时期变化，公共评分保持原规则。
    </p>
    <details>
      <summary>逐个行业看结果</summary>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>行业</th>
              <th>股票数</th>
              <th>原分</th>
              <th>同行试验</th>
              <th>财报子样本原分</th>
              <th>加质量和风险</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in view.sectors" :key="s.name">
              <td>{{ s.name }}</td>
              <td>{{ s.n }}</td>
              <td>{{ display(s.base) }}</td>
              <td>{{ display(s.peer) }}</td>
              <td>{{ display(s.fin) }}</td>
              <td>{{ display(s.both) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <small
        >各行业独立分组。只在最后两列之间比较财报效果，空白表示不适用。股票数是初始样本数，小行业每组可能只有一只股票。</small
      >
    </details>
    <p>
      有可核验财报的低估记录中，一年后亏损至少 20% 的比例，风险提示组为 22.86%，未提示组为
      19.72%。两组平均收益分别为 10.63% 和 10.22%。风险提示用于核查下行风险，不直接扣分。
    </p>
    <a
      href="https://github.com/tongmichael/qingheng-web/blob/v1/research/industry05/RESULTS.md"
      target="_blank"
      rel="noreferrer"
      >查看全部样本、分组和局限 ↗</a
    >
  </section>
</template>
<style scoped>
.scoreGrid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.scoreGrid div {
  background: #eff7f5;
  padding: 12px 16px;
  border-radius: 12px;
}
.scoreGrid strong {
  display: block;
  color: #12685d;
  font-size: 1.45rem;
}
.evidence {
  min-width: 0;
}
.evidence summary {
  cursor: pointer;
  font-weight: 600;
  color: #08685d;
}
.evidence table {
  font-size: 0.86rem;
  white-space: nowrap;
}
.evidence .scroll {
  overflow: auto;
  max-height: 440px;
  margin: 12px 0;
}
.evidence th {
  position: sticky;
  top: 0;
  background: #f3f7f7;
  z-index: 1;
}
.evidence td,
.evidence th {
  padding: 9px 12px;
  text-align: right;
}
.evidence td:first-child,
.evidence th:first-child {
  text-align: left;
  position: sticky;
  left: 0;
  background: #f3f7f7;
}
.evidence th:first-child {
  z-index: 2;
}
</style>
