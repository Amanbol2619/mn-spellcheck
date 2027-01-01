// Хөрш үгийн язгуур + үг хэдэн удаа хамт тааралдсан (алба хаагч- → «алба» зөв): node scripts/build-stem-pairs.mjs <train.txt> [доод тоо] [гаралт]
//   → data/stems.bin.br, хэлбэр нь pairs.bin.br-тэй ижил. L: өмнөх үг, R: дараах үг, K: нэг үг алгасаад өмнөх, M: нэг үг алгасаад дараах
import fs from 'node:fs'
import zlib from 'node:zlib'
import { FREQ, pairHash, nbStem, pickSents, slipNames } from '../spell.js'
const [src, MIN = 4, out = 'data/stems.bin.br', SKIP = 1] = process.argv.slice(2), MINF = +(process.env.MINF || 60)
let N = 0
const PARTS = +(process.env.PARTS || 1), m = new Map()
for (let part = 0; part < PARTS; part++) { // том бичвэрийг хэсэглэн тоолно
const uni = new Map(), st = new Map(), c = new Map(), ok = new Map()
N = 0
const good = (w) => { let o = ok.get(w); if (o === undefined) ok.set(w, o = /^[а-яөүё]{2,}$/.test(w) && (FREQ.get(w) ?? 0) >= MINF && slipNames(w).length > 0); return o }
for (const l of fs.readFileSync(src, 'utf8').split('\n')) for (const t of pickSents(l)) {
  const q = t.map((w) => nbStem(w))
  for (let i = 0; i < t.length; i++) {
    N++
    uni.set(t[i], (uni.get(t[i]) ?? 0) + 1); st.set(q[i], (st.get(q[i]) ?? 0) + 1)
    if (!good(t[i])) continue
    for (const [k, j] of SKIP > 0 ? [['L', i - 1], ['R', i + 1], ['K', i - 2], ['M', i + 2]] : [['L', i - 1], ['R', i + 1]]) if (q[j]) { const key = k + q[j] + ' ' + t[i]; if (PARTS > 1 && pairHash(key) % PARTS !== part) continue; c.set(key, (c.get(key) ?? 0) + 1) }
  }
}
for (const [k, n] of c) {
  if (n < ('KM'.includes(k[0]) ? MIN * 2 : MIN)) continue
  const [a, w] = k.slice(1).split(' '), e = st.get(a) * uni.get(w) / N
  if (n > e * ('KM'.includes(k[0]) ? 4 : 2)) { const h = pairHash(k); m.set(h, Math.max(m.get(h) ?? 0, Math.min(15, Math.round(2 * Math.log2(n / (e + 0.5)))))) }
}
}
const hs = [...m.keys()].sort((a, b) => a - b), d = []
let p = 0
for (const h of hs) { let x = h - p; p = h; while (x > 127) { d.push((x % 128) | 128); x = Math.floor(x / 128) } d.push(x) }
const head = Buffer.alloc(4)
head.writeUInt32LE(hs.length)
fs.writeFileSync(out, zlib.brotliCompressSync(Buffer.concat([head, Buffer.from(d), Buffer.from(hs.map((h) => m.get(h)))]), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } }))
console.log(N, 'үг', hs.length, 'хослол', (fs.statSync(out).size / 1e6).toFixed(2), 'MB')
