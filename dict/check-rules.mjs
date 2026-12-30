// Дүрмийг Wiktionary-ийн (CC BY-SA) бүрэн хүснэгтүүдтэй тулгана: node dict/check-rules.mjs <kaikki.jsonl>
import fs from 'node:fs'
import { nounForms, verbForms } from './rules.mjs'
const L = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const st = { noun: [0, 0, []], verb: [0, 0, []] }
for (const e of L) {
  const s = st[e.pos === 'verb' ? 'verb' : 'noun']
  const T = (e.forms ?? []).filter((f) => f.source && /^[а-яөүё]+$/.test(f.form)).map((f) => f.form)
  if (T.length < 6 || !/^[а-яөүё]+$/.test(e.word)) continue
  const G = new Set(e.pos === 'verb' ? verbForms(e.word) : nounForms(e.word, { n: true, g: true }))
  for (const f of new Set(T)) { s[0]++; if (G.has(f)) s[1]++; else s[2].push(e.word + '→' + f) }
}
for (const [k, [n, ok, bad]] of Object.entries(st)) { console.log(k, `${ok}/${n}`, (100 * ok / n).toFixed(1) + '%'); const r = bad.sort(() => Math.random() - 0.5); console.log(r.slice(0, 110).join(' | ')) }
