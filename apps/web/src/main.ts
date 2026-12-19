import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import Market from './pages/Market.vue'
import './style.css'
import './signals.css'
const legacy = new URLSearchParams(location.search).get('symbol')
if (legacy && /^\d{6}$/.test(legacy))
  history.replaceState(null, '', location.pathname + '#/market/' + legacy)
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/market/:code?', component: Market },
    { path: '/paper/:code?', component: () => import('./pages/Paper.vue') },
    { path: '/lab', component: () => import('./pages/Lab.vue') },
    { path: '/plan', component: () => import('./pages/Plan.vue') },
    { path: '/rules', component: () => import('./pages/Rules.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/market' },
  ],
  scrollBehavior: (to, from) => (to.matched[0] === from.matched[0] ? false : { top: 0 }),
})
createApp(App).use(createPinia()).use(router).mount('#app')
