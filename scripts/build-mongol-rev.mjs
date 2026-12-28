// Буцаахад дүрмээр алдагддаг бодит үгсийн жагсаалт → data/mongol-rev.js. mongol-bichig.js эсвэл толь өөрчлөгдвөл дахин ажиллуулна
import fs from 'node:fs'
const out = new URL('../data/mongol-rev.js', import.meta.url)
const MIN = +(process.argv[2] ?? 2), SKIP = +(process.argv[3] ?? 0)
fs.writeFileSync(out, "export default ''\n")
const { spell } = await import('../spell.js')
// Багцууд зөв бичгийн тольгүй, сайт толин дахь нэрийг (known.tsv) мэддэг: аль нэгэнд нь алдагдах үгийг жагсаана
const { toMongolScript, fromMongolScript, _internal: { skel, mkey } } = await import('../mongol-bichig.js')
const FQ = new Map(fs.readFileSync(new URL('../data/freq.tsv', import.meta.url), 'utf8').split('\n').map((l) => l.split('\t')).map(([w, f]) => [w, +f || 0]))
const KN = new Map(fs.readFileSync(new URL('../data/known.tsv', import.meta.url), 'utf8').split('\n').map((l) => l.split('\t')).map(([w, f]) => [w, +f || 0]))
// толинд байхгүй ч 20 дахин түгээмэл нэрийг (Кубын) ховор үгээр (кубийн) солихгүй
const HOOKS = [(x) => FQ.get(x) ?? 0, (x) => FQ.get(x) ?? (KN.has(x) ? 1 : 0)]
const list = []
let i = 0
for (const [w, f] of FQ) {
  if (f < MIN || !/^[а-яөүё]{3,}$/.test(w) || (!spell(w) && !spell(w[0].toUpperCase() + w.slice(1)))) continue
  if (/сч(ээ)?$/.test(w)) continue // зөв бичгийн дүрмээр хүсэж, үүсэж
  if (SKIP && i++ % SKIP === 0) continue // хэмжилт: үлдээсэн үгсийг жагсаалтад оруулахгүй
  const m = toMongolScript(w)
  if (/[ а-яөүё]/.test(m.replace(/ ᠦᠭᠡᠢ$/, ''))) continue
  if (HOOKS.some((freq) => { const b = fromMongolScript(m, { freq }).toLowerCase(); return b !== w && (FQ.get(b) ?? (KN.get(b) ?? 0) / 20) < f })) list.push(w)
}
// Гийгүүлэгчийн араг яс нь зөрдөг үгсийг тусад нь эхэнд тавина (mongol-bichig.js revWords)
const odd = list.filter((w) => skel(w) !== skel(mkey(toMongolScript(w))))
fs.writeFileSync(out, '// Дүрмээр буцаахад алдагддаг үгс (scripts/build-mongol-rev.mjs), CC BY-SA 4.0\nexport default ' + JSON.stringify(odd.map((w) => w + '=' + skel(mkey(toMongolScript(w)))).join(' ') + '|' + list.filter((w) => !odd.includes(w)).join(' ')) + '\n')
console.log('words', list.length, 'odd', odd.length)
