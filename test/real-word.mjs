// Нэг үсгийн алдаа өөр зөв үг болчихвол хэдэн хувийг нь барих вэ: хөрш товч, өөр үсэг, дутуу, илүү, байр солигдсон.
// Өгүүлбэр бүрд нэг алдаа, санамсаргүй үг. Цэвэр бичвэрт хэдэн сэжиг гарахыг ч тоолно. SEED=7 гэж өөр алдаа үүсгэнэ
import fs from 'node:fs'
import { check, spell } from '../spell.js'
const L = [...new Set(['random-sentences.txt', 'everyday.txt'].flatMap((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').split(/\r?\n/)))].filter((s) => s.length > 20 && s.length < 220 && /^[^A-Za-z|]+$/.test(s)).slice(0, 5000)
let sd = +(process.env.SEED || 1) * 7919
const rnd = (n) => { sd ^= sd << 13; sd ^= sd >>> 17; sd ^= sd << 5; return (sd >>> 0) % n }
const near = {}
;['фцужэнгшүзкъ', 'йыбөахролдп', 'ячёсмитьвю'].forEach((r, y, R) => [...r].forEach((c, x) => { for (const [dy, dx] of [[0, 1], [1, 0], [1, -1]]) { const d = R[y + dy]?.[x + dx]; if (d) { (near[c] ??= []).push(d); (near[d] ??= []).push(c) } } }))
const AB = [...'абвгдезийклмнопөрстуүхцчшыьэюя'], put = (w, i, n, s) => w.slice(0, i) + s + w.slice(i + n)
// [алдаа үүсгэх, анзаарах ёстой доод хувь]
const KIND = {
  'хөрш товч': [(w) => [...w].flatMap((c, i) => (near[c] ?? []).map((d) => put(w, i, 1, d))), 42],
  'өөр үсэг': [(w) => [...w].flatMap((c, i) => AB.filter((d) => d !== c && !near[c]?.includes(d)).map((d) => put(w, i, 1, d))), 38],
  'дутуу үсэг': [(w) => [...w].map((c, i) => put(w, i, 1, '')), 34],
  'илүү үсэг': [(w) => [...w].flatMap((c, i) => [c, ...(near[c] ?? [])].map((d) => put(w, i, 0, d))), 50],
  'байр солигдсон': [(w) => [...w].slice(1).map((c, i) => put(w, i, 2, c + w[i])), 42],
}
const K = Object.keys(KIND), R = Object.fromEntries(K.map((k) => [k, [0, 0, 0]]))
let bad = 0, words = 0, flags = 0
L.forEach((s, q) => {
  words += (s.match(/[а-яөүё]+/gi) ?? []).length
  flags += check(s).filter((i) => i.type === 'suspect').length
  const k = K[q % K.length], T = [...s.matchAll(/(?<=[ ,])[а-яөүё]{3,}(?=[ ,.])/g)]
  for (let a = 0; a < 4 && T.length; a++) {
    const t = T[rnd(T.length)], w = t[0], c = [...new Set(KIND[k][0](w))].filter((x) => x !== w && x.length > 1 && spell(x))
    if (!c.length) continue
    const b = c[rnd(c.length)], h = check(put(s, t.index, w.length, b)).find((i) => i.start <= t.index && i.end >= t.index + b.length)
    R[k][0]++; if (h) R[k][1]++; if (h?.suggestions[0] === w) R[k][2]++
    break
  }
})
for (const k of K) { const [n, c, o] = R[k], p = (100 * c) / n, ok = p >= KIND[k][1]; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${k}: ${n} алдаа, анзаарсан ${p.toFixed(1)}%, зөв санал ${((100 * o) / n).toFixed(1)}%`) }
const f = (1e4 * flags) / words, okF = f <= 15
console.log(`${okF ? '✓' : '✗'} цэвэр бичвэр: ${words} үг, сэжиг ${flags} (10 мянган үгт ${f.toFixed(1)})`)
process.exitCode = bad || !okF ? 1 : 0
