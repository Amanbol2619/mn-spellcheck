// Санамсаргүй бичиг алдаа: зөв үгийн нэг үсгийг өөрчилж, хоёр толь хэдийг нь алгасахыг хэмжинэ (ажиллуулах бүрт өөр)
import fs from 'node:fs'
import { spell } from '../spell.js'
const N = new Set(fs.readFileSync(process.argv[2] + '.forms', 'utf8').split('\n'))
const src = ['everyday.txt', 'latin-chat15.txt', 'random-sentences.txt'].map((f) => fs.readFileSync(new URL('../test/' + f, import.meta.url), 'utf8')).join(' ')
const ws = [...new Set(src.match(/(?<![А-Яа-яӨөҮүЁё])[а-яөүё]{4,}/g))].filter((w) => spell(w) && N.has(w)), R = (n) => (Math.random() * n) | 0, AB = 'аэиоуөүйбвгджзлмнрстхцчшь'
let t = 0, o = 0, n = 0, only = []
while (t < 10000) {
  const w = ws[R(ws.length)], i = R(w.length), k = R(4)
  const x = k === 0 ? w.slice(0, i) + w.slice(i + 1) : k === 1 ? w.slice(0, i) + AB[R(AB.length)] + w.slice(i) : k === 2 ? w.slice(0, i) + AB[R(AB.length)] + w.slice(i + 1) : w.slice(0, i) + (w[i + 1] ?? '') + w[i] + w.slice(i + 2)
  if (x === w) continue
  t++; const a = spell(x), b = N.has(x); o += a; n += b; if (b && !a) only.push(x)
}
console.log('10000 санамсаргүй алдаанаас зөв гэж алгассан: хуучин', (o / 100).toFixed(1) + '%', 'шинэ', (n / 100).toFixed(1) + '%'); console.log(only.slice(0, 40).join(' '))
