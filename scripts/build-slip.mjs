// Ховор хэлбэр алдаа мөн эсэхийг үнэлэх жижиг загвар (spell.js SL_W). Зөв бичвэрт нэг үсгийн алдаа санамсаргүй хийж сургана.
// node scripts/build-slip.mjs collect <i> <n> <хавтас> <бичвэр.txt>...   дараа нь: node scripts/build-slip.mjs fit <n> <хавтас>
import fs from 'node:fs'
// COMMON=1: түгээмэл үг (давтамж > 60) өөр түгээмэл үг болсон алдаа (CM_W)
import { check, spell, FREQ, slipTrace } from '../spell.js'
const [cmd, ...A] = process.argv.slice(2)
if (cmd === 'collect') {
  const [i, n, dir, ...files] = A, CM = !!process.env.COMMON, H = CM ? 'g' : process.env.RARE ? 'r' : 'f', MAX = +(process.env.MAX || 9000)
  const L = files.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n')).filter((s) => s.length > 25 && s.length < 220).filter((_, k) => k % +n === +i)
  let sd = 77 + +i * 131
  const rnd = (m) => { sd ^= sd << 13; sd ^= sd >>> 17; sd ^= sd << 5; return (sd >>> 0) % m }
  const near = {}, put = (w, a, l, t) => w.slice(0, a) + t + w.slice(a + l), AB = [...'абвгдезийклмнопөрстуүхцчшыьэюя']
  ;['фцужэнгшүзкъ', 'йыбөахролдп', 'ячёсмитьвю'].forEach((r, y, R) => [...r].forEach((c, x) => { for (const [dy, dx] of [[0, 1], [1, 0], [1, -1]]) { const d = R[y + dy]?.[x + dx]; if (d) { (near[c] ??= []).push(d); (near[d] ??= []).push(c) } } }))
  const G = [(w) => [...w].flatMap((c, k) => (near[c] ?? []).map((d) => put(w, k, 1, d))), (w) => [...w].flatMap((c, k) => AB.map((d) => put(w, k, 1, d))), (w) => [...w].map((c, k) => put(w, k, 1, '')), (w) => [...w].flatMap((c, k) => [c, ...(near[c] ?? [])].map((d) => put(w, k, 0, d))), (w) => [...w].slice(1).map((c, k) => put(w, k, 2, c + w[k]))]
  const rows = []
  let words = 0
  for (let q = 0, st = Math.max(1, Math.floor(L.length / MAX)); q < L.length; q += st) {
    const s = L[q]
    words += s.split(/\s+/).length
    slipTrace[H] = (w, c) => rows.push([0, w, c.map((x) => x[0]), c.map((x) => x[1].map((v) => +v.toFixed(3)))])
    check(s)
    const T = [...s.matchAll(/(?<=[ ,])[а-яөүё]{3,}(?=[ ,.])/g)]
    for (let a = 0; a < 6 && T.length; a++) {
      const t = T[rnd(T.length)], w = t[0], c = [...new Set(G[rnd(5)](w))].filter((x) => x !== w && x.length > 1 && spell(x) && ((FREQ.get(x) ?? 0) > 60) === CM)
      if (!c.length) continue
      const b = c[rnd(c.length)]
      slipTrace[H] = (v, d) => { if (v === b && d.some((x) => x[0] === w)) rows.push([1 + d.findIndex((x) => x[0] === w), b, d.map((x) => x[0]), d.map((x) => x[1].map((y) => +y.toFixed(3)))]) }
      check(put(s, t.index, w.length, b))
      break
    }
  }
  fs.writeFileSync(`${dir}/slip${i}.json`, JSON.stringify({ words, rows }))
  console.log(i, 'үг', words, 'мөр', rows.length, 'алдаа', rows.filter((r) => r[0]).length)
} else {
  const [n, dir] = A, D = Array.from({ length: +n }, (_, i) => JSON.parse(fs.readFileSync(`${dir}/slip${i}.json`)))
  const tr = D.slice(1).flatMap((d) => d.rows), te = D[0].rows, m = tr[0][3][0].length, W = new Float64Array(m), g2 = new Float64Array(m).fill(1e-6), C = +(process.env.NEG || 4)
  const dot = (q) => { let z = 0; for (let i = 0; i < m; i++) z += q[i] * W[i]; return z }
  for (let ep = 0; ep < +(process.env.EP || 30); ep++) for (const [y, , , F] of tr) {
    // нэг мөрөнд: "алдаа биш" (оноо 0) болон нэр дэвшигч бүрийн дунд softmax
    const z = F.map(dot), mx = Math.max(0, ...z), e = z.map((v) => Math.exp(v - mx)), t = Math.exp(-mx) + e.reduce((a, b) => a + b, 0), wt = y ? 1 : C
    const G = new Float64Array(m)
    F.forEach((q, k) => { const d = wt * (e[k] / t - (y === k + 1 ? 1 : 0)); for (let i = 0; i < m; i++) if (q[i]) G[i] += d * q[i] })
    for (let i = 0; i < m; i++) { const d = G[i] + 1e-5 * W[i]; g2[i] += d * d; W[i] -= (+(process.env.LR || 0.3) * d) / Math.sqrt(g2[i]) }
  }
  const P = te.filter((r) => r[0]), N = te.filter((r) => !r[0]), best = (r) => { const z = r[3].map(dot), k = z.indexOf(Math.max(...z)); return [z[k], k] }
  for (const T of [0, 1, 1.5, 2, 2.5, 3, 4, 5, 6]) console.log('босго', T, 'барьсан', ((100 * P.filter((r) => best(r)[0] > T).length) / P.length).toFixed(1) + '%', 'зөв', ((100 * P.filter((r) => { const [z, k] = best(r); return z > T && k === r[0] - 1 }).length) / P.length).toFixed(1) + '%', 'худал/10к үг', ((1e4 * N.filter((r) => best(r)[0] > T).length) / D[0].words).toFixed(2))
  console.log('const SL_W = [' + [...W].map((v) => +v.toFixed(3)).join(', ') + ']')
  if (process.env.SHOW) console.log(N.map((r) => [...best(r), r]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, +process.env.SHOW).map(([z, k, r]) => `${r[1]}→${r[2][k]} ${z.toFixed(1)}`).join(', '))
}
