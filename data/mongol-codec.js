// Толины үсгийг 1 байтаар, өмнөх үгтэйгээ ижил эхлэлийг ганц тэмдгээр хадгална (scripts/compact.mjs шахна). Хөтөчид ч ажиллана
const CY = 'абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя-!> ', CA = 'abvgdeyjziIklmnoqprstuUfhcCSWXY`EwA-QRT'
const MO = '\u1820\u1821\u1822\u1823\u1824\u1825\u1826\u1827\u1828\u1829\u182a\u182b\u182c\u182d\u182e\u182f\u1830\u1831\u1832\u1833\u1834\u1835\u1836\u1837\u1838\u1839\u183a\u183b\u183c\u183d\u183e\u183f\u1840\u1841\u180e\u180b\u180c\u180d\u202f \u1860\u1869\u1868\u1875\u1889'
const MA = 'aeiouqUEnNbphgmlsStdCjIrwfkKcz&@#$_.,;:|AFBGD'
export const maps = { CY, CA, MO, MA }
const table = (a, b) => Object.fromEntries([...a].map((c, i) => [c, b[i]]))
const sub = (s, t) => { let o = ''; for (const c of s) o += t[c] ?? c; return o }
const fromCy = table(CA, CY), fromMo = table(MA, MO)
export const cyr = (s) => sub(s, fromCy)
export function words(s) {
  let p = ''
  return s.split('\n').map((l) => cyr(p = p.slice(0, l.charCodeAt(0) - 65) + l.slice(1)))
}
export const lexicon = (w, rest) => {
  const r = rest.split('\n')
  return words(w).map((c, i) => { const [n, ...m] = r[i].split('\t'); return [c, n || 0, ...m.map((x) => sub(x, fromMo))].join('\t') }).join('\n')
}
// Үг → тоо
export const counts = (w, n) => { const c = n.split(' '); return new Map(words(w).map((x, i) => [x, parseInt(c[i], 36)])) }
