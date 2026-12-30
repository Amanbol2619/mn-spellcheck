// Түгээмэл төрлийн бичиг алдаа (санамсаргүй үг дээр): нөхцөл, эгшиг, тэмдэг. Ажиллуулах бүрт өөр
import fs from 'node:fs'
import { spell } from '../spell.js'
const N = new Set(fs.readFileSync(process.argv[2] + '.forms', 'utf8').split('\n'))
const src = fs.readdirSync(new URL('../test/', import.meta.url)).filter((f) => /^(everyday|latin-chat\d*|random-sentences|wiki-sentences)\.txt$/.test(f)).map((f) => fs.readFileSync(new URL('../test/' + f, import.meta.url), 'utf8')).join(' ')
const ws = [...new Set(src.match(/(?<![А-Яа-яӨөҮүЁё])[а-яөүё]{4,}/g))].filter((w) => spell(w) && N.has(w))
const T = {
  'ын/ийн солих': (w) => /ийн$/.test(w) ? w.replace(/ийн$/, 'ын') : /ын$/.test(w) ? w.replace(/ын$/, 'ийн') : w,
  'ыг/ийг солих': (w) => /ийг$/.test(w) ? w.replace(/ийг$/, 'ыг') : /ыг$/.test(w) ? w.replace(/ыг$/, 'ийг') : w,
  'д → нд': (w) => w.replace(/([аэоө])д$/, '$1нд'),
  'давхар гийгүүлэгч дутуу': (w) => w.replace(/([лнгр])\1/, '$1'),
  'урт эгшиг богино': (w) => w.replace(/(аа|ээ|оо|өө|уу|үү)(?=.)/, (m) => m[0]),
  'эгшиг илүү': (w) => w.replace(/([дтсцшжчх])([нлрм])(?=[аэоөиыуү])/, (m, a, b) => a + (/[аоу]/.test(w) ? 'а' : 'э') + b),
  'сүүлийн эгшиг дутуу': (w) => w.replace(/([дтсцх])[аэоө]([нлрмг])$/, '$1$2'),
  'ө/ү андуурах': (w) => w.replace(/[өү]/, (m) => (m === 'ө' ? 'ү' : 'ө')),
  'ж/ч андуурах': (w) => /[рвгс]ч$/.test(w) ? w.slice(0, -1) + 'ж' : /[аэоөл]ж$/.test(w) ? w.slice(0, -1) + 'ч' : w,
  'ь/ъ андуурах': (w) => w.replace(/[ьъ]/, (m) => (m === 'ь' ? 'ъ' : 'ь')),
}
let A = 0, B = 0, C = 0
for (const [k, f] of Object.entries(T)) {
  const p = ws.map((w) => [f(w), w]).filter(([x, w]) => x !== w).sort(() => Math.random() - 0.5).slice(0, 1000)
  const a = p.filter(([x]) => spell(x)).length, L = p.filter(([x]) => N.has(x)), o = L.filter(([x]) => !spell(x))
  A += p.length; B += a; C += L.length
  console.log(k.padEnd(26), String(p.length).padStart(4), 'алгассан: хуучин', String(a).padStart(3), 'шинэ', String(L.length).padStart(3), process.argv[3] ? o.slice(0, 14).map((x) => x.join('←')).join(' ') : '')
}
console.log('НИЙТ', A, 'хуучин', (100 * B / A).toFixed(1) + '%', 'шинэ', (100 * C / A).toFixed(1) + '%')
