// Монгол бичгийн хөрвүүлэгчийг тусдаа жижиг npm багцууд болгон хуулна: packages/mongol-bichig, packages/mongolian-script
// (ижил код, өөр нэр). Эх код нэг л газар (mongol-bichig.js, data/mongol-lexicon.js) байна.
import fs from 'node:fs'

const root = new URL('../', import.meta.url)
const src = fs.readFileSync(new URL('mongol-bichig.js', root), 'utf8').replace(/\r\n/g, '\n')
if (!src.includes("from './data/mongol-lexicon.js'")) throw new Error('lexicon import олдсонгүй')
if (!src.includes('  const freq = opts.freq\n')) throw new Error('freq мөр олдсонгүй')
// Буцаан хөрвүүлэхэд ижил бичлэгтэй үгсийг (газрын/газарын) ялгах давтамж: 10+ удаа гарсан үгс
const freqTxt = fs.readFileSync(new URL('data/freq.tsv', root), 'utf8').split('\n').filter((l) => +l.split('\t')[1] >= 10).join('\n')
// Том үсгээр бичдэг нэр: түгээмэл нь л (бүтэн жагсаалт mongolian-spellcheck-д)
const fr = new Map(freqTxt.split('\n').map((l) => l.split('\t'))), f = (w) => +(fr.get(w) ?? 0)
const capsTxt = fs.readFileSync(new URL('data/caps.tsv', root), 'utf8').split(/\r?\n/).filter((l) => l && (/[ >]/.test(l) ? l.replace(/^!/, '').split(/[ >]/).every((w) => f(w) >= 400) : f(l.replace(/^-/, '')) >= 20)).join('\n')
const index = src
  .replace("from './data/mongol-lexicon.js'", "from './lexicon.js'\nimport FREQ_TXT from './freq.js'\nimport CAPS_TXT from './caps.js'")
  .replace("from './data/mongol-rev.js'", "from './rev.js'")
  .replace("from './data/mongol-align.js'", "from './align.js'")
  .replace('  const freq = opts.freq\n', '  const freq = opts.freq ?? defaultFreq()\n')
  .replace('export function fromMongolScript(', 'function fromRaw(')
  .replace('export default {', `const CAPS = new Set(CAPS_TXT.split('\\n'))
export function fromMongolScript(text, opts = {}) {
  const r = capResult(fromRaw(text, { ...opts, details: true }), CAPS)
  return opts.details ? r : r.text
}
export default {`)
  .replace('export default {', `let DF = null
const defaultFreq = () => DF ??= ((m) => (w) => m.get(w) ?? 0)(new Map(FREQ_TXT.split('\\n').map((l) => { const t = l.indexOf('\\t'); return [l.slice(0, t), +l.slice(t + 1)] })))
export default {`)
if (/from '\.\/data\//.test(index)) throw new Error('багцад хуулаагүй data файл байна')
for (const name of ['mongol-bichig', 'mongolian-script']) {
  const out = new URL(`../packages/${name}/`, import.meta.url)
  fs.writeFileSync(new URL('freq.js', out), '// Үгийн давтамж (Монгол Википедиа, мэдээ), CC BY-SA 4.0\nexport default ' + JSON.stringify(freqTxt) + '\n')
  fs.writeFileSync(new URL('index.js', out), index)
  fs.writeFileSync(new URL('caps.js', out), '// Том үсгээр бичдэг нэр (Монгол Википедиа), CC BY-SA 4.0\nexport default ' + JSON.stringify(capsTxt) + '\n')
  fs.copyFileSync(new URL('data/mongol-lexicon.js', root), new URL('lexicon.js', out))
  fs.copyFileSync(new URL('data/mongol-rev.js', root), new URL('rev.js', out))
  fs.copyFileSync(new URL('data/mongol-align.js', root), new URL('align.js', out))
  if (name !== 'mongol-bichig') for (const f of ['index.d.ts', 'LICENSE']) fs.copyFileSync(new URL(`../packages/mongol-bichig/${f}`, import.meta.url), new URL(f, out))
  console.log(`packages/${name}`, JSON.parse(fs.readFileSync(new URL('package.json', out), 'utf8')).version)
}
