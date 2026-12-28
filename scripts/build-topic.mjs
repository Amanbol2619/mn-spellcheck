// Латинаар ижил бичигдэх үгсийг (sum → сум/сүм) өгүүлбэрийн бусад үгээр ялгах холбоос: node scripts/build-topic.mjs <train.txt> [үг тутмын тоо]
//   → data/topic.tsv: үг <tab> "язгуур оноо×10" … (сүм: хийд 40, шашны 31; сум: аймг 30)
import fs from 'node:fs'
import { topicStem } from '../spell.js'
const [src, K = 40, out = 'data/topic.tsv'] = process.argv.slice(2)
const fold = (w) => w.replace(/[оөуү]/g, 'U').replace(/ь/g, '').replace(/й/g, 'и').replace(/ы/g, 'ии')
const groups = new Map()
for (const l of fs.readFileSync(new URL('../data/freq.tsv', import.meta.url), 'utf8').split('\n')) {
  const [w, f] = l.split('\t')
  if (+f < 20 || w.length < 2 || !/^[а-яөүё]+$/.test(w)) continue
  const k = fold(w)
  groups.set(k, [...(groups.get(k) ?? []), w])
}
const amb = new Set([...groups.values()].filter((g) => g.length > 1).flat())
const uni = new Map(), co = new Map(), sum = new Map()
let total = 0
const add = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n)
for (const l of fs.readFileSync(src, 'utf8').toLowerCase().split('\n')) {
  const t = l.match(/[а-яөүё]+/g) ?? [], s = t.map(topicStem)
  t.forEach((w, i) => {
    if (s[i]) { add(uni, s[i]); total++ }
    if (!amb.has(w)) return
    if (!co.has(w)) co.set(w, new Map())
    for (const x of new Set(s.filter((x, j) => x && j !== i && Math.abs(j - i) <= 7))) { add(co.get(w), x); add(sum, w) }
  })
}
const rows = []
let n = 0
for (const [w, o] of [...co].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  const r = []
  for (const [x, c] of o) {
    const v = Math.log((c + 1) / ((sum.get(w) * uni.get(x)) / total + 1))
    if (c >= 3 && uni.get(x) >= 15 && v >= 0.7) r.push([x, v, v * Math.sqrt(c)])
  }
  if (!r.length) continue
  const top = r.sort((a, b) => b[2] - a[2]).slice(0, +K).map(([x, v]) => [x, Math.round(v * 10)]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
  n += top.length
  rows.push(w + '\t' + top.map((x) => x.join(' ')).join(' '))
}
fs.writeFileSync(out, rows.join('\n'))
console.log(`${rows.length} үг, ${n} холбоос, ${(fs.statSync(out).size / 1e3).toFixed(0)} КБ`)
