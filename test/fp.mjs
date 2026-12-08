// node test/fp.mjs <dir> — зөв текст дээр хэдэн үг тэмдэглэгдэж байгааг тоолно
import fs from 'node:fs'
import path from 'node:path'
import { check } from '../spell.js'
const dir = process.argv[2]
let words = 0, by = {}, flags = {}, ms = 0
for (const f of fs.readdirSync(dir)) {
  const txt = fs.readFileSync(path.join(dir, f), 'utf8')
  words += (txt.match(/[А-Яа-яЁёӨөҮү]+/g) || []).length
  const t = Date.now()
  for (const i of check(txt)) { by[i.type] = (by[i.type] || 0) + 1; if (i.type === 'spelling') flags[i.word] = (flags[i.word] || 0) + 1 }
  ms += Date.now() - t
}
console.log(`${words} үг, ${ms} ms;`, Object.entries(by).map(([k, v]) => `${k} ${v} (${(100 * v / words).toFixed(2)}%)`).join(', '))
console.log(Object.entries(flags).sort((a, b) => b[1] - a[1]).slice(0, 150).map(([w, c]) => `${w}${c > 1 ? '×' + c : ''}`).join(' '))
