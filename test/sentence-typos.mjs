// Жинхэнэ өгүүлбэрийн үг бүрт санамсаргүй нэг алдаа (дутуу, солигдсон, хөрш товч) оруулж, эхний санал зөв эсэхийг хэмжинэ
// WIKI=1 чатын оронд Википедиагийн өгүүлбэр (хөрш үгийн тоонд ороогүй нийтлэлүүд, үг бүрийг хамгийн ихдээ 2 удаа)
// SEED=5 өөр алдаанууд, SHOW=50 алдсаныг жагсаана
import fs from 'node:fs'
import { check, spell } from '../spell.js'
const dir = new URL('./', import.meta.url)
const WIKI = !!process.env.WIKI
const sents = new Set(WIKI ? fs.readFileSync(new URL('wiki-sentences.txt', dir), 'utf8').split(/\r?\n/).filter((l) => l && l[0] !== '#') : [])
if (!WIKI) for (const f of fs.readdirSync(dir)) if (/latin.*\.txt$/.test(f)) for (const l of fs.readFileSync(new URL(f, dir), 'utf8').split(/\r?\n/)) {
  const c = l.split('|')[1]?.trim()
  if (c && /^[а-яөүёА-ЯӨҮЁ ,.?!-]+$/.test(c) && c.split(' ').length >= 3) sents.add(c)
}
let seed = +(process.env.SEED ?? 7)
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
const KEYS = 'йцукенгшүзхфыворолдпячёсмитьбюаэөжъ'
const at = (w, d) => 1 + Math.floor(rnd() * (w.length - d))
const KINDS = {
  'үсэг дутуу': [77, (w) => { const i = at(w, 1); return w.slice(0, i) + w.slice(i + 1) }],
  'байр солигдсон': [93, (w) => { const i = at(w, 2); return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) }],
  'хөрш товч': [89, (w) => { const i = at(w, 1); return w.slice(0, i) + (KEYS[KEYS.indexOf(w[i]) + (rnd() < 0.5 ? 1 : -1)] ?? 'а') + w.slice(i + 1) }],
}
const words = new Set()
for (const [name, [min, f]] of Object.entries(KINDS)) {
  let n = 0, top1 = 0, top3 = 0
  const bad = [], seen = new Map()
  for (const s of sents) for (const m of s.matchAll(/(?<![А-Яа-яӨөҮүЁё-])[а-яөүё]{4,}(?![а-яөүё-])/g)) {
    if (WIKI && ((seen.get(m[0]) ?? 0) >= 2 || !spell(m[0]))) continue
    seen.set(m[0], (seen.get(m[0]) ?? 0) + 1)
    const w = m[0], x = f(w), end = m.index + x.length
    if (x === w || spell(x)) continue
    words.add(w); n++
    const g = check(s.slice(0, m.index) + x + s.slice(m.index + w.length)).find((i) => i.start <= m.index && i.end >= end)?.suggestions ?? []
    if (g[0] === w) top1++
    else bad.push(`${x}→${g.slice(0, 3)} ≠ ${w} ← ${s}`)
    if (g.slice(0, 3).includes(w)) top3++
  }
  const p = (100 * top1) / n
  console.log(`${p >= min ? '✓' : '✗'} ${name}: ${n} алдаа, эхний санал ${p.toFixed(1)}%, эхний гурвын дотор ${((100 * top3) / n).toFixed(1)}%`)
  if (process.env.SHOW) console.log(bad.slice(0, +process.env.SHOW).join('\n'))
  if (p < min) process.exitCode = 1
}
console.log(`${sents.size} өгүүлбэр, ${words.size} өөр үг`)
