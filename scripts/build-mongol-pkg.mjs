// Монгол бичгийн хөрвүүлэгчийг тусдаа жижиг npm багц (packages/mongol-bichig) болгон хуулна.
// Эх код нэг л газар (mongol-bichig.js, data/mongol-lexicon.js) байна; энэ скрипт хуулбарыг шинэчилнэ.
import fs from 'node:fs'

const root = new URL('../', import.meta.url), out = new URL('../packages/mongol-bichig/', import.meta.url)
const src = fs.readFileSync(new URL('mongol-bichig.js', root), 'utf8').replace(/\r\n/g, '\n')
if (!src.includes("from './data/mongol-lexicon.js'")) throw new Error('lexicon import олдсонгүй')
if (!src.includes('  const freq = opts.freq\n')) throw new Error('freq мөр олдсонгүй')
// Буцаан хөрвүүлэхэд ижил бичлэгтэй үгсийг (газрын/газарын) ялгах давтамж: 10+ удаа гарсан үгс
const freq = fs.readFileSync(new URL('data/freq.tsv', root), 'utf8').split('\n').filter((l) => +l.split('\t')[1] >= 10).join('\n')
fs.writeFileSync(new URL('freq.js', out), '// Үгийн давтамж (Монгол Википедиа, мэдээ), CC BY-SA 4.0\nexport default ' + JSON.stringify(freq) + '\n')
fs.writeFileSync(new URL('index.js', out), src
  .replace("from './data/mongol-lexicon.js'", "from './lexicon.js'\nimport FREQ_TXT from './freq.js'")
  .replace('  const freq = opts.freq\n', '  const freq = opts.freq ?? defaultFreq()\n')
  .replace('export default {', `let DF = null
const defaultFreq = () => DF ??= ((m) => (w) => m.get(w) ?? 0)(new Map(FREQ_TXT.split('\\n').map((l) => { const t = l.indexOf('\\t'); return [l.slice(0, t), +l.slice(t + 1)] })))
export default {`))
fs.copyFileSync(new URL('data/mongol-lexicon.js', root), new URL('lexicon.js', out))
const pkg = JSON.parse(fs.readFileSync(new URL('package.json', out), 'utf8'))
console.log('packages/mongol-bichig', pkg.version)
