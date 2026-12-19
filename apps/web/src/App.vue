<script setup lang="ts">
import { watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ChartNoAxesCombined,
  Wallet,
  Coins,
  ChartPie,
  BookOpen,
  RefreshCw,
  SlidersHorizontal,
  ShieldCheck,
} from 'lucide-vue-next'
import { useStandard } from './standard'
import { useMarket } from './market'
const std = useStandard()
const route = useRoute(),
  m = useMarket()
const tabs = [
  ['market', '市场观察', ChartNoAxesCombined],
  ['gold', '黄金', Coins],
  ['paper', '模拟盘', Wallet],
  ['plan', '我的策略管理', ChartPie],
  ['rules', '策略说明', BookOpen],
] as const
function refresh() {
  if (route.path === '/gold') return std.refreshGold(true)
  void std.refreshBooks()
  void m.refresh(true)
}
let marketStarted = false
watch(
  () => route.path,
  (path) => {
    if (!route.matched.length || path === '/gold' || marketStarted) return
    marketStarted = true
    void m.refresh()
    void std.refreshBooks()
  },
  { immediate: true },
)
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
    <section v-if="route.path === '/plan'" class="asideFoot">
      <div class="row"><ShieldCheck :size="18" />风险偏好</div>
      <div class="row space">
        权益上限 <strong>{{ m.pref.max }}%</strong>
      </div>
      <div class="row space">
        回撤容忍度 <strong>{{ m.pref.limit }}%</strong>
      </div>
      <RouterLink to="/plan">调整参数</RouterLink>
    </section>
    <section class="asideFoot" v-else>
      <div class="row"><ShieldCheck :size="18" />公开方法</div>
      <div>数据与计算方法可查</div>
      <RouterLink to="/rules">查看方法与来源</RouterLink>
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
          ><i
            :class="{
              lit:
                route.path === '/gold'
                  ? std.gold.at && !std.goldBusy && !std.gold.failed.length
                  : m.synced && !m.busy,
            }"
          ></i
          >{{ route.path === '/gold' ? std.goldStatus : m.status }}</span
        ><button
          class="icon"
          aria-label="刷新行情"
          title="刷新行情"
          :disabled="route.path === '/gold' ? std.goldBusy : m.busy"
          @click="refresh"
        >
          <RefreshCw
            :size="17"
            :class="{ spin: route.path === '/gold' ? std.goldBusy : m.busy }"
          /></button
        ><RouterLink class="button icon" aria-label="管理个人风险偏好" to="/plan"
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
