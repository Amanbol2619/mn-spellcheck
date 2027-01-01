// Hunspell (WASM) + монгол хэлний алдааны онцлогт тохирсон санал эрэмбэлэлт
import fs from 'node:fs'
import zlib from 'node:zlib'
import { readData, eachRow } from './store.js'

// Монгол Википедиагаас тоолсон үгийн давтамж
function loadTsv(name) {
  const m = new Map()
  eachRow(name, (w, n) => m.set(w, n))
  return m
}
// Толинд байгаа үгсийн давтамж (санал эрэмбэлэхэд)
const FREQ = loadTsv('freq')
// Өөрийн толь (dict/). OWN_DICT=0: харьцуулахад dictionary-mn
const OWN = process.env.OWN_DICT === '0' ? null : await import('./dict/own.js')
if (OWN) for (const [w, n] of OWN.freqAdd()) if (!FREQ.has(w)) FREQ.set(w, n)
// Толинд байхгүй ч Википедиад 15+ удаа гарсан үгс (нэр, толинд орж амжаагүй хэлбэр)
const KNOWN = loadTsv('known')
if (OWN) for (const w of ['гадны', 'эрсдлийн', 'ажилчиддаа', 'банкнуудын', 'процессийн', 'махбодийн', 'богемийн', 'византийн', 'михаэль']) if (KNOWN.has(w)) FREQ.set(w, Math.max(FREQ.get(w) ?? 0, KNOWN.get(w))) // монгол бичгээс буцаахад түгээмэл хэлбэрийг сонгоно
// Вэб бичвэрт давтагддаг ч илт алдаатай хэлбэр: зөв гэж үзэхгүй
const KNOWN_TYPO = new Set('банкин ажилгаа ажилсан ажилдаг ажилдаггүй ноогдох нэрэнд оношлогоо субьект байгуулага дурьдатгал тэмдэгээр ургамалууд процес медал компъютер комьпютер компютер овъёос жинэхэн биенд стилиэр нэрнээс нэрний хүснэгтэнд дэлгэцэнд шашинг сонинг орчинг хуулинд хуулиндаа монго жижи аши лоик болс оронг хиех мүн тизм дасин бариж орчон ангила думд ацил цахи мапай байгуула өзгөн хүчинг шинжлэ боломтой хүмүү хүртэ тамирчи болтон машсн шинэн зура үнэнг оролсон сэдэ нейт үнб абшиг номтын шинжэлгээ нунц бареа тависан боаж тоонын тэнцээний мүнь бүртэгдсэн яридаг зөвлөлгөө зөвлөлгөөн дэвсэрт хэрэгслэл тоглолтон тэргүүнэй сургуулии номон явдлы соронзын таниж дууриан үргэлжүүлэн үргэлжүүлж экспор чөлгөөний чөлгөөг тэдээс цугуулж тэлэ эрдэмтийн тэйдээ одвогийн хийнд тухн суугчын нуудыг шөвгөрө үлэй хойхно хуулии өргөжинө заса өнөөдө клу баатууд нэвтр хувии нилээд нилээн шижээ'.split(' '))
const FREQ_W = +(process.env.FREQ_W ?? 0.15)

// Бодит үгтэй давхцсан алдаа (хол→хоол, бух→бүх): вэб текстийн хөрш үгийн тоогоор шийднэ
// data/context.tsv: P a b (a-г b гэж андуурч бичдэг), U w n, L өмнөх w n, R w дараах n
const PAIRS = new Map(), CTX = new Map()
{
  eachRow('context', (k, a, b, n) => {
    if (k === 'P') PAIRS.has(a) ? PAIRS.get(a).push(b) : PAIRS.set(a, [b])
    else if (k === 'U') CTX.set('U ' + a, b)
    else CTX.set(k + ' ' + a + ' ' + b, n)
  })
}
// data/latctx.tsv: латинаар ижил бичигддэг үгсийн (дуу/дүү, зуун/зүүн) хөрш үгийн тоо (мэдээ + Википедиа)
const LATCTX = new Map()
{
  eachRow('latctx', (k, a, b, n) => {
    if (k === 'U') LATCTX.set('U ' + a, b)
    else LATCTX.set(k + ' ' + a + ' ' + b, n)
  })
}
// log P(c) + log P(p|c) + log P(n|c): аль хувилбар энэ хөршид илүү таарах вэ
function latCtxScore(c, p, n) {
  const u = LATCTX.get('U ' + c)
  if (!u) return null
  const l = LATCTX.get('L ' + p + ' ' + c) ?? 0, r = LATCTX.get('R ' + c + ' ' + n) ?? 0
  return { s: Math.log(u) + Math.log((l + 0.2) / u) + Math.log((r + 0.2) / u), e: l + r }
}
const CTX_RARE = +(process.env.CTX_RARE ?? 50), CTX_T_RARE = +(process.env.CTX_T_RARE ?? 3)
const CTX_T = +(process.env.CTX_T ?? 30), CTX_E = +(process.env.CTX_E ?? 20), CTX_S = +(process.env.CTX_S ?? 1.5) // тоологдоогүй (<3) хөршийн тоо
let FREQ_TOTAL = 0
// Хоёр хувилбар хоёулаа түгээмэл, контекст нь ялгаж чаддаггүй: ба/бай, үнэ/үнээ, уг/үг
const CTX_SKIP = new Set(['ба', 'үнэ', 'сар', 'уг', 'дан', 'өрийн', 'өртэй', 'өр', 'ажилла', 'тор', 'бол', 'эс', 'бараг', 'нэгдсэн', 'дэд', 'тод', 'га', 'дугаар', 'гар', 'зан', 'ор', 'тул', 'эр', 'үлдэх', 'барилдан'])
// Хөрш үгстэй (p, n) хэр зохицох оноо: contextAlt-тай ижил томьёо
function ctxScore(x, p, n) {
  if (!FREQ_TOTAL) for (const v of FREQ.values()) FREQ_TOTAL += v
  const pr = (c) => (c === '<s>' || c === '</s>' ? 0.06 : (FREQ.get(c) ?? 0) / FREQ_TOTAL)
  const u = CTX.get('U ' + x) ?? 0
  const l = CTX.get('L ' + p + ' ' + x), r = CTX.get('R ' + x + ' ' + n)
  return { s: Math.log(l ?? Math.max(CTX_S, u * pr(p))) + Math.log(r ?? Math.max(CTX_S, u * pr(n))) - Math.log(u + 1), e: (l ?? 0) + (r ?? 0) }
}
// Хөрш үг тохиолдлоос хэд дахин олон гардаг вэ (log): "хийж байна" эерэг, статистикгүй бол 0
function ctxPmi(x, p, n) {
  const u = CTX.get('U ' + x)
  if (!u) return 0
  if (!FREQ_TOTAL) for (const v of FREQ.values()) FREQ_TOTAL += v
  const pr = (c) => (c === '<s>' || c === '</s>' ? 0.06 : (FREQ.get(c) ?? 0) / FREQ_TOTAL)
  const one = (c, a) => (c ? Math.max(-3, Math.min(4, Math.log(c / Math.max(CTX_S, u * a)))) : 0)
  return one(CTX.get('L ' + p + ' ' + x), pr(p)) + one(CTX.get('R ' + x + ' ' + n), pr(n))
}
// data/gram.tsv (scripts/build-gram.mjs, Википедиа): W түгээмэл үг, S төгсгөл, B хоёр ангийн холбоос.
// Анги нь түгээмэл үг өөрөө, бусад нь төгсгөлөөрөө: "-ыг" → "-сан", "-ж" → "байна"
let GRAM = null
const GRAM_OPEN = 0.3 // цэг тавиагүй төгсгөл: өгүүлбэр дууссан эсэх нь тодорхойгүй
function loadGram() {
  GRAM = { w: new Set(), s: new Set(), b: new Map() }
  for (const l of readData('gram').split('\n')) {
    const f = l.split('\t')
    if (f[0] === 'W') GRAM.w = new Set(f[1].split(' '))
    else if (f[0] === 'S') GRAM.s = new Set(f[1].split(' '))
    else if (f[0] === 'B') for (const g of f[2].split('|')) {
      const [v, ...bs] = g.split(' ')
      for (const b of bs) GRAM.b.set(f[1] + '\t' + b, Math.max(-3, Math.min(4, v / 10)))
    }
  }
}
function gramClass(w) {
  if (w === '0' || w === ',' || w[0] === '<' || GRAM.w.has(w)) return w
  const x = w.replace(/[эоө]/g, 'а').replace(/ү/g, 'у')
  return GRAM.s.has('~' + x.slice(-3)) ? '~' + x.slice(-3) : GRAM.s.has('~' + x.slice(-2)) ? '~' + x.slice(-2) : '~'
}
function gramScore(p, x, n) {
  if (!GRAM) loadGram()
  const c = gramClass(x)
  const end = n === '?' ? GRAM_OPEN : 1
  return (GRAM.b.get(gramClass(p) + '\t' + c) ?? 0) + end * (GRAM.b.get(c + '\t' + (n === '?' ? '</s>' : gramClass(n))) ?? 0)
}
// Зөв үг ч өгүүлбэртээ таарахгүй бол (ирч байна → орч байсан, хүүн амь → хүн амь) ердийн алдааны хувилбараас сонгоно
// Өөрөө түгээмэл хэрэглэгддэг, хөршөөр нь ялгахад найдваргүй үгс
const GRAM_SKIP = new Set('будлаа гоц лайгаа сахрын сахрыг хараанд сэргэх сэргэхийг хилээр гаарсан гойд дүүгээр саар тараа тарна торох торх тулах хахуул хаях хорих хүлэх хээв хоосолсон үлээсэн үлдээж эрдэмтэнд өдөөр асаан багасга болго эмчлүүл орхи шоуд хохироогч уранхай зууд урь асны суналаа устах эрж эдлэв мэдэг нийлэг зуурсан тарга үер уурхай дамжуулал зарам холбоон харилаа зов ууж дэрээ алан ахин учир орой бөмбөгөр ван шарз сорил хөөргөгч буруулсан хаанаа торийн булгийн хаанд иргэн эргэн багийн зорчиж зорчсон ногоо гараагүй хураа ир өгөөч зун онцлох давуу угаан чинь хав шаар алба ханасан ажилт богд урдын дээвэр бус зурах хэрэх цэгийн төөрөх гоолоо дүүгийн эдгээрийн багтааж хучин барийн хувин эцэх нум хирээр ханыг торд сөөг бөөмт анг татмын ирэг зөргийг хамаарсан сурд хэмт армын багаа уухай тов алиныг онуудыг зурам чам үүр сураас усаар ордод нээгдсэн тарга эгэн богийн хуудсан олоход ноход тэргүүнээ үйлийг ур нэгэн эгэл дог дэрээ өвдөг ганддаг тис эдний арын эргийн чана уйг түүнийх гоол гоолын гоолоор ханы хан ханд хааны зуны боол боолын харь завь хун хуны торийн тор онго зуун уг чин ач ачийн инж тууль хөвч аж бай болон зааг урж барьсан зав тал тооны уул ор орд хуур бус нуур эс цоор шав бурхад өрөө дур зан тул эр даль сум хон бах дэд га угийн үнсэн үнс эхийг овор үлдэх заах нугас ажаа эх эд ур урд бараг барааг тарж тулалдан тээн хол цоог гүйцээд амаар үгээс барьжээ төрж барж оноо зуу багтаах үүсэн'.split(' '))
// data/pairs.bin.br (scripts/build-pairs.mjs): хоёр үг яг дараалж хэдэн удаа гарсан. Эрэмбэлсэн hash + тооны зэрэглэл
let PAIR_H = null, PAIR_N = null
export function pairHash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}
function loadPairs() {
  PAIR_H = new Uint32Array(0)
  const t = readPairs('./data/pairs.bin.br')
  if (t) [PAIR_H, PAIR_N] = t
}
// data/stems.bin.br: хөрш үгийн язгуур + үг (scripts/build-stem-pairs.mjs), утга нь санамсаргүйгээс хэд дахин олон таардаг
let STEM_H = null, STEM_N, NB2 = ['', ''] // NB2: нэг үг алгассан хөршүүд
export const nbStem = (w) => (w === '0' || w === ',' ? w : topicStem(w) || w)
export const slipNames = (w) => [...slipCands(w).keys()]
function stemScore(k, q, w) {
  if (!STEM_H) [STEM_H, STEM_N] = readPairs('./data/stems.bin.br') ?? [new Uint32Array(0)]
  if (!/^[а-яөүё0,]/.test(q ?? '')) return 0
  const i = findHash(STEM_H, pairHash(k + nbStem(q) + ' ' + w))
  return i < 0 ? 0 : STEM_N[i] / 2
}
function readPairs(name) {
  const f = new URL(name, import.meta.url)
  if (!fs.existsSync(f)) return null
  const b = zlib.brotliDecompressSync(fs.readFileSync(f)), n = b.readUInt32LE(0)
  const hs = new Uint32Array(n)
  let i = 4, h = 0
  for (let k = 0; k < n; k++) {
    let x = 0, m = 1
    while (b[i] > 127) { x += (b[i++] & 127) * m; m *= 128 }
    h += x + b[i++] * m
    hs[k] = h
  }
  return [hs, Uint8Array.from(b.subarray(i, i + n))]
}
function findHash(H, h) {
  let lo = 0, hi = H.length - 1
  while (lo <= hi) {
    const m = (lo + hi) >> 1, v = H[m]
    if (v === h) return m
    if (v < h) lo = m + 1; else hi = m - 1
  }
  return -1
}
function pairCount(key) {
  const i = findHash(PAIR_H, pairHash(key))
  return i < 0 ? 0 : 2 ** (PAIR_N[i] / 2)
}
const PAIR_K = 0.5, PAIR_TOTAL = 8e6
function pairScore(x, p, n) {
  if (!PAIR_H) loadPairs()
  const u = pairCount(x)
  const one = (a, b, o) => {
    const c = o === '?' ? 0 : pairCount(o)
    return c ? Math.log((pairCount(a + ' ' + b) + PAIR_K) / ((u * c) / PAIR_TOTAL + PAIR_K)) : 0
  }
  return one(p, x, p) + one(x, n, n)
}
export const confusable = (w) => [...gramAlts(w).keys()]
const VSWAP = { э: 'и', и: 'э', у: 'о', о: 'у', ү: 'ө', ө: 'ү' } // эрсэн → ирсэн, унд → онд, түр → төр
const gramAltCache = new Map()
// FREQ-д байж болох мөр мөн эсэхийг мөр үүсгэхгүйгээр шалгах шүүлтүүр (Bloom): олон мянган хувилбарын ихэнхийг шууд хаяна
const HB = 16777619, HPOW = new Int32Array(64)
HPOW[0] = 1
for (let i = 1; i < 64; i++) HPOW[i] = Math.imul(HPOW[i - 1], HB)
let BLOOM = null
const bloomAt = (h) => { h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 10 } // 22 бит
function strHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, HB) + s.charCodeAt(i)) | 0; return h }
function loadBloom() {
  BLOOM = new Uint8Array(1 << 19)
  for (const w of FREQ.keys()) { const k = bloomAt(strHash(w)); BLOOM[k >> 3] |= 1 << (k & 7) }
}
// w-гийн i байрлалд m үсэг хасаад c-г (0 бол юу ч биш) оруулсан мөр FREQ-д байж болох уу. P: угтварын hash
function prefHash(w) { const P = new Int32Array(w.length + 1); for (let i = 0; i < w.length; i++) P[i + 1] = (Math.imul(P[i], HB) + w.charCodeAt(i)) | 0; return P }
function mayHave(P, n, i, m, c) {
  if (n > 60) return true
  let h = P[i]
  if (c) h = (Math.imul(h, HB) + c) | 0
  const r = n - i - m
  h = (Math.imul(h, HPOW[r]) + P[n] - Math.imul(P[i + m], HPOW[r])) | 0
  const k = bloomAt(h)
  return (BLOOM[k >> 3] >> (k & 7)) & 1
}
// cheapEdits-ийн адил дараалал, зөвхөн FREQ-д байгаа үгс
function cheapKnown(w, add) {
  if (!BLOOM) loadBloom()
  const P = prefHash(w), n = w.length
  const go = (i, m, c) => { if (mayHave(P, n, i, m, c ? c.charCodeAt(0) : 0)) { const x = w.slice(0, i) + (c || '') + w.slice(i + m); if (x !== w && FREQ.has(x)) add(x) } }
  for (let i = 0; i <= n; i++) {
    if (i < n) {
      const c = w[i]
      if (VOWELS.has(c) || c === 'ь' || c === 'й' || c === w[i - 1] || c === w[i + 1]) go(i, 1, '')
      for (const d of CONF[c] ?? []) go(i, 1, d)
      go(i, 0, c)
    }
    for (const c of CHEAP_INS) go(i, 0, c)
  }
}
function gramAlts(w) {
  let o = gramAltCache.get(w)
  if (o) return o
  o = new Map()
  const add = (x, k) => { if (x !== w && !o.has(x) && (FREQ.get(x) ?? 0) >= 20 && spell(x)) o.set(x, k) }
  for (let i = 1; i < w.length; i++) {
    if ('аэоөуү'.includes(w[i])) {
      if (w[i + 1] === w[i]) add(w.slice(0, i) + w.slice(i + 1), i + 2 < w.length ? 'v' : 'V') // V: төгсгөлийн -аа/-оо нь өөрт хамаатах зөв хэлбэр (бодлогоо)
      else if (w[i - 1] !== w[i]) add(w.slice(0, i) + w[i] + w.slice(i), 'v')
    }
    if (w[i] === 'ь') add(w.slice(0, i) + w.slice(i + 1), 'ь')
    else if (!'аэиоөуүыйьеёюя'.includes(w[i])) add(w.slice(0, i + 1) + 'ь' + w.slice(i + 1), 'ь')
  }
  if (/[жч]$/.test(w)) add(w.slice(0, -1) + (w.endsWith('ж') ? 'ч' : 'ж'), 'ж')
  if (/[оу]/.test(w)) for (const x of [w.replace(/о/g, 'ө').replace(/у/g, 'ү'), w.replace(/у/g, 'ү'), w.replace(/о/g, 'ө')]) add(x, 'ө')
  if (w.length >= 3) for (const x of consonantSwaps(w)) add(x, /[дт]$/.test(w) && x.slice(0, -1) === w.slice(0, -1) ? 'т' : 'г') // -д/-т төгсгөл хоёулаа зөв нөхцөл
  if (w.length >= 3) for (let i = 0; i < w.length; i++) if (VSWAP[w[i]] && w[i + 1] !== w[i] && w[i - 1] !== w[i]) for (const c of VSWAP[w[i]]) add(w.slice(0, i) + c + w.slice(i + 1), 'э')
  if (!BLOOM) loadBloom()
  const P = prefHash(w), n = w.length
  if (w.length >= 2) for (let i = 0; i <= w.length; i++) for (const c of 'бвгджзлмнрстхцчшй') {
    if (!mayHave(P, n, i, 0, c.charCodeAt(0))) continue
    const x = w.slice(0, i) + c + w.slice(i)
    add(x, c === 'с' && /[^с]с[аэоө]н$/.test(x) && /[аэоө]н$/.test(w) ? 'с' : i && w.length > 2 ? 'д' : 'н') // ас → нас, од → онд; с: аван, байгуулагдан зөв нөхцөл
  }
  if (w.length >= 3) {
    for (let i = 1; i <= w.length; i++) for (const c of 'аэиоөуүый') if (c !== w[i] && c !== w[i - 1] && mayHave(P, n, i, 0, c.charCodeAt(0))) add(w.slice(0, i) + c + w.slice(i), i === w.length ? 'ы' : 'и') // байн → байна, оны → он; үнийг → үүнийг
    if (/[ыи]й?[гн]$/.test(w)) add(w.slice(0, -1) + (w.endsWith('г') ? 'н' : 'г'), 'й') // аймгийг ↔ аймгийн
    for (let i = 0; i < w.length; i++) if (w[i] === 'с' || w[i] === 'ш') add(w.slice(0, i) + (w[i] === 'с' ? 'ш' : 'с') + w.slice(i + 1), 'ш')
  }
  if (gramAltCache.size > 40000) gramAltCache.clear()
  gramAltCache.set(w, o)
  return o
}
// Жинг зөв ба санаатай алдаатай болгосон өгүүлбэр дээр логистик регрессээр тааруулсан (зөв үгийг 60 дахин хүндээр тооцсон).
// GA_K: алдааны төрөл, GA_POS: дутуу үсгийн байр (F төгсгөл, f эхлэл, P төгсгөлийн өмнө, M дунд)
const GA_W = [0.37, 0.74, 0.353, 0.146, 0.701, -0.176, 0.904, 1.366, -0.645, -1.32, -0.028, 0.6, -0.495, -0.741, 0.505, -0.387, 0.242, 0.334, 0.161, 0.162]
const GA_K = { v: -0.07, ь: -0.38, ж: -0.17, ө: 0.72, д: -0.43, г: -0.17, т: -1.36, э: 0.0, н: -0.12, V: -0.04, с: -0.72, ы: -0.63, и: -0.45, й: -0.89, ш: -1.48 }
const GA_POS = { F: 0.38, f: -5.49, P: 0.19, M: 0.35 }
const GA_B = -3.2 - 0.6
// Хүмүүсийн их гаргадаг алдаанд илүү итгэнэ; аймгийг/аймгийн, бодлого/бодлогоо, аван/авсан хоёулаа зөв нөхцөл тул болгоомжтой
const GA_X = 1.8
const GA_ADD = { ь: GA_X, ж: GA_X, ө: GA_X, v: GA_X / 2, й: -0.7, V: -0.7, с: -0.7 }
function gaFeats(x, p, n, cp, cn) {
  const u = pairCount(x), a = cp ? pairCount(p + ' ' + x) : 0, b = cn ? pairCount(x + ' ' + n) : 0
  const c = gramClass(x), clip = (v, m) => Math.max(-m, Math.min(m, v))
  const gr = n === '?' ? GRAM_OPEN * (GRAM.b.get(c + '\t</s>') ?? 0) : GRAM.b.get(c + '\t' + gramClass(n)) ?? 0
  return [clip(GRAM.b.get(gramClass(p) + '\t' + c) ?? 0, 4), clip(gr, 4),
    cp ? clip(Math.log((a + PAIR_K) / ((u * cp) / PAIR_TOTAL + PAIR_K)), 6) : 0, cn ? clip(Math.log((b + PAIR_K) / ((u * cn) / PAIR_TOTAL + PAIR_K)), 6) : 0,
    Math.log((FREQ.get(x) ?? 0) + 1), a, b]
}
// Захирах хэлбэр (оруул, болго, нураг) өгүүлбэрийн дунд, дараа нь өөр үгтэй бараг гардаггүй: оруул байна → оруулж байна
const MID_IMP = 2, impCache = new Map()
function isImp(w) {
  let r = impCache.get(w)
  if (r === undefined) {
    const f = (x) => FREQ.get(x) ?? 0, own = f(w)
    if (/^төлөг$|д[аэоө]г$/.test(w)) r = false
    else if (/[аэоө]г$/.test(w)) r = f(w.slice(0, -1) + 'х') >= 20 && f(w.slice(0, -1) + 'х') > own * 20
    else {
      const h = /[аяу]/.test(w) ? 'а' : /[оё]/.test(w) ? 'о' : /ө/.test(w) ? 'ө' : 'э', inf = /[аэоөийь]$/.test(w) ? w.replace(/ь$/, 'и') + 'х' : w + h + 'х'
      r = w.length > 2 && f(inf) >= 50 && f(inf) > own && !['ын', 'ийн', 'ыг', 'ийг', 'тай', 'тэй', 'той', 'н', 'г'].some((x) => f(w + x) >= 5)
    }
    impCache.set(w, r)
  }
  return r
}
// data/pick.bin.br (scripts/build-pick.mjs): андуурагддаг хос үг бүрийг өгүүлбэрийн ±7 үгээр ялгах загвар
let PICK = null
export { gramAlts, FREQ }
export const pickSents = (l) => l.toLowerCase().split(/[.!?;:()"«»“”]+/).map((s) => (s.match(/[а-яөүё]+|\d+|,/g) ?? []).map((w) => (/^\d/.test(w) ? '0' : w)))
export function pickFeats(T, i) {
  const p = T[i - 1], n = T[i + 1], p2 = T[i - 2], n2 = T[i + 2]
  const end = (w, k) => (!w ? '^' : w === '0' || w === ',' ? w : '~' + w.replace(/[эоө]/g, 'а').replace(/ү/g, 'у').slice(-k)), st = (w) => (w && w !== ',' && w !== '0' ? topicStem(w) : '')
  const o = ['p' + (p ?? '^'), 'n' + (n ?? '$'), 'P' + end(p, 3), 'N' + end(n, 3), 'Q' + end(p, 2), 'M' + end(n, 2), 'r' + (p2 ?? '^'), 'm' + (n2 ?? '$'), 'R' + end(p2, 3), 'O' + end(n2, 3), 'B' + end(p, 2) + end(n, 2)]
  if (st(n)) o.push('k' + st(n))
  if (st(p)) o.push('j' + st(p))
  const t = new Set()
  for (let j = Math.max(0, i - 7); j < Math.min(T.length, i + 8); j++) if (j !== i && st(T[j])) t.add('t' + st(T[j]))
  return [...o, ...t]
}
// Нэг үсэг солигдож өөр зөв үг болсон байж болох түгээмэл үгс (тоол → хоол, зайн → сайн): хөрш товч бол 3, бусад нь 30 дахин түгээмэл
const subCache = new Map()
// Түгээмэл (≥100) үгсийн индекс: нэг байрлалын үсэг нь ялгаатай үгсийг 33 үсгээр туршихгүйгээр шууд олно
let WILD = null
function wildcard(w, i) {
  if (!WILD) {
    WILD = new Map()
    const AB = 'абвгдеёжзийклмнопөрстуүфхцчшыьэюя', L = [...FREQ].filter(([x, v]) => v >= 100 && x.length >= 3 && x.length <= 12).map((e) => e[0])
    for (const x of L) for (let j = 0; j < x.length; j++) if (AB.includes(x[j])) { const k = wildKey(x, j), o = WILD.get(k); if (o === undefined) WILD.set(k, x); else if (typeof o === 'string') WILD.set(k, [o, x]); else o.push(x) }
    for (const [k, o] of WILD) if (typeof o !== 'string') o.sort((a, b) => { let j = 0; while (a[j] === b[j]) j++; return AB.indexOf(a[j]) - AB.indexOf(b[j]) })
  }
  const o = WILD.get(wildKey(w, i))
  return o === undefined ? [] : typeof o === 'string' ? [o] : o
}
// мөр залгахгүй тоон түлхүүр; давхцвал subAlts-д дахин шалгана
function wildKey(w, i) {
  let h = 17 + w.length * 31 + i
  for (let j = 0; j < w.length; j++) h = Math.imul(h ^ (j === i ? 1 : w.charCodeAt(j)), 16777619)
  return h
}
export function subAlts(w) {
  let o = subCache.get(w)
  if (o) return o
  o = []
  const f = FREQ.get(w) ?? 0, g = gramAlts(w)
  if (w.length >= 3 && w.length <= 12) for (let i = 0; i < w.length; i++) for (const x of wildcard(w, i)) {
    const v = FREQ.get(x)
    if (x !== w && x.length === w.length && x.slice(0, i) === w.slice(0, i) && x.slice(i + 1) === w.slice(i + 1) && v >= f * (KEY_NEAR.has(w[i] + x[i]) ? 3 : 30) && !g.has(x) && spell(x)) o.push(x)
  }
  if (subCache.size > 20000) subCache.clear()
  subCache.set(w, o)
  return o
}
const KEY_NEAR = new Set()
;['фцужэнгшүзкъ', 'йыбөахролдп', 'ячёсмитьвю'].forEach((r, y, R) => [...r].forEach((c, x) => { for (const [dy, dx] of [[0, 1], [1, 0], [1, -1]]) { const d = R[y + dy]?.[x + dx]; if (d) KEY_NEAR.add(c + d).add(d + c) } }))
function loadPick() {
  PICK = { w: new Map(), f: new Map() }
  const f = new URL('./data/pick.bin.br', import.meta.url)
  if (!fs.existsSync(f)) return
  const b = zlib.brotliDecompressSync(fs.readFileSync(f)), [nt, nh, nw, nl] = [0, 4, 8, 12].map((i) => b.readUInt32LE(i))
  const [ps, fs_] = b.toString('utf8', 16, 16 + nt).split('\t'), hd = b.subarray(16 + nt, 16 + nt + nh), wt = b.subarray(16 + nt + nh, 16 + nt + nh + nw), lo = b.subarray(b.length - nl)
  fs_.split('\n').forEach((x, i) => PICK.f.set(x, i))
  const ix = new Uint16Array(nw)
  let i = 0, at = 0
  ps.split('\n').forEach((l, k) => {
    const [a, x] = l.split(' '), len = hd[k * 5] | (hd[k * 5 + 1] << 8), to = at + len
    const m = { at, to, b: (hd[k * 5 + 2] - 128) / 8 }
    for (let q = 0; at < to; at++) { let v = 0, h = 0; while (lo[i] > 127) { v |= (lo[i++] & 127) << h; h += 7 } q += v | (lo[i++] << h); ix[at] = q }
    for (const [u, v, s, d] of [[a, x, 1, hd[k * 5 + 3]], [x, a, -1, hd[k * 5 + 4]]]) { if (!PICK.w.has(u)) PICK.w.set(u, []); PICK.w.get(u).push({ x: v, s, d: d / 16, m }) }
  })
  PICK.i = ix; PICK.v = wt
}
// аймгийг ↔ аймгийн: нэг загвар бүх үгэнд ('-г', '-н')
export const caseSwap = (w) => (w.length >= 5 && /[а-яөүё]{2}(?:ы|ий)[гн]$/.test(w) && !/^(?:харин|хэдийн|өөрийн|дахин|үүн|түүн|хэн|миний|чиний)/.test(w) && !/үеийн$/.test(w) ? w.slice(0, -1) + (w.endsWith('г') ? 'н' : 'г') : null)
// Өгүүлбэрт w-гийн оронд хувилбар бүр хэр илүү таарах оноо (эерэг: солих нь дээр)
function pickScores(w, text, start, end) {
  if (!PICK) loadPick()
  const tw = caseSwap(w), c = [...(PICK.w.get(w) ?? []), ...(tw && (FREQ.get(tw) ?? 0) >= 5 ? (PICK.w.get(w.endsWith('г') ? '-г' : '-н') ?? []).map((m) => ({ ...m, x: tw })) : [])]
  if (!c.length) return null
  const BR = /[.!?;:()"«»“”\n]+/, L = pickSents(text.slice(Math.max(0, start - 160), start).split(BR).pop())[0], R = pickSents(text.slice(end, end + 160).split(BR)[0])[0]
  if (L.length + R.length < 2) return null
  const o = new Map(), F = PICK.m ??= new Uint8Array(65536), on = []
  for (const f of pickFeats([...L, w, ...R], L.length)) { const i = PICK.f.get(f); if (i !== undefined) { F[i] = 1; on.push(i) } }
  for (const { x, s, d, m } of c) {
    let z = m.b
    for (let j = m.at; j < m.to; j++) if (F[PICK.i[j]]) z += (PICK.v[j] - 128) / 8
    o.set(x, z * s - d)
  }
  for (const i of on) F[i] = 0
  return o
}
const PK_A = 0.5, PK_C = 4
// Дангаараа шийдэх босго: дүйсэн үсэг найдвартай, дутуу/илүү үсэг (олон, олонх) хоёулаа зөв нөхцөл байх нь элбэг
const PK_T = 3, PK_D = 6, PK_H = 7, PK_J = 4, PK_V = 6.5, PK_S = 7
const RT_F = 60, RT_R = 100, RT_C = 12, RT_Z = 1, RT_I = 10, RT_L = 4, RT_M = 8
// гар- ↔ хар-: юмыг хардаг, юмнаас гардаг. Жинхэнэ бичвэрт «-ийг гар-» 18, «-ийг хар-» 855 удаа тааралдсан
const GH_V = /^([гх])(ар(?:аад|сан|на|лаа|ав|ах|ч|даг|саар|чээ|аарай|саны|санд|мааргүй|маар|ахгүй|аагүй|дагүй|вал|ахад|чихсан|чихлаа))$/
const GAR_P = new Set('ургац нар шийдвэр худалдаанд төрөн тэтгэвэрт тэтгэвэртээ дэлгэцнээ эрхэнд хэвлэгдэн нэрд урган бослого өөрчлөлт тохиолдол орхин хувьсгал зугтан дүрвэн дэвшил зардал осол замд үүдэн ахиц тодрон тууралт гадагш аялалд маргаан оргилд түймэр хүндрэл дайран тойрон замдаа гэмтэл аянд халдлага цус'.split(' '))
const GAR_FROM = /^(?:гэр|сургууль|сургуул|ажл|ажил|хот|эмнэлг|байр|хаалг|машин|анги|улс|шорон|оффис|дэлгүүр|хашаа|зах|хил|орц|усан|өрөөн|өрөө|нутг|цэрг|тоглолт|хурл|автобус|онгоц|галт)[аэоөи]?н?[гн]?(?:аас|ээс|оос|өөс)(?:аа|ээ|оо|өө)?$/
function garHar(w, p) {
  const m = w.match(GH_V)
  if (!m || !p) return null
  if (m[1] === 'г') return /.{3}(?:ыг|ийг)$/.test(p) && !/^(?:түүн|тэдн|тан|бидн|хэн|үүн)/.test(p) && spell(p) ? 'х' + m[2] : null // түүнийг гарах үед
  return GAR_P.has(p) || (GAR_FROM.test(p) && !/^(?:вал|ахад)$/.test(m[2].slice(2))) ? 'г' + m[2] : null
}
function gramAlt(w, p, n, pick, p2) {
  const gh = garHar(w, p2 && /^(?:сайн|их|маш|муу|сайхан|арай|одоо|хурдан|чимээгүй|эрт|дөнгөж)$/.test(p) ? p2 : p) // ургац сайн харсан
  if (gh) return gh
  if (p === 'таслан' && /^зогсо[хж]/.test(w)) return w.replace('зогсо', 'зогсоо') // таслан зогсох → зогсоох

  if (n === '</s>' && w.length > 3 && /(?:[аоуүэө][яеё]|ъ[яё]|ье|[аэоө]{2}р[аэоө]й)$/.test(w) && spell(w)) return null // Хамт сууя. Биеэ сайн даагаарай.
  if (!PAIR_H) loadPairs()
  const c = gramAlt0(w, p, n, pick)
  if (c) return c
  if (RARE_OK.test(w) || SL_OK.test(w)) return slip(w, p, n, pick, SL_H)
  if (/^(?:бий|руу|зорчоогүй|дур)$/.test(w) || /^(?:чухалд үз|хад(?:а|уул))/.test(w + ' ' + n)) return c // чухалд үзэх
  let b = null, bs = 0
  for (const [x, z0] of pick ?? []) {
    if (z0 <= PK_T) continue
    const k = gramAlts(w).get(x) ?? '-', r = gramAlts(x).get(w)
    if (k === 'й' && w.endsWith('н')) continue // газрын хэрэгжүүлж байгаа: өгүүлэгдэхүүн нь -ын авдаг
    if (k === 'д' && w === 'байна') continue
    // хоёулаа зөв хэлбэр байх нь элбэг хос (арга/аргаа, зогсох/зогсоох), харь үгэнд маш итгэлтэй үед л
    const hard = k === 'V' || r === 'V' || LOAN.has(w) || voiceTwin(w, x) || (pairCount(p + ' ' + w) > 3 && pairCount(w + ' ' + n) > 3)
    const z = z0 - (k === '-' && !r ? Math.max(PK_S, hard ? PK_V : 0) : hard ? PK_V : k === 'й' ? PK_J : k === 'н' || r === 'н' ? PK_H : k === 'д' || k === '-' ? PK_D : PK_T)
    if (z > bs && spell(x)) { bs = z; b = x }
  }
  return b ?? rareTwin(w, p, n, pick) ?? slip(w, p, n, pick)
}
// Дүрмээр боломжтой ч хүн бараг бичдэггүй хэлбэр (сайрхан, хийссэн, өнөдөөр) нэг үсгээр зөрөх түгээмэл үгийн алдаа юу?
// Нэр дэвшигч бүрийг давтамж, язгуур, хөршөөр нь логистик регрессээр үнэлнэ (scripts/build-slip.mjs)
const SL_F = 60, SL_T = 1.5, SL_KIND = ['near', 'far', 'dup', 'del', 'swap', 'v', 'ь', 'ж', 'ө', 'г', 'т', 'э', 'н', 'д', 'с', 'и', 'ы', 'й', 'ш', 'V']
const SL_W = [-2.324, -0.997, 2.487, 0.845, -0.041, 0.566, 0.215, 0.182, 0.252, -1.699, 0.02, 0.193, 0.302, 0.482, 0.372, 0.459, -0.208, 0.057, 0.03, -0.35, -1.54, 0.941, 0.332, -1.194, -0.016, 0.115, 0.046, -0.381, 0.017, 0.011, 0.049, -0.016, 0.405, -0.663, 1.394, 0.174, 0.189, -1.533, 0.041, -2.295, 0.287, 0.302, -0.564, -0.729, -1.797, -0.361, -0.696, -1.418, 0.361, 0.107, 0.011, 0.398, 0.272, 1.354, -1.892, -0.861]
export const slipTrace = { f: null, g: null, r: null }
// Түгээмэл үг өөр түгээмэл үг болсон уу (бага → баг, олон → олно): ижил онцлог, өөр жин
const CM_R = 0.1, CM_T = +(process.env.CM_T ?? 3.9)
// data/slipnet.json.br: нэг далд давхаргатай жижиг сүлжээ (scripts/build-slip.mjs COMMON=1 → scripts/fit-net.mjs)
let NET
function loadNet() {
  const f = new URL('./data/slipnet.json.br', import.meta.url)
  const rd = (f) => { const o = fs.existsSync(f) ? JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(f))) : null; if (o) for (const k of ['mu', 'sd', 'W']) o[k] = Float64Array.from(o[k]); return o }
  NET = rd(f); RNET = rd(new URL('./data/rarenet.json.br', import.meta.url))
}
function netScore(q, net = NET) {
  const { m, H, mu, sd, W } = net, F = (net.x ??= new Float64Array(m)), oB = m * H, oV = oB + H, oS = oV + H
  let z = W[oS + m]
  for (let j = 0; j < m; j++) { const v = (q[j] - mu[j]) / sd[j]; F[j] = v > 6 ? 6 : v < -6 ? -6 : v; z += W[oS + j] * F[j] }
  for (let h = 0; h < H; h++) { let v = W[oB + h]; const o = h * m; for (let j = 0; j < m; j++) v += W[o + j] * F[j]; if (v > 0) z += v * W[oV + h] }
  return z
}
const slipCache = new Map()
function slipCands(w) {
  let o = slipCache.get(w)
  if (o) return o
  o = new Map()
  const f0 = FREQ.get(w) ?? 0, min = f0 > SL_F ? Math.max(100, f0 * CM_R) : Math.max(50, f0 * 10)
  const add = (x, k) => { if (x !== w && !o.has(x) && (FREQ.get(x) ?? 0) >= min && spell(x)) o.set(x, k) }
  for (const [x, k] of gramAlts(w)) add(x, k)
  for (const x of subAlts(w)) { const i = [...w].findIndex((c, j) => c !== x[j]); add(x, KEY_NEAR.has(w[i] + x[i]) ? 'near' : 'far') }
  for (let i = 0; i < w.length; i++) {
    add(w.slice(0, i) + w.slice(i + 1), w[i] === w[i - 1] || w[i] === w[i + 1] ? 'dup' : 'del')
    if (i) add(w.slice(0, i - 1) + w[i] + w[i - 1] + w.slice(i + 1), 'swap')
  }
  for (const c of 'аэоөуүияеё') add(c + w, 'и') // асуудал → суудал, удаа → даа: эхний эгшиг унасан
  for (let i = 0; i <= w.length; i++) for (const c of 'кпфяеё') add(w.slice(0, i) + c + w.slice(i), 'д')
  if (slipCache.size > 20000) slipCache.clear()
  slipCache.set(w, o)
  return o
}
// Ховор үг (уухилж, очуулбал) болчихсон алдаанд: нэг үсгийн бүх хувилбар, зөв үг нь өөрөө ховор байж болно (уучилж 48)
const rareCache = new Map(), RC_MIN = 5, RC_R = 4, WC = process.env.WC !== '0', WC_R = +(process.env.WC_R ?? 0.05)
function rareCands(w) {
  let o = rareCache.get(w)
  if (o) return o
  o = new Map()
  const f0 = FREQ.get(w) ?? 0, min = f0 > SL_F ? Math.max(50, f0 * WC_R) : Math.max(RC_MIN, f0 * RC_R), n = w.length, AB = 'абвгдеёжзийклмнопөрстуүфхцчшыьэюя', G = gramAlts(w)
  const add = (x, k) => { if (x !== w && !o.has(x) && (FREQ.get(x) ?? 0) >= min && spell(x)) o.set(x, k) }
  for (const [x, k] of G) add(x, k)
  const P = prefHash(w)
  for (let i = 0; i <= n; i++) {
    if (i < n) {
      if (mayHave(P, n, i, 1, 0)) add(w.slice(0, i) + w.slice(i + 1), w[i] === w[i - 1] || w[i] === w[i + 1] ? 'dup' : 'del')
      if (i) add(w.slice(0, i - 1) + w[i] + w[i - 1] + w.slice(i + 1), 'swap')
    }
    for (const c of AB) {
      const q = c.charCodeAt(0)
      if (i < n && c !== w[i] && mayHave(P, n, i, 1, q)) add(w.slice(0, i) + c + w.slice(i + 1), KEY_NEAR.has(w[i] + c) ? 'near' : 'far')
      if (mayHave(P, n, i, 0, q)) add(w.slice(0, i) + c + w.slice(i), VOWELS.has(c) ? (i === n ? 'ы' : 'и') : i ? 'д' : 'н')
    }
  }
  if (rareCache.size > 20000) rareCache.clear()
  rareCache.set(w, o)
  return o
}
const RN_T = +(process.env.RN_T ?? 3.2), RN_H = +(process.env.RN_H ?? 4)
let RNET
function rareSlip(w, p, n, pick, hard) {
  const c = rareCands(w)
  if (!c.size) return null
  if (slipTrace.r) { slipTrace.r(w, [...c].map(([x, k]) => [x, commonFeats(w, x, k, p, n, pick)])); return null }
  let b = null, bs = hard ? RN_H : RN_T
  for (const [x, k] of c) { const z = netScore(commonFeats(w, x, k, p, n, pick), RNET); if (z > bs && !slipForm(w, x, k)) { bs = z; b = x } }
  return b
}
// Үгийн эхлэл (хэдэн удаа тааралддаг) ба гурван үсгийн дараалал хэр элбэг вэ
let SL_PRE, SL_TRI
function loadSlip() {
  SL_PRE = new Map(); SL_TRI = new Map()
  for (const [w, f] of FREQ) {
    for (let i = 3; i <= Math.min(w.length, 7); i++) { const q = w.slice(0, i); SL_PRE.set(q, (SL_PRE.get(q) ?? 0) + f) }
    const t = '^' + w + '$', l = Math.log1p(f)
    for (let i = 0; i + 3 <= t.length; i++) { const q = t.slice(i, i + 3); SL_TRI.set(q, (SL_TRI.get(q) ?? 0) + l) }
  }
}
const triOf = (w) => { const t = '^' + w + '$'; let a = 99, b = 0; for (let i = 0; i + 3 <= t.length; i++) { const v = Math.log1p(SL_TRI.get(t.slice(i, i + 3)) ?? 0); b += v; if (v < a) a = v } return [a, b / (t.length - 2)] }
export function slipFeats(w, x, k, p, n, pick) {
  const lg = (v) => Math.log1p(v), f = FREQ.get(w) ?? 0, v = FREQ.get(x), P = /^[а-яөүё]/.test(p), N = /^[а-яөүё]/.test(n)
  const i = P ? pairCount(p + ' ' + x) : 0, j = N ? pairCount(x + ' ' + n) : 0, o = (P ? pairCount(p + ' ' + w) : 0) + (N ? pairCount(w + ' ' + n) : 0)
  const a = triOf(w), b = triOf(x), pre = (l) => lg(Math.max(0, (SL_PRE.get(w.slice(0, l)) ?? 0) - (x.startsWith(w.slice(0, l)) ? v : 0)))
  let st = 0; while (st < x.length && w[st] === x[st]) st++
  const lx = lemmaFreq(w), own = Math.max(0, ...[...lx.v].filter(([l]) => l !== x).map(([, q]) => q)), z = pick?.get(x), g = gaFeats(x, p, n, P ? pairCount(p) : 0, N ? pairCount(n) : 0), h = gaFeats(w, p, n, 0, 0)
  return [1, lg(f), f ? 0 : 1, lg(v), lg(own), own ? 0 : 1, lg(i), lg(j), i && j ? 1 : 0, lg(o), P ? 1 : 0, N ? 1 : 0, g[0] - h[0], g[1] - h[1], g[2], g[3], lg(w.length), w.length <= 4 ? 1 : 0,
    st ? 0 : 1, st >= Math.min(w.length, x.length) - 1 ? 1 : 0, lx.v.has(x) ? 1 : 0, z ?? 0, z === undefined ? 1 : 0, LOAN.has(w) ? 1 : 0, a[0], a[1], b[0], b[1], pre(3), pre(4), pre(5), pre(6), f && f <= 2 ? 1 : 0, voiceTwin(w, x) ? 1 : 0, x === caseSwap(w) ? 1 : 0, realInflection(w) ? 1 : 0, ...SL_KIND.map((q) => (q === k ? 1 : 0))]
}
// жинхэнэ ховор үгс: гэзэг, хүрз, сэлэх, илэх, самбар, гадар, эвлэх, халат, баавгай…
// хөршөөсөө үл хамааран зөв байдаг ховор үгс
const SL_NO = /^(?:зовоох|шүт|ижлийн|залгалт|алах|сурга|маргадаг|автономт|байг|хэв|цуг|дасгаж|боож|оргох|үхүүлэх|танигдан|авс|мэтгэдэг|будлаа|гоц|лайгаа|сахр[а-яөү]*|мордох|тос|судалтай|гажд[а-яөү]*|төөр(?:сөн|үүлсэн|өх)|зорчоогүй|үхүүл[а-яөү]*|нөөх|тэвд|түрх|гардах|найрлуул[а-яөү]*|хүндэр|эшлэлд|адалт|мана(?:х|ж|сан|даг)|түмтн.*|хадуун|тулаант|ойц.*|тамтай|осгон|үдсэн|хэлтн.*|алдарч|салаар|зарсны|соч(?:ин|иж|их|ив|сон)|туш(?:иж|их|сан)|зэл|байцааг?|шишээ|амтад|хүнийх|хаз(?:ах|аж|ахад|сан)|барсын|борго.*|хүлэх.*|ороон|хүдэн|дага|амьсгалан|арчин|адгуу|олс|дун|ээмэг.*|хөсг.*|тун(?:д|г|даа)|бэр(?:ийн|ийг|тэй|ээс|д|ээ|үүд)|дэл(?:ийг|тэй|ээ|нь)?|хөв|майд|давна|зангилан|ингээг|нөл|ололц.*|болио|тоногч|гатла.*|үд(?:лэх|эх|эхэд|ээд)|нөөж|иог.*|ухаанч|залхан|засвал|лайм.*|амтаар|бүт|эрэгтээ|бүүр.*|ойролцуул.*|ор(?:ом|мын|мыг)|өвр(?:ийн|ийг)|өврийг|тамхин|зайлан|аал(?:ь|ийг|тай)|хатга.*|тарснаас|улн(?:аас|ын)|шинжиллээ|тааснаас|өгсс.*|цайх.*|адлах|тамла.*|гам|шарвал|логт|цэгц.*|амуу.*|явцаа|хүргэд|тооч.*|урван|шуугина|багачуул.*|сугал.*|урла|дээлийн|мэндэл|чий|яаш|боосон|тарваг.*|түүхэд|асахаас)$/
const SL_OK = /^(?:гэзг|хүрз|ил(?:ж|эх|сэн)|сэл(?:ж|эх|сэн|дэг|э)|самбар|гад(?:ар|р)|ай[хсж]|отоод|умс|арва$|замт$|дагаа$|эвлэ|есөө$|халат|баавгай|босн|холбоо|алс|сөө[хжгс]|баз[нжах]|цорой|давна|аралт|ганг$|өрц|ингээг|ингэ|өрлөө|насаж|хивн|цараа|шатад$|хөнгөн|асг|чадамг|мээтэй|зэрэглэ|хуйл|урьд|шанд|урс|заал|лад|осго|нийг|сахар|сахр|хийсн|үдсэн|үдэж|алдарч|уулс|хэц|хяр|жив|хосы|хосу|тууль|туули|элд|дарла|эхлэлд|тайлаар|тараанг|гэсг|дэмбээ|цуваг|овон|гөлөр|зүсв|шилл|шилэх|хасг|сумт|мөрөг|эвээр|илээ|сараал|үлээ|ихс|мандл|христиан|цугийн|лус|жиш|суллаач|уушин|бодлогч|охинынх|тослогч|таримал|нарий|булг|тахь|тахи|хулан|шавах|чанах|уралц|үнсэ|орцн|мянгын|базс|тавим|оноот|муудс|нээхээ|эгүүл)/
// тавигдан ↔ тавигдсан, засгийнх ↔ засгийн, консулыг ↔ консулын: хоёулаа зөв хэлбэр
const slipForm = (w, x, k) => k === 'й' || x === caseSwap(w) || (/[ын]х$/.test(w) && w.slice(0, -1) === x) || (/[аэоөи]н$/.test(w) && x.startsWith(w.slice(0, -2)) && /(?:с[аэоө]н|х|ж|ч|в|н[аэоө])$/.test(x))
const SL_L = SL_T, SL_H = 5
function loneSlip(w, p, n, pick) {
  if (!PAIR_H) loadPairs()
  return slip(w, p, n, pick(), RARE_OK.test(w) || SL_OK.test(w) ? SL_H : SL_L)
}
// өгүүлбэр бүрд таарч болох богино, зөв үгс
const CM_OK = /^(?:будлаа|гоц|лайгаа|сахр[а-яөү]*|мордох|тос|судалтай|гажд[а-яөү]*|төөр(?:сөн|үүлсэн|өх)|зорчоогүй|үхүүл[а-яөү]*|нөөх|тэвд|түрх|гардах|найрлуул[а-яөү]*|хүндэр|эшлэлд|ид(?:сэн|эж|эх)|боо(?:ж|х|сон)|ай(?:х|сан|ж|даг|н|на)|ахин|ядах|дар(?:ах|ж|сан)|бөөр|гараа|энд|эм|хэв|цуг|алах|сурга|маргадаг|өнгийн|боож|ээж|залгалт|ижлийн|шүт|зовоох|хянаж|авс|явагч|автах|хүүр.*|лүн|зайнд|тусл(?:ав|ах)|лам(?:ыг|ын|д)|нээгдэх|бүртгэгдэн|зээл(?:сэн|ж|эх)|ханы)$/
function commonSlip(w, p, n, pick) {
  if (w.length < 2 || CM_OK.test(w) || LOAN.has(w)) return null
  if (NET === undefined) loadNet()
  if (!NET && !slipTrace.g) return null
  if (!GRAM) loadGram()
  if (!SL_PRE) loadSlip()
  const c = WC ? rareCands(w) : slipCands(w)
  if (!c.size) return null
  if (slipTrace.g) { slipTrace.g(w, [...c].map(([x, k]) => [x, commonFeats(w, x, k, p, n, pick)])); return null }
  let b = null, bs = CM_T
  const P = /^[а-яөүё]/.test(p), N = /^[а-яөүё]/.test(n), ev = (x) => (pick?.get(x) ?? -1) > 0 || (P && pairCount(p + ' ' + x)) || (N && pairCount(x + ' ' + n)) || stemScore('L', p, x) || stemScore('R', n, x) || stemScore('K', NB2[0], x) || stemScore('M', NB2[1], x)
  for (const [x, k] of c) { if (!ev(x)) continue; const z = netScore(commonFeats(w, x, k, p, n, pick)); if (z > bs && !slipForm(w, x, k)) { bs = z; b = x } }
  return b
}
const KA_T = +(process.env.KA_T ?? 1), KA_MIN = +(process.env.KA_MIN ?? 100), AS_D = +(process.env.AS_D ?? 4)
function knownAlt(w, p, n) {
  if (NET === undefined) loadNet()
  if (!NET || LOAN.has(w)) return null
  if (!PAIR_H) loadPairs()
  if (!GRAM) loadGram()
  if (!SL_PRE) loadSlip()
  const pc = (a, b) => /^[а-яөүё]/.test(a) && /^[а-яөүё]/.test(b) ? pairCount(a + ' ' + b) : 0
  if (pc(p, w) || pc(w, n)) return null
  const o = []
  for (const [x, k] of slipCands(w)) {
    if ((FREQ.get(x) ?? 0) < KA_MIN || (!pc(p, x) && !pc(x, n) && !stemScore('L', p, x) && !stemScore('R', n, x))) continue
    const z = netScore(commonFeats(w, x, k, p, n, null))
    if (z > KA_T - 3) o.push([x, z])
  }
  o.sort((a, b) => b[1] - a[1])
  return o.length && o[0][1] > KA_T ? o.slice(0, 3).map(([x]) => x) : null
}
// Зөв үгийн алдаанд (ойх → ойн) хоёр, гурав дахь боломж: хөршөөрөө нотлогддог, эхнийхээс нэг их муугүй
function moreSlips(w, best, p, n, pick) {
  if (NET === undefined) loadNet()
  if (!NET) return []
  if (!GRAM) loadGram()
  if (!SL_PRE) loadSlip()
  const c = slipCands(w), o = [], pc = (a, b) => (/^[а-яөүё]/.test(a) && /^[а-яөүё]/.test(b) ? pairCount(a + ' ' + b) : 0)
  for (const [x, k] of c) if (x === best || pc(p, x) || pc(x, n) || stemScore('L', p, x) || stemScore('R', n, x)) o.push([x, netScore(commonFeats(w, x, k, p, n, pick))])
  const top = Math.max(...o.map((x) => x[1]), -99)
  return o.filter(([x, z]) => x !== best && top - z <= AS_D).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([x]) => x)
}
function commonFeats(w, x, k, p, n, pick) {
  const q = slipFeats(w, x, k, p, n, pick), P = /^[а-яөүё]/.test(p), N = /^[а-яөүё]/.test(n), cp = P ? pairCount(p) : 0, cn = N ? pairCount(n) : 0, h = gaFeats(w, p, n, cp, cn), g = gaFeats(x, p, n, cp, cn), lg = Math.log1p, z = pick?.get(x) ?? 0
  const a = lg(h[5]), b = lg(h[6]), c = lg(g[5]), d = lg(g[6])
  const S = (v) => [stemScore('L', p, v), stemScore('R', n, v), stemScore('K', NB2[0], v), stemScore('M', NB2[1], v)], sx = S(x), sw = S(w), sum = (v) => v[0] + v[1] + v[2] + v[3]
  return [...q, ...sx, ...sw, sum(sw) ? 1 : 0, sum(sx) > 3 && !sum(sw) ? 1 : 0, Math.max(0, sum(sx) - sum(sw)), a && b ? 1 : 0, a, b, h[2], h[3], g[2] - h[2], g[3] - h[3], !a && !b ? 1 : 0, !a && c > 2 ? 1 : 0, !b && d > 2 ? 1 : 0, !a && c > 4 ? 1 : 0, !b && d > 4 ? 1 : 0, Math.max(z, 0), z > 3 ? 1 : 0, z < -3 ? 1 : 0, Math.min(lg(FREQ.get(w) ?? 0), 7), n === '</s>' ? 1 : 0, n === '</s>' ? g[1] - h[1] : 0, p === '<s>' ? 1 : 0, w.length === 2 ? 1 : 0, w.length === 3 ? 1 : 0, w.length === 4 ? 1 : 0]
}
function slip(w, p, n, pick, T = SL_T) {
  if ((FREQ.get(w) ?? 0) > SL_F) return commonSlip(w, p, n, pick)
  if (w.length < 3 || (FREQ.get(w) ?? 0) > SL_F || LOAN.has(w) || SL_NO.test(w)) return null
  if (T < SL_H && realInflection(w)) T += 0.7 // нүүхэд, хөвөнгийн: танигдсан язгуурын хэлбэр
  if (GRAM_SKIP.has(w) || SUB_OK.test(w)) T = Math.max(T, SL_H)
  if (!GRAM) loadGram()
  if (!SL_PRE) loadSlip()
  if (NET === undefined) loadNet()
  if (RNET || slipTrace.r) return rareSlip(w, p, n, pick, T >= SL_H)
  const c = slipCands(w)
  if (!c.size) return null
  if (slipTrace.f) slipTrace.f(w, [...c].map(([x, k]) => [x, slipFeats(w, x, k, p, n, pick)]))
  let b = null, bs = T
  if (SL_W.length) for (const [x, k] of c) { const q = slipFeats(w, x, k, p, n, pick); let z = 0; for (let i = 0; i < q.length; i++) z += q[i] * SL_W[i]; if (z > bs && !slipForm(w, x, k)) { bs = z; b = x } }
  return b
}
// Ховор үг нь хэдэн зуу дахин түгээмэл үгийн яг дүр (болог → болох), түгээмэл нь энэ хөршүүдтэйгээ олон таардаг, ховор нь огт үгүй
// ховор ч жинхэнэ үгс: хайх, миль, тас шувуу, өвчих, цолд хүрэх
const SUB_OK = /^(?:будлаа|гоц$|лайгаа|хай[хжгсн]|мил(?:ь|ий)|тас$|өвч|сүйд|майд$|зан(?:г|тай)|цол|үрд$|золг|ядах|хая[хнжс]|хони|эдгэ|санан$|ичс|гийс|босох|жарга|ханга|гол(?:оод|но$|дог)|шанаа|товло|цайс|хэсд|хэссэн|ачуул|ширд|дайх|дайд|там(?:ыг|ын)|даар|жир|жиг$|хараах|элг|бэлхий|тэсээд|зууг|цамаан|ахуйч|үгсс|орныхон|осго|урсв|шанд|яар|согт|боро|шургал|мэтээ|занах|товлол|сүх|нэрэн$)/
function rareTwin(w, p, n, pick) {
  const f = FREQ.get(w) ?? 0
  if (w.length < 3 || f > RT_F || LOAN.has(w) || GRAM_SKIP.has(w)) return null
  if (!PAIR_H) loadPairs()
  const P = /^[а-яөүё]/.test(p) ? p : null, N = /^[а-яөүё]/.test(n) ? n : null
  if (!P && !N) return null
  const c = (x) => [P ? pairCount(P + ' ' + x) : 0, N ? pairCount(x + ' ' + N) : 0], o = c(w)
  if (o[0] || o[1]) return null
  let b = null, bs = 0
  for (const [x, k] of [...gramAlts(w), ...subAlts(w).map((x) => [x, 'з'])]) {
    if (!'гэтөьvшжз'.includes(k) || (FREQ.get(x) ?? 0) < Math.max(500, f * RT_R) || voiceTwin(w, x)) continue
    const [i, j] = c(x), t = i + j + (i && j ? RT_C : 0), z = pick?.get(x)
    // хол үсэг солигдсон бол (хайхгүй, байхгүй) загвар нь дэмжих, эсвэл хөршөөрөө маш олон таарах ёстой
    if (k === 'з' && (SUB_OK.test(w) || (z !== undefined ? z < RT_Z : t < (FREQ.get(x) >= 1000 * Math.max(f, 1) ? RT_L : f <= 30 ? RT_M : RT_C) * (realInflection(w) ? RT_I : 1)))) continue
    // тайна (4) → байна (128 мянга): зөрүү хэт их бол цөөн нотолгоо ч хангалттай
    const rt = FREQ.get(x) / Math.max(f, 1), need = rt >= 1000 ? RT_L : f <= 30 ? RT_M : RT_C
    if (t >= need && t / need > bs) { bs = t / need; b = x }
  }
  return b
}
function gramAlt0(w, p, n, pick) {
  if (w === 'хамгийн' || /^хад(?:а|уул)[а-яөү]*$/.test(w) || (w === 'хорь' && /^(?:хүр|гар)/.test(n))) return null
  if (GRAM_SKIP.has(w) || LOAN.has(w) || RARE_OK.test(w) || (p[0] === '<' && (n[0] === '<' || n === '?'))) return null
  const alts = gramAlts(w)
  if (!alts.size) return null
  if (!PAIR_H) loadPairs()
  if (!GRAM) loadGram()
  const cp = p === '?' ? 0 : pairCount(p), cn = n === '?' ? 0 : pairCount(n), o = gaFeats(w, p, n, cp, cn), W = GA_W
  const own = GA_B + W[5] * o[4] + W[8] * (o[5] > 0) + W[9] * (o[6] > 0) + W[12] * (o[5] > 3) + W[13] * (o[6] > 3) + W[15] * (o[5] > 0 && o[6] > 0) +
    W[16] * (w.length <= 3) + W[17] * (w.length >= 7) + W[18] * Math.min(o[2], 0) + W[19] * Math.min(o[3], 0)
  const mid = /^[а-яөүё]{2,}$/.test(n) && !/^(?:гэ|хий|л$|даа$|дээ$|доо$|дөө$|уу$|үү$|чи$|та$|шүү$|нар$|битгий$)/.test(n) && isImp(w) ? MID_IMP : 0
  let best = null, bs = -mid, bk = ''
  for (const [x, k] of alts) {
    const z = gaFeats(x, p, n, cp, cn)
    let s = own + GA_K[k] + (GA_ADD[k] ?? 0) + W[4] * (z[4] - o[4]) + W[6] * (z[5] > 0) + W[7] * (z[6] > 0) + W[10] * (z[5] > 8) + W[11] * (z[6] > 8) + W[14] * (z[5] > 0 && z[6] > 0)
    for (let i = 0; i < 4; i++) s += W[i] * (z[i] - o[i])
    const pk = pick?.get(x)
    if (pk !== undefined) s += PK_A * Math.max(-PK_C, Math.min(k === 'V' || (k === 'й' && w.endsWith('н')) ? 0 : PK_C, pk))
    if (k === 'д' || k === 'н') {
      let i = 0
      while (i < w.length && w[i] === x[i]) i++
      s += GA_POS[i === w.length ? 'F' : i === 0 ? 'f' : i >= w.length - 2 ? 'P' : 'M']
    }
    if (s > bs) { bs = s; best = x; bk = k }
  }
  // Түгээмэл үгийн зөв хувилалд (өлгөнө, мэрэх, бэрийн) илүү хүчтэй нотолгоо шаардана
  if (best && (voiceTwin(w, best) || bs < ('vVьжөсы'.includes(bk) ? GA_R1 : GA_R2) - mid * 2 && realInflection(w))) return null
  return best
}
const GA_R1 = 1, GA_R2 = 4
// Хоёр үгийн хоорондох тэмдэгтээс хөршийн ангийг гаргана: тоо, таслал, өгүүлбэрийн зааг
const gapMark = (g, side, w) => (/\d/.test(g) ? '0' : g.includes(',') ? ',' : /[;:()"«»“”.!?\n]/.test(g) ? side : w)
// Хөрвүүлэлтийн хоёрдмол үг (narii n → нарийн/нарын, ᠬᠤᠮᠤᠨ): эхнийхээс хөрш үгтэйгээ илт дээр таарах хувилбарын дугаар
const PG_A = 1.2, PG_P = 0.9, PG_C = 6
function gramPick(cands, p, n, min, minX = PG_X) {
  const sc = cands.map((c) => { const w = c.toLowerCase(); return gramScore(p, w, n) + PG_P * Math.max(-PG_C, Math.min(PG_C, pairScore(w, p, n))) + PG_A * Math.log((FREQ.get(w) ?? 0) + 1) })
  let b = 0
  for (let j = 1; j < sc.length; j++) if (sc[j] > sc[b]) b = j
  // загварт өөрийн ангитай биш (зөвхөн төгсгөлөөр нь мэддэг) үгэнд илүү итгэлтэй байх шаардлагатай: байр түрээс (төрөөс биш)
  const own = (c) => { const w = c.toLowerCase(); return gramClass(w) === w }
  return b && sc[b] - sc[0] >= (own(cands[0]) && own(cands[b]) ? min : minX) ? b : 0
}
// data/topic.tsv (scripts/build-topic.mjs): латинаар ижил бичигдэх үг өгүүлбэрийн ямар үгстэй хамт гардаг вэ (сүм: хийд, шашин; сум: аймаг)
let TOPIC = null
const TOPIC_STOP = new Set('байна байсан байдаг байв юм нь энэ тэр ба болон бол бөгөөд гэж гэсэн гэх мөн онд оны дээр нэг хоёр ч түүний их болно болсон'.split(' '))
export const topicStem = (w) => (w.length < 3 || TOPIC_STOP.has(w) ? '' : w.length <= 4 ? w : w.slice(0, w.length >= 8 ? 6 : 5).replace(/[аэоөиу]$/, ''))
function topicScore(x, stems) {
  if (!TOPIC) {
    TOPIC = new Map()
    for (const l of readData('topic').split('\n')) { const [w, v] = l.split('\t'); if (v) TOPIC.set(w, v) }
  }
  let m = TOPIC.get(x)
  if (!m) return 0
  if (typeof m === 'string') { const f = m.split(' '); m = new Map(); for (let i = 0; i < f.length; i += 2) m.set(f[i], f[i + 1] / 10); TOPIC.set(x, m) }
  let t = 0
  for (const q of stems) t += m.get(q) ?? 0
  return t
}
// Латин хоёрдмол үгийн хувилбарын оноо. Жинг латин болгосон өгүүлбэр дээр тааруулсан.
// Дараалал: 2, 3, 4+ дэх хувилбар; ангийн холбоос 2; хос үг 2; давтамж; хос үзэгдсэн эсэх 5; CTX; зөрсөн уншлага; ховор; түгээмэл; хос эерэг биш 2; сэдэв 2; CTX ба LATCTX-ийн эхнийхээс зөрүү 4
const LP_M = 0.5, LP_T = 1, LP_N = 3 // одоогийн сонголтоос хэдий хэр давуу байж солих: сэдэв нь дэмжсэн, дэмжээгүй
const LP_W = [-0.873, -1.534, -1.807, 0.461, 0.306, 0.387, 0.046, 0.279, 1.153, 1.856, -0.001, -0.342, -0.131, 0.652, -4.986, -0.144, 0.788, -0.815, -0.306, 0.646, 0.153, -0.32, -0.053, 0.321, 0.274]
// cands: одоогийн сонголт эхэнд; base: хөрш үг харахаас өмнөх дараалал
function latPick(cands, base, low, p, n, stems) {
  if (!PAIR_H) loadPairs()
  if (!GRAM) loadGram()
  const cp = p === '?' ? 0 : pairCount(p), cn = n === '?' ? 0 : pairCount(n)
  const ws = cands.map((c) => c.toLowerCase()), side = (x, end) => (x === ',' || x === '?' ? end : x)
  const o = Math.max(0, ws.indexOf(base[0])), P = side(p, '<s>'), N = side(n, '</s>')
  // [зөрүү, хангалттай нотолгоотой бол зөрүү]; аль нэг хувилбар нь статистикгүй бол 0
  const rel = (sc, min) => sc.map((x) => { const d = sc.every(Boolean) ? Math.max(-5, Math.min(5, x.s - sc[o].s)) : 0; return [d, x?.e >= min ? d : 0] })
  const c1 = rel(ws.map((w) => CTX.has('U ' + w) && ctxScore(w, P, N)), 3), c2 = rel(ws.map((w) => latCtxScore(w, P, N)), 2)
  let b = 0, bs = -Infinity, t0 = 0
  ws.forEach((w, j) => {
    const z = gaFeats(w, p, n, cp, cn), t = topicScore(w, stems)
    const q = base.indexOf(w), f = [q === 1, q === 2, q > 2, z[0], z[1], z[2], z[3], z[4], z[5] > 0, z[6] > 0, z[5] > 4, z[6] > 4, z[5] > 0 && z[6] > 0, ctxPmi(w, p, n),
      low?.has(w) ?? false, z[4] < 5, Math.max(0, z[4] - 9), Math.min(z[2], 0), Math.min(z[3], 0), Math.min(8, t), Math.min(3, t), ...c1[j], ...c2[j]]
    if (!j) t0 = t
    const s = f.reduce((a, v, i) => a + v * LP_W[i], j ? (t - t0 >= LP_T ? -LP_M : -LP_N) : 0)
    if (s > bs) { bs = s; b = j }
  })
  return b
}
// Ярианы хэллэгийг Википедиагийн статистик мэддэггүй: үг → (өмнөх, дараах, дараагийнх нь) үгээр шийдэх дүрэм
const LAT_SAY = {
  дүү: (p, n) => /^(миний|манай|чиний|танай|эрэгтэй|эмэгтэй|бага|отгон)$/.test(p) && !/^(дуул|сонс|тоглуул|зохио|хит|клип|бичл|оруул|гар|хөгж)/.test(n),
  үс: (p, n) => /^(засуул|зас|тайр|буд|самна|самн|хусуул|хусах|гоёлт|хатаагч)/.test(n),
  суу: (p, n) => /^(энд|тэнд|наана|хажууд|доошоо|ойрхон)$/.test(p) && !n,
  зүү: (p, n) => /^(утас|утсаар|сүвлэ|сүвэгч)/.test(n),
  уур: (p, n, q) => /^(хүр|уцаар)/.test(n) || (/^(битгий|нь|минь|чинь)$/.test(n) && /^хүр/.test(q)),
  түр: (p, n) => /^(хүлээ|болзо|зогс|азна|амс?хий|хойшл|хаагд|гараад|гарлаа)/.test(n),
  үүлтэй: (p, n) => /^(өдөр|тэнгэр|бороо|салхи|байна|хүйтэн|дулаан)/.test(n),
  өв: (p, n) => /^(залгамж|уламжл|соёл|хөрөнгө)/.test(n),
  өвс: (p, n) => /^(тэгш|ногоо|ургам|ургас|хадла|хадаж|тэжээл|бэлт)/.test(n),
  нуур: (p, n, q) => /^л[уү][уү]$/.test(n) && /^(яв|оч|зугаал|аял)/.test(q),
}
// Эгшиг зохицлоор шийдэгддэг сул үг, хөршөөр ялгагддаггүй үг
const LAT_FIXED = new Set('руу рүү луу лүү лээ лэе шүү даа дээ доо дөө оноо юу уу үү вэ бэ'.split(' '))
const PG_X = 2
const PG_L = 1 // хамгийн бага давуу оноо
// Үйл үгийн хэлбэр хөрш үгтэйгээ таарах оноо: хийж → байна, явах/явсан → уу, вэ; унших → дуртай
const VF = [/(на|нэ|но|нө)$/, /[аэоөий]х$/, /[сн][аэоө]н$/, /[жч]$/, /д[аэоө]г$/]
function verbCtx(x, p, n) {
  const [fin, inf, past, conv, hab] = VF.map((r) => r.test(x) && x.length >= 3)
  let s = 0
  if (/^[уү]{2}$|^юу$|^[вб]э$/.test(n)) s += inf || past || hab || (fin && n !== 'юу') || x === 'байгаа' ? 1 : conv ? -1 : 0
  else if (n === '</s>') s += fin || past ? 0.7 : conv ? -0.7 : 0
  else if (/^(хэрэгтэй|ёстой|дуртай|дургүй|гэж|боломжтой|үед|шаардлагатай|гээд|болно|болсон|юм|гэсэн)$/.test(n)) s += inf ? 1 : 0
  else if (/^(байна|байгаа|байсан|байх|байв|байж|байдаг|өгөөч|өгсөн|өгнө|ирсэн|ирлээ|явсан|авсан|болох)$/.test(n)) s += conv ? 1 : 0
  if (/^бай/.test(x)) s += /^бай(на|гаа|сан|х|даг)$/.test(x) ? 0.7 : -0.3
  if (x === 'байна' && !/^(гэж|хэрэгтэй|ёстой)$/.test(n)) s += /[жч]$|сан$|сэн$|тай$|тэй$/.test(p) ? 1 : 0.5
  return s
}
function contextAlt(w, p, n) {
  const alts = CTX_SKIP.has(w) || RARE_OK.test(w) ? null : PAIRS.get(w)
  if (!alts) return null
  if (!FREQ_TOTAL) for (const v of FREQ.values()) FREQ_TOTAL += v
  // Хадгалаагүй хөрш (ялгах чадваргүй гэж хасагдсан, эсвэл ховор): хамааралгүй гэж үзээд
  // U(x)·P(хөрш) гэж тооцно, ингэснээр хоёр үгэнд адил нөлөөлж, шийдвэрийг гуйвуулахгүй
  const pr = (c) => (c === '<s>' || c === '</s>' ? 0.06 : (FREQ.get(c) ?? 0) / FREQ_TOTAL)
  const pp = pr(p), pn = pr(n)
  const sc = (x) => {
    const u = CTX.get('U ' + x) ?? 0
    const l = CTX.get('L ' + p + ' ' + x), r = CTX.get('R ' + x + ' ' + n)
    return {
      s: Math.log(l ?? Math.max(CTX_S, u * pp)) + Math.log(r ?? Math.max(CTX_S, u * pn)) - Math.log(u + 1),
      e: (l ?? 0) + (r ?? 0),
    }
  }
  const own = sc(w)
  const uw = CTX.get('U ' + w) ?? 0
  let best = null, bestS = -Infinity
  for (const b of alts) {
    const o = sc(b)
    // Ховор үгийг маш түгээмэл үгтэй андуурсан бол (хун/хүн, бух/бүх) бага нотолгоо хангалттай
    const t = uw * CTX_RARE < (CTX.get('U ' + b) ?? 0) ? CTX_T_RARE : CTX_T
    if (o.e >= CTX_E && o.s >= own.s + Math.log(t) && o.s > bestS && !voiceTwin(w, b)) { best = b; bestS = o.s }
  }
  return best
}

const dict = OWN ? null : (await import('dictionary-mn')).default
const hs = OWN ?? (await (async () => {
  const { loadHunspell } = await import('./vendor/hunspell.mjs')
  const f = await loadHunspell()
  return f.create(f.mountBuffer(dict.aff, 'mn.aff'), f.mountBuffer(dict.dic, 'mn.dic'))
})())
// Толины зураастай оноосон нэр: Баян-Өлгий, Замын-Үүд (Hunspell хэсэг тус бүрээр нь шалгадаг тул жижиг үсгийг ялгадаггүй)
const HYPH = new Map()
for (const l of OWN ? OWN.HYPHENED : dict.dic.toString('utf8').split('\n')) {
  const m = /^([А-ЯӨҮЁ][а-яөүё]*(?:-[А-ЯӨҮЁа-яөүё]+)+)(\/|$)/.exec(l.trim())
  if (m) HYPH.set(m[1].toLowerCase(), m[1])
}
for (const n of ['Хан-Уул', 'Нью-Йорк', 'Улаан-Үд', 'Буянт-Ухаа', 'Ховд-Өлгий', 'Тэрэлж-Гачуурт']) HYPH.set(n.toLowerCase(), n)
const hfold = (x) => x.replace(/ү/g, 'у').replace(/ө/g, 'о')
const HYPH_FOLD = new Map([...HYPH].map(([k, v]) => [hfold(k), v]))
const HYPH_SUF = /^(ын|ийн|ий|ы|ыг|ийг|ын|н|г|д|т|ад|эд|од|өд|аас|ээс|оос|өөс|аар|ээр|оор|өөр|тай|тэй|той|төй|руу|рүү|луу|лүү|аа|ээ|оо|өө)$/
function hyphenFix(word, parts) {
  const lower = word.toLowerCase()
  if (word === word.toUpperCase()) return null // ХАН-УУЛ, МАН-АН
  // баян-өлгий → Баян-Өлгий, хан-уулын → Хан-Уулын
  for (let i = lower.length; i > 3; i--) {
    const e = HYPH.get(lower.slice(0, i)) ?? HYPH_FOLD.get(hfold(lower.slice(0, i))) // Замын-Ууд → Замын-Үүд
    if (e && lower.length - i <= 6 && /-/.test(lower.slice(0, i))) {
      if (word.slice(0, i) === e) return null
      return { message: e.toLowerCase() === lower.slice(0, i) ? 'Оноосон нэрийг том үсгээр эхэлж бичнэ' : 'Үсгийн алдаатай байж магадгүй', fix: e + word.slice(i) }
    }
  }
  if (parts.length !== 2) return null
  const [a, b] = parts
  if (!CYRW.test(a + b)) return null
  // мөр таслах зураас үлдсэн: тогт-вортой → тогтвортой, хүмүү-сийн → хүмүүсийн
  if (a.length >= 2 && (!spell(a) || !spell(b)) && a[0] === a[0].toLowerCase() && b[0] === b[0].toLowerCase()) {
    const j = a + b
    if (spell(j) && (FREQ.get(j) ?? 0) >= 20) return { message: 'Үгийн дунд зураас орсон', fix: j }
  }
  // хот-ын → хотын (нөхцөлийг зураасгүй залгана; нэрэнд аль хэдийн тэмдэглэдэг)
  if (a[0] === a[0].toLowerCase() && a.length >= 3 && HYPH_SUF.test(b) && spell(a) && spell(a + b) && (FREQ.get(a + b) ?? 0) >= 200) {
    return { message: 'Нөхцөлийг зураасгүй залгана', fix: a + b }
  }
  // Улаан-Баатар → Улаанбаатар, Сайн-Шанд → Сайншанд
  const title = (x) => x.length >= 2 && x[0] !== x[0].toLowerCase() && x.slice(1) === x.slice(1).toLowerCase()
  if (title(a) && title(b)) {
    const j = (a + b).toLowerCase(), cap = j[0].toUpperCase() + j.slice(1)
    if ((FREQ.get(j) ?? 0) >= 150 && spell(cap)) return { message: 'Нэг үг тул зураасгүй бичнэ', fix: cap }
  }
  return null
}
// Зураастай үгийн алдаатай хэсгийг засна: Баян-Олгий → Баян-Өлгий, Монгл-Орос → Монгол-Орос
function hyphenPartFix(parts, sep) {
  let changed = false
  const out = parts.map((p) => {
    if (!CYRW.test(p) || p.length < 3 || spell(p)) return p
    const pl = p.toLowerCase()
    // Сонгины, Турк: текстэд түгээмэл (нэр, тийн ялгал) бол хөндөхгүй; ХХААХҮЯ-наас: товчлолын нөхцөл
    const kb = [...keyboardSwaps(pl)].find((v) => spell(v) && (FREQ.get(v) ?? 0) > 5 * ((FREQ.get(pl) ?? 0) + (KNOWN.get(pl) ?? 0))) // Монгл → ..., Турк хэвээр
    if (!kb && ((FREQ.get(pl) ?? 0) >= 20 || KNOWN.has(pl) || p === p.toUpperCase() || p.length <= 4 && p === pl)) return p
    // жижиг үсэгтэй хэсэгт зөвхөн у/ү, о/ө андуурал; нэрэнд ойрын санал (Аажав → Жав биш)
    const s = kb ? matchCase(p, kb) : p === pl ? null : suggest(p).find((x) => !x.includes(' ') && x[0] === p[0] && wdist(pl, x.toLowerCase()) <= 0.6)
    if (!s) return p
    changed = true
    return s
  })
  return changed && out.every((p) => !CYRW.test(p) || p.length < 3 || spell(p)) ? out.join(sep) : null
}

const ALPHABET = 'абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя'
const VOWELS = new Set('аэиоөуүеёюяы')

// Ихэвчлэн андуурдаг хос (орос гараар бичих, дуудлагаас)
const CONFUSE_PAIRS = ['оө', 'уү', 'её', 'иы', 'ий', 'йы', 'ьъ', 'эе', 'шщ', 'кх', 'дт', 'жч']
const confuse = new Set()
for (const [a, b] of CONFUSE_PAIRS) { confuse.add(a + b); confuse.add(b + a) }
const CONF = {} // үсэг → андуурагддаг үсгүүд
for (const p of confuse) (CONF[p[0]] ??= []).push(p[1])

// Монгол гарын байрлал (MNS 4330)
const ROWS = ['фцужэнгшүзкъ', 'йыбөахролдп', 'ячёсмитьвю']
const keyPos = {}
ROWS.forEach((r, y) => [...r].forEach((c, x) => { keyPos[c] = [x + y * 0.5, y] }))
function adjacent(a, b) {
  const p = keyPos[a], q = keyPos[b]
  if (!p || !q) return false
  return Math.abs(p[1] - q[1]) <= 1 && Math.abs(p[0] - q[0]) <= 1.01
}

// Толинд дутуу байгаа, зөв бичигддэг үгс (ихэнх нь шинэ харь үг)
const EXTRA = new Set([...('зарам зарамаа зарамтай гэзгийн гэзгийг гэзгээ гэзгээр гэзгэнд гэзэгтэй гүйцэт сочин сочиж сочих сочив сочсон булдар гуравдах сонсдох сонсдоно сонсдож сонсдсон сонсдов бэлбэсэн бэлбэсрэх бэлбэсрэн хачирны шарилжны ойролцуулах ойролцуулж ойролцуулан ойролцуулсан ойролцуулдаг ойролцуулбал ойролцуулалт горизонт горизонтын горизонтыг горизонтод наутилус траектори траекторийг траекторийн адгуу адгууны бүтэлгүйтдэг бүтэлгүйтдэггүй зулгаалах зулгаалж зулгаалсан зулгаалаад ханболд ханболдын нэрэнд ринг рингэнд рингийн рингээс алмазан алмазныхаас танкерын туринийн туринигийн ахилл ахиллын адвокатс ромо эйженси эйженсийн эйженсид логикч логикчид логикчдын чатлахын чатлах гаргийн бүтэлгүйтвэл бүтэлгүйтэх бүтэлгүйтсэн бүтэлгүйтлээ бэлгэшээл бэлгэшээлт бэлгэшээлийн бэлгэшээлтэйгээр бэлгэшээх авхуулах авхуулаад авхуулж авхуулсан авхуулна авхуулдаг авхуулъя авхуул ' +
  'даашинзнаас даашинзны цэсэнд цэсэндээ амтанд цэнэд цэнэнд мууранд моодонд хэвэнд цолондоо туганд шашинчлагдаж шашинчлагдсан шашинчлах эдүгээжүүлэх эдүгээжүүлсэн эдүгээжсэн ' +
  'номхотгох номхотгоход номхотгож номхотгосон хотхоныхон хэрэгслийнхэн хэлэлцээчид хэлэлцээч өгөгдмөл өгөгдмөлөөр өгөгдмөлөөрөө өгөгдмөлийн бөглөөс бөглөөсүүд бөглөөсийн садангууд мичүүд ижийгийн ' +
  'юугаан үнсүүлэх үнсүүлсэн үнсэлцэх үнсэлцдэг үнсэлцсэн үнсэлцэж үнсэлцээд хариулчихаж хариулчихсан эрсдээгүй уучихаж уучихсан шимэгчлэл шимэгчлэлийг шимэгчлэх шорлог шорлогны шорлогийг шорлогоор товьёг ' +
  'төвөд төвөдийн төвөдөд төвөдөөс төвөдүүд гуйлан гарагтай дөрвөлсөн вааглаж вааглах вааглан зүдгүүр номун зовиуртай зовиуртайгаар зовиур ундууцсан ундууцах ундууцаж туганд бичээсүүд бичээсүүдийг бичээсүүдийн ' +
  'зөвшөөрөлтэйгээр шалгаруулагдсан хуурамчлал хуурамчлалын хамааралжилт санамсаргүйжүүлэх санамсаргүйжүүлсэн мэдэмхийрэл мэдэмхийрэх мэдэмхий ядуувтархан цайвартархан хурайн горилхийлж горилхийлэх кластерлах кластерласан ' +
  'кластерчлах дуэльдэх дуэльдсэн миксердэх миксердэнэ хөл@бөмбөг сонихон үзүүшгүй зөвшөөрүүлэх автозогсоол автозогсоолыг автозогсоолын автозогсоолд автопарк автопаркийн биобэлдмэл биобэлдмэлийг биобэлдмэлийн толиудад гоулд гоулдын').split(' ').filter((w) => !w.includes('@')), 'мэдрүүлгийг', 'мэдрүүлгийн', 'мэдрүүлгээр', 'газардлага', 'газардлагын', 'шанагын', 'цэсний', 'оношлоно', 'оношлох', 'оношилж', 'гагнаасын', 'гагнаасаар', 'сүмсийн', 'сүмсээр', 'идээлгэ', 'ялтсаас', 'ялтсын', 'бөөмцөр', 'бөөмцрийн', 'бэхлэгдэл', 'бэхлэгдлийн', 'хамшинж', 'бүрээсийн', 'бүрээсээр', 'хавхлагын', 'хавхлагыг', 'хавхлагаар', 'булчны', 'гялтангийн', 'нугаламын', 'нугаламыг', 'цагираган', 'үхжил', 'үхжлийн', 'голдлын', 'голдлоор', 'насосны', 'таарал', 'таарлын', 'мөшгиж', 'хөргөгчинд', 'квантчлал', 'квантчлалын', 'зондын', 'шошгон', 'шаантган', 'кабелийн', 'бугалганы', 'гөлгөржүүлэлт', 'унаачаар', 'яахаар', 'шаарны', 'стоп', 'стопоор', 'урологич', 'урологичийн', 'экспортлож', 'экспортлох', 'дархлаажлуулалт', 'дархлаажлуулалтыг', 'дархлаажлуулалтын', 'дархлаажлуулах', 'хээржүү', 'хятадууд', 'үүнийх', 'хүнийх', 'төлвийг', 'төлвийн', 'төлвөө', 'төлвөөс', 'төлвөөр', 'төлвүүд', 'муруйлт', 'муруйлтын', 'муруйлтыг', 'хурдууд', 'хурдуудыг', 'хоёулантай', 'шуудайны', 'өрөнд', 'мордоно', 'ойрод', 'ноогдох', 'расист', 'тактикч', 'онынх', 'хайрханы', 'сүм', 'бадаг', 'нэрээ', 'урдын', 'үсгэн', 'хийнээс', 'эрдэг', 'өрөх', 'инагш', 'баймой', 'хиймой', 'харьлаа', 'сахрын', 'сахрыг', 'хүчээс', 'зөрүүний', 'зөрүүнээс', 'болтой', 'муруйсан', 'муруйж', 'муруйх', 'гинжийн', 'хувилбаржуулж', 'хувилбаржуулах', 'залгаасууд', 'залгаасыг', 'өгөгдмөл', 'боржур', 'боржурын', 'бугширсан', 'кофеины', 'аутоиммун', 'аутоиммуны', 'квантчлал', 'квантчлалын', 'чононоос', 'чононы', 'болорын', 'болорыг', 'болороор', 'засагдал', 'боржинлог', 'кодчлол', 'кодчлолын', 'кодчлогдсон', 'клонийг', 'клонийн', 'клони', 'абелийн', 'болтухай', 'яахин', 'үений', 'зүүт', 'наалдацыг', 'наалдацын', 'өнгийн', 'үзгээр', 'баянбүрд', 'монголор', 'тн', 'бурханы', 'стилийг', 'стилийн', 'стилээр', 'стильтэй', 'ванна', 'гуаглах', 'гуаглав', 'гуаглаж', 'гуаглана', 'мот', 'лээ', 'үүдээсээ', 'үүдийнхээ', 'луусын', 'туулаас', 'байхав', 'корона', 'сүмо', 'гр', 'хүүхэддээ', 'тэрэн', 'руу', 'рүү', 'интернэт', 'вэбсайт', 'имэйл', 'фэйсбүүк', 'ютуб',
  'апп', 'чат', 'лайк', 'коммент', 'стори', 'тикток', 'ноутбук', 'блютүүт', 'селфи', 'стрийм', 'блогер',
  'инфлюэнсер', 'купон', 'пост', 'онлайн', 'офлайн', 'линк', 'контент', 'стартап', 'подкаст', 'аккаунт',
  'хэштэг', 'мэйл', 'гаджет', 'фолловер', 'вайбер', 'мессенжер', 'вэбинар', 'ковид', 'шэйр', 'скрин',
  'скриншот', 'тэг', 'лайв', 'фид', 'профайл', 'блог', 'вэб', 'вэбкам', 'топ', 'босс', 'чип', 'фарма', 'хакер',
  'номинац', 'конференц', 'трейдинг', 'дилер', 'имиж', 'инвест', 'корпорейшн', 'бикини', 'пастор', 'эмпати',
  'жендэр', 'трэйлер', 'апартмент', 'индустриал', 'лимитед', 'хостинг', 'брошур', 'трансфер', 'хайпермаркет',
  'рейтинг', 'бюро', 'коллекц', 'анекдот', 'латекс', 'сэндвич', 'солюшн', 'холдингс', 'артишок', 'транспондер',
  'лесбиян', 'спам', 'фитнес', 'стрийм', 'маркетер', 'бизнесмен', 'фанат', 'сенсац', 'геноцид',
  // толинд дутуу монгол үгс
  'аппликэйшн', 'аппликейшн', 'лимит', 'лайфстайл', 'исламизм', 'исламист', 'панисламизм', 'экстремист', 'экстремизм',
  'христиан', 'мечет', 'муфтий', 'серфинг', 'концентрат', 'баррикад', 'гварди', 'макак', 'антиимпериалист', 'буддист',
  'синдикат', 'гангстер', 'плакат', 'эндорфин', 'имплант', 'фукусима', 'тач', 'салон', 'анаболик', 'бодибилдинг', 'пауэрлифтинг', 'девелопмент', 'спамбот', 'фитнес', 'бэлгэ', 'акул', 'кесарево', 'биеннале', 'биеннали', 'гала', 'сумо', 'мини', 'болино', 'наранд', 'мартын', 'софт', 'био', 'порно',
  'технолог', 'гоол', 'авлига', 'эш', 'эшлэн', 'эшлэе', 'эшлэж', 'эшлэл', 'эшилсэн', 'хушуу', 'шилдэг', 'зурган', 'бүтэлгүйтэх', 'үнсэх', 'үнсэж', 'үнсээд', 'үнсэн', 'үнссэн', 'үнсье', 'үнсэлт'])
// Харь үгэнд залгагдах түгээмэл дагавар: лайкаа, чатаар, блогерууд
const EXTRA_SUFFIX = /^(ын|ийн|эд|ад|од|өд|ны|ний|ий|чууд|чүүд|чуудыг|чуудын|чуудад|уудад|үүдэд|ыг|ийг|д|т|аас|ээс|оос|өөс|аар|ээр|оор|өөр|тай|тэй|той|ууд|үүд|ийнхээ|ынхаа|аа|ээ|оо|өө|дэх|дах|гүй|тоо|тээ|таа|төө|даа|дээ|доо|дөө|чид|чдын|чдийн|чин|чийн|ийгээ|ыгаа|уудын|үүдийн|уудыг|үүдийг|ууд[аы]аа|ийнх|ынх|тайгаа|тэйгээ|тойгоо|оороо|ээрээ|аараа|оосоо|ээсээ|аасаа)$/
// Харь үгнээс үйл үг: постлох, постлосон, шэйрлээрэй, лайклаагүй, чатлаж
const EXTRA_VERB = /^[лд][аэоө]?(х|ж|на|нэ|но|нө|сан|сэн|сон|сөн|аарай|ээрэй|оорой|өөрэй|аагүй|ээгүй|оогүй|өөгүй|аад|ээд|оод|өөд|ая|ье|ъя|ёо|чих|сон)$/
// Өдөр тутмын харь үг. Нөхцөл нь эгшиг зохицох ёстой: баскетболоос, диабетээс, терапийн
const LOAN = new Set((
  'университет институт академи стипенд стипенди грант тендер бюджет дефицит акц акци дивиденд депозит инвестиц кредит лизинг инфляц брокер бонд ' +
  'маркетинг менежмент менежер логистик франчайз бренд реклам промо купон экспорт импорт валют транзит карго контейнер планшет таблет монитор принтер ' +
  'сканер модем роутер сервер процессор микрофон наушник зарядник адаптер кабель флаш файл фолдер программ программист чатбот вайфай зум смартфон нөүтбүүк браузер логин домэйн ' +
  'сайт рийл инстаграм телеграм твиттер скайп вирус хакер блокчэйн блокчейн биткойн криптовалют робот дрон алгоритм баркод пицца бургер хотдог сэндвич ' +
  'салат соус кетчуп майонез йогурт кефир шоколад какао кофе латте капучино эспрессо коктейль кола жүүс чипс кекс торт паста спагетти суши рамен кимчи ' +
  'стейк шашлык мохито виски водка коньяк шампань пиво йог пилатес бассейн саун массаж спорт футбол баскетбол волейбол теннис хоккей бокс каратэ ' +
  'таэквондо марафон финал лиг чемпион тренер клуб стадион матч пенальти фан олимп медаль рекорд допинг вакцин антибиотик витамин рентген томограф диабет ' +
  'аллерги астм инсульт инфаркт депресс стресс терапи клиник лаборатори гормон инсулин аспирин парацетамол коронавирус пандеми карантин маск такси ' +
  'автобус метро трамвай мотоцикл скүтер самокат велосипед бензин дизель гараж сервис мотор руль аккумулятор светофор виз паспорт терминал чек отель ' +
  'хостел ресторан кафе паб караоке диско концерт театр кино сериал аниме комикс режиссер продюсер актер сценари камер видео студи альбом хит рэп рок поп ' +
  'жааз гитар пианино микс юбк пиджак костюм шорт жинс ботинк сандал туфль аксессуар парфюм крем шампунь маникюр педикюр макияж косметик помад стилист ' +
  'модель дизайн дизайнер парламент депутат президент министр конституц референдум дипломат консул делегац комисс комитет департамент полиц прокурор ' +
  'адвокат нотариус нотариат нотариатч архив протокол акт стандарт сертификат лиценз патент реформ климат пластик статистик молекул атом электрон лазер ракет волонтёр волонтер ' +
  'фриланс фрилансер коворкинг офис проект презентац слайд дедлайн тимбилдинг бонус интервью портфолио карьер коуч ментор курс влог влогер ивент ' +
  'фестиваль форум супермаркет молл бутик аутлет касс кассир'
).split(' '))
// Ховор хэрэглэгддэг, шинжлэх ухаан, мэргэжлийн харь үг: зөвшөөрнө, санал болгохдоо доогуур тавина
// Толинд дутуу, өргөн хэрэглэгддэг монгол үг
const NATIVE = 'цуурайтал зүсвэр наалдац булгантаваг биоанагаах тэнхлэгч ялгаруулалт танк заал будилаан авуур бүтэлгүйтэл хөнгөнцагаан журган сарвуу дууриал тэмбүүнцэр хөврөл хомсдол зовиур цоморлиг эсрэгбие хөлбөмбөг хөлбөмбөгч хөлбөмбөгчин нүүрсустөрөгч дурдатгал сурвалжлага дэгдээхэй эрвээхэй муруй автозам хөөмэй антенн кемп'
const LOAN_RARE = (NATIVE + ' лиганд цитрат бриз токен ' +
  'менад сезон теллер атопик аудио виджет гастроном гастрономи горилл горилла десерт жожоба коппер лауданум люк малон миксер мусаллам пирог рекурсив ринг салса сатва сцен таверн танкер теолог туник тривиал ' +
  'францискан циркон шницель эго эльф каган дибаг диффузи стайл шоу стори ченж дуэль комплекс кластер маэгашира ' +
  'абрикос аватар авокадо автокран автоном авторитаризм автосамосвал агонист агрегаци админ адмирал аккорд аккордеон акробат акробатик актив акциз аллел ' +
  'алмаз амбиц аметист амортизатор анаконда аналог ананас ангин андерграунд анеми ансамбль антагонист антенн антидепрессант антисемитизм антисептик ' +
  'антракт апартейд апельсин апоптоз апостиль апостол априори арбитр арматур артель артиллер артиллери артист артрит артроз архитектор ассоциац ассоциаци ' +
  'астма астроном аудитор аукцион афиш аэробик аэрозол бадминтон бактер баланс балерин балет банан банкомат баптист барабан басс батерей бейсбол ' +
  'бестселлер бетон бизон бильярд бинт биосинтез бифштекс блюз бойкот борщ боулинг брифинг брокколи бронхит брэнд бульдозер буфер бэйсбол вазелин ' +
  'валютчин ванил вектор взвод винегрет винил виолончель водевиль вокал гайморит галерей гандбол гантель гармони гармоник гарнизон гастрит гастроскоп ' +
  'гедонизм гейм гели гелий гемоглобин гемодиализ генералиссимус генератор генерац генераци геодези гепатит гербицид герцог гетерозигот гетто гибрид ' +
  'гигант гигиен гидравлик гидрат гидрогеологи гидродинамик гидроксид гидроксил гидролиз гидрологи гидростатик гидрофоб гимнастик гинеколог гиперинфляц ' +
  'гиперинфляци гипертензи гликол глицерол глюкоз гольф гомеостаз гомозигот гомолог гомологи госпиталь готик гравитаци гранат графен график губерн гумус ' +
  'дартс дебет дебют декларац деклараци дерби дериватив дерматолог десктоп детерминизм дефляц дефляци деформац деформаци диагональ диаграмм диалог ' +
  'диаметр диаспор дивизион динамит династи диод дипломати дипломатч дирижер дирижёр диспансер диссертац диссертаци дифференциал домкрат донат драйв ' +
  'драма драфт дрейф дуализм душ дуэль жаваскрипт жанр желатин желе жихад жонглёр застав зигзаг зомби зумба иероглиф изотоп иммунитет император импичмент ' +
  'инаугурац ингибитор индекс инжир инкассатор инновац инноваци инсектицид институц институци интеграл интеграц интеграци интерполяци интерфейс интерфэйс ' +
  'интрузив инъекц иудаизм иудей йод кадет казино кактус калори кальци кампус канал капитал капсул карамель карбюратор кардиограмм кардиологи карикатур ' +
  'картинг каскад кассчин квант квартал квот кейс керамик кернел киви кимоно клавесин клавиатур клан клапан кларнет класс классификац классификаци ' +
  'классицизм клиент клон клоун коалиц ковбой кодеин кодон кокаин кокос коллаген коллеги комбайн комеди комедиан комик комиссариат коммун композитор ' +
  'компрессор конвейер конвекц конвекци конвенц конвенци конденсатор конденсац конденсаци кондитер кондиционер консерватор консол конструкц конструкци ' +
  'контракт контроллер контроллёр конус конфедерац конфедераци концентрац концентраци концепц концепци концесс концлагерь координат корвет кориц корнер ' +
  'корпорац косметолог космополит котлет кофактор коэффициент кран кратер крекер крикет криптограф кросс кроссфит круассан кубизм куратор курсант кхмер ' +
  'кэш кёрлинг лаборатор лава лактат ламинат легион лейбл лейкеми лектор либретто лидер ликвид ликёр лимон лимонад лимузин линолеум лобби локатор локус ' +
  'магистр магма магнат магнетит майор макет малахит манга манго мандарин маневр манеж манифест маргарин маржин маркер маркиз мармелад матрикс матриц ' +
  'мафи маффин машинист мегафон медиа мелоди мелодрам меморандум металлург метамфетамин метод метрик метрополитан микориза микроклимат микроскопи ' +
  'милитарист миллиард мина минарет минералоги миномёт митохондри мобайл модуляци мозаик монарх монархист монетаризм мониторинг монополи морфин мотив ' +
  'мотивац мотиваци мутац мутаци мюзикл мюсли навигац навигаци наноматериал насос натурализм натуралист натюрморт нацизм невролог неврологи нейтрон ' +
  'нематод неолиберал неонацист нинжа нитроглицерин нокаут нокдаун нуклеозид оксалат окулист олигарх олигополи омбудсмен омлет онкологи опер оперетт ' +
  'опиоид опиум оппозиц оппортунист опцион орбитал оркестр ортопед остеохондроз офсайд падишах пакт панк парад парадигм параллелизм паритет паркур ' +
  'парламентч партитур партнер партнёр пассив патоген педиатр пейзаж периметр персик пирамид пиролиз плазма плазмид планктон пластмасс плейстоцен плит ' +
  'плюрализм подшипник покер полимераз полимераза полиуретан полиэстер полиэфир полк популизм популяц популяци портал портрет поршень президиум премьер ' +
  'пресс префектур призм прокси пролетариат промоутер проректор протеин протекторат протон профиль психиатр психоанализ психолог пудинг пулемёт пульс ' +
  'пэйнтбол радиатор радиус рапс ратификац раунд реакц регби редуктор резидент резин резонатор рейс рекомбинаци ректор реле ремикс репертуар репликаци ' +
  'реппер ретривер роль ром рот саксофон самсара самурай санитар санкц саундтрак сахароз секундомер сенат сенатор сенсор сепаратор сет сидр силикон ' +
  'символизм симуляц симуляци синагог сингл синоним синтаза синтезатор сионизм сионист сироп скан скейтборд скульптор скульптур слалом смузи сноуборд ' +
  'сополимер софтвэр спарринг спартакиад спектр спектроскопи спикер спонсор спринт стоматолог стратег стрептококк стриминг структур сюрреализм сюрреалист ' +
  'таксон такт талент тамирчин тариф текил тектоник телесериал тензор тент теологи терапевт термит термопластик террор тирамису томографи торнадо ' +
  'тоталитаризм тотем трагеди трактат трактор транзистор транскриптаз транскрипц транскрипци транспортер трансформатор трансформер трасс траст трафик ' +
  'траффик трек тренажер тренажёр трест трибун триллер триллион тромбин турбин турнир унитаз уран уролог факультет фанер фармакологи фельдмаршал феминизм ' +
  'феминист фен фехтовани фиксаци филармони филологи фильм фильтр флейт флюорографи фокус фолк фонд фонем форвард формальдегид фосфат фотон фракц ' +
  'франчайзинг фрапп фрейм фреск фунгицид функц фургон футзал фьорд фьючерс фэн хаос херцог хирург хлор холдинг холестерин хор хост хром цемент цензур ' +
  'цилиндр цирк цитозол цитокин черкес шариат шасси шланг шогун шприц штанг штепсель штраф штурман эвенк эволюц эволюци экипаж экран экскаватор экспедиц ' +
  'экспедици экспрессионизм электрод электрокардиограмм элит эмбарго эмпиризм эпистемологи эскиз эссэ эстафет этимологи этнологи эхографи эшелон юпитер ' +
  'биоиндикатор разряд мнемосхем катетер стабилитрон медиатор тамбур полисом таймер ракель анизотропи изотропи зондолт коллатерал хроматограф ' +
  'изолини изохиет изосейст сейсм сейсмологи шунт радиант позиц профил флаттер вагус триад диад каротид эффектор дайк одорант аносми вириал цетан валгус ' +
  'варус морул дроссель битум афази зигот анероид элеватор баобаб акаци дренаж трихограмм анаген катаген телоген ламина субдураль эпидураль крипт термик ' +
  'морен пульп анкер нанотүүр радиологи радиолог дерматом биоэтанол биодизель сагиттал фронталь грануляц гломерул иммерс патч вольтамметр мегаомметр ' +
  'аудиограмм жалюзи гигрометр тонометр тахометр спидометр пармезан пенне смүүти маринад моцарелла чеддер рикотта маскарпоне гауда ризотто лазанья ' +
  'равиоли ньокки хумус фалафель тортилья буррито сальса гуакамоле тофу васаби сашими темпура чатни куркума кориандр базилик орегано розмарин тимьян ' +
  'шафран кардамон мускат эстрагон паприка бульон антрекот бекон салями паштет суфле профитроль бисквит чизкейк брауни капкейк панкейк зефир марципан ' +
  'пралине трюфель сорбет мартини текила вермут шардоне мерло каберне лагер американо макиато фраппе фрезер демонтаж каркас гипсокартон герметик эпоксид ' +
  'пенопласт инжектор стартер кардан суспенз статор тиристор варистор контактор изолятор фланец бойлер экономайзер деаэратор скруббер дозатор миксер ' +
  'экструдер гранулятор гильотин тельфер кардиограф эхограф маммограф флюорограф колоноскоп лапароскоп бронхоскоп офтальмоскоп отоскоп стетоскоп ' +
  'фонендоскоп дефибриллятор ингалятор ингаляц небулайзер глюкометр пульсоксиметр энцефалограмм миограмм маммографи спирометри допплер диагностик прогноз ' +
  'кардиолог нефролог онколог гематолог эндокринолог ревматолог венеролог офтальмолог отоларинголог неонатолог анестезиолог реаниматолог реанимац патолог ' +
  'патогенез этиологи эпидемиолог иммунологи аллерголог фармаколог нейрохирург травматолог нейромедиатор допамин норадреналин ацетилхолин тироксин ' +
  'пролактин лептин грелин гистамин гепарин варфарин диклофенак амоксициллин цефтриаксон метронидазол метформин преднизолон дексаметазон анальгин моноцит ' +
  'глюкоза фруктоза лактоза сахароза липаз протеаз рибонуклеаз центриол эмбрион плацент амнион мезодерм бластул гипофиз гипоталамус таламус гиппокамп ' +
  'амигдал ретикуляр саркома карцином аденом глиом химиотерапи фибром холецистит аппендицит нефрит пиелонефрит уретрит простатит пневмони туберкулёз ' +
  'синусит фарингит отит миопи астигматизм псориаз эмболи аритми тахикарди брадикарди гипотони ишеми миокард эндокард перикард эпилепси невралги деменц ' +
  'шизофрени остеопороз артроскопи сальмонелл лептоспир хламиди гонорея сифилис папиллом герпес эбола магнетизм поляризац осцилляц адрон антиматери ' +
  'радиоактив энтропи кондукц коррози гидрокарбонат пропан толуол эстер амид реагент титрант сорбент дистилляц ректификац гель деривац ромб гипербол ' +
  'пермутац квартиль перцентиль гистограмм гипотез геометри тригонометри эконометрик геолог габбро гнейс кварцит ортоклаз плагиоклаз биотит мусковит ' +
  'пироксен оливин галит топаз корунд молибденит гематит сфалерит галенит бентонит лигнит карст дельт лагун атолл антициклон эрози фреймворк микросервис ' +
  'бэкенд фронтенд девопс оркестрац гипервизор рекурс итератор инкапсуляц абстракц транзакц индексац сериализац токенизац аутентификац авторизац ' +
  'гидрометр тахеометр квантиль эскер андроид кернинг композит экспозиц автомиксер свитч телеметри мультиплексор кодек пиксель растр рендер анимац шейдер плоттер джойстик геймпад микроконтроллер ' +
  'актуатор амортизац дебитор кредитор эмитент аккредитив хеджинг капитализац рентабельность диверсификац девальвац ревальвац рецесс монополь олигополь ' +
  'картель лицензи роялти арбитраж юрисдикц преамбул денонсац апелляц кассац прецедент презумпц амнисти экстрадиц депортац сатир ирони эпитет аллегори ' +
  'поэм новелл мемуар сюжет композиц соната прелюди танго румба фокстрот квикстеп аллегро адажио крещендо арпеджио темп метроном скелетон пентатлон ' +
  'декатлон батут фехтован айкидо грэпплинг каяк сёрфинг дайвинг пейнтбол снукер керлинг овертайм ракетк дайк шунт темп рам мрамор вафль ' +
  'ютубер диакон кювет ооцит киназ ванадат салон ваниль нуклеофил компресс вакф бартер ' +
  'харизм букс паст шкал паренхим диффуз радиал радиаль тетанус синус текстур борт микроконтроллер момент хэш меш шлиф спор ком экватор силл бензо нейроген ' +
  'магистраль магистрал сирингомиели эктодерм энтодерм квинт кварт терц циррус стратус кумулус пикнометр дерма дисектор нейтрал нейтраль саванн регулятор осмол порц ' +
  'унитар синод изостаз гномон аналемм скарн картер пероксидаз гранулоз атрез колб бюретк пипетк биметалл гониометр премотор мирид зоопланктон фитопланктон дихромат бихромат ' +
  'артез шифер бланк турникет кома ремоделинг брутто нетто афели перигели эмульс рефлюкс друмлин арктик антарктик зимоген бластомер тератоген агрегометр шлюз модулиар ' +
  'термобатарей вольтметр микровольтметр милливольтметр амперметр антрум ботулинум гейж бронх палет ламель гемостаз клавир плазмин бензоид хиноид эндотели эндотел субэндотель суперконденсатор ' +
  'тромб тамарит нюанс хлорит казак резиденс резидентур фиброзон резорт тальк шпинель гроссуляр монтичеллит хондродит тигель альянс роботик супермодел супермодель ' +
  'деталь клинтонит эмеральдин бластоцист эквивалент изотоп фибриноген лейкоцит тромбоцит эритроцит серотонин интеграл дифференциал матриц вектор тензор скаляр '+
  'катод анод ион катион анион изомер мономер олигомер катализатор катализ электролит электролиз магма лава метеорит астероид галактик квазар пульсар нейтрон позитрон кварк бозон фермион '+
  'митохондри рибосом хромосом лизосом цитоплазм хлоропласт мейоз митоз аллел генотип фенотип мутац рецептор антиген нейрон аксон дендрит синапс интерферон титр бланш апоптозис апоптоз рибозим фермент фолликул стратиграфи аллел нуклеотид керн тимин геммул синаптик хроматид граффит бакалавриат промоутер лимфоцит ' +
  'формац гематури гематурия эксон экзон интрон кохомологи гомологи пептид полипептид иммуноглобулин цистин цистеин энтероцит гепатоцит астроцит остеоцит адипоцит кератиноцит фагоцит макрофаг кроссовер метаболизм ' +
  'папирус глютен банан рибоз дезоксирибоз уридин аденин гуанин цитозин плазмон фонон экситон изоморфизм гомоморфизм топологи алгебр полином логарифм экспонент синусоид косинус тангенс асимптот гипотенуз катет медиан биссектрис генератив аппендикс протеом геном функтор гомотопи петрографи гипероксалури ретротранспосон ретротранспозон изоформ нейропластик симплициал мочевин индивид маржинал вэйп лайм фрагмент домэйн домайн ортонормаль ортогональ интерполяц экстраполяц спектрограм аудит кофеин даун лобби'
).split(' ')
export const _LOAN = LOAN
const LOAN_ADDED = new Set() // давтамжийн жагсаалтад байгаагүй: монгол бичгээс хөрвүүлэхэд түгээмэл үгээс түрүүлэхгүй
for (const w of LOAN) if (w.length >= 5 && !FREQ.has(w)) { FREQ.set(w, 20); LOAN_ADDED.add(w) }
for (const [w, f] of [['генийн', 80], ['генийг', 30], ['генээр', 10], ['генүүд', 60]]) if (!FREQ.has(w)) FREQ.set(w, f)
// Монгол бичвэрт хэрэглэгддэг, толинд ороогүй харь үг: зөвшөөрнө, санал болгохдоо доогуур тавина
const LOAN_CAPS = new Set() // том үсгээр бичдэг нэр
for (const w of fs.readFileSync(new URL('./data/loans.txt', import.meta.url), 'utf8').split(/\r?\n/)) {
  if (!w) continue
  if (/^[А-ЯӨҮЁ]/.test(w)) { LOAN_CAPS.add(w.toLowerCase()); continue }
  LOAN_RARE.push(w)
  if (/[^аэиоөуүяеёю]а$/.test(w) && w.length > 6) LOAN.add(w.slice(0, -1)) // пропагандын
}
for (const w of LOAN_RARE) { LOAN.add(w); if (w.length >= 6 && !FREQ.has(w) && !w.endsWith('ци')) { FREQ.set(w, 3); LOAN_ADDED.add(w) } }
// Нөхцөл: гийгүүлэгчээр, эгшгээр төгссөн үндэст
const CASE_C = '(?:ын|ийн|ы|ий|ыг|ийг|д|т|ад|эд|од|өд|(?:аа|ээ|оо|өө)[ср]?|т[аэо]й|тайгаа|тэйгээ|тойгоо|руу|рүү|луу|лүү|гүй|(?:ын|ийн)х(?:аа|ээ|оо|өө)?|ы?гаа|ий?гээ|ыгоо|(?:аа[ср]аа|ээ[ср]ээ|оо[ср]оо|өө[ср]өө)|[дт](?:аа|ээ|оо|өө)|чин|чид|дах|дэх)'
const SUF_C = new RegExp('^(?:(?:ууд|үүд)?' + CASE_C + '?)$')
const SUF_V = new RegExp('^(?:г?(?:ийн|ын)|н[ыи]й?|йн|йг|г|д|т[аэо]й|тайгаа|тэйгээ|тойгоо|[аэо]?[ср]|г?(?:аа|ээ|оо|өө)[ср]?|руу|рүү|гүй|д(?:аа|ээ|оо|өө)|(?:нууд|нүүд)' + CASE_C + '?)$')
// Нөхцөлийн эгшиг үндэстээ зохицсон эсэх. Сүүлийн эгшгээр; и-ээр төгсвөл өмнөх эгшиг ч шийднэ (логистикоос, сервисээс), у бол хоёулаа (клубаас, вирусээс)
function sufFits(st, suf) {
  const v = st.match(/[аэиоөуүяёеюы]/g)?.at(-1) ?? 'а', mid = v === 'и' || v === 'у'
  let ok = { а: /[аяы]/.test(v) || (mid && /[аяу]/.test(st)), о: /[оё]/.test(v) || (mid && /[оё]/.test(st)), ө: v === 'ө' || (v === 'и' && /ө/.test(st)), э: /[эеүюиу]/.test(v) }
  let rest = suf
  const pl = /^(н?)(ууд|үүд)(.*)$/.exec(suf)
  if (pl) { // олон тооны дараа эгшиг шинээр тоологдоно: кодонуудаас
    if (pl[2] === 'ууд' ? !(ok.а || ok.о) : !(ok.э || ok.ө)) return false
    ok = pl[2] === 'ууд' ? { а: true } : { э: true }
    rest = pl[3]
  }
  if (/^тэйг?/.test(rest) && ok.ө) ok.э = true // хөлбөмбөгтэй
  const c = /[аэоө]/.exec(rest)?.[0]
  if (/ь$/.test(st) && /^[иы]/.test(suf)) return false
  if (/[жчшгкц]$/.test(st) && /^ы/.test(suf)) return false // радиологийн
  if (/и$/.test(st) && /^[иы]/.test(suf)) return false
  if (/ие$/.test(st) && /^(ий[гн]|й[гн])/.test(suf)) return /^ий[гн]$/.test(suf) // эсрэгбиеийг
  if (/[нрсмтдв]$/.test(st) && /^ий/.test(suf) && !ok.э && !ok.ө) return false // дексаметазоны
  if (suf === 'н') return /[аэоө]й$/.test(st) // дэгдээхэйн
  if (c ? !ok[c] : /[уы]/.test(rest) ? !(ok.а || ok.о) : /үү/.test(rest) && !(ok.э || ok.ө)) return false
  if (pl && pl[2] === 'ууд' && /^ий/.test(rest)) return false
  return (/[аэиоөуүяёеюый]$/.test(st) ? SUF_V : SUF_C).test(suf)
}
function loanWord(lw, L = LOAN) {
  for (let i = Math.min(lw.length, 16); i >= 2; i--) {
    const st = lw.slice(0, i)
    if (L.has(st) && (i === lw.length || sufFits(st, lw.slice(i)))) return true
  }
  // ь гээгдэнэ: госпиталь → госпиталийн, госпиталиас
  const soft = /^(.{3,})(?:ий[нг](?:хаа|хээ)?|и[аэо][срд]?|иуд(?:ын|ыг|ад|аас|тай)?)$/.exec(lw)
  return !!soft && L.has(soft[1] + 'ь')
}
// Эгшиг нь зохицоогүй нөхцөл: диабетаас → диабетээс, баскетболаас → баскетболоос
function loanFix(lw) {
  if (loanWord(lw)) return null
  for (let i = Math.min(lw.length - 1, 14); i >= 3; i--) {
    if (!LOAN.has(lw.slice(0, i))) continue
    if (/^н[аэо]{2}[ср]$/.test(lw.slice(i)) && loanWord(lw.slice(0, i) + lw.slice(i + 1))) return lw.slice(0, i) + lw.slice(i + 1) // танкнаас → танкаас
    for (const c of 'аоэ') {
      const suf = lw.slice(i).replace(/[аоөэ]/g, c).replace(/^(ы|и)(й?)(?=н)/, c === 'э' ? 'ий' : 'ы').replace(/^(ы|ий)г/, c === 'э' ? 'ийг' : 'ыг').replace(/уу/, c === 'э' ? 'үү' : 'уу').replace(/үү/, c === 'э' ? 'үү' : 'уу')
      if (loanWord(lw.slice(0, i) + suf)) return lw.slice(0, i) + suf
    }
  }
  return null
}
// Харь үгнээс үүссэн үйл үг, түүний нэр: симуляцлан, титрлэж, порцлох, титрлэлтийн
const PEOPLE = /^(чууд|чүүд)(ын|ийн|ыг|ийг|ад|эд|аас|ээс|аар|ээр|тай|тэй)?$/ // иудейчүүдийн
const LOAN_VERB = /^(?:(?:[жч]и)|[лд])(?:[аэоө]?(?:х|ж|на|нэ|но|нө|в|н|с[аэоө]н|д[аэоө]г|вал|вэл|вол|вөл|гч|лт|лтын|лтийн|лтыг|лтийг|лтад|лтэд|лтаар|лтээр|хад|хэд|хаар|хээр|хын|хийн|хыг|хийг|хгүй|хаа|хээ|х[аэоө]{2}р|х[оө]д|с[аэоө]нгүй|саар|сээр|сны|сний|чих[а-яөүё]{1,6})|[аэоө]{2}(?:д|гүй|ч|сай|сэй)|[аэоө]{2}р[аэ]й|л(?:аа|ээ|оо|өө)|м(?:аар|ээр|оор|өөр)|ъя|ъё|ье|уул[а-яөүё]{1,7}|үүл[а-яөүё]{1,7})$/
// Шинэ үеийн үйл үг: утасдах, гүүглдэх
const DENOM_D = new Set('утас гүүгл сканнер скан карт'.split(' '))
function loanVerb(lw) {
  for (let k = lw.length - 2; k >= 3; k--) if (/[лджч]/.test(lw[k]) && (k > 3 || lw.startsWith('кэш')) && (LOAN.has(lw.slice(0, k)) || (lw[k] === 'д' && DENOM_D.has(lw.slice(0, k))))) {
    const r = lw.slice(k).replace(/^(?:ж(?:уу|үү)|чи?)(?=л)/, '') // роботжуулах, глобалчлах
    if (!LOAN_VERB.test(r)) continue
    const c = /^ж[уү]/.test(lw.slice(k)) ? (sufFits(lw.slice(0, k), 'ууд') ? 'а' : 'э') === (lw[k + 1] === 'у' ? 'а' : 'э') ? null : 'x' : /[аэоө]/.exec(r)?.[0]
    if (!c || (c !== 'x' && sufFits(lw.slice(0, k), c + c + 'р'))) return true
  }
  return false
}
function extraWord(lw) {
  if (/^авлигы[нг](?:хаа)?$/.test(lw)) return true // Авлигын эсрэг хууль: албан ёсны бичлэг
  if (EXTRA.has(lw) || loanWord(lw) || loanVerb(lw)) return true
  // мартчихуузай, өвдчихүүзэй
  const uz = lw.match(/^(.{2,}?)(чих)?(уузай|үүзэй)$/)
  if (uz && (uz[3] === 'уузай' ? ['а', 'о'] : ['э', 'ө']).some((v) => hs.spell(uz[1] + (uz[2] ? 'чихс' + v + 'н' : v + v + 'д')))) return true
  const pp = lw.search(/ч(уу|үү)д/)
  if (pp > 3 && LOAN.has(lw.slice(0, pp)) && PEOPLE.test(lw.slice(pp)) && sufFits(lw.slice(0, pp), lw[pp + 1] === 'ү' ? 'ээр' : 'аар')) return true
  // толгойноос, могойноос, гахайнаас: үл мэдэгдэх н
  if (/(?:айнаас|ойноос)$/.test(lw) && (FREQ.get(lw.slice(0, -4)) ?? 0) >= 100 && hs.spell(lw.slice(0, -4) + 'г' + lw.slice(-3))) return true
  // үндэс + дагавар: бүх хуваалтыг шалгана (авлига+аас, блог+чид)
  for (let i = 2; i < lw.length; i++) {
    // эгшгээр төгссөн үндэс дагавартай нийлнэ: авлига+аас → авлигаас
    if (!EXTRA.has(lw.slice(0, i)) && !('аэоө'.includes(lw[i]) && EXTRA.has(lw.slice(0, i + 1)))) continue
    const rest = lw.slice(i)
    if (/[жчшгкц]$/.test(lw.slice(0, i)) && /^ы/.test(rest)) continue
    if (EXTRA_SUFFIX.test(rest) || EXTRA_VERB.test(rest)) return true
  }
  return false
}
// Харь үгийн бодит тоо: санал болгоход хөлбөмбөг, инфляцийг мэт үг дутахгүй
for (const [w, f] of KNOWN) if (w.length >= 5 && (!FREQ.has(w) || LOAN_ADDED.has(w)) && extraWord(w)) { FREQ.set(w, Math.min(5000, Math.max(f, FREQ.get(w) ?? 0))); LOAN_ADDED.add(w) }

const spellCache = new Map()
const particleFor = (w) => !/[аоуяёы]/.test(w) ? (/[аэиоөуүыяеё][аэиоөуүый]$/.test(w) ? 'юү' : 'үү') : (/[аэиоөуүыяеё][аэиоөуүый]$/.test(w) ? 'юу' : 'уу')
function rawSpell(w) {
  let r = spellCache.get(w)
  if (r === undefined) {
    r = extraWord(w.toLowerCase()) || hs.spell(w) || (w.length > 2 && w[0] !== w[0].toLowerCase() && loanWord(w.toLowerCase(), LOAN_CAPS))
    if (spellCache.size > 100000) spellCache.clear()
    spellCache.set(w, r)
  }
  return r
}

// "өсч", "үүсчээ" зэрэг -ч хэлбэр: "өсөж" зөв бол зөв гэж үзнэ
function spell(w) {
  if (rawSpell(w)) return true
  const m = w.match(/^(.*с)ч(.*)$/i)
  if (m) {
    for (const v of 'аэоө') if (rawSpell(m[1] + v + 'ж' + m[2])) return true
    if (rawSpell(m[1] + 'ж' + m[2])) return true // дуусчээ (толинд дуусжээ)
  }
  // -тэйгээ: өөртэй зөв бол өөртэйгээ зөв (толинд зарим үгэнд л байдаг)
  const r = w.match(/^(.{2,}т[аэоө]й)(гаа|гээ|гоо|гөө)$/i)
  if (r && r[2][1] === r[1].at(-2) && rawSpell(r[1])) return true
  // эзэмшигчиддээ: эзэмшигчид зөв бол
  const pl = w.match(/^(.{3,}гчид)(даа|дээ)$/i)
  if (pl && rawSpell(pl[1])) return true
  // компьютерынхаа, процессынхаа: харь үгэнд -хаа ч хэрэглэдэг
  const lh = w.match(/^(.*е[^аоуө]*ын)хаа$/i)
  if (lh && rawSpell(lh[1])) return true
  // Үйлдүүлэх хэв -га-: хагарах зөв бол хагаргадаг, хагаргаж зөв (толинд зарим нь л байдаг)
  const c = w.match(/^(.{3,}[лр])г([аэоө])(х|ж|на|нэ|но|нө|даг|дэг|дог|дөг|сан|сэн|сон|сөн|аад|ээд|оод|өөд|ах|эх|ох|өх|в)$/i)
  if (c && (c[3].length < 2 || c[3].includes(c[2]) || !/[аэоө]/.test(c[3])) && rawSpell(c[1] + c[2] + 'х')) return true
  return false
}

// Жигнэсэн засварын зай (Damerau-Levenshtein): монгол алдааг хямд үнэлнэ
let NV = 0.55
const NEAR_V = new Set(['үө', 'өү', 'уо', 'оу', 'эи', 'иэ', 'ао', 'оа']) // түрийн → төрийн
const NC = 0.55, NEAR_C = new Set(['гх', 'хг', 'зж', 'жз', 'цч', 'чц', 'вб', 'бв']) // жүүн → зүүн
function subCost(a, b) {
  if (a === b) return 0
  if (confuse.has(a + b)) return 0.35
  if (adjacent(a, b)) return 0.6
  if (NEAR_V.has(a + b)) return NV
  if (NV < 0.8 && NEAR_C.has(a + b)) return NC
  if (VOWELS.has(a) && VOWELS.has(b)) return 0.8
  return 1
}
function indelCost(s, i, c) {
  // s дотор i байрлалд c тэмдэгт нэмэх/хасах үнэ
  if (s[i - 1] === c || s[i + 1] === c) return 0.3 // давхар үсэг: сургуль→сургууль, ажилаж→ажиллаж
  if (c === 'ь' || c === 'й' || c === 'ъ') return 0.4
  if (VOWELS.has(c)) return 0.5 // жийргэвч эгшиг: засагийн→засгийн
  return 1
}
function wdist(a, b) {
  const n = a.length, m = b.length
  const d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = 1; i <= n; i++) d[i][0] = d[i - 1][0] + indelCost(a, i - 1, a[i - 1])
  for (let j = 1; j <= m; j++) d[0][j] = d[0][j - 1] + indelCost(b, j - 1, b[j - 1])
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      let v = Math.min(
        d[i - 1][j] + indelCost(a, i - 1, a[i - 1]),
        d[i][j - 1] + indelCost(b, j - 1, b[j - 1]),
        d[i - 1][j - 1] + subCost(a[i - 1], b[j - 1]),
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 0.5)
      d[i][j] = v
    }
  }
  return d[n][m]
}

// Үгийг алдаа гэж тэмдэглэх эсэхэд: ойр эгшгийг хямд тооцохгүй (Райан: "район" биш, Вонг: "Ванг" биш)
function strictDist(a, b) {
  NV = 0.8
  const r = wdist(a, b)
  NV = 0.55
  return r
}

// Нэг алхмын засвараар гарах бүх хувилбар
function edits1(w) {
  const out = new Set()
  for (let i = 0; i <= w.length; i++) {
    const L = w.slice(0, i), R = w.slice(i)
    if (R) out.add(L + R.slice(1))
    if (R.length > 1) out.add(L + R[1] + R[0] + R.slice(2))
    for (const c of ALPHABET) {
      out.add(L + c + R)
      if (R) out.add(L + c + R.slice(1))
    }
  }
  out.delete(w)
  return out
}
// Андуурдаг үсгийг 3 хүртэл солих
function confusionVariants(w) {
  const pos = []
  for (let i = 0; i < w.length; i++) for (const c of CONF[w[i]] ?? []) pos.push([i, c])
  const res = new Set()
  const rec = (k, s, depth) => {
    if (depth > 0) res.add(s)
    if (depth === 3) return
    for (let t = k; t < pos.length; t++) {
      const [i, c] = pos[t]
      if (s[i] !== w[i]) continue
      rec(t + 1, s.slice(0, i) + c + s.slice(i + 1), depth + 1)
    }
  }
  if (pos.length <= 14) rec(0, w, 0)
  return res
}

// Хямд засварууд: андуурдаг үсэг, давхар үсэг, эгшиг/ь/й нэмэх-хасах
const CHEAP_INS = 'аэиоөуүыйь'
function cheapEdits(w) {
  const out = new Set()
  for (let i = 0; i <= w.length; i++) {
    const L = w.slice(0, i), R = w.slice(i)
    if (R) {
      if (VOWELS.has(R[0]) || R[0] === 'ь' || R[0] === 'й' || R[0] === L.slice(-1) || R[0] === R[1]) out.add(L + R.slice(1))
      for (const c of CONF[R[0]] ?? []) out.add(L + c + R.slice(1))
      out.add(L + R[0] + R)
    }
    for (const c of CHEAP_INS) out.add(L + c + R)
  }
  out.delete(w)
  return out
}

function matchCase(src, w) {
  if (src === src.toUpperCase() && src.length > 1) return w.toUpperCase()
  if (src[0] === src[0].toUpperCase()) return w[0].toUpperCase() + w.slice(1)
  return w
}

// Дагаварын түгээмэл алдаа: гэрын→гэрийн, хотийн→хотын, компаний→компанийн, шалгалд→шалгалт
const SUFFIX_RATIO = +(process.env.SUFFIX_RATIO ?? 20)
const CSUF = '(на|нэ|но|нө|сан|сэн|сон|сөн|даг|дэг|дог|дөг|сны|сний|снаас|снээс|сныг|снийг|тал|тэл|хгүй|сангүй|сэнгүй)'
const VSHIFT = new RegExp(`([^аэоөиуүыйь])([лрг])([аэоө])${CSUF}$`)
const VSHIFT_V = new RegExp('([^аэоөиуүыйь])([лр])([аэоө])[вб]([аэоө]л)$')
const IVERB = new RegExp(`([^аэоөиуүыйь])и${CSUF.replace('(', '(лаа|лээ|лоо|лөө|вал|вэл|бал|бэл|')}$`)
const IMP = /(?:[ая]я|[ьъ][яеё]|[эъ]е)$/
const SUFFIX_RULES = [
  // ж, ч, ш, г, к-ийн ард ямагт -ийн/-ийг: дараагын→дараагийн, мужын→мужийн, америкын→америкийн
  [/([жчшгк])ын$/, '$1ийн', 5], [/([жчшгк])ынх(ан|аа)$/, (m, a, b) => a + 'ийнх' + b, 5], [/([^аэиоөуүыйь])ьлц(?:ая|ъая|ья)$/, '$1илцъя'], [/([^аэиоөуүыйь])ьлц/, '$1илц'], [/лц(ая|ъая|ья)$/, 'лцъя'], [/([^аэиоөуүыйь])[аэоөи]([лр])х([аэоө])\3([рсд])$/, '$1$2$3х$3$3$4'], [/([жчшгк])ыг$/, '$1ийг', 5],
  [/^(нэг)үн$/, '$1эн', 5], [/^бэрэн$/, 'бүрэн', 5], [/^(байнг)ийн$/, '$1ын', 5], [/^(санхүүжилт)ын$/, '$1ийн', 5], [/^(тохижилт)ийн$/, '$1ын', 5],
  [/ын$/, 'ийн'], [/ийн$/, 'ын'], [/ыг$/, 'ийг'], [/ийг$/, 'ыг'],
  // -ийн/-ийг нь ж, ч, ш, г, и, ь-ийн ард л: малийн→малын, номийг→номыг (сэжиглэхэд бага харьцаа хангалттай)
  [/([^жчшгиьйкх])ийн$/, '$1ын', SUFFIX_RATIO], [/([^жчшгиьйкх])ийг$/, '$1ыг', SUFFIX_RATIO],
  [/ий$/, 'ийн'], [/ы$/, 'ын'], [/ны$/, 'ний'], [/ний$/, 'ны'], [/д$/, 'т'], [/т$/, 'д'],
  // захиран хүсэх: уулзая/уулзья→уулзъя, ирэе/үзъе→ирье/үзье, болья→болъё, хийя→хийе (толь аль нь зөвийг шийднэ)
  [IMP, 'ъя'], [IMP, 'ье'], [IMP, 'ъё'], [/йя$/, 'йе'],
  // далд г: цалинаа→цалингаа, цалинийн→цалингийн
  [/н(аа|ээ|оо|өө)$/, 'нг$1'], [/ний(н)?$/, 'нгийн'],
  // гэрэнд→гэрт, хотонд→хотод
  [/лт([аэоө])нд$/, 'лт$1д', SUFFIX_RATIO], [/лт([аэоө])нд([аэоө]{2})$/, 'лт$1д$2', SUFFIX_RATIO], [/([^аэиоөуүыйь])[аэоө]нд([аэоө]{2})$/, '$1д$2', SUFFIX_RATIO],
  [/([^аэиоөуүыйь])[аэоө]нд$/, '$1т', SUFFIX_RATIO], [/([аэоө])нд$/, '$1д', SUFFIX_RATIO],
  [/өөрөй$/, 'өөрэй', SUFFIX_RATIO], [/лт([аэоө])нд$/, 'лт$1д', 2],
  // ажилчидын → ажилчдын, төгрөгний → төгрөгийн, цагны → цагийн, хэрэгтэе → хэрэгтэй
  [/чид(ын|аас|аар|ыг|ад)$/, 'чд$1', SUFFIX_RATIO], [/чид(ийн|ээс|ээр|ийг|эд)$/, 'чд$1', SUFFIX_RATIO], [/([гк])(ний|ны)$/, '$1ийн', 5], [/т([аэо])е$/, 'т$1й', 5],
  // давхар олон тоо: охидууд→охид
  [/ид(ууд|үүд)$/, 'ид', SUFFIX_RATIO],
  // гийгүүлэгчээр төгссөн үгийн илэрхий бус н: нэрний→нэрийн, номны→номын
  [/([^аэиоөуүыйьнг])ний$/, '$1ийн'], [/([^аэиоөуүыйьнг])ны$/, '$1ын'],
  // ь-ээр төгссөн үг + л-тэй дагавар: хуваарьлах→хуваарилах, сургаальласан→сургаалиласан
  [/ьл([аэоө])/, 'ил$1'],
  // ж, ч, ш-ээр төгссөн далд н-тэй үг: гудамжийн→гудамжны
  [/([жчш])ийн$/, '$1ны'],
  // -даг/-дэг/-дог + нөхцөл: эгшиг гээгдэнэ (болдогоос→болдгоос, хийдэгээр→хийдгээр)
  [/д[аэоө]г(аас|ээс|оос|өөс|аар|ээр|оор|өөр|ийн|ийг)$/, 'дг$1'],
  // гийгүүлэгчээр эхэлсэн нөхцөлийн өмнө эгшиг шилжинэ: эхлэнэ→эхэлнэ, батласан→баталсан, мэдрэнэ→мэдэрнэ
  [VSHIFT, '$1$3$2$4'], [VSHIFT, '$1и$2$4'], [VSHIFT_V, '$1$3$2б$4'], [VSHIFT_V, '$1и$2б$4'],
  // л, р, м, н-ийн ард -бал/-бэл: хэлвэл→хэлбэл, тулвал→тулбал
  [/([лрмн])в([аэоө]л)$/, '$1б$2'],
  // -их үйл үг: солисон→сольсон, танидаг→таньдаг, хожино→хожно, уншисан→уншсан
  [IVERB, '$1ь$2'], [IVERB, '$1$2'],
  // эгшиг гээгдсэн үндэс + далд н-тэй харьяалах: хуудсын→хуудасны
  [/([^аэиоөуүы])([бвгдзклмнпрстфхц])ын$/, '$1а$2ны'], [/([^аэиоөуүы])([бвгдзклмнпрстфхц])ын$/, '$1о$2ны'],
  [/([^аэиоөуүы])([бвгдзклмнпрстфхц])ийн$/, '$1э$2ний'], [/([^аэиоөуүы])([бвгдзклмнпрстфхц])ийн$/, '$1ө$2ний'],
  // -сан/-сэн + харьяалах: болсоны→болсны, хийсэний→хийсний
  [/с[аэоө]н(ы|ий)$/, 'сн$1'],
  // сул үг залгасан: юмдаа→юм даа, биздээ→биз дээ
  [/^(юм|биз|шүү|байна|байгаа)(даа|дээ|доо|л)$/, '$1 $2'],
]

// у/ү, о/ө-г бүхэлд нь солих хувилбарууд (тус тусдаа ба хамтад нь)
// Орос гараар у/о-г хэсэгчлэн ү/ө болгох бүх хувилбар (давтамжийн жагсаалтаас): дургуй→дургүй, руугээ→рүүгээ
function ruVariants(w, minF = 20) {
  const pos = []
  for (let i = 0; i < w.length; i++) if (w[i] === 'у' || w[i] === 'о') pos.push(i)
  const out = new Set()
  if (!pos.length || pos.length > 10) return out
  for (let mask = 1; mask < 1 << pos.length; mask++) {
    const a = [...w]
    pos.forEach((i, b) => { if (mask & (1 << b)) a[i] = a[i] === 'у' ? 'ү' : 'ө' })
    const v = a.join('')
    if ((FREQ.get(v) ?? 0) >= minF) out.add(v)
  }
  return out
}
function keyboardSwaps(w) {
  const out = new Set()
  const variants = (s, a, b) => [s.replaceAll(a, b), s.replaceAll(b, a)]
  for (const x of variants(w, 'у', 'ү')) {
    out.add(x)
    for (const y of variants(x, 'о', 'ө')) out.add(y)
  }
  // Латинаар бичдэг зуршлаас u→ө: мунгу→мөнгө, учигдур→өчигдөр
  const uo = w.replaceAll('у', 'ө')
  out.add(uo)
  out.add(uo.replaceAll('о', 'ө'))
  // Латин ia/iu/io → я/ю/ё: иагаад→яагаад, иум→юм, иалгаа→ялгаа
  if (/[иый][ауо]/.test(w)) out.add(w.replace(/[иый]а/g, 'я').replace(/[иый]у/g, 'ю').replace(/[иый]о/g, 'ё'))
  // ө-тэй үгийн захирах төлөв: огоорой→өгөөрөй→өгөөрэй
  for (const v of [...out]) if (/өөрөй$/.test(v)) out.add(v.replace(/өөрөй$/, 'өөрэй'))
  out.delete(w)
  return out
}

// Hunspell дагаварын дүрмээр "зөв" гэж үзсэн ч бодит хэрэглээнд байдаггүй хиймэл үгсийг
// (очизно, хуудууд, Маргаг) харуулахгүй: бодит текстэд гардаг үгийг л санал болгоно
const CHEAP_MIN = +(process.env.CHEAP_MIN ?? 100)
const NEAR = process.env.NEAR === '1'
const E_GEN = 0.9, E_TAI = 0.6
const E_TAIL = 0.3, E_VOL = 0.5, CP_SHOW = 0.5
const poolCache = new Map() // үг → [[санал, оноо]]: хөрш үгээр дахин эрэмбэлэхэд
const RK_SHOW = +(process.env.RK_SHOW ?? 4)
const CP_MAX = +(process.env.CP_MAX ?? 2), CP_L = 0.1, CP_F = 0.2, CP_V = 0.3, CP_D = 0.3, CP_G = 0.2, CP_P = 0.1, CP_C = 6
// Саналын эрэмбийг суралцсан жингээр (data/rank.json, scripts/fit-rank.mjs): үсгийн зөрүүний төрөл, давтамж, хөрш үг
export const rankTrace = { f: null }
const bareForm = (x) => x.toLowerCase().replace(/(.)\1/g, '$1').replace(/ь/g, '').replace(/ч$/, 'ж')
const ruForm = (x) => x.replace(/ө/g, 'о').replace(/ү/g, 'у') // орос гар: төлөө, толоо
function editKind(a, b) { // a бичсэн, b санал
  const n = a.length, m = b.length, o = new Array(13).fill(0)
  let i = 0, j = 0
  while (i < n && i < m && a[i] === b[i]) i++
  while (j < n - i && j < m - i && a[n - 1 - j] === b[m - 1 - j]) j++
  const x = a.slice(i, n - j), y = b.slice(i, m - j)
  if (x.length === 1 && y.length === 1) o[confuse.has(x + y) ? 0 : KEY_NEAR.has(x + y) ? 1 : VOWELS.has(x) && VOWELS.has(y) ? 2 : VOWELS.has(x) === VOWELS.has(y) ? 3 : 4] = 1
  else if (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]) o[5] = 1
  else if (!x && y.length === 1) o[y === b[i - 1] || y === b[i + 1] ? 6 : VOWELS.has(y) || y === 'ь' || y === 'й' ? 7 : 8] = 1
  else if (!y && x.length === 1) o[x === a[i - 1] || x === a[i + 1] ? 9 : KEY_NEAR.has(x + a[i - 1]) || KEY_NEAR.has(x + a[i + 1]) ? 10 : 11] = 1
  else o[12] = 1
  return [...o, i === 0 ? 1 : 0, j === 0 ? 1 : 0]
}
const shapeFeats = (lower, x) => [strictDist(lower, x), ruForm(x) === ruForm(lower) ? 1 : 0, ruForm(x) === ruForm(lower) && !/[өү]/.test(lower) ? 1 : 0, lower.length <= x.length && x.replace(/([аэоөүу])\1/g, '$1') === lower ? 1 : 0, wdist(lower, x), ...editKind(lower, x)]
function rankFeats(pool, lower, cur, p, n, gp, gn) {
  const lg = Math.log1p, fr = pool.map(([w]) => FREQ.get(w.toLowerCase()) ?? 0), mf = lg(Math.max(...fr)), ms = Math.min(...pool.map((x) => x[1])), P = /^[а-яөүё]/.test(gp), N = /^[а-яөүё]/.test(gn), l3 = lower.length <= 3 ? 1 : 0
  if (!STEM_H) stemScore('L', '', '')
  return pool.map((e, i) => {
    const [w, s] = e, x = w.toLowerCase(), sp = x.includes(' ') ? 1 : 0, f = lg(fr[i]), st = sp ? [0, 0, 0, 0] : [stemScore('L', gp, x), stemScore('R', gn, x), stemScore('K', NB2[0], x), stemScore('M', NB2[1], x)]
    const pr = sp ? 0 : pairScore(x, gp, gn), [xa, xb] = sp ? [x.slice(0, x.indexOf(' ')), x.slice(x.lastIndexOf(' ') + 1)] : [x, x], a = P ? lg(pairCount(gp + ' ' + xa)) : 0, b = N ? lg(pairCount(xb + ' ' + gn)) : 0
    return [s - ms, s, w === cur ? 1 : 0, i === 0 ? 1 : 0, f, mf - f, fr[i] < 20 ? 1 : 0, sp, sp ? lg(pairCount(x)) : 0, sp && !pairCount(x) ? 1 : 0, sp ? lg(Math.min(FREQ.get(xa) ?? 0, FREQ.get(xb) ?? 0)) : 0, sp ? Math.min(xa.length, xb.length) : 0, ctxPmi(x, p, n), verbCtx(x, p, n), sp ? 0 : gramScore(gp, x, gn), Math.max(-6, Math.min(6, pr)), a, b, ...st, st[0] + st[1] + st[2] + st[3] ? 0 : 1, !a && !b ? 1 : 0, bareForm(x) === bareForm(lower) ? 1 : 0, x.length - lower.length, l3 * f, l3 * (s - ms), lower.length, ...(e[2] ??= shapeFeats(lower, x))]
  })
}
// Хоёр алдаатай үг (вана → байна, улцдаг → уулздаг): хоёр алхам зайтай түгээмэл үгсийг саналын санд нэмнэ
const wideOut = new Map(), widePools = new Map(), WP_MIN = 50, WP_N = 15
function widePool(word) {
  const lower = word.toLowerCase(), p = poolCache.get(lower), wk = wideOut.get(word)
  if (wk && wk.p === p) return wk.o
  if (!p || lower.length < 4 || lower.length > 20 || !/^[а-яёөү]+$/.test(lower)) return p
  let w = widePools.get(lower)
  if (!w) {
    const has = new Set(p.map(([x]) => x.toLowerCase())), o = [], sp = splitCands(lower).filter(([x]) => !has.has(x))
    for (const v of farWords(lower)) {
      const f = FREQ.get(v)
      if (f < WP_MIN || has.has(v)) continue
      o.push([v, wdist(lower, v) + (v[0] === lower[0] ? 0 : NEAR_C.has(v[0] + lower[0]) ? NF : 0.3) - FREQ_W * Math.log10(1 + f)])
    }
    w = o.sort((a, b) => a[1] - b[1]).slice(0, WP_N * 2).filter(([v]) => spell(v)).slice(0, WP_N).concat(sp)
    if (widePools.size > 5000) widePools.clear()
    widePools.set(lower, w)
  }
  const o = [...p.map(([v, z]) => [v, z]), ...w.map(([v, z]) => [matchCase(word, v), z])]
  if (wideOut.size > 5000) wideOut.clear()
  wideOut.set(word, { p, o })
  return o
}
// танкнаас → танкаас, тоглолтандаа → тоглолтдаа: байхгүй далд «н»
function nFix(w) {
  const m = w.match(/^(.{2,}[бвгджзклмпрстфхцчш])(?:н([аэоө]{2}с)|[аэоө]н(д[аэоө]{2}))$/)
  const x = m && m[1] + (m[2] ?? m[3])
  return x && !spell(w) && spell(m[1]) && spell(x) ? x : null
}
const splitKnown = (w, k) => { if (/^(?:хэд|ийм|тийм|нэг|хоёр)/.test(w)) return null; const [x] = splitCands(w)[0] ?? []; return x && x.split(' ').every((q) => q.length > 2) && pairCount(x) >= Math.max(60, 3 * Math.min(k, 1e6)) ? x : null }
// Наалдсан үг (ньолон → нь олон, гэрбүл → гэр бүл): хоёр хэсэг нь хоёулаа үг, хослол нь бичвэрт гардаг
function splitCands(lower) {
  const o = []
  if (lower.length < 4 || lower.length > 30) return o
  if (!PAIR_H) loadPairs()
  for (let i = 2; i <= lower.length - 2; i++) {
    const a = lower.slice(0, i), b = lower.slice(i), x = a + ' ' + b
    if (SUFFIX_WORDS.has(b) || LOOSE_SUF.has(b) || SUFFIX_WORDS.has(a)) continue
    const f = Math.min(FREQ.get(a) ?? 0, FREQ.get(b) ?? 0), c = pairCount(x)
    if (f < 3 && !(spell(a) && spell(b) && a.length > 3 && b.length > 3)) continue
    if ((a.length === 2 || b.length === 2) && Math.min(a.length === 2 ? FREQ.get(a) ?? 0 : 1e9, b.length === 2 ? FREQ.get(b) ?? 0 : 1e9) < 1000) continue
    o.push([x, 1.6 - 0.15 * Math.log10(1 + f) - 0.25 * Math.log10(1 + c)])
  }
  return o.sort((a, b) => a[1] - b[1]).slice(0, 4)
}
let RANK
function loadRank() {
  const f = new URL('./data/rank.json', import.meta.url)
  RANK = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
}
const rankScore = (q) => {
  const { m, H, mu, sd, W } = RANK, F = q.map((v, j) => Math.max(-6, Math.min(6, (v - mu[j]) / sd[j]))), oB = m * H, oV = oB + H, oS = oV + H
  let z = 0
  for (let j = 0; j < m; j++) z += W[oS + j] * F[j]
  for (let h = 0; h < H; h++) { let v = W[oB + h]; for (let j = 0; j < m; j++) v += W[h * m + j] * F[j]; if (v > 0) z += v * W[oV + h] }
  return z
}
function pickSuggestions(cands, lower) {
  const sorted = [...cands.entries()].sort((a, b) => a[1] - b[1])
  if (!sorted.length) return []
  const freqOf = (w) => {
    const parts = w.toLowerCase().split(' ')
    return Math.min(...parts.filter((p) => p.length > 1).map((p) => FREQ.get(p) ?? 0)) // "ч" сул үгийг тооцохгүй
  }
  // Википедиад ховор ярианы хэлбэр (унтлаа, ирлээ) маш ойрын засвар бол давтамжгүй ч зөвшөөрнө
  // гэхдээ ойрын бодит үг байвал хиймэл хэлбэрийг (Өнөдөр → Өнөдөөр) огт харуулахгүй
  const nearReal = sorted.some(([w]) => freqOf(w) > 0 && wdist(lower, w.toLowerCase()) <= 0.5)
  const near = (w) => NEAR && !nearReal && !w.includes(' ') && wdist(lower, w.toLowerCase()) <= 0.35
  const real = sorted.filter(([w]) => freqOf(w) > 0 || near(w))
  const pool = real.length ? real : sorted.slice(0, 2)
  const top = pool[0]
  const topFreq = freqOf(top[0])
  if (poolCache.size > 20000) poolCache.clear()
  poolCache.set(lower, pool.filter(([w, s]) => s <= top[1] + CP_MAX && freqOf(w) >= 1).slice(0, 40))
  // эгшиг давхарлах мэт маш ойрын засвар нь түгээмэл үг бол (гэжэ → гэж, гэжээ) хоёуланг нь харуулна
  const cheap = (w) => freqOf(w) >= CHEAP_MIN && wdist(lower, w.toLowerCase()) <= 0.3
  return pool
    .filter(([w, s], i) => i === 0 || (s <= top[1] + 0.6 && (near(w) || freqOf(w) * 20 >= topFreq || cheap(w))))
    .slice(0, 4)
    .map(([w]) => w)
}

// Толь зөвшөөрдөг боловч 14 сая үгт нэг ч удаа (3-аас доош) гараагүй үгийн ойрын хувилбар
// маш түгээмэл (SUSPECT_MIN+) бол тэр хувилбарыг буцаана
const SUSPECT_MIN = +(process.env.SUSPECT_MIN ?? 100)
const SUSPECT_RATIO = +(process.env.SUSPECT_RATIO ?? 200)
const EDIT_MIN = +(process.env.EDIT_MIN ?? 1000), EDIT_RATIO = +(process.env.EDIT_RATIO ?? 300), EDIT_OWN = +(process.env.EDIT_OWN ?? 15)
const EV = 'аэоөуүиы'
function vowelOrSwapEdits(w) {
  const out = new Set()
  for (let i = 0; i < w.length; i++) {
    if (i + 1 < w.length && w[i] !== w[i + 1] && w[i - 1] !== w[i] && w[i + 2] !== w[i + 1]) out.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2))
    if (EV.includes(w[i])) for (const c of EV) if (c !== w[i]) out.add(w.slice(0, i) + c + w.slice(i + 1))
  }
  return out
}
// -ийг/-ийн андуурал: дараагийн үг нь аль нэгийг нь л авдаг (номыг тухай → номын тухай, асуудлын шийдвэрлэх → асуудлыг). Жинхэнэ бичвэрээс тоолсон
const GEN_NEXT = new Set('тухай тухайд тулд хувьд талаар талаарх үед турш хүрээнд улмаас ачаар дагуу төлөө төлөөх эсрэг оронд үеэр'.split(' '))
const ACC_NEXT = new Set('хамгаалах дэмжих хангах нэмэгдүүлэх хориглоно бууруулах сайжруулах хэрэгжүүлэх ашиглах харж хараад тооцно хэлнэ уриалж өөрчлөх урьж арилгах хэмжинэ олно хөгжүүлэх шалгана хүсвэл дэмжиж яагаад батлах бэхжүүлэх тогтооно хангаж бүрдүүлэх тогтоож нэмэгдүүлж тогтоох хүсч илрүүлэх зөвлөж бүрдүүлж сонгож судлах харуулж устгах дээшлүүлэх шалгаж тодорхойлно ажиглаарай сайжруулж хязгаарлах нягталж үргэлж хараарай зогсоох хэрэгжүүлэхэд хэрэглэх танилцуулж олох бууруулахад сайжруулахад авах дагаад бууруулж эзэлж уншаарай үнэлж тайлбарлана хүргэж хангахад ойлгоход харуулах хүсэхгүй бүрдүүлнэ хөгжүүлж хамгаалахад үзвэл үзнэ сонсоод шаардаж сонгоно харуулна дарна ялгаж таних баталгаажуулах багасгах хичээж хайрлаж үзээрэй мэдээд өөрчлөхөд харна илэрхийлнэ тайлбарлаж шийдэж хязгаарлаж хадгалж бэхжүүлэхэд сэргээх оношилно мэдэрч ингэж хэмжих эмчлэх илэрхийлэх хянах шийднэ нэмэгдүүлэхэд тогтоожээ ялгана хичээгээрэй хүсжээ баримтална нэгтгэж байгуулж шинэчлэх тайлбарлах хольж арилгаж шийдвэрлэхэд тодруулах дэмжихэд харахад онцолж уншаад өгнө гаргана санаж ойлгоно үүсгэж баталж хэрэгжүүлнэ хөгжүүлэхэд олгох хангахын ангилж анхаараарай үгүйсгэхгүй арилгана хамгаалахын сэргээж тооцоод дагах устгаж засах ажиллуулж хөдөлгөж багасгаж тайлж барих эхлүүлж хааж эрчимжүүлэх хариуцна илтгэх бүтээжээ давахад асууж гүйцэтгэнэ сольж уншина хаах илрүүлнэ илтгэнэ зогсоож бэхжүүлж бэлтгэж сурч нэмэгдүүлнэ орлох тодорхойлоход эхлүүлэх баримталж байгуулах олохын ажиглаж олоход хүсэх санаарай нотлох нэрлэж ажиглаад анхаарна цогцлоох нээх хөндөж төлөөлж сааруулах хасах харьцуулж харьцуулна мөрдөнө холбоно чадавхжуулах үгүйсгэх олжээ алах туршиж чирээд илрүүлэхэд сонгоод шалгаарай устгана өөрчилнө төлөөлөх асуух зөрчих батална аваад ажиглана унтраах тойрч судална баталгаажуулж биелүүлэх хүндэлж хэрэглэхэд шалгахад солих шилжүүлэх эрчимжүүлж тэмдэглэж томилох зөрчиж ажиглах шийдэхэд хамарч үнэлнэ эсэргүүцэж'.split(' '))
// асуудлын шийдвэрлэх хэрэгтэй → асуудлыг: тусах үйл үг нэр үггүйгээр
function verbObj(n, rest) {
  return /.{2}х$/.test(n) && !/(?:гд|лд|лц|р|с|ш)[аэоөи]?х$|^(?:ир|яв|оч|суу|унт|үх|төр|зогс|хүр|хамаар|тэмц|нийц|өвд|ядар|үүс|буу|хэвт|үлд)[аэоө]?х$/.test(n) && /^\s*(?:хэрэгтэй|шаардлагатай|боломжтой)(?![а-яөүё])/.test(rest) && (FREQ.get(n) ?? 0) >= 20
}
function caseFix(w, n, rest) {
  if (w.length < 5 || !n || /^(?:харин|хэдийн|.*үеийн|өөрийн|дахин)$/.test(w) || (n === 'тухай' && /^\s*бүр/.test(rest)) || (/х$/.test(n) && w.endsWith('н') && !/^\s*(?:хэрэгтэй|ёстой|нь|гэж|гэсэн|боломж|шаардлаг|чухал|юм|болно|бол|зорилго|[.?!]|$)/.test(rest)) || !/(?:[ыи]й?)[гн]$/.test(w)) return null
  if (w.endsWith('г') ? !GEN_NEXT.has(n) : !ACC_NEXT.has(n) && !verbObj(n, rest)) return null
  const x = /^(?:үүн|түүн|хэн|эдн|тэдн)ийг$/.test(w) ? w.slice(0, -2) + 'й' : /^(?:үүн|түүн|хэн)ий$/.test(w) ? null : w.slice(0, -1) + (w.endsWith('г') ? 'н' : 'г')
  return x && (FREQ.get(x) ?? 0) >= 5 && spell(x) && spell(w) ? x : null
}
// Дараагийн (эсвэл өмнөх) үгээр нь эргэлзээгүй алдаа: хэр бүл → гэр бүл, эх зүйн → эрх зүйн, яваг хэрэгтэй → явах хэрэгтэй
const NEXT_FIX = [[/^хэр$/, /^бүл/, () => 'гэр'], [/^эх$/, /^зүй(н|д|г|тэй|гээр|нхээ)?$/, () => 'эрх'], [/^бүг$/, /^(найрамдах|сайд)/, () => 'бүгд'],
  [/[аэоөуүи]г$/, /^(хэрэгтэй|хэрэггүй|ёстой|ёсгүй|боломжтой|боломжгүй|гэж|дуртай|дургүй|тусам|үед|шаардлагатай|талаар)$/, (w) => w.slice(0, -1) + 'х', (w, n) => n !== 'гэж' && n !== 'үед' && n !== 'талаар'],
  [/^байхаа$/, /^(юу|уу|юм|ч|бол|хүн|хүмүүс|хүний|газар|байх|шүү|даа|тул|учраас|гэж|гэсэн)$/, () => 'байгаа']]
const SPLIT_FIX = Object.assign(Object.create(null), { тиймээ: 'тийм ээ', юмаа: 'юм аа', одооч: 'одоо ч', чил: 'чи л', ягаад: 'яагаад' })
// зүг үү явсан → зүг рүү, хот уу явсан → хот руу: хөдөлгөөний үйл үгийн өмнө асуух сул үг ордоггүй (сүү уу-: уух)
function dirFix(w, p, n) {
  if (!/^[уү]{2}$/.test(w) || !/^(яв|оч|ор[жсон]|ир[жсэ]|харь?[жсав]|харив|нүү|нис|гүй|буц|илгээ|яваг?уул|давш|чигл|дайр|хөдөл|зугт|алх|шилж|татагд|хандс|утасд|залг|зүтг|тэмүүл)/.test(n)) return null
  if (p.length < 3 || /(на|нэ|но|нө|[сх][аэоө]н|х|[дг][аэоө]г|[гл][аэоө]{2}|т[аэо]й|гүй)$/.test(p) || /^(сүү|цай|кофе|архи|шөл|пиво|айраг|шүүс|дарс)$/.test(p)) return null
  return (p.endsWith('р') ? 'л' : 'р') + (harmony(p) === 'back' ? 'уу' : 'үү')
}
// Тусдаа бичдэг нөхцөл өмнөх үгтэйгээ зохицох ёстой: гэр рүү → гэр лүү, хот рүү → хот руу, хот дэх → хот дахь
const BACK_FRONT = /[аоуяё].*[эөү]|[эөү].*[аоуяё]|[еюфкщцв]/ // нийлмэл, гадаад үг: эгшиг нь холимог тул дуудлагаар нь шийдэхгүй
function caseWordFix(w, p, raw) {
  const dir = /^[рл](?:уу|үү)$/.test(w)
  if (!dir && !/^(дахь|дэх|дах)$/.test(w)) return null
  if (p.length < 2 || !/^[а-яөүё]+$/.test(p) || /^[А-ЯӨҮЁ]{2,}$/.test(raw)) return null
  if (!spell(raw) && !spell(p)) return null
  if (w === 'луу' && /(н|тай|тэй|той|х|г|ж|нэг|том|хар)$/.test(p) && !/^(монгол|хот|орон)/.test(p)) return null // цагаан луу, далавчтай луу: амьтан
  const pure = !BACK_FRONT.test(p), h = pure ? harmony(p) ?? 'front' : null
  if (dir) {
    // "ар луу", "дээр" зэрэгт: р-ээр төгссөн үгийн ард л
    const l = p.endsWith('р') ? 'л' : 'р', v = h ? (h === 'back' ? 'уу' : 'үү') : w.slice(1)
    return l + v === w ? null : l + v
  }
  if (!h || /(ж|ч|аад|ээд|оод|өөд|х|гүй)$/.test(p) && !/^(олон|гурав|дөрөв|тав|хоёр|нэг|зургаа|долоо|найм|ес|арав|эх|сүх|цэцэрлэг|нийгэм)$/.test(p) && !(FREQ.get(p) >= 200 && !VERB_LIKE.test(p))) return null
  const x = h === 'back' ? 'дахь' : 'дэх'
  return x === w ? null : x
}
const VERB_LIKE = /(ж|ч|аад|ээд|оод|өөд|[аэоө]х)$/
// хүсч → хүсэж, үүсч → үүсэж: одоогийн журмаар с-ийн ард эгшиг жийрэглэж -ж залгана
function modernSch(w) {
  if (!/[аэоөуүи]р?г?м?н?л?сч$/.test(w) || w.length < 3) return null
  const b = w.slice(0, -1), vs = /[аоуяё]/.test(w) ? 'ао' : 'эө'
  let best = null, f = -1
  for (const v of vs) { const n = FREQ.get(b + v + 'ж') ?? 0; if (n > f && spell(b + v + 'ж') && (n || spell(b + v + 'х'))) { f = n; best = b + v + 'ж' } }
  return best
}
// Нийлүүлж бичсэн сул үг: гэрлүүгээ → гэр лүүгээ, юмсан → юм сан, ирхүү → ирэх үү; last: өгүүлбэрийн төгсгөл (болноо → болно оо)
// Олон тоог давхардуулсан
const DBL_PL = Object.assign(Object.create(null), { хүмүүсүүд: 'хүмүүс', хүмүүсүүдийн: 'хүмүүсийн', хүмүүсүүдийг: 'хүмүүсийг', тэдгээрүүд: 'тэдгээр', эдгээрүүд: 'эдгээр', нөхөрүүд: 'нөхөд', бидүүд: 'бид', юмбиш: 'юм биш', юмшиг: 'юм шиг', юмбол: 'юм бол', юмбайна: 'юм байна', урдхи: 'урдах', байгалын: 'байгалийн', байгалыг: 'байгалийг' })
function joinedFix(w, p, last) {
  const f = (x) => FREQ.get(x) ?? 0
  let m
  if ((m = w.match(/^(.+н[аэоө])(лээ)$/)) && f(m[1]) >= 100) return m[1] + ' лээ'
  if ((m = w.match(/^(.+н[аэоө])ш(?:т|тээ|дээ|дэ)$/)) && f(m[1]) >= 100) return m[1] + ' шүү дээ'
  if (last && (m = w.match(/^(.{2,}(?:аа|ээ|оо|өө)ч)(аа|ээ|оо|өө|даа|дээ|доо|дөө)$/)) && (f(m[1]) >= 5 || spell(m[1]))) return m[1] + ' ' + m[2]
  if (w === 'юмбээ') return 'юм бэ'
  if (w === 'юмсан') return 'юм сан'
  if (DBL_PL[w]) return DBL_PL[w]
  if ((m = w.match(/^(арван|хорин|гучин|дөчин|тавин|жаран|далан|наян|ерэн)(нэг(?:эн)?|хоёр|гурав|гурван|дөрөв|дөрвөн|тав|таван|зургаа|зургаан|долоо|долоон|найм|найман|ес|есөн)$/))) return m[1] + ' ' + m[2]
  if ((m = w.match(/^(хэн|хэнд|хэнийг|юу|юуг|юунд|хаана|хаанаас|хаашаа)ч$/))) return m[1] + ' ч'
  if ((m = w.match(/^(над|чам|түүн|бидэн|тэдэн|энэ|тэр)[рл](уу|үү)$/))) return m[1] + (m[1] === 'тэр' ? ' л' : ' р') + (harmony(m[1]) === 'back' ? 'уу' : 'үү')
  if ((m = w.match(/^(.{3,}?)[рл](?:уу|үү)г(?:аа|ээ|оо|өө)$/)) && f(w.slice(0, -3)) < 20 && f(m[1]) >= 100 && spell(m[1])) {
    const b = harmony(m[1]) === 'back'
    return m[1] + (/р$/.test(m[1]) ? ' л' : ' р') + (b ? 'уугаа' : 'үүгээ')
  }
  // Гээгдэх эгшиг: зурагаа → зургаа, аймагаас → аймгаас
  if ((m = w.match(/^(.+[^аэиоөуүыйьъеёюя])[аэоө]([гврлмнс])((?:аа|ээ|оо|өө)[рс]?(?:аа|ээ|оо|өө)?|ын|ийн|ыг|ийг)$/)) && (m[2] !== 'г' || /^(?:зур|айм|цэр|хэр|сүр)$/.test(m[1])) && !spell(w)) {
    const x = m[1] + m[2] + m[3]
    if (f(x) >= 20 && f(x) >= f(w) * 10 && spell(x)) return x
  }
  if ((m = w.match(/^(.+)х(уу|үү)$/)) && f(w) < 3 && !KNOWN.has(w)) {
    let b = null, bf = 99
    for (const x of ['', 'а', 'э', 'о', 'ө', 'и']) { const v = m[1] + x + 'х'; if (f(v) > bf && spell(v)) { b = v; bf = f(v) } }
    if (b) return b + (harmony(b) === 'back' ? ' уу' : ' үү')
  }
  if (!last) return null
  if (w === 'байхаа' && /(?:с[аэоө]н|г(?:аа|ээ|оо|өө)|д[аэоө]г|х|гүй|т[аэо]й)$/.test(p)) return 'байх аа'
  if ((m = w.match(/^(.+)н([аэоө])\2$/)) && f(w) < 20) {
    const b = m[1] + 'н' + m[2]
    if (f(b) >= 20 && [m[1] + m[2] + 'х', m[1] + 'х', b.slice(0, -2) + 'их'].some((x) => f(x) >= 20)) return b + ' ' + m[2] + m[2]
  }
  if ((m = w.match(/^(.+)([аэоө])\2р\2\2$/)) && f(m[1] + 'ын') < 20 && f(m[1] + 'ийн') < 20) {
    const x = m[1] + m[2] + m[2] + 'р' + (m[2] === 'ө' ? 'э' : m[2]) + 'й'
    if (f(x) >= 20 && f(x) > f(w) * 3) return x
  }
  return null
}
function nextFix(w, p, n) {
  // унш байна → уншиж байна, хий байсан → хийж байсан
  if (p !== 'битгий' && !/^(ор|өр|хүр|хүч)$/.test(w) && /^бай(на|сан|гаа|х|даг|гаад|лаа|в|жээ|хад|хдаа)$/.test(n) && spell(w)) {
    if (!PAIR_H) loadPairs()
    const near = (x) => pairCount(x + ' байна') + pairCount(x + ' байсан') + (/^байс?[нс]а/.test(n) ? 0 : pairCount(x + ' ' + n))
    const fw = FREQ.get(w) ?? 0, st = w.replace(/[иь]$/, '')
    let best = null, bf = 99
    if (!near(w) && (w !== 'хий' || n !== 'байх')) for (const x of [w + 'ж', w + 'ч', w + 'аж', w + 'эж', w + 'ож', w + 'өж', w + 'иж', st + 'ьж', st + 'иж']) { const f = FREQ.get(x) ?? 0; if (f > bf && f >= fw * 8 && near(x) >= 4 && spell(x)) { best = x; bf = f } }
    if (best) return best
  }
  for (const [a, b, f, ok] of NEXT_FIX) if (a.test(w) && b.test(n) && (!ok || ok(w, n))) {
    const x = f(w)
    if (x !== w && (FREQ.get(x) ?? 0) >= 100 && (FREQ.get(x) ?? 0) > (FREQ.get(w) ?? 0)) return x
  }
  if (SPLIT_FIX[w] && (w !== 'юмаа' || !n)) return SPLIT_FIX[w] // юмаа аваад явлаа: зөв
  if (w === 'малийн' && /^(тоо|мах|эм|өвч|бэлч|хаш|арьс|сүү|тэжээ|эз|хөл|ашиг|үүлд|гарал|хулгай|ноос|бүтээгд|амьд|ажил|захирагч|удам|фер)/.test(n)) return 'малын'
  if (w === 'захиргаан' && n) return 'захиргааны'
  if (/^харь(ж|сан|на|даг|лаа)$/.test(w) && /^(цонхоор|нүдээр|дурангаар|шилээр)$/.test(p)) return w.replace('ь', '')
  if (w === 'цухал' && !/^(уур|уцаар|бачим|хилэн)$/.test(p)) return 'чухал'
  return null
}
// Дуудлага ойролцоо гийгүүлэгчийг андуурсан: болз → болж, авц → авч, байхаа → байгаа
const CONS_SWAP = { г: 'х', х: 'г', з: 'ж', ж: 'з', ц: 'ч', ч: 'ц', в: 'б', б: 'в', т: 'д', д: 'т' }
// Ховор ч зөв үгс: гууль, гүн (цол), агуй, жам ёс, цох, гийх, хэсэх (тэнэх), ятуу
const CONS_OK = /^(ах(аар|аас|ын|тай|ыг|ад)$|гуул|гүн(ий|д|ээ|тэй|$)|агуй|жам(ын|$)|цох|гий[хжснг]|хий(г|гээр|н|тэй|нээс)$|хэс(эн|эж|эх|ээд|дэг|сэн)|шүүг|уйг|ахуу|харуй|горо|төрц|манз|эрг(ийг|ээс|ээр|$)|тах(и|ь|дог|сан)|тойр|баримтад|нум|ятуу|шим|цухал|зээг|хаанд|барс|цонж|ховд|бат)/
function consonantSwaps(w) {
  const out = []
  if (CONS_OK.test(w)) return out
  const own = /х([аэоө])\1$/.test(w) ? w.length - 3 : -1 // ажиллахаа больсон: зөв хэлбэр
  for (let i = 0; i < w.length; i++) if (CONS_SWAP[w[i]] && i !== own) out.push(w.slice(0, i) + CONS_SWAP[w[i]] + w.slice(i + 1))
  return out
}
const CS_MIN = 300, CS_RATIO = 300, CS_SHORT = 5000
const INS_MIN = 1000
const suspectCache = new Map()
// Өгүүлбэрийн дундах нэрд энгийн үг санал болгохгүй: Ким → Км, Тоня → Тон, Эстатиус → Статус
const nameSugs = (lower, sugs) => sugs.filter((s) => !s.includes(' ') && s.length >= 3 && (!spell(s.toLowerCase()) || (s.length >= 5 && strictDist(lower, s.toLowerCase()) <= 0.6)))
function suspicious(lower) {
  if (lower.length === 3 && !EXTRA.has(lower) && !GRAM_SKIP.has(lower) && (FREQ.get(lower) ?? KNOWN.get(lower) ?? 0) <= 3) for (const v of consonantSwaps(lower)) if ((FREQ.get(v) ?? 0) >= CS_SHORT) return v // хэж → гэж
  if (lower.length < 4 || EXTRA.has(lower) || GRAM_SKIP.has(lower) || RARE_OK.test(lower) || loanWord(lower)) return null
  if (/^(балаа|үүд(ээс|ий|нээс)|луус(ын|т|ыг|аар)|туул(аас|д|ын|ыг)|наад(ад|аас|ах)|хааргүй|хаараа?$|уусан(д|ы)|хийс(нэ|эх|эж|дэг)$)/.test(lower)) return null // үүд, луус, Туул, наад, хийсэх (салхинд): ховор ч зөв үг
  const own = FREQ.get(lower) ?? KNOWN.get(lower) ?? 0
  // дагаварын дүрэм нь хүчтэй нотолгоо тул бага харьцаа хангалттай (малийн→малын)
  if (own * SUFFIX_RATIO >= SUSPECT_MIN * 100) return null // хангалттай түгээмэл үг
  if (suspectCache.has(lower)) return suspectCache.get(lower)
  let bestW = null, bestF = 0
  const tryW = (v, maxD = 0.5, ratio = SUSPECT_RATIO) => {
    if (v === lower) return
    const f = FREQ.get(v)
    if (f >= Math.max(SUSPECT_MIN, own * ratio) && f > bestF && (maxD > 1 || (v.length >= lower.length && wdist(lower, v) <= maxD))) { bestW = v; bestF = f }
  }
  if (own * SUSPECT_RATIO < SUSPECT_MIN * 100) {
    for (const v of cheapEdits(lower)) tryW(v)
    for (const v of keyboardSwaps(lower)) tryW(v, 9) // бүх у/ү, о/ө солих нь тод шинж: холог→хөлөг
  }
  for (const [re, rep, r] of SUFFIX_RULES) if (re.test(lower)) tryW(lower.replace(re, rep), 9, r ?? SUSPECT_RATIO)
  // Хөрш хоёр үсэг солигдсон эсвэл нэг эгшиг өөр эгшгээр бичигдсэн, маш олон гардаг үг: танилцуулаг→танилцуулга, кампани→компани
  if (own <= EDIT_OWN) {
    let k = bestW ? 20 : 1 // түрийн: дүрийн биш, хамаагүй түгээмэл төрийн
    for (const v of vowelOrSwapEdits(lower)) {
      const f = FREQ.get(v)
      if (f >= Math.max(EDIT_MIN, own * EDIT_RATIO) && f > bestF * k) { bestW = v; bestF = f; k = 1 }
    }
  }
  if (!bestW && own <= EDIT_OWN) for (const v of consonantSwaps(lower)) {
    const f = FREQ.get(v)
    if (f >= Math.max(CS_MIN, own * CS_RATIO) && f > bestF) { bestW = v; bestF = f }
  }
  // маанай → манай, аймааг → аймаг: толь нийлмэл хэлбэр гэж зөвшөөрдөг ч бараг хэзээ ч бичигддэггүй урт эгшиг
  // үгийн төгсгөлийн урт эгшиг нь өөрийн нөхцөл (асуулгаа); луус, туул, наад, хээл, үүд нь өөр үг
  if (!bestW && own <= 3 && !/^(наас|хээл|хаар|саар|алдаар|хатаан|наам)/.test(lower)) for (const m of lower.matchAll(/([аэоөуү])\1/g)) {
    if (m.index + 2 === lower.length) continue
    const v = lower.slice(0, m.index) + lower.slice(m.index + 1), f = FREQ.get(v)
    if (f >= Math.max(EDIT_MIN, own * EDIT_RATIO) && f > bestF) { bestW = v; bestF = f }
  }
  // Нэг үсэг дутсан: ягаад → яагаад
  if (!bestW && own <= 3) for (let i = 1; i < lower.length; i++) for (const c of 'аэиоөуүйбвгджзлмнрстхцчшь') {
    if (c === 'с' && /^[аэоө]н$/.test(lower.slice(i))) continue // хамгаалагдан: зөв нөхцөл
    const v = lower.slice(0, i) + c + lower.slice(i), f = FREQ.get(v)
    if (f >= INS_MIN && f > bestF) { bestW = v; bestF = f }
  }
  if (suspectCache.size > 50000) suspectCache.clear()
  suspectCache.set(lower, bestW)
  return bestW
}

// Зураасаар тусад нь бичигддэг тул давтамжид орсон дагаварууд: үг гэж тооцохгүй
const SUFFIX_WORDS = new Set(['ийн', 'ын', 'ны', 'ний', 'ыг', 'ийг', 'аас', 'ээс', 'оос', 'өөс', 'аар', 'ээр', 'оор',
  'өөр', 'тай', 'тэй', 'той', 'ууд', 'үүд', 'нд', 'ид', 'ад', 'эд', 'од', 'өд', 'аа', 'ээ', 'оо', 'өө', 'ийнх', 'ынх',
  'аад', 'ээд', 'оод', 'өөд', 'дугаар', 'дүгээр', 'дахь', 'дэх', 'ийнхээ', 'ынхаа', 'чид', 'ч',
  'анд', 'энд', 'онд', 'өнд', 'даа', 'дээ', 'доо', 'дөө', 'таа', 'тээ', 'тоо', 'төө'])

// Ховор хэлбэр ч гэсэн түгээмэл үгийн дүрмийн хувилал уу: өлгөнө (өлгөх), мэрэх, бэрийн (бэр), тогтож (тогтох).
// Буцаах нь үндсийн давтамж; олдохгүй бол 0
const V_END = /(?:[аэоөи]?(?:ж|ч|в|х|сан|сэн|сон|сөн|даг|дэг|дог|дөг|на|нэ|но|нө|лаа|лээ|лоо|лөө|вал|вэл|вол|вөл|маар|мээр|моор|мөөр|гаад|гээд|гоод|гөөд|хад|хэд|ход|хөд|хаа|хээ|хоо|хөө|хын|хийн|хыг|хийг|саны|сэний|соны|сөний)|аад|ээд|оод|өөд|аарай|ээрэй|оорой|өөрэй|[аэоө]?гтун|(?<=[аэоөлнрмв])н)$/
const N_END = /(?:ийг|ыг|ийн|ын|ний|ны|[дт]|[аэоө]д|[аэоөи]?нд|аас|ээс|оос|өөс|аар|ээр|оор|өөр|тай|тэй|той|төй|аа|ээ|оо|өө|г|н|ы|ий|ууд|үүд)$/
const lemCache = new Map()
function lemmaFreq(w) {
  let o = lemCache.get(w)
  if (o) return o
  o = { v: new Map(), f: 0 }
  const add = (l) => { if (l.length > 1 && spell(l)) { const f = FREQ.get(l) ?? 0; o.v.set(l, f); if (f > o.f) o.f = f } }
  add(w)
  const e = w.match(V_END)
  if (e) { const st = w.slice(0, e.index); if (st.length > 1) for (const x of ['', 'а', 'э', 'о', 'ө', 'и']) add(st + x + 'х') }
  for (let i = 1; i <= 4 && i < w.length - 1; i++) if (N_END.test(w.slice(-i)) && w.slice(-i).match(N_END)[0].length === i) {
    const st = w.slice(0, -i)
    if (/[аэоөуүиыяеёю]/.test(st)) { add(st); if (/г$/.test(st)) add(st.slice(0, -1)); if (/[^аэоөуүиыйяеёюь]{2}$/.test(st)) for (const x of 'аэоө') add(st.slice(0, -1) + x + st.at(-1)); else add(st + 'н') }
  }
  if (lemCache.size > 20000) lemCache.clear()
  lemCache.set(w, o)
  return o
}
const RI_MIN = 150
// Хүний их гаргадаг алдаа: эгшгийн урт, ь, ж/ч, о/ө у/ү
const HUMAN_SLIP = (w, c) => ['v', 'V', 'ь', 'ж', 'ө'].includes(gramAlts(w).get(c))
// Хоёр хэлбэр өөр өөр үгийнх, эхнийх нь өөрөө хэрэглэгддэг үгийн зөв хувилал: хөрш үгээр л таамаглаж буруу гэж хэлэхгүй
// Ховор ч зөв үг: хөрш үгээр нь өөр үг гэж таамаглахгүй
const RARE_OK = /^(соч(?:ин|иж|их|ив|сон)|туш(?:иж|их|сан)|зэл|байцааг?|шишээ|амтад|хүнийх|хаз(?:ах|аж|ахад|сан)|хөөрөнгөө|барсын|борго.*|хүлэх.*|ороон|хүдэн|дага|амьсгалан|арчин|адгуу|олс|дун|ээмэг.*|товш.*|хөсг.*|суулт.*|тэнэ.*|гаар(ах|ч|сан|ахад|на)|сүүмэлз.*|өлг(өнө|өв|өж|өөд|өсөн|өх|өдөг|өе)|мэр(эх|ж|сэн|дэг|нэ|ээд|эхийг)|оргодол.*|бэр(ийн|ийг|тэй|ээс|д|ээ|үүд)|уун|уух|олголт.+|матаж|матах|матсан|дэл(ийг|тэй|ээ|нь)?|хөв|тагш|чаг|хугас|халуу|хана|орги(ж|х|сон|дог|но|од)|харь(ж|сан|на|дог|даг|лаа|ъя|вал|хад)|тун(д|г|даа|гийн|гаа|гаар)|баг(ын|ыг|ад)|боли(х|хыг|од|хгүй|сон)|бүлэн|одонд?|хуйх|мана|түрэх|тавьхан|төсөөл|амьтай|мөхөх|мохох|сургаалт?|сургаалын|дурд|эгж|эхлэгч.*|хуулан|булг(ийг|ийн)|түгээ(д|ж|н|х)|хөрж|дэвж|хадна|шатна|хатна|бүрнэ|ормын|зүдэг|дал|үй|гуй|ууч|вий|би|нямба|хуурс|тулай|авьсан|даарах|даарав|даарч|очин|тээ|харсны|өгсөх|арыг|дуу(нд|г)|гарын|шаарын|талархах?|таларх|аваа|бодлогоо|мини|та|үгний|хотны|усын|уул(ийн|ыг)|даяр|хаагд.*|нийтэл|орой|үүнийх|тэмдэглэ)$/
// Үйлдэх, үйлдүүлэх хос үйл үг: тогтож/тогтоож, бүтэх/бүтээх, хүртэх/хүртээх, зогсох/зогсоох. Хоёулаа түгээмэл бол аль нь болохыг хөрш үгээр шийдэхгүй
function voiceTwin(w, c) {
  if (Math.abs(w.length - c.length) !== 1) return false
  const [a, b] = w.length < c.length ? [w, c] : [c, w]
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (!/[аэоө]/.test(b[i]) || b[i] !== b[i - 1] || i < 3) return false
  const p = a.slice(0, i)
  return (FREQ.get(p + 'х') ?? 0) >= 50 && (FREQ.get(p + b[i] + 'х') ?? 0) >= 50
}
function realInflection(w) {
  return lemmaFreq(w).f >= RI_MIN
}

const suggestCache = new Map()
// Нөхцөлийн бүлгүүд (алдаатай хувилбартай нь)
const CASE_FAMILIES = [
  ['ын', 'ийн', 'ны', 'ний', 'н', 'ий', 'ы', 'иний', 'ины', 'ыны'],
  ['ыг', 'ийг', 'г', 'ныг', 'ийиг'],
  ['д', 'т', 'нд', 'анд', 'энд', 'онд', 'ад', 'эд', 'од', 'өд'],
  ['аас', 'ээс', 'оос', 'өөс', 'наас', 'нээс', 'ноос', 'нөөс', 'иас', 'иэс', 'гаас', 'гээс'],
  ['аар', 'ээр', 'оор', 'өөр', 'гаар', 'гээр', 'иар', 'иэр'],
  ['тай', 'тэй', 'той', 'тэи', 'таи', 'тои'],
  ['ууд', 'үүд', 'нууд', 'нүүд', 'уд', 'үд'],
]
const VOWEL_RE = /[аэоөиуүы]/
function paradigmRepairs(lower) {
  const out = new Set()
  for (const fam of CASE_FAMILIES) {
    const good = fam.filter((x) => !/(эи|аи|ои|иэ|ийи|иний|ины|ыны|иа|^уд|^үд)$/.test(x))
    for (const suf of fam) {
      if (!lower.endsWith(suf)) continue
      const stem = lower.slice(0, -suf.length)
      if (stem.length < 2) continue
      // үндсийн хэлбэрүүд: яг, эгшиг гээгдсэн (тэтгэвэр→тэтгэвр), эцсийн эгшигтэй (бага)
      const stems = new Set([stem])
      const isV = (c) => c && 'аэоөиуүы'.includes(c)
      for (let i = 1; i < stem.length - 1; i++) {
        if (isV(stem[i]) && !isV(stem[i - 1]) && !isV(stem[i + 1]) && stem[i - 1] !== 'ь') stems.add(stem.slice(0, i) + stem.slice(i + 1))
      }
      for (const st of [...stems]) {
        for (const g of good) {
          const v = st + g
          if (v !== lower && (FREQ.get(v) ?? 0) >= 20) out.add(v)
        }
      }
    }
  }
  return out
}

// Маш олон бичигддэг богино үгийн дутуу хэлбэр
const TYPO_TOP = Object.assign(Object.create(null), { идэе: 'идье', машинийн: 'машины', гурлаар: 'гурилаар', гурлын: 'гурилын', ажилгаа: 'ажиллагаа', ажилсан: 'ажилласан', ажилдаг: 'ажилладаг', ажилдаггүй: 'ажилладаггүй', ноогдох: 'ногдох', нэрэнд: 'нэрд', оношлогоо: 'оношилгоо', субьект: 'субъект', байгуулага: 'байгууллага', дурьдатгал: 'дурдатгал', тэмдэгээр: 'тэмдгээр', ургамалууд: 'ургамлууд', процес: 'процесс', медал: 'медаль', компъютер: 'компьютер', комьпютер: 'компьютер', компютер: 'компьютер', овъёос: 'овьёос', жинэхэн: 'жинхэнэ', биенд: 'биед', стилиэр: 'стилээр', нэрнээс: 'нэрээс', нэрний: 'нэрийн', хүснэгтэнд: 'хүснэгтэд', дэлгэцэнд: 'дэлгэцэд', шашинг: 'шашныг', сонинг: 'сониныг', орчинг: 'орчныг', хуулинд: 'хуульд', хуулиндаа: 'хуульдаа', хоё: 'хоёр', мэдэгүй: 'мэдэхгүй', чадагүй: 'чадахгүй', жижи: 'жижиг', аши: 'ашиг', мүн: 'мөн', думд: 'дунд', шинжэлгээ: 'шинжилгээ', тоонын: 'тооны', номтын: 'номын', үргэлжүүлэн: 'үргэлжлүүлэн', эрдэмтийн: 'эрдэмтдийн', суугчын: 'суугчдын', хойхно: 'хойно', клу: 'клуб', баатууд: 'баатрууд', нилээд: 'нэлээд', экспор: 'экспорт', цахи: 'цахим', болс: 'болсон', соронзын: 'соронзон', хүмүү: 'хүмүүс', байга: 'байгаа', байла: 'байлаа', шигэ: 'шигээ', байаа: 'байгаа', байса: 'байсан', аах: 'авах', ажи: 'ажил', чиь: 'чинь', уас: 'утас', маин: 'машин', өдө: 'өдөр', яъя: 'явъя', нада: 'надад', гада: 'гадаа', иэх: 'ирэх', хааа: 'хаана', тоуу: 'томуу', суж: 'сууж', суч: 'сурч' })
// Наалдуулж бичсэн сул үг: хотруу → хот руу, юубэ → юу вэ, байгаауу → байгаа юу, ээжнь → ээж нь, ямарч → ямар ч
const GLUED_FIX = Object.assign(Object.create(null), { ямарч: 'ямар ч', одооч: 'одоо ч', хэзээч: 'хэзээ ч', юмаа: 'юм аа', юмдаа: 'юм даа', юмшүү: 'юм шүү', сайнбайнауу: 'сайн байна уу', сайнбайнаа: 'сайн байна аа', баярлалаашүү: 'баярлалаа шүү' })
function gluedFix(w) {
  if (GLUED_FIX[w]) return GLUED_FIX[w]
  const rg = w.match(/^(.{3,}?)[рл]([уү])\2?г(?:аа?|ээ?)$/) // сургуульругаа → сургууль руугаа
  if (rg && (FREQ.get(rg[1]) ?? 0) >= 200 && spell(rg[1]) && !spell(w)) return rg[1] + (/р$/.test(rg[1]) ? ' л' : ' р') + ((harmony(rg[1]) ?? 'front') === 'back' ? 'уугаа' : 'үүгээ')
  const m = w.match(/^(.{2,}?)(руу|рүү|луу|лүү|[вб]э|уу|үү|юу|юү|нь|шүү|даа|дээ|доо|дөө)$/)
  if (!m || m[1].length < (m[2] === 'нь' ? 3 : 2)) return null
  let [, st, t] = m
  if (t === 'шүү' && (FREQ.get(st + 'ш') ?? 0) >= 200) { st += 'ш'; t = 'үү' } // бишүү → биш үү
  // байнуу → байна уу, явнуу → явна уу
  if (/^[уү]{2}$/.test(t) && /н$/.test(st)) for (const v of 'аэоө') if ((FREQ.get(st + v) ?? 0) >= Math.max(200, FREQ.get(st) ?? 0)) { st += v; break }
  if (/^д/.test(t) && !/(н[аэоө]|^юм|^байх)$/.test(st)) return null // чанардаа: чанартаа
  if (st.length < 3 && (FREQ.get(st) ?? 0) < 5000) return null
  if (!spell(st) || (FREQ.get(st) ?? 0) < (/^[вб]э$|^[даэоө]{3}$/.test(t) ? 1000 : 200)) return null
  const back = (harmony(st) ?? 'front') === 'back', long = /[аэиоөуүыяеё][аэиоөуүыйь]$/.test(st)
  if (/^[рл]/.test(t)) return st + ' ' + (/р$/.test(st) ? 'л' : 'р') + (back ? 'уу' : 'үү')
  if (/^[вб]э$/.test(t)) return st + (/[мнв]$/.test(st) ? ' бэ' : ' вэ')
  if (/^[юуү]/.test(t)) return /х$|на$|нэ$|но$|нө$/.test(st) || long || /[мнйж]$/.test(st) ? st + ' ' + (long ? 'ю' + (back ? 'у' : 'ү') : back ? 'уу' : 'үү') : null
  return st + ' ' + t
}
// Тусад нь бичсэн нөхцөл: агаар ын, хүн тэй, мэдэх гүй
const LOOSE_SUF = new Set('ын ийн ы ий ны ний ыг ийг аас ээс оос өөс аар ээр оор тай тэй той төй гүй ууд үүд нууд нүүд уудын үүдийн'.split(' ')) // "өөр" нь бие даасан үг
// Дангаараа зөв хэрэглэгддэг богино үг, үсгэн тэмдэглэгээ (10 м өндөр, байгаа ч, би л)
const LOOSE_OK = new Set('ч л м н б в г д т р с а о ө э ү у е я ю ё и ж з к п ф х ц ш аа ээ оо өө нь ба ав'.split(' '))
// Салгаж ч, нийлүүлж ч бичдэг
const JOIN_BOTH = /^(хун|вэб|амин|эрх|газар|эко|видео|нийт|бэг)$/
const JOIN_R = 500
// Хөрш үгээрээ зөв нь илэрхий: бичихээ боль, оруулахаа больж, тэр үеэ бодвол, зүүн шуу хэсэгт
const caseTwin = (w, c) => (/[ыи]й?г$/.test(w) && c === w.slice(0, -1) + 'н') || (/(аа|ээ|оо|өө)$/.test(w) && c === w + 'р') // спортыг/спортын, даргаа/даргаар: хоёулаа зөв байх нь олон
// "Дөрвөн үгийг бүлэглэ.", "тохиргоонд тавь:" — захирах хэлбэр өгүүлбэрийн төгсгөлд
const impEnd = (w, rest) => /^\s*(?:[.!:,–—»”]|$)/.test(rest) && w.length >= 3 && (/[аэоөь]$/.test(w) ? w.length >= 4 && (FREQ.get(w.replace(/ь$/, 'и') + 'х') ?? 0) >= 5 : /[лрсдтг]$/.test(w) && w !== 'бол' && ['ах', 'эх', 'ох', 'өх'].some((v) => (FREQ.get(w + v) ?? 0) >= 20 || (/[аэоө][лрнв]$/.test(w) && w.length > 5 && (FREQ.get(w.slice(0, -2) + w.at(-1) + v) ?? 0) >= 20)))
// Зөв хэрнээ ховор тул түгээмэл үгтэй андуурагддаг: ханад (хана), дусах, далан, экватор
const SURE = new Set('сатан ханад дусах дусаж дусна гарз гарзыг гарзын ханалт ханалтын мэдрүүлэг спор спорын спороор экватор экваторын далан далангийн бархан хийлэх хийлж өөрчлөл шин шинийг хурдац болтухай болорын болорыг уургийг уургийн уургаас уургаар өлгөх өлгөхөөр өлгөж тэвэр уриал'.split(' '))
function pairOk(w, p, n) {
  if (SURE.has(w) || (p === 'битгий' && isImp(w))) return true
  if (/^харь(сан|саны|санд|лаа)$/.test(w) && /^(гэр|нутаг|нутг|орон|буц|эрт|хот|[рл][уү]{2})/.test(p)) return true // гэртээ харьсан, цонхоор харсан
  if (w === 'хариуцлагаа' || w === 'сунах') return true
  if (w === 'ер') return /гүй$|^(нь|бусын|бус|ердийн)$/.test(n)
  if (w === 'яахаар') return true
  if (/^(?:ор|сур)$/.test(w) && /^бай/.test(n) && (/^(?:энд|тэнд|манай|миний|түүний|нэг|шинэ)$/.test(p))) return true // энд ор байна, манай сур байна: нэр үг
  if (/^(?:туслав|нээгдэх|бүртгэгдэн)$/.test(w)) return true
  if (w === 'бүл') return true
  if (w === 'айх') return /^(ёстой|хэрэг|юм|зүйл|шалтгаан)/.test(n)
  if (w === 'зах') return n === 'ч' || n === 'нь'
  if (w === 'зогсож') return /^(бол|магад|байна|эхэл)/.test(n)
  if (w === 'хамах') return /^(бол|хэрэг|ёстой)/.test(n)
  if (/^боль/.test(w)) return /х(аа|ээ|оо|өө)$/.test(p)
  if (w === 'үеэ') return /^(бодвол|бодох|бодоод|бодож|дурс|сана|хүлээ|даган|дагаж|эргэн|мартс)/.test(n)
  if (w === 'шуу') return /^(хэсэг|яс|булчин)/.test(n)
  return w === 'тээврийг' || w === 'мордоно'
}
function joinFix(a, b, hyphen) {
  if (/^хаалга$/i.test(a) && /^үүд/.test(b)) return null // хаалга үүд: хоршоо үг
  if (/^хөл$/i.test(a) && /^бөмбөг/.test(b)) return null // хөл бөмбөг: хоёр янзаар бичдэг
  if (b === 'лээ' && /.(на|нэ|но|нө)$/i.test(a)) return null // гэнэ лээ, байна лээ
  const la = a.toLowerCase(), j = a + b, lj = la + b
  if (LOOSE_SUF.has(b) && la.length >= 2) {
    if (/^[А-ЯЁӨҮ]{2,}$/.test(a)) return a + '-' + b
    if (!spell(a) && !KNOWN.has(la)) {
      if (spell(j) && FREQ.has(lj)) return j // нутг ийн → нутгийн
      const s = suggest(j)[0] // хавсаралт аар → хавсралтаар
      return s && !s.includes(' ') && (FREQ.get(s.toLowerCase()) ?? 0) >= 5 && wdist(lj, s.toLowerCase()) <= 0.6 ? s : null
    }
    if (spell(j) || FREQ.has(lj)) return j
    if (b === 'ийн') return null // "ийн": ингэж гэсэн үг байж болно (өөрчлөн ийн хэлэв)
    const s = suggest(j)[0]
    return s && s.length > a.length + 1 && !s.includes(' ') && wdist(lj, s.toLowerCase()) <= 1.3 && s.toLowerCase().startsWith(la.length > 4 ? la.slice(0, -1) : la) ? s : null
  }
  if (lj.length < 5 || !spell(j) || (!hyphen && JOIN_BOTH.test(la))) return null
  const fj = FREQ.get(lj) ?? 0
  const okA = spell(a) || KNOWN.has(la), okB = spell(b) || KNOWN.has(b)
  if (hyphen) return okA && okB && !(fj * 1e6 / (((FREQ.get(la) ?? 0) + 1) * ((FREQ.get(b) ?? 0) + 1)) >= 20) ? null : j
  if (LOOSE_OK.has(la) || (LOOSE_OK.has(b) && (okA || fj < 50))) return null
  if (!okA || !okB) return fj || lj.length >= 9 ? j : null
  return fj * 1e6 / (((FREQ.get(la) ?? 0) + 1) * ((FREQ.get(b) ?? 0) + 1)) >= JOIN_R ? j : null
}
// Нэг үгэнд хоёр алдаа: копмютер → компьютер, тналцуулна → танилцуулна.
// Уртаар бүлэглэж, үсгийн бүрэлдэхүүнээр шүүгээд үлдсэн цөөн үгийн зайг тооцно
let FAR = null
const NF = 0.1, FAR_MIN = 20, FAR_B = 0.8, FAR_S = 0.2, FAR_AT = 0.1
function letterMask(w) {
  let a = 0, b = 0
  for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i) - 1072; if (c >= 0 && c < 32) a |= 1 << c; else b |= c === 113 ? 1 : c === 103 ? 2 : 4 }
  return [a, b]
}
const bits = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24 }
const EW = [new Uint8Array(80), new Uint8Array(80), new Uint8Array(80)]
function editsWithin2(a, b) {
  const n = a.length, m = b.length
  if (n > 70 || m > 70) return false
  let [p2, p1, cur] = EW
  for (let j = 0; j <= m + 1; j++) { p1[j] = j; p2[j] = 9 }
  for (let i = 1; i <= n; i++) {
    const lo = Math.max(1, i - 2), hi = Math.min(m, i + 2), x = a.charCodeAt(i - 1), px = i > 1 ? a.charCodeAt(i - 2) : 0
    cur[lo - 1] = lo === 1 ? i : 9
    let low = i
    for (let j = lo; j <= hi; j++) {
      const y = b.charCodeAt(j - 1), up = j === i + 2 ? 9 : p1[j]
      let v = Math.min(up + 1, cur[j - 1] + 1, p1[j - 1] + (x === y ? 0 : 1))
      if (i > 1 && j > 1 && x === b.charCodeAt(j - 2) && px === y) v = Math.min(v, p2[j - 2] + 1)
      cur[j] = v
      if (v < low) low = v
    }
    if (low > 2) return false
    const t = p2; p2 = p1; p1 = cur; cur = t
  }
  return Math.abs(n - m) <= 2 && p1[m] <= 2
}
// Хоёр үгийн үсгийн бүрэлдэхүүний зөрүү
function letterDiff(a, b) {
  const c = {}
  for (const x of a) c[x] = (c[x] ?? 0) + 1
  for (const x of b) c[x] = (c[x] ?? 0) - 1
  return Object.values(c).reduce((n, v) => n + Math.abs(v), 0)
}
const FG = 0.45
const FAR_L = 1.6
// Ойрын санал огт олдоогүй үед л: ерөгхийлгч → ерөнхийлөгч. Богино үг, харь нэр томьёонд хатуу
const F2_L = [0, 0, 0, 0, 0, 0, 1.5, 1.8, 2], F2_W = 0.25
function farSuggest(lower, strict) {
  if (lower.length < (strict ? 7 : 6) || !/^[а-яёөү]+$/.test(lower)) return []
  const lim = strict ? 1.05 : F2_L[Math.min(8, lower.length)], out = []
  for (const v of farWords(lower)) {
    const f = FREQ.get(v), d = wdist(lower, v) + (v[0] === lower[0] ? 0 : 0.3)
    if (d <= lim && f >= (strict ? 200 : FAR_MIN) && spell(v)) out.push([v, d - F2_W * Math.log10(f)])
  }
  out.sort((a, b) => a[1] - b[1])
  if (out.length) poolCache.set(lower, out.slice(0, 10))
  return out.filter(([, s]) => s <= out[0][1] + 0.4).slice(0, 3).map(([v]) => v)
}
function farWords(w) {
  if (!FAR) {
    FAR = new Map()
    for (const [x, f] of FREQ) {
      if (f < FAR_MIN || x.length < 4) continue
      let g = FAR.get(x.length)
      if (!g) FAR.set(x.length, g = { w: [], a: [], b: [] })
      const [a, b] = letterMask(x)
      g.w.push(x); g.a.push(a); g.b.push(b)
    }
  }
  const [a, b] = letterMask(w), out = []
  for (let n = w.length - 1; n <= w.length + 2; n++) {
    const g = FAR.get(n)
    if (g) for (let i = 0; i < g.w.length; i++) if (bits(g.a[i] ^ a) + bits(g.b[i] ^ b) <= 4 && editsWithin2(w, g.w[i])) out.push(g.w[i])
  }
  return out
}
const spellSure = (w) => spell(w) && (!OWN || OWN.sure(w) || KNOWN.has(w))
// явай, уулзай → явъя, уулзъя
const yaFix = (w) => { const m = w.match(/^(.+[^аэиоөуүыйь])[аоэ]й$/); return m && ['ъя', 'ъё', 'ье'].map((v) => m[1] + v).find((v) => (FREQ.get(v) ?? 0) >= 5) }
function suggest(word, fast = false) {
  const spell = spellSure
  if (word.length > MAX_WORD) return []
  let r = suggestCache.get(word) ?? (fast ? suggestCache.get('fast:' + word) : undefined)
  if (r) return r
  const lower = word.toLowerCase()
  const cands = new Map() // үг → оноо (бага нь сайн)
  const add = (c, bonus = 0) => {
    const lc = c.toLowerCase()
    if (lc === lower) return
    let s = c.includes(' ') ? wdist(lower, lc.replace(/ /g, '')) + 0.9 : wdist(lower, lc)
    if (lc[0] !== lower[0]) s += NEAR_C.has(lc[0] + lower[0]) ? NF : 0.3
    s += bonus - FREQ_W * Math.log10(1 + (FREQ.get(lc) ?? 0))
    const key = matchCase(word, c)
    if (!cands.has(key) || cands.get(key) > s) cands.set(key, s)
  }
  if (fast === 2) {
    for (const v of edits1(lower)) if (FREQ.has(v)) add(v)
    return pickSuggestions(cands, lower)
  }
  // й-г и-гээр бичсэн: баи → бай, хии → хий
  if (/[аэоөуүи]и(?![а-яөү]{3})/.test(lower)) { const v = lower.replace(/([аэоөуүи])и/g, '$1й'); if (v !== lower && (FREQ.get(v) ?? 0) >= 50) add(v, -1) }
  // г-г х гэж бичсэн: аавых → аавыг, толгойх → толгойг, байгаах → байгааг
  if (/(?:ы|[аэоөуүи]й|ий|аа|ээ|оо|өө)х$/.test(lower) && lower.length > 5) { const v = lower.slice(0, -1) + 'г'; if (spell(v)) add(v, -0.35) }
  const lf = loanFix(lower)
  if (lf) add(lf, -1)
  for (const v of confusionVariants(lower)) if (spell(v)) add(v)
  // Орос гараар бичихэд бүх ү→у, ө→о болдог: хуухдууд→хүүхдүүд
  // Бүх у/ү, о/ө-г нэг дор солих нь санамсаргүй давхцал биш, орос гараар бичсэний тод шинж: хүчтэй давуу тал
  const swapHits = [...new Set([...keyboardSwaps(lower), ...ruVariants(lower)])].filter((v) => spell(v))
  for (const v of swapHits) add(v, -0.4 - 0.25 * [...v].filter((c, i) => c !== lower[i]).length)
  // Hunspell-ээр шалгах нь шинэ үг бүрт удаан тул: магадлал өндөр засварыг Hunspell-ээр,
  // бусад бүх нэг алхмын засварыг зөвхөн давтамжийн жагсаалтаас шалгана
  for (const v of cheapEdits(lower)) if (spell(v)) add(v)
  for (const v of edits1(lower)) if (FREQ.has(v)) add(v)
  // Дагаварын түгээмэл алдаа (андуурсан үсэгтэй хамт)
  let ruleHit = false
  for (const [re, rep] of SUFFIX_RULES) {
    if (!re.test(lower)) continue
    const base = lower.replace(re, rep)
    if (base.includes(' ')) { if (base.split(' ').every((w) => spell(w))) { add(base, -0.6); ruleHit = true } continue }
    for (const v of [base, ...confusionVariants(base)]) if (spell(v)) { add(v, v === base ? -0.6 : -0.3); if (v === base) ruleHit = true }
  }
  // Олон тоо: ажилтангууд → ажилтнууд; -гч-ийн г, эгшиг гээгдсэн: хэрэглчид → хэрэглэгчид; баярлла → баярлалаа
  const tn = lower.replace(/т([аэоө])нг(ууд|үүд)/, 'тн$2')
  if (tn !== lower && spell(tn)) add(tn, -1.5)
  if (/[бвглмнрст]ч(?!и?х)/.test(lower)) for (const v of ['аг', 'эг', 'ог', 'өг']) { const c = lower.replace(/([бвглмнрст])ч(?!и?х)/, '$1' + v + 'ч'); if ((FREQ.get(c) ?? 0) >= 50) add(c, -0.9) }
  if (/^бай?рл+а+(л+а*)?$/.test(lower)) add('баярлалаа', -1.5)
  if (/^баярл{2,}а*$/.test(lower)) add('баярлалаа', -1.5)
  // Асуух сул үгийг нийлүүлж бичсэн: байнуу→байна уу, сайнуу→сайн уу, юмуу→юм уу
  // Сул үгийг нийлүүлж бичсэн: гэрлүү→гэр лүү, найзруугаа→найз руугаа, яагаадч→яагаад ч, мэдэхгүйээ→мэдэхгүй ээ
  const particle = lower.match(/^(.+?)(руугаа|рүүгээ|луугаа|лүүгээ|руу|рүү|луу|лүү)$/) ||
    lower.match(/^(хэзээ|хаана|хаашаа|юу|юунд|яагаад|ямар|хэн|хэнд|хэд|хэдэн|аль|алин|яаж|яах|нэг|юуг|хэнийг)(ч)$/) || lower.match(/^(.+й)(ээ|аа|оо|өө)$/)
  let particleHit = false
  if (particle && (FREQ.get(particle[1]) ?? 0) >= 100) { add(particle[1] + ' ' + particle[2], -1.6); particleHit = true }
  // юм, бэ/вэ, л, шүү: байгааюм→байгаа юм, юмбэ→юм бэ, тэгээдл→тэгээд л
  let glued = !particleHit && !swapHits.length && (lower.match(/^(.{2,}?)(юм|бэ|вэ|шүү)$/) || lower.match(/^(.{3,}[аэоөуүиыяеёд])(л)$/))
  // бишүү: "би шүү" биш, "биш үү" (асуух сул үг доор)
  if (glued && glued[2] === 'шүү' && (FREQ.get(lower.slice(0, -2)) ?? 0) >= 300) glued = null
  if (glued && spell(glued[1]) && (FREQ.get(glued[1]) ?? 0) >= (glued[2] === 'л' ? 1000 : 300)) { add(glued[1] + ' ' + glued[2], -1.6); particleHit = true }
  const q = !particleHit && !swapHits.length && lower.match(/^(.+?)(уу|үү|юу|юү)$/)
  if (q) {
    const [, stem, part] = q
    const opts = [stem, stem + 'а', stem + 'э', stem + 'о', stem + 'ө'].filter((s) => s.length > 1 && FREQ.has(s) && /[аэиоөуүыяеё]/.test(s))
    const s = opts.sort((a, b) => FREQ.get(b) - FREQ.get(a))[0]
    if (s) add(s + ' ' + part, -1.5)
  }
  // болоху → болох уу, явлаашдээ → явлаа шүү дээ, явцгаанбиздээ → … биз дээ, уулзий → уулзъя, харисан → харьсан
  const q1 = !q && !particleHit && lower.match(/^(.{2,}(?:х|на|нэ|но|нө|сан|сэн|сон|сөн|гаа))[уү]$/)
  if (q1 && (FREQ.get(q1[1]) ?? 0) >= 300) add(q1[1] + ' ' + particleFor(q1[1]), -1.5)
  const sd = lower.match(/^(.{3,}?)(шд|шдэ|шдээ|шүүдээ|биздэ|биздээ)$/)
  if (sd && spell(sd[1]) && (FREQ.get(sd[1]) ?? 0) >= 20) add(sd[1] + (sd[2][0] === 'ш' ? ' шүү дээ' : ' биз дээ'), -1.8)
  if (/[^аэиоөуүыйь]ий$/.test(lower)) for (const v of ['ъя', 'ъё', 'ье']) if ((FREQ.get(lower.slice(0, -2) + v) ?? 0) >= 5) add(lower.slice(0, -2) + v, -0.9)
  const ya = yaFix(lower)
  if (ya) add(ya, -1)
  if (/[^аэиоөуүыйь]и(с[аэо]н|ж$|д[аэо]г)/.test(lower)) { const c = lower.replace(/и(?=с[аэо]н|ж$|д[аэо]г)/, 'ь'); if ((FREQ.get(c) ?? 0) >= 20) add(c, -1.5) }
  // ажилийн → ажлын, ажилтаны → ажилтны, гуталнууд → гутлууд, ажилцгаая → ажиллацгаая
  const dv = lower.match(/^(.+[^аэиоөуүыйь])[аэоөи]([бвглмнрс])(ийн|ын|ийг|ыг|ы|ий)$/)
  const dbl = dv && lower.slice(0, dv[1].length + 1) + lower.slice(dv[1].length) // дарагийн → дараагийн
  if (dv && !((FREQ.get(dbl) ?? 0) >= 20)) for (const e of [dv[3], dv[3].replace('ий', 'ы')]) if ((FREQ.get(dv[1] + dv[2] + e) ?? 0) >= 20) add(dv[1] + dv[2] + e, -1)
  const np = lower.match(/^(.+[^аэиоөуүыйь])[аэоө]([лр])н(ууд|үүд)$/)
  if (np && FREQ.has(np[1] + np[2] + np[3])) add(np[1] + np[2] + np[3], -1.6)
  const lc = lower.match(/^(.+)лц(гаа|гээ|гоо|гөө)(.*)$/)
  if (lc) { const c = lc[1] + 'лл' + lc[2][1] + 'ц' + lc[2] + lc[3]; if (FREQ.has(c)) add(c, -1.4) }
  // төгссөни → төгссөний; шилжүүлэнэ → шилжүүлнэ, гардуулана → гардуулна
  if (/[эөү].*ни$/.test(lower) && FREQ.has(lower + 'й')) add(lower + 'й', -1.2)
  const nv = lower.match(/^(.+[^аэиоөуүыйь])([аэоө])н\2$/)
  if (nv && (FREQ.get(nv[1] + 'н' + nv[2]) ?? 0) >= 5) add(nv[1] + 'н' + nv[2], -1.2)
  // хэлээгүээ → хэлээгүй ээ, хүртлэ → хүртэл
  const ge = lower.match(/^(.+г)үээ$/)
  if (ge && ((FREQ.get(ge[1] + 'үй') ?? 0) >= 5 || spell(ge[1] + 'үй'))) add(ge[1] + 'үй ээ', -1.6)
  if (/[^аэиоөуүыйь]л[аэоө]$/.test(lower)) { const c = lower.slice(0, -2) + lower.at(-1) + 'л'; if ((FREQ.get(c) ?? 0) >= 500) add(c, -0.8) }
  // Хоёр үгийг нийлүүлж бичсэн: сайнбайна→сайн байна. Хоёр хэсэг хоёулаа түгээмэл байх ёстой,
  // мөн ойрын нэг үгийн засвар олдоогүй үед л
  const nearSingle = swapHits.length > 0 || ruleHit || [...cands.keys()].some((c) => !c.includes(' ') && wdist(lower, c.toLowerCase()) <= 0.6)
  if (lower.length >= 6 && !nearSingle) {
    const farF = Math.max(0, ...[...cands.keys()].filter((c) => !c.includes(' ') && wdist(lower, c.toLowerCase()) <= 0.8).map((c) => FREQ.get(c.toLowerCase()) ?? 0)) // байсон: байсан, "бай сон" биш
    let bestSplit = null, bestF = 0
    for (let i = 2; i <= lower.length - 2; i++) {
      const a = lower.slice(0, i), b = lower.slice(i)
      if (/^(гийн|гийг)/.test(b) || (/^х(аа|ээ|оо|өө)$/.test(b) && /[ыи]й?н$/.test(a))) continue // хичээлийнхаа → "хичээлийн хаа" биш
      if (SUFFIX_WORDS.has(b) || (b.length < 3 && b !== "нь" && b !== "ба")) continue // "татвар ийн", "эхлэв эл" биш
      if (a.length === 2 && (FREQ.get(a) ?? 0) < 3000) continue // хагаргадаг → "ха гаргадаг" биш
      let f = Math.min(FREQ.get(a) ?? 0, FREQ.get(b) ?? 0)
      // ховор ч жинхэнэ хоёр урт үг: маргаашуулзъя→маргааш уулзъя
      if (f < 200 && f >= 20 && a.length >= 4 && b.length >= 4 && spell(a) && spell(b)) f = 200
      if (f > bestF) { bestF = f; bestSplit = a + ' ' + b }
    }
    if (bestSplit && bestF >= 200 && farF < bestF * 10) add(bestSplit, -1.2)
  }
  // хүнй → хүний, хүнтй → хүнтэй: төгсгөлийн й-ийн өмнөх эгшиг орхигдсон
  if (/[^аэиоөуүыяеёю]й$/.test(lower)) for (const v of 'иэаоүу') { const c = lower.slice(0, -1) + v + 'й'; if ((FREQ.get(c) ?? 0) >= 20) add(c, -0.6) }
  // хурлтай → хуралтай: гурван гийгүүлэгч дараалсан бол дундах эгшиг орхигдсон байх нь элбэг
  if (/[^аэиоөуүыйьяеёю]{3}/.test(lower)) for (let i = 2; i < lower.length - 1; i++) if (/[^аэиоөуүыйьяеёю]{2}/.test(lower.slice(i - 1, i + 1))) for (const v of 'аэоөи') { const c = lower.slice(0, i) + v + lower.slice(i); if ((FREQ.get(c) ?? 0) >= 10) add(c, -0.6) }
  // хүргэй → хүргэе: хүсэх төлөв
  if (/[аэоө]й$/.test(lower) && FREQ.has(lower.slice(0, -1) + 'е')) add(lower.slice(0, -1) + 'е', -0.6)
  const best = () => Math.min(Infinity, ...cands.values())
  // Үндэс + нөхцөл хоёуланд алдаатай: банкиний→банкны, тэтгэвэрийн→тэтгэврийн.
  // Үндсийг таниад тухайн нөхцөлийн бодит хэлбэрүүдээс сонгоно
  if (best() > 0.6 && lower.length >= 5) for (const v of paradigmRepairs(lower)) add(v, -0.3)
  // Хоёр алхмын засвар: зөвхөн монгол хэлэнд түгээмэл хямд алхмуудаар
  if (best() > 0.7 && lower.length >= 4) {
    for (const v of cheapEdits(lower)) cheapKnown(v, add)
  }
  // Урт дагавартай хэлбэр (коронавигустэй, зорчхигүй) давтамжийн жагсаалтад байдаггүй тул
  // ойрын санал олдоогүй үед л бүх нэг алхмын засварыг Hunspell-ээр шалгана (удаан тул ховор)
  if (!fast && best() > 0.9) for (const v of edits1(lower)) if (!cands.has(v) && spell(v)) add(v)
  // Hunspell-ийн өөрийн suggest-ийг ашиглахгүй: удаан (100-500 мс) бөгөөд ойрын үг байхгүй үед
  // хиймэл үгс санал болгодог. Санал олдохгүй бол "Санал олдсонгүй" гэж харуулна.
  // Сүүлийн үсэг орхигдсон: явса → явсан, хурда → хурдан, гүйдэ → гүйдэг; мэдэгүй → мэдэхгүй
  if (/[^аэиоөуүыйь][аэоө]$/.test(lower)) for (const c of 'нгхрлт') { const v = lower + c, f = FREQ.get(v) ?? 0; if (f >= 100) add(v, -(/с[аэоө]$/.test(lower) && c === 'н' ? 0.6 : 0.4)) }
  // Тийн ялгал, нөхцөлийн сүүлийн үсэг дутуу: хувий → хувийг/хувийн, зорилгы → зорилгыг, унши → уншиж
  const tail = /ы$|ий$/.test(lower) ? 'гн' : /[^аэиоөуүыйь]и$/.test(lower) ? 'жхнлг' : ''
  for (const c of tail) { const v = lower + c; if ((FREQ.get(v) ?? 0) >= 20) add(v, -(tail === 'гн' ? (c === 'н' ? E_GEN + 0.05 : E_GEN) : E_TAIL)) }
  // иргэнэй → иргэнтэй
  const tm = lower.match(/^(.+)([аэо]й)$/)
  if (tm && (FREQ.get(tm[1] + 'т' + tm[2]) ?? 0) >= 20) add(tm[1] + 'т' + tm[2], -E_TAI)

  // явъ → явъя, өгь → өгье
  if (/[ъь]$/.test(lower)) for (const c of 'яеё') { const v = lower + c; if ((FREQ.get(v) ?? 0) >= 20) add(v, -E_VOL) }
  if (/[^аэиоөуүыйь][аэоө]гүй$/.test(lower)) { const v = lower.replace(/гүй$/, 'хгүй'); if ((FREQ.get(v) ?? 0) >= 20) add(v, -0.4) }
  // хамийн → хамгийн, гуран → гурван: дундах гийгүүлэгч орхигдсон, одоогийн эхний саналаас арав дахин түгээмэл үг
  if (lower.length >= 4 && cands.size) {
    const [top] = [...cands].sort((a, b) => a[1] - b[1])[0], tf = FREQ.get(top.toLowerCase()) ?? 0
    if (!top.includes(' ')) for (let i = 1; i < lower.length; i++) for (const c of 'бвгджзлмнрстхцчш') {
      const v = lower.slice(0, i) + c + lower.slice(i), f = FREQ.get(v) ?? 0
      if (f >= EDIT_MIN && f >= tf * 10) add(v, -0.6)
    }
    // үөртэй → өөртэй, үнгийг → өнгийг
    if (lower.includes('ү') && !top.includes(' ')) { const v = lower.replace('ү', 'ө'), f = FREQ.get(v) ?? 0; if (f >= 20 && (/^[^аэиоөуүыйь]*үө/.test(lower) || f >= tf * 10)) add(v, -1.2) }
  }
  if (!fast && lower.length >= 5 && /^[а-яёөү]+$/.test(lower) && best() > FAR_AT) {
    const cap = word[0] !== lower[0]
    const close = [...cands.keys()].filter((c) => !c.includes(' ') && wdist(lower, c.toLowerCase()) <= FG)
    const block = close.some((c) => FREQ.has(c.toLowerCase())) // бодит ойрын үг байна; хэрэглээнд гардаггүй бол (яглаатай) байр сольсныг л нэмнэ: ялгаатай
    const pen = [...cands.keys()].some((c) => (FREQ.get(c.toLowerCase()) ?? 0) >= 5) ? FAR_B : 0 // нэг алдаагаар тайлбарлагдах бол түүнийг түрүүлнэ
    if (!block) for (const v of farWords(lower)) {
      if (cands.has(v) || (cap && FREQ.get(v) < 1000)) continue
      const swap = letterDiff(lower, v) <= 1 // үсэг байраа сольсон нь бичгийн алдааны тод шинж; харь үг, нэрийг өөр үг болгохгүй
      if (close.length && !swap) continue
      if (v[0] === lower[0] && wdist(lower, v) <= (swap ? 1.6 : cap ? 0.9 : /[фкщп]/.test(lower) ? 1.05 : FAR_L) && spell(v)) add(v, swap ? Math.min(pen, FAR_S) : pen)
    }
  }
  // Өөр санал огт олдоогүй бол ховор үгтэй ч салгана: үржвэрбиш → үржвэр биш
  if (!cands.size && lower.length >= 7) {
    let top = null, bs = 0
    for (let i = 3; i <= lower.length - 3; i++) {
      const a = lower.slice(0, i), b = lower.slice(i)
      if (SUFFIX_WORDS.has(b) || LOOSE_SUF.has(b) || !spell(a) || !spell(b)) continue
      const sc = Math.log((FREQ.get(a) ?? 0) + 1.5) + Math.log((FREQ.get(b) ?? 0) + 1.5) + 0.3 * Math.min(a.length, b.length)
      if (sc > bs) { bs = sc; top = a + ' ' + b }
    }
    if (top) add(top, -0.6)
  }
  // Салгасан хоёр үг нь хөрш болж хэзээ ч гардаггүй, харин нэг үсэг нэмэхэд бодит үг гарч байвал түүнийг түрүүлнэ:
  // санхүүжилийг → санхүүжилтийг, "санхүү жилийг" биш
  if (lower.length >= 6 && lower.length <= 24) {
    const sp = [...cands].filter(([c]) => c.includes(' ')), lone = Math.min(9, ...[...cands].filter(([c]) => !c.includes(' ')).map((c) => c[1]))
    if (sp.length && Math.min(...sp.map((c) => c[1])) <= lone) {
      if (!PAIR_H) loadPairs()
      const low = sp.filter(([c]) => { const w = c.toLowerCase().split(' '); return w.length === 2 && w[1].length > 2 && !SUFFIX_WORDS.has(w[1]) && !pairCount(w.join(' ')) })
      if (low.length === sp.length) {
        const min = Math.min(...sp.map((c) => c[1]))
        for (let i = 1; i <= lower.length; i++) for (const c of 'бвгджзлмнрстхцчшаэоөиуүйь') { const v = lower.slice(0, i) + c + lower.slice(i); if ((FREQ.get(v) ?? 0) >= 20) { add(v); const k = matchCase(word, v); if (cands.has(k)) cands.set(k, Math.min(cands.get(k), min - 0.1)) } }
      }
    }
  }
  r = pickSuggestions(cands, lower)
  const tt = TYPO_TOP[lower] && matchCase(word, TYPO_TOP[lower])
  if (tt) r = [tt, ...r.filter((x) => x !== tt)].slice(0, 4)
  if (suggestCache.size > 20000) suggestCache.clear()
  suggestCache.set(fast ? 'fast:' + word : word, r)
  return r
}

// Кирилл үгийн дунд орсон латин үсэг
// Латинаар бичсэн монгол үгийн төгсгөл: -iin, -aas, -tai, -dag, -jee …
const LAT_FORM = /(?:ii[ng]|(aa|ee|oo|uu|vv|öö|üü)[srdgn]?|aa[srd]aa|ees|t[aeo]i|[hgn]v[iv]|g[uv]i|d[aeou]g|s[aeou]n|jee|chee|uud|vvd|uul|vvl|h[aeou]d|dahi?)$/
const LATIN = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х' }
const CYR = /[А-Яа-яЁёӨөҮү]/

// ── Латинаар бичсэн монгол текст: sain baina uu → сайн байна уу ──
// Латин үсэг бүрийн боломжит кирилл хувилбарыг үүсгээд, бодит текстэд хамгийн түгээмэл үгийг сонгоно
const TR_RULES = [
  ['shch', ['щ']], ['kh', ['х']], ['ch', ['ч']], ['sh', ['ш']], ['ts', ['ц']], ['zh', ['ж']], ['tz', ['ц']],
  ['eyee', [['ье', 0.8], ['ъе', 0.5], ['еэ', 0.3]]], ['ayaa', [['ъя', 0.8], ['ья', 0.5], ['аяа', 0.8]]], ['yaa', ['яа', ['ъя', 0.8], ['ья', 0.4]]], ['oyoo', [['ъё', 0.8], ['оёо', 0.8]]],
  ['ya', ['я', 'яа', ['ъя', 0.9], ['иа', 0.3]]], ['yu', ['ю', 'юу', ['ү', 0.1]]], ['yo', ['ё', ['ъё', 0.9]]], ['ye', ['е', 'ыэ']], ['ia', ['я', 'иа']], ['iu', ['ю', 'иу']], ['io', ['ё']],
  ['ey', ['эй', ['эе', 0.5]]], ['oy', ['ой', ['оё', 0.5]]], ['ai', ['ай', ['аи', 0.4]]], ['ei', ['эй', ['эи', 0.4]]], ['oi', ['ой', 'өй']], ['ui', ['уй', 'үй', ['үи', 0.4]]], ['ii', ['ий', 'ы', 'ии', ['ъя', 0.4], ['ье', 0.4], ['ья', 0.4], ['эе', 0.4], ['ъё', 0.3]]], ['iyo', [['ъё', 0.6], ['ьё', 0.6]]], ['iya', [['ъя', 0.6], ['ья', 0.6]]], ['iye', [['ье', 0.6], ['ъе', 0.5]]], ['ie', [['ье', 0.5], ['эе', 0.5], ['ие', 0.5]]], ['yi', ['ый', 'ий']],
  ['a', ['а']], ['b', ['б']], ['v', ['в', ['ү', 0.5]]], ['w', ['в', ['ү', 0.5]]], ['g', ['г']], ['d', ['д']], ['e', ['э', 'е', ['ө', 0.3]]], ['z', ['з']], ['j', ['ж']],
  ['i', ['и', 'ы', 'й', ['ь', 0.9]]], ['y', ['й', 'ы', ['ү', 0.3], ['у', 0.2], ['я', 0.5]]], ['k', ['к', ['х', 0.5]]], ['l', ['л']], ['m', ['м']], ['n', ['н']], ['o', ['о', 'ө']],
  ['p', ['п']], ['r', ['р']], ['s', ['с']], ['t', ['т']], ['u', ['у', 'ү', ['ө', 0.5]]], ['f', ['ф']], ['h', ['х']], ['c', ['ц', 'ч', ['с', 0.5]]],
  ['x', ['х']], ['q', ['ө']], ['ö', ['ө']], ['ü', ['ү']], ["'", ['ь', 'ъ', '']],
]
// Үсэг үсгээр буулгах (толинд олдоогүй үгэнд): e/ö/ü-тэй, а/о-гүй үгэнд u→ү, o→ө
const LIT = [['kh', 'х'], ['ch', 'ч'], ['sh', 'ш'], ['ts', 'ц'], ['zh', 'ж'], ['ya', 'я'], ['yu', 'ю'], ['yo', 'ё'], ['yei', 'ей'], ['ye', 'е'], ['ii', 'ий'], ['vv', 'үү'], ['ai', 'ай'], ['oi', 'ой'], ['ei', 'эй'], ['ui', 'уй'],
  ['a', 'а'], ['b', 'б'], ['v', 'в'], ['w', 'в'], ['g', 'г'], ['d', 'д'], ['e', 'э'], ['z', 'з'], ['j', 'ж'], ['i', 'и'], ['y', 'й'], ['k', 'к'], ['l', 'л'], ['m', 'м'],
  ['n', 'н'], ['o', 'о'], ['p', 'п'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['f', 'ф'], ['h', 'х'], ['c', 'ц'], ['x', 'х'], ['q', 'ө'], ['ö', 'ө'], ['ü', 'ү'], ["'", 'ь']]
// Гадаад нэр (эр эгшиг, п/ф/к, эхний хоёр гийгүүлэгч): гийгүүлэгчийн ард е — Левит, Мефибошет, Вернисаж
const nameE = (w) => w && /^[А-Я]/.test(w) && /[а-я]/.test(w) && !/[өү]|ээ|чин|жин|сэн$|цэ[нцрвд]|жэв|дамба|онтрэ|мэнд|бэх|тэгш|дэл|гэр|дэм|сэд|бэл|хэш|гэл/i.test(w) && /[аоуяпфк]|^в|^р|^[бвгдзклмнпрстфхцчш]{2}/i.test(w) ? w.replace(/(?<=[бвгджзклмнпрстфхцчш])э(?!й$|э)/gi, 'е') : w
function latLiteral(word) {
  const lw = word.toLowerCase()
  if (!/^[a-zöü']+$/.test(lw)) return null
  const front = /[eöü]/.test(lw) && !/[ao]/.test(lw)
  let out = '', i = 0
  const V = /[аэиоөуүыяеёюй]$/
  while (i < lw.length) {
    const [l, c] = LIT.find(([l]) => lw.startsWith(l, i))
    // zvgeer, togsbilgvvniig: эгшиггүй хоёр гийгүүлэгчийн дунд/төгсгөлд v нь ү
    const vowelV = c === 'в' && !out && lw[1] && /^[nghjzdk]/.test(lw.slice(1)) ? true : c === 'в' && !V.test(out) && out && (!/^[aeiouöüy]/.test(lw.slice(i + 1)) || (/г$/.test(out) && /^i+(g|n|d|t|tei|teigee|geer|gees|k?hen)?$/.test(lw.slice(i + 1)))) // sanaagvig → санаагүйг
    // Avvakum → Аввакум; Dybovskii → Дыбовский: гийгүүлэгчийн дунд y нь ы
    if (l === 'vv' && V.test(out) && /^[aeiouöü]/.test(lw.slice(i + 2))) { out += 'вв'; i += 2; continue }
    if (l === 'y' && out && !V.test(out) && /^[^aeiouöüy']/.test(lw.slice(i + 1))) { out += 'ы'; i += 1; continue }
    out += vowelV ? 'ү' : front && c === 'у' ? 'ү' : front && c === 'о' ? 'ө' : c
    i += l.length
  }
  return word === word.toUpperCase() && word.length > 1 ? out.toUpperCase() : word[0] !== lw[0] ? out[0].toUpperCase() + out.slice(1) : out
}
// Латинаар ижил бичигддэг үсгүүдийг нэгтгэнэ: Anhbat → Анхбат (Энхбат биш), Munhzul → Мөнхзул
const latFold = (w) => w.toLowerCase().replace(/[оөуү]/g, 'у').replace(/е/g, 'э').replace(/ий|[йыь]/g, 'и').replace(/(.)\1/g, '$1')
const bone = (w) => w.toLowerCase().replace(/[аэиоөуүыйьъяеёю]/g, '')
// п, ф-тэй нэр томъёо монгол нөхцөлтэй бол монгол үг: programmuudiin, porshyengoor, grafikchid (paypal, coffee биш)
const LAT_TERM = /^(?!.*(?:[cqwx](?!h)|th|ph|ck|tion))[a-zöü]{4,}(?:uud|uudad|chid|gui|iin|iig|iyn|iyg|iinhan|aas|oos|aar|oor|eer|ees|tai|tei|toi|taa|tee|aa)(?:iin|iig|aa|tai|aas|aar|iinhaa|haa|aaraa)?$/i
// Монгол хүн монголоор бичсэн байж болох латин үг: гадаад үсэг, нийлбэргүй, эсвэл монгол нөхцөлтэй, е-г ye гэж бичсэн (Pyersid), Bathaalga
// х-г x-ээр, ц-г c-ээр бичдэг: bexdex, dugancag, shingewterxen, tvwdex → h, ts, v
const latXC = (word) => {
  if (/^t[uv][vw]de/.test(word)) return word.replace(/^t[uv][vw]/, 'tüv').replace(/x/g, 'h')
  if (/^zulgal(?=[aiocxhjs])/.test(word)) return word.replace('zulgal', 'zulgaal').replace(/x/g, 'h')
  if (!/^[a-z]{5,}$/.test(word) || !/x|c(?!h|k)|w|v(?=[^aeiouy])/.test(word) || EN_WORDS.has(word) || TECH_WORDS.has(word) || isEnglish(word) || /ph|th|ck|cc|xx|ww|q|tion|x[cpt]|^ex/.test(word)) return null
  const o = word.replace(/x/g, 'h').replace(/c(?!h)/g, 'ts').replace(/w/g, 'v').replace(/(?<=[^aeiouy]|^)v(?=[^aeiouy])/g, 'ü')
  return /[aeou]h$|[aeou](?:g|n|r|l|s|ts)$|[aeou]h(?:gui|iin|ad|ed|od)$|h[aeou]n?$|gui$|san$|sen$|son$|tai$|tei$|j$/.test(o) && !/[^aeiouyü]{5}/.test(o) ? o : null
}
const latPlain = (word) => {
  const lw = word.toLowerCase()
  // в-г w-гээр бичдэг: harwaldan, Yawuutiin (монгол төгсгөлтэй бол; Windows, browser хэвээр)
  if (lw.includes('w') && !/wh|ww|w[rs]|[oe]w(?![aeiouy])/.test(lw) && !EN_WORDS.has(lw) && !TECH_WORDS.has(lw) && LAT_FORM.test(lw)) return latPlain(word.replace(/w/g, 'v').replace(/W/g, 'V'))
  const w = lw.replace(/kh|ch|sh|ts|zh/g, 'X').replace(/^bath(?=a)/, 'batX')
  return /^[A-ZÖÜ]?[a-zöü']+$/.test(word) && /[aeiouöüy]/i.test(word) && !/[^aeiouöüyv']{4}/.test(w) && (!/[cfpqwx]|th|ph/.test(w) || LAT_TERM.test(word) || (!/[cqwx]|th|ph|ck/.test(w) && /[bdfglmnprstz]ye[a-zöü]/.test(w)))
}
// Түгээмэл монгол товчлол латинаар (UIH → УИХ). Зөвхөн том үсгээр бичсэнийг; англи товчлолтой давхцахгүйг сонгосон
const LAT_ABBR = Object.assign(Object.create(null), { UIH: 'УИХ', ANU: 'АНУ', HHK: 'ХХК', KHHK: 'ХХК', TUHK: 'ТӨХК', TOHK: 'ТӨХК', ETT: 'ЭТТ', MUIS: 'МУИС', SHUTIS: 'ШУТИС', ShUTIS: 'ШУТИС',
  MUBIS: 'МУБИС', ANUS: 'АНУ', NUB: 'НҮБ', NVB: 'НҮБ', ZGH: 'ЗГХ', ZGKH: 'ЗГХ', MAN: 'МАН', MAH: 'МАН', HUN: 'ХҮН', DTsS: 'ДЦС', DTSS: 'ДЦС', MVT: 'МВТ', MUT: 'МҮТ', NDSh: 'НДШ', NDSH: 'НДШ',
  HAOAT: 'ХАОАТ', NUAT: 'НӨАТ', NOAT: 'НӨАТ', SUH: 'СӨХ', SOH: 'СӨХ', TBB: 'ТББ', ONOS: 'ОНОС', ShShGEG: 'ШШГЕГ', UBTZ: 'УБТЗ', MOAJ: 'МҮОНР', BSB: 'БСБ', EMT: 'ЭМТ', EMYa: 'ЭМЯ', EMYA: 'ЭМЯ',
  BShUYa: 'БШУЯ', BSHUYA: 'БШУЯ', ZTG: 'ЗТГ', TEZ: 'ТЭЗ', HUDS: 'ХҮДС', MHZ: 'МХЗ', AH: 'АХ', TsEG: 'ЦЕГ', TSEG: 'ЦЕГ', AAN: 'ААН', UB: 'УБ', GGBG: 'ГГБГ' })
delete LAT_ABBR.MOAJ; delete LAT_ABBR.AH
Object.assign(LAT_ABBR, { UOK: 'УОК', MUZG: 'МҮЗГ', OUHM: 'ОУХМ', TUZ: 'ТУЗ', NBA: 'NBA' })
// UIKh, UIKH, Uih → UIH: kh/h, ts, sh-ийг нэг хэлбэрт оруулж хайна (зөвхөн дор хаяж 2 том үсэгтэй)
const CYR2LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ө: 'o', ү: 'u' }
const LAT_ABBR_N = new Map(Object.entries(LAT_ABBR).map(([k, v]) => [k.toUpperCase().replace(/KH/g, 'H'), v]))
// Википедиад түгээмэл монгол товчлол: латин бичлэгийг (OHU, OKhU, BNMAU, DEMB, TUUG/TOUG) үсгээр нь гаргана
for (const a of ('ЗХУ ОХУ БНМАУ БНХАУ БНСУ БНАСАУ БНАГУ БНАЛАУ БНЭУ ӨАБНУ ХБНГУ ЗСБНХУ ЗСБНХОУ ХБНСЮУ МАХН ШУА ДНХ РНХ ДНБ АИХ МУГЖ СУИС ИТХ НИТХ ОУОХ ОУВС ӨМӨЗО ШУӨЗО ГХЯ ГЯЯ НАХЯ БХЯ ХЗДХЯ БСШУЯ ' +
  'АШТ ДАШТ ЕАШТ УАШТ МОНЦАМЭ УГЗ МУУГЗ УБДС УДЭТ ДБЭТ ДЭМБ ШХАБ МҮЭ МҮАН ХДХВ ТӨҮГ ТӨХХК ТЭЗҮ МҮОНРТ ХААИС МҮХАҮТ МХАҮТ МҮБХ ББСБ ФИБА МСҮТ ҮАБЗ ЗГХЭГ ТҮЦ ОБЕГ БГД БЗД СХД СБД ТЕГ ТТГ ЗДТГ ХАБЭА ЖДҮ МИАТ ЕБС ТӨХ ЦСКА ХК ЗГ АН ХХЗХ МУ ОУИМ ТӨК ТӨБЗГ УДШ ШШГЕГ ТУҮАБ НАТО УЕФА ФИФА ЮНЕСКО ЮНИСЕФ МНТ ЖАЙКА МҮОХ ХААН ГБХНХ ХЗДХ ГССҮТ АУДЭС ГУББГ МСНЭ СЕХ АТГ ХЭҮК УЕПГ НХГ ЭХЭМҮТ ХӨСҮТ').split(' ')) {
  let ks = ['']
  for (const c of a.toLowerCase()) ks = ks.flatMap((k) => (c === 'ө' ? ['o', 'u', 'ö'] : c === 'ү' ? ['u', 'v', 'ü'] : c === 'в' ? ['v', 'w'] : c === 'е' ? ['e', 'ye'] : [CYR2LAT[c]]).map((x) => k + x))
  for (const k of ks) if (!LAT_ABBR_N.has(k.toUpperCase())) LAT_ABBR_N.set(k.toUpperCase(), a)
}
const latAbbr = (w) => (/^[A-ZÖÜ][A-Za-zÖÜ]*[A-ZÖÜ][A-Za-zÖÜ]*$/.test(w) && w.length <= 9 ? LAT_ABBR_N.get(w.toUpperCase().replace(/KH/g, 'H')) ?? null : null)
// ANU-iin → АНУ-ын, UIH-iig → УИХ-ыг: а, о, у-гаар төгссөн товчлол эр үгийн нөхцөлтэй
const abbrSuf = (ab, sf) => (/[АОУ][^ЭӨҮИЯЕЮЁ]?$|^(УИХ|НҮБ)$/.test(ab) ? { ийн: 'ын', ийг: 'ыг', ээс: 'аас', ээр: 'аар', тэй: 'тай', эд: 'ад' }[sf] ?? sf : sf)
const trCache = new Map()
let FREQ_SORTED = null
// Бодит үгийн эхлэл мөн эсэх (хоёртын хайлт): хайлтын салааг эрт тасална
function hasPrefix(p) {
  if (!FREQ_SORTED) FREQ_SORTED = [...new Set([...FREQ.keys(), ...KNOWN.keys()])].filter((w) => /^[а-яөүё]+$/.test(w)).sort()
  let lo = 0, hi = FREQ_SORTED.length
  while (lo < hi) { const m = (lo + hi) >> 1; if (FREQ_SORTED[m] < p) lo = m + 1; else hi = m }
  return lo < FREQ_SORTED.length && FREQ_SORTED[lo].startsWith(p)
}
const TR_CONS = /[бвгджзклмнпрстфхцчшщ]$/
function translitCands(lw) {
  const out = new Map()
  let budget = 20000
  // wt: ховор харгалзааны жин (yu → уу биш юу)
  const rec = (i, acc, wt) => {
    if (budget-- <= 0 || (acc && !hasPrefix(acc) && !Object.keys(CHAT_ABBR).some((k) => k.startsWith(acc)))) return
    if (i === lw.length) { const f = (FREQ.get(acc) ?? KNOWN.get(acc) ?? (CHAT_ABBR[acc] ? 1000 : 0)) * wt; if (f > (out.get(acc) ?? 0)) out.set(acc, f) }
    // taalagdahgu → таалагдахгүй: -гүй-н й-г ихэвчлэн орхидог
    if (i === lw.length && acc.endsWith('гү')) rec(i, acc + 'й', wt)
    // латинаар бичихэд ь-г ихэвчлэн орхидог: huvd → хувьд, surguul → сургууль
    if (TR_CONS.test(acc)) rec(i, acc + 'ь', wt)
    if (i === lw.length) return
    for (const [lat, cyrs] of TR_RULES) {
      if (!lw.startsWith(lat, i)) continue
      // эгшгийн ард и биш й (аих биш айх)
      for (const c of cyrs) { const [ch, w] = Array.isArray(c) ? c : [c, 1]; rec(i + lat.length, acc + ch, wt * w * (ch === 'и' && /[аэоөуүи]$/.test(acc) ? 0.4 : lat === 'e' && ch === 'ө' && !acc.includes('ө') ? 0.05 : 1)) }
    }
  }
  rec(0, '', 1)
  return out
}
// Давтамжид зөвхөн үндэс нь байдаг харь үгийн хувилал: pedagoguud → педагогууд, psihologt → психологт
const LAT_SUFS = new Map()
for (const c of ['', 'ууд', 'үүд', 'нууд', 'нүүд']) for (const e of ['', 'ын', 'ийн', 'ыг', 'ийг', 'гийн', 'гийг', 'йн', 'йг', 'г', 'д', 'т', 'ад', 'эд', 'аас', 'ээс', 'оос', 'аар', 'ээр', 'оор', 'тай', 'тэй', 'той', 'гүй', 'руу', 'рүү', 'луу', 'лүү', 'аа', 'ээ', 'оо', 'чин', 'чид']) {
  const k = [...(c + e)].map((x) => CYR2LAT[x]).join('')
  if (k) for (const v of new Set([k, k.replace('ii', 'i'), k.replace('uu', 'vv'), /ы/.test(e) ? k.replace(/i(?=[ng]$)/, 'ii') : k])) LAT_SUFS.set(v, [...(LAT_SUFS.get(v) ?? []), c + e])
}
function latLoanForm(lw) {
  for (let i = lw.length - 1; i >= 5; i--) {
    const suf = LAT_SUFS.get(lw.slice(i))
    if (suf) for (const [st] of [...translitCands(lw.slice(0, i))].filter(([w]) => LOAN.has(w)).sort((a, b) => b[1] - a[1])) for (const x of suf) if (loanWord(st + x) || (/^чи[нд]$/.test(x) && spell(st + x))) return st + x
  }
  return null
}
// → [кирилл саналууд] эсвэл null
function translit(word) {
  const lw = word.toLowerCase()
  if (trCache.has(lw)) return trCache.get(lw)
  let res = null
  if (/^[a-zöü']+$/.test(lw) && lw.length <= 20) {
    // улаанбаатар → Улаанбаатар: оноосон нэрийг том үсгээр
    const form = (w) => (CHAT_ABBR[w] ? CHAT_ABBR[w] : spell(w) || KNOWN.has(w) ? w : spell(w[0].toUpperCase() + w.slice(1)) ? w[0].toUpperCase() + w.slice(1) : null)
    // зөвхөн нэр болж таарвал (Сөүл) энгийн үгнээс (сүүл) доор эрэмбэлнэ
    // танилцуулья, обьект: сүлжээнд түгээмэл боловч буруу хэлбэрийг зөвөөр нь
    const fixW = (w) => { const h = w.replace(/^төвш/, 'түвш').replace(/^тавибал$/, 'тавьбал').replace(/^(о|су)б(ь)?ект/, '$1бъект'); if (h !== w) return h; const y = w.replace(/ь(?=[яё]$)/, 'ъ'); const st = w.slice(0, -2), q = (x) => FREQ.get(st + x) ?? 0; return y !== w && /[ауоя]/.test(st) && (FREQ.has(y) || KNOWN.has(y)) && Math.max(q('ах'), q('ох')) > q('их') ? y : w } // ярих → ярья зөв
    const c = [...translitCands(lw)].map(([w, f]) => [fixW(w), f]).map(([w, f]) => { const x = _ms.NAME_WORD.test(w) && !spell(w) ? up1(w) : form(w); return [x, x && x !== w && !CHAT_ABBR[w] ? f * 0.2 : f] }).filter(([w]) => w).sort((a, b) => b[1] - a[1])
    const words = [...new Set(c.map(([w]) => w))]
    // low: үсэгтэйгээ муу таарах уншилт (egch → өгч), хөрш үгээр сонгоход оруулахгүй
    const ll = !c.length && lw.length > 5 ? latLoanForm(lw) : null
    if (ll) res = { words: [ll], freq: 1, low: new Set() }
    if (c.length) res = { words: words.slice(0, 3), freq: c[0][1], low: new Set(c.filter(([w, f]) => f < 0.05 * (FREQ.get(w) ?? 0)).map(([w]) => w)) }
  }
  if (trCache.size > 50000) trCache.clear()
  trCache.set(lw, res)
  return res
}
// Латин үгийн бичгийн алдаа: margaasj → маргааш, tolgpi → толгой. Кирилл үгийг латин дуудлагын мөр болгоод (ө=q, ү=w)
// бичсэнтэй нь жигнэсэн зайгаар харьцуулна: o/u нь ө/ү байж болох тул үнэгүй
const LT_MIN = 10, LT_COST = 1.02, LT_F = 0.17
const LT_CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'io', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', ө: 'q', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'w', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'ii', ь: '', э: 'e', ю: 'iu', я: 'ia' }
const LT_SUB = { oq: 0, uq: 0, uw: 0, vw: 0, ow: 0.2, ou: 0.3, uo: 0.3, eq: 0.3, kh: 0.2, vb: 0.5, bv: 0.5, dt: 0.5, td: 0.5, gh: 0.5, hg: 0.5, zj: 0.6, jz: 0.6 }
const LT_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], LT_POS = {}
LT_ROWS.forEach((row, y) => [...row].forEach((c, x) => { LT_POS[c] = [x + y * 0.4, y] }))
const ltNear = (a, b) => { const p = LT_POS[a], q = LT_POS[b]; return p && q && Math.abs(p[1] - q[1]) <= 1 && Math.abs(p[0] - q[0]) <= 1.01 }
const ltSub = (a, b) => { // a: бичсэн үсэг, b: зөв үгийн үсэг (q=ө, w=ү)
  if (a === b) return 0
  const c = LT_SUB[a + b]
  if (c !== undefined) return c
  const alts = b === 'q' ? 'ou' : b === 'w' ? 'uv' : b
  return [...alts].some((x) => ltNear(a, x)) ? 0.7 : /[aeiou]/.test(a) && /[aeiouqw]/.test(b) ? 0.7 : 1
}
const ltFold = (c) => (/[ouqwv]/.test(c) ? 'o' : c)
const ltIns = (s, i) => (ltFold(s[i]) === ltFold(s[i - 1] ?? '') || ltFold(s[i]) === ltFold(s[i + 1] ?? '') ? 0.35 : s[i] === 'i' ? 0.4 : /[aeouqw]/.test(s[i]) ? 0.55 : 0.85)
const ltMask = (s) => { let m = 0; for (const c of s) m |= 1 << (ltFold(c).charCodeAt(0) - 97); return m }
let LT = null
const ltKey = (w) => [...w].map((c) => LT_CYR[c] ?? '').join('')
function ltDist(a, b, max) {
  const n = a.length, m = b.length, D = [new Float32Array(m + 1)]
  for (let j = 1; j <= m; j++) D[0][j] = D[0][j - 1] + ltIns(b, j - 1)
  for (let i = 1; i <= n; i++) {
    const c = new Float32Array(m + 1), p = D[i - 1], da = ltIns(a, i - 1)
    let low = (c[0] = p[0] + da)
    for (let j = 1; j <= m; j++) {
      let v = Math.min(p[j] + da, c[j - 1] + ltIns(b, j - 1), p[j - 1] + ltSub(a[i - 1], b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] !== a[i - 2] && ltSub(a[i - 1], b[j - 2]) <= 0.2 && ltSub(a[i - 2], b[j - 1]) <= 0.2) v = Math.min(v, D[i - 2][j - 2] + 0.6)
      c[j] = v
      if (v < low) low = v
    }
    if (low > max) return 9
    D.push(c)
  }
  return D[n][m]
}
const ltCache = new Map()
const LT_G = 0.1, LT_P = 0.05
const LT_LEN = 4, LT_RARE = 60, LT_NEW = 20, LT_RATIO = 200, LT_NEAR = 0.6, LT_R2 = 30
// → [[кирилл үг, зай, оноо]…] хамгийн сайн нь эхэнд
function latTypo(word, rare) {
  const lw = word.toLowerCase()
  let o = ltCache.get(lw)
  if (o) return o
  if (!LT) {
    LT = new Map()
    for (const [w, f] of FREQ) {
      if (f < LT_MIN || w.length < 3 || !/^[а-яөүё]+$/.test(w)) continue
      const k = ltKey(w)
      let g = LT.get(k.length)
      if (!g) LT.set(k.length, g = { w: [], k: [], m: [] })
      g.w.push(w); g.k.push(k); g.m.push(ltMask(k))
    }
  }
  const a = lw.replace(/ö/g, 'q').replace(/ü/g, 'w').replace(/w(?![q])/g, (c, i) => (lw[i] === 'ü' ? 'w' : 'v')).replace(/kh|x/g, 'h').replace(/hc/g, 'ch').replace(/zh/g, 'j').replace(/ye/g, 'e').replace(/y/g, 'i').replace(/c(?!h)/g, 'ts').replace(/[^a-z]/g, '')
  const m = ltMask(a)
  o = []
  for (let n = a.length - 2; n <= a.length + 2; n++) {
    const g = LT.get(n)
    if (g) for (let i = 0; i < g.w.length; i++) {
      if (bits(g.m[i] ^ m) > 2) continue
      const d = ltDist(a, g.k[i], LT_COST)
      if (d <= LT_COST) { const f = FREQ.get(g.w[i]); o.push([g.w[i], d + (a[0] === g.k[i][0] || ltSub(a[0], g.k[i][0]) === 0 ? 0 : 0.2), 0, f]) }
    }
  }
  // soisn → сойсон: үсэг үсгээр буулгасны ойролцоох ховор үгс
  const lit = !rare && latLiteral(word)?.toLowerCase()
  if (lit) for (const w of suggest(lit, true)) if (/^[а-яөүё]{3,}$/.test(w) && !o.some((x) => x[0] === w)) {
    const d = ltDist(a, ltKey(w), LT_COST)
    if (d <= LT_COST) o.push([w, d, 0, Math.max(3, FREQ.get(w) ?? 0)])
  }
  for (const x of o) x[2] = x[1] - LT_F * Math.log10(x[3])
  o = o.sort((x, y) => x[2] - y[2]).filter(([w]) => spell(w)).slice(0, 6)
  if (ltCache.size > 20000) ltCache.clear()
  ltCache.set(lw, o)
  return o
}
// Object.create(null): 'constructor' зэрэг англи үг прототипийн шинжтэй давхцахгүй
const LAT_PART = Object.assign(Object.create(null), { msj: 'мсж', bgan: 'байгаан', bgch: 'байгаач', uulziy: 'уулзъя', uulziya: 'уулзъя', huitrah: 'хүйтрэх', yvuulchdaa: 'явуулчихдаа', yvuulchih: 'явуулчих', tuslaj: 'тусалж', tuslaach: 'туслаач', bgaan: 'байгаан', bayrllaa: 'баярлалаа', bayarllaa: 'баярлалаа', bairllaa: 'баярлалаа', bayrlaa: 'баярлалаа', ochnoo: 'очноо', teguul: 'тэгвэл', uuyaa: 'ууя', uuya: 'ууя', email: 'имэйл', emaileer: 'имэйлээр', mdhgui: 'мэдэхгүй', mdhgvi: 'мэдэхгүй', surlag: 'сурлага', boh: 'бүх', l: 'л', n: 'нь', ch: 'ч', bn: 'байна', bna: 'байна', bnuu: 'байна уу', bnu: 'байна уу', bga: 'байгаа', ymu: 'юм уу', mini: 'минь', bainuu: 'байна уу', bainu: 'байна уу', zaa: 'за', chini: 'чинь', iin: 'ийн', iig: 'ийг', ym: 'юм', ni: 'нь', yuch: 'юу ч', uyd: 'үед', uyed: 'үед', uulzii: 'уулзъя', uultai: 'үүлтэй', unthaa: 'унтаж', aval: 'авал', moter: 'мотор', moteer: 'мотор', bvl: 'бол', bval: 'бол', bwl: 'бол', anglihel: 'англи хэл', oroshel: 'орос хэл', mongolhel: 'монгол хэл', hyatadhel: 'хятад хэл', yaponhel: 'япон хэл', solongoshel: 'солонгос хэл', eniig: 'үүнийг', unig: 'үүнийг', gd: 'гээд',
  shn: 'сайхан', c: 'ч', bje: 'байжээ', bjee: 'байжээ', ayguu: 'аягүй', ayq: 'аягүй', goi: 'гоё', bee: 'бэ', bhin: 'байхын', chdhgvi: 'чадахгүй', chadq: 'чадахгүй', medq: 'мэдэхгүй', bolq: 'болохгүй', bitii: 'битгий', bwal: 'байвал', bval: 'байвал', saiyan: 'сайхан', ymuu: 'юм уу', thdee: 'тэгэхдээ', snsj: 'сонсож', sht: 'шүү дээ', bhgh: 'байхгүй', bhgu: 'байхгүй', bnshdee: 'байна шүү дээ', wow: 'вов', ntrs: 'нтр',
  goe: 'гоё', goyo: 'гоё', goye: 'гоё', goj: 'гоё', shu: 'шүү', shv: 'шүү', shvv: 'шүү', tm: 'тийм', tiin: 'тийн', estei: 'ёстой', estoi: 'ёстой', ystei: 'ёстой', stoi: 'ёстой', bumaar: 'баймаар', bmaar: 'баймаар', bnaa: 'байна аа', bnaaa: 'байна аа', bain: 'байна',
  bhda: 'байхдаа', bhdaa: 'байхдаа', jhn: 'жаахан', ntr: 'нтр', ksh: 'кш', bgd: 'байгаад', ng: 'нэг', brg: 'бараг', shg: 'шиг', mgl: 'монгол', msh: 'маш', mna: 'манай', um: 'юм', tehdee: 'тэгэхдээ', tegehdee: 'тэгэхдээ', bayrlala: 'баярлалаа', bairlala: 'баярлалаа', bayrlalaa: 'баярлалаа', bairlalaa: 'баярлалаа', byrlala: 'баярлалаа', byrlalaa: 'баярлалаа',
  utasdah: 'утасдах', utasdana: 'утасдана', utasdaj: 'утасдаж', utasdaad: 'утасдаад', utasdsan: 'утасдсан', utasdlaa: 'утасдлаа', utasdya: 'утасдъя', utasdii: 'утасдъя', utasdaarai: 'утасдаарай', utasdaach: 'утасдаач', utasdahgui: 'утасдахгүй', utasdaagui: 'утасдаагүй', utasduul: 'утасдуул', hariya: 'харья', harya: 'харья', hvrgie: 'хүргэе', hurgie: 'хүргэе', hurgeye: 'хүргэе', hvrgeye: 'хүргэе', husie: 'хүсье', hvsie: 'хүсье', husye: 'хүсье', husiy: 'хүсье', hvsye: 'хүсье', gdg: 'гэдэг', en: 'энэ', wee: 'вэ', vee: 'вэ', ersn: 'ирсэн', xx: 'хаха', dandii: 'данды', bgadaa: 'байгаадаа', mn: 'минь', oo: 'оо',
  sh: 'шүү', shd: 'шүү дээ', shde: 'шүү дээ', shdee: 'шүү дээ', shvvde: 'шүү дээ', shvvdee: 'шүү дээ', bnshd: 'байна шүү дээ', bnshde: 'байна шүү дээ', bnashd: 'байна шүү дээ', bnashde: 'байна шүү дээ', bnashdee: 'байна шүү дээ',
  bizde: 'биз дээ', bizdee: 'биз дээ', bnda: 'байна даа', bndaa: 'байна даа', bnle: 'байна лээ', bnlee: 'байна лээ', ymda: 'юм даа', yumda: 'юм даа', ymaa: 'юм аа', ymbn: 'юм байна', ymbna: 'юм байна', yumbna: 'юм байна',
  gsn: 'гэсэн', surguuli: 'сургууль', surguulid: 'сургуульд', bai: 'бай', uruu: 'өрөө', iish: 'ийш', aih: 'айх', nai: 'най', hoi: 'хой', shii: 'ший', teg: 'тэг', zav: 'зав', tavin: 'тавин', obyekt: 'объект', hariyaalal: 'харьяалал', uglunii: 'өглөөний', olonteigoo: 'олонтойгоо', olontoigoo: 'олонтойгоо', tureeslene: 'түрээслэнэ', tureesleh: 'түрээслэх', tureeslej: 'түрээслэж', huvaari: 'хуваарь', edgereerei: 'эдгээрэй', unguiin: 'өнгийн', ungiin: 'өнгийн', utasdahaar: 'утасдахаар', avya: 'авъя', avyaa: 'авъя', mori: 'морь', bdg: 'байдаг', erul: 'эрүүл', hulslene: 'хөлслөнө', hulsluh: 'хөлслөх', hulslesen: 'хөлсөлсөн', ogooroi: 'өгөөрэй', hiiy: 'хийе', hiiye: 'хийе', untraastai: 'унтраастай', bolhoor: 'болохоор', bolhoos: 'болохоос', gsen: 'гэсэн', gj: 'гэж', gd: 'гээд', maani: 'маань', bsn: 'байсан', bsan: 'байсан', bj: 'байж', bgad: 'байгаад', bgaad: 'байгаад', bdag: 'байдаг', bh: 'байх', yahve: 'яах вэ', medku: 'мэдэхгүй', medkue: 'мэдэхгүй ээ', chdku: 'чадахгүй', uguye: 'өгье', uguyu: 'өгье', ogyo: 'өгье', bku: 'байхгүй', bhku: 'байхгүй', bhgu: 'байхгүй', bhgui: 'байхгүй', tgd: 'тэгээд', tgeed: 'тэгээд', nz: 'найз', koffe: 'кофе' })
// "10 min", "3 kg": тооны ард хэмжих нэгж
const LAT_UNIT = Object.assign(Object.create(null), { min: 'мин', sek: 'сек', kg: 'кг', gr: 'гр', km: 'км', sm: 'см', tug: 'төг', say: 'сая' })
// passwordoo → password-оо: латинаар үлдээх үгэнд залгасан нөхцөл
// Монгол өгүүлбэрт хольж бичдэг англи үг: тогтсон зээлсэн үгийг кириллээр (manager → менежер), бусдыг хэвээр нь (meeting, wallet, skin).
// data/english.tsv: түгээмэл англи үг, монгол үгтэй ижил бичигддэг нь (hair → хайр, bag → баг) хасагдсан
const LAT_LOAN = new Map('manager:менежер design:дизайн designer:дизайнер bonus:бонус battery:батарей club:клуб concert:концерт series:сериал fitness:фитнес passport:паспорт visa:виз taxi:такси garage:гараж engineer:инженер rating:рейтинг original:оригинал system:систем blog:блог trend:тренд hashtag:хаштаг seminar:семинар professor:профессор master:мастер vitamin:витамин strategy:стратеги stress:стресс catalog:каталог credit:кредит pizza:пицца cocktail:коктейль clinic:клиник business:бизнес marketing:маркетинг brand:брэнд logo:лого banner:баннер printer:принтер model:модель video:видео group:групп boss:босс bank:банк server:сервер internet:интернет computer:компьютер sport:спорт producer:продюсер program:программ account:аккаунт file:файл chat:чат salad:салад burger:бургер sandwich:сэндвич chocolate:шоколад film:фильм camera:камер platform:платформ format:формат element:элемент media:медиа token:токен form:форм limit:лимит test:тест operator:оператор parameter:параметр process:процесс filter:фильтр final:финал port:порт tablet:таблет virus:вирус vodka:водка whisky:виски yoga:йога protein:протеин talent:талант potential:потенциал plan:план apartment:апартмент standard:стандарт premium:премиум driver:драйвер coffee:кофе'.split(' ').map((x) => x.split(':')))
let ENGLISH = null
const isEnglish = (w) => (ENGLISH ??= new Set(readData('english').split(/\r?\n/).filter(Boolean))).has(w)
const LOAN_SUF = /^([a-z]{3,}?)(iinhee|iinhaa|uudiin|uudiig|uudaa|aasaa|eesee|oosoo|aaraa|eeree|ooroo|taigaa|teigee|toigoo|gaar|geer|goor|giin|giig|naas|nees|noos|goo|gaa|gee|iin|iig|aas|ees|oos|aar|eer|oor|aa|ee|oo|tai|tei|toi|uud|d|g|t)$/
// Зээлсэн үгэнд нөхцөлийг эгшиг зохицлоор: managereer → менежерээр, bankiin → банкийн, videoniig → видео
function latLoan(lw) {
  if (LAT_LOAN.has(lw)) return LAT_LOAN.get(lw)
  const m = lw.match(LOAN_SUF)
  if (!m) return null
  const st = LAT_LOAN.get(m[1]) ?? null
  if (!st) return null
  const back = harmony(st) === 'back', i = m[2]
  const y = back && !/[гжчшкиь]$/.test(st) ? 'ы' : 'ий'
  if (/^g?ii[ng]$/.test(i)) return st.replace(/ь$/, '') + (/и$/.test(st) ? 'й' : /[аоу]$/.test(st) ? 'г' + 'ий' : y) + (/n$/.test(i) ? 'н' : 'г')
  // Эгшгийг үгийнх нь эр, эмээр тааруулна: managertai → менежертэй
  const suf = latLiteral(i).replace(/уу/g, back ? 'уу' : 'үү')
  return st + (back ? suf.replace(/э/g, 'а') : suf.replace(/[аоө]/g, 'э'))
}
const TECH_SUF = /^([a-z]{4,}?)(iin|iig|aas|ees|oos|aar|eer|oor|aa|ee|oo|tai|tei|toi)$/
// Монгол чатад латинаар нь хольж бичдэг техникийн англи үг: хөрвүүлэхгүй, хэл тодорхойлоход тооцохгүй
const TECH_WORDS = new Set('paypal photoshop powerpoint pepsi shopify ford fedex flipkart pinterest playstation photopea podcast pinduoduo philips panasonic pfizer pandora prada fanta fila fifa flutter firefox figma premiere paint epson laptop desktop dropbox popup payoneer stripe support feedback performance freelance framework frontend perplexity copilot snapchat snapdragon deepseek pentium spacex dark light mode site page link file app web default deploy npm publish commit push email online offline login logout update server api bug code chat online wifi nike adidas puma apple huawei toyota lexus prius bmw kfc youtube zoom tiktok instagram insta telegram messenger gmail google facebook fb netflix spotify discord whatsapp viber twitter iphone android samsung windows excel word pdf usb wifi password account screenshot story post comment inbox profile bluetooth link lol omg brb btw idk wtf thx ty pls plz gg np ig dm'.split(' '))
const EN_WORDS = new Set('end data the and is are was were be been to of in on at for with a an i you he she it we they this that these those my your our their me him her us them not but so do does did go no yes ok okay hi hello thanks thank please what when where who why how all can will just get got like love good bad time day new one two from by as or if then than have has had about up out more some any only also very much here there now'.split(' '))
// Толины зураастай нэрийн латин түлхүүр: Улаан-Үд → ulaan-ud
const latNorm = (s) => s.replace(/kh/g, 'h').replace(/zh/g, 'j').replace(/ye/g, 'e').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/y(?![aou])/g, 'i').replace(/ii/g, 'i')
let LAT_HYPH = null
const EN_PMI = 1.5
const LAT_SUF = Object.assign(Object.create(null), { g: 'г', d: 'д', iin: 'ийн', in: 'ын', iig: 'ийг', ig: 'ыг', aas: 'аас', ees: 'ээс', oos: 'оос', tai: 'тай', tei: 'тэй', toi: 'той', ruu: 'руу', luu: 'луу', ad: 'ад', ed: 'эд', od: 'од', aar: 'аар', eer: 'ээр', oor: 'оор', iihan: 'ийхан', ni: 'ны', nii: 'ний', n: 'н', iinhan: 'ийнхан', inhan: 'ынхан' })
const latHyph = () => LAT_HYPH ?? (LAT_HYPH = new Map([...HYPH].map(([k, v]) => [latNorm([...k].map((c) => CYR2LAT[c] ?? c).join('')), v])))
const LAT = /[A-Za-zÖöÜü]/
const WORD_RE = /[А-Яа-яЁёӨөҮүA-Za-zÖöÜü0-9]+(?:[-‑][А-Яа-яЁёӨөҮүA-Za-zÖöÜü0-9]+)*/g
const CYRW = /^[А-Яа-яЁёӨөҮү]+$/
const CHAT_ABBR = Object.assign(Object.create(null), {
  'бн': 'байна', 'бна': 'байна', 'бнуу': 'байна уу', 'бгаа': 'байгаа', 'бгаад': 'байгаад', 'бсан': 'байсан',
  'бх': 'байх', 'бхгүй': 'байхгүй', 'бхаа': 'байхаа', 'бдаг': 'байдаг', 'бйна': 'байна', 'бйгаа': 'байгаа',
  'мэдкү': 'мэдэхгүй', 'мэдкүй': 'мэдэхгүй', 'мэдэхгүээ': 'мэдэхгүй ээ',
  'хд': 'хэд', 'сн': 'сайн', 'ок': 'за', 'оки': 'за', 'тгээд': 'тэгээд', 'тгвэл': 'тэгвэл', 'тгэхээр': 'тэгэхээр',
  'биздэ': 'биз дээ', 'биздээ': 'биз дээ', 'шдээ': 'шүү дээ', 'шд': 'шүү дээ', 'байан': 'байна', 'шдэ': 'шүү дээ', 'ямр': 'ямар', 'юмуу': 'юм уу', 'бгаарай': 'байгаарай', 'бгаач': 'байгаач', 'згр': 'зүгээр', 'зүгр': 'зүгээр', 'хдн': 'хэдэн', 'бж': 'байж', 'бсн': 'байсан',
})
const AFTER_SENT_END = /(^|[.!?…:;"«»(\n]\s*)$/

// Нэг хүсэлтэд удаан санал хайх хугацааны хязгаар (мс)
const BUDGET_MS = 1500, HARD_MS = 2500 // HARD: үүнээс хойш санал нь зөвхөн нэг үсгийн засвар (хэт олон алдаатай урт текст серверийг түгжихгүй)
const MAX_WORD = 40 // үүнээс урт нь үг биш (зайгүй наалдсан текст): санал хайвал минутаар гацна
const tooLong = (w) => w.length > MAX_WORD && (w.length > 120 || w.split('-').some((x) => x.length > MAX_WORD))

// Асуух сул үг: м, н, в-ийн ард бэ, бусад үед вэ (хэн бэ, юу вэ);
// уу/үү үгийн эгшгийг дагана (явах уу, ирэх үү), хос эгшиг/й-ийн ард юу/юү (байгаа юу)
const QPART = new Set(['бэ', 'вэ', 'уу', 'үү', 'юу', 'юү'])
// Нийлмэл үг, гадаад үгэнд сул үг сүүлийн эгшгийг дагана (Сүрэнхор уу, компьютер үү); -гүй дагавар саармаг
function harmony(w) {
  for (const ch of [...w.replace(/х?гүй$/, '')].reverse()) {
    if ('аоуяёю'.includes(ch)) return 'back'
    if ('эөүе'.includes(ch)) return 'front'
  }
  return null // зөвхөн и (нь, бид): аль нь ч болно
}
// Асуух үгтэй өгүүлбэрт вэ/бэ (Ямар цамц авах вэ), асуух үггүйд уу/үү/юу/юү (Чи ирсэн үү): ws нь өмнөх үгс
const WH = /^(?:хэн(?:ий|д|ээс|тэй|ийг|ээр)?|юу(?:г|нд|ны|наас|тай|гаар)?|хаана(?:аас)?|хаанаас|хаашаа|хаагуур|хэзээ|хэзээнээс|хэд(?:эн|ийг|ээр|дүгээр|ий|ээс)?|хэчнээн|ямар|аль|алийг|алинд|яагаад|яаж|яахаар|юунаас|юунд)$/
const NOT_WH = /^(?:ч|нэг|нэгэн|нэгний|л|хэдэн|хамаагүй|янзын|ээ|вэ|бэ|гэж|гэдэг|гэдгийг|гэхээ|гэсэн|гээд|бол|талаар|тухай|болохыг|болохоо|эсвэл|эсэх|уу|үү|юу|юү)$/
function whFix(ws, part) {
  const at = ws.findLastIndex((w) => WH.test(w)), last = ws.at(-1)
  if (/^(?:уу|үү|юу|юү)$/.test(part)) {
    if (at < 0 || at === ws.length - 1 || ws.length - at > 5 || ws.slice(at + 1).some((w) => NOT_WH.test(w) || /(?:[аэоө]{2}г|[хн][ыи]й?г|[аэоө]{2}с|[аэоө]{2}д|х[аэоө]{2}|с[аэоө]?н(?:аа|ээ|оо|өө|ы|ий))$/.test(w)) || /^(?:хэд|эсвэл|нэг|аль)$/.test(ws[at - 1] ?? '')) return null
    if (!/(?:[аэоөи]х|х|с[аэоө]н|н[аэоө]|д[аэоө]г|г(?:аа|ээ|оо|өө)|в[аэоө]?)$/.test(last) || /^(?:мэдэх|мэднэ|санаж|санах|чадах)$/.test(last)) return null
    return /[мнв]$/.test(last) ? 'бэ' : 'вэ'
  }
  if (ws.some((w) => /^(?:хана$|хэн|хэз|хаа[ншг]|хэд|хэч|хич|яа|юу|ямар|аль|али|ягаад|хэр|хир|чухам|ю$)/.test(w)) || ws.length < 2) return null
  if (!/(?:.[аэоөи]х|с[аэоө]н|^байна|гүй)$/.test(last) || !spell(last)) return null
  const v = /[аэиоөуүыяеё][аэиоөуүыйь]$/.test(last), b = harmony(last) === 'back'
  return v ? (b ? 'юу' : 'юү') : b ? 'уу' : 'үү'
}
// -аар/-гээр дагаврын эгшиг үндэстэйгээ зохицоогүй: мэдээгаар → мэдээгээр, аашээр → аашаар, солилцахаасаа → солилцохоосоо
function harmFix(w) {
  const ty = w.match(/^(.{2,})т[аэо]й$/) // нэртай → нэртэй
  if (ty && spell(ty[1])) {
    const v = ty[1].match(/[аэоөуүяёею]/g)?.at(-1), x = ty[1] + 'т' + ('аяую'.includes(v) ? 'а' : 'оё'.includes(v) ? 'о' : 'э') + 'й'
    return x !== w && spell(x) ? x : null
  }
  if (!/([аэоө])\1/.test(w.slice(2))) return null
  for (let i = w.length - 2; i >= 2; i--) for (const c of 'аэоө') {
    const x = w.slice(0, i) + w.slice(i).replace(/[аэоө]/g, c)
    const pv = w.slice(0, i).match(/[аэоөуүяёею]/g)?.at(-1), hv = { а: 'а', я: 'а', о: 'о', ё: 'о', ө: 'ө', э: 'э', е: 'э', ү: 'э' }[pv]
    if (hv && hv !== c) continue // доллар-аас, төлбөртэй-гээр: өмнөх эгшгээ дагана
    if (x !== w && [...x].filter((q, j) => q !== w[j]).length >= 2 && spell(x) && ((FREQ.get(x) ?? 0) > 0 || sufHarm(x))) return x
  }
  return null
}
const sufHarm = (x) => { const v = x.match(/[аэоөуүяёеы]/g) ?? [], a = v.at(-1), b = v.find((q) => 'аоөэүуяёе'.includes(q)); return a === 'а' ? 'ауя'.includes(b) : a === 'о' ? 'оё'.includes(b) : a === 'ө' ? b === 'ө' : a === 'э' && 'эүе'.includes(b) }
// -уудийн → -уудын, ертөнциг → ертөнцийг
const endFix = (w) => { const x = /ууди(?:йн|йг)$/.test(w) ? w.replace(/ий(?=[нг]$)/, 'ы') : /[бвгджзклмнрстхцчш]иг$/.test(w) ? w.slice(0, -1) + 'йг' : /[бвгджзлмнрстцчш](?:оё|ая)$/.test(w) ? w.slice(0, -2) + (w.endsWith('ё') ? 'ъё' : 'ъя') : null; return x && !spell(w) && (spell(x) || (/ууд[ы]/.test(x) && spell(x.replace(/ууд.*/, '')))) ? x : null }
function particleFix(pw, part, rest) {
  if (part === 'бэ' || part === 'вэ') {
    const want = /[мнв]$/.test(pw) ? 'бэ' : 'вэ'
    return want !== part ? want : null
  }
  if (part === 'юу') return /.(?:[аэоөи]х|с[аэоө]н)$/.test(pw) && /^[ \t]*\?/.test(rest) && spell(pw) ? (harmony(pw) === 'back' ? 'уу' : 'үү') : null // "юу" нь бас асуух төлөөний үг
  // "уу" нь уух үйл үг ч байж болно (сүү уу), тиймээс зөвхөн асуултын тэмдэг эсвэл мөрийн төгсгөлийн өмнө
  // ирнэ уу, хийсэн уу, хийх уу: үйл үгийн ард "уу" нь уух биш, асуух сул үг
  const vq = part === 'уу' && pw.length > 3 && /(нэ|нө|сэн|сөн|дэг|дөг|[эөү]х|гүй)$/.test(pw)
  if (!vq && part === 'уу' && !/^[ \t]*\?/.test(rest)) return null
  // үү ургацаг, эрхтний үү: арьсны үү. Өгүүлбэр дунд бол үйл үг, тэмдэг нэрийн ард л асуух сул үг
  if (part === 'үү' && !/^[ \t]*(\?|[.!]|\r?\n|$)/.test(rest) && !/(?:н[аоэө]|с[аоэө]н|д[аоэө]г|[аоэөи]х|гүй|т[аоэ]й|г[аоэө]{2})$/.test(pw)) return null
  const h = harmony(pw)
  if (!h) return null
  const vv = /[аэиоөуүыяеё][аэиоөуүыйь]$/.test(pw)
  if (part === 'юү') return vv ? (h === 'back' ? 'юу' : null) : h === 'back' ? 'уу' : 'үү'
  if (vv) return h === 'back' ? 'юу' : 'юү'
  const want = h === 'back' ? 'уу' : 'үү'
  return want !== part ? want : null
}

// Зөвхөн ь/ъ, давхар гийгүүлэгч, е/э, й/и-гээр ялгаатай бол гадаад нэрийн өөр буулгалт
const translitKey = (w) => w.replace(/[ьъ]/g, '').replace(/е/g, 'э').replace(/й/g, 'и').replace(/([^аэиоөуүы])\1/g, '$1')
const translitVariant = (a, b) => a !== b && translitKey(a) === translitKey(b)

// Тийн ялгалд эгшиг гээгдсэн хэлбэр: бүтэлгүйтлээ ← бүтэлгүйтэл, хүсэлтийг ← хүсэлт биш, -эл/-ал/-ол/-өл + нөхцөл
const DROP_RE = /^(.{3,}[бвгджзклмнпрстфхцчшщ])([лрн])(аа|ээ|оо|өө|аар|ээр|оор|өөр|ийн|ийг|ын|ыг|д|т|тай|тэй|той|аас|ээс|оос|өөс)$/
function droppedVowelKnown(w) {
  const m = DROP_RE.exec(w)
  if (!m) return undefined
  for (const v of 'аэоөи') { const k = KNOWN.get(m[1] + v + m[2]); if (k >= 20) return k }
  return undefined
}

// Ярианы -чих- (хөнөөчихөөд, хийчихсэн, идчихлээ): үйл үгийн үндэс толинд байвал зөв
function chihKnown(w) {
  const m = /^(.{2,})чи(х(аад|ээд|оод|өөд|сан|сэн|сон|сөн|лаа|лээ|лоо|лөө|на|нэ|но|нө|ъя|ье|вал|вэл|вол|вөл|ав|эв|ов|өв|аарай|ээрэй|оорой|өөрэй|даг|дэг|дог|дөг)|хаад|хээд|хоод|хөөд)$/.exec(w)
  if (!m) return undefined
  const v = /[аоуяё]/.test(m[1]) ? ['ах', 'ох', 'их'] : ['эх', 'өх', 'их']
  return spell(m[1] + 'х') || (!/[аэоөуүи]$/.test(m[1]) && v.some((x) => spell(m[1] + x))) ? 50 : undefined // устгуулчихаад
}

// Үндэс нь түгээмэл хэрэглэгддэг бол зохицсон нөхцөлтэй хэлбэр нь ч зөв: муруй → муруйг, дэгдээхэй → дэгдээхэйн
const LANG_ABBR = /^(?:англ|лат|герм|франц|яп|исп|итал|араб|перс|төв|монг|хят|санскр|грек|турк|солон|орос)$/
const LT_N = /лт(?:анд|энд|онд|өнд)(?:аа|ээ|оо|өө)?$/ // тоглолтонд → тоглолтод
const STEM_MIN = 40, RULE_OK = 1e7
const stemOk = new Map()
function goodStem(st) {
  let r = stemOk.get(st)
  if (r === undefined) {
    const k = KNOWN.get(st) ?? 0
    r = k >= STEM_MIN && !KNOWN_TYPO.has(st) && !TYPO_TOP[st] && !/(?:с[аэоө]н|[аэоө]нд|[аэоө]нг|инг|[аэоө]г|ж|в)$/.test(st) && !suspicious(st)
    if (r) { const c = suggest(st).find((x) => !x.includes(' ') && strictDist(st, x.toLowerCase()) <= 0.6); r = !c || k >= (FREQ.get(c.toLowerCase()) ?? 0) }
    if (stemOk.size > 20000) stemOk.clear()
    stemOk.set(st, r)
  }
  return r
}
const G_LOAN = /^г(?=идр|ипер|ипо|етер|омео|омо[а-я]{4}|емо|емат|ист[ао]|ербиц|инек|ондурас|алоген)/
// Эгшиг гээгдэх ёстой үг: зураг + ууд → зургууд, ажил + ууд → ажлууд
const dropsVowel = (st, suf) => /^[аэиоөуүыя]/.test(suf) && /[аэоөи][бвгджзклмнпрстхцчш]$/.test(st) && spell(st.slice(0, -2) + st.at(-1) + suf)
function stemKnown(w) {
  for (let i = w.length - 1; i >= 4 && w.length - i <= 9; i--) {
    const st = w.slice(0, i)
    if ((KNOWN.get(st) ?? 0) >= STEM_MIN && sufFits(st, w.slice(i)) && !dropsVowel(st, w.slice(i)) && goodStem(st)) return KNOWN.get(st)
  }
  return undefined
}
// Дүрмээр зөв болох нь тодорхой хэлбэрүүд
function ruleKnown(w) {
  if (LOAN_RE.test(w)) return RULE_OK
  // үг + -ууд: хэлүүдийн, хөрсүүдээс (хаадууд биш)
  const pl = /^(.{2,}[бвгжзклмнпрстфхцчш])((?:ууд|үүд)(?:ын|ийн|ыг|ийг|[аэ]д|[аэ]{2}[ср]|т[аэ]й|гүй|ынх|ийнх|[аэ]{2})?(?:[аэ]{2}|х[аэ]{2})?)$/.exec(w)
  if (pl && (FREQ.get(pl[1]) ?? 0) >= 200 && spell(pl[1]) && sufFits(pl[1], pl[2]) && !dropsVowel(pl[1], pl[2]) && !/(?:чин|сан|сэн|сон|сөн|даг|дэг|дог|дөг)$/.test(pl[1])) return RULE_OK
  // инфляцид, корпорациуд, операцийн: -ц, -ци хоёр хэлбэр зэрэг хэрэглэгддэг
  const ci = /^(.{3,}ц)и(уд.*|.*)$/.exec(w)
  if (ci && spell(ci[1]) && (!ci[2] || /^(?:й[нг]|г|д|т[аэо]й|гүй|ар|аар|эр|ээр|ас|аас|эс|ээс|о?ор|о?ос|йнхаа|йнхээ|удын|удыг|удад|удаас|удаар|удтай|уд)$/.test(ci[2]))) return RULE_OK
  // хайрханы, ваны: -н-ээр төгссөн үг (орны, явсны шиг эгшиг гээгддэг биш)
  const ny = /^(.{2,}[аоуя])ны$/.exec(w)
  if (ny && (FREQ.get(ny[1] + 'н') ?? 0) >= 10 && spell(ny[1] + 'н') && !spell(ny[1].slice(0, -1) + 'ны')) return RULE_OK
  if (G_LOAN.test(w) && spell(w.replace(/^г/, 'х'))) return RULE_OK // гидрологи, хидрологи
  return undefined
}

// Түгээмэл нэр үг + өгөх-орших ялгалын ерөнхий хамаатуулах (эрсдэлдээ, түвшиндээ)
function reflexKnown(w) {
  const m = /^(.{3,})[дт](аа|ээ|оо|өө)$/.exec(w)
  if (!m) return undefined
  const k = KNOWN.get(m[1]) ?? 0
  return k >= 50 ? k : undefined
}

const LAUGH = /^(?:(?:ха){2,}|(?:хэ){2,}|(?:хи){2,}|(?:хо){2,}|к{2,})[ах]?$/

// Давхарлаж хэрэглэдэг зөв үгс: тус тус, өөр өөр, сая сая
const REDUP = new Set(['тал', 'бие', 'зэрэг', 'эргэн', 'намхан', 'өндөрхөн', 'чаг', 'түг', 'шив', 'тог', 'пад', 'хар', 'цагаан', 'улаан', 'дуу', 'өнгө', 'бүлэг', 'баг', 'цуврал', 'холын', 'ойрын', 'жаахан', 'бяцхан', 'хүн', 'айл', 'гэр', 'сум', 'аймаг', 'газар', 'улс', 'үг', 'өөд', 'дээш', 'доош', 'цааш', 'нааш', 'өдөр', 'орой', 'өглөө', 'ихэнх', 'олонх', 'төгрөг', 'дог', 'тус', 'өөр', 'сая', 'олон', 'янз', 'хэд', 'нэг', 'бага', 'аажим', 'удаа', 'дахин', 'улам', 'ойр', 'зарим', 'хэн', 'юу', 'ямар', 'аль', 'тэр', 'мянга', 'зуу', 'арав', 'хоёр', 'гурав', 'бөөн', 'хааяа', 'сайн', 'тийм', 'за', 'зүгээр', 'ээ', 'хаа', 'хэзээ', 'хаана', 'жижиг', 'том', 'өдөр', 'жил', 'хором', 'алхам', 'шат', 'үе', 'шинэ', 'удаан', 'хурдан', 'төрөл', 'хэсэг', 'урт', 'өндөр', 'сайхан', 'гоё'])

// Хойт эгшигтэй гадаад нэрийн сүүлийн и: Путиныг, Путины (Путинийг ч хэрэглэгддэг)
// Монгол хүний нэр ихэвчлэн хоёр хэсгээс бүтнэ: Сэцэн+дорж, Марал+маа, Номин+эрдэнэ
const NAME_A = 'алтан|амар|анхбаяр|анх|ану|ариун|бадам|баяр|баасан|балдан|бат|билгүүн|билэг|болд|болор|булган|буян|бямба|ганбат|ган|гал|гантулга|гэрэл|даваа|дагва|дамдин|даш|дорж|должин|дулам|дэлгэр|жавхлан|жамьян|жаргал|зол|золбаяр|идэр|ичин|лувсан|лхагва|маргад|марал|мөнгөн|мөнх|мягмар|мядаг|нандин|нар|наран|норов|номин|ном|нямаа|ням|одон|од|отгон|оюун|оюу|онон|пүрэв|пунцаг|пэлжид|равдан|раднаа|рэнцэн|саран|сар|сайхан|содном|сод|солонго|сүрэн|сүх|сэлэнгэ|сэр|сэргэлэн|сэцэн|төгс|төр|төмөр|түвшин|түмэн|түмэнд|тэмүү|уран|уянга|хонгор|хулан|хүслэн|хишиг|цагаан|цэвэл|цэвээн|цэдэн|цэнд|цэрэн|цэцэг|цэцэн|чимэд|чимэг|чинбат|чин|чулуун|шинэ|шижир|шүр|эрдэнэ|энх|эрх|эрхэм|янжин|ядам|алтанцэцэг|өлзий|өнөр|өсөх|үүрийн'
const NAME_B = 'амгалан|жавхлан|баатар|бат|баяр|билэг|болд|буян|бүрэн|бадрах|бадрал|гарав|гэрэл|дэлгэр|дорж|дулам|жав|жаргал|зул|зориг|заяа|мандах|маа|мөнх|мөрөн|нар|наран|ням|нямаа|очир|пүрэв|санаа|сайхан|сүрэн|сүх|суурь|тогтох|тулга|тунгалаг|түвшин|түшиг|төгс|төр|туяа|уул|уянга|хуяг|хүү|хүүхэн|хишиг|хүлэг|цэцэг|цэцгээ|чимэг|чулуун|чулуу|шагай|эрдэнэ|энх|од|одон|өлзий|өнөр|жин|дэмбэрэл|цогт|сайн|солонго|ундрах|хонгор|хүслэн|төмөр|дарь|мижид|самбуу|ганд|гомбо|жамц|лхам|нэрэн'
const NAME2 = new RegExp('^(?:' + NAME_A + ')(' + NAME_B + ')(.*)$')
const QW_LAT = /(^|[^a-z])(yu+|hen|khen|haa?na?|yamar|hedi?|heden|yaa[a-z]*|yag+aad|hez+ee|alin)(?![a-z])[^.!?]*$/i
// Нийлмэл нэрийн о/ө, у/ү-г бүрэлдэхүүн үгээр нь таана: Munkhjavkhlan → Мөнхжавхлан
// Зээлдсэн үг, орос нэр (mongol-bichig.js LOANS) нөхцөлтэйгээ: свитерээ, диван дээр, Настягийн
const LOANW_SUF = '(?:ууд|үүд)?(?:[аэо]?нд(?:аа|ээ|оо)?|[ыи]?й?[нг]|н?ы|г?ий[нг]|н?ий|т|д|[аэо]д|т[аэо]й|(?:аа|ээ|оо)[срд]?|(?:[ыи]й?г|т|д|[аэо]д|аас|ээс|оос|аар|ээр|оор|т[аэо]й)(?:аа|ээ|оо)|гүй|н[уү]?у?уд)?'
const LOAN_RE = new RegExp(`^(?:${[...LOANS, ...LOAN_NAMES].map((w) => w.toLowerCase().replace(/ь$/, '[ьи]?')).join('|')})${LOANW_SUF}$`)
const LOAN_LAT = new Map()
{
  const M = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', ө: 'u', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya' }
  for (const w of [...LOANS, ...LOAN_NAMES]) {
    const key = [...w.toLowerCase()].map((c) => M[c]).join('')
    for (const k of [key, [...w.toLowerCase()].map((c) => (c === 'ь' ? 'i' : M[c])).join('')]) if (!LOAN_LAT.has(k)) LOAN_LAT.set(k, w)
  }
  LOAN_LAT.set('jins', 'джинс')
}
function latLoanWord(word) {
  const lw = word.toLowerCase(), cut = lw.replace(/kh|x/g, 'h').replace(/iy(?=[ng])/g, 'ii').replace(/(?<=[^aeiouy])ye/g, 'e')
  const m = /^(.+?)(iin|in|yn|ii|ig|yg|iig|d|t|g|n|tai|toi|tei|aas|oos|ees|aar|oor|eer|aa|ee|oo|gui|nii|uud[a-z]{0,6}|giin|giig)?$/
  for (let n = cut.length; n >= 4; n--) {
    const w = LOAN_LAT.get(cut.slice(0, n)), suf = cut.slice(n)
    if (!w || (suf && !m.exec('x' + suf)?.[2]) || (LOAN_NAMES.has(w) && word[0] === lw[0])) continue
    return !suf ? w : addLatSuf(w, suf)
  }
  return null
}
// Орос овог: Timofeev → Тимофеев, Petrovnag → Петровнаг
const RU_NAME = /^([A-Z][a-z]{1,}(?:[oe]va?|[oe]vich|[oe]vna|[iy]nskii?y?|ovskii?y?|enko))(iin|in|yn|ig|yg|iig|d|t|g|n|tai|toi|tei|aas|oos|ees|aar|oor|eer)?$/
function latRuName(word) {
  const m = RU_NAME.exec(word)
  if (!m || m[1].length < 5 || isEnglish(word.toLowerCase()) || isEnglish(m[1].toLowerCase())) return null
  let st = latLiteral(m[1])
  if (!st || /[a-z]/i.test(st)) return null
  st = st.replace(/э/g, 'е').replace(/ск(?:ы|ий|и|иы)$/, 'ский')
  if (!m[2]) return st
  return addLatSuf(st, m[2])
}
function addLatSuf(st, sfx) {
  if (/ь$/.test(st) && /^i/.test(sfx)) st = st.slice(0, -1) // эндотелийн
  if (/ь$/.test(st) && /^[aeo]{2}/.test(sfx)) st = st.replace(/ь$/, 'и') // портфелиоо
  const back = /[аоуяыё][^аоуяыэеөүиё]*$/.test(st) || /в$/.test(st)
  const suf = /^(?:iin|in|yn|giin)$/.test(sfx) ? (/[аяое]$|^[А-ЯЁӨҮ].*и$/.test(st) ? 'гийн' : /и$/.test(st) ? 'йн' : /ий$/.test(st) ? 'н' : back && !/[цжчшгк]$/.test(st) ? 'ын' : 'ийн') : /^(?:ig|yg|iig|giig)$/.test(sfx) ? (/[аояе]$|^[А-ЯЁӨҮ].*и$/.test(st) ? 'г' : /и$/.test(st) ? 'йг' : back && !/[цжчшгк]$/.test(st) ? 'ыг' : 'ийг') : sfx === 'gui' ? 'гүй' : sfx === 'nii' ? (back ? 'ны' : 'ний') : sfx === 'ii' ? (back ? 'ы' : 'ий') : sfx === 'uud' ? (back ? 'ууд' : 'үүд') : /^uud/.test(sfx) ? addLatSuf(back ? 'ууд' : 'үүд', sfx.slice(3)) : latLiteral(sfx)
  return st + suf
}
function latName(word) {
  const l = latLiteral(word)?.toLowerCase()
  if (!l || (l.match(/[оуү]/g) ?? []).length > 5) return null
  let vs = ['']
  for (const c of l) vs = vs.flatMap((x) => (c === 'о' ? ['о', 'ө'] : c === 'у' || c === 'ү' ? ['у', 'ү', 'ө'] : [c]).map((y) => x + y))
  const w = vs.find((x) => { const m = NAME2.exec(x); return m && /^(т|ы?н|ийн|ы?г|ийг|тай|тэй|той|аас|ээс|оос|өөс|аар|ээр|оор|өөр|д)?$/.test(m[2]) })
  return w ? up1(w) : null
}
const up1 = (w) => w[0].toUpperCase() + w.slice(1)
function compoundName(lower) {
  const m = NAME2.exec(lower)
  if (!m) return false
  return !m[2] || (m[2].length <= 7 && spell(m[1] + m[2])) || (m[2].length <= 7 && spell(up1(m[1] + m[2])))
}
function nameCaseOk(word, lower) {
  if (word[0] === lower[0] || /[гч]чид/.test(lower) || /жилчид/.test(lower)) return false // Ажилчидын → Ажилчдын
  if (compoundName(lower)) return true
  const cs = CASE_END.exec(lower) // Чингэлтэйд, Эрдэнэтээс: нэр нь толинд байвал нөхцөлтэй нь ч зөв
  if (cs && (!spell(cs[1]) || loadCaps().has(cs[1]) || cs[1] === 'чингэлтэй') && spell(up1(cs[1])) && sufFits(cs[1], cs[2])) return true
  // Тэмүүлэнгээс, Билгүүнгийн: -н-ээр төгссөн нэр
  const ng = /^(.{3,}[аэоөуүи]н)г(ээс|аас|оос|өөс|ээр|аар|оор|өөр|ийн|ийг)$/.exec(lower)
  if (ng && (FREQ.get(ng[1]) ?? 0) >= 20 && spell(up1(ng[1])) && (!spell(ng[1]) || ng[1] === 'тэмүүлэн')) return true
  const m = /^(.*[аоуы].*и[бвдзклмнпрстфхц])(ы|ыг|ын|ыд|ыгаа|ынх|ынхан|ынхаа)$/.exec(lower)
  return !!m && spell(m[1][0].toUpperCase() + m[1].slice(1))
}

// Тооны сүүлийн дуудагдах үгийн эгшгийн төрөл: э (нэг, ер), ө (дөрөв, ес, дөч), а/о (бусад)
function numClass(n) {
  n = n.replace(/^0+/, '')
  if (!n) return null
  const z = n.length - n.replace(/0+$/, '').length
  if (z === 0) return { 1: 'э', 4: 'ө', 9: 'ө', 2: 'о', 7: 'о' }[n.at(-1)] ?? 'а'
  if (z === 1) return { 4: 'ө', 9: 'э', 2: 'о' }[n.at(-2)] ?? 'а'
  return 'а' // зуу, мянга, сая
}
const NUM_SUF = /^[нг]?(ы|ий|ыг|ийг|ын|ийн|д|т|нд|[аэоө]{2}[срд]|[иу][аоэ]д|[иу][аоэ]с|т[аэо]й|ны|ний|ныг|нийг)$/
const NUM_FRONT = { а: 'э', о: 'э', у: 'ү', ы: 'ий' }
const NUM_BACK = { э: 'а', ө: 'о', ү: 'у' }
function numSuffixFix(word) {
  const m = /^(\d+)([-‑])([а-яөүё]+)$/.exec(word)
  if (!m) return null
  const cls = numClass(m[1]), suf = m[3]
  if (suf === 'ний' && (cls === 'а' || cls === 'о')) return m[1] + m[2] + 'ны' // 25-ний → 25-ны
  if (suf === 'ийн' && /(^|[^1])[2358]$|10$/.test(m[1])) return m[1] + m[2] + 'ын'
  if (!cls || suf.length > 6 || (suf.length >= 3 && !NUM_SUF.test(suf) && spell(suf))) return null // 11-сарын: нөхцөл биш, үг
  let fixed
  if (cls === 'а' || cls === 'о') {
    if (!/[эөү]/.test(suf)) return null
    fixed = suf.replace(/[эөү]/g, (c) => (c === 'э' && cls === 'о' ? 'о' : NUM_BACK[c])).replace(/ний$/, 'ны').replace(/ийг$/, 'ыг')
  } else {
    if (!/[аоуы]/.test(suf)) return null
    fixed = suf.replace(/т[ао]й$/, 'тэй').replace(/[аоуы]/g, (c) => (cls === 'ө' && (c === 'а' || c === 'о') ? 'ө' : NUM_FRONT[c])).replace(/ни$/, 'ний').replace(/ыг$/, 'ийг')
  }
  return fixed === suf ? null : m[1] + m[2] + fixed
}

// Зураасгүй, эсвэл зайтай бичсэн: 25ны → 25-ны, 5р → 5-р, 10 нд → 10-нд (5кг, 10м, 3д кино биш)
const NUM_TAIL = /^(р|нд|ны|ний|ныг|нийг|ын|ийн|ыг|ийг|[нг]?(аас|ээс|оос|өөс)|(аад|ээд|оод|өөд)|тай|тэй|той|(уул|үүл)(аа|ээ)|(иул|иүл)(аа|ээ))$/
const NUM_UNIT = /^(мм|см|дм|км|кг|мг|гр|мл|дб|мб|гб|тб|квт|мвт|вт|гц|мгц|ггц|цаг|мин|сек)$/
function numJoin(n, suf) {
  if (n.length > 6) return null
  if (!NUM_TAIL.test(suf)) return null
  const w = n + '-' + suf
  return suf === 'р' ? w : numSuffixFix(w) ?? w
}

// Зай, цэг таслал, том үсэг. Чатаар жижиг үсгээр бичсэн бичвэрт том үсэг шаардахгүй: өгүүлбэрүүдийн ихэнх нь томоор эхэлсэн үед л
const ABBR_DOT = new Set('гр проф акад док инж ген хур дэд дэс хош мэт гм нь ба зэрэг жич тус дугаар хуудас бүл зүйл'.split(' '))
const LANDS = 'монгол|орос|хятад|солонгос|япон|америк|герман|франц|англи|казахстан|турк|энэтхэг|итали|испани|канад|австрали|европ|ази|африк|тайланд|вьетнам|сингапур|малайз|польш|чех|унгар|украин|швед|норвег|финлянд|голланд|швейцар|австри|египет|бразил|дубай'
const LAND_CASE = new RegExp('^(' + LANDS + ')(д|т|ад|эд|оос|аас|ээс|өөс|иас|руу|рүү|луу|лүү)$'), LAND = new RegExp('^(' + LANDS + ')(ын|ийн|ы)?$')
const REGIONS = new Set('архангай баянхонгор булган говьсүмбэр дорноговь дорнод дундговь завхан орхон өвөрхангай өмнөговь сүхбаатар сэлэнгэ төв увс ховд хөвсгөл хэнтий'.split(' '))
const CITIES = new Set('дархан эрдэнэт чойбалсан мөрөн'.split(' '))
// Энгийн үгтэй давхацдаг нэр: зөвхөн «болд ах», «сараа эгч», «дорж гэдэг хүн», «нэрийг нь туяа гэдэг» үед
const NAME_WORD = new Set('болд бат сараа туяа дорж баяр баяраа болор болороо болормаа гэрэл гэрэлээ оюун оюунаа оюука цэцэг цэцгээ чимэг чимгээ сүх сүхээ төмөр төмөрөө эрдэнэ очир пүрэв пүрвээ даваа лхагва баасан бямба ням мягмар дулам дулмаа долгор норов намжил сүрэн цэрэн цэрмаа жаргал зориг золоо ганаа ганбаа батаа баатар тулга ууганаа отгон отгоо одон одноо мөнхөө энхээ энхээ номин саруул хулан уянга солонго нараа нарангэрэл тунгаа түвшин түвшээ эрхэс билгүүн тэмүүлэн анужин мишээл марал маралаа ариунаа алтаа алимаа нямаа нямка дэлгэр хишгээ хишиг буян буянаа чулуун чука сэргэлэн амар амараа тэгшээ бадам бадмаа ханд дэжид хорлоо содном самбуу жамъян ванчиг гомбо лувсан данзан цогт цогоо энэрэл мичид янжмаа хонгор хонгороо'.split(' '))
// Энгийн үг болдоггүй нэр: дангаараа ч, нөхцөлтэй ч том үсгээр
const NAME_ONLY = /^(анужин|билгүүн|болормаа|дулмаа|бадмаа|цэрмаа|золзаяа|номин|оюунаа|ариунаа|сүхээ|пүрвээ|батаа|ганбаа|энхээ|мөнхөө|отгоо|алимаа|янжмаа|дэжид|жамъян|ванчиг|ундармаа|сувдаа|наранцацрал)(?:г?(?:ий|ы)н|г?ий?г|ыг|д|т|тай|тэй|той|төй|г?(?:аас|ээс|оос|өөс)|г?(?:аар|ээр|оор|өөр))?$/
const NAME_TITLE = /^(ах|эгч|гуай|багш|дарга|захирал|эмч|авга|нагац)(ы?н|ийн|ын|д|нд|т|ад|ид|тай|тэй|той|аас|ээс|аар|ээр|ыг|ийг|руу|рүү|аа|ээ|даа|тайгаа|тэйгээ|нар|маань|минь|чинь)?$/
function lowerName(w, p, n, n2) {
  if (w === 'тэмүүлэн') return /^(найз|ах|эгч|дүү|хүү|охин|багш|эмч|нөхөр|анд)$/.test(p) ? up1(w) : null // морь тэмүүлэн давхив: үйл үг
  if (NAME_ONLY.test(w)) return w === 'номин' && /^(хөх|ногоон|цэнхэр|шогшир|чулуу|өнгө)/.test(n) ? null : up1(w)
  const h = /^([а-яөүё]+)-([а-яөүё]+?)(?:тай|тэй|той|төй|ийн|ын|ийг|ыг|д|т|аас|ээс|оос|өөс|аар|ээр|оор|өөр|гийн|гийг)?$/.exec(w)
  if (h && compoundName(h[1] + h[2]) && !HYPH.has(w)) return up1(h[1]) + '-' + up1(w.slice(h[1].length + 1))
  if (!NAME_WORD.has(w)) return null
  if (NAME_TITLE.test(n) && !/(ын|ийн|ий|ы)$/.test(p)) return up1(w)
  if (/^(гэдэг|гэгч)$/.test(n) && (/^(хүн|найз|залуу|эмэгтэй|эрэгтэй|охин|хүү|багш|эмч|ах|эгч|оюутан|сурагч|нэртэй)/.test(n2) || p === 'намайг')) return up1(w)
  if (n === 'нэртэй' && /^(хүн|найз|залуу|эмэгтэй|эрэгтэй|охин|хүү|багш|эмч|ах|эгч|оюутан|сурагч|хүүхэд)/.test(n2)) return up1(w)
  return null
}
function styleIssues(text, toks, inUrl) {
  const out = []
  const put = (start, end, sug, message) => { if (!inUrl(start)) out.push({ start, end, word: text.slice(start, end), type: 'style', message, suggestions: [sug] }) }
  // Алим ,лийр → Алим, лийр; уу ? → уу?
  for (const m of text.matchAll(/(?<=[А-Яа-яӨөҮүЁё0-9»”")\]]) +([,.!?;:]+)(?=\s|$|[А-Яа-яӨөҮүЁё«“])/g)) {
    const q = m[1]
    if (/^\.\.|^,,|^:$/.test(q)) continue
    const e = m.index + m[0].length
    put(m.index, e, q + (/[А-Яа-яӨөҮүЁё«“]/.test(text[e] ?? '') ? ' ' : ''), 'Цэг, таслалын өмнө зай авахгүй')
  }
  // Алим,лийр → Алим, лийр
  for (const m of text.matchAll(/(?<=[а-яөүё)»”]),(?=[А-Яа-яӨөҮүЁё«“])/g)) put(m.index, m.index + 1, ', ', 'Таслалын ард зай авна')
  // ирсэн.Би → ирсэн. Би (Б.Болд, Га.Бат, гр.Дорж биш)
  for (const m of text.matchAll(/([А-Яа-яӨөҮүЁё]+)([.!?]+)(?=[А-ЯӨҮЁ][а-яөүё.])/g)) {
    const w = m[1]
    if (w.length < 3 || /[А-ЯӨҮЁ]$/.test(w) || (w.length < 4 && /^[А-ЯӨҮЁ]/.test(w)) || ABBR_DOT.has(w.toLowerCase()) || /^\.{2}$/.test(m[2])) continue
    put(m.index + w.length, m.index + m[0].length, m[2] + ' ', 'Өгүүлбэрийн хооронд зай авна')
  }
  for (const t of toks) if (t[0].endsWith('сч')) { const l = t[0].toLowerCase(), f = modernSch(l); if (f) put(t.index, t.index + l.length, t[0][0] + f.slice(1), 'Одоогийн журмаар ингэж бичнэ') }
  // ( ах ) → (ах)
  for (const m of text.matchAll(/\( +(?=[А-Яа-яӨөҮүЁё0-9])|(?<=[А-Яа-яӨөҮүЁё0-9.!?]) +\)/g)) {
    if (m[0].endsWith(')') && text.lastIndexOf('(', m.index) <= text.lastIndexOf(')', m.index)) continue // байна ) — инээмсэглэл
    put(m.index, m.index + m[0].length, m[0].trim(), 'Хаалтын дотор талд зай авахгүй')
  }
  // Үгийн хооронд илүү зай
  for (const m of text.matchAll(/(?<=[А-Яа-яӨөҮүЁё0-9,.!?]) {2,3}(?=[А-Яа-яӨөҮүЁё])/g)) put(m.index, m.index + m[0].length, ' ', 'Илүү зай байна')
  // Том үсэг
  let cap = 0
  const low = [], cyr = (t) => t && CYRW.test(t[0])
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k]
    if (!cyr(t)) continue
    const a = toks[k - 1], gap = text.slice(a ? a.index + a[0].length : 0, t.index)
    if (/^(нь|ба|ч|л|уу|үү|юу|юү|вэ|бэ|төдийгүй|болон|мөн)$/.test(t[0]) && a) continue
    if (a) {
      if (!/^["»”)]?[.!?]\s+["«“]?$/.test(gap)) continue
      if (/^\d/.test(a[0]) || a[0].length < 3 || ABBR_DOT.has(a[0].toLowerCase()) || /^(гэ|хэмээ)/.test(t[0])) continue
    } else if (/[^\s"«“(]/.test(gap)) continue
    if (/^[А-ЯӨҮЁ]/.test(t[0])) cap++
    else low.push(t)
  }
  if (!cap || cap < low.length) return out
  const up = (w) => w[0].toUpperCase() + w.slice(1)
  for (const t of low) put(t.index, t.index + t[0].length, up(t[0]), 'Өгүүлбэрийг том үсгээр эхэлнэ')
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k], w = t[0]
    if (!CYRW.test(w.replace(/-/, '')) || w !== w.toLowerCase()) continue
    const b = toks[k + 1], n = b && /^ +$/.test(text.slice(t.index + w.length, b.index)) ? b[0].toLowerCase() : ''
    const c = toks[k + 2], a = toks[k - 1]
    const nm = lowerName(w, a ? a[0].toLowerCase() : '', n, n && c && /^ +$/.test(text.slice(b.index + b[0].length, c.index)) ? c[0].toLowerCase() : '')
    if (nm) { if (!low.includes(t)) put(t.index, t.index + w.length, nm, 'Хүний нэрийг том үсгээр эхэлж бичнэ') }
    else if (LAND_CASE.test(w) && !LAND.test(n)) put(t.index, t.index + w.length, up(w), 'Улсын нэрийг том үсгээр эхэлж бичнэ')
    else if ((LAND.test(w) && /^(улс|улсын|улсад|улсаас|улстай)$/.test(n) && !/^\s*төр/.test(text.slice(b.index + b[0].length))) || (REGIONS.has(w) && /^(аймаг|аймгийн|аймагт|аймгаас|аймгийг)$/.test(n)) || (CITIES.has(w) && /^(хот|хотын|хотод|хотоос)$/.test(n))) put(t.index, t.index + w.length, up(w), 'Газар нутгийн нэрийг том үсгээр эхэлж бичнэ')
  }
  return out
}

// opts.style: true бол зай, цэг таслал, том үсгийн алдааг ч (type: 'style') буцаана
// Хуучин гар, фонтоор бичсэн ө/ү: Тєрийн, хїн, ѳдөр, хvн, Yлсын → өөрөөр кодлогдсон адилхан үсгийг сольж шалгана (урт нь өөрчлөгдөхгүй)
const LOOK = { є: 'ө', Є: 'Ө', ѳ: 'ө', Ѳ: 'Ө', ɵ: 'ө', Ɵ: 'Ө', ї: 'ү', Ї: 'Ү', ѵ: 'ү', Ѵ: 'Ү', γ: 'ү', ұ: 'ү', Ұ: 'Ү', v: 'ү', V: 'Ү', Y: 'Ү' }
const LOOK_RE = /[А-Яа-яЁёӨөҮүєЄѳѲɵƟїЇѵѴγұҰvVY]*[єЄѳѲɵƟїЇѵѴγұҰvVY][А-Яа-яЁёӨөҮүєЄѳѲɵƟїЇѵѴγұҰvVY]*/g
function fixLook(text) {
  if (!/[єЄѳѲɵƟїЇѵѴγұҰvVY]/.test(text) || !/[а-яё]/i.test(text) || /[іґқңғәһўђћљњџ]/i.test(text)) return text // украин, казах, беларусь, серб текст
  return text.replace(LOOK_RE, (w, i) => {
    if (!/[А-Яа-яЁёӨөҮү]/.test(w) || /[A-Za-zÖöÜü0-9]/.test((text[i - 1] ?? '') + (text[i + w.length] ?? ''))) return w
    if (/[vVY]/.test(w) && !/[а-яё]/.test(w) && w.length < 4) return w
    return w.replace(/[^А-Яа-яЁёӨөҮү]/g, (c) => LOOK[c] ?? c)
  })
}
export function check(text, ignore = [], opts = {}) {
  const look = fixLook(text)
  if (look !== text) {
    const r = check(look, ignore, opts).map((i) => ({ ...i, word: text.slice(i.start, i.end) })), ig = new Set(ignore.map((w) => w.toLowerCase()))
    for (const m of text.matchAll(LOOK_RE)) {
      const start = m.index, end = start + m[0].length, to = look.slice(start, end)
      if (to !== m[0] && !ig.has(m[0].toLowerCase()) && !r.some((i) => i.start < end && i.end > start)) r.push({ start, end, word: m[0], type: 'spelling', message: 'Ө, ү-тэй адилхан харагддаг өөр үсэг орсон', suggestions: [to] })
    }
    return r.sort((a, b) => a.start - b.start)
  }
  if (/[иеИЕоОuU][\u0306\u0308]/.test(text)) { // macOS-оос хуулсан и + ̆ → й: нэгтгэж шалгаад байрлалыг буцаана
    const at = []
    let t = ''
    for (let i = 0; i < text.length; i++) { const two = /[\u0306\u0308]/.test(text[i + 1] ?? '') ? text.slice(i, i + 2).normalize('NFC') : ''; at.push(i); if (two.length === 1) { t += two; i++ } else t += text[i] }
    at.push(text.length)
    return check(t, ignore, opts).map((i) => ({ ...i, start: at[i.start], end: at[i.end], word: text.slice(at[i.start], at[i.end]) }))
  }
  const t0 = Date.now()
  const level = () => { const d = Date.now() - t0; return d > HARD_MS ? 2 : d > BUDGET_MS }
  const ignoreSet = new Set(ignore.map((w) => w.toLowerCase()))
  const issues = [], pinned = new Set() // pinned: дүрмээр шийдсэн эхний санал, хөрш үгээр дахин эрэмбэлэхгүй
  let prev = null
  const toks = [...text.matchAll(WORD_RE)].filter((t) => {
    if (!tooLong(t[0])) return true
    if (/^[а-яөүё]{41,}$/i.test(t[0]) && !/^(.{1,3})\1+$/i.test(t[0])) issues.push({ start: t.index, end: t.index + t[0].length, word: t[0], type: 'spelling', message: 'Хэт урт үг: зай нь арилсан байж магадгүй', suggestions: [] })
    return false
  })
  const longN = issues.length
  // хөрш үг: нэг мөрөнд, зөвхөн кирилл (вэб текстийг тоолсонтой ижил)
  const nb = (k) => {
    const t = toks[k]
    return t && CYRW.test(t[0]) ? t[0].toLowerCase() : null
  }
  // Википедиад тааралдсан (бо, хэ, хюн) ч хөршүүд нь өөр үг рүү хүчтэй заавал алдаа: энэ бо вакцины → энэ бол
  const knownSlip = (k, lower, start, end) => {
    const a = toks[k - 1], b = toks[k + 1], gap = (x, y) => text.slice(x.index + x[0].length, y.index), num = (t) => (/^\d/.test(t[0]) ? '0' : null)
    const gp = a ? gapMark(gap(a, toks[k]), '<s>', nb(k - 1) ?? num(a)) : '<s>', gn = b ? gapMark(gap(toks[k], b), '</s>', nb(k + 1) ?? num(b)) : /^\s*[.!?\n]/.test(text.slice(end)) ? '</s>' : '?'
    if (!gp || !gn || /^(?:хэмээ|гэдэг|гэх|гэгч|нэрт|овог)/.test(gn) || /^\s*(?:\.{2,}|…)/.test(text.slice(end, end + 6)) || (gp === '<s>' && /^(?:<\/s>|\?)$/.test(gn))) return null
    NB2 = [k > 1 && /^\s+$/.test(gap(toks[k - 2], a)) ? toks[k - 2][0].toLowerCase() : '', k + 2 < toks.length && /^\s+$/.test(gap(b, toks[k + 2])) ? toks[k + 2][0].toLowerCase() : '']
    return knownAlt(lower, gp, gn)
  }
  // Орос гараар бичсэн текст: ө/ү огт байхгүй, мөн у/о-г ү/ө болговол л зөв болох үг олон байна
  // Латинаар бичсэн монгол текст: латин үгсийн ихэнх нь түгээмэл монгол үг болж хөрвөх ёстой (англи текстийг хөндөхгүй)
  const latTy = new Map() // алдаатай латин үг → хувилбарууд
  let latMode = false, latSure = false, latPrev = null
  const vIsU = /[bcdfghjklmnpqrstxz]v+[bcdfghjklmnpqrstxz]/i.test(text) // hvn, bvh: ү-г v-ээр бичсэн
  // Холбоос, имэйл, домэйн (www.ikon.mn, a@gmail.com): латинаас хөрвүүлэхгүй, хэл тодорхойлоход тооцохгүй
  const urlR = []
  for (const u of text.matchAll(/\S+@\S+\.\w+|https?:\/\/\S+|www\.\S+|\b[\w-]+\.(?:com|mn|net|org|io|gov|edu|info|ru|cn|jp|kr|me|app|dev)\b\S*/gi)) urlR.push([u.index, u.index + u[0].length])
  const inUrl = (i) => urlR.some(([a, b]) => i >= a && i < b)
  {
    let lat = 0, hit = 0, en = 0, enAll = 0, hitF = 0, base = 0, soft = 0, form = 0, wish = 0
    for (const t of toks) {
      const w = t[0]
      if (!/^[A-Za-zÖöÜü']+$/.test(w) || w.length < 2 || TECH_WORDS.has(w.toLowerCase()) || inUrl(t.index)) continue
      lat++
      if (isEnglish(w.toLowerCase()) && !EN_WORDS.has(w.toLowerCase())) continue
      const r = translit(w)
      if (EN_WORDS.has(w.toLowerCase())) enAll++
      // force горимд: товчлол (bn, bvl), ховор ч бодит үг, наалдсан сул үг (hiihu) бүгд монгол гэдгийн нотолгоо
      const lw = w.toLowerCase(), gm = !r && lw.match(/^([a-zöü]{3,}?)(uu|u|üü|ü)$/)
      if (LAT_PART[lw] || (r && r.freq >= (w.length >= 5 ? 5 : 20)) || (gm && (translit(gm[1])?.freq ?? 0) >= 100)) hitF++
      if (EN_WORDS.has(w.toLowerCase()) && !(r && r.freq >= 3000)) { en++; continue } // on → он, am → ам
      if (r && r.freq >= 100) hit++
      // Ховор үгтэй өгүүлбэр (Gogtsoo bolon davhar zamgui grafiig …): ховор ч бодит үг, монгол нөхцөл мөн нотолгоо. Дундах том үсэгтэй нэрийг тооцохгүй
      const nm = w[0] !== lw[0] && !AFTER_SENT_END.test(text.slice(Math.max(0, t.index - 4), t.index)), f = w.length >= 5 && LAT_FORM.test(lw)
      if (!(r && r.freq >= (w.length >= 5 ? 5 : 20)) && !(w.length >= 5 && LAT_FORM.test(lw)) && (/.(?:aarai|eerei|ooroi|ööröi|uurei)$/.test(lw) || (r && r.freq >= 1 && /[^aeiouvöü]ii$|y[aei]$/.test(lw)) || LAT_PART[lw])) wish++
      if (r && r.freq >= 100) { base++; soft++; if (f) form++ } else if (!nm) { base++; if (f || (r && r.freq >= (w.length >= 5 ? 5 : 20))) soft++; if (f) form++ }
    }
    // opts.latin: 'auto' (өгүүлбэрийн ихэнх нь латин монгол бол), 'force' (үргэлж хөрвүүлэх), 'off'
    // force горимд ч текст илт англи бол (her name is Anna) auto шиг шийднэ
    latMode = (opts.latin === 'force' && !(enAll >= 2 && enAll >= 0.25 * lat) && (lat <= 3 || hitF >= (enAll ? 0.5 : 0.35) * lat)) || (opts.latin !== 'off' && en <= 0.2 * lat && ((hit >= 2 && hit >= 0.6 * lat) || (hit >= 1 && soft >= 3 && form >= 1 && soft >= 0.7 * (base + en)) ||
      // Хоёр гурван үгтэй мессеж (hurdan ireerei, hool idii): үг бүр нь монгол, англи үг огт байхгүй
      (lat >= 2 && lat <= 4 && !enAll && hit >= 1 && base === lat && wish + soft >= lat)))
    latSure = opts.latin === 'force' || (latMode && !enAll && lat >= 3 && hit >= 0.6 * lat)
  }
  let ruMode = false
  if (!/[өүӨҮ]/.test(text)) {
    let ev = 0
    for (const t of toks) {
      const w = t[0].toLowerCase()
      if (w.length >= 3 && CYRW.test(w) && /[оу]/.test(w) && !spell(t[0]) && !spell(w) && [...ruVariants(w, 50)].some((v) => spell(v))) ev++
    }
    ruMode = ev >= 1
  }
  const cyrN = toks.reduce((n, t) => n + CYRW.test(t[0]), 0), latN = toks.reduce((n, t) => n + /^[A-Za-zÖöÜü]+$/.test(t[0]), 0)
  const mostlyCyr = opts.latin !== 'force' && latN > 0 && 2 * cyrN >= latN && cyrN >= 2
  const latCap = (t) => t && /^(?:[A-Z][A-Za-z]*|\d+)$/.test(t[0])
  const isForeignName = (k) => {
    const t = toks[k], a = toks[k - 1], b = toks[k + 1], e = t.index + t[0].length
    const touch = (x, y) => x && y && /^[ '’&.-]{1,3}$/.test(text.slice(x.index + x[0].length, y.index))
    if (!/^[A-Z]/.test(t[0])) return touch(a, t) && touch(t, b) && /^[A-Z]/.test(a[0]) && /^[A-Z]/.test(b[0]) // Sobrino de Botin
    if ((touch(a, t) && latCap(a)) || (touch(t, b) && latCap(b))) return true
    if (/^ (?:[A-Z]|\d+)(?![A-Za-zА-Яа-яӨөҮүЁё])/.test(text.slice(e)) && t[0].length >= 4) return true
    return /["“«]$/.test(text.slice(0, t.index)) && /^["”»]/.test(text.slice(e)) && (isEnglish(t[0].toLowerCase()) || (translit(t[0])?.freq ?? 0) < 500)
  }
  for (let k = 0; k < toks.length; k++) {
    const m = toks[k]
    const word = m[0]
    const start = m.index, end = start + word.length
    const lower = word.toLowerCase()

    if (CYRW.test(word)) latPrev = lower // хагас хөрвүүлсэн бичвэр: кирилл өмнөх үг ч эгшиг зохицолд оролцоно
    // Кирилл бичвэр доторх гадаад нэр хэвээр: “Sobrino de Botín”, Model S, “Gold” багц
    if (mostlyCyr && /^[A-Za-zÖöÜü]+$/.test(word)) {
      if (/^\p{Script=Latin}/u.test(text.slice(end)) || /\p{Script=Latin}$/u.test(text.slice(0, start))) { prev = null; continue }
      if (isForeignName(k)) { prev = null; continue }
    }
    // Давхар үг: "байна байна" (тоо биш)
    if (prev && prev.lower === lower && !REDUP.has(lower) && !(/^[А-ЯӨҮЁA-Z]/.test(word) && /^[А-ЯӨҮЁA-Z]/.test(text.slice(prev.end - word.length))) && !(/(на|нэ|но|нө)$/.test(lower) && /^\s+гэ/.test(text.slice(end))) && !/\d/.test(word) && word.length > 1 && /^[ \t]+$/.test(text.slice(prev.end, start))) {
      issues.push({ start: prev.end, end, word: text.slice(prev.end, end), type: 'repeat', message: 'Үг давхардсан', suggestions: [''] })
    }
    prev = { lower, end }

    if (ignoreSet.has(lower)) continue
    // 25ны → 25-ны, 10 нд → 10-нд
    if (/^\d/.test(word) && !inUrl(start)) {
      const g = /^(\d+)([а-яөүё]*)$/.exec(lower), nx = toks[k + 1]
      if (g) {
        const sep = !g[2] && nx && text.slice(end, nx.index) === ' ', j = numJoin(g[1], g[2] || (sep ? nx[0] : ''))
        // 1990оны → 1990 оны, 20мянга → 20 мянга
        if (!j && g[2].length >= 3 && !NUM_UNIT.test(g[2]) && !/^х[аэоө]н/.test(g[2]) && (FREQ.get(g[2]) ?? 0) >= 1000 && spell(g[2])) {
          issues.push({ start, end, word, type: 'spelling', message: 'Тоо, үгийн хооронд зай авна', suggestions: [g[1] + ' ' + g[2]] })
          continue
        }
        if (j) {
          const e2 = sep ? nx.index + nx[0].length : end
          issues.push({ start, end: e2, word: text.slice(start, e2), type: 'spelling', message: 'Тооны нөхцөлийг зураасаар бичнэ', suggestions: [j] })
          if (sep) { k++; prev = { lower: nx[0], end: e2 } }
          continue
        }
      }
    }
    // Вэб, PDF-ээс хуулахад үгийн дунд үл үзэгдэх зураас ордог: ор\u00ADчим
    if (CYRW.test(word) && toks[k + 1]) {
      let q = k, full = word
      while (toks[q + 1] && CYRW.test(toks[q + 1][0]) && /^[\u00AD\u200B-\u200D\uFEFF]+$/.test(text.slice(toks[q].index + toks[q][0].length, toks[q + 1].index))) full += toks[++q][0]
      if (q > k) {
        const e2 = toks[q].index + toks[q][0].length, ok = spell(full) || KNOWN.has(full.toLowerCase())
        issues.push({ start, end: e2, word: text.slice(start, e2), type: 'spelling', message: 'Үгийн дунд үл үзэгдэх тэмдэгт орсон', suggestions: ok ? [full] : [...new Set([...suggest(full).slice(0, 3), full])] })
        k = q; prev = { lower: full.toLowerCase(), end: e2 }
        continue
      }
    }
    // Үгийн дунд зай орсон: хугаца анд → хугацаанд, байх гүй → байхгүй, хуга-⏎цаанд (PDF-ээс хуулсан)
    if (CYRW.test(word) && toks[k + 1] && !ruMode) {
      const nx = toks[k + 1], g = text.slice(end, nx.index)
      const j = /^[-\u2010\u2011\u00AD]?[ \t]*(?:\r?\n[ \t]*)?$/.test(g) && g && !/^[ \t]*\r?\n/.test(g) && nx[0] === nx[0].toLowerCase() && CYRW.test(nx[0]) && text[nx.index + nx[0].length] !== '\u00AD' && !ignoreSet.has(nx[0]) && !/^(?:сэвэг зарам|том үүд)/.test(lower + ' ' + nx[0]) ? joinFix(word, nx[0], g.includes('\n')) : null
      if (j) {
        const e2 = nx.index + nx[0].length
        issues.push({ start, end: e2, word: text.slice(start, e2), type: 'spelling', message: 'Үгийн дунд зай орсон', suggestions: [j] })
        k++; prev = { lower: nx[0], end: e2 }
        continue
      }
    }
    if (k > 0 && !latMode && /^(?:[рл](?:уу|үү)|дахь|дэх|дах)$/.test(lower) && /^ +$/.test(text.slice(toks[k - 1].index + toks[k - 1][0].length, start)) && !inUrl(start)) {
      const f = caseWordFix(lower, toks[k - 1][0].toLowerCase(), toks[k - 1][0])
      if (f) { issues.push({ start, end, word, type: 'spelling', message: `“${toks[k - 1][0]}” гэдэг үгийн ард “${f}” гэж бичнэ`, suggestions: [f] }); continue }
    }
    if (QPART.has(lower) && k > 0) {
      const p = toks[k - 1], pw = p[0].toLowerCase()
      const fix = /^[ \t]+$/.test(text.slice(p.index + p[0].length, start)) && CYRW.test(pw) && particleFix(pw, lower, text.slice(end))
      let wh = null
      if (/^[ \t]*\?/.test(text.slice(end)) && !latMode) {
        const ws = []
        for (let j = k - 1; j >= 0 && k - j < 13; j--) { if (!/^[ \t]+$/.test(text.slice(toks[j].index + toks[j][0].length, toks[j + 1].index))) break; ws.unshift(toks[j][0].toLowerCase()) }
        const j0 = k - ws.length, open = j0 > 0 && !/[.!?\n]/.test(text.slice(toks[j0 - 1].index + toks[j0 - 1][0].length, toks[j0].index))
        if (ws.length && !(open && /^[вб]э$/.test(lower))) wh = whFix(ws, lower)
      }
      if (wh && wh !== lower) issues.push({ start, end, word, type: 'suspect', message: `Энд “${wh}” гэх үү?`, suggestions: [matchCase(word, wh)] })
      else if (fix) issues.push({ start, end, word, type: 'spelling', message: 'Асуух сул үг', suggestions: [matchCase(word, fix)] })
      else if (toks[k + 1] && /^[ \t]+$/.test(text.slice(p.index + p[0].length, start)) && /^[ \t]+$/.test(text.slice(end, toks[k + 1].index))) {
        const d = dirFix(lower, pw, toks[k + 1][0].toLowerCase())
        if (d) issues.push({ start, end, word, type: 'suspect', message: `Энд “${d}” гэх үү?`, suggestions: [d] })
      }
      continue
    }
    const em = latMode && !inUrl(start) && word.match(/^(e)-?mail[-‑]?(eer|ees|iig|iin|d|tei|ee)$/i)
    if (em) { issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [(em[1] === 'E' ? 'Имэйл' : 'имэйл') + { eer: 'ээр', ees: 'ээс', iig: 'ийг', iin: 'ийн', d: 'д', tei: 'тэй', ee: 'ээ' }[em[2].toLowerCase()]] }); continue }
    // 2020-nii, 5-n, 2-dah → 2020-ний, 5-н, 2-дахь: тооны латин нөхцлийг кирилл болгоод эгшиг зохицоог засна
    const gl = latMode && !inUrl(start) && word.match(/^(\d+)(tai|tei|toi|too|ond|ony|oni|onii|on|jil|jiliin|jild|nas|nasand|nasandaa|nasnii|hn|cag|tsag|udur|sar|sariin|sard|saya|myang|hun|hvn|udaa|n|iin|nii|ni|iig|t|d|r|aas|ees|oos)$/i)
    if (gl) {
      const v = gl[2].toLowerCase(), fw = { tai: 'тай', tei: 'тэй', toi: 'той', too: 'тоо', ond: 'онд', ony: 'оны', oni: 'оны', onii: 'оны', hn: 'хан', n: 'н', iin: 'ийн', nii: 'ний', ni: 'ний', iig: 'ийг', t: 'т', d: 'д', r: 'р', aas: 'аас', ees: 'ээс', oos: 'оос' }[v] ?? translit(v)?.words[0]
      if (fw) { issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [gl[1] + fw] }); continue }
    }
    // hamtlag2, 8jil → хамтлаг2, 8 жил биш 8жил (зайг хэвээр)
    const ld = latMode && !inUrl(start) && opts.latin === 'force' && (word.match(/^()([a-z]{4,})(\d)$/) ?? word.match(/^(\d+)([a-z]{4,})()$/))
    if (ld && !isEnglish(ld[2]) && !/^(dugaar|dugeer)/.test(ld[2]) && (translit(ld[2])?.freq ?? 0) >= 100) { issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [ld[1] + translit(ld[2]).words[0] + ld[3]] }); continue }
    const nm = latMode && !inUrl(start) && word.match(/^(\d+)[-‑]([a-zöü]{1,6})$/i)
    if (nm) {
      const sl = nm[2].toLowerCase(), sc = { dah: 'дахь', deh: 'дэх', doh: 'дох', duh: 'дөх', dugaar: 'дугаар', r: 'р' }[sl] ?? latLiteral(sl)
      if (sc) { const w = nm[1] + word[nm[1].length] + sc; issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [numSuffixFix(w) ?? w] }) }
      continue
    }
    // 12dugaar → 12 дугаар; shono-2026 → шөнө-2026, DTsS-3 → ДЦС-3
    const dg = latMode && !inUrl(start) && (word.match(/^(\d+)(dugaar|dugeer)([a-z]*)$/i) ?? word.match(/^([A-Za-zÖöÜü]{3,})([-‑]\d+)$/))
    if (dg) {
      const hd = dg[3] === undefined ? latAbbr(dg[1]) ?? (dg[1] === dg[1].toUpperCase() || isEnglish(dg[1].toLowerCase()) ? null : translit(dg[1])) : null
      const w = dg[3] !== undefined ? dg[1] + ' ' + (translit((dg[2] + dg[3]).toLowerCase())?.words[0] ?? latLiteral(dg[2] + dg[3])) : typeof hd === 'string' ? hd + dg[2] : hd?.freq >= 100 ? (/^[A-Z]/.test(word) ? up1(hd.words[0]) : hd.words[0]) + dg[2] : null
      if (w) { issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [w] }); continue }
    }
    if (/\d/.test(word)) { // 1990-ээд, 5-нд, 2-р: зөвхөн эгшиг зохицоог шалгана (1-ны→1-ний)
      const nf = numSuffixFix(word)
      if (nf) issues.push({ start, end, word, type: 'spelling', message: 'Тоонд залгасан нөхцөлийн эгшиг зохицоогүй', suggestions: [nf] })
      continue
    }
    // USB-g → USB-г, NASA-d → NASA-д: товчлол хэвээр, нөхцөлийг кирилл болгоно
    const am0 = latMode && !inUrl(start) && (word.match(/^([A-Z0-9][A-Za-z0-9]{1,8})[-‑]([a-z]{1,6})$/) ?? (/^[A-Z]{3,}[a-z]/.test(word) && !latAbbr(word) ? ((x) => (x && latAbbr(x[1]) ? x : null))(word.match(/^([A-Z]{3,7})(iin|iig|aas|ees|tai|tei|toi|aar|eer|g|d|n)$/)) : null)), am = am0 && (/^[A-Z0-9]{2,}$/.test(am0[1]) || latAbbr(am0[1])) ? am0 : null
    if (am) {
      // UIH-iin → УИХ-ийн: монгол товчлолыг кирилл болгоно, англи товчлол (USB, NASA) хэвээр
      const ab = latAbbr(am[1]) ?? am[1]
      const sf = LAT_SUF[am[2]] ?? latLiteral(am[2]), dash = /[-‑]/.test(word) ? word[am[1].length] : '-'
      if (sf) issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [ab + dash + abbrSuf(ab, sf)] })
      continue
    }
    // Mönkh-Erdene → Мөнх-Эрдэнэ, Ulaan-Ude: хэсэг бүрийг хөрвүүлнэ (бүгд олдвол л)
    if (latMode && !inUrl(start) && /^[A-Za-zÖöÜü]{2,}(?:[-‑][A-Za-zÖöÜü]{2,}|[-‑][gdn])+$/.test(word)) {
      if (/^(?:wi|hi|sci)[-‑]fi$/i.test(word)) continue
      const hn = latHyph().get(latNorm(word.toLowerCase().replace('‑', '-'))) // Ulaan-Ude → Улаан-Үд (толины нэр)
      if (hn) { issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [hn] }); continue }
      const ps = word.split(/[-‑]/).map((p) => {
        const r = translit(p)
        // Ain-Jaludiin → Айн-Жалудын: толинд байхгүй нэрийн хэсгийг үсэг үсгээр
        if (!r && !EN_WORDS.has(p.toLowerCase()) && opts.latin === 'force' && p.length >= 3 && latPlain(p)) return nameE(latLiteral(p))?.replace(/(?<=[аоуя][^эөүеийь]*[^гжчшкийь])ий(?=[нг](?:хаа|хан)?$)|(?<=^.+[аоуя][^эөүеийь]*н)ий$/i, 'ы')
        if (!r || (EN_WORDS.has(p.toLowerCase()) && r.freq < 1000)) return null
        const w = r.words[0]
        return p[0] !== p[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w
      })
      if (ps.every(Boolean)) issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [ps.join('-')] })
      else {
        // Bluetooth-iig → Bluetooth-ийг, Pro-g → Pro-г: гадаад нэр хэвээр, нөхцөл кирилл (Mergen-g → Мэргэн-г)
        const x = word.match(/^(.+[-‑])([a-zöü]+)$/), sf = x && (LAT_SUF[x[2]] ?? null)
        if (sf) issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [(ps.length === 2 && ps[0] && ps[0].length >= 4 && translit(word.split(/[-‑]/)[0])?.freq >= 100 ? ps[0] + x[1].slice(-1) : x[1]) + sf] })
      }
      continue
    }
    if (latMode && !inUrl(start) && latAbbr(word) && ![toks[k - 1], toks[k + 1]].some((t) => t && EN_WORDS.has(t[0].toLowerCase()))) {
      issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [latAbbr(word)] })
      continue
    }
    // D.Batbold, Ts.Bold → Д.Батболд, Ц.Болд: нэрийн эхний үсэг (цэгтэй, дараа нь том үсгээр эхэлсэн үг)
    if (latMode && !inUrl(start) && /^(?:[A-Z]|Ts|Ch|Sh|Kh|Zh|Ya|Yu|Yo|Ye)$/.test(word) && text[end] === '.' && /^\.\s?[A-ZА-ЯЁӨҮ][a-zа-яёөү]/.test(text.slice(end, end + 4))) {
      const lit = latLiteral(word)
      if (lit) issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [lit.toUpperCase()[0] + lit.slice(1)] })
      continue
    }
    // haha, hehe, xaxa, hhe → хаха, хэхэ
    if (latMode && !inUrl(start) && /^a?(?:[hx]+[ae]){1,}h?$/i.test(word) && word.length >= 3 && !/^(?:ha|he)[hx]?$/i.test(word)) {
      const n = Math.max(2, (word.match(/[ae]/gi) || []).length - /^a/i.test(word)), w = (/^a/i.test(word) ? 'а' : '') + (/a/i.test(word) ? 'ха' : 'хэ').repeat(n) + (/[ae]h$/i.test(word) ? 'х' : '')
      issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [word[0] === word[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w] })
      continue
    }
    if (latMode && !inUrl(start) && !/^(?:([b-df-hj-np-tv-z])\1{2,}|(?:ha|he|hi|hu|xa|xe|ka|ke){2,}h?)$/i.test(word) && /^[A-Za-zÖöÜü']+$/.test(word) && !TECH_WORDS.has(word.toLowerCase()) && (word.length >= 2 || LAT_PART[word.toLowerCase()] || /^[uvü]$/i.test(word)) && !(word.length <= 5 && word === word.toUpperCase() && !(opts.latin === 'force' && !/[a-zöü]/.test(text)))) {
      let lp = /^yu$/i.test(word) && latPrev && /гүй$|[эөү]й$/.test(latPrev) && harmony(latPrev) === 'front' && /^\s*(?:[?.!\n]|$)/.test(text.slice(end)) ? 'юү' : LAT_PART[word.toLowerCase()] // l → л, n → нь, ch → ч
      // sain u, hun uu, chi yu hiij bn v: асуух сул үг өмнөх үгийн (кирилл ч бай) эгшиг зохицлоор уу/үү/юу/юү
      if (/^(u|uu|v|vv|ü|üü)$/i.test(word)) {
        const pm = k > 0 && !/\n/.test(text.slice(toks[k - 1].index, start)) ? toks[k - 1][0].toLowerCase() : null
        const pw = (pm && CYRW.test(pm) ? pm : latPrev)?.toLowerCase()
        if (pw && /^(уу|үү|юу|юү)$/.test(pw)) lp = null
        else if (pw) {
          const h = harmony(pw) ?? (/[аоуяёы]/.test(pw) ? 'back' : 'front') // зөвхөн и-тэй үг (хийх) эр биш: хийх үү
          lp = /[аэиоөуүыяеё][аэиоөуүыйь]$/.test(pw) ? (h === 'back' ? 'юу' : 'юү') : h === 'back' ? 'уу' : 'үү'
        } else lp = /[vü]/i.test(word) ? 'үү' : 'уу'
      }
      // Дараагийн үгээр ялгах: zuun tald → зүүн талд, duu ohin → дүү охин, biy muu → бие муу
      const nx = toks[k + 1] && /^ +$/.test(text.slice(end, toks[k + 1].index)) ? toks[k + 1][0].toLowerCase() : ''
      // номыг чинь, шийдвэрийг тань ↔ чиний ном, таны нэр
      if (/^(tani|mini|chini)$/i.test(word)) {
        const pt = k > 0 ? toks[k - 1] : null, gap = pt ? text.slice(pt.index + pt[0].length, start) : '', pw = (/^ +$/.test(gap) ? (CYRW.test(pt[0]) ? pt[0] : latPrev) : null)?.toLowerCase()
        const o = { tani: ['тань', 'таны'], mini: ['минь', 'миний'], chini: ['чинь', 'чиний'] }[word.toLowerCase()]
        if (pw && /.{2}(?:ыг|ийг|[^аэоө]ын|ийн|ууд|үүд)$/.test(pw)) lp = o[0]
        else if (nx && (k === 0 || /[.!?\n]\s*$/.test(gap))) lp = o[1]
        else if (nx && /^(чи|та|тэр|энэ|би|бол|бид)$/.test(pw ?? '') && !/^(yu|yuu|be|ve|bi|chi|юу|вэ|бэ)$/.test(nx)) lp = o[1]
      }
      if (/^zuun$/i.test(word) && /^(tal|tald|talaas|talruu|talaa|tiish|tiishee|gar|garaa|garaar|gart|huruu|hoid|omno|umnu|urd|aimag|aimgiin|zugt|zug|тал|талд|тийш|тийшээ|гар|аймаг|зүг)$/.test(nx)) lp = 'зүүн'
      if (/^duu$/i.test(word)) lp = 'дуу'
      if (/^duu$/i.test(word) && /^(ohin|huu|eregtei|emegtei|nar|mini|min|chin|chini|maani|egch|охин|хүү|нар|минь|чинь)$/.test(nx)) lp = 'дүү'
      if (/^duu$/i.test(word) && latPrev && /^(миний|манай|чиний|танай|түүний|ах|эгч|бага|отгон|ганц|төрсөн)$/.test(latPrev) && nx && !/^(goy|goyo|goe|sons|duul|har|aldar|shine|bichl|gar|taal|orts|yag|ene|hit|hogj|klip|clip|гоё|сонс|дуул|алдар|шинэ|гар|ч$|l$|ch$)/.test(nx)) lp = 'дүү'
      if (/^duutaigaa$/i.test(word)) lp = 'дүүтэйгээ'
      // eejruugee → ээж рүүгээ
      const rg = !lp && word.toLowerCase().match(/^([a-zöü]{3,}?)[rl](?:uu|üü|vv|öö)g(?:aa|ee|oo|öö)$/), rs = rg && translit(rg[1])
      if (rs && rs.freq >= ((translit(word)?.freq ?? 0) >= 20 ? 1000 : 100)) { const st = rs.words[0], b = harmony(st) === 'back'; lp = st + (/р$/.test(st) ? ' л' : ' р') + (b ? 'уугаа' : 'үүгээ') }
      if (/^(ba[iy]?rlal|byrlal)$/i.test(word) && (!nx || /^(ta|bi|shuu|shu|shd|chamd|tand|uur|та|шүү|чамд)/.test(nx))) lp = 'баярлалаа'
      if (/^de+$/i.test(word) && k > 0) lp = 'дээ'
      if (/^da$/i.test(word) && latPrev && !nx) lp = 'даа'
      if (/^bu[h]$|^bvh$/i.test(word) && !/^(barild|barildaan|tav|бар)/.test(nx)) lp = 'бүх'
      if (/^dund$/i.test(word)) lp = 'дунд'
      if (/^do$/.test(word) && latPrev && !nx) lp = 'дөө'
      if (/^boh$/i.test(word) && /^(baril|naad|garid|zaan|arslan|tsol|devj)/.test(nx)) lp = 'бөх'
      if (/^ny$/i.test(word) && k > 0) lp = /^\d+$/.test(toks[k - 1][0]) ? 'ны' : 'нь'
      // medqu, bolqu, irku → мэдэхгүй, болохгүй, ирэхгүй
      const qu = word.toLowerCase().match(/^([a-zöü]{2,}?)(?:[eao]?h)?[qk]h?u[iy]?$/)
      if (qu && !lp) for (const v of ['', 'e', 'a', 'o']) { const q = translit(qu[1] + v + 'hgui'); if (q && q.freq >= 20 && /хгүй$/.test(q.words[0])) { lp = q.words[0]; break } }
      if (/^hol$/i.test(word) && /^(uu|u|bna|bn|baina|bish|yum|bga|bgaa|yavah|yavna|gazar|zam|уу|байна|биш|юм)$/.test(nx)) lp = 'хол'
      if (/^(kh|h|x)uvi$/i.test(word) && /\d\s*$/.test(text.slice(Math.max(0, m.index - 4), m.index))) lp = 'хувь'
      if (/^nogoo$/i.test(word) && /^(huda|avl|avc|avs|avn|avah|av$|tari|ide|id|shol|ur|zar|худа|ав|тари|ид)/.test(nx)) lp = 'ногоо'
      if (/^yumaa$/i.test(word) && latPrev && /гүй$/.test(latPrev)) lp = 'юм аа'
      if (/^bol$/i.test(word) && latPrev && /гүй$/.test(latPrev)) lp = 'бол'
      if (/^uruu$/i.test(word) && ((k > 0 && /^\d+$/.test(toks[k - 1][0])) || (latPrev && /^(нэг|хоёр|гурван|дөрвөн|таван)$/.test(latPrev)) || /^(bair|sul|tureesl|байр|сул|түрээсл)/.test(nx))) lp = 'өрөө'
      if (/^buu$/i.test(word)) lp = /^(buud|zevs|sum|barij|avch|tavi|бууд|зэвс|сум|барьж|авч|тави)/.test(nx) || (latPrev && /^(гар|агаарын|хийн|ангийн)$/.test(latPrev)) ? 'буу' : 'бүү' // бүү санаа зов
      if (/^nuuh$/i.test(word) && latPrev && /^(хэзээ|хаашаа|айл|байр|байранд|гэр|гэртээ|байрандаа)$/.test(latPrev)) lp = 'нүүх'
      if (/^tarsan$/i.test(word) && latPrev && /^(хичээл|ажил|хурал|сургууль|цуглаан|хүмүүс|хүн)$/.test(latPrev)) lp = 'тарсан'
      if (/^uvs$/i.test(word) && /^(belt|hadl|hada|hudal|avl|ide|nogoo|бэлт|хад|худал|ав|ид|ногоо)/.test(nx)) lp = 'өвс'
      if (/^biy$/i.test(word) && /^(muu|uvd|ovd|uvduud|ovdood|муу|өвдөөд|султай)/.test(nx)) lp = 'бие'
      if (word === 'Ts') lp = 'Ц'
      if (lp && lp.length > 2 && word[0] !== word[0].toLowerCase() && word !== word.toUpperCase()) lp = lp[0].toUpperCase() + lp.slice(1)
      // duudaad ug, avch ug → өг: нөхцөл үйл үгийн ард
      if (/^(od|ono)oi?ig$|^odiig$|^onoog$/i.test(word)) lp = /^od/i.test(word) ? (/^(h|kh|x|х)[uvyүөu]r?[ts]/i.test(nx) || /^(өнөө|unuu|onoo)$/i.test(latPrev ?? '') ? 'өдийг' : 'одыг') : /^(h|kh|x|х)[uvyүөu]r?[ts]/i.test(nx) ? 'өнөөг' : 'оноог'
      if (/^ug$/i.test(word) && (!nx || /^(l|ch|daa|dee|uu|vv|shuu|shd|bi|chi|gej|gesen|geed|л|ч|даа|дээ|үү|шүү|гэж|гэсэн|гээд)$/.test(nx)) && latPrev && /([аэоө])\1д$|[жч]$/.test(latPrev) && latPrev.length > 2) lp = 'өг'
      if (k > 0 && /^\d+$/.test(toks[k - 1][0]) && /^ ?$/.test(text.slice(toks[k - 1].index + toks[k - 1][0].length, start)) && LAT_UNIT[word.toLowerCase()]) lp = LAT_UNIT[word.toLowerCase()]
      const lwE = word.toLowerCase()
      if (!lp && /^[A-Z]?[a-z]+$/.test(word)) {
        const ln = latLoan(lwE)
        if (ln) lp = word[0] !== lwE[0] ? ln[0].toUpperCase() + ln.slice(1) : ln
        else if (isEnglish(lwE)) { latPrev = null; continue }
        else {
          // meetingd → meeting-д, teamiin → team-ийн
          const es = lwE.match(LOAN_SUF)
          if (es && es[1].length >= 4 && isEnglish(es[1]) && !((translit(word)?.freq ?? 0) >= 20)) {
            const suf = latLiteral(es[2])
            latPrev = suf
            issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [word.slice(0, es[1].length) + '-' + suf] })
            continue
          }
        }
      }
      const ts = !lp && word.toLowerCase().match(TECH_SUF)
      if (ts && TECH_WORDS.has(ts[1]) && !((translit(word)?.freq ?? 0) >= 100)) {
        const suf = latLiteral(ts[2])
        latPrev = suf
        issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [word.slice(0, ts[1].length) + '-' + suf] })
        continue
      }
      if (lp && word === word.toUpperCase() && word.length > 1) lp = lp.toUpperCase()
      if (lp) { latPrev = lp.split(' ').pop(); issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [lp] }); continue }
      let r = translit(word)
      if (!r && /([a-z])\1\1/i.test(word)) r = translit(word.replace(/([aeiou])\1{2,}/gi, '$1$1').replace(/([^aeiou])\1+/gi, '$1')) ?? translit(word.replace(/([a-z])\1{2,}/gi, '$1'))
      // Өгүүлбэр дундах том үсэгтэй нэр: үсэг нэмж хассан таамгаар жирийн үг болгохгүй (Alaji → Алж, Estatius → Статус биш)
      const midName = /^[A-ZÖÜ][a-zöü']+$/.test(word) && k > 0 && !AFTER_SENT_END.test(text.slice(Math.max(0, start - 4), start))
      // hiihu → хийх үү, ochihuu → очих уу: асуух сул үгийг наалдуулж бичсэн
      // chamruu → чам руу, gerluu → гэр лүү
      const dm = word.match(/^([A-Za-zÖöÜü]{3,}?)(ruu|luu|rüü|lüü)$/)
      if (dm) {
        const rs = translit(dm[1])
        // хотруу (вэбд алдаатай бичсэн) → хот руу: салгасан нь хамаагүй түгээмэл бол
        if (rs && rs.freq >= 100 && !rs.words[0].includes(' ') && (!r || (r.freq * 20 < rs.freq && !(/^l/i.test(dm[2]) && !/[рл]$/.test(rs.words[0]))))) { // tusluu → төслөө
          const st = rs.words[0], h = harmony(st.toLowerCase()) ?? 'front'
          const pt = (/[рл]$/.test(st) && !/л$/.test(st) ? 'л' : 'р') + (h === 'back' ? 'уу' : 'үү')
          r = { words: [st + ' ' + pt], freq: rs.freq }
        }
      }
      // bolhgui, bolkhgui → болохгүй: -хгүй-н өмнөх эгшгийг чатад орхидог
      const hm = !r && word.match(/^([a-zöü]+?[^aeiouyöü])(?:(?:kh|h)(?:gui|gvi|guy|gu|güi)|k(?:u|uu|ui|v|vv))$/i)
      if (hm) {
        for (const v of ['o', 'a', 'e', 'u', 'ö', 'i']) { const t = translit(hm[1] + v + 'hgui'); if (t && t.freq >= 50 && (!r || t.freq > r.freq)) r = t }
      }
      // irehve → ирэх вэ: асуух "вэ"-г наалдуулж бичсэн
      const vm = word.match(/^([A-Za-zÖöÜü]{3,}?)([vbw]e)$/)
      if (vm) {
        const rs = translit(vm[1])
        if (rs && rs.freq >= 300 && !rs.words[0].includes(' ') && (!r || r.freq * 20 < rs.freq)) r = { words: [rs.words[0] + (/[мнв]$/.test(rs.words[0]) ? ' бэ' : ' вэ')], freq: rs.freq }
      }
      // bolison → больсон, barijee → барьжээ: ь-г i-ээр бичсэн
      const im = word.match(/^(.*[aeiouöü][^aeiouyöü])i(s[aeo]n.*|j.*|d[aeo]g.*|l[aeo]{2}.*)$/i)
      if (im && !(FREQ.get(latLiteral(word).toLowerCase()) > 0)) { const w = translit(im[1] + "'" + im[2])?.words.find((x) => /ь/.test(x)), f = FREQ.get(w) ?? 0; if (f >= 10) r = { words: [w], freq: Math.max(f, 100) } }
      // solichihloo → сольчихлоо
      const ic = !(r && /ь/.test(r.words[0])) && word.match(/^(.*[aeiouöü][^aeiouyöü])i(chih.*)$/i), iw = ic && translit(ic[1] + 'ih')?.words.find((x) => /их$/.test(x))
      if (iw) r = { words: [iw.slice(0, -2) + 'ь' + latLiteral(ic[2])], freq: 100 }
      // uvdchihuuzei → өвдчихүүзэй: үндсийг -чихсөн хэлбэрээр нь олно
      const wm = word.match(/^(.{2,}ch[iy]?h)(?:uu|vv|üü|u|v|ü)z(ai|ei|ay|ey)$/i)
      if (wm) {
        const front = /^e/i.test(wm[2]), t = translit(wm[1] + (front ? (/[uoöüv]/i.test(wm[1]) ? 'sun' : 'sen') : /o/i.test(wm[1]) ? 'son' : 'san'))?.words[0]
        const x = t && /чихс[аэоө]н$/.test(t) && t.slice(0, -3) + (/[ао]н$/.test(t) ? 'уузай' : 'үүзэй')
        if (x && spell(x)) r = { words: [x], freq: 100 }
      }
      // ajiliin → ажлын: гээгдэх эгшгийг үлдээж бичсэн
      if (!r && !midName && word.length >= 6) for (let j = 2; j < word.length - 2; j++) {
        if (!/[aeiouöü]/i.test(word[j]) || /[aeiouyöü]/i.test(word[j - 1] + word[j + 1])) continue
        const t = translit(word.slice(0, j) + word.slice(j + 1))
        if (t && t.freq >= 200 && (!r || t.freq > r.freq)) r = t
      }
      // huumuus → хүмүүс: илүү давхарласан эгшиг
      if (!r && !midName && word.length >= 5) for (const d of word.matchAll(/([aeouöü])\1/gi)) {
        const t = translit(word.slice(0, d.index) + word.slice(d.index + 1))
        if (t && t.freq >= 200 && (!r || t.freq > r.freq)) r = t
      }
      const gm = !r && !midName && word.match(/^([A-Za-zÖöÜü]{3,}?)(uu|u|üü|ü)$/)
      if (gm) {
        let rs = translit(gm[1])
        // irhuu, yavhuu → ирэх үү, явах уу: -х-ийн өмнөх эгшиг орхигдсон
        const xm = !rs && gm[1].match(/^(.*[^aeiouyöü])(h|kh)$/i)
        if (xm) for (const v of ['a', 'e', 'o', 'i']) { const t = translit(xm[1] + v + 'h'); if (t && t.freq >= 300 && (!rs || t.freq > rs.freq)) rs = t }
        if (rs && rs.freq >= 100 && !rs.words[0].includes(' ')) {
          const st = rs.words[0], h = harmony(st.toLowerCase())
          const pt = /[аэиоөуүыяеё][аэиоөуүыйь]$/.test(st) ? (h === 'back' ? 'юу' : 'юү') : h === 'back' ? 'уу' : 'үү'
          r = { words: [st + ' ' + pt], freq: rs.freq }
        }
      }
      // Sarantsetseg → Саранцэцэг: нийлмэл нэрийг ойролцоо өөр нэрээр (Наранцэцэг) солихгүй
      if (opts.latin === 'force') { const lo = latLoanWord(word), ru = lo && r && (r.words[0].toLowerCase() === lo.toLowerCase() || (r.words[0].length > 5 && r.words[0].slice(0, 5).toLowerCase() === lo.slice(0, 5).toLowerCase() && (spell(r.words[0]) || KNOWN.has(r.words[0])) && LOAN_RE.test(r.words[0].toLowerCase()))) ? null : lo ?? (r ? null : latRuName(word)); if (ru) r = { words: [ru], freq: 5000 } }
      if (!r && /^[A-ZÖÜ][a-zöü]{6,}$/.test(word)) {
        const nw = latName(word)
        if (nw) r = { words: [nw], freq: 100 }
      }
      // ү-г v-ээр бичдэг хүний "ve" нь өгүүлбэр дунд үе: ve shat, ve udam
      if ((vIsU || /^ (shat|udm|udam)/i.test(text.slice(end))) && /^ve$/i.test(word) && toks[k + 1] && /^ +$/.test(text.slice(end, toks[k + 1].index)) && !/^(ge|khe?me|heme)/i.test(toks[k + 1][0]) && !QW_LAT.test(text.slice(Math.max(0, start - 60), start))) r = { words: ['үе', 'вэ'], freq: 7000 }
      // holbogdoy, dursay → холбогдъё, дурсъя: -ъя/-ъё-г y-ээр бичсэн
      const yo = (!r || r.freq < 20) && word.match(/^(.{2,}[bcdfghjklmnpqrstvxz])(oy|ay|ey)$/i)
      if (yo) { const st = latLiteral(yo[1]).toLowerCase(), x = [st, st.replace(/о/g, 'ө'), st.replace(/у/g, 'ү')].map((q) => q + { oy: 'ъё', ay: 'ъя', ey: 'ье' }[yo[2].toLowerCase()]).find((q) => spell(q)); if (x) r = { words: [x], freq: 100 } }
      // Бичгийн алдаатай латин үг: толинд огт таарахгүй, эсвэл маш ховор үгтэй л таарсан
      if (word.length >= LT_LEN && (!r || r.freq < LT_RARE) && latSure && !EN_WORDS.has(word.toLowerCase()) && (word === word.toLowerCase() || AFTER_SENT_END.test(text.slice(Math.max(0, start - 4), start)))) {
        const c = latTypo(word, !!r), t = c[0]
        if (t && (r || t[1] <= 0.36 || !spell(latLiteral(word)?.toLowerCase() ?? '-')) && (!r ? t[3] >= LT_NEW || t[1] <= 0.6 : t[1] <= 0.36 ? t[3] >= LT_R2 * Math.max(r.freq, 1) : r.freq < 5 && t[1] <= LT_NEAR && t[3] >= LT_RATIO * Math.max(r.freq, 1))) r = { words: c.filter((x) => x[2] <= t[2] + 0.5).slice(0, 3).map((x) => x[0]), freq: t[3], typo: c }
      }
      // force горимд ч англи үгийг (hello, the) хөндөхгүй
      // had → хад; or → ор, but → бут, and → анд: монгол хөрш үгтэйгээ холбогддог үед л (их ор, бут цохих, анд найз)
      const enMn = r && /^(had|or|but|and)$/i.test(word) && ![toks[k - 1], toks[k + 1]].some((t) => t && EN_WORDS.has(t[0].toLowerCase())) && (/^had$/i.test(word) || ctxPmi(r.words[0], latPrev ?? '<s>', (nx && translit(nx)?.words[0]) || '</s>') >= EN_PMI)
      if (r && (enMn || !(EN_WORDS.has(word.toLowerCase()) && r.freq < (opts.latin === 'force' ? 1000 : 3000)))) {
        let ws = r.words
        // hun uu → хүн үү: асуух сул үгийг өмнөх үгийн эгшиг зохицлоор
        if (latPrev && QPART.has(ws[0])) {
          // зөвхөн и-тэй үгийн ард үү (хийх үү, бичих үү)
          const fx = harmony(latPrev) ? particleFix(latPrev, ws[0], '?') : ws[0] === 'уу' && !/[аэиоөуүыяеё][аэиоөуүыйь]$/.test(latPrev) ? 'үү' : null
          if (fx) ws = [fx, ...ws.filter((x) => x !== fx)]
        }
        // gert ruu → гэрт рүү, ger luu → гэр лүү: чиглэлийн нөхцөл өмнөх үгийн эгшиг ба сүүлийн үсгээр
        if (latPrev && /^(руу|рүү|луу|лүү)$/.test(ws[0])) {
          const h = harmony(latPrev) ?? 'front'
          const fx = (/[рл]$/.test(latPrev) && !/л$/.test(latPrev) ? 'л' : 'р') + (h === 'back' ? 'уу' : 'үү')
          if (FREQ.has(fx)) ws = [fx, ...ws.filter((x) => x !== fx)]
        }
        // surug honi → сүрэг хонь; duu n, duu mini → дүү нь, дүү минь: дуу, сөрөг гэсэн түгээмэл утгаас хөршөөр нь ялгана
        const nl = (nx ?? '').toLowerCase(), am = ws[0] === 'сөрөг' && /^(?:honi?|khoni?|aduu|ykher|uher|yamaa|mal|temee|chono)/.test(nl) ? 'сүрэг' : ws[0] === 'дуу' && /^(?:mini|mine|chini|min|chin|ah|egch|okhin|ohin|huu)$/.test(nl) ? 'дүү' : ''
        if (am) pinned.add(start), ws = [am, ...ws.filter((x) => x !== am)]
        latPrev = ws[0].toLowerCase()
        if (r.typo) latTy.set(start, r.typo)
        const cap = (w) => (word.length > 1 && word === word.toUpperCase() ? w.toUpperCase() : word[0] !== word[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w)
        issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: ws.map(cap) })
      } else if (!r && opts.latin === 'force' && word.length >= 2 && !EN_WORDS.has(word.toLowerCase()) &&
        (latPlain(word) || latXC(word))) { // жижиг үсгээр, гадаад үсэг/нийлбэргүй (iPhone, Google, covid хөндөхгүй)
        // Латин горимд үг латинаар үлдэх нь хамгийн муу: толинд олдоогүй ярианы үгийг (aval, unthaa) үсэг үсгээр буулгана.
        // Дараа нь шалгагч тэр кирилл үгийг "алдаатай байж магадгүй" гэж тэмдэглэнэ.
        let lit = latLiteral(latXC(word) ?? word)?.replace(/^(ф)илм/i, '$1ильм')
        // зорчилтой → зөрчилтэй: үсэг үсгээр буулгасныг толины хамгийн ойр үгээр (1–2 үсгийн зөрүү, о/ө у/ү ялгаа) сольно
        if (lit && !spell(lit.toLowerCase()) && !KNOWN.has(lit.toLowerCase())) {
          const uo = [lit.replace(/ү/i, (c) => (c === 'ү' ? 'ө' : 'Ө')), lit.replace(/у/i, (c) => (c === 'у' ? 'о' : 'О'))].find((x) => x !== lit && spell(x.toLowerCase())) // uvd → өвд
          if (uo) lit = uo
        }
        if (lit && !spell(lit.toLowerCase()) && !KNOWN.has(lit.toLowerCase())) {
          const near = suggest(lit.toLowerCase(), true).find((s) => !s.includes(' ') && strictDist(s, lit.toLowerCase()) <= (lit.length >= 7 ? 2 : 1) && (!(midName || /[pf]/i.test(word)) || bone(s) === bone(lit)) && (!midName || latFold(s) === latFold(lit) || (s.length > lit.length && latFold(s).slice(0, 4) === latFold(lit).slice(0, 4)))) // п, ф-тэй гадаад үгийн гийгүүлэгчийг солихгүй: filmiig → фильмийг
          if (!near) lit = lit.replace(/(?<=[аоуя][^эөүеийь]*[^гжчшкийь])ий(?=[нг](?:хаа|хан)?$)|(?<=^.+[аоуя][^эөүеийь]*н)ий$/i, 'ы')
          if (!near && midName) lit = nameE(lit)
          if (near) lit = word[0] !== word[0].toLowerCase() ? near[0].toUpperCase() + near.slice(1) : near
        }
        if (lit) { latPrev = lit.toLowerCase(); issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: толинд олдсонгүй, үсэг үсгээр буулгав', suggestions: [lit] }) }
      }
      continue
    }
    if (!CYR.test(word)) continue // латин үг

    if (LAT.test(word)) {
      // BBC-гийн, CNN-ий, iPhone-ын: латин хэсэг нь зураасаар тусгаарлагдсан бүтэн үг бол зөв
      if (word.split('-').every((p) => !LAT.test(p) || !CYR.test(p))) continue
      const fixed = [...word].map((c) => LATIN[c] ?? c).join('')
      if (!LAT.test(fixed)) {
        issues.push({ start, end, word, type: 'latin', message: 'Кирилл үгэнд латин үсэг орсон', suggestions: [fixed] })
      }
      continue
    }

    if (word.length === 1) continue // нэрийн эхний үсэг, жагсаалтын "в)"
    if (LAUGH.test(lower)) continue // чатын инээд: хахаха, хэхэ, ккк
    // Овгийн үсгийн ард орсон хүний нэр: Д.Цэрэнням, Б.Пүрэвдагвын (толинд бүх нэр байх боломжгүй)
    if (word[0] !== lower[0] && /(^|[^\p{L}])\p{Lu}\.\s?$/u.test(text.slice(Math.max(0, start - 4), start))) continue
    // Дараагийн үгээр нь илт алдаа: зуун талд → зүүн талд, дуу охин → дүү охин, бий муу → бие муу
    const nw = toks[k + 1] && /^[ \t]+$/.test(text.slice(end, toks[k + 1].index)) ? toks[k + 1][0].toLowerCase() : ''
    const last = !nw && !/^[-‑\p{L}]/u.test(text.slice(end)) // өгүүлбэрийн төгсгөл
    const nf = /^(од|унд|өнд)$/.test(lower) && k > 0 && /^(?:1\d|20)\d\d$/.test(toks[k - 1][0]) && text.slice(toks[k - 1].index + 4, start) === ' ' ? 'онд' : last && lower === 'шүүдээ' ? 'шүү дээ' : last && lower === 'байн' && k > 0 && toks[k - 1][0].toLowerCase() !== 'байн' && /^ +$/.test(text.slice(toks[k - 1].index + toks[k - 1][0].length, start)) && !/^\s*,/.test(text.slice(end)) ? 'байна' : lower === 'хувиар' && /^(хичээлийн|цагийн|ажлын|шалгалтын|долоо хоногийн|хоногийн|эргүүлийн|тоглолтын)$/.test(k > 0 ? toks[k - 1][0].toLowerCase() : '') ? 'хуваарь' : /с(аа|ээ|оо|өө)н$/.test(lower) && (FREQ.get(lower) ?? 0) < 5 && (FREQ.get(lower.slice(0, -2) + 'н') ?? 0) >= 1000 ? lower.slice(0, -2) + 'н' : lower === 'гараж' && /^(ир|яв[аж]|амар|ирс|чад)/.test(nw) ? 'гарч' : lower === 'зуун' && /^(тал|талд|талаас|талын|тийш|тийшээ|аймаг|аймгийн)$/.test(nw) ? 'зүүн' : lower === 'дуу' && /^(охин|хүү|эрэгтэй|эмэгтэй)$/.test(nw) ? 'дүү' : lower === 'бий' && /^муу/.test(nw) ? 'бие' : word[0] === lower[0] || k === 0 ? nextFix(lower, k > 0 ? toks[k - 1][0].toLowerCase() : '', nw) : null
    // Дэлхийн өвийг жагсаалтад бүртгэгдсэн → өвийн жагсаалтад: үйлдэгдэх хэвтэй үйл үг -ийг авахгүй
    if (/.(ыг|ийг)$/.test(lower) && /^(жагсаалт|бүртгэл|тоо)(н?[аэ]?д|[аэ]{2}с)$/.test(nw)) {
      const t = toks[k + 2], g = lower.slice(0, -1) + 'н'
      if (t && /^\s+$/.test(text.slice(toks[k + 1].index + nw.length, t.index)) && /гд[аэоө]?(с[аэоө]н|ж|жээ|в|н[аэоө]|х|д[аэоө]г|[аэоө]{2}гүй|[лн][аэоө]{2})$/.test(t[0].toLowerCase()) && spell(g)) {
        issues.push({ start, end, word, type: 'suspect', message: `Энд “${matchCase(word, g)}” гэх үү?`, suggestions: [matchCase(word, g)] })
        continue
      }
    }
    const cf = !nf && !ruMode && (word === lower || word.slice(1) === lower.slice(1)) && /^[а-яөүё]+$/.test(nw) && !/^\s*[А-ЯӨҮЁ]/.test(text.slice(end)) ? caseFix(lower, nw, text.slice(toks[k + 1].index + nw.length)) : null
    if (cf && !(k > 0 && word !== lower && !AFTER_SENT_END.test(text.slice(Math.max(0, start - 4), start)))) { issues.push({ start, end, word, type: 'suspect', message: `Энд “${matchCase(word, cf)}” гэх үү?`, suggestions: [matchCase(word, cf)] }); continue }
    const jf = !nf && !ruMode && (word === lower || (word.slice(1) === lower.slice(1) && AFTER_SENT_END.test(text.slice(Math.max(0, start - 4), start)))) && joinedFix(lower, k > 0 ? toks[k - 1][0].toLowerCase() : '', last)
    if (jf) { issues.push({ start, end, word, type: 'spelling', message: jf.includes(' ') ? 'Хоёр үг наалдсан' : 'Үсгийн алдаатай байж магадгүй', suggestions: [matchCase(word, jf), ...(spell(word) ? [] : suggest(word, level()).filter((x) => x.toLowerCase() !== jf))].slice(0, 4) }); continue }
    if (nf) { issues.push({ start, end, word, type: 'suspect', message: `Энд “${matchCase(word, nf)}” байх уу?`, suggestions: [matchCase(word, nf)] }); continue }
    // Чатын товчлол: бн→байна, бгаа→байгаа
    const ab = CHAT_ABBR[lower]
    if (ab && word[0] === lower[0]) {
      issues.push({ start, end, word, type: 'spelling', message: 'Товчилсон бичлэг', suggestions: [ab] })
      continue
    }
    if (/[-‑]$/.test(text.slice(Math.max(0, start - 1), start))) continue // "Монгол"-ыг, (...)-ээс

    const parts = word.split(/[-‑]/)
    if (parts.length > 1) {
      const hf = hyphenFix(word, parts)
      if (hf) { issues.push({ start, end, word, type: 'spelling', message: hf.message, suggestions: [hf.fix] }); continue }
    }
    // ХХК-иин → ХХК-ийн: товчлолын нөхцөлд й-г и гэж бичсэн
    if (parts.length === 2 && /^[А-ЯЁӨҮ]{2,}$/.test(parts[0]) && /ии/.test(parts[1]) && SUFFIX_WORDS.has(parts[1].replace('ии', 'ий'))) {
      issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [word.replace(/ии(?=[^и]*$)/, 'ий')] })
      continue
    }
    // Товчлол болон түүний дагавар: МУИС, ЕЗЗ-ийн, кг-н
    if (lower === 'туслаж') { issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [matchCase(word, 'тусалж')] }); continue }
    if (/^[А-ЯӨҮЁ][а-яөүё]{3,}сд$/.test(word) && spell(word.slice(0, -1) + 'т') && spell(word.slice(0, -1))) { issues.push({ start, end, word, type: 'spelling', message: '“с”-ийн ард “т” гэж бичнэ', suggestions: [word.slice(0, -1) + 'т'] }); continue }
    if (parts[0].length > 1 && parts[0].length <= 6 && parts[0] === parts[0].toUpperCase()) {
      // ХУУХЭД, МУНГУ, ӨНӨДӨР: товчлол биш, илт алдаатай үг (хажууд нь бас том үсгийн үг, эсвэл маш түгээмэл үгийн хувилбар)
      if (parts.length === 1 && lower.length >= 4 && (lower.match(/[аэиоөуүыяеё]/g) ?? []).length >= 2 && !spell(lower)) {
        const c = [...ruVariants(lower, 300)].sort((a, b) => FREQ.get(b) - FREQ.get(a))[0] ?? (lower.length >= 5 ? suggest(lower, level()) : []).find((x) => !x.includes(' ') && (FREQ.get(x) ?? 0) >= 1000 && (strictDist(lower, x) <= 0.6 || x.replace(/[оөуү]/g, 'у') === lower.replace(/[оөуү]/g, 'у')))
        if (c && (FREQ.get(c) ?? 0) >= Math.max(300, 50 * (KNOWN.get(lower) ?? 0))) issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [c.toUpperCase()] })
      }
      continue
    }
    if (parts.length > 1 && parts[0].length <= 3) continue

    const atStart = AFTER_SENT_END.test(text.slice(Math.max(0, start - 4), start))
    // М онгол, Б аатар: эхний том үсэг зайгаар салсан
    if (k > 0 && word === lower && lower.length >= 3 && parts.length === 1 && /^[А-ЯӨҮЁ]$/.test(toks[k - 1][0]) && text.slice(toks[k - 1].index + 1, start) === ' ') {
      const j = toks[k - 1][0] + lower, f = FREQ.get(j.toLowerCase()) ?? 0
      if (f >= 100 && f >= 20 * (FREQ.get(lower) ?? 0) && (spell(j) || spell(j.toLowerCase()))) { issues.push({ start: toks[k - 1].index, end, word: text.slice(toks[k - 1].index, end), type: 'spelling', message: 'Үгийн дунд илүү зай орсон байж магадгүй', suggestions: [j] }); continue }
    }
    if (spell(word)) {
      if (OWN && KNOWN.has(word)) continue // текстэд тогтсон үг: гадны
      // Толь зөвшөөрдөг ч бодит хэрэглээнд гардаггүй, маш түгээмэл үгтэй ойрхон үг: агарын→агаарын
      const alt = !SURE.has(lower) && parts.length === 1 && (word[0] === lower[0] || (atStart && word.slice(1) === lower.slice(1))) && !impEnd(lower, text.slice(end)) && suspicious(lower)
      const quoted = word !== lower && /["«“„]$/.test(text.slice(0, start)) && /^["»”“]\s+(?:гэдэг|гэх|нэртэй|нэрт|хэмээх)/.test(text.slice(end, end + 12)) // "Ходон" гэдэг газар
      if (alt && !quoted && !(realInflection(lower) && !HUMAN_SLIP(lower, alt))) { issues.push({ start, end, word, type: 'suspect', message: `“${matchCase(word, alt)}” гэж бичих үү?`, suggestions: [matchCase(word, alt)] }); continue }
      // орос гарын горимд: хун→хүн, бух→бүх, шуу→шүү (хувилбар нь хамаагүй түгээмэл бол)
      if (ruMode && parts.length === 1 && /[оу]/.test(lower)) {
        const own = FREQ.get(lower) ?? 0
        let rv = null, rf = Math.max(300, own * 4)
        for (const v of ruVariants(lower, 300)) if ((FREQ.get(v) ?? 0) > rf) { rv = v; rf = FREQ.get(v) }
        if (rv) { issues.push({ start, end, word, type: 'suspect', message: `Орос гараар бичсэн үү? “${matchCase(word, rv)}”`, suggestions: [matchCase(word, rv)] }); continue }
      }
      const rest = text.slice(end, end + 60)
      const fx = lower === 'хана' && /^ (?:байна|байгаа|байдаг|байсан|байх|вэ|очих|явж|амьдар|суу|ажил)[а-яөү]*[^.!?\n]{0,25}?(?: [вб]э|\?)/.test(rest) ? 'хаана' : lower === 'болон' && /^\s*[.!]/.test(rest) && !/^\s*\.\./.test(rest) && k > 0 ? 'болно' : lower === 'тэгий' ? 'тэгье' : k > 0 && /^(?:онд|сард|өдөр|жил)$/.test(toks[k - 1][0].toLowerCase()) && /.{3}гд[аэоө]н$/.test(lower) && /^\s*\.(?!\.)/.test(rest) && spell(lower.slice(0, -2) + 'с' + lower.slice(-2)) ? lower.slice(0, -2) + 'с' + lower.slice(-2) : lower === 'уулийн' && !/^ (?:дуу|өд|нүд|үүр)/.test(rest) ? 'уулын' : null
      if (fx) { issues.push({ start, end, word, type: 'suspect', message: `Энд “${matchCase(word, fx)}” гэх үү?`, suggestions: [matchCase(word, fx)] }); continue }
      const imp = impEnd(lower, text.slice(end))
      if (PAIRS.has(lower) && parts.length === 1 && !imp && !pairOk(lower, toks[k - 1]?.[0].toLowerCase() ?? '', toks[k + 1]?.[0].toLowerCase() ?? '')) {
        const before = k > 0 && !/\n/.test(text.slice(toks[k - 1].index + toks[k - 1][0].length, start)) ? nb(k - 1) : null
        const after = k + 1 < toks.length && !/\n/.test(text.slice(end, toks[k + 1].index)) ? nb(k + 1) : null
        const c = (before || after) && contextAlt(lower, before ?? '<s>', after ?? '</s>') // ганц үгэнд контекст байхгүй
        if (c && !caseTwin(lower, c)) issues.push({ start, end, word, type: 'suspect', message: `Энд “${matchCase(word, c)}” гэх үү?`, suggestions: [matchCase(word, c)] })
        if (c) continue
      }
      if (word === lower && parts.length === 1 && lower.length > 1 && !ruMode && !imp) {
        const a = toks[k - 1], b = toks[k + 1]
        const num = (t) => (/^\d/.test(t[0]) ? '0' : null) // 2005 унд → онд
        const gp = a ? gapMark(text.slice(a.index + a[0].length, start), '<s>', nb(k - 1) ?? num(a)) : '<s>'
        const gn = b ? gapMark(text.slice(end, b.index), '</s>', nb(k + 1) ?? num(b)) : /^\s*[.!?\n]/.test(text.slice(end)) ? '</s>' : '?'
        NB2 = [k > 1 && gp && /^\s+$/.test(text.slice(toks[k - 2].index + toks[k - 2][0].length, a.index)) ? toks[k - 2][0].toLowerCase() : '', k + 2 < toks.length && gn && /^\s+$/.test(text.slice(b.index + b[0].length, toks[k + 2].index)) ? toks[k + 2][0].toLowerCase() : '']
        const c = gp && gn && !pairOk(lower, a?.[0].toLowerCase() ?? '', b?.[0].toLowerCase() ?? '') && gramAlt(lower, gp, gn, pickScores(lower, text, start, end), k > 1 && /^\s+$/.test(text.slice(toks[k - 2].index + toks[k - 2][0].length, a.index)) ? toks[k - 2][0].toLowerCase() : null)
        // ... ажиллаа. → ажиллалаа: ажилла- үндсэнд -лаа залгана
        const pl = /[^аэоөуүыий]л([аэоө])\1$/.test(lower) && lower !== 'хөдлөө' && /^\s*[.!]/.test(rest) && !c ? lower.slice(0, -1) + 'л' + lower.slice(-2) : null
        if (pl && (FREQ.get(pl) ?? 0) >= Math.max(20, 4 * (FREQ.get(lower) ?? 0)) && (FREQ.get(lower.slice(0, -1) + 'х') ?? 0) >= 100 && spell(pl)) { issues.push({ start, end, word, type: 'suspect', message: `Энд “${pl}” гэх үү?`, suggestions: [pl] }); continue }
        // Хажууд нь нэр, тоо, хаалт байвал (Улаанбаатар хотны, «…» эгж) нөгөө талаар нь, эсвэл зөвхөн үгээр нь шийднэ
        const c2 = c || (gp && gn) ? c : loneSlip(lower, gp || '?', gn || '?', () => pickScores(lower, text, start, end))
        if (c2 && !caseTwin(lower, c2) && !(c2.startsWith(lower) && /^\s*(?:\.{2,}|…)/.test(text.slice(end, end + 6)))) { // "төмөр за ...": таслагдсан гарчиг
          // ажиллаа. → ажиллалаа: -л- үндэстэй үйл үгийн өнгөрсөн цаг
          const pa = /[аэоө]{2}$/.test(lower) && c2 === lower.slice(0, -1) + 'н' + lower.at(-1) ? lower.slice(0, -1) + 'л' + lower.slice(-2) : null
          const sg = pa && spell(pa) ? [pa, c2] : [c2, ...moreSlips(lower, c2, gp || '?', gn || '?', pickScores(lower, text, start, end))]
          issues.push({ start, end, word, type: 'suspect', message: `Энд “${sg[0]}” гэх үү?`, suggestions: sg })
        }
      }
      continue
    }
    if (parts.length > 1 && parts.every((p) => spell(p))) continue
    if (parts.length > 1) {
      const pf = hyphenPartFix(parts, word.match(/[-‑]/)[0])
      if (pf) { issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [pf] }); continue }
    }
    // Оноосон нэрийг жижиг үсгээр: улаанбаатар→Улаанбаатар, сүхбаатарын→Сүхбаатарын
    if (word === lower && parts.length === 1) {
      const cap = lower[0].toUpperCase() + lower.slice(1)
      if (spell(cap) && !(OWN && KNOWN.has(lower))) {
        // баатарын (Баатар нэр) → ойрын энгийн үг (баатрын) илүү түгээмэл бол жирийн алдаа
        // энхболдыг: "энхболдын" (жижиг үсгээр бичсэн нэрийн өөр хэлбэр) жинхэнэ үг биш
        const sugs = suggest(word, level()).filter((s) => s.toLowerCase() !== lower && spell(s))
        const own = FREQ.get(lower) ?? 0
        const close = sugs.find((s) => !s.includes(' ') && (FREQ.get(s) ?? 0) >= own && (strictDist(lower, s) <= 0.6 || (strictDist(lower, s) <= 0.8 && FREQ.get(s) >= 1000 && FREQ.get(s) >= own * 100) || (OWN && own < 5 && FREQ.get(s) >= 10 && strictDist(lower, s) <= 1.3 && !loadCaps().has(lower)))) // олан: олон, Олан биш; вайдаг: байдаг, Вайдаг биш
        if (close) issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [...sugs.slice(0, 3), cap] })
        else issues.push({ start, end, word, type: 'spelling', message: 'Оноосон нэрийг том үсгээр эхэлж бичнэ', suggestions: [cap] })
        continue
      }
    }

    if (parts.length === 1 && nameCaseOk(word, lower)) continue
    // Үгийн дунд зай орсон: хэ лсэн→хэлсэн, мон гол→монгол
    const gap = (a, b) => /^ $/.test(text.slice(a.index + a[0].length, b.index)) && CYRW.test(a[0]) && CYRW.test(b[0])
    const joinOk = (j) => j.length >= 4 && spell(j) && (FREQ.get(j.toLowerCase()) ?? 0) >= 50
    if (parts.length === 1 && CYRW.test(word)) {
      const nx = toks[k + 1], pv = toks[k - 1]
      if (nx && gap(m, nx) && !spell(nx[0]) && joinOk(word + nx[0])) {
        const e2 = nx.index + nx[0].length
        issues.push({ start, end: e2, word: text.slice(start, e2), type: 'spelling', message: 'Үгийн дунд зай орсон', suggestions: [word + nx[0]] })
        k++; prev = { lower: nx[0].toLowerCase(), end: e2 }
        continue
      }
      if (nx && gap(m, nx) && word.length <= 3 && joinOk(word + nx[0])) {
        const e2 = nx.index + nx[0].length
        issues.push({ start, end: e2, word: text.slice(start, e2), type: 'spelling', message: 'Үгийн дунд зай орсон', suggestions: [word + nx[0]] })
        k++; prev = { lower: nx[0].toLowerCase(), end: e2 }
        continue
      }
      if (pv && gap(pv, m) && word.length <= 3 && joinOk(pv[0] + word)) {
        issues.push({ start: pv.index, end, word: text.slice(pv.index, end), type: 'spelling', message: 'Үгийн дунд зай орсон', suggestions: [pv[0] + word] })
        continue
      }
    }
    const gf = parts.length === 1 && (word === lower || (atStart && !(/^.{1,3}[рл](?:уу|үү)$/.test(lower) && (FREQ.get(lower.slice(0, -3)) ?? 0) < 5000)) || (word.length >= 7 && spell(word.replace(/(?:[рл]уу|[рл]үү)$/, '')))) && !ruMode ? gluedFix(lower) : null
    if (gf) { issues.push({ start, end, word, type: 'spelling', message: 'Хоёр үг наалдсан', suggestions: [matchCase(word, gf), ...suggest(word, level()).filter((x) => x.toLowerCase() !== gf && !x.includes(' '))].slice(0, 4) }); continue }
    const ty = parts.length === 1 && /^(.{2,}(?:тай|тэй|той))г(аар|ээр|оор)$/.exec(lower) // төлбөртэйгээр, амжилттайгаар
    if (ty && spell(ty[1]) && { а: 'аар', э: 'ээр', о: 'оор' }[ty[1].at(-2)] === ty[2]) continue
    const nef = parts.length === 1 && /..хүй$/.test(lower) && lower.slice(0, -2) + 'гүй' // болгохүй → болгохгүй
    const ef = nef && (FREQ.get(nef) ?? 0) >= 30 ? nef : parts.length === 1 && endFix(lower)
    if (ef) { issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [matchCase(word, ef)] }); continue }
    if (/.{3}м[уү]й$/.test(lower) && [...'аэоө'].some((v) => spell(lower.slice(0, -3) + v + 'х') || spell(lower.slice(0, -3) + 'х'))) continue // хуучин бичгийн хэлбэр: дэлдмүй
    let sugs = suggest(word, level()).filter((x) => !/мгүй$/.test(x) || (FREQ.get(x.toLowerCase()) ?? 0) >= 50)
    const hf0 = parts.length === 1 && harmFix(lower), rv0 = hf0 && /[оу]/.test(lower) ? [...ruVariants(lower)].filter((v) => spell(v)).sort((a, b) => (FREQ.get(b) ?? 0) - (FREQ.get(a) ?? 0))[0] : null
    const hf = parts.length === 1 && (rv0 && (FREQ.get(rv0) ?? 0) >= (FREQ.get(hf0) ?? 0) ? rv0 : hf0 || nFix(lower) || yaFix(lower)), sf = parts.length === 1 && /и[дт]$/.test(lower) && lower.slice(0, -2) + 'ь' + lower.slice(-1)
    if (hf || (sf && (FREQ.get(sf) ?? 0) >= 50 && spell(sf))) pinned.add(start)
    if (hf) sugs = [matchCase(word, hf), ...sugs.filter((x) => x.toLowerCase() !== hf && !x.includes(' '))]
    else if (sf && (FREQ.get(sf) ?? 0) >= 50 && spell(sf)) sugs = [matchCase(word, sf), ...sugs.filter((x) => x.toLowerCase() !== sf)]
    else if (!sugs.length && /.{4}нь$/.test(lower) && spell(lower.slice(0, -2))) sugs = [word.slice(0, -2) + ' нь']
    if (sugs.some((x) => spell(x))) sugs = sugs.filter((x) => x.includes(' ') || spell(x) || spell(x.toLowerCase()) || (KNOWN.get(x.toLowerCase()) ?? 0) >= 20)
    if (ruMode && /[оу]/.test(lower)) { // орос гарын горимд о→ө, у→ү хувилбарыг түрүүлж: осолт→өсөлт
      const rv = new Set([...ruVariants(lower), ...keyboardSwaps(lower)])
      sugs = [...sugs.filter((x) => rv.has(x.toLowerCase())), ...sugs.filter((x) => !rv.has(x.toLowerCase()))]
    }
    const isCap = word[0] !== lower[0]
    // Википедиад олон гардаг үг: ойрын санал нь илүү түгээмэл биш бол зөв гэж үзнэ
    const known = (KNOWN_TYPO.has(lower) || LT_N.test(lower) || (/[аэоөуүи]и$/.test(lower) && (FREQ.get(lower.slice(0, -1) + 'й') ?? 0) >= 50)) && (!isCap || atStart) ? 0 : ruleKnown(lower) ?? KNOWN.get(lower) ?? droppedVowelKnown(lower) ?? reflexKnown(lower) ?? chihKnown(lower) ?? stemKnown(lower)
    if (known && ruMode && /[оу]/.test(lower)) { // монго→мөнгө: Википедиад байдаг ч орос гарын горимд
      const rv = [...ruVariants(lower, 300)].sort((a, b) => FREQ.get(b) - FREQ.get(a))[0]
      if (rv && FREQ.get(rv) > known * 4) {
        issues.push({ start, end, word, type: 'spelling', message: 'Орос гараар бичсэн үү?', suggestions: [matchCase(word, rv), ...sugs.filter((x) => x.toLowerCase() !== rv)].slice(0, 5) })
        continue
      }
    }
    if (!isCap && /^[.:]/.test(text.slice(end)) && LANG_ABBR.test(lower)) continue // (англ. George Orwell)
    // гэрбүл, улстөрийн: Википедиад наалдуулж бичсэн ч салангид нь хамаагүй элбэг
    const js = known && word === lower && parts.length === 1 && splitKnown(lower, known)
    if (js) { issues.push({ start, end, word, type: 'spelling', message: 'Хоёр үг наалдсан', suggestions: [js, ...sugs.filter((x) => x !== js)].slice(0, 4) }); continue }
    const kc = known && word === lower && parts.length === 1 && !ruMode && knownSlip(k, lower, start, end)
    if (kc) { issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [...new Set([...kc, ...sugs])].slice(0, 5) }); continue }
    if (known === RULE_OK) continue
    if (known) {
      // Цөөн удаа гарсан ч илт алдаа: байгууллагийн→байгууллагын, сурж→сурч
      const sa = (!isCap || atStart) && ((sf && (FREQ.get(sf) ?? 0) >= 50 && spell(sf)) ? sugs[0].toLowerCase() : suspicious(lower))
      if (sa) {
        issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [matchCase(word, sa), ...sugs.filter((s) => s.toLowerCase() !== sa)].slice(0, 5) })
        continue
      }
      const close = sugs.find((s) => !s.includes(' ') && strictDist(lower, s.toLowerCase()) <= 0.6)
      if (!close || known >= (FREQ.get(close.toLowerCase()) ?? 0)) continue
      if (isCap && !atStart) { // өгүүлбэрийн эхний том үсэг нэрийн шинж биш (Манаи → Манай)
        issues.push({ start, end, word, type: 'name', message: 'Толинд байхгүй нэр байж магадгүй', suggestions: nameSugs(lower, sugs) })
        continue
      }
    }
    // Том үсгээр эхэлсэн, ойрын санал байхгүй үг бол нэр байх магадлалтай (өгүүлбэрийн эхэнд ч)
    // Монгол нэр ихэвчлэн нийлмэл (Одонтуяа, Энхнасан) тул салгах санал нь зөвхөн "байна" шиг маш түгээмэл үгтэй бол л тооцно
    const splitClose = (s) => s.toLowerCase().replace(' ', '') === lower && (FREQ.get(s.toLowerCase().split(' ')[1]) ?? 0) >= 20000
    const swaps = keyboardSwaps(lower)
    for (const [re, rep] of SUFFIX_RULES) if (re.test(lower)) swaps.add(lower.replace(re, rep)) // Хотийн → Хотын
    // түгээмэл нэрийн ойрын хэлбэр бол нэр биш алдаа: Баянхангор→Баянхонгор
    const nameClose = (a, b) => { const d = strictDist(a, b), f = FREQ.get(b) ?? 0; return (d <= 0.7 && f >= 150) || (d <= 0.85 && f >= 1000) }
    // Өгүүлбэрийн дунд том үсгээр бичсэн бол энгийн үгийн алдаа биш, нэр: Харен≠харин, Байган≠байгаа
    const properOk = (s) => s.length >= 3 && (atStart || !spell(s.toLowerCase()))
    if (isCap && !sugs.some((s) => properOk(s) && (splitClose(s) || swaps.has(s.toLowerCase()) || (!s.includes(' ') && nameClose(lower, s.toLowerCase()))))) {
      issues.push({ start, end, word, type: 'name', message: 'Толинд байхгүй нэр байж магадгүй', suggestions: atStart ? sugs.filter((s) => !s.includes(' ')) : nameSugs(lower, sugs) })
      continue
    }
    // Гадаад нэрийн буулгалтын хувилбар (Эндрью/Эндрю, Филлипин/Филиппин): алдаа биш, нэр гэж тэмдэглээд саналыг үлдээнэ
    if (isCap && sugs[0] && translitVariant(lower, sugs[0].toLowerCase())) {
      issues.push({ start, end, word, type: 'name', message: 'Нэрийг ингэж бичдэг үү?', suggestions: sugs.filter((s) => !s.includes(' ')) })
      continue
    }
    if (!sugs.length && !isCap && parts.length === 1) sugs = splitCands(lower).filter(([x]) => { const [a, b] = x.split(' '); return a.length > 1 && b.length > 1 && spell(a) && spell(b) && (pairCount(x) || Math.min(FREQ.get(a) ?? 0, FREQ.get(b) ?? 0) >= 20) }).slice(0, 2).map(([x]) => x)
    if (!sugs.length && (!isCap || atStart) && parts.length === 1) sugs = farSuggest(lower, /[фкщп]/.test(lower)).map((x) => matchCase(word, x))
    // Санал олдоогүй харь нэр томьёо (фитопланктон, кофермент): алдаа гэхгүй, толинд байхгүй гэж л тэмдэглэнэ
    if (!sugs.length && lower.length >= 5 && /[фкщпв]|изм|аци|логи|ист|[бвгдзклмнпрстф]{3}|ё|[еи][оа]/.test(lower) && /[аэиоөуүяёеюы]/.test(lower)) {
      issues.push({ start, end, word, type: 'name', message: 'Толинд байхгүй нэр томьёо байж магадгүй', suggestions: [] })
      continue
    }
    issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: sugs })
  }
  // Алдаатай үгийн саналуудыг хөрш үгээр нь эрэмбэлнэ: хийж байа → байна, байа уу → байх уу
  const byStart = new Map(issues.map((i) => [i.start, i]))
  const near = (j, k) => {
    if (j < 0 || j >= toks.length) return j < 0 ? '<s>' : '</s>'
    const a = toks[Math.min(j, k)], b = toks[Math.max(j, k)]
    if (/[.!?\n]/.test(text.slice(a.index + a[0].length, b.index))) return j < k ? '<s>' : '</s>'
    const o = byStart.get(toks[j].index)
    return (o?.type === 'spelling' && o.suggestions[0] && !o.suggestions[0].includes(' ') ? o.suggestions[0] : toks[j][0]).toLowerCase()
  }
  toks.forEach((t, k) => {
    const i = byStart.get(t.index)
    if (!i || pinned.has(i.start) || i.type !== 'spelling' || i.word !== t[0] || !i.message.startsWith('Үсгийн алдаатай') || spell(i.word)) return
    const pool = widePool(i.word)
    if (!pool || pool.length < 2) return
    const p = near(k - 1, k), n = near(k + 1, k)
    if ((p === '<s>' && n === '</s>') || !i.suggestions[0] || TYPO_TOP[i.word.toLowerCase()]) return // ганц үг, тусад нь мэддэг алдаа
    // хөршийн тоо нь одоогийн эхний саналд ч байгаа үед л харьцуулна
    const mark = (j, w) => {
      const a = toks[Math.min(j, k)], b = toks[Math.max(j, k)]
      if (!b) return /^\s*[.!?\n]/.test(text.slice(a.index + a[0].length)) ? w : '?' // бичиж дуусаагүй байж болно
      const g = a ? text.slice(a.index + a[0].length, b.index) : ''
      return /\d/.test(g) ? '0' : g.includes(',') ? ',' : /[;:()"«»“”]/.test(g) ? (j < k ? '<s>' : '</s>') : w
    }
    const gp = mark(k - 1, p), gn = mark(k + 1, n)
    const two = (j) => { const a = toks[Math.min(j, k)], b = toks[Math.max(j, k)], c = toks[(j + k) / 2]; return a && b && /^\s+$/.test(text.slice(a.index + a[0].length, c.index)) && /^\s+$/.test(text.slice(c.index + c[0].length, b.index)) ? b === t ? a[0].toLowerCase() : b[0].toLowerCase() : '' }
    NB2 = [k > 1 ? two(k - 2) : '', k + 2 < toks.length ? two(k + 2) : '']
    if (RANK === undefined) loadRank()
    if (rankTrace.f) rankTrace.f(t.index, pool, rankFeats(pool, i.word.toLowerCase(), i.suggestions[0], p, n, gp, gn))
    if (RANK && process.env.RANK !== '0') {
      const q = rankFeats(pool, i.word.toLowerCase(), i.suggestions[0], p, n, gp, gn).map(rankScore)
      const o = pool.map(([w], j) => [w, q[j]]).sort((a, b) => b[1] - a[1]), zs = new Map(o)
      if (!zs.has(i.suggestions[0])) return
      const keep = new Set([...i.suggestions, ...o.slice(0, 5).filter(([w, z]) => o[0][1] - z <= RK_SHOW && (FREQ.get(w.toLowerCase()) ?? 0) >= 5).map(([w]) => w)])
      i.suggestions = [o[0][0], ...[...keep].filter((w) => w !== o[0][0]).sort((a, b) => (zs.get(b) ?? -99) - (zs.get(a) ?? -99))].slice(0, 5)
      return
    }
    const both = CTX.has('U ' + i.suggestions[0].toLowerCase())
    const sc = pool.map(([w, s]) => [w, w.includes(' ') ? s : s - (both ? CP_L * ctxPmi(w.toLowerCase(), p, n) : 0) - (w.includes(' ') ? 0 : CP_V * verbCtx(w.toLowerCase(), p, n) + CP_G * gramScore(gp, w.toLowerCase(), gn) + CP_P * Math.max(-CP_C, Math.min(CP_C, pairScore(w.toLowerCase(), gp, gn)))) - CP_F * Math.log10(1 + (FREQ.get(w.toLowerCase()) ?? 0))]).sort((a, b) => a[1] - b[1])
    const cur = sc.find(([w]) => w === i.suggestions[0])
    if (!cur) return
    // Хөрш үгтэй сайн таардаг ч жагсаалтад багтаагүй үгийг нэмж харуулна
    const more = sc.slice(0, 4).filter(([w, z]) => z - sc[0][1] <= CP_SHOW && !i.suggestions.includes(w) && (FREQ.get(w.toLowerCase()) ?? 0) >= 5).map(([w]) => w)
    if (more.length) i.suggestions = [...i.suggestions.slice(0, 2), ...more, ...i.suggestions.slice(2)].slice(0, 5)
    if (cur === sc[0]) return
    // Давхар эгшиг, ь дутуу, -ж/-ч (байгаг → байгааг, гарж → гарч) хамгийн түгээмэл алдаа: контекст илт давуу байж л өөрчилнө
    const bare = (x) => x.toLowerCase().replace(/(.)\1/g, '$1').replace(/ь/g, '').replace(/ч$/, 'ж')
    if (bare(cur[0]) === bare(i.word) && bare(sc[0][0]) !== bare(i.word) && cur[1] - sc[0][1] < CP_D) return
    i.suggestions = [sc[0][0], ...i.suggestions.filter((x) => x !== sc[0][0])].slice(0, 5)
  })
  // Латинаас хөрвүүлсэн хоёрдмол үгийг (bus → бус/бүс, ug → уг/үг) хөрш үгсээр нь сонгоно: нэг бүс авмаар
  if (latMode) {
    const latAt = new Map(issues.filter((i) => i.type === 'latin').map((i) => [i.start, i]))
    const form = (t) => (latAt.get(t.index)?.suggestions[0] ?? t[0]).toLowerCase()
    const latGram = (k, t, cands) => {
      if (LAT_FIXED.has(cands[0].toLowerCase())) return 0
      const a = toks[k - 1], b = toks[k + 1]
      const p = a ? gapMark(text.slice(a.index + a[0].length, t.index), '<s>', form(a)) : '<s>'
      const n = b ? gapMark(text.slice(t.index + t[0].length, b.index), '</s>', form(b)) : /^\s*[.!?\n]/.test(text.slice(t.index + t[0].length)) ? '</s>' : '?'
      return /^(<s>|,)$/.test(p) && /^(<\/s>|,|\?)$/.test(n) ? 0 : gramPick(cands, p, n, PG_L)
    }
    // Эхний сонголт: CTX, латин хоёрдмол үгийн статистик, ангийн загвар
    const firstPick = (li, t, k) => {
      const low = translit(t[0])?.low, cands = li.suggestions.slice(0, 3).filter((c, j) => !j || !low?.has(c.toLowerCase()))
      if (cands.length < 2) return
      const gap0 = (a, b) => /[.,;!?\n]/.test(text.slice(a.index + a[0].length, b.index))
      if (!cands.every((c) => CTX.has('U ' + c.toLowerCase()))) {
        // CTX-д байхгүй бол латин хоёрдмол үгийн статистикаар (дуу сонсож / дүү минь)
        const p = k && !gap0(toks[k - 1], t) ? form(toks[k - 1]) : '<s>'
        const n = k + 1 < toks.length && !gap0(t, toks[k + 1]) ? form(toks[k + 1]) : '</s>'
        // асуух сул үгийг эгшиг зохицлоор аль хэдийн сонгосон
        if (QPART.has(cands[0].toLowerCase())) return
        if (pinned.has(li.start)) return // хонь, адуугаар нь шийдсэн
        const sc = cands.map((c) => latCtxScore(c.toLowerCase(), p, n))
        let b = 0
        if (sc[0]) for (let j = 1; j < sc.length; j++) if (sc[j] && sc[j].e >= 2 && sc[j].s >= sc[0].s + Math.log(3) && sc[j].s > sc[b].s) b = j
        b ||= latGram(k, t, cands)
        if (b) li.suggestions = [cands[b], ...li.suggestions.filter((x) => x !== cands[b])]
        return
      }
      const gap = (a, b) => /[.,;!?\n]/.test(text.slice(a.index + a[0].length, b.index))
      const p = k && !gap(toks[k - 1], t) ? form(toks[k - 1]) : '<s>'
      const n = k + 1 < toks.length && !gap(t, toks[k + 1]) ? form(toks[k + 1]) : '</s>'
      const sc = cands.map((c) => ctxScore(c.toLowerCase(), p, n))
      let b = 0
      for (let j = 1; j < sc.length; j++) if (sc[j].e >= 3 && sc[j].s >= sc[0].s + Math.log(3) && sc[j].s > sc[b].s) b = j
      b ||= latGram(k, t, cands)
      if (b) li.suggestions = [cands[b], ...li.suggestions.filter((x) => x !== cands[b])]
    }
    toks.forEach((t, k) => {
      const li = latAt.get(t.index)
      if (!li || (li.suggestions.length < 2 && !latTy.has(t.index)) || li.suggestions[0].includes(' ')) return
      const ty = latTy.get(t.index)
      if (ty) {
        const a = toks[k - 1], b = toks[k + 1]
        const p = a ? gapMark(text.slice(a.index + a[0].length, t.index), '<s>', form(a)) : '<s>'
        const n = b ? gapMark(text.slice(t.index + t[0].length, b.index), '</s>', form(b)) : /^\s*[.!?\n]/.test(text.slice(t.index + t[0].length)) ? '</s>' : '?'
        const sc = ty.map(([w, , s]) => [w, s - LT_G * gramScore(p, w, n) - LT_P * Math.max(-CP_C, Math.min(CP_C, pairScore(w, p, n)))]).sort((x, y) => x[1] - y[1]).slice(0, 3).map(([w]) => (li.word[0] !== li.word[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w))
        li.suggestions = sc
        return
      }
      const near = (d) => { const x = toks[k + d]; return x && !/[.,;!?\n]/.test(d < 0 ? text.slice(x.index + x[0].length, t.index) : text.slice(t.index + t[0].length, x.index)) ? form(x) : '' }
      const say = li.suggestions.find((x) => LAT_SAY[x.toLowerCase()]?.(near(-1), near(1), near(2)))
      if (say) { li.suggestions = [say, ...li.suggestions.filter((x) => x !== say)]; return }
      const base = li.suggestions.slice(0, 5).map((x) => x.toLowerCase())
      firstPick(li, t, k)
      const sug = li.suggestions.slice(0, 5), c0 = sug[0].toLowerCase()
      if (LAT_FIXED.has(c0) || QPART.has(c0)) return // эгшиг зохицлоор аль хэдийн сонгосон
      const a = toks[k - 1], b = toks[k + 1]
      const p = a ? gapMark(text.slice(a.index + a[0].length, t.index), '<s>', form(a)) : '<s>'
      const n = b ? gapMark(text.slice(t.index + t[0].length, b.index), '</s>', form(b)) : /^\s*[.!?\n]/.test(text.slice(t.index + t[0].length)) ? '</s>' : '?'
      const stems = new Set(toks.slice(Math.max(0, k - 7), k + 8).filter((x) => x !== t).map((x) => topicStem(form(x))))
      const i = latPick(sug, base, translit(t[0])?.low, p, n, stems)
      if (i) li.suggestions = [sug[i], ...li.suggestions.filter((x) => x !== sug[i])]
    })
  }
  // Нэг текстэд хэд хэдэн удаа ижил бичигдсэн нэр (Уайтхид, Жуффре/Жуффрегийн/Жуффретэй) санаатай бичлэг тул тэмдэглэхгүй
  const caps = toks.filter((t) => CYR.test(t[0]) && !LAT.test(t[0]) && t[0][0] !== t[0][0].toLowerCase()).map((t) => [t.index, t[0].toLowerCase()])
  const pre = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i }
  const sameName = (a, b) => a === b || pre(a, b) >= Math.max(4, Math.min(a.length, b.length) - 1)
  // Зай, цэг таслал, том үсэг: үгийн алдаатай давхцвал үгийн саналыг томоор эхлүүлнэ
  if (opts.style && !latMode) {
    for (const st of styleIssues(text, toks, inUrl)) {
      const o = issues.find((i) => i.start < st.end && i.end > st.start)
      if (!o) issues.push(st)
      else if (o.start === st.start && st.message.startsWith('Өгүүлбэрийг')) o.suggestions = o.suggestions.map((x) => x && x[0].toUpperCase() + x.slice(1))
    }
    issues.sort((a, b) => a.start - b.start)
  }
  if (longN) issues.sort((a, b) => a.start - b.start)
  return issues.filter((i) => {
    if (i.type !== 'name' || i.word.includes(' ')) return true
    const w = i.word.toLowerCase(), sg = (i.suggestions[0] ?? '').toLowerCase()
    if (sg.length >= 4 && (FREQ.get(sg) ?? 0) >= 1000 && strictDist(w, sg) <= 0.85) return true // Монгл→Монгол: давтагдсан ч алдаа
    if (issues.some((o) => o.type === 'spelling' && sameName(w, o.word.toLowerCase()))) return true // Баянхангор(алдаа) → Баянхангорт ч алдаа
    return !caps.some(([at, c]) => at !== i.start && sameName(w, c))
  })
}

// Латинаар бичсэн монгол текстийг кирилл болгоно: toCyrillic('sain baina uu') → 'сайн байна уу'
// Англи үг, нэр, товчлол хэвээр үлдэнэ. Хөрвүүлэх үг олдохгүй бол текстийг өөрчлөхгүй
// opts.auto: true бол текстийн ихэнх нь латин монгол биш үед (англи текст) хөндөхгүй.
// opts.details: true бол { text, words: [{ start, end, word, to, alternatives }] } буцаана
// Хатуу гийгүүлэгчээр төгссөн эр үг -ын, -ыг авна: алмазын, банкуудын (алмазийн биш)
const genFix = (w) => {
  const m = /^(.*[аоуя][^эөүеёюий]*[бвдзлмнпрстфх])(ийн|ийг)(х|хаа|хан|хныг|хаас|хад)?$/i.exec(w)
  const g = /^(.{2,})(ийн|ийг)$/i.exec(w), low = w.toLowerCase(), f = (x) => FREQ.get(x) ?? 0
  if (g && f(low) < 10 && f(g[1].toLowerCase() + (g[2] === 'ийн' ? 'ын' : 'ыг')) >= 10) return g[1] + (g[2] === 'ийн' ? 'ын' : 'ыг') // мастерын
  if (/^.{2,}[бвгзклмнпрстхдфцчш]ууд(ийн|ийг)$/i.test(w)) return w.replace(/ий(?=[нг]$)/, 'ы')
  if (!m || f(low) >= 10) return w
  const st = m[1].toLowerCase(), k = (x) => (FREQ.get(x) ?? 0) + (spell(x) || spell(up1(x)) ? 1 : 0)
  return k(st) > 0 && !k(st + 'ь') && k(st) >= k(st + 'и') ? m[1] + (m[2] === 'ийн' ? 'ын' : 'ыг') + (m[3] ?? '') : w
}
export function toCyrillic(text, opts = {}) {
  text = String(text).replace(/\u00AD/g, '')
  const conv = check(text, [], { latin: opts.auto ? 'auto' : 'force' })
    .filter((i) => i.type === 'latin' && i.message.startsWith('Латинаар') && i.suggestions[0])
    .map((i) => ({ ...i, suggestions: [genFix(i.suggestions[0]).replace(/(?<![А-Яа-яӨөҮүЁё-])[а-яөүё]{6,}/g, (w) => (_ms.NAME_WORD.test(w) && !spell(w) ? up1(w) : w)), ...i.suggestions.slice(1)] })) // bolorsaihan → Болорсайхан
  let out = text
  for (const i of [...conv].sort((a, b) => b.start - a.start)) out = out.slice(0, i.start) + i.suggestions[0] + out.slice(i.end)
  if (!opts.details) return out
  return { text: out, words: conv.map((i) => ({ start: i.start, end: i.end, word: i.word, to: i.suggestions[0], alternatives: i.suggestions.slice(1) })) }
}

export { suggest, spell, wdist }

// Монгол бичиг ↔ кирилл. Буцаах чиглэлд үгийн давтамжаар зөв хэлбэрийг сонгоно (газрын/газарын)
import { toMongolScript as _toMS, fromMongolScript as _fromMS, _hyphNames, LOANS, LOAN_NAMES, _internal as _ms } from './mongol-bichig.js'
// Өгүүлбэрийн эхэнд ч нэрийг (Дональд, Мадуро) нэрээр нь буулгана
export function toMongolScript(text, opts = {}) { return _toMS(fixLook(String(text)), { isName: (w) => loadCaps().has(w) && !spell(w), ...opts }) }
// Хүн, газрын нэрийг толь (Hunspell) дээр том үсгээр байвал том үсгээр бичнэ: улаанбаатар → Улаанбаатар
const CASE_END = /^(.{4,}?)(ын|ийн|ы|ий|ыг|ийг|т|д|ад|эд|од|өд|аас|ээс|оос|өөс|аар|ээр|оор|өөр|тай|тэй|той)$/
const capName = (w) => {
  if (w.length < 2 || w !== w.toLowerCase() || spell(w)) return w
  const up = w[0].toUpperCase() + w.slice(1)
  if (spell(up)) return up
  const st = w.match(CASE_END)?.[1] // америкаас → Америкаас
  return st && !spell(st) && spell(st[0].toUpperCase() + st.slice(1)) ? up : w
}
// Толинд байхгүй тул таамгаар буцаасан үгийг засна: ᠱᠤᠷᠭᠤᠭᠤᠯᠬᠤ → шургуулах (шургуулх биш).
// Ойролцоо хувилбаруудаас зөв бичгийн толинд байгаа, монгол бичгээр яг ижил бичигддэгийг л авна.
const msFixCache = new Map()
const okWord = (w) => spell(w) || spell(w[0].toUpperCase() + w.slice(1))
function msVowelEdits(w) {
  const back = /[аоуяёы]/.test(w), out = [], V = 'аэиоөуүыйяеёюь'
  const ins = back ? 'аоуи' : 'эөүи', swap = { у: 'о', о: 'у', ү: 'ө', ө: 'ү', и: 'ь', ь: 'и', э: 'и' }
  for (let i = 1; i < w.length; i++) {
    const c = w[i], pv = w[i - 1], nx = w[i + 1] ?? ''
    if (!V.includes(c) && !V.includes(pv)) for (const v of ins) out.push(w.slice(0, i) + v + w.slice(i))
    if (/[аэоөуү]/.test(c)) {
      if (pv !== c && nx !== c) { out.push(w.slice(0, i) + c + w.slice(i)); out.push(w.slice(0, i) + w.slice(i + 1)) }
      if (nx === c) out.push(w.slice(0, i) + w.slice(i + 1))
    }
    if (c === 'и' && nx !== 'й') { out.push(w.slice(0, i + 1) + 'й' + w.slice(i + 1)); out.push(w.slice(0, i) + w.slice(i + 1)) }
    if (swap[c] && pv !== c && nx !== c) out.push(w.slice(0, i) + swap[c] + w.slice(i + 1))
  }
  const g = w.match(/^(.+)(ийн|ын|ийг|ыг)(хаа|хээ)?$/)
  if (g) out.push(g[1] + { ийн: 'ын', ын: 'ийн', ийг: 'ыг', ыг: 'ийг' }[g[2]] + (g[3] ?? ''))
  const c0 = w[0]
  if (/[аэоөуү]/.test(c0) && w[1] !== c0) out.push(c0 + w)
  return out
}
// Үгийн сангаас гийгүүлэгчийн араг ясаар нь хайж, монгол бичгээр яг ижил бичигддэгийг олно: ᠴᠣᠴᠢᠷᠳᠠᠭᠤᠯᠠᠨ → цочирдуулан
const MS_SK = {}
for (const g of ['тд', 'чцжз', 'сшщ', 'бвп', 'м', 'л', 'р', 'ф']) for (const x of g) MS_SK[x] = g[0]
const msSkel = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { const c = MS_SK[s[i]]; if (c) o += c } return o }
// Эхний үсэг: эгшиг/й V, бусад гийгүүлэгч нь араг ясанд байгаа
const MS_H = { х: 'h', ᠬ: 'h', г: 'g', ᠭ: 'g', н: 'n', ᠨ: 'n', к: 'k', ᠻ: 'k', ᠺ: 'k' }
const msHead = (c) => MS_H[c] ?? (/[аэиоөуүеёюяйыᠠ-ᠧᠶ]/.test(c) ? 'V' : '')
let MS_IDX = null, msJob = null
const msSpelled = new Map()
const loadCaps = () => CAPS ??= new Set(readData('caps').split(/\r?\n/).filter(Boolean))
function* msIndex() {
  const ix = new Map()
  let n = 0
  loadCaps()
  // Толинд байхгүй ч хэвлэлд түгээмэл нэрийг (Дональд, Сантос) хамруулна
  for (const w of [...FREQ.keys(), ...[...CAPS].filter((x) => /^[а-яөүё]{3,}$/.test(x) && !FREQ.has(x))]) {
    if (++n % 4000 === 0) yield
    if (w.length < 3) continue
    const k = msHead(w[0]) + msSkel(w), v = ix.get(k)
    ix.set(k, v ? v + ' ' + w : w)
  }
  MS_IDX = ix
}
// Сервер ажиллаж эхлээд завсраараа бэлдэнэ: үлдсэн ажил дуусвал true
export function warmMongol(steps = 1) {
  if (!_ms.warmUp(steps)) return false
  while (!MS_IDX && steps-- > 0) (msJob ??= msIndex()).next()
  return !!MS_IDX
}
function msLookup(piece) {
  if (!MS_IDX) warmMongol(Infinity)
  const k = _ms.mkey(piece)
  const sk = msHead(k[0]) + msSkel(_ms.skel(k.replace(/\u202F[ᠠᠡ]ᠴ[ᠠᠡ]/g, 'ᠰ').replace(/\u202Fᠪ([ᠠᠡ])ᠷ/g, 'ᠷ').replace(/\u202Fᠪ[ᠠᠡ]ᠨ/g, '')))
  let m = msSpelled.get(sk)
  if (!m) {
    if (msSpelled.size > 3000) msSpelled.clear()
    msSpelled.set(sk, m = new Map())
    for (const w of MS_IDX.get(sk)?.split(' ') ?? []) for (const x of new Set([_toMS(w), ...(CAPS.has(w) ? [_toMS('а ' + w[0].toUpperCase() + w.slice(1)).split(' ')[1] ?? ''] : [])].map(_ms.mkey))) m.set(x, [...(m.get(x) ?? []), w])
  }
  return (m.get(k) ?? []).filter((w) => okWord(w) || CAPS.has(w)).sort((a, b) => okWord(b) - okWord(a) || (FREQ.get(b) ?? 0) - (FREQ.get(a) ?? 0))
}
function msRepair(piece, to, rule) {
  if (to.length > MAX_WORD) return []
  const key = piece + '|' + to
  if (msFixCache.has(key)) return msFixCache.get(key)
  const k = _ms.mkey(piece), low = to.toLowerCase()
  // үсэг нь яг таарсан таамгийг (Мохаммед) ᠣ/ᠤ зөрүүтэй үгээр солихгүй
  const raw = _ms.bare(piece), strict = _ms.bare(_toMS(low)) === raw
  const same0 = (c) => { if (!okWord(c)) return false; const m = _toMS(c); return strict ? _ms.bare(m) === raw : _ms.mkey(m) === k }
  let same = same0
  // ᠵ: ж/з, ᠴ: ч/ц, ᠪ: в/б
  let bases = [low]
  for (let i = 0; i < low.length && bases.length < 16; i++) {
    const alt = { ж: 'з', ч: 'ц', в: 'б', б: i ? 'в' : null }[low[i]]
    if (alt) bases = bases.flatMap((b) => [b, b.slice(0, i) + alt + b.slice(i + 1)])
  }
  // дүрмээр гаргасан нөхцлийг (Паулын, Португалд) өөрчлөхгүй
  const tail = rule && low.match(/(?:ын|ийн|ыг|ийг|[дт]|[аэоө]{2}[срн]?|т[аэо]й)$/)?.[0]
  if (tail) same = (c) => c.endsWith(tail) && c.at(-tail.length - 1) === low.at(-tail.length - 1) && same0(c)
  let hit = bases.filter(same)
  if (!hit.length) {
    const one = bases.map(msVowelEdits)
    hit = [...new Set(one.flat())].filter(same)
    if (!hit.length && low.length <= 18) hit = [...new Set(one.slice(0, 4).flat().flatMap(msVowelEdits))].filter(same)
  }
  const exact = (c) => _ms.bare(_toMS(c)) === raw
  const best = [...new Set(hit)].sort((a, b) => exact(b) - exact(a) || (FREQ.get(b) ?? 0) - (FREQ.get(a) ?? 0) || wdist(low, a) - wdist(low, b)).slice(0, 4)
  if (msFixCache.size > 20000) msFixCache.clear()
  msFixCache.set(key, best)
  return best
}
// Монгол бичгээр яг ижил бичигддэг үгсийг (ᠣᠳᠣ: од/одоо) хөрш үгсээр нь сонгоно
const PG_S = 1, PG_SX = 2
const MS_FIXED = new Set('амыг ярианд тарианд шуудайны шороонд руу рүү луу лүү руугаа рүүгээ луугаа лүүгээ уу үү юу юү вэ бэ буй бий даа дээ доо дөө шүү ч дараа дарга өөрийгөө сарын'.split(' '))
// ᠤᠷᠤᠯᠳᠤᠬᠤ (уралдах), ᠣᠷᠤᠯᠳᠤᠬᠤ (оролдох): адил дүрстэй ч код нь ялгаатай бол яг таарах үгийг авна
const msExCache = new Map()
function msExactWord(to, piece, alts) {
  const key = to + ' ' + piece
  let x = msExCache.get(key)
  if (x !== undefined) return x
  const same = (w) => _toMS(w) === piece
  x = null
  if (!same(to)) {
    const c = [...new Set([...alts, ...msLookup(piece)])].filter((w) => w !== to && /^[а-яөү]{3,}$/.test(w) && ((FREQ.get(w) ?? 0) >= Math.max(2, (FREQ.get(to) ?? 0) * 0.02) || /гүй$/.test(w)) && spell(w) && !/^(гариг|төвш)/.test(w) && same(w))
    x = c.sort((a, b) => (FREQ.get(b) ?? 0) - (FREQ.get(a) ?? 0))[0] ?? null
  }
  if (msExCache.size > 50000) msExCache.clear()
  msExCache.set(key, x)
  return x
}
function msExact(r) {
  let at = 0, txt = ''
  r.words = r.words.map((w) => {
    const i = r.text.indexOf(w.to, at)
    if (i < 0) return w
    const low = w.to.toLowerCase(), x = /^[а-яөү]{3,}$/.test(low) && !MS_FIXED.has(low) ? msExactWord(low, w.word, (w.alternatives ?? []).map((a) => a.toLowerCase())) : null
    const to = x ? (w.to[0] !== low[0] ? up1(x) : x) : w.to
    txt += r.text.slice(at, i) + to
    at = i + w.to.length
    return x ? { ...w, to, source: 'rule', exact: true, alternatives: [w.to, ...(w.alternatives ?? []).filter((a) => a.toLowerCase() !== x)] } : w
  })
  r.text = txt + r.text.slice(at)
}
function msContext(r) {
  const low = r.words.map((w) => w.to.toLowerCase()), pos = []
  let at = 0
  for (const w of r.words) { const i = r.text.indexOf(w.to, at); if (i < 0) return; pos.push(i); at = i + w.to.length }
  const end = (k) => pos[k] + low[k].length, sw = []
  r.words.forEach((w, k) => {
    if (!w.alternatives?.length || w.exact || MS_FIXED.has(low[k]) || !/^[а-яөүё]+$/i.test(w.to)) return
    const key = _ms.mkey(w.word)
    const c = [low[k], ...new Set(w.alternatives.map((x) => x.toLowerCase()).filter((x) => x !== low[k] && /^[а-яөүё]+$/.test(x) && !/^(гариг|төвш)/.test(x) && (FREQ.get(x) ?? 0) >= 20 && spell(x) && _ms.mkey(_toMS(x)) === key))].slice(0, 5)
    if (_toMS(low[k]) === w.word) for (let i = c.length - 1; i > 0; i--) if (_toMS(c[i]) !== w.word) c.splice(i, 1) // яг таарсан үгийг кодоор зөрөх үгээр солихгүй
    if (c.length < 2) return
    const p = k ? gapMark(r.text.slice(end(k - 1), pos[k]), '<s>', low[k - 1]) : '<s>'
    const n = k + 1 < low.length ? gapMark(r.text.slice(end(k), pos[k + 1]), '</s>', low[k + 1]) : /^\s*[.!?\n]/.test(r.text.slice(end(k))) ? '</s>' : '?'
    if (/^(<s>|,)$/.test(p) && /^(<\/s>|,|\?)$/.test(n)) return
    const b = gramPick(c, p, n, PG_S, PG_SX)
    if (b) sw.push([k, c[b]])
  })
  for (const [k, x] of sw.reverse()) {
    const w = r.words[k], to = w.to[0] !== w.to[0].toLowerCase() ? x[0].toUpperCase() + x.slice(1) : x
    r.text = r.text.slice(0, pos[k]) + to + r.text.slice(end(k))
    r.words[k] = { ...w, to, source: 'rule', alternatives: [w.to, ...w.alternatives.filter((a) => a.toLowerCase() !== x)] }
  }
}
// Зураастай нэр монгол бичигт зайтай бичигдэнэ: ᠨᠢᠦ ᠶᠣᠷᠺ → Нью-Йорк. Энгийн хоёр үг байж болохыг (дархан уул) орхино
let MS_HYPH = null
const msHyph = () => MS_HYPH ??= new Map([...new Set(HYPH.values())]
  .filter((n) => !n.toLowerCase().split('-').every((x) => (FREQ.get(x) ?? 0) >= 30 && spell(x)))
  .flatMap((n) => [_toMS, toMongolScript].map((f) => [n.split('-').map((x) => _ms.mkey(f(x))).join(' '), n.split('-')])))
function msHyphens(r) {
  const H = msHyph(), W = r.words
  let at = 0
  const pos = W.map((w) => { const i = r.text.indexOf(w.to, at); if (i >= 0) at = i + w.to.length; return i })
  for (let k = W.length - 2; k >= 0; k--) for (const n of [3, 2]) {
    if (k + n > W.length) continue
    const g = W.slice(k, k + n), [last, ...suf] = g[n - 1].word.split('\u202F')
    const name = H.get([...g.slice(0, -1).map((w) => _ms.mkey(w.word)), _ms.mkey(last)].join(' '))
    if (!name || g.some((w, i) => pos[k + i] < 0 || (i && r.text.slice(pos[k + i - 1] + g[i - 1].to.length, pos[k + i]) !== ' '))) continue
    const tail = g[n - 1].to, end = name[n - 1]
    if (suf.length && !tail.toLowerCase().startsWith(end.toLowerCase())) continue
    const to = [...name.slice(0, -1), end + (suf.length ? tail.slice(end.length) : '')]
    r.text = r.text.slice(0, pos[k]) + to.join('-') + r.text.slice(pos[k + n - 1] + tail.length)
    to.forEach((x, i) => { W[k + i] = { ...g[i], to: x, source: 'dict' } })
    break
  }
}
let CAPS = null // data/caps.tsv (scripts/build-caps.py): том үсгээр бичдэг нэр
// Хэвлэлд хэрэглэгддэг ч толинд байхгүй хэлбэр (түвшин) толийн ховор хэлбэрээс (төвшин) түрүүлнэ
const MS_KNOWN = 0.1
export function fromMongolScript(text, opts = {}) {
  const r = _fromMS(text, { freq: (w) => (LOAN_ADDED.has(w) ? undefined : FREQ.get(w)) ?? (KNOWN.has(w) ? loadCaps().has(w) ? 1 : Math.max(1, KNOWN.get(w) * MS_KNOWN) : /гүй$/.test(w) && spell(w) ? 0.5 : 0), ...opts, details: true })
  if (opts.freq === undefined) {
    let at = 0, txt = ''
    r.words = r.words.map((w) => {
      const i = r.text.indexOf(w.to, at)
      if (i < 0) return w
      let to = w.to, res = w
      if (/^бэлэгд[эл]/i.test(to)) { to = to.replace(/^(б)элэгд/i, '$1элгэд'); res = { ...w, to } } // бэлгэдэл: адил бичлэгтэй ч арав дахин түгээмэл
      if (/^(guess|rule)$/.test(w.source) && /^[а-яөүё]{3,}$/i.test(to) && !/^гараг/i.test(to) && !FREQ.has(to.toLowerCase()) && !KNOWN.has(to.toLowerCase())) {
        const known = okWord(to.toLowerCase())
        let c = msLookup(w.word).slice(0, 4)
        if (known && !(FREQ.get(c[0]) >= 3)) c = [] // толинд байгаа ч текстэд гардаггүй бол хэрэглэдэг хэлбэрийг нь сонгоно
        else if (!c.length) c = msRepair(w.word, to, w.source === 'rule')
        if (c.length) { to = to[0] !== to[0].toLowerCase() ? c[0][0].toUpperCase() + c[0].slice(1) : c[0]; res = { ...w, to, source: 'rule', alternatives: c.slice(1) } }
      }
      txt += r.text.slice(at, i) + to
      at = i + w.to.length
      return res
    })
    r.text = txt + r.text.slice(at)
    msExact(r)
    msContext(r)
    msHyphens(r)
  }
  loadCaps()
  r.text = _hyphNames(r.text.replace(/[А-ЯЁӨҮа-яёөү]+/g, capName)) // зай → зураас: үсгийн байрлал хэвээр
  r.words = r.words.map((w) => ({ ...w, to: capName(w.to) }))
  _ms.capResult(r, CAPS)
  return opts.details ? r : r.text
}
