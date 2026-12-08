// node test/particles.mjs <өгүүлбэрийн файл> — асуух сул үгийн (бэ/вэ, уу/үү/юу/юү) тэмдэглэгээг харуулна
import fs from 'node:fs'
import { check } from '../spell.js'
const lines = fs.readFileSync(process.argv[2], 'utf8').split('\n')
let n = 0
const hits = []
for (const l of lines) {
  const s = l.split('\t')[1] ?? l
  if (!/\s(бэ|вэ|уу|үү|юу|юү)(?![а-яөүё])/i.test(s)) continue
  n++
  for (const i of check(s)) if (i.message === 'Асуух сул үг') hits.push(`${s.slice(Math.max(0, i.start - 25), i.end + 3)} → ${i.suggestions[0]}`)
}
console.log(n, 'өгүүлбэр,', hits.length, 'тэмдэглэгээ')
for (const h of hits) console.log(' ', h)
