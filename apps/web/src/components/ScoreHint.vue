<script setup lang="ts">
import { onBeforeUnmount, ref, nextTick, useId } from 'vue'
import { CircleHelp } from 'lucide-vue-next'
import { fmt, pct } from '../format'
import { type Analysis } from '@core/research'
const { item } = defineProps<{ item?: Analysis }>()
const id = useId(),
  open = ref(false),
  target = ref<HTMLElement>(),
  box = ref<HTMLElement>(),
  left = ref(0),
  top = ref(0)
let pinned = false
function pin() {
  pinned = true
  void show()
}
function hide() {
  pinned = false
  open.value = false
  document.removeEventListener('pointerdown', outside)
  window.removeEventListener('scroll', reposition, true)
  window.removeEventListener('resize', hide)
}
function outside(e: Event) {
  if (!target.value?.contains(e.target as Node)) hide()
}
function reposition() {
  if (!open.value || !target.value || !box.value) return
  const r = target.value.getBoundingClientRect()
  if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) {
    hide()
    return
  }
  const { width, height } = box.value.getBoundingClientRect()
  left.value = Math.max(10, Math.min(innerWidth - width - 10, r.left + r.width / 2 - width / 2))
  top.value = r.bottom + height + 12 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - height - 6)
}
async function show() {
  if (!target.value) return
  open.value = true
  await nextTick()
  if (!open.value || !box.value) return
  reposition()
  document.addEventListener('pointerdown', outside)
  window.addEventListener('scroll', reposition, true)
  window.addEventListener('resize', hide)
}
onBeforeUnmount(hide)
</script>
<template>
  <button
    class="plain score"
    ref="target"
    :aria-describedby="open ? id : undefined"
    :aria-expanded="open"
    @pointerenter="
      (e) => {
        if (e.pointerType === 'mouse') show()
      }
    "
    @pointerleave="
      (e) => {
        if (e.pointerType === 'mouse' && !pinned) hide()
      }
    "
    @focus="show"
    @blur="hide"
    @click.stop="pin"
    @keydown.esc="hide"
  >
    <template v-if="item">
      <b>{{ fmt(item.points, 1) }}</b>
      <small v-if="item.rating.status === 'conflict'"
        >历 {{ fmt(item.rating.history?.score, 1) }} · 基
        {{ fmt(item.rating.fundamental?.score, 1) }}</small
      >
      <small v-else-if="item.rating.premiumPct != null">{{ pct(item.rating.premiumPct, 1) }}</small>
      <small v-else>{{ item.etf ? '指数' : '查看原因' }}</small>
    </template>
    <template v-else>综合分 <CircleHelp :size="15" /></template>
  </button>
  <Teleport to="body"
    ><div
      v-if="open"
      class="scoretip"
      role="tooltip"
      :id="id"
      ref="box"
      :style="{ top: top + 'px', left: left + 'px' }"
    >
      <template v-if="item">
        <strong
          >{{ item.name }} · {{ item.status
          }}{{ item.points == null ? '' : ' · ' + fmt(item.points, 1) + ' 分' }}</strong
        >
        <small>{{ item.rating.asOf }} · {{ item.published ? '收盘存档' : item.rating.version }}</small>
        <p v-if="item.rating.reference">
          收盘 {{ fmt(item.rating.close) }} 元，参考价 {{ fmt(item.rating.reference.base) }} 元，相差
          {{ pct(item.rating.premiumPct, 1) }}。
        </p>
        <p v-if="item.rating.history">
          历史估值 {{ fmt(item.rating.history.score, 1) }} 分 ·
          {{ fmt(item.rating.history.prices.base) }} 元
        </p>
        <p v-if="item.rating.fundamental">
          基本面 {{ fmt(item.rating.fundamental.score, 1) }} 分 ·
          {{ fmt(item.rating.fundamental.prices.base) }} 元
        </p>
        <p v-if="!item.rating.reference">
          {{
            item.etf
              ? '指数不套用个股盈利模型。可查看 PE 分位、股息率和回撤。'
              : item.rating.reasons.at(-1)
          }}
        </p>
      </template>
      <template v-else>
        <strong>综合分衡量个股估值吸引力</strong>
        <p>50 分对应参考价。折价 10% 约 60.4 分，溢价 10% 约 40.6 分。极端评级还要两种模型同时确认。</p>
        <p>分数下方是收盘价相对参考价的溢价率。估值分歧时分列历史与基本面分数。指数或资料不足时留空。</p>
      </template>
      <small>分数越高，相对价格越低。只反映估值，不代表上涨概率。</small>
    </div></Teleport
  >
</template>
