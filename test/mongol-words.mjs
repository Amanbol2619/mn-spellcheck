// 30,000 түгээмэл үгийг монгол бичиг рүү хөрвүүлээд буцаана (давтамжаар жигнэсэн зөв хувь)
import fs from 'node:fs'
import { toMongolScript, fromMongolScript, spell } from '../spell.js'
const words = fs.readFileSync(new URL('../data/freq.tsv', import.meta.url), 'utf8').split('\n').map((l) => l.split('\t')).filter((a) => /^[а-яөүё]{3,}$/.test(a[0]) && spell(a[0])).map((a) => [a[0], +a[1]]).sort((a, b) => b[1] - a[1]).slice(0, 30000)
let total = 0, ok = 0
const bad = []
for (const [w, q] of words) { total += q; const r = fromMongolScript(toMongolScript(w)).toLowerCase(); if (r === w) ok += q; else bad.push(w + '→' + r) }
const p = (100 * ok) / total
console.log(`${p >= 99.3 ? '✓' : '✗'} ${words.length} үг: ${p.toFixed(2)}%`)
if (process.env.SHOW) console.log(bad.join(' '))
if (p < 99.3) process.exitCode = 1
