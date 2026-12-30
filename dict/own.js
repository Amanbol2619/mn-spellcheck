// Өөрийн толь: шалгагчид dictionary-mn-ийн оронд залгах хувилбар (OWN_DICT=1)
import fs from 'node:fs'
import zlib from 'node:zlib'
import { has as has1 } from './dawg.mjs'
const load = (f) => { const b = zlib.brotliDecompressSync(fs.readFileSync(new URL(f, import.meta.url))); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const G = load('./words.dawg.br'), P = load('./names.dawg.br'), R = load('./grown.dawg.br'), V = load('./verbs.dawg.br'), B = load('./ban.dawg.br') // үг; ихэвчлэн томоор бичдэг нэр; дүрмээр үүсгэсэн үг
const has = (d, w) => has1(d, w) || (d === G && has1(R, w))
const SUF = /^(?:ы|ий|ын|ийн|гийн|ыг|ийг|г|д|т|[аэоө]д|н?[аэоө]{2}[ср](?:[аэоө]{2})?|т[аэо]й(?:г[аэоө]{2})?|[аэоө]{2}|г[аэоө]{2}|[ыи]й?нх[аэоө]{2}|гүй)$/
// Хэв, байдлын дагаврын гинж: ойлгол-цогоо, харуул-алц, инээл-гэчих. Үндэс нь толинд байж, цаадах хэсэг нь ердийн үйл үгийнхтэй ижил хувирсан байх ёстой
const LINK = [['чх', { а: 'явчх', э: 'хийчх', о: 'ойлгочх', ө: 'өгчх' }], ['чих', { а: 'явчих', э: 'хийчих', о: 'ойлгочих', ө: 'өгчих' }], ['цгаа', { а: 'явцгаа' }], ['цгээ', { э: 'хийцгээ' }], ['цгоо', { о: 'болцгоо' }], ['цгөө', { ө: 'өгцгөө' }], ['уул', { а: 'явуул', о: 'оруул' }], ['үүл', { э: 'үзүүл', ө: 'өгүүл' }],
  ['алц', { а: 'ярилц' }], ['элц', { э: 'хэлэлц' }], ['олц', { о: 'оролц' }], ['өлц', { ө: 'өрсөлц' }], ['агд', { а: 'харагд' }], ['эгд', { э: 'үзэгд' }], ['огд', { о: 'бодогд' }], ['өгд', { ө: 'мөрдөгд' }], ['схий', { а: 'гялсхий', э: 'гялсхий', о: 'гялсхий', ө: 'гялсхий' }],
  ['лц', { а: 'ярилц', э: 'хэлэлц', о: 'оролц', ө: 'өрсөлц' }], ['гд', { а: 'харагд', э: 'үзэгд', о: 'бодогд', ө: 'мөрдөгд' }], ['вхий', { а: 'гялсхий', э: 'гялсхий', о: 'гялсхий', ө: 'гялсхий' }]]
export const inG = (w) => has(G, w)
const har = (w) => { const z = /^(?:.*[^аэоөуүийяеёнр]хий|.+гүй)(?=[^г]|$|гд)(.*)$/.exec(w); if (z) return har(z[1].replace(/[уү]/g, '')) || 'э'; const v = w.replace(/[^аоуяёыэөүе]/g, ''); if (!v) return 'э'; if (/[оё]у+$/.test(v)) return 'а'; if (/өү+$/.test(v)) return 'э' /* уу, үү-гийн дараа о, ө орохгүй: оруулна */; const b = /[аоуяё]/.test(v); if (b && /[эөү]/.test(v)) { if (w.length < 8 || !/[фпкщце]/.test(w)) return ''; const y = v.replace(/[уыүе]/g, '').at(-1), q = v.replace(/е/g, '').at(-1); return /[эөү]/.test(q) ? (y === 'ө' ? 'ө' : 'э') : y === 'о' || y === 'ё' ? 'о' : 'а' } // харь үг: сүүлийн эгшгээр
  const l = v.replace(/[уыүе]/g, '').at(-1); return b ? (l === 'о' || l === 'ё' ? 'о' : 'а') : l === 'ө' ? 'ө' : 'э' }
const inf = (p, d) => { for (const v of ['', 'а', 'э', 'о', 'ө', 'и']) if (has(G, p + v + 'х')) return true; return d < 2 && chain(p + 'х', d + 1) }
export function chain(l, d = 0) {
  if (l.length < 7) return false
  const h = har(l)
  if (!h) return false
  for (const [e, px] of LINK) {
    if (!px[h]) continue
    const i = l.lastIndexOf(e)
    if (i < 3 && !(i === 2 && e === 'вхий')) continue
    const post = l.slice(i + e.length)
    if (!has(G, px[h] + post) && !(d && post === 'х' && has(G, px[h] + h + 'х'))) continue
    const p = l.slice(0, i)
    if (e === 'лц' || e === 'гд') { if (LONG.test(p) && full(p, 1)) return true; continue } // урт эгшгийн ард: суу-лцаж, сэхий-лцэн
    if (e === 'вхий') { if (full(p + e, 1)) return true; continue }
    if (/^[аэоөуү]/.test(e) && CV.test(p)) continue // тоглоуул, захиагд
    const t = e === 'чих' || e === 'чх' ? 'ч' : /^(?:цг|схий)/.test(e) ? 'ц' : ''
    if (t ? under(p, h, t).some((f) => has(G, f + 'х') || (d < 2 && chain(f + 'х', d + 1))) : inf(p, d)) return true
  }
  return false
}
// Үйл үгийн үндсэн дээрх хэв, байдлын гинж: ярь-уул-алц-цгаа-чих. Үндсийг төгсгөлийн эгшигтэй нь (яри-, хара-, доромжло-) авч үзнэ
const MEM = new Map(), CV = /[аэоөуүийяеё]$/, BACK = (h) => h === 'а' || h === 'о'
export const isRoot = (p) => has1(V, p + 'х') || has(G, p + 'х') || made(p)
// Үйл үг бүтээх амьд дагавар, зөвхөн цааш гинжилсэн хэлбэрт: дүрслэх үг (ёмбо-й-лго-цгоо, далба-лз-уул, сэрвэ-гнэ-лц) ба нэрээс үүссэн үйл үг (айдар-ла-цгаа, нохиот-уул)
const DV = /^[бвгджзлмнпрстхцчшяеё]?(?:я|ё|е|а|э|о|ө|у|ү|и|ай|эй|уй|үй|ой|уу|үү|аа|оо|ээ|өө)[бвгджзлмнрстхцчш]{1,2}([аэоөи])(?:й|лз|г?н|г[аэоө]н|г[аэоө]рд|вх?ий|схий|рз|нхий|гш)?[аэоө]?$/
const DV2 = /^[бвгджзлмнпрстхцчшяеё]?(?:я|ё|е|а|э|о|ө|у|ү|и|ай|ой|уу|үү|аа|оо|ээ|өө)[бвгджзлмнрстхцчш]{1,2}г([аэоө])(?:рд|н|лз)[аэоө]?$/ // балх-гард-, зэрт-гэнэ-
const DN = /^(.{2,}?)([аэоөи]?)(л|д|т|ж|чл|рх|шр|с|р)$/
let STRICT = false
function made(p) {
  if (STRICT) return false
  // дагаврын эвдэрсэн залгаа (лалуул, лчих), монгол үеэнд байдаггүй гийгүүлэгчийн хослол (чтг, хвг, дзг)
  if (/(?:уул|үүл)[аэоө]?[^аэоөуүи]|[лц][аэоө]?л[аэоө]?$|[^аэоөуүийяеё]{4}|[^лрнмвгбйаэоөуүийяеё][^хсаэоөуүийяеё]г[аэоө]|^[^аэоөуүийяеё]?[аэоөуү]{1,2}[^лрнмвгбйаэоөуүийяеё][^хсгаэоөуүийяеё]/.test(p)) return false
  const h = har(p)
  if (!h) return false
  const m = DV.exec(p)
  if (m && /(?:й|лз|гн|г[аэоө]н|г[аэоө]рд|рз|гш)[аэоө]?$/.test(p)) return m[1] === 'и' || m[1] === har(p.slice(0, m[0].lastIndexOf(m[1]) + 1))
  const m2 = DV2.exec(p)
  if (m2 && !/[^аэоөуүийяеё]{3}$/.test(p)) return m2[1] === har(p.slice(0, p.lastIndexOf('г' + m2[1])))
  const n = DN.exec(CV.test(p) ? p.slice(0, -1) : p)
  if (!n || (CV.test(p) && p.at(-1) !== h)) return false
  const x = n[1]
  return x.length > 4 && (n[2] ? n[2] === har(x) || /[жчш]$/.test(x) : true) && (has(G, x) || ['а', 'э', 'о', 'ө', 'ь', 'и'].some((v) => has(G, x + v)))
}
// Дагаврын өмнө үндсийн төгсгөлийн эгшиг үлдэх (унА-чих), гээгдэх (хар-чих), байр солих (судла- → судАл-цгаа) нь сүүлчийн хоёр гийгүүлэгчээс хамаарна
const keep = (a, b, t) => {
  const v = CV.test(a)
  if (!v && ((b === 'р' && !/[рнлг]/.test(a)) || (b === 'л' && /[цсдхтзшжч]/.test(a)) || (b === 'р' && a === 'л'))) return 'сөөлж'
  if (t === 'ч') return v ? (b === 'н' ? 'үлд' : 'гээ') : /[лнмвг]/.test(b) || (b === 'в' && a === 'р') ? 'үлд' : a === 'х' && b === 'д' ? 'сөөлж' : 'гээ'
  return v && /[рлмгв]/.test(b) ? 'гээ' : 'үлд'
}
const LONG = /(?:[аэоө]{2}|уу|үү|[аэоуүө]й|ы|ий|и[аоу]|[яеё])$/
const under = (p, h, t) => {
  if (LONG.test(p)) return [p]
  const x = p.at(-1), o = []
  if (CV.test(p)) { if ((x === h || x === 'и') && p.length > 1 && !CV.test(p.at(-2)) && (t === 'г' || keep(p.at(-3) ?? 'а', p.at(-2), t) === 'үлд' || (t === 'ц' && p.length > 5 && p.at(-2) === 'л' && has(G, p.slice(0, -2))))) o.push(p); return o }
  if (t === 'г') return o
  const y = p.at(-2)
  if (x === 'ь') return [p.slice(0, -1) + 'и']
  if (!y) return o
  if (keep(y, x, t) === 'гээ') o.push(p + h, p + 'и')
  if (CV.test(p)) return o
  const z = p.at(-3)
  if (z && !CV.test(z) && ((/[жчш]/.test(z) && y === 'и') || (!/[жчш]/.test(z) && y === h)) && keep(z, x, t) === 'сөөлж') o.push(p.slice(0, -2) + x + h)
  return o
}
// Таамаг үндэс мэддэг үндсээс нэг үсгээр л зөрж байвал бичлэгийн алдаа гэж үзнэ: буднгана- (бундгана-)
const ABC = 'абвгджзийлмноөпрстуүхцчшэяёеь', NEAR = new Map()
const near = (f) => {
  const c = NEAR.get(f)
  if (c !== undefined) return c
  const n = f.length, ok = (x) => has1(V, x + 'х') || has(G, x + 'х')
  let r = false
  for (let i = 0; !r && i < n; i++) {
    r = ok(f.slice(0, i) + f.slice(i + 1)) || (i + 1 < n && ok(f.slice(0, i) + f[i + 1] + f[i] + f.slice(i + 2)))
    for (let j = 0; !r && j < ABC.length; j++) r = (ABC[j] !== f[i] && ok(f.slice(0, i) + ABC[j] + f.slice(i + 1))) || ok(f.slice(0, i) + ABC[j] + f.slice(i))
  }
  if (NEAR.size > 20000) NEAR.clear()
  NEAR.set(f, r)
  return r
}
const full = (f, d) => {
  if (f.length < 2 || d > 7) return false
  if (has1(V, f + 'х') || (!/[ыу]$/.test(f) && has(G, f + 'х')) || ((d > 1 || f.length >= 7) && made(f) && !(near(f)))) return true // таамаг үндэс: ганц дагавартай богино үгэнд үл тооно (огойлго)
  const c = MEM.get(f)
  if (c !== undefined && !STRICT) return c
  const r = link(f, d) || (/[^аэоөуүийяеё][аэоө]$/.test(f) && f.at(-1) === har(f) && link(f.slice(0, -1), d, 1))
  if (MEM.size > 20000) MEM.clear()
  if (!STRICT) MEM.set(f, r)
  return r
}
// sh: төгсгөлийн богино эгшиг нь салгагдсан (уул-, лц-, лд-, гд-)
const link = (l, d, sh) => {
  const h = har(l)
  if (!h) return false
  const u = BACK(h) ? 'уу' : 'үү'
  const go = (n, t) => { const p = l.slice(0, -n); if (p.length < 2) return false; const k = har(p); return !!k && (l.endsWith('схий') || BACK(k) === BACK(h)) && under(p, k, t).some((f) => full(f, d + 1)) }
  if (sh || d === 0) {
    if (l.endsWith(u + 'л')) { const p = l.slice(0, -3), k = har(p); if (p.length > 1 && k && BACK(k) === BACK(h) && !CV.test(p) && [k, 'и'].some((v) => full(p + v, d + 1))) return true; return /лг$/.test(p) && full(p + k, d + 1) }
    if (/[^аэоөуүийяеё]иул$/.test(l) && full(l.slice(0, -2), d + 1)) return true // талхи-ул-
    if (/[лц]ц$|лд$|гд$/.test(l) && !(l.endsWith('гд') && !d && /гд.?$|лц.?$/.test(l.slice(0, -2)))) return go(2, 'г')
    if (sh) return false
  }
  if (l.endsWith('чих') && d === 0) return go(3, 'ч')
  if (l.endsWith('чи') && d) return go(2, 'ч')
  if (l.endsWith('цг' + h + h)) return go(4, 'ц')
  if (l.endsWith('зн' + h)) return go(3, 'ц')
  if (l.endsWith('схий')) return go(4, 'ц')
  if (l.endsWith('лг' + h)) { const p = l.slice(0, -3); if ((d || p.endsWith('у')) && /[^аэоөуүийяеё]иу?$/.test(p) && full(p.replace(/у$/, ''), d + 1)) return true; return LONG.test(p) && (full(p, d + 1) || (p.endsWith(u) && [har(p.slice(0, -2)), 'и'].some((v) => v && full(p.slice(0, -2) + v, d + 1)))) }
  return false
}
export const stem = (l) => (l.length > 5 && /(?:г[аэоө]?н[аэоө]|лз|г[аэоө]рд|й)$/.test(l) && (has1(V, l + 'х') || has1(V, l + har(l) + 'х'))) || link(l, 0)
// -гүй-тэй үгийн цаадах дагавар: азгүйдэл, боломжгүйгээс, ирэхээргүйгээр, ойлгомгүй; үндэс нь толинд байх ёстой
const PRIV = /^(.{2,}гүй)(?:г|н|д|дээ|гээс(?:ээ)?|гээр(?:ээ)?|нх|нхээ|хэн|дүү|тэй|чүүд(?:ийн|ийг|эд|ээс|ээр|тэй)?|д(?:эл|л)(?:ийн|ийг|ээс|ээр|д|тэй|ийнхээ|ээ)?|дэ(?:х|ж|в)|дээд|дсэн(?:дээ)?|дэхдээ|двэл)$/
const WILL = /^(.+х)(?:аар|ээр|оор|өөр)гүй$/
const priv = (l) => {
  const m = PRIV.exec(l), b = m ? m[1] : l
  if (!b.endsWith('гүй')) return false
  if (m && (has(G, b) || chain(b))) return true
  const a = /^(.+?)(?:([аэоө])м|м)гүй$/.exec(b)
  if (a && a[1].length > 2 && ['', ...'аэоө'].some((v) => (v ? has(G, a[1] + v + 'х') : /[аэоөиуү]$/.test(a[1]) && has(G, a[1] + 'х')))) return !a[2] || a[2] === har(a[1])
  const c = WILL.exec(b)
  return !!c && c[1].length > 3 && { а: 'аар', э: 'ээр', о: 'оор', ө: 'өөр' }[har(c[1])] === b.slice(c[1].length, -3) && has(G, c[1])
}
// Давхар тийн ялгал: зүйлтэй-дээ, ажилтай-гаасаа, ахуйнх-тай
const STACK = /^(.{2,}(?:(тай|тэй|той)(?=(?:д|г..с)(?:аа|ээ|оо)$)|(?:нх|ных)(?=т)))(?:(?:д|г..с)(аа|ээ|оо)|(тай|тэй|той))$/
const stack = (l) => { const m = STACK.exec(l); if (!m) return false; const v = (m[2] ?? '')[1], h = har(m[1]); return m[4] ? m[4][1] === (h === 'ө' ? 'э' : h) && has(G, m[1]) : m[3] === v + v && (m[1].length + 3 >= l.length || l.slice(m[1].length + 1, m[1].length + 3) === v + v || l[m[1].length] === 'д') && has(G, m[1]) }
// Улс, үндэстэн, хотын нэр + чууд/чүүд: вьетнамчууд, шотландчууд
const NATION = new Set(('америк канад мексик бразил аргентин чили перу колумб венесуэл боливи эквадор уругвай парагвай куба гаити ямайк европ азиат африк франц герман итали испани португали британи англи шотланд ирланд уэльс нидерланд голланд бельги люксембург швейцар австри польш чех словак унгар румын болгар серб хорват словени босни албани македон грек кипр турк финланд швед норвег дани исланд эстони латви литва орос украин беларусь молдав гүрж армени азербайжан казах казахстан узбек узбекистан киргиз тажик туркмен афганистан афган пакистан энэтхэг непал бангладеш шриланк мьянмар тайланд лаос вьетнам камбож малайз сингапур индонез филиппин хятад тайвань хонконг япон солонгос монгол иран ирак сири ливан израиль палестин иордан кувейт катар йемен египет ливи тунис алжир марокко судан этиоп кени уганд танзани нигери гана камерун сенегал конго ангол замби зимбабве намиби мозамбик мадагаскар австрали зеланд хавай полинез маори ' +
  'славян слав скандинав норманд баск каталон чечень татар башкир якут буриад тува халимаг ойрад хүннү сяньби түрэг уйгур манж кидан тангад ром афин спарт перс араб еврей ацтек май инк майя лондон париж берлин москва петербург пекин шанхай токио сеул вашингтон калифорни техас бостон лос-анжелес ханой улаанбаатар дархан эрдэнэт дорнод сүхбаатар хэнтий сэлэнгэ булган хөвсгөл архангай өвөрхангай баянхонгор завхан увс ховд дорноговь дундговь өмнөговь говьсүмбэр дарьганга дагестан мозамбик югослав ').split(' ').filter(Boolean))
const PEOPLE = /^(.{3,}?)(чууд|чүүд)(?:ын|ийн|ыг|ийг|ад|эд|аас|ээс|аар|ээр|тай|тэй|аа|ээ)?$/
const people = (l) => {
  const m = PEOPLE.exec(l)
  if (!m) return false
  const v = m[1].replace(/[^аоуяёыэөүеи]/g, '').replace(/и/g, '').at(-1), b = v ? /[аоуяёы]/.test(v) : false, t = l.slice(m[1].length + 4)
  return b === (m[2] === 'чууд') && !(b ? /[эи]/ : /[аы]/).test(t) && (NATION.has(m[1]) || has(P, m[1]))
}
// Товчлол ба нэгж + дагавар: НҮБ-ын, УЦС-уудыг, кВт-ын; хоёр нэрийн зураас: Хятад-Монголын, Оюун-Эрдэнэ
const TAIL = /^(?:(?:ууд|үүд)?(?:ын|ийн|ий|ны|ний|гийн|ыг|ийг|г|д|т|[аэоө]{2}[ср](?:[аэоө]{2})?|т[аэо]й(?:г[аэоө]{2}[ср]?)?|[аэоө]{2}|нх[аэоө]{2}|р[уү]{2}|л[уү]{2})?|[уү]{2}д)$/
const MORE = new Set('монакийн балгармаа чесапик либкнехт дэмчог өндөрхангай манхан'.split(' '))
// нэрийн дагавар эгшиг зохицох: Монголын, Кларкийн, Берлинээс; холимог эгшигтэй гадаад нэрт шалгахгүй
const agree = (b, e) => { const h = har(b); return !h || !(BACK(h) ? /[эө]/.test(e) || (/^ий/.test(e) && !/[гжчшькийяеё]$/.test(b)) : /[аоы]/.test(e)) }
const named = (w) => { const l = w.toLowerCase(); if (has(P, l) || MORE.has(l)) return true; if (/[аэоуүө]йн$/.test(l) && (has(P, l.slice(0, -1)) || MORE.has(l.slice(0, -1)))) return true; for (let i = l.length - 1; i > 2; i--) if (SUF.test(l.slice(i)) && agree(l.slice(0, i), l.slice(i)) && (has(P, l.slice(0, i)) || MORE.has(l.slice(0, i)))) return true; return false }
const hyphen = (w) => {
  const m = /^([^-]+)-([^-]+)$/.exec(w)
  if (!m) return false
  if (/^(?:[А-ЯӨҮЁ]{2,8}|[кМГмТ]?(?:Вт|В|Гц)|[А-ЯӨҮЁ]{2,}[а-яөүё])$/.test(m[1]) && TAIL.test(m[2])) return true
  const hb = HYPHENED.find((x) => w.startsWith(x))
  if (hb && w.length > hb.length && SUF.test(w.slice(hb.length)) && agree(hb.split('-')[1].toLowerCase(), w.slice(hb.length))) return true // Замын-Үүдийн
  return /^[А-ЯӨҮЁ][а-яөүё]{2,}$/.test(m[1]) && /^[А-ЯӨҮЁ][а-яөүё]{2,}$/.test(m[2]) && [m[1], m[2]].every((x) => named(x) || has(G, x.toLowerCase()))
}
export function spell(w) {
  if (/^(?:кВ|кВт|МВт|ГВт|МВ|дм|кПа|МПа|кДж|МГц|ГГц|кГц)$/.test(w)) return true
  if (w.includes('-') && hyphen(w)) return true
  const l = w.toLowerCase()
  if (/([аэоөуүиы])\1\1/.test(l)) return false
  if (/^клубо[ор]|^монголий|^хойт$/.test(l)) return false // клубаас, клубээр; Монголын; хойд
  if (/^(?:нохой|хоолой|царай|дугуй|байцай|ханцуй|малгай|туурай|давирхай|батарей|батерей|архей)ны/.test(l)) return false // нохойн
  if (l.length < 8 && has1(B, l)) return false
  if (has(G, l)) return true
  if (chain(l) || (l.length > 4 && stem(l)) || priv(l) || stack(l) || people(l)) return true
  if (w === l) return false
  return named(l)
}
// Толинд байгаа үндэстэй эсэх: таамаг үндэст (made) тулгуурласан хэлбэрийг зөв гэж зөвшөөрөх ч санал болгохгүй
export const sure = (w) => { STRICT = true; try { return spell(w) } finally { STRICT = false } }
// Зураастай оноосон нэр
export const HYPHENED = ('Баян-Өлгий Замын-Үүд Баруун-Урт Баян-Овоо Баян-Уул Баян-Уянга Баян-Өндөр Баян-Адарга Баян-Агт Баян-Айраг Баян-Далай Баян-Жаргалан Баян-Мөнх Баян-Өнжүүл Бат-Өлзий Бат-Ширээт Бат-Очир Бат-Эрдэнэ Бат-Оргил Бат-Уул Бат-Үүл Бат-Амгалан ' +
  'Гурван-Эс Их-Уул Их-Хэт Их-Тамир Нарийн-Тээл Өмнө-Говь Өвөр-Хангай Сайхан-Овоо Сайн-Ойдов Тариат-Уул Төв-Уул Улаан-Уул Улаан-Од Хар-Ус Хөх-Уул Цагаан-Овоо Цагаан-Уул Цагаан-Үүр Цэнхэр-Мандал Чандмань-Өндөр Эрдэнэ-Очир Эрдэнэ-Уул Мөнх-Эрдэнэ Мөнх-Оргил Мөнх-Очир Ган-Эрдэнэ Ган-Очир Энх-Амгалан Энх-Оргил Энх-Тайван Алтан-Очир Алтан-Уул Дэлгэр-Өлзий Өлзий-Орших Өнөр-Эрдэнэ').split(' ')
// Үндсэн давтамжийн санд нэмэх үгс: [үг, тоо]
export const freqAdd = () => zlib.brotliDecompressSync(fs.readFileSync(new URL('./freq.tsv.br', import.meta.url))).toString('utf8').split('\n').filter(Boolean).map((l) => { const [w, n] = l.split('\t'); return [w, +n] })
