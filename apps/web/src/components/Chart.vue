<script setup lang="ts">
import { ref, computed, useId } from 'vue'
import { fmt } from '../format'
import type { Point } from '@core/types'
const p = defineProps<{ data: Point[]; small?: boolean; digits?: number; unit?: string }>()
const id = 'c' + useId(),
  hover = ref(-1)
const model = computed(() => {
  const ys = p.data.map((a) => a[1]),
    min = Math.min(...ys),
    max = Math.max(...ys),
    diff = max - min || 1
  const line = ys.map((v, i) => [(i * 600) / Math.max(1, ys.length - 1), 10 + ((max - v) * 146) / diff])
  return { min, max, line, d: line.map((xy, i) => (i ? 'L' : 'M') + xy.join(',')).join(' ') }
})
const index = computed(() => Math.min(hover.value, p.data.length - 1))
function move(e: PointerEvent) {
  const r = (e.currentTarget as Element).getBoundingClientRect()
  hover.value = Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (p.data.length - 1)))
}
</script>
<template>
  <div v-if="data.length" :class="small ? 'spark' : 'chart'">
    <div class="plot" @pointermove="move" @pointerleave="hover = -1">
      <svg
        viewBox="0 0 600 170"
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient :id="id" x1="0%" x2="0%" y1="0%" y2="100%">
            <stop stop-color="currentColor" stop-opacity=".23" />
            <stop offset="100%" stop-color="currentColor" stop-opacity=".01" />
          </linearGradient>
        </defs>
        <g v-if="!small">
          <path
            v-for="i in 5"
            :key="i"
            :d="'M0 ' + (10 + (i - 1) * 36.5) + ' H600'"
            fill="none"
            stroke="#dbe6e4"
            stroke-dasharray="4 4"
          />
        </g>
        <path :d="model.d + ' L600 170 H0 Z'" :fill="'url(#' + id + ')'" />
        <path
          :d="model.d"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          :stroke-width="small ? 1.5 : 2"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <template v-if="!small">
        <div
          v-for="i in [0, 2, 4]"
          :key="i"
          class="ylabel"
          :style="{ top: (10 + i * 36.5) / 1.7 + '%' }"
        >
          {{ fmt(model.max - ((model.max - model.min) * i) / 4, digits ?? 0) }}{{ unit }}
        </div>
        <div v-if="index >= 0" class="cursor" :style="{ left: model.line[index][0] / 6 + '%' }">
          <i :style="{ top: model.line[index][1] / 1.7 + '%' }" /><span
            :class="{ flip: model.line[index][0] > 300 }"
            >{{ data[index][0] }}　{{ fmt(data[index][1], digits ?? 2) }}{{ unit }}</span
          >
        </div>
      </template>
    </div>
    <div v-if="!small" class="row space xlabels">
      <span v-for="v in [0, 0.33, 0.67, 1]" :key="v">{{
        data[Math.round((data.length - 1) * v)][0].slice(2).replaceAll('-', '/')
      }}</span>
    </div>
  </div>
</template>
