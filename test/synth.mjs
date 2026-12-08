// node test/synth.mjs <words.tsv> [N]
// Түгээмэл үгсэд бодит төрлийн алдаа зориуд оруулж, илрүүлэлт ба саналын нарийвчлалыг төрөл бүрээр хэмжинэ.
import fs from 'node:fs'
import { check, spell } from '../spell.js'

const N = +(process.argv[3] ?? 1500)
let seed = 12345
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
const pick = (a) => a[Math.floor(rnd() * a.length)]

const ROWS = ['фцужэнгшүзкъ', 'йыбөахролдп', 'ячёсмитьвю']
const pos = {}
ROWS.forEach((r, y) => [...r].forEach((c, x) => { pos[c] = [x + y * 0.5, y] }))
const neighbours = (c) => Object.keys(pos).filter((d) => d !== c && pos[c] && Math.abs(pos[d][1] - pos[c][1]) <= 1 && Math.abs(pos[d][0] - pos[c][0]) <= 1.01)
const V = 'аэиоөуүеёюяы'

// Алдааны төрөл бүр: үгийг авч алдаатай хувилбар буцаана (боломжгүй бол null)
const ERR = {
  'у/ү, о/ө (орос гар)': (w) => /[үө]/.test(w) ? w.replace(/ү/g, 'у').replace(/ө/g, 'о') : null,
  'нэг үсэг андуурах о↔ө, у↔ү': (w) => {
    const idx = [...w].map((c, i) => 'оөуү'.includes(c) ? i : -1).filter((i) => i >= 0)
    if (!idx.length) return null
    const i = pick(idx), m = { о: 'ө', ө: 'о', у: 'ү', ү: 'у' }
    return w.slice(0, i) + m[w[i]] + w.slice(i + 1)
  },
  'давхар үсэг дутуу': (w) => {
    const idx = [...w].map((c, i) => (i > 0 && w[i - 1] === c) ? i : -1).filter((i) => i >= 0)
    if (!idx.length) return null
    const i = pick(idx); return w.slice(0, i) + w.slice(i + 1)
  },
  'эгшиг дутуу': (w) => {
    const idx = [...w].map((c, i) => (i > 0 && V.includes(c)) ? i : -1).filter((i) => i >= 0)
    if (!idx.length) return null
    const i = pick(idx); return w.slice(0, i) + w.slice(i + 1)
  },
  'й/ь/ъ дутуу': (w) => {
    const idx = [...w].map((c, i) => 'йьъ'.includes(c) ? i : -1).filter((i) => i >= 0)
    if (!idx.length) return null
    const i = pick(idx); return w.slice(0, i) + w.slice(i + 1)
  },
  '-ийн/-ын андуурах': (w) => /ийн$/.test(w) ? w.replace(/ийн$/, 'ын') : /ын$/.test(w) ? w.replace(/ын$/, 'ийн') : null,
  'гарын хөрш товч': (w) => {
    const i = 1 + Math.floor(rnd() * (w.length - 1)), nb = neighbours(w[i])
    return nb.length ? w.slice(0, i) + pick(nb) + w.slice(i + 1) : null
  },
  'хоёр үсэг сольсон': (w) => {
    const i = 1 + Math.floor(rnd() * (w.length - 2))
    return w[i] === w[i + 1] ? null : w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)
  },
  'илүү үсэг': (w) => {
    const i = 1 + Math.floor(rnd() * (w.length - 1))
    return w.slice(0, i) + w[i] + w.slice(i) // үсэг давхарласан
  },
}

const words = fs.readFileSync(process.argv[2], 'utf8').split('\n').map((l) => l.split('\t'))
  .filter(([w, n]) => w && +n >= 10 && w.length >= 4 && spell(w)).map(([w]) => w)
// Түгээмэл үгсээс жигд түүвэр
const sample = []
for (let i = 0; i < N && i < words.length; i++) sample.push(words[Math.floor(i * words.length / N)])

const stats = {}, fails = {}
const t0 = Date.now()
for (const [name, f] of Object.entries(ERR)) {
  const s = stats[name] = { n: 0, realword: 0, detected: 0, top1: 0, top3: 0 }
  fails[name] = []
  for (const w of sample) {
    const bad = f(w)
    if (!bad || bad === w) continue
    s.n++
    const iss = check(bad).find((i) => i.type !== 'repeat')
    if (!iss) { s.realword++; continue }
    s.detected++
    const k = iss.suggestions.findIndex((x) => x.toLowerCase() === w)
    if (k === 0) s.top1++
    if (k >= 0 && k < 3) s.top3++
    else if (fails[name].length < 6) fails[name].push(`${bad}→${w} [${iss.suggestions.slice(0, 3).join(', ')}]`)
  }
}
const p = (a, b) => b ? (100 * a / b).toFixed(0).padStart(3) + '%' : '  - '
console.log('төрөл'.padEnd(30), '  N  толинд-байгаа  илэрсэн  1-рт  3-т (илэрснээс)')
let T = { n: 0, d: 0, t1: 0, t3: 0, rw: 0 }
for (const [name, s] of Object.entries(stats)) {
  console.log(name.padEnd(30), String(s.n).padStart(4), p(s.realword, s.n).padStart(10), p(s.detected, s.n).padStart(8), p(s.top1, s.detected), p(s.top3, s.detected))
  T.n += s.n; T.d += s.detected; T.t1 += s.top1; T.t3 += s.top3; T.rw += s.realword
}
console.log('НИЙТ'.padEnd(30), String(T.n).padStart(4), p(T.rw, T.n).padStart(10), p(T.d, T.n).padStart(8), p(T.t1, T.d), p(T.t3, T.d), `  ${Date.now() - t0} ms`)
if (process.env.SHOW) for (const [k, v] of Object.entries(fails)) if (v.length) console.log(`\n${k}:\n  ` + v.join('\n  '))
