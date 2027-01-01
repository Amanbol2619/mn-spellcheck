// Андуурагддаг хос үг бүрд (хараад/гараад) өгүүлбэрийн ±7 үгээр шийдэх логистик загвар сургана
//   node scripts/build-pick.mjs train <хэсэг> <хэсгийн тоо> <гаралтын хавтас> <wiki train.txt> [бусад.txt …]   (хэсгүүдийг зэрэг ажиллуулж болно)
//   node scripts/build-pick.mjs pack <хэсгийн тоо> <гаралтын хавтас>   → data/pick.bin.br
// Нэмэлт файлууд (Википедиа биш, орчин үеийн бичвэр) хоёр дахин жинтэй
import fs from 'node:fs'
import zlib from 'node:zlib'
import { pickFeats, pickSents, caseSwap, subAlts, gramAlts, FREQ, spell } from '../spell.js'
const KINDS = 'vVьөгтэшждн', MINC = +(process.env.MINC || 40), KEEP = +(process.env.KEEP || 60)
const [mode, ...av] = process.argv.slice(2)
if (mode === 'train') {
  const [sh, ns] = av.slice(0, 2).map(Number), out = av[2], all = [], uni = new Map()
  av.slice(3).forEach((f, i) => { for (const l of new Set(fs.readFileSync(f, 'utf8').split('\n'))) for (const t of pickSents(l)) if (t.length > 2) { all.push([t, i ? 2 : 1]); for (const w of t) uni.set(w, (uni.get(w) ?? 0) + 1) } })
  const h = (s) => { let x = 7; for (const c of s) x = Math.imul(x, 31) + c.charCodeAt(0) | 0; return x >>> 5 }
  const pairs = [], occ = new Map(), seen = new Map(), ids = new Map()
  for (const [w, n] of uni) if (n >= MINC && w.length > 1 && (FREQ.get(w) ?? 0) >= 10) for (const [x, k] of gramAlts(w)) if (KINDS.includes(k) && w < x && (uni.get(x) ?? 0) >= MINC && h(w + x) % ns === sh) { pairs.push([w, x]); occ.set(w, []); occ.set(x, []) }
  const near = new Set(pairs.map((p) => p.join(' ')))
  for (const [w, n] of uni) if (n >= 15 && w.length > 2 && FREQ.has(w) && spell(w)) for (const x of subAlts(w)) if (uni.get(x) >= 200 && h(w < x ? w + x : x + w) % ns === sh && !near.has(w + ' ' + x) && !near.has(x + ' ' + w)) { near.add(w + ' ' + x); pairs.push([w, x, 1]); occ.has(w) || occ.set(w, []); occ.has(x) || occ.set(x, []) } // үсэг солигдсон
  if (!sh) { pairs.push(['-г', '-н']); occ.set('-г', []); occ.set('-н', []) } // -ийг/-ийн: бүх үгэнд нэг загвар
  const id = (f) => { let i = ids.get(f); if (i === undefined) ids.set(f, i = ids.size); return i }
  let sd = 12345
  const rnd = () => { sd ^= sd << 13; sd ^= sd >>> 17; sd ^= sd << 5; return (sd >>> 0) / 4294967296 }
  for (const [t, k] of all) for (let i = 0; i < t.length; i++) for (const w of !sh && caseSwap(t[i]) && FREQ.has(caseSwap(t[i])) ? [t[i], '-' + t[i].slice(-1)] : [t[i]]) {
    const o = occ.get(w), CAP = w[0] === '-' ? 40000 : +(process.env.CAP || 1500)
    if (!o) continue
    const c = (seen.get(w) ?? 0) + 1
    seen.set(w, c)
    if (o.length < CAP) o.push([t, i, k])
    else { const r = Math.floor(rnd() * c / (k > 1 ? 3 : 1)); if (r < CAP) o[r] = [t, i, k] }
  }
  for (const o of occ.values()) for (let j = 0; j < o.length; j++) { const [t, i, k] = o[j]; o[j] = { f: Int32Array.from(pickFeats(t, i), id), k } }
  const inv = [...ids.keys()], W = new Float64Array(ids.size), G = new Float64Array(ids.size), res = []
  const score = (o, b) => { let z = b; for (const f of o.f) z += W[f]; return z }
  const train = (A, B) => { // B = 1
    const D = [...A.map((o) => [o, 0, .5 / A.length]), ...B.map((o) => [o, 1, .5 / B.length])], n = D.length, used = new Set()
    let b = 0, gb = 1e-2
    for (const [o] of D) for (const f of o.f) used.add(f)
    for (const f of used) { W[f] = 0; G[f] = 1e-2 }
    for (let e = 0; e < 6; e++) {
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [D[i], D[j]] = [D[j], D[i]] }
      for (const [o, y, w] of D) {
        const g = (1 / (1 + Math.exp(-score(o, b))) - y) * Math.min(8, w * n) * o.k
        gb += g * g; b -= .15 * g / Math.sqrt(gb)
        for (const f of o.f) { const q = g + 2e-3 * W[f]; G[f] += q * q; W[f] -= .15 * q / Math.sqrt(G[f]) }
      }
    }
    return [b, used]
  }
  const part = (X, dev) => X.filter((_, i) => (i % 4 === 0) === dev)
  for (const [a, x, sub] of pairs) {
    const A = occ.get(a), B = occ.get(x), cn = new Map()
    let [b, used] = train(A, B)
    for (const X of [A, B]) for (const o of X) for (const f of o.f) cn.set(f, (cn.get(f) ?? 0) + 1 / X.length)
    // олон таардаг, хүчтэй онцлогийг үлдээгээд дахин сургана
    const val = (f) => Math.abs(W[f]) * Math.sqrt(cn.get(f)), keep = new Set([...used].map((f) => [f, val(f)]).sort((p, q) => q[1] - p[1]).slice(0, a[0] === '-' ? 2500 : sub ? KEEP * .6 : KEEP).map((e) => e[0]))
    const cut = (X) => X.map((o) => ({ f: o.f.filter((f) => keep.has(f)), k: o.k })), A1 = cut(A), B1 = cut(B)
    ;[b] = train(part(A1, false), part(B1, false))
    // Сургаагүй хэсэг дээр: зөв үгийн 1% нь давдаг оноо
    const q99 = (X, s) => { const z = part(X, true).map((o) => s * score(o, b)).sort((p, q) => q - p); return Math.max(0, z[Math.floor(z.length * .01)] ?? 3) }
    const rec = (X, s, m) => { const z = part(X, true).map((o) => s * score(o, b)); return z.filter((v) => v - m * .5 > 3).length / (z.length || 1) }
    const qa = q99(A1, 1), qx = q99(B1, -1)
    if ((sub ? rec(B1, 1, qa) - .15 : Math.max(rec(B1, 1, qa), rec(A1, -1, qx))) < +(process.env.MINREC || .1)) continue // ялгаж чадахгүй хос
    ;[b, used] = train(A1, B1)
    res.push([a, x, b, qa, qx, [...used].map((f) => [inv[f], W[f]])])
  }
  fs.writeFileSync(`${out}/pick${sh}.json`, JSON.stringify(res))
  console.log(sh, 'хос', pairs.length, 'үлдсэн', res.length)
} else {
  const P = [], df = new Map(), lo = [], wt = [], hd = []
  for (let i = 0; i < +av[0]; i++) P.push(...JSON.parse(fs.readFileSync(`${av[1]}/pick${i}.json`, 'utf8')))
  P.sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : p[1] < q[1] ? -1 : 1))
  const q8 = (v, m) => Math.max(-m, Math.min(m, Math.round(v * 8)))
  for (const p of P) { p[5] = p[5].filter(([, v]) => q8(v, 100)); for (const [f] of p[5]) df.set(f, (df.get(f) ?? 0) + 1) }
  const F = [...df].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((e) => e[0]), ix = new Map(F.map((f, i) => [f, i]))
  for (const [, , b, qa, qx, w] of P) {
    hd.push(w.length & 255, w.length >> 8, q8(b, 127) + 128, Math.min(255, Math.round(qa * 8)), Math.min(255, Math.round(qx * 8)))
    let q = 0
    for (const [i, v] of w.map(([f, v]) => [ix.get(f), q8(v, 100)]).sort((m, n) => m[0] - n[0])) { let d = i - q; q = i; while (d > 127) { lo.push((d & 127) | 128); d >>= 7 } lo.push(d); wt.push(v + 128) }
  }
  const txt = Buffer.from(P.map((p) => p[0] + ' ' + p[1]).join('\n') + '\t' + F.join('\n')), n = Buffer.alloc(16)
  ;[txt.length, hd.length, wt.length, lo.length].forEach((v, i) => n.writeUInt32LE(v, i * 4))
  const z = zlib.brotliCompressSync(Buffer.concat([n, txt, Buffer.from(hd), Buffer.from(wt), Buffer.from(lo)]), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } })
  fs.writeFileSync(new URL('../data/pick.bin.br', import.meta.url), z)
  console.log('хос', P.length, 'онцлог', F.length, 'жин', wt.length, 'байт', z.length)
}
