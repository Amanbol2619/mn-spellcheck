// Hunspell (WASM) + монгол хэлний алдааны онцлогт тохирсон санал эрэмбэлэлт
import { loadHunspell } from './vendor/hunspell.mjs'
import dict from 'dictionary-mn'
import fs from 'node:fs'
import zlib from 'node:zlib'

// Өгөгдлийн файл: npm багцад brotli-гоор шахсан (.br), репод .tsv хэлбэрээр ч бий
function readData(file) {
  const br = new URL(file + '.br', import.meta.url)
  if (fs.existsSync(br)) return zlib.brotliDecompressSync(fs.readFileSync(br)).toString('utf8')
  const raw = new URL(file, import.meta.url)
  return fs.existsSync(raw) ? fs.readFileSync(raw, 'utf8') : ''
}

// Монгол Википедиагаас тоолсон үгийн давтамж
function loadTsv(file) {
  const m = new Map()
  for (const l of readData(file).split('\n')) {
    const t = l.indexOf('\t')
    if (t > 0) m.set(l.slice(0, t), +l.slice(t + 1))
  }
  return m
}
// Толинд байгаа үгсийн давтамж (санал эрэмбэлэхэд)
const FREQ = loadTsv('./data/freq.tsv')
// Толинд байхгүй ч Википедиад 15+ удаа гарсан үгс (нэр, толинд орж амжаагүй хэлбэр)
const KNOWN = loadTsv('./data/known.tsv')
// Вэб бичвэрт давтагддаг ч илт алдаатай хэлбэр: зөв гэж үзэхгүй
const KNOWN_TYPO = new Set('хуулинд хуулиндаа монго жижи аши лоик болс оронг хиех мүн тизм дасин бариж орчон ангила думд ацил цахи мапай байгуула өзгөн хүчинг шинжлэ боломтой хүмүү хүртэ тамирчи болтон машсн шинэн зура үнэнг оролсон сэдэ нейт үнб абшиг номтын шинжэлгээ нунц бареа тависан боаж тоонын тэнцээний мүнь бүртэгдсэн яридаг зөвлөлгөө зөвлөлгөөн дэвсэрт хэрэгслэл тоглолтон тэргүүнэй сургуулии номон явдлы соронзын таниж дууриан үргэлжүүлэн үргэлжүүлж экспор чөлгөөний чөлгөөг тэдээс цугуулж тэлэ эрдэмтийн тэйдээ одвогийн хийнд тухн суугчын нуудыг шөвгөрө үлэй хойхно хуулии өргөжинө заса өнөөдө клу баатууд нэвтр хувии нилээд нилээн шижээ'.split(' '))
const FREQ_W = +(process.env.FREQ_W ?? 0.15)

// Бодит үгтэй давхцсан алдаа (хол→хоол, бух→бүх): вэб текстийн хөрш үгийн тоогоор шийднэ
// data/context.tsv: P a b (a-г b гэж андуурч бичдэг), U w n, L өмнөх w n, R w дараах n
const PAIRS = new Map(), CTX = new Map()
{
  for (const l of readData('./data/context.tsv').split('\n')) {
    const f = l.split('\t')
    if (f[0] === 'P') { if (!PAIRS.has(f[1])) PAIRS.set(f[1], []); PAIRS.get(f[1]).push(f[2]) }
    else if (f[0] === 'U') CTX.set('U ' + f[1], +f[2])
    else if (f.length === 4) CTX.set(f[0] + ' ' + f[1] + ' ' + f[2], +f[3])
  }
}
// data/latctx.tsv: латинаар ижил бичигддэг үгсийн (дуу/дүү, зуун/зүүн) хөрш үгийн тоо (мэдээ + Википедиа)
const LATCTX = new Map()
{
  for (const l of readData('./data/latctx.tsv').split('\n')) {
    const f = l.split('\t')
    if (f[0] === 'U') LATCTX.set('U ' + f[1], +f[2])
    else if (f.length === 4) LATCTX.set(f[0] + ' ' + f[1] + ' ' + f[2], +f[3])
  }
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
  for (const l of readData('./data/gram.tsv').split('\n')) {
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
// Зөв үг ч өгүүлбэртээ таарахгүй бол (ирч байна → орч байсан, хүүн амь → хүн амь) ердийн алдааны хувилбараас сонгоно.
// Төрөл бүрд босго өөр: давхар эгшиг, ь, -ж/-ч, о/ө у/ү, дутуу гийгүүлэгч
const GRAM_OWN = 1.5
const GRAM_T = { v: 3.5, ь: 1.8, ж: 0.7, ө: 1.5, д: 6, г: 5, т: 7, н: 7, э: 5 }
// Өөрөө түгээмэл хэрэглэгддэг, хөршөөр нь ялгахад найдваргүй үгс
const GRAM_SKIP = new Set('дог дэрээ өвдөг ганддаг тис эдний арын эргийн чана уйг түүнийх гоол гоолын гоолоор ханы хан ханд хааны зуны боол боолын харь завь хун хуны торийн тор онго зуун уг чин ач ачийн инж тууль хөвч аж бай болон зааг урж барьсан зав тал тооны уул ор орд хуур бус нуур эс цоор шав бурхад өрөө дур зан тул эр даль сум хон бах дэд га угийн үнсэн үнс эхийг овор үлдэх заах нугас ажаа эх эд ур урд бараг барааг тарж тулалдан тээн хол цоог гүйцээд амаар үгээс барьжээ төрж барж оноо зуу багтаах үүсэн'.split(' '))
const VSWAP = { э: 'и', и: 'э', у: 'о', о: 'у', ү: 'ө', ө: 'ү' } // эрсэн → ирсэн, унд → онд, түр → төр
const gramAltCache = new Map()
function gramAlts(w) {
  let o = gramAltCache.get(w)
  if (o) return o
  o = new Map()
  const add = (x, k) => { if (x !== w && !o.has(x) && (FREQ.get(x) ?? 0) >= 20 && spell(x)) o.set(x, k) }
  for (let i = 1; i < w.length; i++) {
    if ('аэоөуү'.includes(w[i])) {
      if (w[i + 1] === w[i]) i + 2 < w.length && add( // төгсгөлийн -аа/-оо нь өөрт хамаатах зөв хэлбэр (бодлогоо)
        w.slice(0, i) + w.slice(i + 1), 'v')
      else if (w[i - 1] !== w[i]) add(w.slice(0, i) + w[i] + w.slice(i), 'v')
    }
    if (w[i] === 'ь') add(w.slice(0, i) + w.slice(i + 1), 'ь')
    else if (!'аэиоөуүыйьеёюя'.includes(w[i])) add(w.slice(0, i + 1) + 'ь' + w.slice(i + 1), 'ь')
  }
  if (/[жч]$/.test(w)) add(w.slice(0, -1) + (w.endsWith('ж') ? 'ч' : 'ж'), 'ж')
  if (/[оу]/.test(w)) for (const x of [w.replace(/о/g, 'ө').replace(/у/g, 'ү'), w.replace(/у/g, 'ү'), w.replace(/о/g, 'ө')]) add(x, 'ө')
  if (w.length >= 3) for (const x of consonantSwaps(w)) add(x, /[дт]$/.test(w) && x.slice(0, -1) === w.slice(0, -1) ? 'т' : 'г') // -д/-т төгсгөл хоёулаа зөв нөхцөл
  if (w.length >= 3) for (let i = 0; i < w.length; i++) if (VSWAP[w[i]] && w[i + 1] !== w[i] && w[i - 1] !== w[i]) for (const c of VSWAP[w[i]]) add(w.slice(0, i) + c + w.slice(i + 1), 'э')
  if (w.length >= 2) for (let i = 0; i <= w.length; i++) for (const c of 'бвгджзлмнрстхцчшй') {
    const x = w.slice(0, i) + c + w.slice(i)
    if (c === 'с' && /[^с]с[аэоө]н$/.test(x) && /[аэоө]н$/.test(w)) continue // аван, байгуулагдан: зөв нөхцөл
    add(x, i && w.length > 2 ? 'д' : 'н') // ас → нас, од → онд
  }
  if (gramAltCache.size > 20000) gramAltCache.clear()
  gramAltCache.set(w, o)
  return o
}
function gramAlt(w, p, n) {
  if (GRAM_SKIP.has(w) || (p[0] === '<' && (n[0] === '<' || n === '?'))) return null
  const own = gramScore(p, w, n), fw = Math.log((FREQ.get(w) ?? 0) + 1)
  let best = null, bs = 0
  const common = (FREQ.get(w) ?? 0) >= 500 ? GRAM_OWN : 0
  for (const [x, k] of gramAlts(w)) {
    const g = gramScore(p, x, n) - own
    if (g <= 0) continue
    const z = g + 0.8 * (Math.log(FREQ.get(x) + 1) - fw) - GRAM_T[k] - (k === 'ж' ? 0 : common)
    if (z > bs) { bs = z; best = x }
  }
  return best
}
// Хоёр үгийн хоорондох тэмдэгтээс хөршийн ангийг гаргана: тоо, таслал, өгүүлбэрийн зааг
const gapMark = (g, side, w) => (/\d/.test(g) ? '0' : g.includes(',') ? ',' : /[;:()"«»“”.!?\n]/.test(g) ? side : w)
// Хөрвүүлэлтийн хоёрдмол үг (narii n → нарийн/нарын, ᠬᠤᠮᠤᠨ): эхнийхээс хөрш үгтэйгээ илт дээр таарах хувилбарын дугаар
const PG_A = 0.7
function gramPick(cands, p, n, min, minX = PG_X) {
  const sc = cands.map((c) => { const w = c.toLowerCase(); return gramScore(p, w, n) + PG_A * Math.log((FREQ.get(w) ?? 0) + 1) })
  let b = 0
  for (let j = 1; j < sc.length; j++) if (sc[j] > sc[b]) b = j
  // загварт өөрийн ангитай биш (зөвхөн төгсгөлөөр нь мэддэг) үгэнд илүү итгэлтэй байх шаардлагатай: байр түрээс (төрөөс биш)
  const own = (c) => { const w = c.toLowerCase(); return gramClass(w) === w }
  return b && sc[b] - sc[0] >= (own(cands[0]) && own(cands[b]) ? min : minX) ? b : 0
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
  const alts = CTX_SKIP.has(w) ? null : PAIRS.get(w)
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
    if (o.e >= CTX_E && o.s >= own.s + Math.log(t) && o.s > bestS) { best = b; bestS = o.s }
  }
  return best
}

const factory = await loadHunspell()
const aff = factory.mountBuffer(dict.aff, 'mn.aff')
const dic = factory.mountBuffer(dict.dic, 'mn.dic')
// Толины зураастай оноосон нэр: Баян-Өлгий, Замын-Үүд (Hunspell хэсэг тус бүрээр нь шалгадаг тул жижиг үсгийг ялгадаггүй)
const HYPH = new Map()
for (const l of dict.dic.toString('utf8').split('\n')) {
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
const hs = factory.create(aff, dic)

const ALPHABET = 'абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя'
const VOWELS = new Set('аэиоөуүеёюяы')

// Ихэвчлэн андуурдаг хос (орос гараар бичих, дуудлагаас)
const CONFUSE_PAIRS = ['оө', 'уү', 'её', 'иы', 'ий', 'йы', 'ьъ', 'эе', 'шщ', 'кх', 'дт', 'жч']
const confuse = new Set()
for (const [a, b] of CONFUSE_PAIRS) { confuse.add(a + b); confuse.add(b + a) }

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
const EXTRA = new Set(['онынх', 'ванна', 'гуаглах', 'гуаглав', 'гуаглаж', 'гуаглана', 'мот', 'лээ', 'үүдээсээ', 'үүдийнхээ', 'луусын', 'туулаас', 'байхав', 'корона', 'сүмо', 'гр', 'хүүхэддээ', 'тэрэн', 'руу', 'рүү', 'интернэт', 'вэбсайт', 'имэйл', 'фэйсбүүк', 'ютуб',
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
const LOAN_NEW = [...LOAN].filter((w) => w.length >= 5 && !FREQ.has(w))
for (const w of LOAN_NEW) FREQ.set(w, 20)
const LOAN_SUF = /^(?:(?:ууд|үүд)?(?:ын|ийн|ы|ий|ыг|ийг|д|т|ад|эд|од|(?:аа|ээ|оо)[ср]?|т[аэо]й|тайгаа|тэйгээ|тойгоо|руу|рүү|луу|лүү|гүй|(?:ын|ийн)х(?:аа|ээ|оо)?|ы?гаа|ий?гээ|ыгоо|(?:аа[ср]аа|ээ[ср]ээ|оо[ср]оо)|[дт](?:аа|ээ|оо)|чин|чид|дах|дэх)?|ууд|үүд)$/
const LOAN_SUF_V = /^(?:г?(?:ийн|ын)|н[ыи]й?|йн|йг|г|д|т[аэо]й|[аэо]?[ср]|г?(?:аа|ээ|оо)[ср]?|руу|рүү|нууд|нүүд|гүй|д(?:аа|ээ|оо)|(?:нууд|нүүд)(?:ын|ийн|ыг|ийг|тай|тэй|аас|ээс))$/
function loanWord(lw) {
  for (let i = Math.min(lw.length, 14); i >= 2; i--) {
    const st = lw.slice(0, i)
    if (!LOAN.has(st)) continue
    const suf = lw.slice(i), v = st.match(/[аэиоөуүяёеюы]/g)?.at(-1) ?? 'а'
    if (!suf) return true
    // Нөхцөлийн эгшиг: сүүлийн эгшгээр; и-ээр төгсвөл өмнөх эгшиг ч шийднэ (логистикоос, сервисээс), у бол хоёулаа (клубаас, вирусээс)
    const mid = v === 'и' || v === 'у'
    const ok = { а: /[аяы]/.test(v) || (mid && /[аяу]/.test(st)), о: /[оё]/.test(v) || (mid && /[оё]/.test(st)), э: /[эеүюиу]/.test(v) }
    const c = /[аэо]/.exec(suf)?.[0]
    if (c ? !ok[c] : /[уы]/.test(suf) ? !(ok.а || ok.о) : /үү/.test(suf) && !ok.э) continue
    if ((/[аэиоөуүяёеюый]$/.test(st) ? LOAN_SUF_V : LOAN_SUF).test(suf)) return true
  }
  return false
}
// Эгшиг нь зохицоогүй нөхцөл: диабетаас → диабетээс, баскетболаас → баскетболоос
function loanFix(lw) {
  if (loanWord(lw)) return null
  for (let i = Math.min(lw.length - 1, 14); i >= 3; i--) {
    if (!LOAN.has(lw.slice(0, i))) continue
    for (const c of 'аоэ') {
      const suf = lw.slice(i).replace(/[аоөэ]/g, c).replace(/^(ы|и)(й?)(?=н)/, c === 'э' ? 'ий' : 'ы').replace(/^(ы|ий)г/, c === 'э' ? 'ийг' : 'ыг').replace(/уу/, c === 'э' ? 'үү' : 'уу').replace(/үү/, c === 'э' ? 'үү' : 'уу')
      if (loanWord(lw.slice(0, i) + suf)) return lw.slice(0, i) + suf
    }
  }
  return null
}
function extraWord(lw) {
  if (EXTRA.has(lw) || loanWord(lw)) return true
  // үндэс + дагавар: бүх хуваалтыг шалгана (авлига+аас, блог+чид)
  for (let i = 2; i < lw.length; i++) {
    // эгшгээр төгссөн үндэс дагавартай нийлнэ: авлига+аас → авлигаас
    if (!EXTRA.has(lw.slice(0, i)) && !('аэоө'.includes(lw[i]) && EXTRA.has(lw.slice(0, i + 1)))) continue
    const rest = lw.slice(i)
    if (EXTRA_SUFFIX.test(rest) || EXTRA_VERB.test(rest)) return true
  }
  return false
}

const spellCache = new Map()
const particleFor = (w) => !/[аоуяёы]/.test(w) ? (/[аэиоөуүыяеё][аэиоөуүый]$/.test(w) ? 'юү' : 'үү') : (/[аэиоөуүыяеё][аэиоөуүый]$/.test(w) ? 'юу' : 'уу')
function rawSpell(w) {
  let r = spellCache.get(w)
  if (r === undefined) {
    r = extraWord(w.toLowerCase()) || hs.spell(w)
    if (spellCache.size > 300000) spellCache.clear()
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
  for (let i = 0; i < w.length; i++) for (const p of confuse) if (p[0] === w[i]) pos.push([i, p[1]])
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
      for (const p of confuse) if (p[0] === R[0]) out.add(L + p[1] + R.slice(1))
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
const E_TAIL = 0.3, E_VOL = 0.5, CP_SHOW = 0.5
const poolCache = new Map() // үг → [[санал, оноо]]: хөрш үгээр дахин эрэмбэлэхэд
const CP_MAX = 2, CP_L = 0.1, CP_F = 0.2, CP_V = 0.3, CP_D = 0.3, CP_G = 0.2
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
  poolCache.set(lower, pool.filter(([w, s]) => s <= top[1] + CP_MAX && freqOf(w) >= 1).slice(0, 25))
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
// Дараагийн (эсвэл өмнөх) үгээр нь эргэлзээгүй алдаа: хэр бүл → гэр бүл, эх зүйн → эрх зүйн, яваг хэрэгтэй → явах хэрэгтэй
const NEXT_FIX = [[/^хэр$/, /^бүл/, () => 'гэр'], [/^эх$/, /^зүй(н|д|г|тэй|гээр|нхээ)?$/, () => 'эрх'], [/^бүг$/, /^(найрамдах|сайд)/, () => 'бүгд'],
  [/[аэоөуүи]г$/, /^(хэрэгтэй|хэрэггүй|ёстой|ёсгүй|боломжтой|боломжгүй|гэж|дуртай|дургүй|тусам|үед|шаардлагатай|талаар)$/, (w) => w.slice(0, -1) + 'х', (w, n) => n !== 'гэж' && n !== 'үед' && n !== 'талаар'],
  [/^байхаа$/, /^(юу|уу|юм|ч|бол|хүн|хүмүүс|хүний|газар|байх|шүү|даа|тул|учраас|гэж|гэсэн)$/, () => 'байгаа']]
const SPLIT_FIX = Object.assign(Object.create(null), { тиймээ: 'тийм ээ', юмаа: 'юм аа', одооч: 'одоо ч', чил: 'чи л' })
function nextFix(w, p, n) {
  for (const [a, b, f, ok] of NEXT_FIX) if (a.test(w) && b.test(n) && (!ok || ok(w, n))) {
    const x = f(w)
    if (x !== w && (FREQ.get(x) ?? 0) >= 100 && (FREQ.get(x) ?? 0) > (FREQ.get(w) ?? 0)) return x
  }
  if (SPLIT_FIX[w] && (w !== 'юмаа' || !n)) return SPLIT_FIX[w] // юмаа аваад явлаа: зөв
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
const suspectCache = new Map()
function suspicious(lower) {
  if (lower.length === 3 && !EXTRA.has(lower) && (FREQ.get(lower) ?? KNOWN.get(lower) ?? 0) <= 3) for (const v of consonantSwaps(lower)) if ((FREQ.get(v) ?? 0) >= CS_SHORT) return v // хэж → гэж
  if (lower.length < 4 || EXTRA.has(lower) || loanWord(lower)) return null
  if (/^(үүд(ээс|ий|нээс)|луус(ын|т|ыг|аар)|туул(аас|д|ын|ыг)|наад(ад|аас|ах)|хааргүй|хаараа?$|уусан(д|ы))/.test(lower)) return null // үүд, луус, Туул, наад: ховор ч зөв үг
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
  if (suspectCache.size > 50000) suspectCache.clear()
  suspectCache.set(lower, bestW)
  return bestW
}

// Зураасаар тусад нь бичигддэг тул давтамжид орсон дагаварууд: үг гэж тооцохгүй
const SUFFIX_WORDS = new Set(['ийн', 'ын', 'ны', 'ний', 'ыг', 'ийг', 'аас', 'ээс', 'оос', 'өөс', 'аар', 'ээр', 'оор',
  'өөр', 'тай', 'тэй', 'той', 'ууд', 'үүд', 'нд', 'ид', 'ад', 'эд', 'од', 'өд', 'аа', 'ээ', 'оо', 'өө', 'ийнх', 'ынх',
  'аад', 'ээд', 'оод', 'өөд', 'дугаар', 'дүгээр', 'дахь', 'дэх', 'ийнхээ', 'ынхаа', 'чид', 'ч',
  'анд', 'энд', 'онд', 'өнд', 'даа', 'дээ', 'доо', 'дөө', 'таа', 'тээ', 'тоо', 'төө'])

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
const TYPO_TOP = Object.assign(Object.create(null), { хуулинд: 'хуульд', хуулиндаа: 'хуульдаа', хоё: 'хоёр', мэдэгүй: 'мэдэхгүй', чадагүй: 'чадахгүй', жижи: 'жижиг', аши: 'ашиг', мүн: 'мөн', думд: 'дунд', шинжэлгээ: 'шинжилгээ', тоонын: 'тооны', номтын: 'номын', үргэлжүүлэн: 'үргэлжлүүлэн', эрдэмтийн: 'эрдэмтдийн', суугчын: 'суугчдын', хойхно: 'хойно', клу: 'клуб', баатууд: 'баатрууд', нилээд: 'нэлээд', экспор: 'экспорт', цахи: 'цахим', болс: 'болсон', соронзын: 'соронзон', хүмүү: 'хүмүүс', байга: 'байгаа', байла: 'байлаа', шигэ: 'шигээ', байаа: 'байгаа', байса: 'байсан', аах: 'авах', ажи: 'ажил', чиь: 'чинь', уас: 'утас', маин: 'машин', өдө: 'өдөр', яъя: 'явъя', нада: 'надад', гада: 'гадаа', иэх: 'ирэх', хааа: 'хаана', тоуу: 'томуу', суж: 'сууж', суч: 'сурч' })
// Наалдуулж бичсэн сул үг: хотруу → хот руу, юубэ → юу вэ, байгаауу → байгаа юу, ээжнь → ээж нь, ямарч → ямар ч
const GLUED_FIX = Object.assign(Object.create(null), { ямарч: 'ямар ч', одооч: 'одоо ч', хэзээч: 'хэзээ ч', юмаа: 'юм аа', юмдаа: 'юм даа', юмшүү: 'юм шүү', сайнбайнауу: 'сайн байна уу', сайнбайнаа: 'сайн байна аа', баярлалаашүү: 'баярлалаа шүү' })
function gluedFix(w) {
  if (GLUED_FIX[w]) return GLUED_FIX[w]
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
function joinFix(a, b, hyphen) {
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
const NF = 0.1, FAR_MIN = 20, FAR_B = 0.5, FAR_AT = 0.1
function letterMask(w) {
  let a = 0, b = 0
  for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i) - 1072; if (c >= 0 && c < 32) a |= 1 << c; else b |= c === 113 ? 1 : c === 103 ? 2 : 4 }
  return [a, b]
}
const bits = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24 }
function editsWithin2(a, b) {
  const n = a.length, m = b.length
  let p2 = null, p1 = new Array(m + 1), cur
  for (let j = 0; j <= m; j++) p1[j] = j
  for (let i = 1; i <= n; i++) {
    cur = new Array(m + 1).fill(9); cur[0] = i
    let low = i
    for (let j = Math.max(1, i - 2); j <= Math.min(m, i + 2); j++) {
      let v = Math.min((p1[j] ?? 9) + 1, cur[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1)
      cur[j] = v
      if (v < low) low = v
    }
    if (low > 2) return false
    p2 = p1; p1 = cur
  }
  return p1[m] <= 2
}
// Хоёр үгийн үсгийн бүрэлдэхүүний зөрүү
function letterDiff(a, b) {
  const c = {}
  for (const x of a) c[x] = (c[x] ?? 0) + 1
  for (const x of b) c[x] = (c[x] ?? 0) - 1
  return Object.values(c).reduce((n, v) => n + Math.abs(v), 0)
}
const FAR_L = 0.9
function farWords(w) {
  if (!FAR) {
    FAR = new Map()
    for (const [x, f] of FREQ) {
      if (f < FAR_MIN || x.length < 5) continue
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
function suggest(word, fast = false) {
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
    for (const v of cheapEdits(lower)) for (const v2 of cheapEdits(v)) if (FREQ.has(v2)) add(v2)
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
  for (const c of tail) { const v = lower + c; if ((FREQ.get(v) ?? 0) >= 20) add(v, -E_TAIL) }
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
    const pen = [...cands.keys()].some((c) => (FREQ.get(c.toLowerCase()) ?? 0) >= 5) ? FAR_B : 0 // нэг алдаагаар тайлбарлагдах бол түүнийг түрүүлнэ
    for (const v of farWords(lower)) {
      if (cands.has(v) || (cap && FREQ.get(v) < 1000)) continue
      const swap = letterDiff(lower, v) <= 1 // үсэг байраа сольсон нь бичгийн алдааны тод шинж; харь үг, нэрийг өөр үг болгохгүй
      if (v[0] === lower[0] && wdist(lower, v) <= (swap ? 1.6 : cap ? 0.9 : FAR_L) && spell(v)) add(v, pen)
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
  r = pickSuggestions(cands, lower)
  const tt = TYPO_TOP[lower] && matchCase(word, TYPO_TOP[lower])
  if (tt) r = [tt, ...r.filter((x) => x !== tt)].slice(0, 4)
  if (suggestCache.size > 20000) suggestCache.clear()
  suggestCache.set(fast ? 'fast:' + word : word, r)
  return r
}

// Кирилл үгийн дунд орсон латин үсэг
const LATIN = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х' }
const CYR = /[А-Яа-яЁёӨөҮү]/

// ── Латинаар бичсэн монгол текст: sain baina uu → сайн байна уу ──
// Латин үсэг бүрийн боломжит кирилл хувилбарыг үүсгээд, бодит текстэд хамгийн түгээмэл үгийг сонгоно
const TR_RULES = [
  ['shch', ['щ']], ['kh', ['х']], ['ch', ['ч']], ['sh', ['ш']], ['ts', ['ц']], ['zh', ['ж']], ['tz', ['ц']],
  ['eyee', [['ье', 0.8], ['ъе', 0.5], ['еэ', 0.3]]], ['ayaa', [['ъя', 0.8], ['ья', 0.5], ['аяа', 0.8]]], ['yaa', ['яа', ['ъя', 0.8], ['ья', 0.4]]], ['oyoo', [['ъё', 0.8], ['оёо', 0.8]]],
  ['ya', ['я', 'яа', ['ъя', 0.9], ['иа', 0.3]]], ['yu', ['ю', 'юу', ['ү', 0.3]]], ['yo', ['ё', ['ъё', 0.9]]], ['ye', ['е', 'ыэ']], ['ia', ['я', 'иа']], ['iu', ['ю', 'иу']], ['io', ['ё']],
  ['ey', ['эй', ['эе', 0.5]]], ['oy', ['ой', ['оё', 0.5]]], ['ai', ['ай', ['аи', 0.4]]], ['ei', ['эй', ['эи', 0.4]]], ['oi', ['ой', 'өй']], ['ui', ['уй', 'үй', ['үи', 0.4]]], ['ii', ['ий', 'ы', 'ии', ['ъя', 0.4], ['ье', 0.4], ['ья', 0.4], ['эе', 0.4], ['ъё', 0.3]]], ['iyo', [['ъё', 0.6], ['ьё', 0.6]]], ['iya', [['ъя', 0.6], ['ья', 0.6]]], ['iye', [['ье', 0.6], ['ъе', 0.5]]], ['ie', [['ье', 0.5], ['эе', 0.5], ['ие', 0.5]]], ['yi', ['ый', 'ий']],
  ['a', ['а']], ['b', ['б']], ['v', ['в', ['ү', 0.5]]], ['w', ['в', ['ү', 0.5]]], ['g', ['г']], ['d', ['д']], ['e', ['э', 'е', ['ө', 0.3]]], ['z', ['з']], ['j', ['ж']],
  ['i', ['и', 'ы', 'й', ['ь', 0.9]]], ['y', ['й', 'ы', ['ү', 0.3], ['у', 0.2], ['я', 0.5]]], ['k', ['к', ['х', 0.5]]], ['l', ['л']], ['m', ['м']], ['n', ['н']], ['o', ['о', 'ө']],
  ['p', ['п']], ['r', ['р']], ['s', ['с']], ['t', ['т']], ['u', ['у', 'ү', ['ө', 0.5]]], ['f', ['ф']], ['h', ['х']], ['c', ['ц', 'ч', ['с', 0.5]]],
  ['x', ['х']], ['q', ['ө']], ['ö', ['ө']], ['ü', ['ү']], ["'", ['ь', 'ъ', '']],
]
// Үсэг үсгээр буулгах (толинд олдоогүй үгэнд): e/ö/ü-тэй, а/о-гүй үгэнд u→ү, o→ө
const LIT = [['kh', 'х'], ['ch', 'ч'], ['sh', 'ш'], ['ts', 'ц'], ['zh', 'ж'], ['ya', 'я'], ['yu', 'ю'], ['yo', 'ё'], ['ye', 'е'], ['ii', 'ий'], ['vv', 'үү'], ['ai', 'ай'], ['oi', 'ой'], ['ei', 'эй'], ['ui', 'уй'],
  ['a', 'а'], ['b', 'б'], ['v', 'в'], ['w', 'в'], ['g', 'г'], ['d', 'д'], ['e', 'э'], ['z', 'з'], ['j', 'ж'], ['i', 'и'], ['y', 'й'], ['k', 'к'], ['l', 'л'], ['m', 'м'],
  ['n', 'н'], ['o', 'о'], ['p', 'п'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['f', 'ф'], ['h', 'х'], ['c', 'ц'], ['x', 'х'], ['q', 'ө'], ['ö', 'ө'], ['ü', 'ү'], ["'", 'ь']]
function latLiteral(word) {
  const lw = word.toLowerCase()
  if (!/^[a-zöü']+$/.test(lw)) return null
  const front = /[eöü]/.test(lw) && !/[ao]/.test(lw)
  let out = '', i = 0
  const V = /[аэиоөуүыяеёюй]$/
  while (i < lw.length) {
    const [l, c] = LIT.find(([l]) => lw.startsWith(l, i))
    // zvgeer, togsbilgvvniig: эгшиггүй хоёр гийгүүлэгчийн дунд/төгсгөлд v нь ү
    const vowelV = c === 'в' && !V.test(out) && out && !/^[aeiouöüy]/.test(lw.slice(i + 1))
    out += vowelV ? 'ү' : front && c === 'у' ? 'ү' : front && c === 'о' ? 'ө' : c
    i += l.length
  }
  return word === word.toUpperCase() && word.length > 1 ? out.toUpperCase() : word[0] !== lw[0] ? out[0].toUpperCase() + out.slice(1) : out
}
const bone = (w) => w.toLowerCase().replace(/[аэиоөуүыйьъяеёю]/g, '')
// п, ф-тэй нэр томъёо монгол нөхцөлтэй бол монгол үг: programmuudiin, porshyengoor, grafikchid (paypal, coffee биш)
const LAT_TERM = /^(?!.*(?:[cqwx](?!h)|th|ph|ck|tion))[a-zöü]{4,}(?:uud|chid|gui|iin|iig|aas|oos|aar|oor|eer|ees|tai|tei|toi|taa|tee|aa)(?:iin|iig|aa|tai|aas|aar|iinhaa|haa|aaraa)?$/i
// Түгээмэл монгол товчлол латинаар (UIH → УИХ). Зөвхөн том үсгээр бичсэнийг; англи товчлолтой давхцахгүйг сонгосон
const LAT_ABBR = Object.assign(Object.create(null), { UIH: 'УИХ', ANU: 'АНУ', HHK: 'ХХК', KHHK: 'ХХК', TUHK: 'ТӨХК', TOHK: 'ТӨХК', ETT: 'ЭТТ', MUIS: 'МУИС', SHUTIS: 'ШУТИС', ShUTIS: 'ШУТИС',
  MUBIS: 'МУБИС', ANUS: 'АНУ', NUB: 'НҮБ', NVB: 'НҮБ', ZGH: 'ЗГХ', ZGKH: 'ЗГХ', MAN: 'МАН', MAH: 'МАН', HUN: 'ХҮН', DTsS: 'ДЦС', DTSS: 'ДЦС', MVT: 'МВТ', MUT: 'МҮТ', NDSh: 'НДШ', NDSH: 'НДШ',
  HAOAT: 'ХАОАТ', NUAT: 'НӨАТ', NOAT: 'НӨАТ', SUH: 'СӨХ', SOH: 'СӨХ', TBB: 'ТББ', ONOS: 'ОНОС', ShShGEG: 'ШШГЕГ', UBTZ: 'УБТЗ', MOAJ: 'МҮОНР', BSB: 'БСБ', EMT: 'ЭМТ', EMYa: 'ЭМЯ', EMYA: 'ЭМЯ',
  BShUYa: 'БШУЯ', BSHUYA: 'БШУЯ', ZTG: 'ЗТГ', TEZ: 'ТЭЗ', HUDS: 'ХҮДС', MHZ: 'МХЗ', AH: 'АХ', TsEG: 'ЦЕГ', TSEG: 'ЦЕГ', AAN: 'ААН', UB: 'УБ', GGBG: 'ГГБГ' })
delete LAT_ABBR.MOAJ; delete LAT_ABBR.AH
Object.assign(LAT_ABBR, { UOK: 'УОК', MUZG: 'МҮЗГ', OUHM: 'ОУХМ', TUZ: 'ТУЗ', NBA: 'NBA' })
// UIKh, UIKH, Uih → UIH: kh/h, ts, sh-ийг нэг хэлбэрт оруулж хайна (зөвхөн дор хаяж 2 том үсэгтэй)
const LAT_ABBR_N = new Map(Object.entries(LAT_ABBR).map(([k, v]) => [k.toUpperCase().replace(/KH/g, 'H'), v]))
const latAbbr = (w) => (/^[A-Z][A-Za-z]*[A-Z][A-Za-z]*$/.test(w) && w.length <= 7 ? LAT_ABBR_N.get(w.toUpperCase().replace(/KH/g, 'H')) ?? null : null)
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
      for (const c of cyrs) { const [ch, w] = Array.isArray(c) ? c : [c, 1]; rec(i + lat.length, acc + ch, wt * w * (ch === 'и' && /[аэоөуүи]$/.test(acc) ? 0.4 : 1)) }
    }
  }
  rec(0, '', 1)
  return out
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
    const fixW = (w) => { const h = w.replace(/^(о|су)б(ь)?ект/, '$1бъект'); if (h !== w) return h; const y = w.replace(/ь(?=[яё]$)/, 'ъ'); const st = w.slice(0, -2), q = (x) => FREQ.get(st + x) ?? 0; return y !== w && /[ауоя]/.test(st) && (FREQ.has(y) || KNOWN.has(y)) && Math.max(q('ах'), q('ох')) > q('их') ? y : w } // ярих → ярья зөв
    const c = [...translitCands(lw)].map(([w, f]) => [fixW(w), f]).map(([w, f]) => { const x = form(w); return [x, x && x !== w && !CHAT_ABBR[w] ? f * 0.2 : f] }).filter(([w]) => w).sort((a, b) => b[1] - a[1])
    const words = [...new Set(c.map(([w]) => w))]
    if (c.length) res = { words: words.slice(0, 3), freq: c[0][1] }
  }
  if (trCache.size > 50000) trCache.clear()
  trCache.set(lw, res)
  return res
}
// Object.create(null): 'constructor' зэрэг англи үг прототипийн шинжтэй давхцахгүй
const LAT_PART = Object.assign(Object.create(null), { l: 'л', n: 'нь', ch: 'ч', bn: 'байна', bna: 'байна', bnuu: 'байна уу', bnu: 'байна уу', bga: 'байгаа', ymu: 'юм уу', mini: 'минь', bainuu: 'байна уу', bainu: 'байна уу', zaa: 'за', chini: 'чинь', iin: 'ийн', iig: 'ийг', ym: 'юм', ni: 'нь', yuch: 'юу ч', bvl: 'бол', eniig: 'үүнийг', unig: 'үүнийг', gd: 'гээд',
  sh: 'шүү', shd: 'шүү дээ', shde: 'шүү дээ', shdee: 'шүү дээ', shvvde: 'шүү дээ', shvvdee: 'шүү дээ', bnshd: 'байна шүү дээ', bnshde: 'байна шүү дээ', bnashd: 'байна шүү дээ', bnashde: 'байна шүү дээ', bnashdee: 'байна шүү дээ',
  bizde: 'биз дээ', bizdee: 'биз дээ', bnda: 'байна даа', bndaa: 'байна даа', bnle: 'байна лээ', bnlee: 'байна лээ', ymda: 'юм даа', yumda: 'юм даа', ymaa: 'юм аа', ymbn: 'юм байна', ymbna: 'юм байна', yumbna: 'юм байна',
  gsn: 'гэсэн', surguuli: 'сургууль', surguulid: 'сургуульд', bai: 'бай', uruu: 'өрөө', iish: 'ийш', aih: 'айх', nai: 'най', hoi: 'хой', shii: 'ший', teg: 'тэг', zav: 'зав', tavin: 'тавин', obyekt: 'объект', hariyaalal: 'харьяалал', uglunii: 'өглөөний', olonteigoo: 'олонтойгоо', olontoigoo: 'олонтойгоо', tureeslene: 'түрээслэнэ', tureesleh: 'түрээслэх', tureeslej: 'түрээслэж', huvaari: 'хуваарь', edgereerei: 'эдгээрэй', unguiin: 'өнгийн', ungiin: 'өнгийн', utasdahaar: 'утасдахаар', avya: 'авъя', avyaa: 'авъя', mori: 'морь', bdg: 'байдаг', erul: 'эрүүл', hulslene: 'хөлслөнө', hulsluh: 'хөлслөх', hulslesen: 'хөлсөлсөн', ogooroi: 'өгөөрэй', hiiy: 'хийе', hiiye: 'хийе', untraastai: 'унтраастай', bolhoor: 'болохоор', bolhoos: 'болохоос', gsen: 'гэсэн', gj: 'гэж', gd: 'гээд', maani: 'маань', bsn: 'байсан', bsan: 'байсан', bj: 'байж', bgad: 'байгаад', bgaad: 'байгаад', bdag: 'байдаг', bh: 'байх', yahve: 'яах вэ', medku: 'мэдэхгүй', medkue: 'мэдэхгүй ээ', chdku: 'чадахгүй', uguye: 'өгье', uguyu: 'өгье', ogyo: 'өгье', bku: 'байхгүй', bhku: 'байхгүй', bhgu: 'байхгүй', bhgui: 'байхгүй', tgd: 'тэгээд', tgeed: 'тэгээд', nz: 'найз', koffe: 'кофе' })
// "10 min", "3 kg": тооны ард хэмжих нэгж
const LAT_UNIT = Object.assign(Object.create(null), { min: 'мин', sek: 'сек', kg: 'кг', gr: 'гр', km: 'км', sm: 'см', tug: 'төг', say: 'сая' })
// passwordoo → password-оо: латинаар үлдээх үгэнд залгасан нөхцөл
const TECH_SUF = /^([a-z]{4,}?)(iin|iig|aas|ees|oos|aar|eer|oor|aa|ee|oo|tai|tei|toi)$/
// Монгол чатад латинаар нь хольж бичдэг техникийн англи үг: хөрвүүлэхгүй, хэл тодорхойлоход тооцохгүй
const TECH_WORDS = new Set('paypal photoshop powerpoint pepsi shopify ford fedex flipkart pinterest playstation photopea podcast pinduoduo philips panasonic pfizer pandora prada fanta fila fifa flutter firefox figma premiere paint epson laptop desktop dropbox popup payoneer stripe support feedback performance freelance framework frontend perplexity copilot snapchat snapdragon deepseek pentium spacex dark light mode site page link file app web default deploy npm publish commit push email online offline login logout update server api bug code chat online wifi nike adidas puma apple huawei toyota lexus prius bmw kfc youtube zoom tiktok instagram insta telegram messenger gmail google facebook fb netflix spotify discord whatsapp viber twitter iphone android samsung windows excel word pdf usb wifi password account screenshot story post comment inbox profile bluetooth link lol omg brb btw idk wtf thx ty pls plz gg np ig dm'.split(' '))
const EN_WORDS = new Set('end data the and is are was were be been to of in on at for with a an i you he she it we they this that these those my your our their me him her us them not but so do does did go no yes ok okay hi hello thanks thank please what when where who why how all can will just get got like love good bad time day new one two from by as or if then than have has had about up out more some any only also very much here there now'.split(' '))
// Толины зураастай нэрийн латин түлхүүр: Улаан-Үд → ulaan-ud
const CYR2LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ө: 'o', ү: 'u' }
const latNorm = (s) => s.replace(/kh/g, 'h').replace(/zh/g, 'j').replace(/ye/g, 'e').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/y(?![aou])/g, 'i').replace(/ii/g, 'i')
let LAT_HYPH = null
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
const BUDGET_MS = 1500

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
function particleFix(pw, part, rest) {
  if (part === 'бэ' || part === 'вэ') {
    const want = /[мнв]$/.test(pw) ? 'бэ' : 'вэ'
    return want !== part ? want : null
  }
  if (part === 'юу') return null // "юу" нь бас асуух төлөөний үг
  // "уу" нь уух үйл үг ч байж болно (сүү уу), тиймээс зөвхөн асуултын тэмдэг эсвэл мөрийн төгсгөлийн өмнө
  // ирнэ уу, хийсэн уу, хийх уу: үйл үгийн ард "уу" нь уух биш, асуух сул үг
  const vq = part === 'уу' && pw.length > 3 && /(нэ|нө|сэн|сөн|дэг|дөг|[эөү]х|гүй)$/.test(pw)
  if (!vq && !(part === 'уу' ? /^[ \t]*\?/ : /^[ \t]*(\?|\r?\n|$)/).test(rest)) return null
  const h = harmony(pw)
  if (!h) return null
  const vv = /[аэиоөуүыяеё][аэиоөуүыйь]$/.test(pw)
  if (part === 'юү') return vv ? null : h === 'back' ? 'уу' : 'үү'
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
  const m = /^(.{2,})чи(х(аад|ээд|оод|өөд|сан|сэн|сон|сөн|лаа|лээ|лоо|лөө|на|нэ|но|нө|ъя|ье|вал|вэл|вол|вөл|ав|эв|ов|өв)|хаад|хээд|хоод|хөөд)$/.exec(w)
  return m && spell(m[1] + 'х') ? 50 : undefined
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
const REDUP = new Set(['дог', 'тус', 'өөр', 'сая', 'олон', 'янз', 'хэд', 'нэг', 'бага', 'аажим', 'удаа', 'дахин', 'улам', 'ойр', 'зарим', 'хэн', 'юу', 'ямар', 'аль', 'тэр', 'мянга', 'зуу', 'арав', 'хоёр', 'гурав', 'бөөн', 'хааяа', 'сайн', 'тийм', 'за', 'зүгээр', 'ээ', 'хаа', 'хэзээ', 'хаана', 'жижиг', 'том', 'өдөр', 'жил', 'хором', 'алхам', 'шат'])

// Хойт эгшигтэй гадаад нэрийн сүүлийн и: Путиныг, Путины (Путинийг ч хэрэглэгддэг)
// Монгол хүний нэр ихэвчлэн хоёр хэсгээс бүтнэ: Сэцэн+дорж, Марал+маа, Номин+эрдэнэ
const NAME_A = 'алтан|амар|анхбаяр|анх|ану|ариун|бадам|баяр|баасан|балдан|бат|билгүүн|билэг|болд|болор|булган|буян|бямба|ганбат|ган|гал|гантулга|гэрэл|даваа|дагва|дамдин|даш|дорж|должин|дулам|дэлгэр|жавхлан|жамьян|жаргал|зол|золбаяр|идэр|ичин|лувсан|лхагва|маргад|марал|мөнгөн|мөнх|мягмар|мядаг|нандин|нар|наран|норов|номин|ном|нямаа|ням|одон|од|отгон|оюун|оюу|онон|пүрэв|пунцаг|пэлжид|равдан|раднаа|рэнцэн|саран|сар|сайхан|содном|сод|солонго|сүрэн|сүх|сэлэнгэ|сэр|сэргэлэн|сэцэн|төгс|төр|төмөр|түвшин|түмэн|түмэнд|тэмүү|уран|уянга|хонгор|хулан|хүслэн|хишиг|цагаан|цэвэл|цэвээн|цэдэн|цэнд|цэрэн|цэцэг|цэцэн|чимэд|чимэг|чинбат|чин|чулуун|шинэ|шижир|шүр|эрдэнэ|энх|эрх|эрхэм|янжин|ядам|алтанцэцэг|өлзий|өнөр|өсөх|үүрийн'
const NAME_B = 'амгалан|баатар|бат|баяр|билэг|болд|буян|бүрэн|бадрах|бадрал|гарав|гэрэл|дэлгэр|дорж|дулам|жав|жаргал|зул|зориг|заяа|мандах|маа|мөнх|мөрөн|нар|наран|ням|нямаа|очир|пүрэв|санаа|сайхан|сүрэн|сүх|суурь|тогтох|тулга|тунгалаг|түвшин|түшиг|төгс|төр|туяа|уул|уянга|хуяг|хүү|хүүхэн|хишиг|хүлэг|цэцэг|цэцгээ|чимэг|чулуун|чулуу|шагай|эрдэнэ|энх|од|одон|өлзий|өнөр|жин|дэмбэрэл|цогт|сайн|солонго|ундрах|хонгор|хүслэн|төмөр|дарь|мижид|самбуу|ганд|гомбо|жамц|лхам|нэрэн'
const NAME2 = new RegExp('^(?:' + NAME_A + ')(' + NAME_B + ')(.*)$')
const up1 = (w) => w[0].toUpperCase() + w.slice(1)
function compoundName(lower) {
  const m = NAME2.exec(lower)
  if (!m) return false
  return !m[2] || (m[2].length <= 7 && spell(m[1] + m[2])) || (m[2].length <= 7 && spell(up1(m[1] + m[2])))
}
function nameCaseOk(word, lower) {
  if (word[0] === lower[0] || /[гч]чид/.test(lower) || /жилчид/.test(lower)) return false // Ажилчидын → Ажилчдын
  if (compoundName(lower)) return true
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
      if (!/^["»”)]?[.!?]["»”)]?\s+["«“]?$/.test(gap)) continue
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
    if (!cyr(t) || w !== w.toLowerCase()) continue
    const b = toks[k + 1], n = b && /^ +$/.test(text.slice(t.index + w.length, b.index)) ? b[0].toLowerCase() : ''
    if (LAND_CASE.test(w) && !LAND.test(n)) put(t.index, t.index + w.length, up(w), 'Улсын нэрийг том үсгээр эхэлж бичнэ')
    else if ((LAND.test(w) && /^(улс|улсын|улсад|улсаас|улстай)$/.test(n) && !/^\s*төр/.test(text.slice(b.index + b[0].length))) || (REGIONS.has(w) && /^(аймаг|аймгийн|аймагт|аймгаас|аймгийг)$/.test(n)) || (CITIES.has(w) && /^(хот|хотын|хотод|хотоос)$/.test(n))) put(t.index, t.index + w.length, up(w), 'Газар нутгийн нэрийг том үсгээр эхэлж бичнэ')
  }
  return out
}

// opts.style: true бол зай, цэг таслал, том үсгийн алдааг ч (type: 'style') буцаана
export function check(text, ignore = [], opts = {}) {
  const t0 = Date.now()
  const ignoreSet = new Set(ignore.map((w) => w.toLowerCase()))
  const issues = []
  let prev = null
  const toks = [...text.matchAll(WORD_RE)]
  // хөрш үг: нэг мөрөнд, зөвхөн кирилл (вэб текстийг тоолсонтой ижил)
  const nb = (k) => {
    const t = toks[k]
    return t && CYRW.test(t[0]) ? t[0].toLowerCase() : null
  }
  // Орос гараар бичсэн текст: ө/ү огт байхгүй, мөн у/о-г ү/ө болговол л зөв болох үг олон байна
  // Латинаар бичсэн монгол текст: латин үгсийн ихэнх нь түгээмэл монгол үг болж хөрвөх ёстой (англи текстийг хөндөхгүй)
  let latMode = false, latPrev = null
  // Холбоос, имэйл, домэйн (www.ikon.mn, a@gmail.com): латинаас хөрвүүлэхгүй, хэл тодорхойлоход тооцохгүй
  const urlR = []
  for (const u of text.matchAll(/\S+@\S+\.\w+|https?:\/\/\S+|www\.\S+|\b[\w-]+\.(?:com|mn|net|org|io|gov|edu|info|ru|cn|jp|kr|me|app|dev)\b\S*/gi)) urlR.push([u.index, u.index + u[0].length])
  const inUrl = (i) => urlR.some(([a, b]) => i >= a && i < b)
  {
    let lat = 0, hit = 0, en = 0, enAll = 0, hitF = 0
    for (const t of toks) {
      const w = t[0]
      if (!/^[A-Za-zÖöÜü']+$/.test(w) || w.length < 2 || TECH_WORDS.has(w.toLowerCase()) || inUrl(t.index)) continue
      lat++
      const r = translit(w)
      if (EN_WORDS.has(w.toLowerCase())) enAll++
      // force горимд: товчлол (bn, bvl), ховор ч бодит үг, наалдсан сул үг (hiihu) бүгд монгол гэдгийн нотолгоо
      const lw = w.toLowerCase(), gm = !r && lw.match(/^([a-zöü]{3,}?)(uu|u|üü|ü)$/)
      if (LAT_PART[lw] || (r && r.freq >= 20) || (gm && (translit(gm[1])?.freq ?? 0) >= 100)) hitF++
      if (EN_WORDS.has(w.toLowerCase()) && !(r && r.freq >= 3000)) { en++; continue } // on → он, am → ам
      if (r && r.freq >= 100) hit++
    }
    // opts.latin: 'auto' (өгүүлбэрийн ихэнх нь латин монгол бол), 'force' (үргэлж хөрвүүлэх), 'off'
    // force горимд ч текст илт англи бол (her name is Anna) auto шиг шийднэ
    latMode = (opts.latin === 'force' && !(enAll >= 2 && enAll >= 0.25 * lat) && (lat <= 3 || hitF >= (enAll ? 0.5 : 0.35) * lat)) || (opts.latin !== 'off' && hit >= 2 && hit >= 0.6 * lat && en <= 0.2 * lat)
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
  for (let k = 0; k < toks.length; k++) {
    const m = toks[k]
    const word = m[0]
    const start = m.index, end = start + word.length
    const lower = word.toLowerCase()

    if (CYRW.test(word)) latPrev = lower // хагас хөрвүүлсэн бичвэр: кирилл өмнөх үг ч эгшиг зохицолд оролцоно
    // Давхар үг: "байна байна" (тоо биш)
    if (prev && prev.lower === lower && !REDUP.has(lower) && !/\d/.test(word) && word.length > 1 && /^[ \t]+$/.test(text.slice(prev.end, start))) {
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
      const j = /^[-\u2010\u2011\u00AD]?[ \t]*(?:\r?\n[ \t]*)?$/.test(g) && g && !/^[ \t]*\r?\n/.test(g) && nx[0] === nx[0].toLowerCase() && CYRW.test(nx[0]) && !ignoreSet.has(nx[0]) ? joinFix(word, nx[0], g.includes('\n')) : null
      if (j) {
        const e2 = nx.index + nx[0].length
        issues.push({ start, end: e2, word: text.slice(start, e2), type: 'spelling', message: 'Үгийн дунд зай орсон', suggestions: [j] })
        k++; prev = { lower: nx[0], end: e2 }
        continue
      }
    }
    if (QPART.has(lower) && k > 0) {
      const p = toks[k - 1], pw = p[0].toLowerCase()
      const fix = /^[ \t]+$/.test(text.slice(p.index + p[0].length, start)) && CYRW.test(pw) && particleFix(pw, lower, text.slice(end))
      if (fix) issues.push({ start, end, word, type: 'spelling', message: 'Асуух сул үг', suggestions: [matchCase(word, fix)] })
      continue
    }
    // 2020-nii, 5-n, 2-dah → 2020-ний, 5-н, 2-дахь: тооны латин нөхцлийг кирилл болгоод эгшиг зохицоог засна
    const nm = latMode && !inUrl(start) && word.match(/^(\d+)[-‑]([a-zöü]{1,6})$/i)
    if (nm) {
      const sl = nm[2].toLowerCase(), sc = { dah: 'дахь', deh: 'дэх', doh: 'дох', duh: 'дөх', dugaar: 'дугаар', r: 'р' }[sl] ?? latLiteral(sl)
      if (sc) { const w = nm[1] + word[nm[1].length] + sc; issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [numSuffixFix(w) ?? w] }) }
      continue
    }
    if (/\d/.test(word)) { // 1990-ээд, 5-нд, 2-р: зөвхөн эгшиг зохицоог шалгана (1-ны→1-ний)
      const nf = numSuffixFix(word)
      if (nf) issues.push({ start, end, word, type: 'spelling', message: 'Тоонд залгасан нөхцөлийн эгшиг зохицоогүй', suggestions: [nf] })
      continue
    }
    // USB-g → USB-г, NASA-d → NASA-д: товчлол хэвээр, нөхцөлийг кирилл болгоно
    const am0 = latMode && !inUrl(start) && word.match(/^([A-Z0-9][A-Za-z0-9]{1,6})[-‑]([a-z]{1,6})$/), am = am0 && (/^[A-Z0-9]{2,}$/.test(am0[1]) || latAbbr(am0[1])) ? am0 : null
    if (am) {
      // UIH-iin → УИХ-ийн: монгол товчлолыг кирилл болгоно, англи товчлол (USB, NASA) хэвээр
      const ab = latAbbr(am[1]) ?? am[1]
      const sf = Object.assign(Object.create(null), { g: 'г', d: 'д', iin: 'ийн', in: 'ын', iig: 'ийг', ig: 'ыг', aas: 'аас', ees: 'ээс', oos: 'оос', tai: 'тай', tei: 'тэй', toi: 'той', ruu: 'руу', luu: 'луу', ad: 'ад', ed: 'эд', od: 'од', aar: 'аар', eer: 'ээр', oor: 'оор', iihan: 'ийхан', ni: 'ны', nii: 'ний', n: 'н', iinhan: 'ийнхан', inhan: 'ынхан' })[am[2]] ?? latLiteral(am[2])
      if (sf) issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [ab + word[am[1].length] + sf] })
      continue
    }
    // Mönkh-Erdene → Мөнх-Эрдэнэ, Ulaan-Ude: хэсэг бүрийг хөрвүүлнэ (бүгд олдвол л)
    if (latMode && !inUrl(start) && /^[A-Za-zÖöÜü]{2,}(?:[-‑][A-Za-zÖöÜü]{2,})+$/.test(word)) {
      const hn = latHyph().get(latNorm(word.toLowerCase().replace('‑', '-'))) // Ulaan-Ude → Улаан-Үд (толины нэр)
      if (hn) { issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [hn] }); continue }
      const ps = word.split(/[-‑]/).map((p) => {
        const r = translit(p)
        if (!r || (EN_WORDS.has(p.toLowerCase()) && r.freq < 1000)) return null
        const w = r.words[0]
        return p[0] !== p[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w
      })
      if (ps.every(Boolean)) issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: [ps.join('-')] })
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
    if (latMode && !inUrl(start) && !/^(?:([b-df-hj-np-tv-z])\1{2,}|(?:ha|he|hi|hu|xa|xe|ka|ke){2,}h?)$/i.test(word) && /^[A-Za-zÖöÜü']+$/.test(word) && !TECH_WORDS.has(word.toLowerCase()) && (word.length >= 2 || LAT_PART[word.toLowerCase()] || /^[uvü]$/i.test(word)) && !(word.length <= 5 && word === word.toUpperCase() && !(opts.latin === 'force' && !/[a-zöü]/.test(text)))) {
      let lp = LAT_PART[word.toLowerCase()] // l → л, n → нь, ch → ч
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
      if (/^zuun$/i.test(word) && /^(tal|tald|talaas|talruu|talaa|tiish|tiishee|gar|garaa|garaar|gart|huruu|hoid|omno|umnu|urd|aimag|aimgiin|zugt|zug|тал|талд|тийш|тийшээ|гар|аймаг|зүг)$/.test(nx)) lp = 'зүүн'
      if (/^duu$/i.test(word) && /^(ohin|huu|eregtei|emegtei|nar|mini|min|chin|chini|охин|хүү|нар|минь|чинь)$/.test(nx)) lp = 'дүү'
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
      if (lp && lp.length > 2 && word[0] !== word[0].toLowerCase() && word !== word.toUpperCase()) lp = lp[0].toUpperCase() + lp.slice(1)
      // duudaad ug, avch ug → өг: нөхцөл үйл үгийн ард
      if (/^ug$/i.test(word) && latPrev && /([аэоө])\1д$|[жч]$/.test(latPrev) && latPrev.length > 3) lp = 'өг'
      if (k > 0 && /^\d+$/.test(toks[k - 1][0]) && /^ ?$/.test(text.slice(toks[k - 1].index + toks[k - 1][0].length, start)) && LAT_UNIT[word.toLowerCase()]) lp = LAT_UNIT[word.toLowerCase()]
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
      // ajiliin → ажлын: гээгдэх эгшгийг үлдээж бичсэн
      if (!r && word.length >= 6) for (let j = 2; j < word.length - 2; j++) {
        if (!/[aeiouöü]/i.test(word[j]) || /[aeiouyöü]/i.test(word[j - 1] + word[j + 1])) continue
        const t = translit(word.slice(0, j) + word.slice(j + 1))
        if (t && t.freq >= 200 && (!r || t.freq > r.freq)) r = t
      }
      const gm = !r && word.match(/^([A-Za-zÖöÜü]{3,}?)(uu|u|üü|ü)$/)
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
      // force горимд ч англи үгийг (hello, the) хөндөхгүй
      if (r && !(EN_WORDS.has(word.toLowerCase()) && r.freq < (opts.latin === 'force' ? 1000 : 3000))) {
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
        latPrev = ws[0].toLowerCase()
        const cap = (w) => (word.length > 1 && word === word.toUpperCase() ? w.toUpperCase() : word[0] !== word[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w)
        issues.push({ start, end, word, type: 'latin', message: 'Латинаар бичсэн: кирилл үсгээр бичих үү?', suggestions: ws.map(cap) })
      } else if (!r && opts.latin === 'force' && word.length >= 2 && !EN_WORDS.has(word.toLowerCase()) &&
        /^[A-ZÖÜ]?[a-zöü']+$/.test(word) && (!/[cfpqwx]|th|ph/.test(word.toLowerCase().replace(/kh|ch|sh|ts|zh/g, 'X')) || LAT_TERM.test(word)) && /[aeiouöüy]/i.test(word) && !/[^aeiouöüyv']{4}/.test(word.toLowerCase().replace(/kh|ch|sh|ts|zh/g, 'X'))) { // жижиг үсгээр, гадаад үсэг/нийлбэргүй (iPhone, Google, covid хөндөхгүй)
        // Латин горимд үг латинаар үлдэх нь хамгийн муу: толинд олдоогүй ярианы үгийг (aval, unthaa) үсэг үсгээр буулгана.
        // Дараа нь шалгагч тэр кирилл үгийг "алдаатай байж магадгүй" гэж тэмдэглэнэ.
        let lit = latLiteral(word)?.replace(/^(ф)илм/i, '$1ильм')
        // зорчилтой → зөрчилтэй: үсэг үсгээр буулгасныг толины хамгийн ойр үгээр (1–2 үсгийн зөрүү, о/ө у/ү ялгаа) сольно
        if (lit && !spell(lit.toLowerCase()) && !KNOWN.has(lit.toLowerCase())) {
          const near = suggest(lit.toLowerCase(), true).find((s) => !s.includes(' ') && strictDist(s, lit.toLowerCase()) <= (lit.length >= 7 ? 2 : 1) && (!/[pf]/i.test(word) || bone(s) === bone(lit))) // п, ф-тэй гадаад үгийн гийгүүлэгчийг солихгүй: filmiig → фильмийг
          if (!near) lit = lit.replace(/(?<=[аоуя][^эөүеийь]*[^гжчшкийь])ий(?=[нг](?:хаа)?$)/i, 'ы')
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
    const nf = last && lower === 'шүүдээ' ? 'шүү дээ' : last && lower === 'байн' && k > 0 && toks[k - 1][0].toLowerCase() !== 'байн' && /^ +$/.test(text.slice(toks[k - 1].index + toks[k - 1][0].length, start)) && !/^\s*,/.test(text.slice(end)) ? 'байна' : lower === 'хувиар' && /^(хичээлийн|цагийн|ажлын|шалгалтын|долоо хоногийн|хоногийн|эргүүлийн|тоглолтын)$/.test(k > 0 ? toks[k - 1][0].toLowerCase() : '') ? 'хуваарь' : /с(аа|ээ|оо|өө)н$/.test(lower) && (FREQ.get(lower) ?? 0) < 5 && (FREQ.get(lower.slice(0, -2) + 'н') ?? 0) >= 1000 ? lower.slice(0, -2) + 'н' : lower === 'гараж' && /^(ир|яв[аж]|амар|ирс|чад)/.test(nw) ? 'гарч' : lower === 'зуун' && /^(тал|талд|талаас|талын|тийш|тийшээ|аймаг|аймгийн)$/.test(nw) ? 'зүүн' : lower === 'дуу' && /^(охин|хүү|эрэгтэй|эмэгтэй)$/.test(nw) ? 'дүү' : lower === 'бий' && /^муу/.test(nw) ? 'бие' : word[0] === lower[0] || k === 0 ? nextFix(lower, k > 0 ? toks[k - 1][0].toLowerCase() : '', nw) : null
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
    if (parts[0].length > 1 && parts[0].length <= 6 && parts[0] === parts[0].toUpperCase()) continue
    if (parts.length > 1 && parts[0].length <= 3) continue

    const atStart = AFTER_SENT_END.test(text.slice(Math.max(0, start - 4), start))
    if (spell(word)) {
      // Толь зөвшөөрдөг ч бодит хэрэглээнд гардаггүй, маш түгээмэл үгтэй ойрхон үг: агарын→агаарын
      const alt = parts.length === 1 && (word[0] === lower[0] || (atStart && word.slice(1) === lower.slice(1))) && suspicious(lower)
      if (alt) { issues.push({ start, end, word, type: 'suspect', message: `“${matchCase(word, alt)}” гэж бичих үү?`, suggestions: [matchCase(word, alt)] }); continue }
      // орос гарын горимд: хун→хүн, бух→бүх, шуу→шүү (хувилбар нь хамаагүй түгээмэл бол)
      if (ruMode && parts.length === 1 && /[оу]/.test(lower)) {
        const own = FREQ.get(lower) ?? 0
        let rv = null, rf = Math.max(300, own * 4)
        for (const v of ruVariants(lower, 300)) if ((FREQ.get(v) ?? 0) > rf) { rv = v; rf = FREQ.get(v) }
        if (rv) { issues.push({ start, end, word, type: 'suspect', message: `Орос гараар бичсэн үү? “${matchCase(word, rv)}”`, suggestions: [matchCase(word, rv)] }); continue }
      }
      if (PAIRS.has(lower) && parts.length === 1) {
        const before = k > 0 && !/\n/.test(text.slice(toks[k - 1].index + toks[k - 1][0].length, start)) ? nb(k - 1) : null
        const after = k + 1 < toks.length && !/\n/.test(text.slice(end, toks[k + 1].index)) ? nb(k + 1) : null
        const c = (before || after) && contextAlt(lower, before ?? '<s>', after ?? '</s>') // ганц үгэнд контекст байхгүй
        if (c) issues.push({ start, end, word, type: 'suspect', message: `Энд “${matchCase(word, c)}” гэх үү?`, suggestions: [matchCase(word, c)] })
        if (c) continue
      }
      if (word === lower && parts.length === 1 && lower.length > 1 && !ruMode) {
        const a = toks[k - 1], b = toks[k + 1]
        const num = (t) => (/^\d/.test(t[0]) ? '0' : null) // 2005 унд → онд
        const gp = a ? gapMark(text.slice(a.index + a[0].length, start), '<s>', nb(k - 1) ?? num(a)) : '<s>'
        const gn = b ? gapMark(text.slice(end, b.index), '</s>', nb(k + 1) ?? num(b)) : /^\s*[.!?\n]/.test(text.slice(end)) ? '</s>' : '?'
        const c = gp && gn && gramAlt(lower, gp, gn)
        if (c) issues.push({ start, end, word, type: 'suspect', message: `Энд “${c}” гэх үү?`, suggestions: [c] })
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
      if (spell(cap)) {
        // баатарын (Баатар нэр) → ойрын энгийн үг (баатрын) илүү түгээмэл бол жирийн алдаа
        // энхболдыг: "энхболдын" (жижиг үсгээр бичсэн нэрийн өөр хэлбэр) жинхэнэ үг биш
        const sugs = suggest(word, Date.now() - t0 > BUDGET_MS).filter((s) => s.toLowerCase() !== lower && spell(s))
        const own = FREQ.get(lower) ?? 0
        const close = sugs.find((s) => !s.includes(' ') && (FREQ.get(s) ?? 0) >= own && (strictDist(lower, s) <= 0.6 || (strictDist(lower, s) <= 0.8 && FREQ.get(s) >= 1000 && FREQ.get(s) >= own * 100))) // олан: олон, Олан биш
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
    if (gf) { issues.push({ start, end, word, type: 'spelling', message: 'Хоёр үг наалдсан', suggestions: [matchCase(word, gf), ...suggest(word, Date.now() - t0 > BUDGET_MS).filter((x) => x.toLowerCase() !== gf && !x.includes(' '))].slice(0, 4) }); continue }
    let sugs = suggest(word, Date.now() - t0 > BUDGET_MS)
    if (ruMode && /[оу]/.test(lower)) { // орос гарын горимд о→ө, у→ү хувилбарыг түрүүлж: осолт→өсөлт
      const rv = new Set([...ruVariants(lower), ...keyboardSwaps(lower)])
      sugs = [...sugs.filter((x) => rv.has(x.toLowerCase())), ...sugs.filter((x) => !rv.has(x.toLowerCase()))]
    }
    const isCap = word[0] !== lower[0]
    // Википедиад олон гардаг үг: ойрын санал нь илүү түгээмэл биш бол зөв гэж үзнэ
    const known = KNOWN_TYPO.has(lower) && (!isCap || atStart) ? 0 : KNOWN.get(lower) ?? droppedVowelKnown(lower) ?? reflexKnown(lower) ?? chihKnown(lower)
    if (known && ruMode && /[оу]/.test(lower)) { // монго→мөнгө: Википедиад байдаг ч орос гарын горимд
      const rv = [...ruVariants(lower, 300)].sort((a, b) => FREQ.get(b) - FREQ.get(a))[0]
      if (rv && FREQ.get(rv) > known * 4) {
        issues.push({ start, end, word, type: 'spelling', message: 'Орос гараар бичсэн үү?', suggestions: [matchCase(word, rv), ...sugs.filter((x) => x.toLowerCase() !== rv)].slice(0, 5) })
        continue
      }
    }
    if (known) {
      // Цөөн удаа гарсан ч илт алдаа: байгууллагийн→байгууллагын, сурж→сурч
      const sa = (!isCap || atStart) && suspicious(lower)
      if (sa) {
        issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: [matchCase(word, sa), ...sugs.filter((s) => s.toLowerCase() !== sa)].slice(0, 5) })
        continue
      }
      const close = sugs.find((s) => !s.includes(' ') && strictDist(lower, s.toLowerCase()) <= 0.6)
      if (!close || known >= (FREQ.get(close.toLowerCase()) ?? 0)) continue
      if (isCap && !atStart) { // өгүүлбэрийн эхний том үсэг нэрийн шинж биш (Манаи → Манай)
        issues.push({ start, end, word, type: 'name', message: 'Толинд байхгүй нэр байж магадгүй', suggestions: sugs })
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
      issues.push({ start, end, word, type: 'name', message: 'Толинд байхгүй нэр байж магадгүй', suggestions: sugs.filter((s) => !s.includes(' ')) })
      continue
    }
    // Гадаад нэрийн буулгалтын хувилбар (Эндрью/Эндрю, Филлипин/Филиппин): алдаа биш, нэр гэж тэмдэглээд саналыг үлдээнэ
    if (isCap && sugs[0] && translitVariant(lower, sugs[0].toLowerCase())) {
      issues.push({ start, end, word, type: 'name', message: 'Нэрийг ингэж бичдэг үү?', suggestions: sugs.filter((s) => !s.includes(' ')) })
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
    if (!i || i.type !== 'spelling' || i.word !== t[0] || !i.message.startsWith('Үсгийн алдаатай') || spell(i.word)) return
    const pool = poolCache.get(i.word.toLowerCase())
    if (!pool || pool.length < 2) return
    const p = near(k - 1, k), n = near(k + 1, k)
    if ((p === '<s>' && n === '</s>') || i.suggestions[0].includes(' ') || TYPO_TOP[i.word.toLowerCase()]) return // ганц үг, тусад нь мэддэг алдаа
    // хөршийн тоо нь одоогийн эхний саналд ч байгаа үед л харьцуулна
    const mark = (j, w) => {
      const a = toks[Math.min(j, k)], b = toks[Math.max(j, k)]
      if (!b) return /^\s*[.!?\n]/.test(text.slice(a.index + a[0].length)) ? w : '?' // бичиж дуусаагүй байж болно
      const g = a ? text.slice(a.index + a[0].length, b.index) : ''
      return /\d/.test(g) ? '0' : g.includes(',') ? ',' : /[;:()"«»“”]/.test(g) ? (j < k ? '<s>' : '</s>') : w
    }
    const gp = mark(k - 1, p), gn = mark(k + 1, n)
    const both = CTX.has('U ' + i.suggestions[0].toLowerCase())
    const sc = pool.map(([w, s]) => [w, w.includes(' ') ? s : s - (both ? CP_L * ctxPmi(w.toLowerCase(), p, n) : 0) - (w.includes(' ') ? 0 : CP_V * verbCtx(w.toLowerCase(), p, n) + CP_G * gramScore(gp, w.toLowerCase(), gn)) - CP_F * Math.log10(1 + (FREQ.get(w.toLowerCase()) ?? 0))]).sort((a, b) => a[1] - b[1])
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
    toks.forEach((t, k) => {
      const li = latAt.get(t.index)
      if (!li || li.suggestions.length < 2 || li.suggestions[0].includes(' ')) return
      const cands = li.suggestions.slice(0, 3)
      const gap0 = (a, b) => /[.,;!?\n]/.test(text.slice(a.index + a[0].length, b.index))
      if (!cands.every((c) => CTX.has('U ' + c.toLowerCase()))) {
        // CTX-д байхгүй бол латин хоёрдмол үгийн статистикаар (дуу сонсож / дүү минь)
        const p = k && !gap0(toks[k - 1], t) ? form(toks[k - 1]) : '<s>'
        const n = k + 1 < toks.length && !gap0(t, toks[k + 1]) ? form(toks[k + 1]) : '</s>'
        // асуух сул үгийг эгшиг зохицлоор аль хэдийн сонгосон
        if (QPART.has(cands[0].toLowerCase())) return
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
export function toCyrillic(text, opts = {}) {
  const conv = check(text, [], { latin: opts.auto ? 'auto' : 'force' })
    .filter((i) => i.type === 'latin' && i.message.startsWith('Латинаар') && i.suggestions[0])
  let out = text
  for (const i of [...conv].sort((a, b) => b.start - a.start)) out = out.slice(0, i.start) + i.suggestions[0] + out.slice(i.end)
  if (!opts.details) return out
  return { text: out, words: conv.map((i) => ({ start: i.start, end: i.end, word: i.word, to: i.suggestions[0], alternatives: i.suggestions.slice(1) })) }
}

export { suggest, spell, wdist }

// Монгол бичиг ↔ кирилл. Буцаах чиглэлд үгийн давтамжаар зөв хэлбэрийг сонгоно (газрын/газарын)
import { toMongolScript as _toMS, fromMongolScript as _fromMS, _hyphNames, _internal as _ms } from './mongol-bichig.js'
export function toMongolScript(text, opts = {}) { return _toMS(text, opts) }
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
function msRepair(piece, to, rule) {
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
const MS_FIXED = new Set('руу рүү луу лүү уу үү юу юү вэ бэ буй бий даа дээ доо дөө шүү ч дараа дарга өөрийгөө'.split(' '))
function msContext(r) {
  const low = r.words.map((w) => w.to.toLowerCase()), pos = []
  let at = 0
  for (const w of r.words) { const i = r.text.indexOf(w.to, at); if (i < 0) return; pos.push(i); at = i + w.to.length }
  const end = (k) => pos[k] + low[k].length, sw = []
  r.words.forEach((w, k) => {
    if (!w.alternatives?.length || MS_FIXED.has(low[k]) || !/^[а-яөүё]+$/i.test(w.to)) return
    const key = _ms.mkey(w.word)
    const c = [low[k], ...new Set(w.alternatives.map((x) => x.toLowerCase()).filter((x) => x !== low[k] && /^[а-яөүё]+$/.test(x) && (FREQ.get(x) ?? 0) >= 20 && spell(x) && _ms.mkey(_toMS(x)) === key))].slice(0, 5)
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
  .map((n) => [n.split('-').map((x) => _ms.mkey(_toMS(x))).join(' '), n.split('-')]))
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
export function fromMongolScript(text, opts = {}) {
  const r = _fromMS(text, { freq: (w) => FREQ.get(w) ?? (KNOWN.has(w) ? 1 : /гүй$/.test(w) && spell(w) ? 0.5 : 0), ...opts, details: true })
  if (opts.freq === undefined) {
    let at = 0, txt = ''
    r.words = r.words.map((w) => {
      const i = r.text.indexOf(w.to, at)
      if (i < 0) return w
      let to = w.to, res = w
      if (/^(guess|rule)$/.test(w.source) && /^[а-яөүё]{3,}$/i.test(to) && !okWord(to.toLowerCase()) && !FREQ.has(to.toLowerCase()) && !KNOWN.has(to.toLowerCase())) {
        const c = msRepair(w.word, to, w.source === 'rule')
        if (c.length) { to = to[0] !== to[0].toLowerCase() ? c[0][0].toUpperCase() + c[0].slice(1) : c[0]; res = { ...w, to, source: 'rule', alternatives: c.slice(1) } }
      }
      txt += r.text.slice(at, i) + to
      at = i + w.to.length
      return res
    })
    r.text = txt + r.text.slice(at)
    msContext(r)
    msHyphens(r)
  }
  const out = _hyphNames(r.text.replace(/[А-ЯЁӨҮа-яёөү]+/g, capName)) // зай → зураас: үсгийн байрлал хэвээр
  return opts.details ? { ...r, text: out, words: r.words.map((w) => ({ ...w, to: capName(w.to) })) } : out
}
