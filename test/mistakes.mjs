// Алдааны төрлүүд өгүүлбэр дотор: node test/mistakes.mjs [өгүүлбэрийн тоо]
//   үг биш болсон алдаанд эхний санал зөв эсэх, өөр зөв үг болсон алдааг хөршөөр нь таних эсэх
import fs from 'node:fs'
import { check, spell } from '../spell.js'

const N = +(process.argv[2] ?? 400)
let bad = 0, seed = 21
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
const pick = (a) => a[Math.floor(rnd() * a.length)]
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').split(/\r?\n/).filter((x) => x && x[0] !== '#')
const swap = (...ps) => (w) => {
  const o = []
  for (let i = 0; i < w.length; i++) for (const [a, b] of ps) for (const [x, y] of [[a, b], [b, a]]) if (w[i] === x && w[i + 1] !== x && w[i - 1] !== x) o.push(w.slice(0, i) + y + w.slice(i + 1))
  return o.length ? pick(o) : null
}
// нэр: [хувиргалт, үг биш болсон үед доод %, зөв үг болсон үед доод %]
const TYPES = {
  'г/х': [swap('гх'), 90, 45], 'т/д': [swap('тд'), 92, 50], 'з/ж, ц/ч': [swap('зж', 'цч'), 82, 55], 'в/б': [swap('вб'), 85, 0],
  'ү/ө': [swap('үө'), 90, 20], 'у/о': [swap('уо'), 88, 20], 'э/и': [swap('эи'), 88, 30], 'а/о': [swap('ао'), 88, 0],
  'хоёр алдаа': [(w) => {
    if (w.length < 6) return null
    const i = 1 + Math.floor(rnd() * (w.length - 4)), a = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2), j = i + 2 + Math.floor(rnd() * (w.length - i - 2))
    return a.slice(0, j) + a.slice(j + 1)
  }, 62, 0],
}
const lines = read('./wiki-sentences.txt').slice(0, N), words = new Set()
for (const [name, [f, minN, minR]] of Object.entries(TYPES)) {
  let n = 0, ok = 0, rn = 0, rok = 0
  const miss = []
  for (const s of lines) {
    const toks = [...s.matchAll(/(?<=[ ,])[а-яөүё]{3,}(?=[ ,.])/g)].filter((t) => spell(t[0]))
    for (let k = 0; k < 3 && toks.length; k++) {
      const t = pick(toks), b = f(t[0])
      if (!b || b === t[0]) continue
      const txt = s.slice(0, t.index) + b + s.slice(t.index + t[0].length), real = spell(b)
      const hit = check(txt).some((i) => i.start === t.index && i.end === t.index + b.length && i.suggestions[0] === t[0])
      words.add(t[0])
      if (real) { rn++; rok += hit } else { n++; ok += hit }
      if (!hit) miss.push(b + (real ? '*' : '') + '(' + t[0] + ')')
    }
  }
  const p = 100 * ok / n, r = rn ? 100 * rok / rn : 0, pass = p >= minN && (rn < 20 || r >= minR)
  if (!pass) bad++
  console.log(`${pass ? '✓' : '✗'} ${name}: эхний санал ${p.toFixed(1)}% (${n}, доод ${minN}), өөр зөв үг болсныг таньсан ${r.toFixed(0)}% (${rn})`)
  if (process.env.SHOW) console.log('   ' + miss.slice(0, +process.env.SHOW).join(' '))
}
// Тогтвортой хэллэг, тоо
const CASES = [['2005 унд төрсөн.', 'онд'], ['Тэр 2005 од төрсөн.', 'онд'], ['Би чамд дуртай гэж хэжээ.', null], ['Манай хэр бүл.', 'гэр'], ['Энэ хуулийн эх зүйн үндэс.', 'эрх'], ['Би яваг хэрэгтэй.', 'явах'], ['Сайн байхаа юу?', 'байгаа'],
  ['Тэр авц явсан.', 'авч'], ['Ажлаа хийж болз байна.', 'болж'], ['Энэ маш цухал асуудал.', 'чухал'], ['Тэр улсын түрийн албанд ажилласан.', 'төрийн'], ['Энэ копмютер эвдэрсэн.', 'компьютер'], ['Өөрийгөө тналцуулна уу.', 'танилцуулна'], ['Тэр гиүшн болсон.', 'гишүүн'],
  ['Тиймээ, би ирнэ.', 'Тийм ээ'], ['Одоо чил үлдсэн.', 'чи л'], ['Монгол Улсын ерөгхийлгч айлчилсан.', 'Ерөнхийлөгч'], ['Манай хөлбабөгийн баг хожсон.', 'хөлбөмбөгийн'], ['Тэр хлбөбмөг тоглодог.', 'хөлбөмбөг'], ['Тодорхой хухаацанд хийнэ.', 'хугацаанд'], ['Тэр техникийн факультетинй оюутан.', 'факультетийн']].filter((c) => c[1])
const cm = CASES.filter(([t, w]) => !check(t).some((i) => i.suggestions[0]?.toLowerCase() === w.toLowerCase()))
if (cm.length) bad++
console.log(`${cm.length ? '✗' : '✓'} Хэллэг, түгээмэл алдаа: ${CASES.length - cm.length}/${CASES.length}` + cm.map((c) => ' ' + c[0] + ' (' + c[1] + ') → ' + check(c[0]).map((i) => i.word + ':' + i.suggestions[0])).join(''))
// Зөв өгүүлбэрт дохио гарах ёсгүй
const ev = read('./everyday.txt').flatMap((l) => l.split(/(?<=[.?!])\s+/)).filter(Boolean)
const fp = ev.map((s) => [s, check(s)]).filter((x) => x[1].length)
const ew = new Set(ev.join(' ').toLowerCase().match(/[а-яөүё]+/g))
if (fp.length > 1) bad++
console.log(`${fp.length > 1 ? '✗' : '✓'} Өдөр тутмын зөв өгүүлбэр: ${ev.length}, ${ew.size} өөр үг, буруу дохио ${fp.length} ` + fp.map(([s, i]) => s + ' ' + i[0].word + '→' + i[0].suggestions[0]).join('; '))
console.log(words.size + ' өөр үгэнд алдаа оруулж шалгав')
process.exit(bad ? 1 : 0)
