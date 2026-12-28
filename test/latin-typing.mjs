// Хэрэглэгч сайтын "Латин → Кирилл" горимд яг яаж бичдэгийг загварчилна:
//   A) бүгдийг бичээд нэг дарна
//   B) үг бүрийн дараа "Кирилл болгох" дарж, үргэлжлүүлэн латинаар бичнэ (кирилл + латин холимог)
//   C) цэг таслал, том үсэг, давхар зай, шинэ мөр, emoji нэмсэн хувилбар
// Хэмжүүр: (1) хөрвүүлсний дараа үлдсэн латин үг, (2) буруу хөрвүүлсэн үг. SHOW=1 бол жагсаана.
// node test/latin-typing.mjs [test/latin-chat.txt test/latin-chat2.txt ...]
import fs from 'node:fs'
import { check } from '../spell.js'

const files = process.argv.slice(2).length ? process.argv.slice(2) : ['test/latin-chat.txt', 'test/latin-chat2.txt', 'test/latin-typing.txt', 'test/latin-chat3.txt', 'test/latin-chat4.txt', 'test/latin-chat5.txt', 'test/latin-chat6.txt', 'test/latin-chat7.txt', 'test/latin-chat8.txt', 'test/latin-chat9.txt', 'test/latin-chat10.txt', 'test/latin-chat11.txt', 'test/latin-chat12.txt', 'test/latin-chat13.txt', 'test/latin-chat14.txt', 'test/latin-chat15.txt']
const pairs = files.flatMap((f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.includes('|')).map((l) => l.split('|')))

// Сайтын товч хийдэгтэй адил: латин саналыг ардаас нь урагш сольно
function convert(text) {
  const iss = check(text, [], { latin: 'force' }).filter((i) => i.type === 'latin' && i.message.startsWith('Латинаар') && i.suggestions[0])
  for (const i of iss.sort((a, b) => b.start - a.start)) text = text.slice(0, i.start) + i.suggestions[0] + text.slice(i.end)
  return text
}
const words = (s) => s.toLowerCase().match(/[\p{L}\d]+(?:[-.@][\p{L}\d]+)*/gu) ?? []
// хүлээгдэж буй хариуд латинаар үлдэх ёстой үг (dark mode, on, www...) — тэднийг үлдсэн гэж тооцохгүй
function score(name, got, exp, input, stat) {
  const g = words(got), e = words(exp), keep = new Set(e.filter((w) => /[a-z]/.test(w)))
  stat.sent++
  if (g.join(' ') === e.join(' ')) stat.exact++
  for (const w of g) if (/[a-z]/i.test(w) && !keep.has(w)) { stat.left++; stat.leftList.push(`${w}  ← ${input}`) }
  // үгээр харьцуулах (урт нь таарвал)
  if (g.length === e.length) g.forEach((w, k) => { stat.words++; if (w === e[k]) stat.ok++; else stat.bad.push(`${e[k]} ≠ ${w}  ← ${input}`) })
  else { stat.words += e.length; stat.bad.push(`[${got}] ≠ [${exp}]  ← ${input}`) }
}
// Хүлээн зөвшөөрсөн үлдэгдэл: ярианы товчилсон хэлбэр (унтаж байна → unthaa), үсэг үсгээр буулгахад th нь англи шиг
const KNOWN_LEFT = new Set(['unthaa'])
const mk = () => ({ sent: 0, exact: 0, words: 0, ok: 0, left: 0, leftList: [], bad: [] })
const S = { 'A бүгдийг нэг дор': mk(), 'B үг бүрийн дараа дарах': mk(), 'C цэг таслал/том үсэг': mk(), 'D ганц үсгээр төгсөх': mk() }

for (const [lat, cyr] of pairs) {
  // A
  score('A', convert(lat), cyr, lat, S['A бүгдийг нэг дор'])
  // B: үг бичих бүрт дарна (өмнөх хэсэг аль хэдийн кирилл)
  let t = ''
  for (const w of lat.split(' ')) t = convert((t ? t + ' ' : '') + w)
  score('B', t, cyr, lat, S['B үг бүрийн дараа дарах'])
  // C: эхний үсэг том, асуулт/анхаарлын тэмдэг, давхар зай, шинэ мөр, emoji
  const lc = lat[0].toUpperCase() + lat.slice(1).replace(' ', '  ') + (/(uu|üü|ve|be)$/.test(lat) ? '?' : '!') + ' 🙂'
  const ec = cyr[0].toUpperCase() + cyr.slice(1)
  score('C', convert(lc), ec, lc, S['C цэг таслал/том үсэг'])
}
// D: хүмүүс асуух сул үгийг ганц үсгээр бичдэг (sain u, ireh u), хагас хөрвүүлсний дараа ч
for (const [l, c] of [['sain u', 'сайн уу'], ['hun u', 'хүн үү'], ['ireh u', 'ирэх үү'], ['ochih u', 'очих уу'], ['tsai u', 'цай юу'], ['sain bainu', 'сайн байна уу'], ['zugeer u', 'зүгээр үү'], ['zvgeer v', 'зүгээр үү']]) {
  score('D', convert(l), c, l, S['D ганц үсгээр төгсөх'])
  const [a, b] = l.split(' ')
  score('D', convert(convert(a) + ' ' + b), c, convert(a) + ' ' + b, S['D ганц үсгээр төгсөх'])
}

let fail = false
for (const [k, s] of Object.entries(S)) {
  const p = (a, b) => (b ? ((100 * a) / b).toFixed(1) : '0') + '%'
  console.log(`${k.padEnd(26)} өгүүлбэр ${p(s.exact, s.sent).padStart(6)} бүтэн зөв · үг ${p(s.ok, s.words).padStart(6)} · үлдсэн латин ${s.left}`)
  if (process.env.SHOW) { for (const x of s.leftList) console.log('   латин үлдсэн:', x); for (const x of s.bad.slice(0, 40)) console.log('   буруу:', x) }
  if (s.leftList.some((x) => !KNOWN_LEFT.has(x.split(' ')[0]))) fail = true
}
// Үг бүрийн дараа дарахад нэг дор дарсантай адил үр дүн гарах ёстой
// Зөвхөн дараагийн үгээр ялгагддаг (зуун/зүүн талд, дуу/дүү охин): B горимд тэр үг хараахан бичигдээгүй тул тооцохгүй
const LOOKAHEAD = /^(зүүн ≠ зуун|дүү ≠ дуу|бие ≠ бий|бүс ≠ бус|хол ≠ хөл|нөгөө ≠ ногоо|увс ≠ өвс|өвс ≠ увс|үс ≠ ус|зүү ≠ зуу|уур ≠ өөр|бус ≠ бүс|бөх ≠ бүх|түр ≠ төр|үүд ≠ ууд|нуур ≠ нүүр|луу ≠ лүү|өр ≠ үр|өрийн ≠ үрийн|өв ≠ үү|сүмд ≠ сумд) /
const a = S['A бүгдийг нэг дор'], b = S['B үг бүрийн дараа дарах']
const worse = a.ok - b.ok - (b.bad.filter((x) => LOOKAHEAD.test(x)).length - a.bad.filter((x) => LOOKAHEAD.test(x)).length)
if (worse > 2) { console.log(`✗ Үг бүрийн дараа дарахад ${worse} үг муу болж байна`); fail = true }
console.log(fail ? '✗ Латин үлдсэн эсвэл B горим муу' : '✓ Латин үг үлдээгүй')
if (fail) process.exitCode = 1
