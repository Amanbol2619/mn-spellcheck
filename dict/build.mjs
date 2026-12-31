// Өөрийн толины үндсийн сан: node dict/build.mjs <kaikki.jsonl> <wiki.tsv> <гаралт.tsv>
// Эх сурвалж: Wiktionary (CC BY-SA), Википедиа (CC BY-SA), mazaalai + Greg Eck (CC0). Өөр толиноос үг аваагүй.
// Википедиагийн үгийг дүрмээр шалгаж, олон хэлбэрээр нь батлагдсан үндсийг л авна.
import fs from 'node:fs'
import { nounHarmony, dropFleeting, cases, withHarmony, nounForms, verbForms, badShape, derive, harmony } from './rules.mjs'
import { violations, broken } from './orthography.mjs'
import { buildDawg } from './dawg.mjs'
import { eachRow, readData } from '../store.js'
import { look, pack } from './info.mjs'
import LEX from '../data/mongol-lexicon.js'
const [kk, wk, out, extra] = process.argv.slice(2) // extra: нэмэлт текст (зөвхөн үгийн тоо авна)
const W = new Map() // үг → [жижиг үсгээр, том үсгээр, хуудас]
for (const l of fs.readFileSync(wk, 'utf8').split('\n')) { const [w, a, b, d] = l.split('\t'); if (w) W.set(w, [+a, +b, +d]) }
if (extra) for (const f of extra.split(',')) {
  const c = new Map()
  for (const w of fs.readFileSync(f, 'utf8').match(/[А-Яа-яӨөҮүЁё]+/g) ?? []) { const l = w.toLowerCase(); if (!c.has(l)) c.set(l, [0, 0]); c.get(l)[w === l ? 0 : 1]++ }
  for (const [w, [a, b]] of c) { const x = W.get(w) ?? [0, 0, 0]; W.set(w, [x[0] + a, x[1] + b, x[2] + 1]) }
}
// Вэб текст (CC-100), Википедиагийн үгийн тоо: дээрх эхүүдэд гараагүй үгс
const WEB = new Set()
eachRow('freq', (w, c) => { if (c >= 1 && /^[а-яөүё]{3,}$/.test(w) && !W.has(w)) { W.set(w, [c, 0, 1]); WEB.add(w) } })
const seen = (w) => W.get(w)?.[0] ?? 0
// Монгол бичгийн галиг: үг тэнд байгаа эсэх, төгсгөлийн ᠩ (байшин ᠪᠠᠶᠢᠰᠢᠩ → байшингийн), ᠨ (хаан → хааны)
const MB = new Map(LEX.split('\n').map((l) => { const [c, , ...m] = l.split('\t'); return [c, m] }))
const DER = /(?:чин|ч|гч|лаг|лэг|лог|лөг|лга|лгэ|лго|лгө|лт|л|мж|мал|мэл|мол|мөл|вар|вэр|вор|вөр|дал|дэл|дол|дөл|хан|хэн|хон|хөн|втар|втэр|втор|втөр|рхаг|рхэг|рхог|рхөг|шил|нги|рх|лах|лэх|лох|лөх|дах|дэх|дох|дөх|рах|рэх|рох|рөх|жих|шрах|шрэх|уу|үү|ан|эн|он|өн|мтгай|мтгий|х|т|с|н)$/
// Монгол бичгийн толинд байгаа, эсвэл тэндэх үндсээс үүсэх дагавраар үүссэн
const script = (w) => {
  if (MB.has(w)) return true
  for (let i = 0, x = w; i < 2; i++) {
    const m = DER.exec(x)
    if (!m || x.length - m[0].length < 3) return false
    x = x.slice(0, -m[0].length)
    for (const e of ['', 'а', 'э', 'о', 'ө', 'и', 'ь', 'х', 'ах', 'эх', 'ох', 'өх', 'их', 'н']) if (MB.has(x + e)) return true
  }
  return false
}
// Лавлах толь (dictionary-mn): үгийн зөв бичлэг, далд н, г зэргийг асуухад л хэрэглэнэ
const { loadHunspell } = await import('../vendor/hunspell.mjs'), ref = (await import('dictionary-mn')).default
const hun = await loadHunspell(), REF = hun.create(hun.mountBuffer(ref.aff, 'mn.aff'), hun.mountBuffer(ref.dic, 'mn.dic'))
const LK = new Map(), info = (w) => { if (!LK.has(w)) LK.set(w, look(w, (x) => REF.spell(x))); return LK.get(w) }
const TRACE = new Set((process.env.TRACE ?? '').split(' ').filter(Boolean)) // шалгах үгс: аль үндсээс гарсныг хэвлэнэ
const st = new Map(), all = new Set() // үндэс → төрөл
const LOANISH = new Set(['харь үсэг', 'р-ээр эхэлсэн', 'эр эм эгшиг холилдсон', 'эхний давхар гийгүүлэгч', 'эгшгийн дараалал', 'гийгүүлэгчийн бөөгнөрөл', 'төгсгөлийн эгшиггүй гийгүүлэгч'])
// Далд н: заавал авдаг, огт авдаггүй түгээмэл үгс
const HIDN = new Set('хуудас гудамж данс амь ус мод мөнгө морь шүд нүд хоног цас мөс дэвсгэр хувцас'.split(' ').filter((w) => !['хоног', 'дэвсгэр'].includes(w))), NOHID = new Set('нэр төгрөг ном хууль гэр улс зөвлөгөө үнэ'.split(' '))
// ж, ч, ш-ийн араас -ин- (зуушинд), уу, үү-гийн араас -н- (чинжүүнд) залгадаг эсэхийг лавлаж мэднэ; боломжинд, сурагчинд биш
const FL = new Map(), flags = (w) => { let x = FL.get(w); if (!x) FL.set(w, x = { ...flags1(w), ch: !/[жчш]$/.test(w) || REF.spell(w + 'инд'), uu: !/(?:уу|үү)$/.test(w) || REF.spell(w + 'нд') }); return x }
const flags1 = (w) => {
  const f = flags0(w), L = info(w), s = seen
  if (L) { const y = /[аоуяёы]/.test(w); const H = harmony(w), ev = (k) => { const x = k === 'с' ? s(w + 'н' + H + H + 'с') : s(w + 'нд') + s(w + H + 'нд'), o = k === 'с' ? s(w + H + H + 'с') + s(dropFleeting(w) + H + H + 'с') : s(w + 'д') + s(w + 'т') + s(w + H + 'д'); return x >= 3 && x > o / 3 }, e = f.n && !/й$/.test(w) && s(w + (y ? 'ны' : 'ний')) >= 3; return { n: L.n || (e ? f.n : false), d: !!L.d || (!!e && ev('нд')), a: !!L.a || (!!e && ev('с')), g: L.g || (f.g && s(w + 'гийн') >= 3), pl: f.pl } }
  return HIDN.has(w) ? { ...f, n: 2 } : NOHID.has(w) ? { ...f, n: false } : f }
const flags0 = (w) => {
  const y = /[аоуяёы]/.test(w), h = harmony(w)
  const s = (x) => seen(x)
  const n = !/н$|лт$|лга$|лгэ$|лго$|лгө$/.test(w) && s(w + (y ? 'ны' : 'ний')) >= 0.1 * s(cases(w)[0]) && s(w + (y ? 'ны' : 'ний')) + s(w + 'н' + h + h + 'с') + s(w + h + 'нд') + s(w + 'нд') >= Math.max(3, 0.15 * (s(w) + 1) ** 0.5 * 3)
  const mb = MB.get(w), ng = mb?.length ? mb.some((x) => /\u1829$/.test(x)) : null
  const g = /н$/.test(w) && ng !== false && s(w + 'гийн') + s(w + 'г') + s(w + 'г' + h + h + 'с') >= (ng ? 0 : 2)
  const sn = s(w + (y ? 'ны' : 'ний')) + s(w + 'н' + h + h + 'с'), sp = s(cases(w)[0])
  const pl = !(/д$/.test(w) && w.length > 3 && (MB.has(w.slice(0, -1) + 'н') || seen(w.slice(0, -1) + 'н') > 20)) // охид → охидууд биш
  return { n: n && sn >= 10 && sn > 4 * sp ? 2 : n, g, pl }
}
// Түгээмэл алдаа: ижил гийгүүлэгчтэй, илүү олон гардаг зөв хэлбэр байвал хасна (эхлэсэн ← эхэлсэн, улиралын ← улирлын)
const skel = (w) => w[0] + w.slice(1).replace(/[аэиоуөүяеёюыйьъ]/g, '').replace(/в/g, 'б').replace(/ж/g, 'ч').replace(/д/g, 'т').replace(/(.)\1+/g, '$1')
const SK = new Map()
for (const w of W.keys()) if (seen(w) > 2) { const k = skel(w); (SK.get(k) ?? SK.set(k, []).get(k)).push(w) }
const V = /[аэиоуөүяеёюый]/, NEAR = new Set(['ий', 'ыи', 'еэ', 'ёо', 'яа', 'өү', 'уү', 'оө', 'юу', 'юү', 'оу']) // андуурдаг эгшиг
const dist = (a, b) => {
  let p = [...Array(b.length + 1).keys()], pp
  for (let i = 1; i <= a.length; i++) {
    const c = [i]
    for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1], y = b[j - 1]
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x === y ? 0 : V.test(x) && V.test(y) && !NEAR.has(x + y) && !NEAR.has(y + x) ? 3 : 1))
      if (pp && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1)
    }
    pp = p; p = c
  }
  return p[b.length]
}
// Үйл үгийн үндсийг хувилсан хэлбэрээс нь сэргээх: хямдарсан, хямдарч → хямдрах
const infs = (w) => {
  const m = /^(.*?)(?:с[аэоө]н|д[аэоө]г|н[аэоө]|ж|ч|л[аэоө]{2}|в|[аэоө]{2}д|х[аэоө]д)$/.exec(w)
  if (!m || m[1].length < 2) return []
  const b = m[1], h = harmony(b), o = [b + 'х', b + h + 'х', b + 'их', b.replace(/ь$/, 'и') + 'х']
  if (/[аэоөи][бвгджзлмнрстхцчш]$/.test(b)) o.push(b.slice(0, -2) + b.at(-1) + h + 'х')
  return o
}
// Хурдасгах шүүлт: үндсийн эхлэлтэй үг текстэд k-аас цөөн бол хэлбэрүүдийг нь үүсгэж үзэхгүй
const PC = new Map()
for (const [w, [a]] of W) if (a > 1) for (let i = 1; i <= w.length; i++) { const p = w.slice(0, i); PC.set(p, (PC.get(p) ?? 0) + 1) }
const few = (w, t, k) => {
  if (w.length < 5) return false
  const P = new Set()
  if (t === 'v') { const b = w.slice(0, -2); P.add(b); for (const e of 'аэоөи') P.add(b.slice(0, -1) + e + b.at(-1)) }
  else { P.add(w.slice(0, -1)); P.add(dropFleeting(w)); if (/ь$/.test(w)) P.add(w.slice(0, -2)) }
  let n = 0
  for (const p of P) n += PC.get(p) ?? 0
  return n < k
}
const fresh = (w, t, k) => !few(w, t, k) && new Set(forms(w, t).filter((f) => seen(f) > 1 && !all.has(f))).size >= k
// Итгэлтэй үг (толинд байгаа, гараар нэмсэн): зөвхөн гийгүүлэгч нь дутуу, тэмдэг нь зөрүүтэй бөгөөд 20 дахин ховор бол алдаа (байгуулага)
const trust = new Set()
const plain = (w) => w.replace(/(.)\1/g, '$1').replace(/ъ/g, 'ь')
const okShape = (w) => { const b = badShape(w); return !b || LOANISH.has(b) }
const ru = (w) => /[уоеё]/.test(w) && [w.replace(/у/g, 'ү').replace(/о/g, 'ө'), w.replace(/^е/, 'ё')].some((x) => x !== w && all.has(x) && seen(x) >= 20 * seen(w)) // орос гараар: хумуус, естой
const typo = (w, m = 2.5) => (!trust.has(w) && !MB.has(w) && ru(w)) || w.length > 3 && (SK.get(skel(w)) ?? []).some((x) => x !== w && all.has(x) && okShape(x) && (trust.has(w) || (MB.has(w) && seen(w) > 3)
  ? w.length > 5 && seen(x) >= 20 * seen(w) && plain(x) === plain(w) && x.replace(/[аэоөуүи]/g, '').length > w.replace(/[аэоөуүи]/g, '').length
  : seen(x) >= m * seen(w) && dist(w, x) <= (w.length > 6 ? 2 : 1)))
// Залгаж бичсэн сул үг: юмуу, бишүү, юмдаа
const glued = (w) => { const m = /^(.{2,})(уу|үү|даа|дээ|юу|юү)$/.exec(w); return !!m && all.has(m[1]) && seen(m[1]) > 20 * seen(w) }
// Үндэс нь мэдэгдэж байхад дүрмээр гардаггүй хэлбэр: хуулинд, номонд, түвшинг
const TAIL = /^(?:[аэоөи]?н?(?:д|т)(?:[аэоө]{2})?|ы|ий|ын|ийн|ыг|ийг|[нг]?(?:ы|ий)[нг]?|н?[аэоө]{2}[ср](?:[аэоө]{2})?|[нг]?(?:ууд|үүд).*|т[аэо]й.*|г|нг|[аэоө]{2})$/
const NS = new Set()
const offRule = (w) => { for (let i = w.length - 1; i >= 3; i--) if (NS.has(w.slice(0, i)) && TAIL.test(w.slice(i))) return true; return false }
let typos = 0
const forms = (w, t) => (t === 'v' ? verbForms(w, { seen }) : t === 'x' ? [w] : t === 'k' ? kForms(w) : nF(w))
const nF = (w) => { const h = info(w)?.h, r = () => nounForms(w, { ...flags(w), keep: keeps(w), seen }); return h ? withHarmony(h, r) : r() }
// Балархай эгшиг гээгдэх эсэхийг бодит хэрэглээнээс: шугамын (шугмын биш), газрын (газарын биш)
function keeps(w) {
  const L = info(w)
  if (L && L.k !== undefined) return L.k
  const d = dropFleeting(w)
  if (d === w) return false
  if ((W.get(w)?.[1] ?? 0) > 20 && W.get(w)[1] > 3 * seen(w)) return true // §28: Улаанбаатараас
  const E = ['ын', 'ийн', 'ыг', 'ийг', 'аас', 'ээс', 'оос', 'өөс', 'аар', 'ээр', 'оор', 'өөр', 'ууд', 'үүд', 'ы', 'ий'], c = (b) => E.reduce((n, e) => n + seen(b + e), 0)
  const a = c(w), b = c(d)
  return a >= 2 && a > 2 * b
}
// Харь үг эр, эм эгшиг хольсон байвал текстэд аль нь олон байгаагаар, мэдэгдэхгүй бол эр эгшгээр
function kForms(w) {
  const L = info(w)
  const run = (h) => withHarmony(h, () => nounForms(w, { ...flags(w), keep: true, seen }))
  if (!/[аоуяёы]/.test(w)) return nounForms(w, { ...flags(w), keep: true, seen })
  if (L) { const h0 = L.h ?? nounHarmony(w), F0 = run(h0); return [...F0, ...['а', 'о', 'э'].filter((h) => h !== h0).flatMap((h) => { const F = run(h), c = (F) => F.filter((f) => f !== w && seen(f)).reduce((n, f) => n + seen(f), 0); return c(F) >= 4 && c(F) > c(F0) / 2 ? F : [] })] }
  const hs = [harmony(w) === 'э' ? 'а' : harmony(w), /[оё]/.test(w) ? 'о' : 'а', 'а', 'э'].filter((x, i, a) => a.indexOf(x) === i).map((h) => { const F = run(h); return [F, F.filter((f) => f !== w && seen(f)).reduce((n, f) => n + seen(f), 0), h] })
  const top = Math.max(...hs.map((x) => x[1]))
  if (/[оё][^аэиоуөүяеёюы]*$/.test(w)) return hs.filter((x, i) => i === 0 || x[1] > 3 * hs[0][1]).flatMap((x) => x[0]) // стадион → стадионоос
  return hs.filter((x, i) => x[1] ? x[1] >= top / 2 : top === 0 && i === 0).flatMap((x) => x[0])
}
// Дангаараа үг болдоггүй нөхцөл, орос үгийн тасархай
const FRAG = new Set(('н д т г з ын ийн ны ний ы ий ыг ийг аас ээс оос өөс наас нээс ноос нөөс гаас гээс гоос гөөс аар ээр оор өөр гаар гээр тай тэй той ууд үүд уудын үүдийн уудыг үүдийг уудад үүдэд уудтай уудаас нууд нүүд гийн гын тын дын ынх иас иар иад гаад лэх лээн чуудын ' +
  'из изд не но на во до об от за по его года год между область истории нович евич тегин ва ни ун лат жюнь жэнши берди').split(' '))
FRAG.delete('ноос'); FRAG.delete('өөр'); FRAG.delete('год'); FRAG.delete('лэх')
const NEVER = new Set('номон номун мэдээл тоол оролцоогч'.split(' '))
const WRONG = /обьек|субьек|томъё/ // ь/ъ андуурсан
const TEMDEG = ['-сч', 'түгээмэл алдаа', '-лтанд', 'дахь', 'ь']
const put = (w, t) => {
  if (NEVER.has(w) || WRONG.test(w) || FRAG.has(w) || TEMDEG.includes(badShape(w))) return
  if (t === 'n' && LOANISH.has(badShape(w))) t = 'k'
  if (t === 'n' && seen(w) > 5) NS.add(w)
  const k = w + '|' + t; if (st.has(k)) return; st.set(k, [w, t]); for (const f of forms(w, t)) { if (TEMDEG.includes(badShape(f))) continue; all.add(f); if (TRACE.has(f)) console.log('ҮҮСГЭСЭН', f, '←', w + '/' + t, seen(w), 'галиг', MB.has(w), 'өөрөө', seen(f)) } }
const n0 = {}
for (const l of fs.readFileSync(kk, 'utf8').split('\n')) {
  if (!l) continue
  const e = JSON.parse(l), w = e.word.toLowerCase()
  if (!/^[а-яөүё]{2,}$/.test(w) || (e.word !== w && e.pos !== 'name') || ['character', 'suffix', 'symbol', 'punct', 'contraction', 'proverb', 'phrase'].includes(e.pos)) continue
  if (JSON.stringify(e.senses ?? '').match(/misspelling|obsolete|archaic spelling|Mongolian script/i) && !seen(w)) continue
  const lemma = !(e.senses ?? []).length || e.senses.some((x) => !x.form_of && !x.tags?.includes('form-of') && !x.alt_of)
  const t = !lemma ? 'x' : e.pos === 'verb' && /х$/.test(w) ? 'v' : ['noun', 'adj', 'name', 'num', 'pron'].includes(e.pos) ? 'n' : 'x'
  if (['эхний давхар гийгүүлэгч', 'зөөлний тэмдэг', 'болзох нөхцөл -бал', 'г-гийн харьяалал', '-рх'].includes(badShape(w)) && (t === 'x' || badShape(w) === 'зөөлний тэмдэг')) continue
  trust.add(w)
  put(w, t); n0[t] = (n0[t] ?? 0) + 1
}
// Сул үг, туслах үг: цөөн тоотой тул гараар
for (const w of 'руу рүү луу лүү уу үү юу юү чинь минь нь маань тань шүү даа дээ доо дөө биз бол ч л байна байжээ байв гэж гэв гэнэ гэсэн гэдэг гэх юм аа ээ өө ажээ бүүр бүр жоохон хэдийнээ хэдийн олонтоо км м см мм кг гр мл га мг дугаар дугаарт'.split(' ')) put(w, 'x')
console.log('Wiktionary', n0, all.size)
// Нөхцөлгүй CC0 толийн үг: Википедиад жижиг үсгээр 3+ хуудсанд гардаг бол
let lx = 0
for (const l of LEX.split('\n')) {
  const w = l.split('\t')[0]
  if ((all.has(w) && !fresh(w, /[аэоөи]х$/.test(w) ? 'v' : 'n', 3)) || (W.get(w)?.[2] ?? 0) < 3 || seen(w) < 2 || badShape(w)) continue
  if (typo(w)) { typos++; continue }
  if (/[аэоөи]х$/.test(w) && verbForms(w, { seen }).filter((f) => seen(f) > 1).length >= 4) put(w, 'v')
  else put(w, nounForms(w, { ...flags(w), seen }).filter((f) => seen(f)).length >= 3 ? 'n' : 'x')
  lx++
}
console.log('CC0 толь', lx, all.size)
// Википедиагаас үндэс олох: олон өөр хэлбэр нь тааралддаг байх ёстой
const cand = []
for (const [w, [a, b, d]] of W) {
  if (a < 2 || d < 2 || a < b || w.length < 3 || badShape(w)) continue
  if (all.has(w) && !(/[аэоөи]х$/.test(w) && fresh(w, 'v', 3))) continue
  const sc = script(w)
  if (!sc && (a < 3 || d < 3)) continue
  if (/х$/.test(w)) { const k = new Set(verbForms(w, { seen }).filter((f) => seen(f) > 1)).size; if (k >= (sc ? 2 : 5)) cand.push([w, 'v', k * 2]) }
  const k = new Set(nounForms(w, { ...flags(w), seen }).filter((f) => seen(f) > 1)).size
  if (k >= (sc ? 2 : 4)) cand.push([w, 'n', k])
}
const tried = new Set()
for (const [w, [a, b, d]] of W) {
  if ((all.has(w) && !/[аэоө]$|[аэоө]ж$|с.н$/.test(w)) || a < 2 || d < 2 || a < b || w.length < 4 || badShape(w)) continue
  for (const v of infs(w)) {
    if (tried.has(v) || st.has(v + '|v') || badShape(v)) continue
    tried.add(v)
    if (few(v, 'v', 3)) continue
    const F = new Set(verbForms(v, { seen }).filter((f) => seen(f) > 1 && !all.has(f))), k = F.size
    const core = [/с[аэоө]н$/, /д[аэоө]г$/, /[жч]$/, /н[аэоө]$/, /[аэоө]{2}д$/, /[аэоөи]х$/, /в$/].filter((q) => [...F].some((f) => q.test(f))).length
    if (core >= 3 && k >= (script(v) ? 3 : 5)) cand.push([v, 'v', k * 2])
  }
}
cand.sort((x, y) => y[2] - x[2])
let c = 0
for (const [w, t] of cand) if (!all.has(w) || (t === 'v' && fresh(w, 'v', 3))) { if (typo(w)) typos++; else { put(w, t); c++ } }
console.log('Википедиагийн үндэс', c, all.size)
// Гараар: түгээмэл хэрэглэгддэг ч эх сурвалжид цөөн гардаг үг
for (const w of 'контент апп аппликейшн профайл стартап аудио виртуал фэйсбүүк шоу ковид ноутбук подкаст селфи тикток ютуб лайк пост линк импульс эллипс объект субъект процесс проект функц амплитуд протон интеграл регресс секунд фитнес онлайн офлайн веб вэбсайт блог блогер чат имэйл инфлюэнсер ипотек'.split(' ')) put(w, 'k')
for (const w of 'авьяас бодитой жендэр авлига тойм төвшин хуяг хямдрал асаргаа талт эерэг сөрөг тоймч хэлэлцүүлэг хариулт сануулга ажилгүйдэл санаа тансаг'.split(' ')) { trust.add(w); put(w, 'n') }
// Гараар нэмсэн үндсүүд
// V, N: лавлахад байхгүй ч зөв нь тодорхой үг тул шүүлтээр хасахгүй
const HAND = new Set()
for (const l of fs.readFileSync(new URL('./own-words.txt', import.meta.url), 'utf8').split(/\r?\n/)) {
  const [t0, ...ws] = l.split(' '), t = t0.toLowerCase()
  if (/^[NV]$/.test(t0)) for (const w of ws) HAND.add(w + '|' + t)
  if (/^[knvx]$/.test(t)) for (const w of ws) if (w) { FRAG.delete(w); trust.add(w); if (t !== 'x') st.delete(w + '|x'); put(w, t) }
}
// Нэр үгээс үүссэн үйл үг: хувцаслах, хаягжих, программчлах. Хоёроос дээш хэлбэр нь тааралдсан бол
let dn = 0
for (const [w, t] of [...st.values()]) if (t === 'n' || t === 'k') {
  const h = harmony(w), b = dropFleeting(w), P = new Set()
  for (const x of [w, b]) for (const y of /[аэоөи]$/.test(x) ? [x, x.slice(0, -1)] : [x]) P.add(y + 'л' + h + 'х').add(y + h + 'л' + h + 'х').add(y + (/с$/.test(y) ? 'т' : 'д') + h + 'х').add(y + 'жих').add(y + (/[аоу]/.test(w) ? 'жуулах' : 'жүүлэх')).add(y + 'чл' + h + 'х').add(y + 'чил' + h + 'х').add(y + 'ших')
  for (const v of P) if (!badShape(v) || t === 'k') if (!st.has(v + '|v') && fresh(v, 'v', 2)) { put(v, 'v'); dn++ }
}
console.log('нэрээс үүссэн үйл үг', dn)
// Дан гэж тэмдэглэсэн ч нөхцөлтэй хэлбэрүүд нь тааралддаг бол нэр үг; далд н-тэй тодотгол (нуруун, өртөөн)
for (const [k, [w, t]] of [...st]) {
  if (t === 'x' && w.length > 2 && !/(?:аас|ээс|оос|өөс|аар|ээр|оор|өөр|ыг|ийг|ын|ийн)$/.test(w) && fresh(w, 'n', 2)) { st.delete(k); put(w, 'n') }
  if ((t === 'n' || t === 'k') && !/н$/.test(w) && seen(w + 'н') >= 2 && /(?:аа|ээ|оо|өө|уу|үү|[а-я][аэоө])$/.test(w) && !all.has(w + 'н')) { trust.add(w + 'н'); put(w + 'н', 'x') }
}
// -т тэмдэг нэр: түүхт, үнэт, аюулт
for (const [w, t] of [...st.values()]) if (t === 'n' && !/[тдсцчжшзхгр]$/.test(w) && seen(w + 'т') >= 2 && !st.has(w + 'т|n')) { trust.add(w + 'т'); put(w + 'т', 'x') }
for (const w of 'амаргүй гарцаагүй зайлшгүй болзошгүй салшгүй хөдөлшгүй уйгагүй маргаангүй хэчнээн арвин дахин дахины хоорондоо гэхдээ хэдийнээ хэдийн бүүр олонтоо дугаарт'.split(' ')) { trust.add(w); put(w, 'x'); if (/гүй$/.test(w)) for (const x of ['г', 'гээр', 'д', 'н']) all.add(w + x) }
// Гараар цуглуулсан харь үг, шинэ үг (spell.js-ийн өөрийн жагсаалт)
const { _LOAN, spell: SITE } = await import('../spell.js') // SITE: төслийн гараар нэмсэн үгсийг (гоол, вэб, интернэт) мөн таньдаг
const spell = (w) => REF.spell(w) || (SITE(w) && !badShape(w)?.startsWith('-'))
for (const w of _LOAN) trust.add(w)
for (const w of _LOAN) if (/^[а-яөүё]{3,}$/.test(w) && !all.has(w)) {
  put(w, 'k')
  if (/[лрнтдкгзс]$/.test(w) && nounForms(w + 'ч').filter((f) => seen(f)).length) put(w + 'ч', 'n')
}
// Харь үг: бүтэц нь өөр ч олон хуудсанд, олон нөхцөлтэй гардаг. Эгшиг нь гээгдэхгүй (k)
let ln = 0
const L = []
for (const [w, [a, b, d]] of W) {
  if (all.has(w) || a < 5 || d < 4 || a < b || w.length < 3 || !LOANISH.has(badShape(w)) || /(ый|ий|ая|ого|ние|ов|ова|ых|ые|ть|ую|ом|ев|ся|ств.)$/.test(w)) continue
  const k = new Set(nounForms(w, { keep: true, seen }).filter((f) => seen(f) > 1)).size
  if (k >= 3 || (a >= 10 && d >= 8 && a > 2 * b)) L.push([w, k])
}
for (const [w] of L.sort((x, y) => y[1] - x[1])) if (!all.has(w)) { if (typo(w)) typos++; else { put(w, 'k'); ln++ } }
console.log('Харь үг', ln, all.size)
// Дангаар нь: дүрэмд багтаагүй ч бүтцээрээ зөв, олон хуудсанд гардаг үг
let o = 0
for (const [w, [a, b, d]] of W) if (!all.has(w) && a >= (script(w) ? 3 : 11) && d >= (script(w) ? 2 : 9) && a > b && !badShape(w) && (script(w) || w.length > 4 || a > 4 * b)) { if (typo(w) || glued(w) || offRule(w)) typos++; else { put(w, 'x'); o++ } }
console.log('Дан үг', o, 'хассан түгээмэл алдаа', typos)
let dv = 0
for (const [w, t] of [...st.values()]) if (t === 'n' || t === 'v') for (const [d, q] of derive(w)) {
  if (all.has(d) || badShape(d) || violations(d).length || st.has(d + '|' + q)) continue
  if (seen(d) >= 2 ? fresh(d, q === 'x' ? 'n' : q, 2) : fresh(d, q === 'x' ? 'n' : q, 3)) { put(d, q === 'x' && !fresh(d, 'n', 3) ? 'x' : q === 'x' ? 'n' : q); dv++ }
}
console.log('дүрмээр бүтсэн үг', dv)
// Эцсийн шүүлт: сан бүрэн болсны дараа үндсүүдээ дахин алдаа шүүгчээр оруулна
const keepAll = [...st.values()], drop = new Set(keepAll.filter(([w, t]) => typo(w, 4) || (t === 'x' && !trust.has(w) && (offRule(w) || glued(w)) && !MB.has(w))).map((x) => x.join('|')))
console.log('Эцсийн шүүлтээр хассан', drop.size, [...drop].filter((x) => seen(x.split('|')[0]) > 3).sort(() => Math.random() - 0.5).slice(0, 90).join(' '))
st.clear(); all.clear()
for (const [w, t] of keepAll) if (!drop.has(w + '|' + t)) put(w, t)
for (const w of 'амаргүй гарцаагүй зайлшгүй болзошгүй салшгүй хөдөлшгүй уйгагүй маргаангүй'.split(' ')) for (const x of ['г', 'гээр', 'д', 'н']) all.add(w + x)
// Лавлах: манай текстүүдэд гарсан ч сан дутуу үгийн зөв бичлэгийг одоогийн шалгагчаар лавлаж, үндсийг нь өөрсдөө гаргаж нэмнэ
let r1 = 0, r2 = 0
const ask = new Map(), ok = (w) => { if (!ask.has(w)) ask.set(w, spell(w)); return ask.get(w) }
const SUF = /(?:[аэоө]?н?[дт](?:[аэоө]{2})?|ы|ий|ын|ийн|ыг|ийг|н[ыи]й?|гийн|н?[аэоө]{2}[ср](?:[аэоө]{2})?|г[аэоө]{2}[ср]|н?(?:ууд|үүд)(?:ын|ийн|ыг|ийг|[аэ]д|тай|тэй)?|т[аэо]й|гүй|г|[аэоө]{2}|[ыи]й?нх[аэоө]{2})$/
const lemmas = (w) => {
  const o = []
  for (let i = w.length - 1; i >= 3; i--) if (SUF.test(w) && new RegExp('^' + SUF.source).test(w.slice(i))) for (const e of ['', 'а', 'э', 'о', 'ө', 'ь']) o.push(w.slice(0, i) + e)
  return [...o, w] // үндсийг нь түрүүлж, хувилсан хэлбэрийг сүүлд
}
// Нэг л удаа таарсан ховор үгийг лавлахаар баталгаажуулж авна; нэр (caps) биш
const CAPS = new Set()
for (const l of readData('caps').split('\n')) CAPS.add(l.split('\t')[0])
const RARE = process.env.RARE !== '0'
const miss0 = [...W].filter(([w, [a, b, d]]) => (a >= 2 || (RARE && a === 1 && w.length > 5 && !CAPS.has(w) && !badShape(w) && !violations(w).length && REF.spell(w))) && a > b && w.length > 2 && !NEVER.has(w) && !WRONG.test(w) && !FRAG.has(w) && !TEMDEG.includes(badShape(w))).sort((x, y) => y[1][0] - x[1][0]).map(([w]) => w), miss = miss0.filter((w) => !all.has(w))
const rare1 = (w, l) => seen(w) === 1 && l.length < 5 && seen(l) < 2
for (const w of miss) {
  if (all.has(w) || !ok(w)) continue
  let done = false
  // үйл үг: үндэс, хувилсан хэлбэр хоёул зөв бичлэгтэй байвал
  for (const v of [...(/[аэоөияеё]х$/.test(w) ? [w] : []), ...infs(w)]) if (ok(v) && !rare1(w, v.slice(0, -1))) {
    const F = verbForms(v, { seen })
    if (F.includes(w) && ['сан', 'сэн', 'сон', 'сөн', 'ж', 'на', 'нэ', 'но', 'нө'].filter((e) => F.some((f) => f.endsWith(e) && ok(f))).length >= 2) { put(v, 'v'); r1++; done = all.has(w); if (done) break }
  }
  if (!done) for (const l of lemmas(w)) if (ok(l) && l.length > 2 && !rare1(w, l)) {
    const t = LOANISH.has(badShape(l)) ? 'k' : 'n', F = forms(l, t)
    if (F.includes(w) && (l !== w || F.slice(0, 30).filter((f) => f !== l && ok(f)).length >= 6)) { put(l, t); r1++; done = true; break }
  }
  if (!done) { put(w, 'x'); r2++ }
}
// Лавлахад байхгүй, өөр баталгаагүй ховор үндсийг хасна (түгээмэл алдаа байх магадлалтай)
// Нэр үгийн үндэс тийн ялгалаар, үйл үг цагаар хувилдаг байх ёстой: ноёддод, архивуудад, өмнөх мэт хэлбэр үндэс биш
const REAL = (w) => ok(w) || seen(w) > 2
const lives = (w, t) => {
  if (ok(w) && REF.spell(w)) { // лавлахад байгаа үг: хувилсан хэлбэрүүд нь мөн байх ёстой (гадаах, өмнөх, метрог, ална үндэс биш)
    const has = (F, K) => K.filter((k) => F.some((x) => x !== w && k.test(x) && x.length <= w.length + 4 && REF.spell(x))).length
    if (t === 'v') return has(verbForms(w), [/с[аэоө]н$/, /д[аэоө]г$/, /н[аэоө]$/, /[аэоө]{2}д$/, /л[аэоө]{2}$/, /[вб][аэоө]л$/]) >= 5
    const F = forms(w, t).slice(0, 400)
    if (has(F, [/т[аэо]й$/]) === 1 && has(F, [/[ыи]?й?г$/]) === 1 && has(F, [/(?:ын|ийн|ы|ий|йн)$/, /[аэоө]{2}с$/, /[аэоө]{2}р$/]) >= 2) return true
    // Лавлах бүрэн мэдэхгүй ч текстэд олон ялгалаар гардаг нэр үг: гараг, гүүр
    if (/(?:[аэоөуү]{2}г|й?г|[аэоө]н)$/.test(w) && !/[^аэиоуөүй][аэоө]г$/.test(w) && [w.slice(0, -1), w.slice(0, -2), w.slice(0, -3)].some((x) => st.has(x + '|n') || st.has(x + '|k'))) return false
    return [/т[аэо]й$/, /[ыи]?й?г$/, /(?:ын|ийн|ы|ий|йн)$/, /[аэоө]{2}с$/, /[аэоө]{2}р$/, /[дт]$/].filter((k) => F.some((x) => x !== w && k.test(x) && x.length <= w.length + 4 && seen(x) > 1)).length >= (MB.has(w) ? 3 : 4)
  }
  if (t === 'v') { const F = verbForms(w, { seen }); return [/с[аэоө]н$/, /д[аэоө]г$/, /н[аэоө]$/, /[жч]$/, /[аэоө]{2}д$/, /л[аэоө]{2}$/].filter((k) => F.some((x) => k.test(x) && x.length <= w.length + 4 && REAL(x))).length >= 3 }
  const F = nounForms(w, { ...flags(w), keep: keeps(w), seen })
  // Далд н-тэй үгийн тодотгол хэлбэр (цонхон, үсэн): заах, үйлдэх, хамтрахаар хувилдаггүй бол үндэс биш
  if (/н$/.test(w) && [w.slice(0, -1), w.slice(0, -2)].some((x) => st.has(x + '|n'))) return [/[ыи]й?г$/, /[аэоө]{2}р$/, /т[аэо]й$/].filter((k) => F.some((x) => x !== w && k.test(x) && x.length <= w.length + 4 && REAL(x))).length >= 2
  return [/(?:ын|ийн|ы|ий|йн)$/, /[ыи]?й?г$/, /[аэоө]{2}с$/, /[аэоө]{2}р$/, /т[аэо]й$/, /[дт]$/].filter((k) => F.some((x) => x !== w && k.test(x) && x.length <= w.length + 4 && REAL(x))).length >= 3
}
let dem = 0
for (const [k, [w, t]] of [...st]) if ((t === 'n' || t === 'v') && !HAND.has(k) && !lives(w, t)) { st.delete(k); if (!st.has(w + '|n') && !st.has(w + '|v') && REAL(w)) st.set(w + '|x', [w, 'x']); dem++ }
console.log('хувилдаггүй тул дан болгосон', dem)
const doubt = [...st.values()].filter(([w, t]) => !ok(w) && !trust.has(w) && ((!MB.has(w) && (W.get(w)?.[0] ?? 0) < (t === 'x' ? 100 : 40)) || offRule(w)))
const kept = [...st.values()], D = new Set(doubt.map((x) => x.join('|')))
st.clear(); all.clear()
for (const [w, t] of kept) if (!D.has(w + '|' + t)) put(w, t)
for (const w of 'амаргүй гарцаагүй зайлшгүй болзошгүй салшгүй хөдөлшгүй уйгагүй маргаангүй'.split(' ')) for (const x of ['г', 'гээр', 'д', 'н']) all.add(w + x)
console.log('лавлаж нэмсэн үндэс', r1, 'дан үг', r2, 'эргэлзээтэй тул хассан', D.size)
// Дүрмээр шүүх: залгавар залгасны улмаас дүрэм зөрчсөн хэлбэр, дүрэм зөрчсөн баталгаагүй монгол үндсийг хасна
const cut = new Map(), note = (no, w) => (cut.get(no) ?? cut.set(no, []).get(no)).push(w), bad = new Set()
const list = [...st.values()]
st.clear(); all.clear()
for (const [w, t] of list) {
  const v = t === 'k' || trust.has(w) || MB.has(w) ? [] : violations(w)
  if (v.length && !trust.has(w) && !ok(w)) { note('үндэс §' + v[0].no, w); continue }
  st.set(w + '|' + t, [w, t])
  for (const f of forms(w, t)) {
    if (all.has(f) || bad.has(f) || (f !== w && FRAG.has(f)) || TEMDEG.includes(badShape(f))) continue
    const no = f === w ? null : t === 'k' ? (/([аэоөуү])\1\1|өй|[жчшщ]ы/.test(f) ? '5' : null) : broken(w, f)
    if (no) { bad.add(f); note('§' + no, f) } else all.add(f)
  }
}
for (const w of 'амаргүй гарцаагүй зайлшгүй болзошгүй салшгүй хөдөлшгүй уйгагүй маргаангүй'.split(' ')) for (const x of ['г', 'гээр', 'д', 'н']) all.add(w + x)
// Хасагдсан үндсээс үүсдэг байсан зөв хэлбэр (ууланд, уулнаас, түүхэнд) дангаараа үлдэнэ
let back2 = 0
for (const w of miss0) if (!all.has(w) && ok(w)) { st.set(w + '|x', [w, 'x']); all.add(w); back2++ }
console.log('дангаар нь буцаасан', back2)
for (const f of all) if (/^(?:оролцоогч|мастерийн)/.test(f)) all.delete(f) // оролцогч, мастерын
for (const [no, l] of cut) console.log('дүрмээр хассан', no, l.length, l.sort((x, y) => (W.get(y)?.[0] ?? 0) - (W.get(x)?.[0] ?? 0)).slice(0, 8).map((x) => x + ':' + (W.get(x)?.[0] ?? 0)).join(' '))
const un = [...st.values()].filter(([w, t]) => t !== 'k' && !script(w))
console.log('Монгол бичгийн галигтай эсвэл түүнээс үүссэн', st.size - un.length, 'баталгаагүй', un.length, un.sort(() => Math.random() - 0.5).slice(0, 60).map((x) => x.join('/')).join(' '))
// Оноосон нэр: ихэвчлэн томоор бичигддэг
const names = [...W].filter(([w, [a, b, d]]) => b >= 3 && d >= 2 && b > 2 * a && w.length > 1 && !all.has(w)).map(([w]) => w)
fs.writeFileSync(out + '.names', names.join('\n'))
console.log('оноосон нэр', names.length)
fs.writeFileSync(out, [...st.values()].map(([w, t]) => [w, t, ...(t === 'n' || t === 'k' ? [pack(info(w))].filter(Boolean) : [])].join('\t')).sort().join('\n') + '\n')
const F = [...all].sort()
fs.writeFileSync(out + '.forms', F.join('\n') + '\n')
const G = buildDawg(F)
// Давтамжийн санд байхгүй зөв хэлбэр (онгоцууд, компьютерийн): Википедиа, бусад текстийн тоогоор нь
const FA = [...W].filter(([w, [a, b]]) => !WEB.has(w) && a >= 2 && a > b && all.has(w) && w.length > 2)
const inF = new Set(); eachRow('freq', (w) => inF.add(w))
fs.writeFileSync(out + '.freq', FA.filter(([w]) => !inF.has(w)).map(([w, [a]]) => w + '\t' + a).sort().join('\n'))
fs.writeFileSync(out + '.dawg', Buffer.from(G.buffer))
fs.writeFileSync(out + '.names.dawg', Buffer.from(buildDawg(names.filter((w) => /^[а-яөүё]+$/.test(w)).sort()).buffer))
console.log('автомат', G.length, 'ирмэг', (G.byteLength / 1e6).toFixed(1), 'МБ')
console.log('үндэс', st.size, 'хэлбэр', all.size, 'файл', fs.statSync(out).size)
