<script setup lang="ts">
import { onBeforeUnmount, ref, nextTick, useId } from 'vue'
import { CircleHelp } from 'lucide-vue-next'
const id = useId(),
  open = ref(false),
  target = ref<HTMLElement>(),
  box = ref<HTMLElement>(),
  left = ref(0),
  top = ref(0)
let pinned = false
function pin() {
  if (pinned) return hide()
  pinned = true
  void show()
}
function hide() {
  pinned = false
  open.value = false
  document.removeEventListener('pointerdown', outside)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', hide)
}
function outside(e: Event) {
  if (!target.value?.contains(e.target as Node)) hide()
}
function onScroll(event: Event) {
  if (
    event.target instanceof Element &&
    target.value &&
    event.target.closest('.research')?.contains(target.value)
  )
    return hide()
  reposition()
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
  window.addEventListener('scroll', onScroll, true)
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
    综合分 <CircleHelp :size="15" />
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
      <strong>综合分越高，相对估值越低</strong>
      <p>50 分表示收盘价等于参考价。分数不代表上涨概率。点击股票名称查看计算过程。</p>
    </div></Teleport
  >
</template>
