// Саналын эрэмбийн жижиг сүлжээ: node scripts/fit-rank.mjs <мөрийн угтвар> <хэсгийн тоо> <гаралт.json>
// мөр: {rows: [[төрөл, зөв саналын дугаар, [[онцлог…] санал бүрд]]]}. H=далд нэгж EP=давталт TE=шалгах хэсгийн тоо
import fs from 'node:fs'
const [pre, n, out] = process.argv.slice(2), H = +(process.env.H ?? 16), EP = +(process.env.EP || 8), LR = +(process.env.LR || 0.03), TE = +(process.env.TE ?? 2), L2 = +(process.env.L2 || 1e-3)
// хүн голдуу ингэж алддаг: эдгээр төрлийг жинтэй сургана
const HUM = new Set((process.env.HUM ?? 'эгшиг хураасан|эгшиг давхарласан|адил авиа|орос гар|ь/й орхисон|эгшиг орхисон|эгшиг нэмсэн|хоёр алдаа|нийлсэн').split('|')), HW = +(process.env.HW || 2)
const load = (i) => JSON.parse(fs.readFileSync(`${pre}_${i}.json`)).rows.filter((r) => r[1] >= 0).map((r) => [r[0], r[1], r[2].length, Float32Array.from(r[2].flat()), r[2].findIndex((f) => f[2])])
const te = [], tr = []
for (let i = 0; i < +n; i++) for (const r of load(i)) (i < TE ? te : tr).push(r)
const m = tr[0][3].length / tr[0][2], mu = new Float64Array(m), sd = new Float64Array(m); let c = 0
for (const r of tr) for (let a = 0; a < r[3].length; a += m) { c++; for (let j = 0; j < m; j++) { mu[j] += r[3][a + j]; sd[j] += r[3][a + j] ** 2 } }
for (let j = 0; j < m; j++) { mu[j] /= c; sd[j] = Math.sqrt(Math.max(0, sd[j] / c - mu[j] ** 2)) || 1 }
for (const r of [...tr, ...te]) for (let a = 0; a < r[3].length; a++) r[3][a] = Math.max(-6, Math.min(6, (r[3][a] - mu[a % m]) / sd[a % m]))
let s0 = 9; const rnd = () => { s0 ^= s0 << 13; s0 ^= s0 >>> 17; s0 ^= s0 << 5; return (s0 >>> 0) / 4294967296 }
const oB = m * H, oV = oB + H, oS = oV + H, P = oS + m, W = new Float32Array(P), G = new Float32Array(P), g2 = new Float32Array(P).fill(1e-4), hid = new Float32Array(H * 64), z = new Float64Array(64)
for (let i = 0; i < oB; i++) W[i] = (rnd() - 0.5) * 2 / Math.sqrt(m)
for (let i = oV; i < oS; i++) W[i] = (rnd() - 0.5) * 0.5
const fwd = (F, a, k) => { let v0 = 0; for (let j = 0; j < m; j++) v0 += W[oS + j] * F[a + j]; for (let h = 0; h < H; h++) { let v = W[oB + h]; for (let j = 0; j < m; j++) v += W[h * m + j] * F[a + j]; hid[k * H + h] = v = v > 0 ? v : 0; v0 += v * W[oV + h] } return v0 }
const score = (D) => { let a = 0, b = 0; for (const r of D) { let t = -1e9, q = 0; for (let k = 0; k < r[2]; k++) { const v = fwd(r[3], k * m, k); if (v > t) { t = v; q = k } } if (q === r[1]) a++; if (r[4] === r[1]) b++ } return `${(100 * a / D.length).toFixed(2)}% (өмнө ${(100 * b / D.length).toFixed(2)}%)` }
const ix = Int32Array.from(tr, (_, i) => i)
for (let ep = 0; ep < EP; ep++) {
  for (let i = ix.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = ix[i]; ix[i] = ix[j]; ix[j] = t }
  const lr = LR * (1 - ep / EP * 0.8); let b = 0
  for (const q of ix) {
    const [kind, y, K, F] = tr[q], wt = HUM.has(kind) ? HW : 1; if (K < 2) continue
    let mx = -1e9, t = 0; for (let k = 0; k < K; k++) { z[k] = fwd(F, k * m, k); if (z[k] > mx) mx = z[k] }
    for (let k = 0; k < K; k++) t += z[k] = Math.exp(z[k] - mx)
    for (let k = 0; k < K; k++) {
      const d = wt * (z[k] / t - (y === k ? 1 : 0)); if (Math.abs(d) < 1e-4) continue
      const a = k * m
      for (let j = 0; j < m; j++) G[oS + j] += d * F[a + j]
      for (let h = 0; h < H; h++) { const v = hid[k * H + h]; if (!v) continue; G[oV + h] += d * v; const e = d * W[oV + h]; G[oB + h] += e; for (let j = 0; j < m; j++) G[h * m + j] += e * F[a + j] }
    }
    if (++b % 32 === 0) for (let i = 0; i < P; i++) if (G[i]) { const d = G[i] + L2 * W[i]; g2[i] += d * d; W[i] -= lr * d / Math.sqrt(g2[i]); G[i] = 0 }
  }
  if (ep % 3 === 2 || ep === EP - 1) console.log('H', H, 'эргэлт', ep + 1, te.length ? score(te) : score(tr))
}
if (te.length) for (const k of new Set(te.map((r) => r[0]))) console.log(k.padEnd(18), score(te.filter((r) => r[0] === k)))
if (out) fs.writeFileSync(out, JSON.stringify({ m, H, mu: [...mu].map((v) => +v.toFixed(3)), sd: [...sd].map((v) => +v.toFixed(3)), W: [...W].map((v) => +v.toFixed(3)) }))
