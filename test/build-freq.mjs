// node test/build-freq.mjs wiki.tsv:0.3 news.tsv:0.2 cc100.tsv:0.5:web
//   Корпус бүрийг эхний файлын (Википедиа) хэмжээнд шилжүүлж, жингээр нийлүүлнэ.
//   :web — засваргүй вэб текст: алдаатай хэлбэр олон тул known-д тооцохгүй.
//   data/freq.tsv  — толинд байгаа үгсийн давтамж (санал эрэмбэлэхэд)
//   data/known.tsv — толинд байхгүй ч олон гардаг үгс (нэр, шинэ хэлбэр)
import fs from 'node:fs'
import { spell } from '../spell.js'

const corpora = process.argv.slice(2).map((a) => {
  const web = a.endsWith(':web')
  if (web) a = a.slice(0, -4)
  const i = a.lastIndexOf(':')
  const hasW = i > 2 && !isNaN(+a.slice(i + 1))
  const file = hasW ? a.slice(0, i) : a
  const weight = hasW ? +a.slice(i + 1) : 1
  const m = new Map()
  let total = 0
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    const [w, n] = l.split('\t')
    if (!w || !n) continue
    m.set(w, +n)
    total += +n
  }
  return { m, weight, total, web }
})
const base = corpora[0].total
const merged = new Map(), raw = new Map(), trusted = new Map()
for (const { m, weight, total, web } of corpora) {
  const k = (weight * base) / total
  for (const [w, n] of m) {
    merged.set(w, (merged.get(w) ?? 0) + n * k)
    raw.set(w, Math.max(raw.get(w) ?? 0, n))
    if (!web) trusted.set(w, (trusted.get(w) ?? 0) + (n * base) / total)
  }
}
const ok = [], known = []
for (const [w, f] of [...merged].sort((a, b) => b[1] - a[1])) {
  if (raw.get(w) < 3 || w.length < 2 || w.length > 40) continue
  const n = Math.max(1, Math.round(f))
  if (spell(w) || spell(w[0].toUpperCase() + w.slice(1))) ok.push(`${w}\t${n}`)
  else if ((trusted.get(w) ?? 0) >= 15) known.push(`${w}\t${Math.round(trusted.get(w))}`)
}
fs.writeFileSync('data/freq.tsv', ok.join('\n') + '\n')
fs.writeFileSync('data/known.tsv', known.join('\n') + '\n')
console.log(ok.length, 'freq,', known.length, 'known')
