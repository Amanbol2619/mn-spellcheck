// data/*.tsv → data/*.tsv.br. Эх .tsv нь зөвхөн шинээр бүтээх үед л бий (git-д ордоггүй); store.js буцааж уншина.
// Ажиллуулах: npm run pack-data (prepublishOnly үед автоматаар). Эхийг буцааж гаргах: node scripts/pack-data.mjs --unpack
import fs from 'node:fs'
import zlib from 'node:zlib'
import { KIND, unpack, readData } from '../store.js'

const NAMES = ['freq', 'known', 'context', 'latctx', 'topic', 'gram', 'caps', 'english']
const at = (f) => new URL(`../data/${f}`, import.meta.url)
const bytes = (s) => {
  const b = Buffer.alloc(s.length), odd = { ө: 1, Ө: 2, ү: 3, Ү: 4 }
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 5 && c < 128) b[i] = c
    else if (c >= 0x400 && c < 0x480) b[i] = c - 0x400 + 128
    else if (odd[s[i]]) b[i] = odd[s[i]]
    else throw new Error('дэмжээгүй тэмдэгт: ' + JSON.stringify(s.slice(Math.max(0, i - 20), i + 5)))
  }
  return b
}
const list = (a) => bytes(a.join('\n'))
const nums = (a) => {
  const o = []
  for (let x of a) { while (x > 127) { o.push(x % 128 | 128); x = Math.floor(x / 128) } o.push(x) }
  return Buffer.from(o)
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
function counts(rows) {
  const s = rows.map(([w, n]) => [w, +n]).sort((a, b) => cmp(a[0], b[0]))
  return [list(s.map((x) => x[0])), nums(s.map((x) => x[1]))]
}
function context(rows) {
  const of = (k) => rows.filter((r) => r[0] === k), u = of('U')
  const out = [list(of('P').map((r) => r[1] + '\t' + r[2])), list(u.map((r) => r[1])), nums(u.map((r) => +r[2]))]
  for (const k of ['L', 'R']) {
    const g = new Map(), near = new Set()
    for (const r of of(k)) {
      const [w, v] = k === 'L' ? [r[2], r[1]] : [r[1], r[2]]
      near.add(v)
      ;(g.get(w) ?? g.set(w, []).get(w)).push([v, +r[3]])
    }
    const ns = [...near].sort(cmp), id = new Map(ns.map((v, i) => [v, i])), ws = [...g.keys()].sort(cmp)
    const size = [], gap = [], n = []
    for (const w of ws) {
      const a = g.get(w).map(([v, c]) => [id.get(v), c]).sort((a, b) => a[0] - b[0])
      size.push(a.length)
      let p = -1
      for (const [v, c] of a) { gap.push(v - p - 1); n.push(c); p = v }
    }
    out.push(list(ws), list(ns), nums(size), nums(gap), nums(n))
  }
  return out
}
const lines = (s) => s.split('\n').filter(Boolean).sort().join('\n')

for (const f of NAMES) {
  if (process.argv.includes('--unpack')) { fs.writeFileSync(at(f + '.tsv'), readData(f)); continue }
  if (!fs.existsSync(at(f + '.tsv'))) continue
  const raw = fs.readFileSync(at(f + '.tsv'), 'utf8').replace(/\r/g, '')
  const rows = raw.split('\n').filter(Boolean).map((l) => l.split('\t'))
  const secs = KIND[f] ? (f === 'freq' || f === 'known' ? counts : context)(rows) : [bytes(raw)]
  const buf = Buffer.concat(secs.flatMap((s) => { const h = Buffer.alloc(4); h.writeUInt32LE(s.length); return [h, s] }))
  const br = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } })
  const back = unpack(f, br)
  if (KIND[f] ? lines(back) !== lines(raw) : back !== raw) throw new Error(f + ': буцааж задлахад эхтэйгээ таарсангүй')
  fs.writeFileSync(at(f + '.tsv.br'), br)
  console.log(`${f}.tsv ${(raw.length / 1e6).toFixed(2)} MB → ${(br.length / 1e6).toFixed(3)} MB`)
}
