import { requestBytes, iso } from './transport'
// Only read the known compact CSI BIFF8 layout. Reject a changed format.
export async function dividend(code: string) {
  const b = await requestBytes(
    'https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/file/autofile/indicator/' +
      code +
      'indicator.xls',
  )
  if (b.length > 100000 || b.readUInt32LE(0) !== 0xe011cfd0) throw Error('unexpected format')
  const start = b.indexOf(Uint8Array.from([7, 99, 112, 101, 227, 78, 1, 120]))
  for (let i = Math.max(0, start - 100); i < start && start > 0; i++) {
    if (b.readUInt16LE(i) !== 252 || b.readUInt32LE(i + 8) < 12) continue
    let j = i + 12,
      fields = []
    for (let k = 0; k < 12; k++) {
      let n = b.readUInt16LE(j),
        u = b.at(j + 2)
      if (u > 1 || n > 128) throw Error('unsupported layout')
      j += 3
      fields.push(b.toString(u ? 'utf16le' : 'latin1', j, j + n * (u + 1)))
      j += n * (u + 1)
    }
    if (!fields[8].includes('D/P1') || fields[11] !== code || !/^\d{8}$/.test(fields[10]))
      throw Error('invalid header')
    let at = b.indexOf(Uint8Array.from([253, 0, 10, 0, 1, 0, 0, 0]), j)
    if (at < 0 || b.readUInt32LE(at + 10) !== 10 || b.readUInt32LE(at + 24) !== 11)
      throw Error('invalid row')
    at += 6 * 14 + 2 * 18
    if (b.readUInt16LE(at) !== 515 || b.readUInt16LE(at + 4) !== 1 || b.readUInt16LE(at + 6) !== 8)
      throw Error('missing yield')
    let dy = b.readDoubleLE(at + 10)
    if (!(dy > 0 && dy < 30)) throw Error('invalid yield')
    return { dy, ref: iso(fields[10]) }
  }
  throw Error('missing sheet')
}
