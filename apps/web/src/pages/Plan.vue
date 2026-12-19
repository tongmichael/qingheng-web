<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { defaults, type Settings } from '@core/types'
import { useMarket, limits } from '../market'
import { cash, fmt } from '../format'
import Lab from './Lab.vue'
const view = ref('策略回测')
const m = useMarket(),
  s = reactive({ ...m.pref }),
  eq = ref(40),
  other = ref(2)
const labels: [keyof Settings, string, number, number][] = [
  ['amount', '规划本金（元）', 1000, 1e10],
  ['max', '权益上限 (%)', 0, 100],
  ['limit', '组合回撤容忍度 (%)', 1, 100],
  ['batch', '分批次数', 1, 60],
  ['benchmark', '防守年化假设 (%)', 0, 10],
]
const valid = computed(() => limits.safeParse(s).success)
const loss = (w: number) => (eq.value * w) / 100 + other.value * (1 - w / 100)
</script>
<template>
  <form class="card stack" @submit.prevent="valid && m.preferences({ ...s })">
    <div class="row space wrap">
      <h2>风险偏好与仓位规划</h2>
      <small>修改后立即试算。保存后，模拟盘也会采用权益上限。市场观察的评分和信号始终统一。</small>
    </div>
    <div class="fields allocation">
      <label v-for="[k, title, min, max] in labels" :key="k"
        >{{ title
        }}<input
          type="number"
          v-model.number="s[k]"
          :min="min"
          :max="max"
          :step="k === 'batch' ? 1 : 'any'"
          required
      /></label>
    </div>

    <div v-if="!valid" class="note warn">请核对各项范围，分批次数为 1–60 的整数。</div>
    <div class="row wrap">
      <button class="primary" :disabled="!valid">保存参数</button
      ><button type="button" @click="Object.assign(s, defaults)">填入默认值</button
      ><small v-if="JSON.stringify(m.pref) !== JSON.stringify(s)">尚未保存</small>
    </div>
  </form>
  <div class="stack" v-show="valid">
    <section class="card stack">
      <h2>分批计划</h2>
      <div class="stats">
        <div>
          <small>权益额度</small><b>{{ cash((s.amount * s.max) / 100, 0) }}</b>
        </div>
        <div>
          <small>每批参考额</small><b>{{ cash((s.amount * s.max) / 100 / s.batch, 0) }}</b>
        </div>
        <div>
          <small>其余资金</small><b>{{ cash(s.amount * (1 - s.max / 100), 0) }}</b>
        </div>
        <div>
          <small>容忍损失</small><b>{{ cash((s.amount * s.limit) / 100, 0) }}</b>
        </div>
      </div>
    </section>
    <div class="seg wide planTabs">
      <button
        v-for="title in ['策略回测', '压力测试']"
        :key="title"
        :class="{ selected: view === title }"
        @click="view = title"
      >
        {{ title }}
      </button>
    </div>
    <div v-show="view === '策略回测'" class="stack"><Lab :settings="valid ? s : m.pref" /></div>
    <section v-if="view === '压力测试'" class="card stack">
      <h2>压力测试</h2>
      <label>权益下跌 {{ eq }}%<input type="range" min="0" max="100" v-model.number="eq" /></label>
      <label
        >防守资产下跌 {{ other }}%<input type="range" min="0" max="50" v-model.number="other"
      /></label>
      <div class="note" :class="{ warn: loss(s.max) > s.limit }">
        按权益上限测算，本情景下组合下跌 {{ fmt(loss(s.max)) }}%，损失
        {{ cash((s.amount * loss(s.max)) / 100, 0) }}，{{
          loss(s.max) > s.limit ? '超出' : '未超出'
        }}组合容忍度。实际损失可能更高。
      </div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>仓位</th>
              <th>权益金额</th>
              <th>每批金额</th>
              <th>组合跌幅</th>
              <th>情景损失</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="w in [...new Set([0, 5, 10, 15, 20, 25, 30, 50, s.max])].sort((a, b) => a - b)"
              :key="w"
            >
              <td>{{ w }}% {{ w === s.max ? '· 上限' : '' }}</td>
              <td>{{ cash((s.amount * w) / 100, 0) }}</td>
              <td>{{ cash((s.amount * w) / 100 / s.batch, 0) }}</td>
              <td :class="{ up: loss(w) > s.limit }">{{ fmt(loss(w)) }}%</td>
              <td>{{ cash((s.amount * loss(w)) / 100, 0) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
<style scoped>
@media (min-width: 1100px) {
  .fields.allocation {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 16px;
  }
}
.planTabs {
  align-self: start;
  min-width: 280px;
  background: #e4ecec;
}
.planTabs button {
  padding: 8px 20px;
  font-size: 1rem;
}
</style>
