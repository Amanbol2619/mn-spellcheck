// node test/rukb.mjs <file> [n] — ө→о, ү→у болгож, өөрчлөгдсөн үг бүрийг шалгана
import fs from 'node:fs'
const { check } = await import('../spell.js')
const lines = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => /[өүӨҮ]/.test(l)).slice(0, +(process.argv[3] ?? 2000))
let tot = 0, flagged = 0, top1 = 0, top3 = 0, wrongWord = 0
const miss = {}, bad = {}
for (const line of lines) {
  const ru = line.replace(/ө/g, 'о').replace(/ү/g, 'у').replace(/Ө/g, 'О').replace(/Ү/g, 'У')
  const iss = check(ru)
  const W = /[А-Яа-яЁёӨөҮү]+/g
  let m
  while ((m = W.exec(line))) {
    const orig = m[0]; if (!/[өүӨҮ]/.test(orig)) continue
    tot++
    const i = iss.find((x) => x.start <= m.index && x.end >= m.index + orig.length)
    if (!i) { miss[orig.toLowerCase()] = (miss[orig.toLowerCase()] ?? 0) + 1; continue }
    flagged++
    const s = i.suggestions.map((x) => x.toLowerCase()), o = orig.toLowerCase()
    if (s[0] === o) top1++; else bad[o + '←' + i.word.toLowerCase() + ':' + (s[0] ?? '∅')] = (bad[o + '←' + i.word.toLowerCase() + ':' + (s[0] ?? '∅')] ?? 0) + 1
    if (s.slice(0, 3).includes(o)) top3++
  }
}
const pct = (a) => Math.round((100 * a) / tot) + '%'
console.log(`${lines.length} мөр, өөрчлөгдсөн үг ${tot}: илэрсэн ${pct(flagged)}, top1 ${pct(top1)}, top3 ${pct(top3)}`)
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => k + '×' + v).join('  ')
console.log('ИЛРЭЭГҮЙ:', top(miss, 60))
console.log('БУРУУ САНАЛ:', top(bad, 60))
