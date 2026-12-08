// node test/build-context.mjs <pairs.tsv> <bigrams.tsv> [minCount] [favour]
//   pairs.tsv: a<TAB>b<TAB>fa<TAB>fb (a-г b гэх гэж андуурч бичдэг, хоёулаа толинд бий)
//   bigrams.tsv: L/R/U мөрүүд (вэб текстээс)
//   → data/context.tsv
// Зөвхөн шийдвэрт нөлөөлөх хөршийг хадгална: хосын аль нэгийг FAVOUR дахин илүү дэмждэг хөрш
// (мөн тэр хөршийн хосын нөгөө үгтэй тоо), бусдыг хасна
import fs from 'node:fs'
const [pairsFile, bigFile, minArg, favArg] = process.argv.slice(2)
const MIN = +(minArg ?? 10), FAVOUR = +(favArg ?? 3)
// Хоёулаа өргөн хэрэглэгддэг, контекстоор ялгагдахгүй хосууд
const SKIP = new Set(['хан\tхаан', 'ханы\tхааны', 'ханд\tхаанд', 'ханаас\tхаанаас', 'улс\tуулс',
  'тэр\tтээр', 'хан\tхань', 'үр\tур', 'интернет\tинтернэт'])

const partners = new Map()
const pairs = []
for (const l of fs.readFileSync(pairsFile, 'utf8').split('\n')) {
  const [a, b] = l.split('\t')
  if (!a || !b || SKIP.has(`${a}\t${b}`)) continue
  pairs.push([a, b])
  for (const [x, y] of [[a, b], [b, a]]) { if (!partners.has(x)) partners.set(x, new Set()); partners.get(x).add(y) }
}
const U = new Map(), C = new Map() // C: "L\tc\tx" / "R\tx\tc" → n
for (const l of fs.readFileSync(bigFile, 'utf8').split('\n')) {
  const f = l.split('\t')
  if (f[0] === 'U') { if (partners.has(f[1])) U.set(f[1], +f[3]); continue }
  if (f.length !== 4) continue
  const x = f[0] === 'L' ? f[2] : f[1]
  if (partners.has(x)) C.set(`${f[0]}\t${f[1]}\t${f[2]}`, +f[3])
}
const keyFor = (side, c, x) => (side === 'L' ? `L\t${c}\t${x}` : `R\t${x}\t${c}`)
const keep = new Set()
for (const [k, n] of C) {
  if (n < MIN) continue
  const [side, p1, p2] = k.split('\t')
  const x = side === 'L' ? p2 : p1, c = side === 'L' ? p1 : p2
  for (const y of partners.get(x)) {
    const ny = C.get(keyFor(side, c, y)) ?? 0
    // P(c|x) ≥ FAVOUR · P(c|y): энэ хөрш x-ийг дэмждэг
    if (n / (U.get(x) ?? 1) >= FAVOUR * (ny + 1) / (U.get(y) ?? 1)) {
      keep.add(k)
      if (ny) keep.add(keyFor(side, c, y))
    }
  }
}
const out = pairs.map(([a, b]) => `P\t${a}\t${b}`)
for (const [w, n] of U) out.push(`U\t${w}\t${n}`)
for (const k of keep) out.push(`${k}\t${C.get(k)}`)
fs.writeFileSync('data/context.tsv', out.join('\n') + '\n')
console.log(pairs.length, 'хос,', keep.size, 'хөрш (нийт', C.size, ')')
