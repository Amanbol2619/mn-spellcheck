// Туршилтын толийг одоо ашиглаж буй толитой зэрэгцүүлнэ (зөвхөн хэмжилт): node dict/compare.mjs <толь.tsv>
import fs from 'node:fs'
import { spell } from '../spell.js'
const N = new Set(fs.readFileSync(process.argv[2] + '.forms', 'utf8').split('\n'))
const T = (f) => fs.readFileSync(new URL('../test/' + f, import.meta.url), 'utf8')
const words = (t) => t.match(/[А-Яа-яӨөҮүЁё]+/g) ?? []
for (const f of ['random-sentences.txt', 'everyday.txt', 'wiki-sentences.txt', 'modern.txt', 'loanwords.txt', 'latin-chat15.txt']) {
  const ws = words(T(f).replace(/^#.*$/gm, '')).filter((w) => w === w.toLowerCase() && w.length > 1), u = [...new Set(ws)].filter((w) => spell(w))
  const t = ws.filter((w) => spell(w)), miss = u.filter((w) => !N.has(w))
  console.log(f.padEnd(22), 'хуучин зөв гэснээс шинэ таньсан: урсгалаар', (100 * t.filter((w) => N.has(w)).length / t.length).toFixed(1) + '%', 'өөр үгээр', (100 * (1 - miss.length / u.length)).toFixed(1) + '%', `(${u.length})`)
  console.log('   дутуу:', miss.sort(() => Math.random() - 0.5).slice(0, 45).join(' '))
}
const bad = new Map()
for (const f of fs.readdirSync(new URL('../test/', import.meta.url)).filter((x) => /^cases\d*\.txt$/.test(x))) for (const l of T(f).split(/\r?\n/)) { const [a, b] = l.split('\t'); if (b && a[0] !== '#' && a !== b && /^[а-яөүё]+$/.test(a)) bad.set(a, b) }
const both = [...bad], o = both.filter(([a]) => spell(a)), n = both.filter(([a]) => N.has(a)), g = both.filter(([, b]) => /^[а-яөүё]+$/.test(b))
console.log('Алдаатай үг', both.length, '| алдааг зөв гэсэн: хуучин', o.length, 'шинэ', n.length, '| засварыг нь таньсан: шинэ', g.filter(([, b]) => N.has(b)).length + '/' + g.length)
console.log('   шинэ нь алгассан:', n.filter(([a]) => !spell(a)).map((x) => x.join('→')).slice(0, 50).join(' '))
const A = [...N], P = Array.from({ length: 20000 }, () => A[(Math.random() * A.length) | 0]), inv = P.filter((w) => w && !spell(w)); console.log('Шинэ хэлбэрээс (20000 түүвэр) хуучин толь зөвшөөрөхгүй нь', (inv.length / 200).toFixed(1) + '%', 'нийт хэлбэр', N.size)
console.log('   ', inv.sort(() => Math.random() - 0.5).slice(0, 60).join(' '))
