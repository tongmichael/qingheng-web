import type { Account, Price, Side } from './types'
export const createAccount = (start = 100000): Account => ({
  start,
  cash: start,
  holdings: {},
  logs: [],
  version: 0,
})
export const money = (x: number) => Math.round(x * 100) / 100
export function processOrder(
  acc: Account,
  stock: Price,
  side: Side,
  qty: number,
  maxPct: number,
  reason = '',
  time = Date.now(),
  locked = false,
) {
  const a: Account = { ...acc, holdings: { ...acc.holdings }, logs: [...acc.logs] },
    { code, name, close: price, date } = stock
  if (
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isSafeInteger(qty) ||
    qty < 100 ||
    qty % 100 !== 0 ||
    !['buy', 'sell'].includes(side)
  )
    throw Error('请输入 100 的正整数倍')
  if (!Number.isFinite(maxPct) || maxPct < 0 || maxPct > 100 || !/^[0-9]{6}$/.test(code))
    throw Error('无效参数')
  const prev = a.holdings[code] || { qty: 0, basis: 0, code, name, date, close: price }
  const value = money(price * qty),
    fee = money(Math.max(5, value * 0.0003) + (side === 'sell' && !stock.fund ? value * 0.0005 : 0))
  const buy = side === 'buy',
    change = money(value * (buy ? -1 : 1) - fee)
  if (buy && a.cash + change < 0) throw Error('可用资金不足，试试减少数量')
  if (!buy && qty > prev.qty) throw Error('卖出数量不能超过当前持仓')
  if (
    !buy &&
    locked &&
    qty >
      prev.qty -
        a.logs
          .filter((z) => z.code === code && z.date === date && z.side === 'buy')
          .reduce((s, x) => s + x.qty, 0)
  )
    throw Error('按模拟 T+1 规则，当前行情日买入的份额不能卖出')
  if (a.cash + change < 0) throw Error('可用现金不足以支付费用')
  let basis = buy ? 0 : money((prev.basis * qty) / prev.qty),
    realized = buy ? 0 : money(change - basis)
  const next = {
    code,
    name,
    date,
    close: price,
    qty: prev.qty + (buy ? qty : -qty),
    basis: money(prev.basis + (buy ? -change : -basis)),
  }
  if (next.qty) a.holdings[code] = next
  else delete a.holdings[code]
  a.cash = money(a.cash + change)
  const exposure = Object.values(a.holdings).reduce((sum, x) => sum + x.qty * x.close, 0),
    net = money(a.cash + exposure),
    weight = (100 * exposure) / net
  if (buy && weight > maxPct + 1e-8)
    throw Error('交易后权益占比 ' + weight.toFixed(1) + '%，超过 ' + maxPct + '% 上限。请减少数量。')
  const entry = {
    code,
    name,
    price,
    date,
    side,
    qty,
    value,
    fee,
    realized,
    time,
    reason,
    net,
    cash: a.cash,
    weight,
  }
  a.logs.push(entry)
  a.version++
  return a
}
