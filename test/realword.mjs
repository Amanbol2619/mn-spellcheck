// node test/realword.mjs <dir>... — бодит үгтэй давхцсан алдааг (бүх→бух, хоол→хол) зөв текстэд оруулж,
// контекстоор хэдийг барьж байгааг, мөн цэвэр текстэд хэдийг буруу тэмдэглэж байгааг хэмжинэ
import fs from 'node:fs'
import path from 'node:path'
import { check } from '../spell.js'

const pairs = fs.readFileSync(new URL('../data/context.tsv', import.meta.url), 'utf8').split('\n')
  .filter((l) => l.startsWith('P\t')).map((l) => l.split('\t'))
const rev = new Map() // зөв үг → алдаатай хэлбэрүүд
for (const [, a, b] of pairs) { if (!rev.has(b)) rev.set(b, []); rev.get(b).push(a) }

let inj = 0, caught = 0, fixed = 0, cleanFlags = 0, words = 0
const misses = [], falses = []
const WORD = /[А-Яа-яЁёӨөҮү]+/g
for (const dir of process.argv.slice(2)) for (const f of fs.readdirSync(dir)) {
  const txt = fs.readFileSync(path.join(dir, f), 'utf8')
  for (const line of txt.split(/(?<=[.!?])\s+|\n/)) {
    if (!line.trim()) continue
    words += (line.match(WORD) || []).length
    for (const i of check(line)) if (i.message.startsWith('Энд')) { cleanFlags++; falses.push(`${i.word}→${i.suggestions[0]}`) }
    for (const m of line.matchAll(WORD)) {
      const lw = m[0].toLowerCase()
      for (const a of rev.get(lw) ?? []) {
        if (m[0] !== lw) continue
        inj++
        const bad = line.slice(0, m.index) + a + line.slice(m.index + lw.length)
        const iss = check(bad).find((i) => i.start === m.index)
        if (iss) caught++
        if (iss && iss.suggestions[0] === lw) fixed++
        else if (misses.length < 40) misses.push(`${a}→${lw}`)
      }
    }
  }
}
console.log(`${words} үг. Оруулсан ${inj}: илэрсэн ${(100 * caught / inj).toFixed(0)}%, зөв засвар ${(100 * fixed / inj).toFixed(0)}%`)
console.log(`Цэвэр текстэд контекстоор буруу тэмдэглэсэн: ${cleanFlags} (${(100 * cleanFlags / words).toFixed(2)}%)`, falses.slice(0, 40).join(' '))
console.log('Алгассан:', misses.join(' '))
