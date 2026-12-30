// Үүсмэл үг: байгаа үндсээс хэл зүйн дүрмээр үүсгэж (бувгар → бувайх, бувалзах; дугуй → дугуйлах), бичлэгийг нь лавлаж авна.
// Мөн манай текстэд гарсан ч үндсэн сан дутуу байгаа үгийг лавлаж нэмнэ: node dict/grow.mjs → dict/grown.dawg.br
import fs from 'node:fs'
import zlib from 'node:zlib'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { harmony, dropFleeting, verbForms, nounForms, badShape } from './rules.mjs'
import { buildDawg, has, walk } from './dawg.mjs'
import { readData } from '../store.js'
const { loadHunspell } = await import('../vendor/hunspell.mjs'), ref = (await import('dictionary-mn')).default
const hun = await loadHunspell(), REF = hun.create(hun.mountBuffer(ref.aff, 'mn.aff'), hun.mountBuffer(ref.dic, 'mn.dic'))
const rs = (w) => REF.spell(w)
const b = zlib.brotliDecompressSync(fs.readFileSync(new URL('./words.dawg.br', import.meta.url))), G = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
const TEMDEG = new Set(['-сч', 'түгээмэл алдаа', '-лтанд', 'дахь', 'ь'])
// Дүрслэх үгийн эгшгийн хос: далбагар – дэлбэгэр – долбогор – дөлбөгөр – дулбагар – дүлбэгэр. Зөвхөн өөрийн мэддэг дүрслэх үндсээс
const pairs = (b) => {
  const m = /^([^аэоөуүийяеё]?)([аэоөуүи])(\1?[^аэоөуүийяеё]{1,2})([аэоөи]?)$/.exec(b)
  if (!m) return []
  return [['а', 'а'], ['э', 'э'], ['о', 'о'], ['ө', 'ө'], ['у', 'а'], ['ү', 'э']].filter(([x]) => x !== m[2]).map(([x, y]) => m[1] + x + m[3] + (m[4] ? y : ''))
}
const grow = (w, t) => {
  const h = harmony(w), H = h + h, u = /[аоуяё]/.test(w) ? 'уу' : 'үү', o = [], v = (...x) => { for (const y of x) o.push([y, 'v']) }, n = (...x) => { for (const y of x) o.push([y, 'n']) }
  const ide = (b) => { // дүрслэх үгийн суурь: бува-, дөндө-, гулби-
    const c = b.replace(/[аэоөи]$/, ''), k = harmony(b)
    v(b + 'йх', c + 'ийх', b + 'лз' + k + 'х', b + 'гн' + k + 'х', b + 'г' + k + 'н' + k + 'х', b + 'г' + k + 'рд' + k + 'х', b + 'вх' + 'ийх', c + 'хийх', c + 'схийх', b + 'схийх', b + 'вхийх', c + 'г' + k + 'н' + k + 'х', c + 'жигн' + k + 'х', c + 'чигн' + k + 'х', c + 'ж' + k + 'гн' + k + 'х', c + 'хир' + k + 'х', c + 'гин' + k + 'х', b + 'нх' + k + 'йх', b + 'рз' + k + 'йх', b + 'гш' + k + 'х', c + 'г' + k + 'рд' + k + 'х', c + 'г' + k + 'лз' + k + 'х', c + 'г' + k + 'йх', c + 'р' + k + k + 'х', b + 'гш' + 'р' + k + k + 'х', c + k + 'лх' + 'ийлэх', c + 'илх' + 'ийлэх', c + 'х' + 'ийлэх', b + 'р' + k + 'х', b + 'л' + k + 'х', b + 'рт' + k + 'х', c + (/[аоуяё]/.test(b) ? 'уу' : 'үү') + 'рах', c + 'үүрэх')
    n(b + 'г' + k + 'р', b + 'вг' + k + 'р', b + 'нг' + k + 'р', b + 'нхай', b + 'нхий', b + 'хай', b + 'хий', b + 'лдз' + k + 'х')
  }
  if (t === 'v') {
    const r = w.slice(0, -1), c = r.replace(/[аэоөи]$/, '')
    for (const x of new Set([r, c, dropFleeting(c)])) v(x + H + 'х', x + H + 'лг' + h + 'х', x + 'г' + h + 'х', x + 'рг' + h + 'х', x + 'с' + h + 'х', x + h + 'гн' + h + 'х', x + 'т' + h + 'х', x + 'д' + h + 'х', x + h + 'лз' + h + 'х', x + u + 'р' + h + 'х', x + h + 'лх' + 'ийлэх', x + 'илхийлэх', x + 'р' + H + 'х', x + 'шр' + H + 'х', x + h + 'гш' + 'р' + H + 'х', x + 'ч' + h + 'х', x + 'ч' + 'их', x + 'л' + h + 'х', x + 'р' + h + 'х', x + 'дх' + 'ийлэх', x + h + 'в' + h + 'лз' + h + 'х', x + 'ц' + H + 'х', x + h + 'гд' + h + 'х', x + 'вт' + h + 'р', x + 'шт' + h + 'х', x + 'нг' + 'ир' + h + 'х', x + 'нг' + h + 'р' + h + 'х', x + 'нгит' + h + 'х', x + 'нгиш' + 'их', x + 'нгиж' + 'их', x + 'нхий' + 'лэх', x + 'гир' + h + 'х', x + 'нц' + h + 'х', x + 'нц' + h + 'гл' + h + 'х', x + 'гтн' + h + 'х', x + 'в' + h + 'лх' + 'ийлэх', x + 'рхийлэх', x + h + 'рх' + 'ийлэх', x + 'дс' + h + 'х', x + 'с' + H + 'х', x + 'м' + h + 'х', x + 'н' + h + 'х', x + 'з' + h + 'х', x + 'в' + h + 'х', x + 'вч' + 'их', x + h + 'ц' + h + 'гл' + h + 'х', x + 'мсг' + h + 'л' + h + 'х', x + 'гтг' + h + 'х', x + 'ж' + h + 'х', x + 'жих', x + 'ш' + 'их')
    for (const x of new Set([r, c, c + h])) n(x + 'лт', x + 'лг' + h, x + 'л', x + 'м' + h + 'л', x + 'мж', x + 'мтгай', x + 'мтгий', x + 'мхай', x + 'мхий', x + 'мгай', x + 'нги', x + u + 'р', x + u, x + u + 'л', x + H, x + H + 'с', x + H + 'ч', x + 'гч', x + 'м' + H + 'р', x + 'вч', x + 'дас', x + 'дэс', x + 'ц', x + 'ш', x + 'нгуй', x + 'нгүй', x + 'лц' + H, x + 'лд' + H + 'н', x + 'хуйц', x + 'хүйц', x + 'шгүй', x + 'гдах' + u + 'н', x + u + 'лг' + h, x + 'мтл' + h + 'х')
    // Захирах, холбох хэлбэрт эгшиг жийрэглэнэ: бүрээслэх → бүрээсэл, агшрах → агширч
    { const m = /^(.+[^аэоөуүийяеё])([лр])[аэоө]$/.exec(r); if (m) { const y = m[1] + (/[жчш]$/.test(m[1]) ? 'и' : h) + m[2]; n(y, y + 'ч', y + 'ж') } }
    for (const x of new Set([r, c])) n(x + H + 'чид', x + 'гчид')
    const i = /^(.{2,}[аэоөи])(?:йх|лз.х|гн.х|г.н.х|г.рд.х|схийх|вхийх)$/.exec(w) ?? /^(.{2,}[^аэоөуүий])(?:хийх|ийх|схийх|жигн.х|чигн.х|хир.х|гин.х|г.рд.х|г.н.х|г.лз.х)$/.exec(w)
    if (i) for (const b of pairs(i[1])) ide(b)
    if (i) { ide(i[1]); if (!/[аэоөи]$/.test(i[1])) { ide(i[1] + harmony(i[1])); ide(i[1] + 'и') } }
  } else {
    const b = dropFleeting(w), g = w.replace(/[аэоөи]$/, ''), z = w.replace(/н$/, '')
    for (const x of new Set([w, b, g, z, w.replace(/(?<=..)[аэоө][нг]$/, '')])) for (const y of [x, x + h]) v(y + 'л' + h + 'х', y + 'д' + h + 'х', y + 'т' + h + 'х', y + 'р' + h + 'х', y + 'ж' + h + 'х', y + 'жих', y + 'чл' + h + 'х', y + 'ш' + h + 'х', y + 'ших', y + 'рх' + h + 'х', y + 'с' + h + 'х', y + 'тг' + h + 'х', y + 'дг' + h + 'х', y + 'рх' + h + 'г', y + 'жр' + h + 'х', y + 'гүйдэх', y + 'гүйтэх', y + 'лз' + h + 'х', y + 'гн' + h + 'х', y + 'гч' + h + 'х', y + 'хийх', y + 'ж' + u + 'л' + h + 'х', y + 'ж' + h + 'рх' + h + 'х', y + 'цг' + H + 'х', y + 'рч' + h + 'х', y + 'йх', y + 'шр' + H + 'х', y + 'шр' + h + 'х', y + 'гла' + 'х', y + 'гл' + h + 'х', y + 'нт' + h + 'х', y + 'цогл' + 'ох', y + 'цагл' + 'ах', y + 'цгл' + h + 'х', y + 'гүйж' + 'их', y + 'гүйчл' + 'эх', y + 'гүйрх' + 'эх', y + 'гүйрх' + 'эх', y + 'х' + 'ийлэх', y + 'жуурах', y + 'жүүрэх', y + 'сг' + h + 'х', y + 'мс' + h + 'х', y + 'мсгл' + h + 'х', y + 'ч' + h + 'х', y + 'ч' + 'их', y + 'вчл' + h + 'х', y + 'дж' + 'их', y + 'лж' + 'ирах', y + 'шир' + H + 'х', y + 'жир' + H + 'х', y + 'гдах', y + 'н' + h + 'х', y + 'в' + h + 'х', y + 'м' + h + 'х', y + 'ц' + h + 'х', y + 'г' + h + 'х', y + 'ир' + h + 'х', y + 'гир' + h + 'х', y + 'дх' + 'ийх', y + 'дх' + 'ийлэх', y + 'лх' + 'ийлэх', y + 'рх' + 'ийлэх', y + 'в' + h + 'лз' + h + 'х', y + 'г' + h + 'лз' + h + 'х', y + h + 'лз' + h + 'х', y + 'нг' + 'ир' + h + 'х', y + 'г' + h + 'н' + h + 'х', y + 'сл' + h + 'х', y + 'рл' + h + 'х', y + 'рт' + h + 'х', y + 'рд' + h + 'х', y + 'рг' + h + 'х', y + 'нд' + h + 'х', y + 'ст' + h + 'х', y + 'уут' + 'ах', y + 'үүт' + 'эх', y + 'ууд' + 'ах', y + 'үүд' + 'эх', y + 'уур' + 'лах', y + 'үүр' + 'лэх', y + 'ч' + H + 'х', y + 'дл' + h + 'х', y + 'цг' + 'ий' + 'х', y + 'р' + H + 'х', y + 'л' + H + 'х', y + 'ш' + H + 'х', y + 'д' + H + 'х', y + 'т' + H + 'х')
    for (const x of new Set([w, b, z])) { n(x + 'чид', x + 'чил', x + (/дугаар$|дүгээр$/.test(x) ? 'х' : 'хнуур'), x + 'гал', x + 'сал', x + 'сэл', x + h + 'л', x + 'тайхан', x + 'тэйхэн', x + 'тойхон', x + 'тэйхөн', x + 'ч', x + 'чин', x + h + 'ч', x + 'лиг', x + 'лаг', x + 'лэг', x + 'лог', x + 'лөг', x + 'д' + u, x + 'втар', x + 'втэр', x + 'втор', x + 'втөр', x + h + 'вт' + h + 'р', x + 'хан', x + 'хэн', x + 'хон', x + 'хөн', x + h + 'н', x + 'рх' + u, x + 'рх' + h + 'г', x + 'с' + h + 'г', x + 'г' + u + 'й', x + 'т', x + 'т' + h + 'н', x + 'л' + h, x + 'ч' + u + 'л', x + 'чүүд', x + 'чууд', x + 'нцар', x + 'нцэр', x + 'лжин', x + 'ж' + u, x + 'вч', x + 'вчлах', x + 'вар', x + 'гч', x + 'лга', x + 'нхай', x + 'тгал', x + 'мсаг', x + 'мсэг', x + 'зүй', x + 'гана', x + 'гэнэ') }
    const i = /^(.{2,}[аэоөи])(?:в?г.р|в?г.рд..|нхай|нхий|хай|хий|н|в)$/.exec(w); if (i) { ide(i[1]); if (/г.р$/.test(w)) for (const b of pairs(i[1])) ide(b) }
    const j = /^(.{1,}[^аэоөуүийяеё])г[аэоө]р(?:дуу|дүү|хан|хэн|хон|хөн)?$/.exec(w); if (j) { for (const b of pairs(j[1])) ide(b); ide(j[1]); ide(j[1] + harmony(j[1])); ide(j[1] + 'и') } // дорсгор → дорсойх
    if (/[аэоөи]$/.test(w)) ide(w); else { ide(w); if (w.length < 6) { ide(w + h) } }
  }
  return o
}
// хувилсан хэлбэрүүд нь мөн зөв байвал л үндэс гэж үзнэ
const cnt = (F, K, w) => K.filter((k) => F.some((x) => x !== w && x.length <= w.length + 4 && k.test(x) && rs(x))).length
const lives = (w, t) => t === 'v' ? cnt(verbForms(w), [/с[аэоө]н$/, /д[аэоө]г$/, /н[аэоө]$/, /[аэоө]{2}д$/, /л[аэоө]{2}$/, /[вб][аэоө]л$/], w) >= 4
  : cnt(nounForms(w), [/т[аэо]й$/, /[ыи]?й?г$/, /(?:ын|ийн|ы|ий|йн)$/, /[аэоө]{2}с$/, /[аэоө]{2}р$/], w) >= 4
const out = new Set(), add = (w) => { if (!has(G, w) && !TEMDEG.has(badShape(w))) out.add(w) }
const N = 14, id0 = workerData ?? 0
const st = fs.readFileSync(new URL('./stems.tsv', import.meta.url), 'utf8').split('\n').map((l) => l.split('\t')).filter((x) => x[1])
const all0 = st.filter(([w, t]) => t !== 'x' && w.length > 1), tried = new Set(all0.map(([w, t]) => w + '|' + (t === 'k' ? 'n' : t))), grown = []
// Текстэд гарсан үйл үгийн хэлбэрээс үндсийг нь сэргээнэ: гунихран → гунихрах
const lines = (f) => fs.existsSync(new URL(f, import.meta.url)) ? fs.readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter((w) => w && w[0] !== '#') : []
const extra = [...new Set([...lines('./text-words.txt'), ...lines('./gege-words.txt')])]
const infs = (w) => { const m = /^(.*?)(?:с[аэоө]н|д[аэоө]г|н[аэоө]|ж|ч|л[аэоө]{2}|в|[аэоө]{2}д|х[аэоө]д|[аэоө]н|х)$/.exec(w); if (!m || m[1].length < 3) return []; const b = m[1], h = harmony(b), o = [b + 'х', b + h + 'х', b + 'их']; if (/[аэоөи][бвгджзлмнрстхцчш]$/.test(b)) o.push(b.slice(0, -2) + b.at(-1) + h + 'х'); return o }
// Гараар бичсэн үндсүүд; лавлахад байхгүй, хувирдаггүйг нь хаяна
{ const seen = new Set(all0.map((x) => x[0])); for (const w of new Set(fs.readFileSync(new URL('./roots.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean))) if (!seen.has(w) && rs(w)) { const v = /[аэоөи]йх$|[аэоөи]х$/.test(w) && lives(w, 'v'); if (v || lives(w, 'n')) { all0.push([w, v ? 'v' : 'n']); if (isMainThread) { grown.push([w, v ? 'v' : 'n']) } } } }
// Хэмжих нэгжийн угтвар ба харь угтвар + өөрсдийн санд буй харь үг: нановольт, микробиологи
{ const SI = 'дека гекто кило мега гига тера пета экса зетта йотта деци санти милли микро нано пико фемто атто зепто йокто йота зетта йото зепто'.split(' ')
  const UNIT = 'метр грамм литр секунд ампер вольт ватт ом фарад генри герц херц хенри паскаль жоуль ньютон кулон тесла вебер люмен люкс беккерель грей зиверт катал моль кельвин бит байт тонн калори электронвольт сименс парсек бар пиксель флопс радиан рентген кюри'.split(' ')
  const PRE = 'авто авиа агро анти аудио аэро био вело видео гео гетеро гипер гипо гомо гидро дерма ди диа изо интер инфра квази контр космо крио ксено лито макро мега мета метео микро мини моно мото мульти нано нейро нео палео пара пери поли пост прото псевдо психо радио ре социо стерео су суб супер теле термо техно транс три тетра пента гекса турбо ультра фито фото хемо хроно цито эко экзо эндо электро энерго этно'.split(' ')
  const K = st.filter((x) => x[1] === 'k' && x[0].length > 3).map((x) => x[0]), seen = new Set(all0.map((x) => x[0]))
  let i = 0
  for (const [A, B] of [[SI, UNIT], [PRE, K]]) for (const p of A) for (const u of B) if (i++ % N === id0 && !isMainThread) { const w = p + u; if (!seen.has(w) && !has(G, w) && rs(w)) { seen.add(w); all0.push([w, 'n', 2]); out.add(w); grown.push([w, 'n']); for (const f of nounForms(w)) if (!has(G, f) && rs(f)) out.add(f) } } }
{ const ns = new Set(all0.filter((x) => x[1] !== 'v').map((x) => x[0])); let i = 0
  const CASE = /(?:ын|ийн|ыг|ийг|тай|тэй|той|[аэоө]{2}[ср]|[аэоө]{2}|с[аэоө]н|д[аэоө]г|на|нэ|но|нө|х|уул|үүл|гүй|ж|в|лт)$/
  for (const w of new Set([...extra, ...readData('freq').split('\n').map((l) => l.split('\t')[0])])) if (w.length > 2 && w.length < 12 && /^[а-яөүё]+$/.test(w) && !CASE.test(w) && i++ % N === id0 && !ns.has(w) && rs(w) && lives(w, 'n')) { ns.add(w); if (!isMainThread) all0.push([w, 'n', 1]) } }
{ const vs = new Set(all0.filter((x) => x[1] === 'v').map((x) => x[0])), src = new Set([...extra, ...readData('freq').split('\n').map((l) => l.split('\t')[0])]); let i = 0
  for (const w of src) if (/^[а-яөүё]{4,}$/.test(w) && i++ % N === id0) for (const v of infs(w)) if (!vs.has(v) && rs(v) && !has(G, v) && lives(v, 'v') && verbForms(v).includes(w)) { vs.add(v); if (!isMainThread) { grown.push([v, 'v']); all0.push([v, 'v']) } } }
let q = isMainThread ? [] : [...all0.filter((x, i) => x[2] || i % N === id0), ...grown]
for (let round = 0; round < 5 && q.length; round++) {
  const next = []
  for (const [w, t, once] of q) for (const [x, k] of grow(w, t)) {
    const id = x + '|' + k
    if (x.length < 4 || tried.has(id)) continue
    if (k === 'v' && /(?:уул|үүл|иул|гд|лц|лд|(?:[аэоө]{2}|й|уу|үү)лг|цг[аэоө]|зн)[аэоө]?х$/.test(x)) continue // own.js-ийн гинжин дүрэм таньдаг
    tried.add(id)
    if (has(G, x) || !rs(x) || (/(?:цг[аэоө]{2}|схий).{3,}$/.test(x) && k === 'n')) continue
    if (!lives(x, k)) { if (!has(G, x)) add(x); continue }
    if (k === 'n' || !/(?:цг[аэоө]{2}|схий)х$/.test(x)) (once ? grown : next).push([x, k]) // ялцгаах, гялсхийхээс цааш үүсгэхгүй
    for (const f of k === 'v' ? verbForms(x) : nounForms(x)) if (f.length <= x.length + 4 && f.startsWith(x.slice(0, -2)) && rs(f)) add(f)
  }
  grown.push(...next); q = next
}
// эндээс цааш зөвхөн үндсэн урсгал
if (!isMainThread) { parentPort.postMessage({ grown, out: [...out] }); process.exit(0) }
await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: i, resourceLimits: { maxOldGenerationSizeMb: 1500 } }).on('message', (m) => { for (const x of m.grown) grown.push(x); for (const w of m.out) out.add(w); ok() }).on('error', no))))
console.log('үүсмэл', grown.length)
// Манай текстэд гарсан үг
let tx = 0
const caps = new Map(readData('caps').split('\n').map((l) => { const [a, ...r] = l.split('\t'); return [a, r] }))
for (const l of readData('freq').split('\n')) { const [w, n] = l.split('\t'); if (w.length > 2 && /^[а-яөүё]+$/.test(w) && !caps.has(w) && !has(G, w) && !out.has(w) && rs(w)) { add(w); tx++ } }
for (const w of extra) if (!has(G, w) && !out.has(w) && rs(w)) { add(w); tx++ }
console.log('текстээс', tx, 'нийт хэлбэр', out.size)
fs.writeFileSync(new URL('./grown.txt', import.meta.url), [...new Set(grown.map((x) => x.join('\t')))].sort().join('\n') + '\n')
const save = (f, l) => { const d = buildDawg([...new Set(l)].sort()), o = zlib.brotliCompressSync(Buffer.from(d.buffer, d.byteOffset, d.byteLength), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } }); fs.writeFileSync(new URL(f, import.meta.url), o); console.log(f, l.length, o.length) }
save('./grown.dawg.br', [...out])
// Үйл үгийн үндсүүд: own.js-ийн гинжин дагаврын дүрэм зөвхөн үүнд тулгуурлана. Өөрийн сан дахь -х хэлбэр бүрийг бие даасан зөв үйл үг мөн эсэхийг лавлаж авна
const roots = new Set([...st, ...grown].filter(([w, t]) => t === 'v' && /^[а-яөүё]+$/.test(w) && rs(w)).map((x) => x[0]))
const chained = (w) => { const b = w.replace(/ч[аэои]?х$/, ''); return ['', 'а', 'э', 'о', 'ө', 'и'].some((v) => (roots.has(b + v + 'х') || has(G, b + v + 'х')) && /(?:уул|үүл|иул|гд|лц|лд|лг[аэоө]?|цг[аэоө]{2}|схий|зн[аэоө]?)$/.test(b)) } // -чих-ийн дараа хэв дахин залгахгүй
const past = (w) => { const b = w.slice(0, -1), h = harmony(w); if (b.length < 3 && !(rs(b + 'ж') && rs(b + 'д' + h + 'г') && rs(b + h + h + 'д') && rs(b + 'н' + h))) return false /* зах, дах: засан, дасан нь засах, дасахынх */; return [b + 'с' + h + 'н', b.replace(/[аэоөи]$/, '') + 'с' + h + 'н', b.replace(/([^аэоөуүийяеё])([^аэоөуүийяеё])[аэоө]$/, (_, x, y) => x + h + y) + 'с' + h + 'н'].some(rs) }
for (const src of [walk(G), out]) for (const w of src) if (w.at(-1) === 'х' && w.length > 2 && /(?:[аэоөий]|уу|үү|[аоуэө]й)х$/.test(w) && !/нийх$/.test(w) && !(/ч[аэои]?х$/.test(w) && chained(w)) && !roots.has(w) && rs(w) && past(w)) roots.add(w)
save('./verbs.dawg.br', [...roots])
