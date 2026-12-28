// Кирилл үсэг → монгол бичгийн тэмдэгтийн магадлалын хүснэгт → data/mongol-align.js
// Тольд байхгүй үгийн бичлэгийг ижил төстэй үгсээс таамаглахад (mongol-bichig.js, similar) хэрэглэнэ. Толь өөрчлөгдвөл дахин ажиллуулна
import fs from 'node:fs'
const out = new URL('../data/mongol-align.js', import.meta.url)
if (!fs.existsSync(out)) fs.writeFileSync(out, "export default ''\n")
const { _internal: { trainPairs } } = await import('../mongol-bichig.js')
const pairs = trainPairs()
const LET = { 1: 'ᠠᠭ', 2: 'ᠡᠭ', 3: 'ᠣᠤᠭ', 4: 'ᠥᠦᠭ', 5: 'ᠤᠭᠠᠣ', 6: 'ᠦᠭᠡᠥ', 7: 'ᠢᠡᠭ', а: 'ᠠ', э: 'ᠡ', и: 'ᠢ', о: 'ᠣᠤ', у: 'ᠤ', ө: 'ᠥᠦ', ү: 'ᠦ', н: 'ᠨᠩ', б: 'ᠪ', п: 'ᠫ', х: 'ᠬ', г: 'ᠭ', м: 'ᠮ', л: 'ᠯ', с: 'ᠰ', ш: 'ᠱᠰ', т: 'ᠲᠳ', д: 'ᠳᠲ', ч: 'ᠴ', ж: 'ᠵ', й: 'ᠢ', р: 'ᠷ', в: 'ᠪᠸ', ц: 'ᠴᠼ', з: 'ᠵᠽ', ф: 'ᠹ', к: 'ᠺᠻ', ы: 'ᠢ', ь: 'ᠢ', я: 'ᠶ', е: 'ᠶᠧ', ё: 'ᠶ', ю: 'ᠶ', щ: 'ᠱ' }
const prior = (a, o) => {
  if (!o) return -3
  const h = LET[a] ?? '', len = /\d/.test(a) ? Math.max(0, o.length - 3) : Math.abs(o.length - 1)
  return -len * 1.5 + (h.includes(o[0]) ? 0 : [...o].some((z) => h.includes(z)) ? -2 : -5)
}
let P = null
for (let it = 0; it < 6; it++) {
  const cnt = new Map(), tot = new Map()
  for (const [c, x] of pairs) {
    const n = c.length, k = x.length
    const D = Array.from({ length: n + 1 }, () => new Float64Array(k + 1).fill(-1e9)), B = Array.from({ length: n + 1 }, () => new Int8Array(k + 1))
    D[0][0] = 0
    for (let i = 0; i < n; i++) for (let j = 0; j <= k; j++) if (D[i][j] > -1e8) for (let q = 0; q <= 5 && j + q <= k; q++) {
      const o = x.slice(j, j + q), s = D[i][j] + prior(c[i], o) + (P ? 0.7 * (P.get(c[i] + o) ?? -12) : 0)
      if (s > D[i + 1][j + q]) { D[i + 1][j + q] = s; B[i + 1][j + q] = q }
    }
    if (D[n][k] < -1e8) continue
    for (let i = n, j = k; i > 0; i--) {
      const q = B[i][j], kk = c[i - 1] + x.slice(j - q, j)
      j -= q
      cnt.set(kk, (cnt.get(kk) ?? 0) + 1); tot.set(c[i - 1], (tot.get(c[i - 1]) ?? 0) + 1)
    }
  }
  P = new Map([...cnt].map(([kk, v]) => [kk, Math.log(v / tot.get(kk[0]))]))
}
const rows = [...P].filter(([, p]) => p > -7.5).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([kk, p]) => kk + ' ' + Math.round(-p * 10))
fs.writeFileSync(out, '// Үсгийн зэрэгцүүлэлт (scripts/build-mongol-align.mjs), CC BY-SA 4.0\nexport default ' + JSON.stringify(rows.join('\n')) + '\n')
console.log('rows', rows.length)
