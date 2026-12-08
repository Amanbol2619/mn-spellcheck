// node test/bench.mjs [corpusDir]  — алдаатай үгийн санал + зөв текстийн хуурамч алдааг хэмжинэ
import fs from 'node:fs'
import path from 'node:path'
import { check } from '../spell.js'

const lines = fs.readFileSync(new URL(process.env.CASES ?? './cases.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'))
let n = 0, top1 = 0, top3 = 0, any = 0, missed = [], realWord = [], okFlagged = [], okTotal = 0
let t = Date.now()
for (const l of lines) {
  const [bad, good] = l.split('\t')
  const iss = check(bad).find((i) => i.type !== 'repeat')
  if (bad === good) { okTotal++; if (iss) okFlagged.push(bad); continue }
  n++
  if (!iss) { realWord.push(bad); continue }
  const s = iss.suggestions
  const k = s.indexOf(good)
  if (k === 0) top1++
  if (k >= 0 && k < 3) top3++
  if (k >= 0) any++
  else missed.push(`${bad}→${good} [${s.slice(0, 4).join(', ')}]`)
  if (k > 0 && k >= 3) missed.push(`${bad}→${good} @${k}`)
}
const pct = (x) => (100 * x / n).toFixed(0) + '%'
console.log(`Алдаатай ${n}: top1 ${pct(top1)}, top3 ${pct(top3)}, санал дотор ${pct(any)}; ${Date.now() - t} ms`)
console.log(`Зөв үгнээс буруу тэмдэглэсэн: ${okFlagged.length}/${okTotal}`, okFlagged.join(' '))
console.log('Илрээгүй (толинд өөр утгаар байгаа):', realWord.join(' '))
console.log('Зөв санал олдоогүй:\n  ' + missed.join('\n  '))

const dir = process.argv[2]
if (dir) {
  let words = 0, flags = {}
  for (const f of fs.readdirSync(dir)) {
    const txt = fs.readFileSync(path.join(dir, f), 'utf8')
    words += (txt.match(/[А-Яа-яЁёӨөҮү]+/g) || []).length
    for (const i of check(txt)) if (i.type === 'spelling') flags[i.word] = (flags[i.word] || 0) + 1
  }
  const total = Object.values(flags).reduce((a, b) => a + b, 0)
  console.log(`\nКорпус: ${words} үг, тэмдэглэсэн ${total} (${(100 * total / words).toFixed(2)}%)`)
  console.log(Object.entries(flags).sort((a, b) => b[1] - a[1]).slice(0, 120).map(([w, c]) => `${w}${c > 1 ? '×' + c : ''}`).join(' '))
}
