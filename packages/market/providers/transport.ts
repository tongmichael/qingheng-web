export function iso(d: string) {
  return String(d).replace(/^(\d{4})(\d\d)(\d\d).*$/, '$1-$2-$3')
}
async function bytes(url: string) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8500),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!res.ok) throw Error('上游行情暂不可用')
  return res.arrayBuffer()
}
export async function fetchURL(url: string, encoding = 'utf-8') {
  return new TextDecoder(encoding).decode(await bytes(url))
}
export async function requestBytes(url: string) {
  const raw = await bytes(url),
    b = new Uint8Array(raw),
    view = new DataView(raw)
  return {
    at: (i: number) => b[i],
    length: b.length,
    readUInt16LE: (i: number) => view.getUint16(i, true),
    readUInt32LE: (i: number) => view.getUint32(i, true),
    readDoubleLE: (i: number) => view.getFloat64(i, true),
    toString: (enc: string, i: number, j: number) =>
      new TextDecoder(enc === 'utf16le' ? 'utf-16le' : 'windows-1252').decode(b.subarray(i, j)),
    indexOf: (arr: Uint8Array, i = 0) =>
      b.findIndex((v, k) => k >= i && v === arr[0] && arr.every((z, n) => b[k + n] === z)),
  }
}
