// node test/robust.mjs — урт үг, том бичвэр шалгагчийг гацаахгүй; зөв ховор үгийг буруу гэж хэлэхгүй; нөхцөлийн зохицол
import { check, toCyrillic } from '../spell.js'
let bad = 0
const ok = (n, v, m = '') => { console.log(`${v ? '✓' : '✗'} ${n} ${m}`); if (!v) bad++ }
const time = (t) => { const s = performance.now(); const r = check(t, [], { style: true }); return [performance.now() - s, r] }

const LONG = 'өнөөдөрбигэртээбайгаадхоолоохийгээднайзуудтайгааутсаарярилаа'.repeat(8)
time('Сайн байна уу')
const [a, ra] = time(LONG.slice(0, 400))
ok('400 үсэгтэй наалдсан үг', a < 1500 && ra.length === 1, `${a.toFixed(0)} мс`)
let x = 11
const rnd = (n) => (x = (x * 1103515245 + 12345) % 2147483648) % n, L = 'абвгдежзийклмноөпрстуүхцчшыьэюя'
let junk = ''
while (junk.length < 49000) { for (let i = 0; i < 6 + rnd(8); i++) junk += L[rnd(L.length)]; junk += ' ' }
const [b] = time(junk)
ok('49,000 тэмдэгт, бүгд буруу үг', b < 12000, `${(b / 1000).toFixed(1)} сек`)

const FIX = 'Би гэр рүү явлаа.:лүү|Бид хот луу явна.:руу|Дархан рүү явсан.:руу|Дэлхий руу харав.:рүү|Энэ хот дэх сургууль.:дахь|Манай гэр дахь ном.:дэх|Монгол дах байдал.:дахь|Тэр ийн хүсч байна.:хүсэж|Асуудал үүсч байна.:үүсэж'
const miss = FIX.split('|').map((l) => l.split(':')).filter(([t, w]) => !check(t, [], { style: true }).some((i) => i.suggestions[0] === w))
ok('руу/рүү/луу/лүү, дахь/дэх, хүсч → хүсэж', !miss.length, miss.map((m) => m[0]).join(' '))

const GOOD = ['Би гэр лүү, хот руу, дэлхий рүү явна.', 'Хот дахь, гэр дэх, гурав дахь, нэг дэх.', 'Цагаан луу дэрвэв.', 'Орос руу, Япон руу явлаа.', 'Хувцсаа өлгүүрт өлгөнө.', 'Харандаагаа мэрэх муу зуршил.', 'Зочид бэрийн даашинзыг магтав.',
  'Энэ бол ерөнхий бодлогоо хэрэгжүүлэх эрх мэдэл.', 'Улсын дугаар олголттой холбоотой асуудал.', 'Тэр хөл бөмбөг тоглодог.', 'Хаалга үүд нээлттэй байна.', 'Тэд тал тал тийшээ явав.', 'Манайх Model S, Model X машинтай.', '“Sobrino de Botín” ресторан Испанид бий.',
  'Гаргийн хөдөлгөөнийг ажиглав.', 'Ном амтанд нь оров.', '«Сэрцгээ!» сэтгүүл гарлаа.']
const flag = GOOD.map((t) => [t, check(t, [], { style: true }).map((i) => i.word + '→' + (i.suggestions[0] ?? ''))]).filter(([, i]) => i.length)
ok('Зөв өгүүлбэрт дохио алга', !flag.length, flag.map((f) => f.join(' ')).join(' | '))

const LAT = 'goe duu shuu:гоё дуу шүү|bi medqu:би мэдэхгүй|estei goe:ёстой гоё|haha tiim:хаха тийм|bexdex:бэхдэх|dugancag:дуганцаг'
const l = LAT.split('|').map((p) => p.split(':')).filter(([s, t]) => { const r = toCyrillic(s); return (r.text ?? r) !== t })
ok('Чатын латин', !l.length, l.map((p) => p[0] + ' → ' + (toCyrillic(p[0]).text ?? toCyrillic(p[0]))).join(', '))
process.exit(bad ? 1 : 0)
