<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Search, Plus, Check, X, ArrowUpRight } from 'lucide-vue-next'
import { isIndex } from '@core/types'
import { stockRE } from '../../../../packages/market'
import book from '../../../../packages/market/data/name-index.json'
import { useMarket, keyOf } from '../market'
const m = useMarket()
const emit = defineEmits<{ added: [code: string, name: string]; open: [key: string] }>()
const term = ref(''),
  pending = ref(''),
  error = ref(''),
  done = ref('')
const input = ref<HTMLInputElement>()
const names: Record<string, string> = book.names
const normalize = (x: string) => x.normalize('NFKC').replace(/\s+/g, '').toUpperCase()
const needle = computed(() => normalize(term.value).replace(/^(SH|SZ|BJ)(?=\d{6}$)/, ''))
watch(needle, () => {
  error.value = ''
  done.value = ''
})
const held = (code: string) => m.inventory.find((a) => !isIndex(a) && a.code === code)
const index = Object.entries(names).map(([code, name]) => ({ code, name, key: normalize(name) }))
const present = (code: string) => {
  const a = held(code)
  return !!a && m.contains(keyOf(a))
}
const matches = computed(() => {
  const q = needle.value
  if (!q) return []
  if (stockRE.test(q)) return [{ code: q, name: held(q)?.name ?? names[q] ?? '查询股票名称' }]
  const local = m.inventory
    .filter((a) => !isIndex(a))
    .map((a) => ({ code: a.code, name: a.name, key: normalize(a.name) }))
  const results = [...local, ...index]
    .filter((a) => a.code.startsWith(q) || a.key.includes(q))
    .sort(
      (a, b) =>
        Number(b.key === q) - Number(a.key === q) ||
        Number(b.key.startsWith(q)) - Number(a.key.startsWith(q)),
    )
  return Array.from(
    new Map(results.map((a) => [a.code, { code: a.code, name: held(a.code)?.name ?? a.name }])).values(),
  ).slice(0, 6)
})
function reset() {
  term.value = ''
  input.value?.focus()
}
function search() {
  if (!needle.value) return input.value?.focus()
  if (!matches.value.length) {
    error.value = '未找到匹配的股票，请尝试完整六位代码。'
    return
  }
  if (matches.value.length === 1 || normalize(matches.value[0].name) === needle.value)
    select(matches.value[0], false)
  else error.value = '请选择下方的股票。'
}
async function select(item: { code: string; name: string }, add: boolean) {
  if (pending.value) return
  const { code, name } = item,
    original = needle.value
  pending.value = code
  error.value = ''
  try {
    if (!held(code)) await m.lookup(code)
    if (needle.value !== original) return
    const stock = held(code)
    if (!stock) throw Error('missing')
    if (add && stock.name !== name && !stockRE.test(original)) {
      error.value = '证券简称有变动，请核对当前名称和代码后再加入。'
      return
    }
    const id = keyOf(stock)
    if (!add || m.contains(id)) {
      emit('open', id)
      return
    }
    emit('added', id, stock.name)
    done.value = stock.name + '（' + code + '）已加入标的池'
  } catch {
    if (original === needle.value) error.value = '暂未取得该股行情，请核对代码或稍后重试。'
  } finally {
    pending.value = ''
  }
}
</script>
<template>
  <section class="card addStock" aria-label="添加股票">
    <form @submit.prevent="search">
      <label for="newStock"><Plus :size="21" />添加股票</label>
      <div class="field">
        <Search :size="22" /><input
          ref="input"
          id="newStock"
          v-model="term"
          placeholder="搜索股票名称或六位代码"
          autocomplete="off"
          maxlength="30"
          @keydown.esc="reset"
        />
        <button v-if="term" type="button" aria-label="清空添加股票输入" class="plain" @click="reset">
          <X :size="18" />
        </button>
      </div>
      <button class="primary" :disabled="!!pending">搜索</button>
    </form>
    <div v-if="matches.length" class="hits">
      <div v-for="item in matches" :key="item.code" class="hit">
        <button class="plain stock" :disabled="!!pending" @click="select(item, false)">
          <b>{{ item.name }}</b
          ><small>{{ item.code }}</small>
        </button>
        <small v-if="pending === item.code">核对行情中…</small>
        <button
          v-else-if="present(item.code)"
          class="exists"
          :disabled="!!pending"
          @click="select(item, false)"
        >
          <Check :size="15" />已在池中 <ArrowUpRight :size="14" />
        </button>
        <button
          v-else-if="!names[item.code] && !held(item.code)"
          :disabled="!!pending"
          @click="select(item, false)"
        >
          查询详情
        </button>
        <button
          v-else
          class="primary"
          :aria-label="'加入标的池 ' + item.name"
          :disabled="!!pending"
          @click="select(item, true)"
        >
          <Plus :size="16" />加入标的池
        </button>
      </div>
    </div>
    <small v-if="error || done || needle" role="status" :class="{ error }">{{
      error ||
      done ||
      (matches.length
        ? '点击股票名称查看详情，或直接加入标的池。'
        : '未匹配到简称，请输入六位股票代码。')
    }}</small>
  </section>
</template>
<style scoped>
.addStock {
  padding: 17px 22px;
  border-color: #c5e1db;
  background: linear-gradient(110deg, #effaf6, #fff 63%);
}
form,
.field,
label,
.hit,
.hits button {
  display: flex;
  align-items: center;
}
form {
  gap: 12px;
}
label {
  font-size: 18px;
  gap: 6px;
  color: #075e52;
  font-weight: 650;
  white-space: nowrap;
  margin-right: 6px;
}
.field {
  flex: 1;
  min-width: 0;
  gap: 10px;
  background: white;
  border: 1px solid #96c4bb;
  color: #48756f;
  padding: 0 15px;
  border-radius: 11px;
  height: 52px;
}
.field:focus-within {
  box-shadow: 0 0 0 3px #08796b1a;
  border-color: var(--green);
}
.field input {
  flex: 1;
  width: 0;
  min-width: 0;
  border: none;
  outline: none;
  box-shadow: none;
  font-size: 17px;
  padding: 0;
  color: var(--ink);
  background: none;
}
form > .primary {
  height: 52px;
  padding: 0 30px;
  font-size: 16px;
  font-weight: 600;
  border-radius: 11px;
}
.hits {
  margin-top: 12px;
}
.hit {
  justify-content: space-between;
  border-top: 1px solid #d8e9e6;
  gap: 8px;
  padding: 9px 0;
}
.hits button {
  gap: 7px;
}
.stock {
  display: flex;
  flex-wrap: wrap;
  justify-content: start;
  min-width: 0;
  color: var(--ink);
}
.hit button:last-child {
  white-space: nowrap;
  flex-shrink: 0;
}
.exists {
  color: var(--green);
  background: transparent;
  border: 0;
}
[role='status'] {
  display: block;
  margin-top: 7px;
  color: #08685d;
}
[role='status'].error {
  color: #a04723;
}
@media (max-width: 680px) {
  .addStock {
    padding: 13px;
  }
  form {
    flex-wrap: wrap;
    gap: 9px;
  }
  label {
    width: 100%;
    font-size: 16px;
  }
  .field {
    padding: 0 9px;
    height: 46px;
    gap: 6px;
  }
  .field input {
    font-size: 16px;
  }
  form > .primary {
    padding: 0 15px;
    height: 46px;
  }
  .hits button {
    padding: 6px;
    gap: 3px;
    font-size: 13px;
  }
  .stock {
    flex-direction: column;
    align-items: start;
  }
}
</style>
