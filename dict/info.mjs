// Үгийн мэдээлэл: дүрмээр мэдэх боломжгүй зүйлийг (далд н, г, гээгдэх эгшиг, харь үгийн эгшиг) зөв бичлэгийн лавлахаас асууна
import { cases, withHarmony, nounHarmony, dropFleeting } from './rules.mjs'

const V = ['а', 'э', 'о', 'ө']
const abl = (w, h) => cases(w, { keep: true }).find((x) => x === w + h + h + 'с' || /[аэоө]{2}с$/.test(x))
const cnt = (l, ok) => l.filter((x) => x && ok(x)).length

export function look(w, ok) {
  if (!ok(w)) return null
  const d0 = nounHarmony(w)
  const at = (h, keep) => withHarmony(h, () => { const F = cases(w, { keep }), f = (r) => F.find((x) => x !== w && r.test(x) && x.length <= w.length + 4); return { com: f(/т[аэо]й$/), abl: f(/[аэоө]{2}с$/), ins: f(/[аэоө]{2}р$/), gen: F[0], acc: f(/[ыи]?й?г$/) } })
  let h = d0, best = -1
  for (const x of [d0, ...V.filter((x) => x !== d0)]) {
    const a = at(x, true), b = at(x, false), s = cnt([a.com], ok) + Math.max(cnt([a.abl, a.ins], ok), cnt([b.abl, b.ins], ok)) * 1.1
    if (s > best) { best = s; h = x }
  }
  const o = { h: h === d0 ? null : h }
  const K = at(h, true), D = at(h, false)
  if (K.gen !== D.gen || K.abl !== D.abl) {
    const l = (x) => cnt([x.gen, x.abl, x.ins, x.acc], ok), a = l(K), b = l(D)
    if (a !== b) o.k = a > b
  }
  const y = h === 'а' || h === 'о', b = w.replace(/ь$/, 'и')
  if (/н$/.test(w)) o.g = ok(w + 'гийн') || ok(w + 'г' + h + h + 'с')
  else {
    const g0 = (o.k ? K : D).gen
    o.n = ok(b + (y ? 'ны' : 'ний')) ? (ok(g0) || ok(K.gen) ? true : 2) : false
    o.d = ok((/[аэоөиуүйяеё]$/.test(b) ? b : dropFleeting(w) + h) + 'нд')
    o.a = ok(b + 'н' + h + h + 'с')
  }
  return o
}
// stems.tsv-ийн 3-р багана: n далд н (N зөвхөн н-тэй), d өгөх оршихад, a гарахад, g далд г, k эгшиг гээгдэхгүй, r гээгдэнэ, =о дагаврын эгшиг
export const pack = (o) => !o ? '' : (o.n === 2 ? 'N' : o.n ? 'n' : '') + (o.d ? 'd' : '') + (o.a ? 'a' : '') + (o.g ? 'g' : '') + (o.k ? 'k' : o.k === false ? 'r' : '') + (o.h ? '=' + o.h : '')
export const parse = (s = '') => ({ n: /N/.test(s) ? 2 : /n/.test(s), d: /d/.test(s), a: /a/.test(s), g: /g/.test(s), k: /k/.test(s) ? true : /r/.test(s) ? false : undefined, h: /=(.)/.exec(s)?.[1] ?? null })
