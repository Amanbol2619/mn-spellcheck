// Монгол бичгийн толийг үйл үгээр баяжуулах: node scripts/extend-mongol-lexicon.mjs
// Толинд "хөгж → ᠬᠥᠭᠵᠢ" үндэс, "судлал", "хариуцлага", "засвар" мэт үүсмэл нэр байдаг ч "хөгжих", "хариуцах" нь байдаггүй.
// Тэдгээрээс үйл үгийн бичлэгийг гаргаж, freq.tsv-д бодитоор тааралддагийг л нэмнэ. Гараар шалгасан нь: scripts/mongol-extra.txt
// Дахин ажиллуулахад аюулгүй: толинд аль хэдийн байгаа үгийг өөрчлөхгүй.
import fs from 'node:fs'
import LEX from '../data/mongol-lexicon.js'

const file = new URL('../data/mongol-lexicon.js', import.meta.url)
const C = new Map(LEX.split('\n').map((l) => { const [c, , ...m] = l.split('\t'); return [c, m.map((x) => x.replace(/[᠋-᠍᠏]/g, ''))] }))
const F = new Map(fs.readFileSync(new URL('../data/freq.tsv', import.meta.url), 'utf8').split('\n').map((l) => { const [c, f] = l.split('\t'); return [c, +f || 0] }))
const front = (s) => /[ᠡᠥᠦᠧ]/.test(s) || !/[ᠠᠣᠤ]/.test(s)
const manual = new Map()
for (const l of fs.readFileSync(new URL('mongol-extra.txt', import.meta.url), 'utf8').split(/\r?\n/)) {
  if (l.startsWith('#')) continue
  for (const p of l.split(' ').filter(Boolean)) { const [c, m] = p.split('='); manual.set(c, m.replace(/\|/g, '\u202F')) }
}
// Үйл үг биш, нэр үг + -х (дараах, хоорондох), эсвэл өөр үгтэй давхацсан
const SKIP = new Set(('дараах дэргэдэх хоорондох ойролцоох цэнгэлдэх зэргэлдээх мөнөөх коксжих удаах дагуух цаадах дундах үелэх авчих үүх хойших тэртээх тээрэмдэх одох тоох ' +
  'орчих урдах тандах хоёрдох гарчих дээших хэсэх бүрэх хүчиндэх гадаах аргалах багадах урьдах галмандах голох сойх сэдэх энэх тайх төлөөх үрэх гэмтэх намжих саарах гацах').split(' '))
// [кирилл төгсгөл → үндэс, монгол төгсгөл → үндэс]
const SRC = [
  [/^(.+)$/, /^(.+)$/],
  [/^(.+?)[аэоөи]?лт$/, /^(.+?)[ᠤᠦ]?ᠯᠲ[ᠠᠡ]$/],
  [/^(.+?)[аэоөи]?лг[аэоө]$/, /^(.+?)[ᠤᠦ]?ᠯᠭ᠎?[ᠠᠡ]$/],
  [/^(.+?)[аэоөи]?л$/, /^(.+?)[ᠤᠦ]?ᠯ$/],
  [/^(.+?)[аэоө]?в[аэоө]р$/, /^(.+?)ᠪ[ᠤᠦ]ᠷᠢ$/],
  [/^(.+?)[аэоөи]?мж$/, /^(.+?)[ᠤᠦ]?ᠮᠵᠢ$/],
  [/^(.+?)(?:аа|ээ|оо|өө)$/, /^(.+?)[ᠤᠦ]?ᠭ᠎?[ᠠᠡ]$/],
]
const found = new Map()
for (const [c, ms] of C) for (const [cr, mr] of SRC) {
  const a = c.match(cr), b = ms[0]?.match(mr)
  if (!a || !b || a[1].length < 2 || /[ -]/.test(c) || /[\s᠎]/.test(b[1])) continue
  for (const v of ['', 'а', 'э', 'о', 'ө', 'и']) {
    const inf = a[1] + v + 'х'
    if (!(F.get(inf) >= 15) || C.has(inf) || SKIP.has(inf) || manual.has(inf)) continue
    if (!v && !/([аэоөуү])\1$|й$/.test(a[1])) continue
    const f = front(b[1])
    if (/[аоуяё]/.test(a[1]) === f && /[аоуэөү]/.test(a[1])) continue
    const m = b[1] + (f ? 'ᠬᠦ' : 'ᠬᠤ')
    if (!found.has(inf)) found.set(inf, new Map())
    found.get(inf).set(m, (found.get(inf).get(m) ?? 0) + 1)
  }
}
const add = []
let conflict = 0
for (const [c, cand] of found) {
  const s = [...cand].sort((a, b) => b[1] - a[1])
  if (s.length > 1 && s[0][1] === s[1][1]) { conflict++; continue } // эх сурвалж зөрвөл таамаглахгүй
  add.push([c, F.get(c), s[0][0]].join('\t'))
}
for (const [c, m] of manual) if (!C.has(c)) add.push([c, F.get(c) ?? 0, m].join('\t'))
const src = fs.readFileSync(file, 'utf8')
fs.writeFileSync(file, src.slice(0, src.indexOf('export default')) + 'export default ' + JSON.stringify([...LEX.split('\n'), ...add].join('\n')) + '\n')
console.log('нэмсэн', add.length, '(гараар', [...manual.keys()].filter((c) => !C.has(c)).length + ')', 'зөрчилтэй тул орхисон', conflict)
