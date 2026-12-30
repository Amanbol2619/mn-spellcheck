// Өөрийн толины үндсийн сан: node dict/build.mjs <kaikki.jsonl> <wiki.tsv> <гаралт.tsv>
// Эх сурвалж: Wiktionary (CC BY-SA), Википедиа (CC BY-SA), mazaalai + Greg Eck (CC0). Өөр толиноос үг аваагүй.
// Википедиагийн үгийг дүрмээр шалгаж, олон хэлбэрээр нь батлагдсан үндсийг л авна.
import fs from 'node:fs'
import { nounForms, verbForms, badShape, harmony } from './rules.mjs'
import LEX from '../data/mongol-lexicon.js'
const [kk, wk, out] = process.argv.slice(2)
const W = new Map() // үг → [жижиг үсгээр, том үсгээр, хуудас]
for (const l of fs.readFileSync(wk, 'utf8').split('\n')) { const [w, a, b, d] = l.split('\t'); if (w) W.set(w, [+a, +b, +d]) }
const seen = (w) => W.get(w)?.[0] ?? 0
const st = new Map(), all = new Set() // үндэс → төрөл
const flags = (w) => {
  const y = /[аоуяёы]/.test(w), h = harmony(w)
  const s = (x) => seen(x)
  const n = !/н$/.test(w) && s(w + (y ? 'ны' : 'ний')) + s(w + 'н' + h + h + 'с') + s(w + h + 'нд') + s(w + 'нд') >= Math.max(3, 0.15 * (s(w) + 1) ** 0.5 * 3)
  const g = /н$/.test(w) && s(w + 'гийн') + s(w + 'г') + s(w + 'г' + h + h + 'с') >= 2
  return { n, g }
}
// Түгээмэл алдаа: ижил гийгүүлэгчтэй, илүү олон гардаг зөв хэлбэр байвал хасна (эхлэсэн ← эхэлсэн, улиралын ← улирлын)
const skel = (w) => w[0] + w.slice(1).replace(/[аэиоуөүяеёюыйьъ]/g, '').replace(/в/g, 'б').replace(/ж/g, 'ч').replace(/д/g, 'т').replace(/(.)\1+/g, '$1')
const SK = new Map()
for (const w of W.keys()) if (seen(w) > 2) { const k = skel(w); (SK.get(k) ?? SK.set(k, []).get(k)).push(w) }
const dist = (a, b) => {
  let p = [...Array(b.length + 1).keys()], pp
  for (let i = 1; i <= a.length; i++) {
    const c = [i]
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]))
      if (pp && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1)
    }
    pp = p; p = c
  }
  return p[b.length]
}
const typo = (w) => w.length > 3 && (SK.get(skel(w)) ?? []).some((x) => x !== w && all.has(x) && seen(x) >= 2.5 * seen(w) && dist(w, x) <= (w.length > 6 ? 2 : 1))
let typos = 0
const LOANISH = new Set(['харь үсэг', 'р-ээр эхэлсэн', 'эр эм эгшиг холилдсон', 'эхний давхар гийгүүлэгч', 'эгшгийн дараалал', 'гийгүүлэгчийн бөөгнөрөл', 'төгсгөлийн эгшиггүй гийгүүлэгч'])
const forms = (w, t) => (t === 'v' ? verbForms(w, { seen }) : t === 'x' ? [w] : nounForms(w, { ...flags(w), keep: t === 'k', seen }))
const put = (w, t) => { const k = w + '|' + t; if (st.has(k)) return; st.set(k, [w, t]); for (const f of forms(w, t)) all.add(f) }
const n0 = {}
for (const l of fs.readFileSync(kk, 'utf8').split('\n')) {
  if (!l) continue
  const e = JSON.parse(l), w = e.word.toLowerCase()
  if (!/^[а-яөүё]{2,}$/.test(w) || (e.word !== w && e.pos !== 'name') || ['character', 'suffix', 'symbol', 'punct', 'contraction', 'proverb', 'phrase'].includes(e.pos)) continue
  if (JSON.stringify(e.senses ?? '').match(/misspelling|obsolete|archaic spelling|Mongolian script/i) && !seen(w)) continue
  const t = e.pos === 'verb' && /х$/.test(w) ? 'v' : ['noun', 'adj', 'name', 'num', 'pron'].includes(e.pos) ? 'n' : 'x'
  put(w, t); n0[t] = (n0[t] ?? 0) + 1
}
// Сул үг, туслах үг: цөөн тоотой тул гараар
for (const w of 'руу рүү луу лүү уу үү юу юү чинь минь нь маань тань шүү даа дээ доо дөө биз бол ч л байна байжээ байв гэж гэв гэнэ гэсэн гэдэг гэх юм аа ээ өө'.split(' ')) put(w, 'x')
console.log('Wiktionary', n0, all.size)
// Нөхцөлгүй CC0 толийн үг: Википедиад жижиг үсгээр 3+ хуудсанд гардаг бол
let lx = 0
for (const l of LEX.split('\n')) {
  const w = l.split('\t')[0]
  if (all.has(w) || (W.get(w)?.[2] ?? 0) < 3 || seen(w) < 2 || badShape(w)) continue
  if (typo(w)) { typos++; continue }
  if (/[аэоөи]х$/.test(w) && verbForms(w, { seen }).filter((f) => seen(f) > 1).length >= 4) put(w, 'v')
  else put(w, nounForms(w, { ...flags(w), seen }).filter((f) => seen(f)).length >= 3 ? 'n' : 'x')
  lx++
}
console.log('CC0 толь', lx, all.size)
// Википедиагаас үндэс олох: олон өөр хэлбэр нь тааралддаг байх ёстой
const cand = []
for (const [w, [a, b, d]] of W) {
  if (all.has(w) || a < 3 || d < 3 || a < b || w.length < 3 || badShape(w)) continue
  if (/х$/.test(w)) { const k = new Set(verbForms(w, { seen }).filter((f) => seen(f) > 1)).size; if (k >= 5) cand.push([w, 'v', k * 2]) }
  const k = new Set(nounForms(w, { ...flags(w), seen }).filter((f) => seen(f) > 1)).size
  if (k >= 3) cand.push([w, 'n', k])
}
cand.sort((x, y) => y[2] - x[2])
let c = 0
for (const [w, t] of cand) if (!all.has(w)) { if (typo(w)) typos++; else { put(w, t); c++ } }
console.log('Википедиагийн үндэс', c, all.size)
// Харь үг: бүтэц нь өөр ч олон хуудсанд, олон нөхцөлтэй гардаг. Эгшиг нь гээгдэхгүй (k)
let ln = 0
const L = []
for (const [w, [a, b, d]] of W) {
  if (all.has(w) || a < 6 || d < 5 || a < b || w.length < 3 || !LOANISH.has(badShape(w))) continue
  const k = new Set(nounForms(w, { keep: true, seen }).filter((f) => seen(f) > 1)).size
  if (k >= 4) L.push([w, k])
}
for (const [w] of L.sort((x, y) => y[1] - x[1])) if (!all.has(w)) { if (typo(w)) typos++; else { put(w, 'k'); ln++ } }
console.log('Харь үг', ln, all.size)
// Дангаар нь: дүрэмд багтаагүй ч бүтцээрээ зөв, олон хуудсанд гардаг үг
let o = 0
for (const [w, [a, b, d]] of W) if (!all.has(w) && a >= 12 && d >= 10 && a > b && !badShape(w)) { if (typo(w)) typos++; else { put(w, 'x'); o++ } }
console.log('Дан үг', o, 'хассан түгээмэл алдаа', typos)
fs.writeFileSync(out, [...st.values()].map((x) => x.join('\t')).sort().join('\n') + '\n')
fs.writeFileSync(out + '.forms', [...all].sort().join('\n') + '\n')
console.log('үндэс', st.size, 'хэлбэр', all.size, 'файл', fs.statSync(out).size)
