// Алдаатай бичсэн латин үг зөв хөрвөх эсэх: node test/latin-typos.mjs   SHOW=1: алдсаныг жагсаана
import { readFileSync, readdirSync } from 'node:fs'
import { toCyrillic, spell } from '../spell.js'

const dir = new URL('./', import.meta.url)
const pairs = []
for (const f of readdirSync(dir)) if (/^latin-chat\d*\.txt$/.test(f)) for (const l of readFileSync(new URL(f, dir), 'utf8').split(/\r?\n/)) {
  const [a, b] = l.toLowerCase().split('|').map((x) => x?.trim())
  if (a && b && /^[a-z ,.!?]+$/.test(a) && /^[а-яөүё ,.!?]+$/.test(b) && a.split(' ').length === b.split(' ').length) pairs.push([a.split(' '), b.split(' ')])
}
let seed = 17, bad = 0
const rnd = (n) => Math.floor(((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * n)
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const TYPES = {
  'илүү үсэг': [88, (w, i) => w.slice(0, i) + w[i] + w.slice(i)],
  'байр солигдсон': [70, (w, i) => w.slice(0, i) + (w[i + 1] ?? '') + w[i] + w.slice(i + 2)],
  'хөрш товч': [68, (w, i) => { const r = KEYS.find((k) => k.includes(w[i])), j = r.indexOf(w[i]); return w.slice(0, i) + (r[j + 1] ?? r[j - 1]) + w.slice(i + 1) }],
  'дутуу үсэг': [50, (w, i) => w.slice(0, i) + w.slice(i + 1)],
}
const plain = (s) => s.replace(/[,.!?]/g, '')
const words = new Set()
for (const [name, [min, f]] of Object.entries(TYPES)) {
  let n = 0, ok = 0
  const miss = []
  for (const [a, b] of pairs) {
    const k = rnd(a.length), w = plain(a[k]), t = plain(b[k]), x = w.length >= 5 ? f(w, 1 + rnd(w.length - 1)) : w
    if (x === w || !spell(t)) continue
    const y = plain(toCyrillic(a.map((v, i) => (i === k ? x : v)).join(' ')).toLowerCase().split(' ')[k] ?? '')
    n++; words.add(t)
    if (y === t) ok++; else miss.push(`${x} → ${y} (${t})`)
  }
  const p = (100 * ok) / n
  if (p < min) bad++
  console.log(`${p >= min ? '✓' : '✗'} ${name}: ${p.toFixed(1)}% (${n}, доод ${min})`)
  if (process.env.SHOW) console.log('   ' + miss.join('; '))
}
const CASES = { margaasj: 'маргааш', monhol: 'монгол', tolgpi: 'толгой', boolno: 'болно', hereglrgch: 'хэрэглэгч', turshlsga: 'туршлага', huuhduudf: 'хүүхдүүд', uilhcilgee: 'үйлчилгээ', soisn: 'сойсон',
  netflix: 'netflix', instagram: 'instagram', spotify: 'spotify', bitcoin: 'bitcoin', starbucks: 'starbucks' } // сүүлийнх нь хөндөгдөх ёсгүй
const cm = Object.entries(CASES).filter(([a, b]) => { const y = toCyrillic(`bi ${a} gej bichsen`).split(' ')[1]; if (y !== b) console.log('  ', a, '→', y, '≠', b); return y !== b })
if (cm.length) bad++
console.log(`${cm.length ? '✗' : '✓'} Тогтсон жишээ: ${Object.keys(CASES).length - cm.length}/${Object.keys(CASES).length}`)
console.log(words.size + ' өөр үг шалгав')
process.exit(bad ? 1 : 0)
