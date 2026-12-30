// Монгол бичгийн хөрвүүлэгчийг тусдаа жижиг npm багцууд болгон хуулна: packages/mongol-bichig, packages/mongolian-script
// (ижил код, өөр нэр). Эх код нэг л газар (mongol-bichig.js, data/mongol-lexicon.js) байна.
import fs from 'node:fs'
import { readData } from '../store.js'
import { countsJs, wordsJs } from './compact.mjs'

const root = new URL('../', import.meta.url)
// Багц зөв бичгийн тольгүй: дүрмээр буцаахад гажих харь үгсийг (проект, робот) жагсаалтад нь нэмнэ
const { _LOAN } = await import('../spell.js'), raw = await import('../mongol-bichig.js')
const extra = [..._LOAN].filter((w) => w.length >= 4 && w !== 'гель' && raw.fromMongolScript(raw.toMongolScript(w)).toLowerCase() !== w)
const src = fs.readFileSync(new URL('mongol-bichig.js', root), 'utf8').replace(/\r\n/g, '\n')
if (!src.includes("from './data/mongol-lexicon.js'")) throw new Error('lexicon import олдсонгүй')
if (!src.includes('  const freq = opts.freq\n')) throw new Error('freq мөр олдсонгүй')
// Буцаан хөрвүүлэхэд ижил бичлэгтэй үгсийг (газрын/газарын) ялгах давтамж: 10+ удаа гарсан үгс
const freqTxt = readData('freq').split('\n').filter((l) => +l.split('\t')[1] >= 10).join('\n')
// Том үсгээр бичдэг нэр: түгээмэл нь л (бүтэн жагсаалт mongolian-spellcheck-д)
const fr = new Map(freqTxt.split('\n').map((l) => l.split('\t'))), f = (w) => +(fr.get(w) ?? 0)
const capsTxt = readData('caps').split(/\r?\n/).filter((l) => l && (/[ >]/.test(l) ? l.replace(/^!/, '').split(/[ >]/).every((w) => f(w) >= 400) : f(l.replace(/^-/, '')) >= 20)).join('\n')
if (!src.includes("export const LOANS = new Set('")) throw new Error('LOANS олдсонгүй')
const index = src
  .replace("export const LOANS = new Set('", (x) => x + extra.join(' ') + ' ')
  .replace("from './data/mongol-lexicon.js'", "from './lexicon.js'\nimport freqMap from './freq.js'\nimport CAPS_LIST from './caps.js'")
  .replace("from './data/mongol-rev.js'", "from './rev.js'")
  .replace("from './data/mongol-align.js'", "from './align.js'")
  .replace('  const freq = opts.freq\n', '  const freq = opts.freq ?? defaultFreq()\n')
  .replace('export function fromMongolScript(', 'function fromRaw(')
  .replace('export default {', `const CAPS = new Set(CAPS_LIST)
// Буцаасан үгийн код эх бичигтэйгээ таарахгүй бол яг таарах үгийг авна: барс (бар биш), алмазын (алмажын биш)
const PK_FIXED = new Set('амыг ярианд тарианд шуудайны шороонд даа дээ доо дөө буй бий дараа дарга өөрийгөө сарын руу рүү луу лүү руугаа рүүгээ луугаа лүүгээ уу үү юу юү'.split(' '))
const PK_SWAP = { о: 'у', у: 'о', ө: 'ү', ү: 'ө', ж: 'з', з: 'ж', ч: 'ц', ц: 'ч' }
const pkCache = new Map()
function pkWord(to, piece, alts, freq) {
  const f0 = freq(to), same = (w) => toMongolScript(w) === piece
  if (same(to)) return null
  const c = new Set(alts), sw = [...to].flatMap((ch, i) => PK_SWAP[ch] ? [i] : []).slice(0, 7)
  for (let m = 1; m < 1 << sw.length; m++) { const w = [...to]; sw.forEach((i, k) => { if (m >> k & 1) w[i] = PK_SWAP[w[i]] }); c.add(w.join('')) }
  let best = null, bf = -1
  for (const w of c) {
    const f = freq(w)
    if (w === to || !/^[а-яөү]{3,}$/.test(w) || (f0 ? f < Math.max(2, f0 * 0.02) : f <= 0 && !(w[0] === to[0] && w.replace(/ж/g, 'з') === to.replace(/ж/g, 'з'))) || f <= bf || /^(гариг|төвш)/.test(w) || !same(w)) continue
    best = w; bf = f
  }
  return best
}
function pkExact(r, freq) {
  let at = 0, txt = ''
  r.words = r.words.map((w) => {
    const i = r.text.indexOf(w.to, at)
    if (i < 0) return w
    const low = w.to.toLowerCase(), key = low + ' ' + w.word
    let x = null
    if (/^[а-яөү]{3,}$/.test(low) && !PK_FIXED.has(low)) {
      x = pkCache.get(key)
      if (x === undefined) { if (pkCache.size > 20000) pkCache.clear(); pkCache.set(key, x = pkWord(low, w.word, (w.alternatives ?? []).map((a) => a.toLowerCase()), freq)) }
    }
    const to = x ? (w.to[0] !== low[0] ? x[0].toUpperCase() + x.slice(1) : x) : w.to
    txt += r.text.slice(at, i) + to
    at = i + w.to.length
    return x ? { ...w, to, alternatives: [w.to, ...(w.alternatives ?? []).filter((a) => a.toLowerCase() !== x)] } : w
  })
  r.text = txt + r.text.slice(at)
}
export function fromMongolScript(text, opts = {}) {
  const raw = fromRaw(text, { ...opts, details: true })
  pkExact(raw, opts.freq ?? defaultFreq())
  const r = capResult(raw, CAPS)
  return opts.details ? r : r.text
}
export default {`)
  .replace('export default {', `let DF = null
const defaultFreq = () => DF ??= ((m) => (w) => m.get(w) ?? 0)(freqMap())
export default {`)
if (/from '\.\/data\//.test(index)) throw new Error('багцад хуулаагүй data файл байна')
for (const name of ['mongol-bichig', 'mongolian-script']) {
  const out = new URL(`../packages/${name}/`, import.meta.url)
  fs.writeFileSync(new URL('freq.js', out), countsJs(freqTxt.split('\n').map((l) => l.split('\t')), '// Үгийн давтамж (Монгол Википедиа, мэдээ), CC BY-SA 4.0\n', './mongol-codec.js'))
  fs.writeFileSync(new URL('index.js', out), index)
  fs.writeFileSync(new URL('caps.js', out), wordsJs(capsTxt.split('\n'), '// Том үсгээр бичдэг нэр (Монгол Википедиа), CC BY-SA 4.0\n', './mongol-codec.js'))
  fs.copyFileSync(new URL('data/mongol-codec.js', root), new URL('mongol-codec.js', out))
  fs.copyFileSync(new URL('data/mongol-lexicon.js', root), new URL('lexicon.js', out))
  fs.copyFileSync(new URL('data/mongol-rev.js', root), new URL('rev.js', out))
  fs.copyFileSync(new URL('data/mongol-align.js', root), new URL('align.js', out))
  if (name !== 'mongol-bichig') for (const f of ['index.d.ts', 'LICENSE']) fs.copyFileSync(new URL(`../packages/mongol-bichig/${f}`, import.meta.url), new URL(f, out))
  console.log(`packages/${name}`, JSON.parse(fs.readFileSync(new URL('package.json', out), 'utf8')).version)
}
