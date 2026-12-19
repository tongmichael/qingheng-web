<script setup lang="ts">
import { onBeforeUnmount, ref, nextTick, useId } from 'vue'
import { CircleHelp } from 'lucide-vue-next'
import { useMarket } from '../market'
import { factorNames, type Analysis } from '@core/research'
const { item } = defineProps<{ item?: Analysis }>()
const m = useMarket(),
  id = useId(),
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
    <template v-if="item"
      ><b>{{ item.points }}</b
      ><small>{{ 6 - item.missing.length }}/6 通过</small></template
    >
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
      <strong>{{
        item
          ? item.name + ' · ' + item.points + ' 分 · ' + item.status
          : '综合分达到 70 分，还要看什么？'
      }}</strong>
      <template v-if="item"
        ><p>{{ item.reason }}</p>
        <p v-if="item.missing.length">未通过 · {{ item.missing.join('、') }}</p>
        <small>{{
          item.factors.map((x, i) => factorNames[i] + ' ' + Math.round(x)).join('　')
        }}</small></template
      >
      <template v-else>
        <p>70–100 分有资格进入“建议买入”。60–69 分继续观察，低于 60 分暂不买入。风险和数据检查优先。</p>
        <p>
          PE 分位 ≤ {{ m.pref.pe }}%，股息率达标，波动 ≤ {{ m.pref.vol }}%，历史回撤幅度 ≤
          {{ m.pref.loss }}%，价格不低于 200 日均线，综合分 ≥ 70。
        </p>
        <small>估值 45% · 股息 25% · 低波 20% · 趋势 10%</small>
      </template>
      <small>数据有效、财报风险检查通过且六项全部达标，才可考虑分批。模型无法保证收益。</small>
    </div></Teleport
  >
</template>
