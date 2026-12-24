// Буцаахад дүрмээр алдагддаг бодит үгсийн жагсаалт → data/mongol-rev.js. mongol-bichig.js эсвэл толь өөрчлөгдвөл дахин ажиллуулна
import fs from 'node:fs'
const out = new URL('../data/mongol-rev.js', import.meta.url)
const MIN = +(process.argv[2] ?? 5), SKIP = +(process.argv[3] ?? 0)
fs.writeFileSync(out, "export default ''\n")
const { toMongolScript, fromMongolScript, spell } = await import('../spell.js')
const FQ = new Map(fs.readFileSync(new URL('../data/freq.tsv', import.meta.url), 'utf8').split('\n').map((l) => l.split('\t')).map(([w, f]) => [w, +f || 0]))
const list = []
let i = 0
for (const [w, f] of FQ) {
  if (f < MIN || !/^[а-яөүё]{3,}$/.test(w) || (!spell(w) && !spell(w[0].toUpperCase() + w.slice(1)))) continue
  if (/сч(ээ)?$/.test(w)) continue // зөв бичгийн дүрмээр хүсэж, үүсэж
  if (SKIP && i++ % SKIP === 0) continue // хэмжилт: үлдээсэн үгсийг жагсаалтад оруулахгүй
  const m = toMongolScript(w)
  if (/[ а-яөүё]/.test(m)) continue
  const b = fromMongolScript(m).toLowerCase()
  if (b !== w && (FQ.get(b) ?? 0) < f) list.push(w)
}
fs.writeFileSync(out, '// Дүрмээр буцаахад алдагддаг үгс (scripts/build-mongol-rev.mjs), CC BY-SA 4.0\nexport default ' + JSON.stringify(list.join(' ')) + '\n')
console.log('words', list.length)
