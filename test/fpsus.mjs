// node test/fpsus.mjs <dir...> — зөв текстэд suspect тэмдэглэгээг контексттой нь харуулна (ALL=1: spelling мөн)
import fs from 'node:fs'
import { check } from '../spell.js'
for (const dir of process.argv.slice(2)) for (const f of fs.readdirSync(dir)) {
  const t = fs.readFileSync(dir + '/' + f, 'utf8')
  for (const i of check(t)) if (i.type === 'suspect' || (i.type === 'spelling' && process.env.ALL)) console.log(i.type, i.word, '→', i.suggestions[0], '|', t.slice(Math.max(0, i.start - 30), i.end + 30).replace(/\s+/g, ' '))
}
