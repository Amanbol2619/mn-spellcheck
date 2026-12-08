// node test/build-context.mjs <pairs.tsv> <bigrams.tsv> [minCount]
//   pairs.tsv: a<TAB>b<TAB>fa<TAB>fb (a-г b гэх гэж андуурч бичдэг, хоёулаа толинд бий)
//   bigrams.tsv: L/R/U мөрүүд (вэб текстээс)
//   → data/context.tsv
import fs from 'node:fs'
const [pairsFile, bigFile, minArg] = process.argv.slice(2)
const MIN = +(minArg ?? 5)
const out = []
const words = new Set()
for (const l of fs.readFileSync(pairsFile, 'utf8').split('\n')) {
  const [a, b] = l.split('\t')
  if (!a || !b) continue
  out.push(`P\t${a}\t${b}`)
  words.add(a); words.add(b)
}
let kept = 0
for (const l of fs.readFileSync(bigFile, 'utf8').split('\n')) {
  const f = l.split('\t')
  if (f[0] === 'U') { if (words.has(f[1])) out.push(`U\t${f[1]}\t${f[3]}`); continue }
  if (f.length !== 4 || +f[3] < MIN) continue
  const w = f[0] === 'L' ? f[2] : f[1]
  if (!words.has(w)) continue
  out.push(l.trim()); kept++
}
fs.writeFileSync('data/context.tsv', out.join('\n') + '\n')
console.log(words.size, 'үг,', kept, 'хөрш')
