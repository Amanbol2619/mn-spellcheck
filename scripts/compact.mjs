// data/mongol-codec.js-ийн уншдаг хэлбэрт шахна. lexiconJs(text), revJs(text), countsJs(rows), wordsJs(list) → JS файлын агуулга
import { maps, cyr, words, lexicon, counts } from '../data/mongol-codec.js'

const map = (a, b) => { const t = Object.fromEntries([...a].map((c, i) => [c, b[i]])); return (s) => [...s].map((c) => t[c] ?? c).join('') }
const cy = map(maps.CY, maps.CA), mo = map(maps.MO, maps.MA), q = JSON.stringify
const same = (a, b, what) => { if (a !== b) throw new Error(what + ': буцааж задлахад таарсангүй') }
const front = (ws) => {
  let p = ''
  return ws.map((x) => {
    const w = cy(x)
    let i = 0
    while (i < 25 && i < w.length && i < p.length && w[i] === p[i]) i++
    p = w
    return String.fromCharCode(65 + i) + w.slice(i)
  }).join('\n')
}
export function lexiconJs(txt, head, codec = './mongol-codec.js') {
  const rows = txt.split('\n').map((l) => l.split('\t'))
  const w = front(rows.map((r) => r[0])), r = rows.map((x) => [x[1] === '0' ? '' : x[1], ...x.slice(2).map(mo)].join('\t')).join('\n')
  same(lexicon(w, r), txt, 'lexicon')
  return `${head}import { lexicon } from '${codec}'\nexport default lexicon(${q(w)}, ${q(r)})\n`
}
export function revJs(txt, head, codec = './mongol-codec.js') {
  same(cyr(map(maps.CY.slice(0, -3), maps.CA)(txt)), txt, 'rev')
  return `${head}import { cyr } from '${codec}'\nexport default cyr(${q(map(maps.CY.slice(0, -3), maps.CA)(txt))})\n`
}
export function countsJs(rows, head, codec) {
  const s = [...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1)), w = front(s.map((x) => x[0])), n = s.map((x) => (+x[1]).toString(36)).join(' ')
  const back = counts(w, n)
  same(back.size, s.length, 'counts')
  for (const [x, c] of rows) same(back.get(x), +c, 'counts ' + x)
  return `${head}import { counts } from '${codec}'\nexport default () => counts(${q(w)}, ${q(n)})\n`
}
export function wordsJs(list, head, codec) {
  const s = [...new Set(list)].sort(), w = front(s)
  same(words(w).join('\n'), s.join('\n'), 'words')
  return `${head}import { words } from '${codec}'\nexport default words(${q(w)})\n`
}
