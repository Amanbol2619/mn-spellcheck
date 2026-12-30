// Өөрийн толь: шалгагчид dictionary-mn-ийн оронд залгах хувилбар (OWN_DICT=1)
import fs from 'node:fs'
import zlib from 'node:zlib'
import { has } from './dawg.mjs'
const load = (f) => { const b = zlib.brotliDecompressSync(fs.readFileSync(new URL(f, import.meta.url))); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const G = load('./words.dawg.br'), P = load('./names.dawg.br') // үг; ихэвчлэн томоор бичдэг нэр
const SUF = /^(?:ы|ий|ын|ийн|гийн|ыг|ийг|г|д|т|[аэоө]д|н?[аэоө]{2}[ср](?:[аэоө]{2})?|т[аэо]й(?:г[аэоө]{2})?|[аэоө]{2}|г[аэоө]{2}|[ыи]й?нх[аэоө]{2}|гүй)$/
// Хэв, байдлын дагаврын гинж: ойлгол-цогоо, харуул-алц, инээл-гэчих. Үндэс нь толинд байж, цаадах хэсэг нь ердийн үйл үгийнхтэй ижил хувирсан байх ёстой
const LINK = [['чих', { а: 'явчих', э: 'хийчих', о: 'ойлгочих', ө: 'өгчих' }], ['цгаа', { а: 'явцгаа' }], ['цгээ', { э: 'хийцгээ' }], ['цгоо', { о: 'болцгоо' }], ['цгөө', { ө: 'өгцгөө' }], ['уул', { а: 'явуул', о: 'оруул' }], ['үүл', { э: 'үзүүл', ө: 'өгүүл' }],
  ['алц', { а: 'ярилц' }], ['элц', { э: 'хэлэлц' }], ['олц', { о: 'оролц' }], ['өлц', { ө: 'өрсөлц' }], ['агд', { а: 'харагд' }], ['эгд', { э: 'үзэгд' }], ['огд', { о: 'бодогд' }], ['өгд', { ө: 'мөрдөгд' }], ['схий', { а: 'гялсхий', э: 'гялсхий', о: 'гялсхий', ө: 'гялсхий' }]]
const har = (w) => { const v = w.replace(/[^аоуяёыэөүе]/g, ''); if (!v) return 'э'; const b = /[аоуяё]/.test(v); if (b && /[эөү]/.test(v)) return ''; const l = v.replace(/[уыүе]/g, '').at(-1); return b ? (l === 'о' || l === 'ё' ? 'о' : 'а') : l === 'ө' ? 'ө' : 'э' }
const inf = (p, d) => { for (const v of ['', 'а', 'э', 'о', 'ө', 'и']) if (has(G, p + v + 'х')) return true; return d < 2 && chain(p + 'х', d + 1) }
function chain(l, d = 0) {
  if (l.length < 7) return false
  const h = har(l)
  if (!h) return false
  for (const [e, px] of LINK) {
    if (!px[h]) continue
    const i = l.lastIndexOf(e)
    if (i < 3) continue
    const post = l.slice(i + e.length)
    if (!has(G, px[h] + post) && !(post === 'х' && has(G, px[h] + h + 'х'))) continue
    const p = l.slice(0, i)
    if (inf(p, d) || (e === 'чих' && /[аэоөи]$/.test(p) && inf(p.slice(0, -1), d))) return true
  }
  return false
}
export function spell(w) {
  const l = w.toLowerCase()
  if (/^клубо[ор]/.test(l)) return false // клубаас, клубээр
  if (has(G, l)) return true
  if (w === l) return chain(l)
  if (has(P, l)) return true
  for (let i = l.length - 1; i > 2; i--) if (SUF.test(l.slice(i)) && has(P, l.slice(0, i))) return true
  return false
}
// Зураастай оноосон нэр
export const HYPHENED = ('Баян-Өлгий Замын-Үүд Баруун-Урт Баян-Овоо Баян-Уул Баян-Уянга Баян-Өндөр Баян-Адарга Баян-Агт Баян-Айраг Баян-Далай Баян-Жаргалан Баян-Мөнх Баян-Өнжүүл Бат-Өлзий Бат-Ширээт Бат-Очир Бат-Эрдэнэ Бат-Оргил Бат-Уул Бат-Үүл Бат-Амгалан ' +
  'Гурван-Эс Их-Уул Их-Хэт Их-Тамир Нарийн-Тээл Өмнө-Говь Өвөр-Хангай Сайхан-Овоо Сайн-Ойдов Тариат-Уул Төв-Уул Улаан-Уул Улаан-Од Хар-Ус Хөх-Уул Цагаан-Овоо Цагаан-Уул Цагаан-Үүр Цэнхэр-Мандал Чандмань-Өндөр Эрдэнэ-Очир Эрдэнэ-Уул Мөнх-Эрдэнэ Мөнх-Оргил Мөнх-Очир Ган-Эрдэнэ Ган-Очир Энх-Амгалан Энх-Оргил Энх-Тайван Алтан-Очир Алтан-Уул Дэлгэр-Өлзий Өлзий-Орших Өнөр-Эрдэнэ').split(' ')
// Үндсэн давтамжийн санд нэмэх үгс: [үг, тоо]
export const freqAdd = () => zlib.brotliDecompressSync(fs.readFileSync(new URL('./freq.tsv.br', import.meta.url))).toString('utf8').split('\n').filter(Boolean).map((l) => { const [w, n] = l.split('\t'); return [w, +n] })
