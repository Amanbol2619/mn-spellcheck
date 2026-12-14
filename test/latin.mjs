// node test/latin.mjs <өгүүлбэрийн файл> [n] — кирилл өгүүлбэрийг латинаар бичсэн мэт болгож, буцааж хөрвүүлсэн нарийвчлалыг хэмжинэ
import fs from 'node:fs'
import { check } from '../spell.js'
const base = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya' }
const schemes = { 'A (ө→o, ү→u)': { ...base, ө: 'o', ү: 'u' }, 'B (ө→u, ү→u)': { ...base, ө: 'u', ү: 'u' } }
const lines = fs.readFileSync(process.argv[2], 'utf8').split('\n').map((l) => l.split('\t').pop()).filter((l) => l.split(' ').length >= 5).slice(0, +(process.argv[3] ?? 1000))
for (const [name, map] of Object.entries(schemes)) {
  let tot = 0, conv = 0, top1 = 0, top3 = 0
  const bad = {}
  for (const line of lines) {
    const words = line.match(/[А-Яа-яЁёӨөҮү]+/g) ?? []
    let lat = '', pos = []
    for (const w of words) {
      const l = [...w.toLowerCase()].map((c) => map[c] ?? c).join('')
      pos.push([lat.length, l.length, w.toLowerCase()]); lat += l + ' '
    }
    const iss = check(lat)
    for (const [st, len, orig] of pos) {
      if (!len) continue
      tot++
      const i = iss.find((x) => x.start === st && x.end === st + len)
      if (!i) continue
      conv++
      const s = i.suggestions.map((x) => x.toLowerCase())
      if (s[0] === orig) top1++; else { const k = orig + '←' + lat.slice(st, st + len) + ':' + (s[0] ?? '∅'); bad[k] = (bad[k] ?? 0) + 1 }
      if (s.slice(0, 3).includes(orig)) top3++
    }
  }
  const pct = (a) => Math.round((100 * a) / tot) + '%'
  console.log(`${name}: ${tot} үг — хөрвүүлсэн ${pct(conv)}, top1 ${pct(top1)}, top3 ${pct(top3)}`)
  if (process.argv[4]) console.log('  БУРУУ:', Object.entries(bad).sort((a, b) => b[1] - a[1]).slice(0, 70).map(([k, v]) => k + (v > 1 ? '×' + v : '')).join('  '))
}
