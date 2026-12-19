import type { IndustrySnapshot } from './industry-value'
export type Point = [string, number]
export type Price = {
  code: string
  name: string
  date: string
  close: number
  fund?: boolean
  fallback?: boolean
}
export interface Quote extends Price {
  time: string
  change: number | null
  top: number | null
  bottom: number | null
  turn: number | null
  volume: number | null
  cap: number | null
  dy: number | null
  pb: number | null
  pe: number | null
  open: number | null
}
export interface Report {
  date: string
  notice: string
  revenue: number | null
  profit: number | null
  roe: number | null
  growth: number | null
  sales: number | null
  cash: number | null
  eps: number | null
  margin: number | null
}
export interface Asset extends Price {
  valuationRows?: IndustrySnapshot[]
  ytd?: number | null
  quoteOnly?: boolean
  group: string
  sector?: string
  etf?: string
  series: Point[]
  pes: [string, number | null][]
  pe: number | null
  pb: number | null
  dy: number | null
  rank: number | null
  p20: number | null
  p50: number | null
  p80: number | null
  days: number
  peDate: string
  ref: string
  pbDate?: string
  quote: Quote | null
  reports?: Report[]
}
export type Benchmark = Price & { series: Point[]; quote: Quote }
export interface Pool {
  benchmark: Benchmark
  rows: Asset[]
  funds: Price[]
  at: number
}
export type ReturnRow = [string, number, number, number]
export interface Holding extends Price {
  qty: number
  basis: number
}
export type Side = 'buy' | 'sell'
export interface Fill {
  code: string
  name: string
  price: number
  date: string
  side: Side
  qty: number
  value: number
  fee: number
  realized: number
  time: number
  reason: string
  net: number
  cash: number
  weight: number
}
export interface Account {
  start: number
  cash: number
  holdings: Record<string, Holding>
  logs: Fill[]
  version: number
}
export type Settings = {
  amount: number
  max: number
  limit: number
  batch: number
  benchmark: number
}
export const isIndex = (x: Asset) => x.group === '宽基' || x.group === '红利'
export const defaults: Settings = {
  amount: 400000,
  max: 15,
  limit: 15,
  batch: 6,
  benchmark: 1.5,
}
