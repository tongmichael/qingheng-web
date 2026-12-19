<script setup lang="ts">
import { computed } from 'vue'
import { priceLabel } from '@core/rating-tags'
import { sectors } from '@core/industry-value'
import type { Rating } from '@core/research'
import { fmt, pct } from '../format'
const { rating: r } = defineProps<{ rating: Rating }>()
const labels = computed(() => priceLabel(r))
const metrics = ['PE', 'PB', 'PS', 'PCF']
const factors = ['不良贷款率', '拨备覆盖率', '核心一级资本充足率', '净息差']
const coefs = [-12, 0.04, 1.5, 8]
const contribution = (i: number, x: number) => Math.min(3, Math.max(-3, x * coefs[i]))
const steps = computed(() => {
  const weights = sectors.find((s) => s[0] === r.industry)?.[1] ?? []
  const total = r.parts.reduce((sum, p) => sum + weights[metrics.indexOf(p.metric)], 0)
  return r.parts.map((p) => ({
    ...p,
    weight0: weights[metrics.indexOf(p.metric)],
    w: weights[metrics.indexOf(p.metric)] / total,
    clipped: Math.max(0.25, Math.min(p.ratio, 4)),
  }))
})
const base = computed(() => Math.exp(steps.value.reduce((sum, p) => sum + Math.log(p.clipped) * p.w, 0)))
const adjustment = computed(() => 1 + (r.bank?.adjustmentPct ?? 0) / 100)
const relative = computed(() => base.value / adjustment.value)
</script>
<template>
  <section class="stack worked">
    <div class="row space wrap">
      <h3>{{ r.industry || '行业待核' }} · {{ labels.price ?? '无法评估' }}</h3>
      <small>{{ r.asOf }} 收盘 · {{ r.code }}</small>
    </div>
    <small>数据核验 · {{ labels.condition }}　{{ labels.version }}</small>
    <template v-if="r.score !== null">
      <div class="values">
        <div>
          <small>收盘价</small><b>{{ fmt(r.close) }} 元</b>
        </div>
        <div>
          <small>参考价</small><b>{{ fmt(r.reference) }} 元</b>
        </div>
        <div>
          <small>相对参考价</small><b>{{ pct(r.premiumPct) }}</b>
        </div>
        <div>
          <small>综合分</small><b>{{ fmt(r.score) }}</b>
        </div>
      </div>
      <div>
        <h3>① 当前倍数 ÷ 自己的历史中位数</h3>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>指标</th>
                <th>当前</th>
                <th>中位数</th>
                <th>比值</th>
                <th>权重</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in steps" :key="p.metric">
                <td>
                  {{ p.metric }}<small>{{ p.count }} 个月</small>
                </td>
                <td>{{ fmt(p.current, 4) }}</td>
                <td>{{ fmt(p.median, 4) }}</td>
                <td>{{ fmt(p.ratio, 4) }}</td>
                <td>
                  <b>{{ p.weight }}%</b>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="math">
        <h3>② 按行业权重合并</h3>
        <p>
          <template v-for="(p, i) in steps" :key="p.metric"
            >{{ i ? ' × ' : '' }}{{ fmt(p.clipped, 4) }}<sup>{{ Number(p.w.toFixed(5)) }}</sup></template
          >
          ≈ {{ fmt(base, 5) }}
        </p>
        <template v-if="r.bank"
          ><div>
            银行修正 {{ pct(r.bank.adjustmentPct) }}，把合并值除以 {{ fmt(adjustment, 4) }}，得到
            {{ fmt(relative, 5) }}。
          </div>
          <details>
            <summary>查看银行修正的四项明细</summary>
            <p>{{ r.bank.period }} 对比 {{ r.bank.prior }}。最新可用日期 {{ r.bank.asKnown }}。</p>
            <div class="line wrap" v-for="(d, i) in r.bank.changes" :key="i">
              <span>{{ factors[i] }}</span><b>{{
                d == null
                  ? '缺失，不调整'
                  : fmt(d) + ' × (' + coefs[i] + ') → ' + fmt(contribution(i, d), 4)
              }}</b>
            </div>
            <small>变化量用百分点，每项限制在 −3 到 +3 之间，合计取两位小数。</small>
          </details>
        </template>
      </div>
      <div class="math">
        <h3>③ 从比值换算价格和分数</h3>
        <p>参考价 = {{ fmt(r.close) }} ÷ {{ fmt(relative, 5) }} ≈ {{ fmt(r.reference) }} 元</p>
        <p>溢价率 = ({{ fmt(relative, 5) }} − 1) × 100% ≈ {{ pct(r.premiumPct) }}</p>
        <p>
          综合分 = 100 ÷ (1 + {{ fmt(relative, 5) }}⁴) ≈ <b>{{ fmt(r.score) }} 分</b>
        </p>
        <small>表中只展示部分小数。分数按未舍入的比值计算，参考价只表示历史水平。</small>
      </div>
    </template>
    <small v-for="text in r.notes" :key="text" class="note warn">{{ text }}</small>
    <small>{{ r.version }} · 仅供研究，不代表未来收益</small>
  </section>
</template>
<style scoped>
.worked {
  gap: 16px;
  min-width: 0;
  line-height: 1.65;
}
.worked table {
  margin-top: 9px;
}
.worked td,
.worked th {
  padding: 9px clamp(4px, 1.1vw, 13px);
  font-size: 0.91rem;
}
.values {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
  background: #edf7f4;
  padding: 14px 15px;
  border-radius: 11px;
}
.values div {
  display: grid;
  gap: 1px;
}
.values b {
  color: #146a59;
  font-size: 1.12rem;
}
.math {
  display: grid;
  gap: 6px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.math p {
  font-variant-numeric: tabular-nums;
  color: #30534e;
}
.math sup {
  font-weight: 700;
}
.math details {
  background: #f6f9fa;
  border-radius: 9px;
  padding: 10px 14px;
  font-size: 0.91rem;
}
.math summary {
  font-weight: 600;
}
@media (max-width: 540px) {
  .values {
    padding: 12px 9px;
  }
  .values b {
    font-size: 0.94rem;
  }
  .values small {
    font-size: 0.78rem;
  }
  .worked td,
  .worked th {
    padding-inline: 3px;
    font-size: 0.83rem;
  }
  .worked {
    gap: 13px;
  }
  .math {
    font-size: 0.9rem;
  }
}
@media (max-width: 365px) {
  .values {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
