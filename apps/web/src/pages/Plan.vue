<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { defaults, type Settings } from '@core/types'
import { useMarket, limits } from '../market'
import { cash, fmt } from '../format'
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
  ['pe', '候选 PE 分位上限 (%)', 0, 99],
  ['high', '高估 PE 分位起点 (%)', 1, 100],
  ['vol', '标的年化波动上限 (%)', 1, 150],
  ['loss', '标的历史回撤上限 (%)', 1, 100],
]
const valid = computed(() => limits.safeParse(s).success)
const loss = (w: number) => (eq.value * w) / 100 + other.value * (1 - w / 100)
</script>
<template>
  <form class="card stack" @submit.prevent="valid && m.preferences({ ...s })">
    <div class="row space wrap">
      <h2>个人参数</h2>
      <small>仅保存在此浏览器，不改变模拟账户本金</small>
    </div>
    <div class="fields">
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
    <div v-if="!valid" class="note warn">
      请核对各项范围，候选分位必须低于高估分位，分批次数为 1–60 的整数。
    </div>
    <div class="row wrap">
      <button class="primary" :disabled="!valid">保存参数</button
      ><button type="button" @click="Object.assign(s, defaults)">填入默认值</button
      ><small v-if="JSON.stringify(m.pref) !== JSON.stringify(s)">尚未保存</small>
    </div>
  </form>
  <template v-if="valid">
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
    <section class="card stack">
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
    </section></template
  >
</template>
