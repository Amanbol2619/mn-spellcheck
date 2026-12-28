// Монгол бичгийн толь бүтээх: node scripts/build-mongol-lexicon.mjs <mazaalai.csv> <eck.csv> <kaikki-pairs.tsv>
// Эх сурвалж (бүгд нээлттэй): suragch/mongolian-datasets mazaalai + Greg Eck (CC0), Wiktionary/kaikki.org (CC BY-SA 4.0)
// Гаралт: data/mongol-lexicon.js — "кирилл\tдавтамж\tмонгол бичиг[\tөөр хувилбар…]" мөрүүд
import fs from 'node:fs'
const [maz, eck, wik] = process.argv.slice(2)
const MS = /^[\u1800-\u18AF\u202F\u180B-\u180F ]+$/, CY = /^[а-яөүё][а-яөүё -]*$/
const src = { mazaalai: new Map(), wiktionary: new Map(), eck: new Map() }
const add = (name, c, m) => {
  c = c.trim().toLowerCase(); m = m.trim().normalize('NFC')
  if (!CY.test(c) || !MS.test(m)) return
  // Нэг үгийн нөхцөлийг Unicode-ийн дагуу U+202F (нарийн зай)-аар залгана (Wiktionary энгийн зай хэрэглэдэг)
  if (!c.includes(' ')) m = m.replace(/ /g, '\u202F')
  // Нөхцлийн өмнө MVS (U+180E) биш нарийн зай байх ёстой: ᠡᠭᠦᠨ + ᠢ. MVS зөвхөн төгсгөлийн салангид ᠠ/ᠡ-гийн өмнө
  m = m.replace(/\u180E{2,}/g, '\u180E').replace(/\u180A/g, '').replace(/[\u180E\u180C](?=[ᠤᠦ]$)|\u180E(?![ᠠᠡ](?![\u1820-\u18AF]))/g, '\u202F').replace(/[\u202F\u180E]*\u202F[\u202F\u180E]*/g, '\u202F')
  const s = src[name]
  if (!s.has(c)) s.set(c, [])
  if (!s.get(c).includes(m)) s.get(c).push(m)
}
for (const l of fs.readFileSync(maz, 'utf8').split(/\r?\n/).slice(1)) { const f = l.split(','); if (f.length >= 3) add('mazaalai', f[0], f[2]) }
for (const l of fs.readFileSync(eck, 'utf8').split(/\r?\n/).slice(1)) { const f = l.split('\t'); if (f.length >= 3) add('eck', f[1], f[2]) }
for (const l of fs.readFileSync(wik, 'utf8').split('\n')) { const [c, ms] = l.split('\t'); if (ms) for (const m of ms.split('|')) add('wiktionary', c, m) }
const order = ['mazaalai', 'wiktionary', 'eck']
const words = new Set(order.flatMap((k) => [...src[k].keys()]))
const FREQ = new Map(fs.readFileSync(new URL('../data/freq.tsv', import.meta.url), 'utf8').split('\n').map((l) => l.split('\t')).map(([w, f]) => [w, +f || 0]))
const out = []
for (const c of [...words].sort()) {
  // Хэдэн эх сурвалж санал нийлж байгаагаар, тэнцвэл mazaalai > wiktionary > eck
  const votes = new Map()
  order.forEach((k, ki) => (src[k].get(c) ?? []).forEach((m, mi) => {
    const v = votes.get(m) ?? { n: 0, rank: 99 }
    v.n++; v.rank = Math.min(v.rank, ki * 10 + mi); votes.set(m, v)
  }))
  let forms = [...votes].sort((a, b) => b[1].n - a[1].n || a[1].rank - b[1].rank).map(([m]) => m)
  // ᠣ/ᠤ, ᠥ/ᠦ дунд байрлалд адилхан харагддаг тул эх сурвалжууд хольж бичсэн байдаг:
  // зөвхөн энэ ялгаатай хувилбаруудаас кирилл эгшигтэй тохирохыг нь сонгоно (ном → ᠨᠣᠮ)
  const key = (m) => m.replace(/ᠣ/g, 'ᠤ').replace(/ᠥ/g, 'ᠦ')
  const cr = [...c.replace(/(.)\1/g, '$1').matchAll(/[оуөү]/g)].map((x) => x[0])
  const score = (m) => [...m.matchAll(/[ᠣᠤᠥᠦ]/g)].reduce((s, x, i) => s + (cr[i] && 'ᠣᠤᠥᠦ'.indexOf(x[0]) === 'оуөү'.indexOf(cr[i]) ? 1 : 0), 0)
  const seen = new Map()
  for (const m of forms) { const k = key(m); const p = seen.get(k); if (p === undefined || score(m) > score(p)) seen.set(k, m) }
  forms = [...new Set(forms.map((m) => seen.get(key(m))))]
  out.push([c, FREQ.get(c) ?? 0, ...forms.slice(0, 3)].join('\t'))
}
const body = out.join('\n')
fs.writeFileSync(new URL('../data/mongol-lexicon.js', import.meta.url),
  '// Кирилл → монгол бичиг толь. Эх сурвалж: suragch/mongolian-datasets (mazaalai, Greg Eck; CC0 1.0),\n' +
  '// Wiktionary via kaikki.org (CC BY-SA 4.0). Энэ файл CC BY-SA 4.0. scripts/build-mongol-lexicon.mjs-ээр үүсгэв.\n' +
  'export default ' + JSON.stringify(body) + '\n')
console.log('entries', out.length, 'bytes', body.length)
