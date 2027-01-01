// Үгийн хослолын тоог шахмал хэлбэрээр бэлдэнэ: node scripts/build-pairs.mjs <train.txt> [доод тоо] [гаралт]
//   → data/pairs.bin.br: эрэмбэлсэн 32 бит hash-ийн зөрүү (LEB128), дараа нь тооны зэрэглэл (байтаар)
// Зөвхөн андуурагдах хувилбартай үг орсон хослолыг хадгална
import fs from 'node:fs'
import zlib from 'node:zlib'
import { confusable, pairHash, slipNames } from '../spell.js'
const [src, MIN = 3, out = 'data/pairs.bin.br'] = process.argv.slice(2)
const lines = fs.readFileSync(src, 'utf8').toLowerCase().split('\n')
const toks = (l) => l.split(/[.!?;:()"«»“”]+/).map((s) => (s.match(/[а-яөүё]+|\d+|,/g) ?? []).map((w) => (/^\d/.test(w) ? '0' : w))).filter((t) => t.length > 1)
const uni = new Map()
for (const l of lines) for (const t of toks(l)) for (const w of t) uni.set(w, (uni.get(w) ?? 0) + 1)
const conf = new Set()
for (const [w, n] of uni) if (n >= MIN && w.length > 1) { const a = [...confusable(w), ...slipNames(w)]; if (a.length) { conf.add(w); for (const x of a) conf.add(x) } }
// PARTS: том бичвэрийг санах ойд багтаахын тулд хослолыг hash-аар хэсэглэн тоолно, дүн нь адил
const PARTS = +(process.env.PARTS || 1), all = new Map()
let bi = all, toksN = 0
for (let part = 0; part < PARTS; part++) { toksN = 0; if (PARTS > 1) bi = new Map()
for (const l of lines) for (const t of toks(l)) { toksN++; for (let i = 0; i <= t.length; i++) {
  const a = i ? t[i - 1] : '<s>', b = t[i] ?? '</s>'
  if ((conf.has(a) || conf.has(b)) && (uni.get(a) ?? MIN) >= MIN && (uni.get(b) ?? MIN) >= MIN) { const k = a + ' ' + b; if (PARTS > 1 && pairHash(k) % PARTS !== part) continue; bi.set(k, (bi.get(k) ?? 0) + 1) }
} }
if (PARTS > 1) for (const [k, n] of bi) if (n >= MIN) all.set(k, n) }
bi = all
// Үг дангаараа: зөвхөн хослолд орсон үгс
for (const k of [...bi.keys()]) if (bi.get(k) >= MIN) for (const w of k.split(' ')) if (!bi.has(w)) bi.set(w, w[0] === '<' ? toksN : uni.get(w))
const m = new Map()
for (const [k, n] of bi) if (n >= MIN) { const h = pairHash(k); m.set(h, Math.max(m.get(h) ?? 0, Math.min(60, Math.round(2 * Math.log2(n))))) }
const hs = [...m.keys()].sort((a, b) => a - b)
const d = []
let p = 0
for (const h of hs) { let x = h - p; p = h; while (x > 127) { d.push((x % 128) | 128); x = Math.floor(x / 128) } d.push(x) }
const head = Buffer.alloc(4)
head.writeUInt32LE(hs.length)
const raw = Buffer.concat([head, Buffer.from(d), Buffer.from(hs.map((h) => m.get(h)))])
fs.writeFileSync(out, zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } }))
console.log(`${conf.size} үг, ${hs.length} хослол, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`)
