// Хөрш үгийн холбоосыг тоолно: node scripts/build-gram.mjs <train.txt> [үгийн тоо] [доод тоо] [гаралт] [доод оноо]
//   → data/gram.tsv: W түгээмэл үг (өөрөө анги), C анги n, B ангиА ангиБ оноо (PMI×10)
// Анги = түгээмэл үг өөрөө, бусад нь төгсгөлийн 3/2 үсгээр (эгшиг зохицлыг нэгтгэж): явсан, ирсэн → ~сaн
import fs from 'node:fs'
const [src, W = 1500, MIN = 12, out = 'data/gram.tsv', VMIN = 5] = process.argv.slice(2)
const lines = fs.readFileSync(src, 'utf8').toLowerCase().split('\n')
const toks = (l) => l.split(/[.!?;:()"«»“”]+/).map((s) => s.match(/[а-яөүё]+|\d+|,/g) ?? []).filter((t) => t.length > 1)
const uni = new Map()
for (const l of lines) for (const t of toks(l)) for (const w of t) uni.set(w, (uni.get(w) ?? 0) + 1)
const top = new Set([...uni].filter(([w]) => /^[а-яөүё]+$/.test(w)).sort((a, b) => b[1] - a[1]).slice(0, +W).map(([w]) => w))
const norm = (w) => w.replace(/[эоө]/g, 'а').replace(/ү/g, 'у')
const sc = new Map()
for (const [w, n] of uni) if (!top.has(w)) for (const k of [3, 2]) { const s = '~' + norm(w).slice(-k); sc.set(s, (sc.get(s) ?? 0) + n) }
const suf = new Set([...sc].filter(([s, n]) => n >= (s.length === 4 ? 300 : 60)).map(([s]) => s))
const cls = (w) => {
  if (/^\d/.test(w)) return '0'
  if (w === ',' || w === '<s>' || w === '</s>' || top.has(w)) return w
  const x = norm(w)
  return suf.has('~' + x.slice(-3)) ? '~' + x.slice(-3) : suf.has('~' + x.slice(-2)) ? '~' + x.slice(-2) : '~'
}
const L = new Map(), R = new Map(), B = new Map()
let N = 0
const memo = new Map()
const c1 = (w) => memo.get(w) ?? (memo.set(w, cls(w)), memo.get(w))
for (const l of lines) for (const t of toks(l)) {
  const s = ['<s>', ...t.map(c1), '</s>']
  for (let i = 1; i < s.length; i++) {
    N++
    L.set(s[i - 1], (L.get(s[i - 1]) ?? 0) + 1); R.set(s[i], (R.get(s[i]) ?? 0) + 1)
    const k = s[i - 1] + '\t' + s[i]; B.set(k, (B.get(k) ?? 0) + 1)
  }
}
const rows = [`W\t${[...top].join(' ')}`, `S\t${[...suf].join(' ')}`]
const by = new Map()
let kept = 0
const put = (a, b, v) => { if (!by.has(a)) by.set(a, []); by.get(a).push([b, v]); kept++ }
// Тохиолдлоос тодорхой олон (эсвэл хүлээгдсэнээс тодорхой цөөн) хослолыг л үлдээнэ
for (const [k, n] of B) {
  const [a, b] = k.split('\t'), e = L.get(a) * R.get(b) / N
  const v = 2 * Math.round(5 * Math.log((n + 1) / (e + 1)))
  if (Math.max(n, e) >= +MIN && Math.abs(v) >= +VMIN) put(a, b, v)
}
for (const [a, la] of L) for (const [b, rb] of R) { const e = la * rb / N; if (e >= +MIN && !B.has(a + '\t' + b)) put(a, b, 2 * Math.round(-5 * Math.log(e + 1))) }
for (const [a, l] of by) {
  const g = new Map()
  for (const [b, v] of l) { if (!g.has(v)) g.set(v, []); g.get(v).push(b) }
  rows.push(`B\t${a}\t${[...g].sort((x, y) => x[0] - y[0]).map(([v, bs]) => v + ' ' + bs.sort().join(' ')).join('|')}`)
}
fs.writeFileSync(out, rows.join('\n') + '\n')
console.log(`${N} хос, ${top.size} үг, ${suf.size} төгсгөл, ${kept} холбоос, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`)
