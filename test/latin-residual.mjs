// node test/latin-residual.mjs <кирилл өгүүлбэрийн файл> [n]
// Кирилл өгүүлбэрийг хүмүүсийн латинаар бичдэг 3 янзаар бичээд "Латин → Кирилл" товч дарсан мэт хөрвүүлнэ.
// Хэмжүүр: үг зөв болсон %, латинаар үлдсэн үг %, хамгийн их үлддэг/буруудаг үгс (SHOW=1)
import fs from 'node:fs'
import { check } from '../spell.js'
const base = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya' }
const schemes = {
  'A ө→o ү→u': { ...base, ө: 'o', ү: 'u' },
  'B ө→u ү→u': { ...base, ө: 'u', ү: 'u' },
  'C ү→v х→kh': { ...base, ө: 'o', ү: 'v', х: 'kh' },
}
const lines = fs.readFileSync(process.argv[2], 'utf8').split('\n').map((l) => l.split('\t').pop().trim()).filter((l) => l.split(' ').length >= 4).slice(0, +(process.argv[3] ?? 1000))
let fail = false
for (const [name, map] of Object.entries(schemes)) {
  let tot = 0, ok = 0, left = 0
  const leftC = {}, badC = {}
  const toks = (x) => x.toLowerCase().match(/[\p{L}]+/gu) ?? []
  for (const line of lines) {
    // бүтэн мөрийг (цэг, тоо, зураастай нь) латинаар бичнэ: Д.Батболд → D.Batbold, 2020-ны → 2020-nii
    const lat = [...line].map((c) => { const l = map[c.toLowerCase()]; return l === undefined ? c : c !== c.toLowerCase() && l ? l[0].toUpperCase() + l.slice(1) : l }).join('')
    let text = lat
    const iss = check(text, [], { latin: 'force' }).filter((i) => i.type === 'latin' && i.message.startsWith('Латинаар') && i.suggestions[0])
    for (const i of iss.sort((a, b) => b.start - a.start)) text = text.slice(0, i.start) + i.suggestions[0] + text.slice(i.end)
    const orig = toks(line).filter((w) => !/[a-z]/.test(w)), got = toks(text).filter((w, k, a) => true)
    if (got.length !== toks(line).length) { tot += orig.length; continue } // нэг үг хоёр болсон (bainuu → байна уу)
    toks(line).forEach((o, k) => {
      if (/[a-z]/.test(o)) return // эх мөрөнд латинаар байсан үг
      tot++
      if (got[k] === o) ok++
      else if (/[a-z]/.test(got[k])) { left++; leftC[o + '←' + got[k]] = (leftC[o + '←' + got[k]] ?? 0) + 1 }
      else badC[o + '≠' + got[k]] = (badC[o + '≠' + got[k]] ?? 0) + 1
    })
  }
  const pct = (a) => ((100 * a) / tot).toFixed(1) + '%'
  console.log(`${name}: ${tot} үг — зөв ${pct(ok)}, латин үлдсэн ${pct(left)} (${left})`)
  if (process.env.SHOW) {
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k}×${v}`).join('  ')
    console.log('  үлдсэн:', top(leftC)); console.log('  буруу:', top(badC))
  }
  if (left / tot > 0.006) fail = true
}
if (fail) { console.log('✗ 0.6%-иас их латин үг үлдсэн'); process.exitCode = 1 }
