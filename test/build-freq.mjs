// node test/build-freq.mjs <freq_all.tsv>
//   data/freq.tsv  — толинд байгаа үгсийн давтамж (санал эрэмбэлэхэд)
//   data/known.tsv — толинд байхгүй ч Википедиад олон гардаг үгс (нэр, шинэ хэлбэр)
import fs from 'node:fs'
import { spell } from '../spell.js'
const ok = [], known = []
for (const l of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  const [w, n] = l.split('\t')
  if (!w || +n < 3 || w.length < 2 || w.length > 40) continue
  if (spell(w) || spell(w[0].toUpperCase() + w.slice(1))) ok.push(`${w}\t${n}`)
  else if (+n >= 15) known.push(`${w}\t${n}`)
}
fs.writeFileSync('data/freq.tsv', ok.join('\n') + '\n')
fs.writeFileSync('data/known.tsv', known.join('\n') + '\n')
console.log(ok.length, 'freq,', known.length, 'known')
