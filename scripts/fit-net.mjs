// build-slip.mjs-ийн цуглуулсан мөрөөр нэг далд давхаргатай жижиг сүлжээ сургана: node scripts/fit-net.mjs <n> <хавтас> <гаралт.json>
// H=далд нэгж NEG=зөв үгийн жин EP=давталт DROP=хаях онцлогууд
import fs from 'node:fs'
const [n, dir, out] = process.argv.slice(2), H = +(process.env.H || 16), NEG = +(process.env.NEG || 3), EP = +(process.env.EP || 6), LR = +(process.env.LR || 0.03)
const load = (i) => JSON.parse(fs.readFileSync(`${dir}/slip${i}.json`))
const pack = (ds) => {
  const R = ds.flatMap((d) => d.rows.map((r) => [r[0], r[1], r[2], Float32Array.from(r[3].flat())]))
  return { R, words: ds.reduce((a, d) => a + d.words, 0), m: ds[0].rows[0][3][0].length }
}
const te = pack([load(0), load(1)]), tr = pack(Array.from({ length: +n - 2 }, (_, i) => load(i + 2))), m = tr.m
const mu = new Float64Array(m), sd = new Float64Array(m); let c = 0
for (const r of tr.R) for (let a = 0; a < r[3].length; a += m) { c++; for (let j = 0; j < m; j++) { mu[j] += r[3][a + j]; sd[j] += r[3][a + j] ** 2 } }
for (let j = 0; j < m; j++) { mu[j] /= c; sd[j] = Math.sqrt(Math.max(0, sd[j] / c - mu[j] ** 2)) || 1 }
for (const D of [tr, te]) for (const r of D.R) for (let a = 0; a < r[3].length; a += m) for (let j = 0; j < m; j++) r[3][a + j] = Math.max(-6, Math.min(6, (r[3][a + j] - mu[j]) / sd[j]))
let s0 = 9; const rnd = () => { s0 ^= s0 << 13; s0 ^= s0 >>> 17; s0 ^= s0 << 5; return (s0 >>> 0) / 4294967296 }
const P = m * H + H + H + m + 1, W = new Float32Array(P), g2 = new Float32Array(P).fill(1e-4), G = new Float32Array(P), oB = m * H, oV = oB + H, oS = oV + H, oC = oS + m
for (let i = 0; i < m * H; i++) W[i] = (rnd() - 0.5) * 2 / Math.sqrt(m)
for (let i = oV; i < oS; i++) W[i] = (rnd() - 0.5) * 0.5
W[oC] = -3
const hid = new Float32Array(H * 400)
const fwd = (F, a, k) => { let z = W[oC]; for (let j = 0; j < m; j++) z += W[oS + j] * F[a + j]; for (let h = 0; h < H; h++) { let v = W[oB + h]; const o = h * m; for (let j = 0; j < m; j++) v += W[o + j] * F[a + j]; v = v > 0 ? v : 0; hid[k * H + h] = v; z += v * W[oV + h] } return z }
const evalTe = () => {
  const B = te.R.map((r) => { let b = -99, k = 0; for (let i = 0; i < r[2].length; i++) { const z = fwd(r[3], i * m, 0); if (z > b) { b = z; k = i } } return [r[0], b, k, r] })
  const neg = B.filter((b) => !b[0]).map((b) => b[1]).sort((x, y) => y - x), pos = B.filter((b) => b[0])
  return [[0.5, 0], [1, 0], [2, 0], [3, 0], [5, 0]].map(([f]) => { const T = neg[Math.floor(f * te.words / 1e4)]; return `${f}/10к: ${(100 * pos.filter((b) => b[1] > T && b[2] === b[0] - 1).length / pos.length).toFixed(1)}% (T=${T.toFixed(2)})` }).join('  ')
}
const ix = Int32Array.from(tr.R, (_, i) => i), z = new Float64Array(400)
for (let ep = 0; ep < EP; ep++) {
  for (let i = ix.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = ix[i]; ix[i] = ix[j]; ix[j] = t }
  const lr = LR * (1 - ep / EP * 0.8)
  let b = 0
  for (const q of ix) {
    const r = tr.R[q], F = r[3], K = r[2].length, y = r[0], wt = y ? 1 : NEG
    let mx = 0; for (let k = 0; k < K; k++) { z[k] = fwd(F, k * m, k); if (z[k] > mx) mx = z[k] }
    let t = Math.exp(-mx); for (let k = 0; k < K; k++) t += z[k] = Math.exp(z[k] - mx)
    for (let k = 0; k < K; k++) {
      const d = wt * (z[k] / t - (y === k + 1 ? 1 : 0)); if (Math.abs(d) < 1e-4) continue
      const a = k * m; G[oC] += d
      for (let j = 0; j < m; j++) G[oS + j] += d * F[a + j]
      for (let h = 0; h < H; h++) { const v = hid[k * H + h]; if (!v) continue; G[oV + h] += d * v; const e = d * W[oV + h], o = h * m; G[oB + h] += e; for (let j = 0; j < m; j++) G[o + j] += e * F[a + j] }
    }
    if (++b % 32 === 0) for (let i = 0; i < P; i++) if (G[i]) { const d = G[i] + 1e-4 * W[i]; g2[i] += d * d; W[i] -= lr * d / Math.sqrt(g2[i]); G[i] = 0 }
  }
  if (ep === EP - 1 || ep % 2) console.log('H', H, 'NEG', NEG, 'эргэлт', ep + 1, evalTe())
}
// хэмжүүрийг жинд шингээнэ: оролтыг хэвийнчлэхгүйгээр ашиглах боломжтой
fs.writeFileSync(out, JSON.stringify({ m, H, mu: [...mu].map((v) => +v.toFixed(4)), sd: [...sd].map((v) => +v.toFixed(4)), W: [...W].map((v) => +v.toFixed(3)) }))
