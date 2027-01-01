// Зөв үг болчихдог алдаа (ирж→ирч, хүн→хүүн): Википедиагийн өгүүлбэрт оруулж хэдийг нь олохыг,
// мөн зөв өгүүлбэр, чатын өгүүлбэрт хэдэн буруу дохио өгөхийг хэмжинэ. SHOW=30 алдсаныг жагсаана
import { readData } from '../store.js'
import fs from 'node:fs'
import { check, spell } from '../spell.js'
const dir = new URL('./', import.meta.url)
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8').split(/\r?\n/).filter((l) => l && l[0] !== '#')
const wiki = read('wiki-sentences.txt')
const chat = [...new Set(fs.readdirSync(dir).filter((f) => /latin.*\.txt$/.test(f)).flatMap(read).map((l) => l.split('|')[1]?.trim()).filter((c) => c && /[а-яөүё]/.test(c)))]
const FREQ = new Map(readData('freq').split('\n').map((l) => l.split('\t')).map(([w, n]) => [w, +n]))
let seed = 5
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
const KINDS = {
  'давхар эгшиг': [28, (w) => [...w.matchAll(/([аэоөуү])\1|(?<![аэиоөуүыйьеёюя])[аэоөуү](?![аэиоөуүйеёюя])/g)].filter((m) => m.index > 0).map((m) => w.slice(0, m.index) + (m[0].length > 1 ? m[1] : m[0] + m[0]) + w.slice(m.index + m[0].length))],
  'ь дутуу': [25, (w) => (/ь/.test(w) ? [w.replace(/ь/, '')] : [])],
  '-ж/-ч': [45, (w) => (/[жч]$/.test(w) ? [w.slice(0, -1) + (w.endsWith('ж') ? 'ч' : 'ж')] : [])],
  'үсэг дутуу': [10, (w) => [...w].map((_, i) => w.slice(0, i) + w.slice(i + 1)).slice(1)],
  'ө/ү → о/у': [22, (w) => (/[өү]/.test(w) ? [w.replace(/ө/g, 'о').replace(/ү/g, 'у')] : [])],
}
for (const [name, [min, f]] of Object.entries(KINDS)) {
  let n = 0, ok = 0
  const seen = new Map(), miss = []
  for (const s of wiki) for (const m of s.matchAll(/(?<![А-Яа-яӨөҮүЁё-])[а-яөүё]{3,}(?![а-яөүё-])/g)) {
    const w = m[0]
    if ((seen.get(w) ?? 0) >= 2 || !spell(w)) continue
    const c = f(w).filter((x) => x !== w && x.length > 1 && spell(x) && FREQ.get(x) >= 5)
    if (!c.length) continue
    const x = c[Math.floor(rnd() * c.length)]
    seen.set(w, (seen.get(w) ?? 0) + 1); n++
    const i = check(s.slice(0, m.index) + x + s.slice(m.index + w.length)).find((i) => i.start <= m.index && i.end >= m.index + x.length)
    if (i?.suggestions[0] === w) ok++
    else miss.push(`${s.slice(Math.max(0, m.index - 20), m.index)}[${x} ≠ ${w}]${s.slice(m.index + w.length, m.index + w.length + 15)}`)
  }
  const p = (100 * ok) / n
  console.log(`${p >= min ? '✓' : '✗'} ${name}: ${n} алдаа, ${seen.size} өөр үг, зөв засвар ${p.toFixed(1)}%`)
  if (process.env.SHOW) console.log(miss.slice(0, +process.env.SHOW).join('\n'))
  if (p < min) process.exitCode = 1
}
// эх бичвэрт нь үнэхээр алдаатай бичсэн үгс: зөв дохио
const REAL = new Set(['байнам→байна', 'хангалтай→хангалттай', 'хардагдаж→харагдаж', 'шардагдана→шаардагдана'])
for (const [name, l, max] of [['Википедиагийн зөв өгүүлбэр', wiki, 12], ['чатын зөв өгүүлбэр', chat, 0]]) {
  const o = l.flatMap((s) => check(s).filter((i) => i.type === 'suspect' && i.message.startsWith('Энд')).map((i) => i.word + '→' + i.suggestions[0])).filter((x) => !REAL.has(x))
  console.log(`${o.length <= max ? '✓' : '✗'} ${name}: ${l.length}, дохио ${o.length} ${o.join(' ')}`)
  if (o.length > max) process.exitCode = 1
}
