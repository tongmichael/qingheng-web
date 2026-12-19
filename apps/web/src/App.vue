<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  ChartNoAxesCombined,
  Wallet,
  FlaskConical,
  ChartPie,
  BookOpen,
  RefreshCw,
  SlidersHorizontal,
  ShieldCheck,
} from 'lucide-vue-next'
import { useMarket } from './market'
const route = useRoute(),
  m = useMarket()
const tabs = [
  ['market', '市场观察', ChartNoAxesCombined],
  ['paper', '模拟盘', Wallet],
  ['lab', '策略回测', FlaskConical],
  ['plan', '仓位规划', ChartPie],
  ['rules', '策略说明', BookOpen],
] as const
onMounted(() => m.refresh())
</script>
<template>
  <aside>
    <div class="brand">
      <svg width="40" height="40" viewBox="0 0 42 42" fill="none">
        <path d="M3 30 18 6l6 10-9 14z" fill="#66dec1" />
        <path d="M19 30 29 14l10 16z" fill="#d8fff4" />
        <path d="M7 35h28" stroke="#66dec1" stroke-width="3" />
      </svg>
      <div>青衡<small>QINGHENG</small></div>
    </div>
    <nav>
      <RouterLink
        v-for="[key, name, icon] in tabs"
        :key="key"
        :to="'/' + key"
        :class="{ active: route.path.startsWith('/' + key) }"
        ><component :is="icon" :size="19" />{{ name }}</RouterLink
      >
    </nav>
    <section class="asideFoot">
      <div class="row"><ShieldCheck :size="18" />风险偏好</div>
      <div class="row space">
        权益上限 <strong>{{ m.pref.max }}%</strong>
      </div>
      <div class="row space">
        回撤容忍度 <strong>{{ m.pref.limit }}%</strong>
      </div>
      <RouterLink to="/plan">调整参数</RouterLink>
    </section>
  </aside>
  <main>
    <header class="row space">
      <div class="row">
        <h1>{{ tabs.find((t) => route.path.startsWith('/' + t[0]))?.[1] }}</h1>
        <span class="muted desktop">A 股研究工作台</span>
      </div>
      <div class="row">
        <span class="sync" role="status"
          ><i :class="{ lit: m.synced && !m.busy }"></i>{{ m.status }}</span
        ><button
          class="icon"
          aria-label="刷新行情"
          title="刷新行情"
          :disabled="m.busy"
          @click="m.refresh(true)"
        >
          <RefreshCw :size="17" :class="{ spin: m.busy }" /></button
        ><RouterLink class="button icon" aria-label="偏好设置" to="/plan"
          ><SlidersHorizontal :size="17"
        /></RouterLink>
      </div>
    </header>
    <div class="workspace">
      <RouterView />
      <footer>青衡 · 仅供研究与模拟练习　行情可能延迟，历史表现不保证未来收益。</footer>
    </div>
  </main>
  <div class="toast" role="alert" v-if="m.notice">{{ m.notice }}</div>
</template>
