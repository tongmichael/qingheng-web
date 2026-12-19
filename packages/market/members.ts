import { iso } from './providers/transport'
export const indices = [
  { code: '000300', name: '沪深300', size: 300 },
  { code: '000922', name: '中证红利', size: 100 },
  { code: 'H30269', name: '红利低波', size: 50 },
  { code: '930955', name: '红利低波100', size: 100 },
] as const
export type IndexInfo = (typeof indices)[number]
export type Members = { id: string; date: string; members: string[]; fallback?: boolean }
export const consUrl = (code: string) =>
  'https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/file/autofile/cons/' +
  code +
  'cons.xls'
// Read only the fixed CSI export: verify the SST header, BIFF continuation
// boundaries, export date, exact index id, ordered codes and sample count.
export function parseMembers(raw: ArrayBuffer, s: IndexInfo): Members {
  const a = new Uint8Array(raw),
    v = new DataView(raw)
  const word = (i: number) => v.getUint16(i, true)
  if (a.length > 160000 || v.getUint32(0, true) !== 0xe011cfd0) throw Error('文件格式异常')
  let pos = 0
  for (let i = 1000; i < Math.min(5000, a.length - 18); i++) {
    if (word(i) === 252 && v.getUint32(i + 4, true) === (s.size + 1) * 9 && word(i + 12) === 6) {
      pos = i
      break
    }
  }
  if (!pos) throw Error('找不到样本目录')
  const count = v.getUint32(pos + 8, true)
  if (count > 4000) throw Error('样本格式异常')
  let end = pos + 4 + word(pos + 2),
    p = pos + 12
  function next() {
    if (p !== end || word(end) !== 60) throw Error('数据截断')
    p = end + 4
    end = p + word(end + 2)
  }
  const strings: string[] = []
  for (let n = 0; n < count; n++) {
    if (p === end) next()
    const len = word(p)
    let flag = a[p + 2],
      txt = ''
    p += 3
    if (len > 1024) throw Error('字段过长')
    for (let i = 0; i < len; i++) {
      if (p === end) {
        next()
        flag = a[p++]
      }
      if (flag > 1 || p + flag >= end) throw Error('字库格式变化')
      txt += String.fromCharCode(flag ? word(p) : a[p])
      p += flag + 1
    }
    strings.push(txt)
  }
  if (strings[10] !== s.code || !/^\d{8}$/.test(strings[9]) || !strings[0].includes('日期'))
    throw Error('样本来源不匹配')
  const date = iso(strings[9]),
    members = strings.slice(13).filter((x) => /^\d{6}$/.test(x))
  if (
    !Number.isFinite(Date.parse(date)) ||
    Date.parse(date) > Date.now() + 28800000 ||
    members.length !== s.size ||
    members.some((x, i) => i > 0 && x <= members[i - 1])
  )
    throw Error('样本数量或顺序变化')
  return { id: s.code, date, members }
}
export async function fetchMembers(s: IndexInfo) {
  const r = await fetch(consUrl(s.code), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(10000),
  })
  if (!r.ok) throw Error('样本暂不可用')
  return parseMembers(await r.arrayBuffer(), s)
}
