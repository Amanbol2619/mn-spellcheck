// Өөрийн толь: шалгагчид dictionary-mn-ийн оронд залгах хувилбар (OWN_DICT=1)
import fs from 'node:fs'
import zlib from 'node:zlib'
import { has } from './dawg.mjs'
const load = (f) => { const b = zlib.brotliDecompressSync(fs.readFileSync(new URL(f, import.meta.url))); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const G = load('./words.dawg.br'), P = load('./names.dawg.br') // үг; ихэвчлэн томоор бичдэг нэр
const SUF = /^(?:ы|ий|ын|ийн|гийн|ыг|ийг|г|д|т|[аэоө]д|н?[аэоө]{2}[ср](?:[аэоө]{2})?|т[аэо]й(?:г[аэоө]{2})?|[аэоө]{2}|г[аэоө]{2}|[ыи]й?нх[аэоө]{2}|гүй)$/
export function spell(w) {
  const l = w.toLowerCase()
  if (has(G, l)) return true
  if (w === l) return false
  if (has(P, l)) return true
  for (let i = l.length - 1; i > 2; i--) if (SUF.test(l.slice(i)) && has(P, l.slice(0, i))) return true
  return false
}
// Зураастай оноосон нэр
export const HYPHENED = ('Баян-Өлгий Замын-Үүд Баруун-Урт Баян-Овоо Баян-Уул Баян-Уянга Баян-Өндөр Баян-Адарга Баян-Агт Баян-Айраг Баян-Далай Баян-Жаргалан Баян-Мөнх Баян-Өнжүүл Бат-Өлзий Бат-Ширээт Бат-Очир Бат-Эрдэнэ Бат-Оргил Бат-Уул Бат-Үүл Бат-Амгалан ' +
  'Гурван-Эс Их-Уул Их-Хэт Их-Тамир Нарийн-Тээл Өмнө-Говь Өвөр-Хангай Сайхан-Овоо Сайн-Ойдов Тариат-Уул Төв-Уул Улаан-Уул Улаан-Од Хар-Ус Хөх-Уул Цагаан-Овоо Цагаан-Уул Цагаан-Үүр Цэнхэр-Мандал Чандмань-Өндөр Эрдэнэ-Очир Эрдэнэ-Уул Мөнх-Эрдэнэ Мөнх-Оргил Мөнх-Очир Ган-Эрдэнэ Ган-Очир Энх-Амгалан Энх-Оргил Энх-Тайван Алтан-Очир Алтан-Уул Дэлгэр-Өлзий Өлзий-Орших Өнөр-Эрдэнэ').split(' ')
// Үндсэн давтамжийн санд нэмэх үгс: [үг, тоо]
export const freqAdd = () => zlib.brotliDecompressSync(fs.readFileSync(new URL('./freq.tsv.br', import.meta.url))).toString('utf8').split('\n').filter(Boolean).map((l) => { const [w, n] = l.split('\t'); return [w, +n] })
