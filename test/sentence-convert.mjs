// Бүтэн өгүүлбэрийн хөрвүүлэлт: кирилл → латин (4 хэв) → кирилл, кирилл → монгол бичиг → кирилл
// node test/sentence-convert.mjs [файл] [тоо]   SHOW=30: түгээмэл алдааг харуулна
import fs from 'node:fs'
import { toCyrillic, toMongolScript, fromMongolScript, spell } from '../spell.js'

const file = process.argv[2] ?? new URL('./wiki-sentences.txt', import.meta.url)
const N = +(process.argv[3] ?? 800), SHOW = +(process.env.SHOW ?? 0)
const CYR = /[А-Яа-яӨөҮүЁё-]+/g, ANY = /[A-Za-zА-Яа-яӨөҮүЁё-]+/g
let lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((x) => x.length > 30 && x.length < 200 && /^[А-ЯӨҮЁ][А-Яа-яӨөҮүЁё ,.?!-]+$/.test(x))
const step = Math.max(1, lines.length / N)
lines = Array.from({ length: Math.min(N, lines.length) }, (_, i) => lines[Math.floor(i * step)])

const BASE = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'ii', ь: 'i', э: 'e', ю: 'yu', я: 'ya', ө: 'u', ү: 'u' }
const STYLES = [['ө,ү=u', {}, 98.5, 86], ['ө=o, ьгүй', { ө: 'o', ь: '' }, 98.4, 86], ['ү=v, х=kh', { ө: 'o', ү: 'v', х: 'kh', в: 'w', й: 'y' }, 98.7, 88], ['ö, ü', { ө: 'ö', ү: 'ü' }, 98.8, 88]]
const latin = (s, over) => { const m = { ...BASE, ...over }; return [...s].map((c) => { const l = c.toLowerCase(), x = m[l]; return x === undefined ? c : c === l || !x ? x : x[0].toUpperCase() + x.slice(1) }).join('') }

const known = new Map(), all = new Set()
const isWord = (w) => { if (!known.has(w)) known.set(w, spell(w)); return known.get(w) }
let bad = 0
function run(name, conv, minW, minS) {
  let n = 0, ok = 0, sent = 0, used = 0
  const miss = new Map()
  for (const s of lines) {
    const a = s.match(CYR), b = conv(s).match(ANY) ?? []
    used++
    if (a.length !== b.length) continue // үгийн тоо зөрсөн өгүүлбэр буруугаар тооцогдоно
    let good = true
    a.forEach((w, i) => {
      if ((i && /^[А-ЯӨҮЁ]/.test(w)) || !isWord(w)) return // нэр, толинд байхгүй үгийг тооцохгүй
      const x = w.toLowerCase(), y = b[i].toLowerCase()
      n++; all.add(x)
      if (x === y) ok++
      else { good = false; miss.set(`${x} → ${y}`, (miss.get(`${x} → ${y}`) ?? 0) + 1) }
    })
    if (good) sent++
  }
  const w = 100 * ok / n, q = 100 * sent / used, pass = w >= minW && q >= minS
  if (!pass) bad++
  console.log(`${pass ? '✓' : '✗'} ${name.padEnd(12)} үг ${w.toFixed(2)}% (${n}), өгүүлбэр ${q.toFixed(1)}% (${used})`)
  if (SHOW) console.log([...miss].sort((x, y) => y[1] - x[1]).slice(0, SHOW).map(([k, v]) => `    ${v} ${k}`).join('\n'))
}
for (const [name, over, w, q] of STYLES) run(name, (s) => toCyrillic(latin(s, over)), w, q)
// Өөрийн толь илүү олон үг таньдаг тул өгүүлбэрт тооцогдох үг нь олон: босго нь 86. Ижил үгээр харьцуулахад хуучнаас доогуур биш
run('монгол бичиг', (s) => fromMongolScript(toMongolScript(s)), 99, process.env.OWN_DICT === '0' ? 87 : 86)
console.log(`${all.size} өөр үг шалгав`)
process.exit(bad ? 1 : 0)
