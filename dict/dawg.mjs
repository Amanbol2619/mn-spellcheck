// Бүх хэлбэрийг багтаасан минимал автомат (DAWG): 4 сая хэлбэр ~хэдэн зуун КБ, санах ойд хэдхэн МБ.
// Ирмэг бүр 32 бит: үсэг 6, төгсгөл 1, сүүлчийн ирмэг 1, дараагийн зангилаа 24.
export const ABC = 'абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя'
const CODE = new Map([...ABC].map((c, i) => [c, i + 1]))
// words: эрэмбэлэгдсэн, давхардалгүй
export function buildDawg(words) {
  const reg = new Map(), out = [0] // 0 = хүүхэдгүй зангилаа
  const close = (n) => { // n = [[код, төгсгөл, дараах], ...]
    if (!n.length) return 0
    let k = ''
    const e = n.map(([c, f, t], i) => ((t << 8) | (i === n.length - 1 ? 128 : 0) | (f ? 64 : 0) | c) >>> 0)
    for (const x of e) k += x.toString(36) + ','
    let id = reg.get(k)
    if (id === undefined) { id = out.length; if (id >= 1 << 24) throw new Error('автомат хэт том'); for (const x of e) out.push(x); reg.set(k, id) }
    return id
  }
  const path = [[]] // гүн бүрийн нээлттэй зангилаа
  let prev = []
  for (const w of words) {
    const c = [...w].map((x) => CODE.get(x))
    if (!c.length || c.includes(undefined)) continue
    let p = 0
    while (p < c.length && p < prev.length && c[p] === prev[p]) p++
    for (let d = prev.length; d > p; d--) path[d - 1].at(-1)[2] = close(path[d])
    path.length = p + 1
    for (let i = p; i < c.length; i++) { path[i].push([c[i], i === c.length - 1, 0]); path[i + 1] = [] }
    prev = c
  }
  for (let d = prev.length; d > 0; d--) path[d - 1].at(-1)[2] = close(path[d])
  out[0] = close(path[0]) // эхлэл
  return Uint32Array.from(out)
}
export function has(g, w) {
  let n = g[0], fin = false
  for (const ch of w) {
    const c = CODE.get(ch)
    if (!c || !n) return false
    let i = n
    while ((g[i] & 63) !== c) { if (g[i] & 128) return false; i++ }
    fin = (g[i] & 64) !== 0
    n = g[i] >>> 8
  }
  return fin
}
// Автомат дахь бүх үг
export function* walk(g, n = g[0], p = '') {
  if (n) for (let i = n; ; i++) { const w = p + ABC[(g[i] & 63) - 1]; if (g[i] & 64) yield w; yield* walk(g, g[i] >>> 8, w); if (g[i] & 128) break }
}
