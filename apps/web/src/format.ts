export function fmt(x: number | null | undefined, d = 2) {
  return x == null || !Number.isFinite(x)
    ? '—'
    : x.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d })
}
export const percent = (x: number | null, d = 2) => (x == null ? '—' : fmt(x, d) + '%')
export function pct(x: number | null | undefined, d = 2) {
  return x == null ? '—' : (x > 0 ? '+' : '') + fmt(x, d) + '%'
}
export const cash = (x: number, d = 2) => '¥' + fmt(x, d)
export const tone = (n?: number | null) => (!n ? '' : n > 0 ? 'up' : 'down')
export const badge = (s: string) =>
  ({
    估值过低: 'good',
    估值偏低: 'near',
    估值合理: 'observe',
    估值偏高: 'warn',
    估值过高: 'hot',
    倍数分歧: 'split',
    盈利待核: 'wait',
    无法评估: 'wait',
    暂不适用: 'neutral',
  })[s] ?? ''
export function csv(name: string, rows: unknown[][]) {
  const encode = (x: unknown) => {
    const v = String(x ?? '')
    return (
      '"' + (typeof x === 'string' && /^\s*[=+\-@]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"'
    )
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob(['\ufeff' + rows.map((row) => row.map(encode).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  link.download = name + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
