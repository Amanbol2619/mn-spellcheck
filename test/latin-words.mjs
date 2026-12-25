// Хамгийн түгээмэл 30,000 үгийг гурван янзын латинаар бичээд буцааж хөрвүүлнэ (давтамжаар жигнэсэн зөв хувь)
import fs from 'node:fs'
import { toCyrillic, spell } from '../spell.js'
const F = new Map(fs.readFileSync(new URL('../data/freq.tsv', import.meta.url), 'utf8').split('\n').map((l) => l.split('\t')).map((a) => [a[0], +a[1]]))
const words = [...F].filter((a) => /^[а-яөүё]{3,}$/.test(a[0]) && spell(a[0])).sort((a, b) => b[1] - a[1]).slice(0, 30000)
const B = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'ii', ь: 'i', э: 'e', ю: 'yu', я: 'ya', ө: 'u', ү: 'u' }
let bad = 0
for (const [name, m] of [['ө,ү=u', B], ['ө=o', { ...B, ө: 'o' }], ['ү=v, х=kh', { ...B, ү: 'v', х: 'kh' }]]) {
  let total = 0, ok = 0
  const seen = new Set()
  for (const [w, q] of words) {
    const l = [...w].map((c) => m[c] ?? c).join('').replace(/iii/g, 'ii')
    if (seen.has(l)) continue // ижил латинтай үгийн түгээмлийг нь л шалгана
    seen.add(l); total += q
    if (toCyrillic(l) === w) ok += q
  }
  const p = (100 * ok) / total
  console.log(`${p >= 99.2 ? '✓' : '✗'} ${name}: ${p.toFixed(2)}%`)
  if (p < 99.2) bad = 1
}
process.exitCode = bad
