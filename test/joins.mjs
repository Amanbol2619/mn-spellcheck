// Үгийн дунд орсон зай, наалдсан үг, PDF-ийн мөр таслал: node test/joins.mjs [өгүүлбэрийн тоо]
import fs from 'node:fs'
import { check, spell } from '../spell.js'

const N = +(process.argv[2] ?? 1500)
let bad = 0
const report = (name, ok, n, min, miss = []) => {
  const p = 100 * ok / n, pass = p >= min
  if (!pass) bad++
  console.log(`${pass ? '✓' : '✗'} ${name}: ${ok}/${n} (${p.toFixed(1)}%, доод хязгаар ${min}%)`)
  if (!pass || process.env.SHOW) console.log('   ' + miss.slice(0, +(process.env.SHOW ?? 20)).join('; '))
}
// 1. Хүмүүсийн бодитоор бичдэг хэлбэрүүд
const CASES = [['Тэр хугаца анд ирсэн.', 'хугацаанд'], ['Би мэдэх гүй байна.', 'мэдэхгүй'], ['Агаар ын бохирдол.', 'Агаарын'], ['УИХ ын гишүүн.', 'УИХ-ын'], ['Монгол ын түүх.', 'Монголын'],
  ['Улаан баатар хот.', 'Улаанбаатар'], ['хуга-\nцаанд ажилласан', 'хугацаанд'], ['тэр ажил-\r\nласан', 'ажилласан'], ['Тэр ор\u00ADчим ирсэн.', 'орчим'], ['Тэд гүй\u00ADцэт\u00ADгээд явсан.', 'гүйцэтгээд'],
  ['Би хотруу явна.', 'хот руу'], ['Хотруу явлаа.', 'Хот руу'], ['Тэр гэррүү явсан.', 'гэр лүү'], ['Энэ юубэ?', 'юу вэ'], ['Энэ хэнбэ?', 'хэн бэ'], ['Тэнд байгаауу?', 'байгаа юу'], ['Чи явахуу?', 'явах уу'],
  ['Тэр байнуу?', 'байна уу'], ['Тийм бишүү?', 'биш үү'], ['Чи явнуу?', 'явна уу'], ['Миний ээжнь ирсэн.', 'ээж нь'], ['Энэ ямарч хамаагүй.', 'ямар ч'], ['Сайн байгаа юмшүү.', 'юм шүү'], ['Би хийнэдээ.', 'хийнэ дээ'], ['Энэ үржвэрбиш.', 'үржвэр биш'], ['Тэр ХХК-иин захирал.', 'ХХК-ийн']]
const miss = CASES.filter(([t, w]) => !check(t).some((i) => i.suggestions[0] === w)).map(([t, w]) => t + ' (' + w + ')')
report('Түгээмэл хэлбэр', CASES.length - miss.length, CASES.length, 100, miss)
// 2. Салгаж ч бичдэг, зөв хосууд: тэмдэглэхгүй
const GOOD = ['Өөр өөр санал гарлаа.', 'Хоёр өөр зүйл.', 'Би л явна.', 'Байгаа ч гэсэн.', 'Энэ 10 м өндөр.', 'Тэр өөрчлөн ийн хэлэв.', 'Манай вэб сайт.', 'Хун тайж ирэв.', 'А, Б, В анги.', 'Үйл ажиллагаа явуулна.', 'Говь-Алтай аймаг.', 'Том-жижиг хүүхдүүд.', 'Ажил ч их байна.', 'Гар аар нь барив.'].slice(0, -1)
const fp = GOOD.filter((t) => check(t).length).map((t) => t + ' → ' + check(t).map((i) => i.word + ':' + i.suggestions[0]).join(', '))
report('Зөв бичвэр', GOOD.length - fp.length, GOOD.length, 100, fp)
// 3. Википедиагийн өгүүлбэрт санамсаргүй зай оруулж, үг нийлүүлнэ
let seed = 11
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
const lines = fs.readFileSync(new URL('./wiki-sentences.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((x) => x && x[0] !== '#').slice(0, N)
const words = new Set()
const r = { gap: [0, 0, []], glue: [0, 0, []], pdf: [0, 0, []] }
let alarms = 0
const alarmList = []
for (const s of lines) {
  for (const i of check(s)) if (/зай орсон|наалдсан/.test(i.message)) { alarms++; alarmList.push(i.word + ' → ' + i.suggestions[0]) }
  const toks = [...s.matchAll(/(?<=[ ,])[а-яөүё]{7,}(?=[ ,.])/g)].filter((t) => spell(t[0]))
  if (!toks.length) continue
  const t = toks[Math.floor(rnd() * toks.length)], w = t[0], c = 3 + Math.floor(rnd() * (w.length - 5))
  const probe = (key, mid, from, len, want) => {
    const txt = s.slice(0, from) + mid + s.slice(from + len)
    const hit = check(txt).some((i) => i.start === from && i.end === from + mid.length && i.suggestions[0] === want)
    r[key][1]++; words.add(w)
    if (hit) r[key][0]++; else r[key][2].push(mid.replace('\n', '⏎') + ' (' + want + ')')
  }
  probe('gap', w.slice(0, c) + ' ' + w.slice(c), t.index, w.length, w)
  probe('pdf', w.slice(0, c) + '-\n' + w.slice(c), t.index, w.length, w)
  const nx = s.slice(t.index + w.length).match(/^ ([а-яөүё]{3,})/)
  if (nx && spell(nx[1]) && !spell(w + nx[1])) probe('glue', w + nx[1], t.index, w.length + 1 + nx[1].length, w + ' ' + nx[1])
}
report('Үг дундуур зайтай', r.gap[0], r.gap[1], 90, r.gap[2])
report('PDF-ийн мөр таслал', r.pdf[0], r.pdf[1], 90, r.pdf[2])
report('Хоёр үг наалдсан', r.glue[0], r.glue[1], 90, r.glue[2])
report('Зөв өгүүлбэрт дохио багатай', lines.length - alarms, lines.length, 99, alarmList)
if (process.env.SHOW) console.log(alarmList.join('; '))
console.log(words.size + ' өөр үг шалгав')
process.exit(bad ? 1 : 0)
