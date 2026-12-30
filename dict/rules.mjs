// Өөрийн толины дүрэм (туршилт): үгийн бүтцийн шалгуур, нэрийн нөхцөл, үйл үгийн хувилал.
// Монгол хэлний зөв бичгийн дүрмээр бичсэн; өөр толиос үг, дүрмийн файл аваагүй.
const VOWEL = /[аэиоуөүяеёюый]/, LONG = /(?:аа|ээ|оо|өө|уу|үү|ий|ай|эй|ой|уй|үй|юу|юү|яа|еэ|еө|ёо|иа|иу|ио|иэ)$/
const FREE = /[дтзжцчсшх]/ // заримдаг: эгшиггүй байж чадна. Эгшигт: м н г л б в р
const isV = (c) => !!c && VOWEL.test(c)

// Эгшиг зохицол: а э о ө-ийн аль нь залгах вэ
let force = null // харь үгэнд: парламент → парламентад, парламентын
export const withHarmony = (h, f) => { const o = force; force = h; try { return f() } finally { force = o } }
export function harmony(w) {
  if (force) return force
  const v = [...w].filter((c) => 'аэоөуүяеёюы'.includes(c))
  for (let i = v.length - 1; i >= 0; i--) {
    const c = v[i]
    if (c === 'а' || c === 'у' || c === 'я' || c === 'ы') return 'а'
    if (c === 'о' || c === 'ё') return 'о'
    if (c === 'ө') return 'ө'
    if (c === 'э' || c === 'ү') return 'э'
    if (c === 'е') return v[i - 1] === 'ө' ? 'ө' : 'э' // үе, өвөе
  }
  return /ю/.test(w) ? 'а' : 'э' // юм → юмаар; бичиг, жил: зөвхөн и
}
// Харь үгийн бүтэц: к, п, ф, щ; гийгүүлэгчийн дараах е; а ба о, эр ба эм эгшиг хольсон
export const foreign = (w) => /[кпфщ]|[бвгджзлмнрстхцчш]е|а[^аэоөуүи]*о(?!о)|о[^аэоөуү]*а(?!а)/.test(w) || (/[ао]/.test(w) && /[эөү]/.test(w))
// Нэр үгийн нөхцөлийн эгшиг: харь үгэнд эр эгшиг байвал тэр нь давамгайлна (концертоор, агентаас, автобусоор)
export function nounHarmony(w) {
  if (force) return force
  if (w === 'ес') return 'ө'
  if (/[кпфщ]|[бвгджзлмнрстхцчш]е|а[^аэоөуүи]*о(?!о)|о[^аэоөуү]*а(?!а)/.test(w) && !/[эөү]/.test(w)) { const m = w.match(/[ао]/g); if (m) return m.at(-1) }
  return harmony(w)
}
const back = (h) => h === 'а' || h === 'о'
const A = (s, h) => s.replace(/A/g, h).replace(/U/g, back(h) ? 'у' : 'ү')

// Балархай эгшиг гээгдэх: газар→газр-, эрдэм→эрдм-, ажил→ажл-; монгол, эхнэр хэвээр
let light = false // үйл үгээс үүссэн, олон тооны хэлбэрт хэт урт нөхцөл давхарлахгүй
let keep = false // гээгдүүлэхгүй: авах→авахын, хятад→хятадын
export function dropFleeting(w) {
  if (keep) return w
  const m = /^(.*)([бвгджзклмнпрстхцчшфщ])([аэоөи])([бвгджзлмнрстхцчш])$/.exec(w)
  if (!m || !/[аэиоуөүяеёюы]/.test(m[1])) return w
  const [, a, c, v, d] = m
  if (d === 'х' || foreign(w)) return w // гарахаас, автоматаас
  if (/рхад$/.test(w)) return w // дархадаас; харин алдагсдаар, дамчдаас, нөхдөд
  if (v === 'и' && !/[жчш]/.test(c)) return w
  if (!FREE.test(c) && !isV(a.at(-1))) return w
  if (c === 'г' && (v === 'а' || v === 'о')) return w // §30 ялгах эгшиг: дуган→дуганууд, хаган→хаганы
  if (c === 'н') return w // чанар→чанарын; ангилал→ангиллын
  if (v === 'и' && d === 'н' && c !== 'ч') return w // машин→машины, харин малчин→малчны
  if (FREE.test(c) && FREE.test(a.at(-1) ?? '') && !(/[тч]/.test(c) && /[сх]$/.test(a)) && !/хт[аэоө]н$/.test(w)) return w // хөгжсөн→хөгжсөнөөр, нөхцөл→нөхцөлийг
  return a + c + d
}
// Эгшгээр эхэлсэн нөхцөл (Aас, Aар, AA)
function addV(w, suf, h) {
  if (LONG.test(w)) return w + 'г' + A(suf, h)
  if (/ь$/.test(w)) return w.slice(0, -1) + 'и' + A(suf, h).slice(1)
  if (/и$/.test(w)) return w + A(suf, h).slice(1)
  if (/[яеё]$/.test(w)) return w + A(suf, h).slice(1)
  if (/[аэоө]$/.test(w)) return w.slice(0, -1) + A(suf, h)
  return dropFleeting(w) + A(suf, h)
}
const soft = (b, h) => !back(h) || /[жчшгкщиь]$/.test(b)
function gen(w, h) {
  if (/й$/.test(w)) return [w + 'н']
  if (LONG.test(w)) return [w + 'гийн']
  if (/[ьи]$/.test(w)) return [w.slice(0, -1) + 'ийн']
  if (/[яеё]$/.test(w)) return [w + (/е$/.test(w) ? 'ийн' : w.at(-1) === 'я' ? 'гийн' : 'гийн'), w.slice(0, -1) + (back(h) ? 'ын' : 'ийн')].slice(0, /е$/.test(w) ? 1 : 2)
  const b = /[аэоө]$/.test(w) ? w.slice(0, -1) : dropFleeting(w)
  if (/н$/.test(w)) return [b + (back(h) ? 'ы' : 'ий')]
  return [b + (soft(b, h) && !(b !== w && /[аоэө]$/.test(w) && back(h) && /[гк]$/.test(b)) ? 'ийн' : 'ын')]
}
function acc(w, h) {
  if (/й$/.test(w) || LONG.test(w)) return [w + 'г']
  if (/[ьи]$/.test(w)) return [w.slice(0, -1) + 'ийг']
  if (/е$/.test(w)) return [w + 'ийг']
  if (/[яё]$/.test(w)) return [w + 'г']
  const b = /[аэоө]$/.test(w) ? w.slice(0, -1) : dropFleeting(w)
  return [b + (soft(b, h) && !(/[аоэө]$/.test(w) && back(h) && /[гк]$/.test(b)) ? 'ийг' : 'ыг')]
}
function dat(w, h, seen) {
  if (/[дтзжцчсшх]ь$/.test(w)) return [w.slice(0, -1) + 'ид'] // §32 ботид
  if (isV(w.at(-1)) || /[ьй]$/.test(w)) return [w + 'д']
  const c = w.at(-1), p = w.at(-2)
  if (/[гк]/.test(c)) return [w + 'т']
  if (c === 'р') { const o = [w + 'т', w + 'д']; const k = o.map((x) => seen?.(x) ?? 1); return k[0] >= 8 * k[1] ? [o[0]] : k[1] >= 8 * k[0] ? [o[1]] : o }
  if (c === 'с') return isV(p) ? [w + 'т', w + h + 'д'].slice(0, w.length < 4 ? 2 : 1) : [w + h + 'д']
  if (/[мнлбвпф]/.test(c)) return [w + 'д']
  const b = dropFleeting(w)
  if (/[жчш]/.test(c)) return [b + 'ид'] // §27
  return [b + h + 'д']
}
// Тийн ялгалын хэлбэрүүд. n: далд н-тэй (мод→модны), g: далд г-тэй (байшин→байшингийн)
export function cases(w, opt = {}) {
  const old = keep, ol = light
  keep = opt.keep ?? old
  light = opt.light ?? ol
  try { return cases0(w, opt) } finally { keep = old; light = ol }
}
function cases0(w, { n = false, g = false, d = n, a = n, seen, ch = !/[аэоөй]гч$/.test(w), uu = true } = {}) {
  const h = nounHarmony(w), o = [], put = (...x) => o.push(...x), y = back(h)
  const self = (f) => { // хамаатуулах
    if (/(ын|ийн|ы|ий|йн)$/.test(f)) return f.replace(/(ы|ий)$/, '$1н') + 'х' + h + h
    return null
  }
  const G = gen(w, h), hid = n && !/н$/.test(w)
  const only = n === 2 // далд н нь давамгай: хуудасны, гудамжны; хуудсын биш
  const gs = hid && only ? [] : [...G]
  if (hid) gs.push((/ь$/.test(w) ? w.slice(0, -1) + 'и' : dropVowelFor(w)) + (y ? 'ны' : 'ний'))
  if (g && /н$/.test(w)) gs.push(w + 'гийн')
  // байрны, байрныхаа, байрных(ыг), байрныхан
  for (const x of gs) {
    const k = x + 'х', e = h === 'э' || h === 'ө' ? h : h
    put(x, self(x), k)
    if (light) put(k + 'т' + (e === 'ө' ? 'э' : e) + 'й', k + e + 'д') // амьтдынхтай
    else put(x + 'д', x + 'д' + h + h) // хоёрынд, найзындаа
    if (/н$/.test(w) || !light) put(k + e + e)
    if (!light) put(k + e + e, k + 'т', k + 'д' + e + e, k + (y ? 'ыг' : 'ийг'), k + (y ? 'ын' : 'ийн'), k + (y ? 'ыг' : 'ийг') + e + e, k + e + e + 'с', k + e + e + 'р', k + e + 'н', k + 'н' + (y ? 'ы' : 'ий'), k + 'н' + (y ? 'ыг' : 'ийг'), k + e + 'нд', k + e + 'нд' + e + e, k + 'н' + (y ? 'ы' : 'ий') + 'х' + e + e, k + e + 'д', k + 'т' + (e === 'ө' ? 'э' : e) + 'й' + 'г' + e + e, k + e + 'нт' + (e === 'ө' ? 'э' : e) + 'й')
  }
  const ac = acc(w, h)
  if (g && /н$/.test(w)) ac.push(w + 'г')
  for (const x of ac) put(x, /[ыи]й?г$/.test(x) ? x.slice(0, -1) + (y ? '' : '') + 'г' + h + h : x + h + h)
  const ds = dat(w, h, seen)
  if (d && !/н$/.test(w)) ds.push((/ь$/.test(w) ? w.slice(0, -1) + 'и' : /[аэоөиуүйяеё]$/.test(w) ? w : dropFleeting(w) + h) + 'нд')
  if (/[аэоө]д$/.test(ds.at(-1)) || /[дтзсцхжчш]$/.test(w)) put(w + 'д' + h + h, /с$/.test(w) && w + 'т' + h + h) // явахдаа, багшдаа; явахтаа биш
  for (const x of ds) if (/[^аэоө][аэоө]д$/.test(x) && x.length === w.length + 2) put(x) // хотод → хотдоо; хотодоо биш
  else put(x, !/[жчш]ид$/.test(x) && x + h + h) // зам дахь салж бичигдэнэ (замдах биш); уншигчдаа (уншигчидаа биш)
  if (ch && /[жчш]$/.test(w)) put(w + 'инд', w + 'ин') // зуушинд, бүрхэвчинд
  if (uu && /уу$|үү$/.test(w)) put(w + 'нд', w + 'н' + (y ? 'ы' : 'ий'), w + 'н') // чинжүүнд, нуруун
  const ab = hid && only ? [] : [addV(w, 'AAс', h)]
  if (a && !/н$/.test(w)) ab.push((/ь$/.test(w) ? w.slice(0, -1) + 'и' : dropVowelFor(w)) + A('нAAс', h))
  if (g && /н$/.test(w)) ab.push(w + A('гAAс', h))
  for (const x of ab) put(x, x + h + h)
  const ins = [addV(w, 'AAр', h)]
  if (g && /н$/.test(w)) ins.push(w + A('гAAр', h))
  for (const x of ins) put(x, x + h + h)
  put(addV(w, 'AA', h))
  if (g && /н$/.test(w)) put(w + 'г' + h + h)
  const t = h === 'ө' ? 'э' : h
  for (const x of ['т' + t + 'й', 'гүй']) {
    const k = x === 'гүй' ? 'э' : h
    put(w + x)
    if (!/гүй$/.test(w) && (x !== 'гүй' || !light)) put(w + x + 'г', w + x + 'д', w + x + 'н', w + x + 'г' + k + k, w + x + 'г' + k + k + 'р', w + x + 'г' + k + k + 'р' + k + k, w + x + 'г' + k + k + 'с')
  }
  if (!light) put(w + 'гүйчүүд', w + 'л' + t + 'г')
  return o.filter(Boolean)
}
// Далд н-ийн өмнө: ус→усн-, мөнгө→мөнгөн-, газар→газрн- биш газарн-
const dropVowelFor = (w) => w
export function plurals(w, opt = {}) {
  const o = plurals0(w, opt), { seen } = opt
  if (!seen || o.length < 2) return o
  // Олон тооны хоёр хувилбараас хэрэглэдгийг нь: онгоцууд (онгоцнууд биш)
  const c = o.map((x) => seen(x) + seen(x + 'ын') + seen(x + 'ийн') + seen(x + 'ыг') + seen(x + 'ийг')), top = Math.max(...c)
  return top ? o.filter((x, i) => c[i] >= top / 20) : o.filter((x) => !/н[уү][уү]д$/.test(x) || o.length === 1 || !o.some((y) => y.length < x.length))
}
function plurals0(w, { n = false, g = false, pl = true } = {}) {
  if (!pl) return []
  const h = nounHarmony(w), u = back(h) ? 'ууд' : 'үүд', o = []
  if (LONG.test(w) || /й$/.test(w)) o.push(w + 'н' + u)
  else if (/[ьи]$/.test(w)) o.push(w.slice(0, -1) + 'и' + u.slice(1), w.replace(/ь$/, 'и') + 'н' + u)
  else if (/[яеё]$/.test(w)) o.push(w + u.slice(1), w + 'н' + u) // §13 үеүд, биеүд
  else if (/[аэоө]$/.test(w)) o.push(w.slice(0, -1) + u, w + 'н' + u)
  else o.push(dropFleeting(w) + u)
  if (n && !/н$/.test(w)) o.push(w + 'н' + u)
  if (/[аэоө]н$/.test(w) && w.length > 3) o.push(w.slice(0, -1) + 'д')
  if (g && /н$/.test(w)) o.push(w + 'г' + u) // байшингууд
  if (/ч$/.test(w)) o.push(w + 'ид')
  if (/чин$/.test(w)) o.push(w.slice(0, -1) + 'д')
  if (/[аэоө]$/.test(w) || LONG.test(w)) o.push(w + 'с')
  return o
}
export function nounForms(w, opt = {}) {
  const o = [w, ...cases(w, opt)]
  for (const p of plurals(w, opt)) o.push(p, ...cases(p, { light: true }))
  return o
}

// Үйл үг: үндсийг нэр үйл (-х)-аас гаргана
export function verbStem(inf) {
  if (!/х$/.test(inf)) return null
  const b = inf.slice(0, -1)
  if (!isV(b[0]) && !VOWEL.test(b.slice(1, -1)) && !LONG.test(b)) return null // бах, нэх: үндэс нь эгшиггүй болно
  if (LONG.test(b)) return { s: b, t: 'L' } // суу-, хий-
  // §31 давхар гийгүүлэгчийн дараа, §32 заримдгийн дараа «и» хэвээр: орхи-, туурви-, зохи-; §33 шуугьсан, харьсан
  if (/[яеё]$|[хк]и$/.test(b) || /[^аэиоуөүяеёюый][бвглмнр]и$/.test(b) || (/ги$/.test(b) && !/[аоуя]/.test(b))) return { s: b, t: 'Y' }
  if (/[жчш]и$/.test(b)) return { s: b.slice(0, -1), t: 'C', i: true } // бич-, унш-
  if (/и$/.test(b)) return { s: b.slice(0, -1), t: 'S' } // ярь-, харь-
  if (/[аэоө]$/.test(b)) return { s: b.slice(0, -1), t: 'C' }
  return null
}
// Гийгүүлэгчээр эхэлсэн нөхцөлийн өмнөх үндэс: эхл→эхэл, ажилл→ажилла, унш→унш
const c0 = (s) => s.at(-1)
export function preC(v, h, suf, seen) {
  const { s, t } = v
  if (t === 'L' || t === 'Y') return [s]
  if (t === 'C' && c0(s) === 'н' && isV(s.at(-2))) return [s + h] // санана, хянана
  if (t === 'C' && c0(s) === 'г' && isV(s.at(-2))) { // дагасан, харин өгсөн, тэгсэн
    const n = (b) => seen ? seen(b + A('сAн', h)) + seen(b + 'ж') + seen(b + 'ч') + seen(b + A('дAг', h)) : 0
    if (!n(s) && !n(s + h) && (h === 'э' || h === 'ө')) return [s] // тэгсэн, өгсөн
    return n(s) > 3 * n(s + h) ? [s] : [s + h]
  }
  if (t === 'S') return [/^[нвлм]/.test(suf) && suf !== 'вAл' ? s + 'и' : s + 'ь']
  const e = v.i ? 'и' : h, c = s.at(-1), p = s.at(-2)
  if (isV(p) || !p) return /[шжч]/.test(c) && /^[нв]$/.test(suf) ? [s + e] : [s]
  // Хоёр гийгүүлэгчээр төгссөн
  // §18 заримдаг + заримдаг: ихэслээ, бэхэжсэн (с, х + т, ч-д заавал биш)
  if (/^н/.test(suf) && /[сх]/.test(p) && /[тч]/.test(c)) return [s + e] // устана, хэмхчинэ
  if (FREE.test(c) && FREE.test(p)) { const x = s.slice(0, -1) + (/[жчш]/.test(p) ? 'и' : h) + c; return /[сх]/.test(p) && /[тч]/.test(c) ? (seen ? [s, x] : [s]) : [x] } // устдаг
  if (FREE.test(c)) return /^н/.test(suf) ? [s + e] : /^[гмв]/.test(suf) ? [s, s + e] : [s]
  if (c === p || c === 'г' || c === 'н') return [s + e] // §24 ялгах эгшиг: агнасан, бужигнадаг
  if (/[вбм]/.test(c)) return [s + e] // холбосон, дүрвэсэн, цэлмэсэн
  if (c === 'л' && (!FREE.test(p) || dropFleeting(s.slice(0, -1)) !== s.slice(0, -1))) return [s + e] // үндэслэсэн, харин хагасалсан, уламжилсан; §38 хаяглалаа, нэрлэсэн; заримдагийн дараа: дансалсан
  const before = s.slice(0, -1) + (/[жчш]/.test(p) ? 'и' : h) + c, after = s + e
  if (FREE.test(p) && isV(s.at(-3))) return [before]
  const k = seen ? [seen(before + A('сAн', h)) + seen(before + 'ж') + seen(before + A('дAг', h)), seen(after + A('сAн', h)) + seen(after + 'ж') + seen(after + A('дAг', h))] : [1, 1]
  return k[0] > 3 * k[1] ? [before] : k[1] > 3 * k[0] ? [after] : [before, after]
}
function addVv(v, suf, h) {
  const x = A(suf, h)
  if (v.t === 'L') return v.s + 'г' + x
  if (v.t === 'Y') return v.s + x.slice(1) // хаяад, зохиод
  if (v.t === 'S') return v.s + 'и' + x.slice(1)
  return v.s + x
}
export function verbForms(inf, { seen, depth = 0 } = {}) {
  const v = verbStem(inf)
  if (!v) return []
  const h = /.[^аэоөуү]хийх$/.test(inf) ? 'э' : harmony(inf.slice(0, -1)), o = [inf], put = (...x) => o.push(...x), e = v.i ? 'и' : h
  const C = (suf) => preC(v, h, suf, seen).map((b) => b + A(suf, h))
  const short = (x) => (v.t === 'L' || v.t === 'Y' ? v.s + x : v.t === 'S' ? v.s + 'и' + x : v.s + e + x)
  // Тодотгол нэр мэт нөхцөл авдаг: явсан, явдаг, явах, явагч
  const past = C('сAн'), hab = C('дAг')
  for (const x of [...past, ...hab]) put(x, ...cases(x, { light: true }))
  put(...cases(inf, { keep: true, light: true }))
  for (const x of past) put(x + 'гүй', x.slice(0, -1) + 'нгүй', x + 'г' + h + h + 'р')
  for (const x of [...past, ...hab, addVv(v, 'AA', h)]) for (const y of ['', 'г', 'д', 'н', 'дээ', 'гээ', 'гээс', 'гээр', 'тэй', 'гээрээ']) put(x + 'гүй' + y)
  put(...(depth > 1 ? [short('гч'), ...cases(short('гч'), { light: true })] : nounForms(short('гч'), { light: true })))
  put(...C('нA'), ...C('лAA'), short('в'), short('н'))
  const j = preC(v, h, 'ж', seen).flatMap((b) => {
    if (v.t !== 'C' || isV(b.at(-1))) return [b + 'ж']
    if (/с$/.test(b)) return [b + e + 'ж'] // §40: дасаж, нисэж
    if (/[рвг]$/.test(b)) { // §40: олон үетэй, урт эгшигтэй р → ч; богино ганц үе, в, г → ж (гарч, хүрч, сурч, авч, өгч)
      const k = seen ? [seen(b + 'ж'), seen(b + 'ч')] : [0, 0]
      if (k[0] > 3 * k[1]) return [b + 'ж']
      if (k[1] > 3 * k[0]) return [b + 'ч']
      return [b + (/р$/.test(b) && (LONG.test(b.slice(0, -1)) || (b.match(/[аэоөуүиеёюя]+/g) ?? []).length > 1) ? 'ч' : 'ж')]
    }
    return /[дтзжцчсшх]$/.test(b) && !/[дсзх]$/.test(b) ? [b + e + 'ж'] : [b + 'ж']
  })
  if (v.t === 'C' && /с$/.test(v.s)) j.push(v.s + e + 'ж')
  // тооцжээ, багтжээ, дайрчээ
  if (v.t === 'C' && !isV(v.s.at(-2)) === false && /[дтзцшхжч]$/.test(v.s)) put(v.s + 'жээ')
  if (v.t === 'C' && FREE.test(v.s.at(-1)) && !isV(v.s.at(-2))) put(v.s + 'жээ', v.s + e + 'ж')
  put(...j, ...j.map((x) => x + h + h), ...j.map((x) => x + (h === 'ө' || h === 'э' ? 'ээ' : 'ээ')))
  put(addVv(v, 'AAд', h), addVv(v, 'AAгүй', h), addVv(v, 'AAч', h), addVv(v, 'AAчгүй', h), addVv(v, 'AAрAй', h).replace(/рөй$/, 'рэй').replace(/өөрэй$/, 'өөрэй'), addVv(v, 'AA', h), addVv(v, 'AAсAй', h).replace(/сөй$/, 'сэй'), addVv(v, 'UUштAй', h).replace(/төй$/, 'тэй'), addVv(v, 'UUзAй', h), addVv(v, 'AAстAй', h))
  const aa = addVv(v, 'AA', h)
  put(...cases(aa, { light: true }))
  put(short('вч'), ...C('сUгAй').map((x) => x.replace(/өй$/, 'эй')), ...C('гAAч'))
  if (v.t === 'S') put(v.s + 'и' + 'л' + h + h, v.s + 'и' + 'м' + h + h + 'р', v.s + 'и' + 'м' + h + 'гц', v.s + 'ив' + h + 'л')
  for (const b of preC(v, h, 'вAл', seen)) put(b + (/[влм]$/.test(b) ? 'б' : 'в') + h + 'л', ...(/м$/.test(b) ? [b + 'б' + h + 'л'] : []))
  if (v.t === 'C' && FREE.test(v.s.at(-1))) put(v.s + 'в' + h + 'л', v.s + e + 'в' + h + 'л') // хандвал, өөрчлөгдвөл
  put(...C('сAAр'), ...C('мAAргүй'), short('шгүй'), short('хуйц').replace(/уйц$/, back(h) ? 'уйц' : 'үйц'), short('хл' + h + h + 'р'), ...past.map((x) => x + 'чл' + h + 'н'))
  if (FREE.test(v.s.at(-1)) || /[лр]$/.test(v.s)) put(v.s + 'шгүй')
  if (depth < 2) put(short('лт') + h + 'т', short('лгүй') + 'гээр') // зорилтот, хэмжилгүйгээр
  // нэр болгох -лт, -гсад: текстэд тааралдсаныг л
  put(short('х') + h + h + 'ргүй') // үзэхээргүй
  for (const x of [short('лт'), short('гс' + h + 'д')]) if (/с.д$/.test(x) || inf.length > 5 ? depth < 1 : seen && [x, x + (back(h) ? 'ын' : 'ийн'), x + (back(h) ? 'ыг' : 'ийг'), x + h + 'д'].some((y) => seen(y))) put(x, ...cases(x, { light: true }))
  put(...C('мAAр'), ...C('мAгц'), ...C('тAл'), ...C('мAгцAA'), short('хAA').replace('A', h).replace('A', h), short('хгүй'), short('лгүй'), short('нгAA').replace(/A/g, h), short('нгUUт').replace(/U/g, back(h) ? 'у' : 'ү'), short('лт' + 'ай').replace(/ай$/, h === 'ө' ? 'эй' : h + 'й'))
  put(...cases(short('хгүй'), { light: true }), short('хгүйгээр'))
  if (/чих[аэоө]х$/.test(inf)) for (const y of ['д', 'рай', 'сай', 'ч', 'гүй']) put(inf.slice(0, -4) + 'х' + h + h + y.replace('ай', h === 'ө' ? 'эй' : h + 'й')) // явчихах → явчхаад
  put(short(back(h) ? 'нгуут' : 'нгүүт') + h + h) // тавингуутаа
  // Захиран хүсэх: явъя, хийе, ярья; яв, хий
  if (v.t === 'Y') put(v.s + (h === 'а' ? 'я' : h === 'о' ? 'ё' : 'е'))
  else if (v.t === 'L') put(v.s.replace(/й$/, '') + (h === 'а' ? 'я' : h === 'о' ? 'ё' : 'е'), v.s + (h === 'а' ? 'я' : h === 'о' ? 'ё' : 'е'))
  else for (const b of v.t === 'S' ? [v.s] : preC(v, h, 'сAн', seen)) put(b + (isV(b.at(-1)) ? '' : v.t !== 'S' && back(h) ? 'ъ' : 'ь') + (h === 'а' ? 'я' : h === 'о' ? 'ё' : 'е')) // явъя, ярья, хүргэе
  put(...(v.t === 'L' || v.t === 'Y' ? [v.s] : v.t === 'S' ? [v.s + 'ь'] : isV(v.s.at(-2)) ? [v.s] : preC(v, h, 'сAн', seen)))
  put(...C('тUгAй').map((x) => x.replace(/өй$/, 'эй')), short('гт' + (back(h) ? 'ун' : 'үн')), short('г'))
  if (depth < 2) { // хэв, байдал: явуулах, хийгдэх, ярилцах, явчих, явцгаах
    const X = back(h) ? 'а' : 'э', next = []
    if (depth < 1) next.push((v.t === 'Y' ? (/и$/.test(v.s) ? v.s + (back(h) ? 'ул' : 'үл') : v.s + (back(h) ? 'ул' : 'үл')) : v.t === 'L' ? v.s + 'лг' : v.t === 'S' ? v.s + 'иул'.replace('иу', back(h) ? 'иу' : 'иү') : v.s + (back(h) ? 'уул' : 'үүл')) + (v.t === 'L' ? h : X) + 'х')
    if (depth < 1) { // амраах, агшаах, хаягдуулах: текстэд тааралдсаныг л
      const hot = (b) => !seen || ['х', 'ж', 'н', 'сан', 'сэн', 'сон', 'сөн', 'даг', 'дэг', 'дог', 'дөг', 'гаад', 'гээд', 'в'].some((x) => seen(b + x))
      if (v.t === 'C' && hot(v.s + h + h)) next.push(v.s + h + h + 'х')
      if (v.t === 'C') for (const g of ['г', 'лг', 'рг']) if (hot(v.s + g + h)) next.push(v.s + g + h + 'х')
    }
    if (depth < 1 && inf.length > 5) put(short('м')) // тайвшрам, төөнөм
    put(short('мтг') + (h === 'а' ? 'ай' : h === 'о' ? 'ой' : 'ий'))
    if (depth < 1 || !/гд.х$/.test(inf)) next.push(short('гд') + h + 'х')
    if (depth < 1) for (const k of ['лц', 'лд']) { const b = short(k); if (!seen || [b + h + 'х', b + h + 'н', b + 'с' + h + 'н', b + 'д' + h + 'г', b + h + 'ж', b + 'ж', b + h + h + 'д'].some((x) => seen(x))) next.push(b + h + 'х') }
    for (const b of preC(v, h, 'чих', seen)) { for (const y of ['д', 'рай', 'сай', 'ч', 'гүй']) put(b + 'чх' + h + h + y.replace('ай', h === 'ө' ? 'эй' : h + 'й')) // явчхаад
      put(b + 'чих', ...cases(b + 'чих', { keep: true, light: true })); next.push(b + 'чих' + h + 'х') }
    for (const b of preC(v, h, 'цгAA', seen)) next.push(b + 'цг' + h + h + 'х')
    if (depth < 1) next.push(short('гд') + (back(h) ? 'уулах' : 'үүлэх')) // сонсогдуулах
    for (const x of next) put(...verbForms(x, { seen, depth: depth + (/чих[аэоө]х$|гд(?:уу|үү)л[аэоө]х$|цг(аа|ээ|оо|өө)х$/.test(x) ? 2 : 1) }))
  }
  return o
}

// Үг бүтээх дагавар (§38, §39, §41, §42): нэрээс, үйл үгээс
export function derive(w) {
  const h = harmony(w), o = [], X = back(h) ? 'а' : 'э', y = back(h), g = w.replace(/ь$/, 'и')
  if (!/х$/.test(w) || !isV(w.at(-2)) || w.length < 4) {
    o.push([g + 'л' + h + 'х', 'v']) // хаяглах, ханилах, тоолох
    if (/с$/.test(w)) o.push([w + 'т' + h + 'х', 'v'], [w + 'т', 'n']) // хөөстөх, сэвст
    else o.push([(/[аэоө]$/.test(w) ? w : dropFleeting(w)) + (isV(w.at(-1)) ? 'т' + h + 'х' : 'д' + h + 'х'), 'v'], [w + 'т', 'x'])
    for (const e of ['ч', 'чин', 'л' + h + 'г', 'рх' + h + 'г', 'х' + h + 'н', 'т' + h + 'н', 'вт' + h + 'р', 'с' + h + 'г', 'нц' + h + 'р', 'чл' + h + 'л']) o.push([w + e, 'n'])
    if (/н$/.test(w)) o.push([w.slice(0, -1) + 'д' + h + 'х', 'v'], [w.slice(0, -1) + 'с' + h + 'х', 'v']) // өргөн → өргөдөх, нарийн → нарийсах
    o.push([w + 'жих', 'v'], [dropFleeting(w) + h + 'рх' + h + 'х', 'v'], [dropFleeting(w) + h + 'рх' + (y ? 'уу' : 'үү'), 'n'], [w === 'хоёр' ? 'хоёул' : (/[аэоө]$/.test(w) ? w.slice(0, -1) : dropFleeting(w)) + (y ? 'уул' : 'үүл'), 'n']) // бэхжих, аймгархах, омгорхуу, хоёул
    o.push([w + 'гүйдэх', 'v'], [w + 'гүйдэл', 'n']) // нойргүйдэл, замбараагүйдэл
    if (/ь$/.test(w)) o.push([g + 'у', 'n'])
    return o
  }
  const v = verbStem(w)
  if (!v) return o
  const L = v.t === 'L' || v.t === 'Y', e = v.i ? 'и' : h, b = L ? v.s : v.t === 'S' ? v.s + 'и' : v.s
  if (v.t === 'C') for (const k of preC(v, h, 'сAн')) o.push([k + 'л' + h + 'г' + h, 'n'], [k + 'лт', 'n']) // бодлого, зарлага
  else o.push([b + 'лг' + h, 'n']) // буулга, зорилго
  const q = v.t === 'C' ? v.s + e : b
  o.push([q + 'мт', 'x'], [q + 'мтгай'.replace(/а/, X), 'n'], [q + 'лт', 'n'], [q + 'л', 'n'], [q + 'мж', 'n'], [q + 'м' + h + 'л', 'n'], [q + 'лц', 'n'], [q + 'с', 'n'], [q + 'г', 'n'], [q + 'м', 'x'], [q + 'нги', 'n'], [q + 'мх' + h + 'й', 'n'])
  o.push([v.t === 'C' ? v.s + (y ? 'уур' : 'үүр') : v.t === 'S' ? v.s + (y ? 'иур' : 'иүр') : b + (y ? 'ур' : 'үр'), 'n'])
  for (const k of v.t === 'C' ? preC(v, h, 'вAр') : [q]) o.push([k + 'в' + h + 'р', 'n'], [k + 'д' + h + 'л', 'n'])
  return o
}

// Монгол үгийн бүтэц: шинэ үгийг санд оруулахын өмнөх шалгуур. Зөв бол null, буруу бол шалтгаан
export function badShape(w) {
  if (!/^[а-яөүё]+$/.test(w)) return 'үсэг'
  if (!/[аэиоуөүяеёюы]/.test(w)) return 'эгшиггүй'
  if (/^(програм(?!м)|нилээ|нөхцл|идэвхи(?!й[нгл])|чадавхи(?!й[нг])|ихэнхи(?!й[нг])|дэбют|дэбүт|оффис|бизнесмэн|оношлого|билэгдэл|хүртлэх|авж|гэхчилэн|ямарч|яахав|мёнь|юмсан|кирил$|кирил[аиы]|зөвлөлгөө|бишүү(?!рх)|хуудсын|диабетаас|шэнээр$|хуулинд|номны$|таньд(?:аа)?$|таньта|унийн$|нэрний$|юмдаа|байнуу|байнаа|болноо|украйн|ноёдууд)/.test(w)) return 'түгээмэл алдаа'
  if (/^[ьъыв]?[ьъы]/.test(w) || /^ы/.test(w)) return 'эхлэл'
  if (/(.)\1\1/.test(w)) return 'гурван ижил үсэг'
  if (/[ьъ][ьъыий]/.test(w)) return 'тэмдэг'
  if (/[аоу]/.test(w) && /[өү]/.test(w)) return 'эр эм эгшиг холилдсон'
  if (/[аоу]/.test(w) && /э/.test(w)) return 'эр эм эгшиг холилдсон'
  if (/[аэоөуүы][ьъ]|[аэоөуү]ы|ы[аэоөуүи]/.test(w)) return 'эгшгийн дараалал'
  if (/[аэоө][уү]|[уү][аэоө]|а[эоө]|э[аоө]|о[аэө]|ө[аэо]/.test(w)) return 'эгшгийн дараалал'
  if (/[пфкщ]/.test(w)) return 'харь үсэг'
  if (/^[бвгджзлмнрстхцчш]{2}/.test(w)) return 'эхний давхар гийгүүлэгч'
  if (/[бвгджзлмнрстхцчш]{4}/.test(w)) return 'гийгүүлэгчийн бөөгнөрөл'
  if (/[^у]сч(ээ)?$/.test(w) && w !== 'оросч' && w !== 'загасч') return '-сч'
  if (/(?<!ажи|гэжи|шаа)лт[аэоө]нд([аэоө]{2})?$/.test(w)) return '-лтанд' // уулзалтанд → уулзалтад
  if (/.д[аэ]хь$/.test(w)) return 'дахь' // гуравдахь → гурав дахь
  if (/[бс]ь[ея][а-яөү]/.test(w)) return 'ь' // обьект, субьект
  if (/[лвм]в[аэоө]л$/.test(w)) return 'болзох нөхцөл -бал' // болвол, хэлвэл
  if (/[аоуя]гын$/.test(w)) return 'г-гийн харьяалал' // цагын → цагийн
  if (/[вр]ъя[а-яөү]/.test(w)) return 'зөөлний тэмдэг' // авъяас, харъяа
  if (/[аэоө]рхи$/.test(w)) return '-рх' // талаархи
  if (/^р/.test(w)) return 'р-ээр эхэлсэн'
  if (/[бвгджзлмнрстхцчш][лрмнвб]$/.test(w) && !/(лл|мб|нн|рв|лб|рн|рм|рл|лм|вл)$/.test(w)) return 'төгсгөлийн эгшиггүй гийгүүлэгч'
  return null
}
