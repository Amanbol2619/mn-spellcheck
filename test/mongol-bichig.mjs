// Монгол бичгийн хөрвүүлэгчийн тест: node test/mongol-bichig.mjs [мэдээний өгүүлбэрийн файл]
import { fromMongolScript as spellFrom, toMongolScript as spellTo } from '../spell.js'
import fs from 'node:fs'
import LEX from '../data/mongol-lexicon.js'
import { toMongolScript, fromMongolScript } from '../spell.js'

const NN = ' '
const words = (s) => (s.toLowerCase().match(/[а-яөүё]+/g) ?? [])
let fails = 0
const report = (name, ok, n, min, bad = []) => {
  const p = 100 * ok / n
  const pass = p >= min
  if (!pass) fails++
  console.log(`${pass ? '✓' : '✗'} ${name}: ${ok}/${n} (${p.toFixed(1)}%, доод хязгаар ${min}%)`)
  if (bad.length) console.log('   ' + bad.slice(0, 8).join('\n   '))
}

// 1. Толийн түгээмэл үгсийн бүх бичлэгийг буцааж кирилл болгох
const rows = LEX.split('\n').map((l) => l.split('\t')).filter((r) => +r[1] >= 20)
{
  let n = 0, ok = 0; const bad = []
  for (const [c, , ...ms] of rows) for (const m of ms) {
    n++
    const r = fromMongolScript(m, { details: true })
    if (r.text.toLowerCase() === c || r.words[0]?.alternatives.includes(c)) ok++
    else bad.push(`${m} → ${r.text} (${c})`)
  }
  report('Толийн бичлэг → кирилл (top-4)', ok, n, 99, bad)
}

// 2. Бичлэгийн хувилбарууд: ᠶᠢ, FVS, ZWJ, энгийн зай, зайгүй залгасан нөхцөл
{
  const variants = [
    ['эгшгийн ард ᠶᠢ', (m) => m.replace(/([ᠠᠡᠣᠤᠥᠦ])ᠢ/g, '$1ᠶᠢ')],
    ['FVS', (m) => m.replace(/ᠭ/g, 'ᠭ᠋')],
    ['ZWJ', (m) => m + '‍'],
  ]
  for (const [name, fn] of variants) {
    let n = 0, ok = 0; const bad = []
    for (const [c, , m] of rows.slice(0, 3000)) {
      const v = fn(m)
      if (v === m) continue
      n++
      const base = fromMongolScript(m), got = fromMongolScript(v)
      if (got === base) ok++; else bad.push(`${v} → ${got} (${base})`)
    }
    report('Хувилбар: ' + name, ok, n, 99, bad)
  }
  let n = 0, okSp = 0, okGl = 0; const bad = []
  for (const w of ['номын', 'хотод', 'гэрээс', 'хүний', 'монголын', 'усанд', 'газрын', 'аймгийн', 'ээжтэй', 'номоор', 'хүүхдийн', 'сургуулиас', 'хотын', 'улсын', 'хурлын']) {
    const m = toMongolScript(w)
    n++
    if (fromMongolScript(m.replace(NN, ' ')).toLowerCase() === w) okSp++; else bad.push('зай: ' + m.replace(NN, ' ') + ' → ' + fromMongolScript(m.replace(NN, ' ')))
    if (fromMongolScript(m.replace(NN, '')).toLowerCase() === w) okGl++; else bad.push('залгаа: ' + m.replace(NN, '') + ' → ' + fromMongolScript(m.replace(NN, '')))
  }
  report('Нөхцөл энгийн зайгаар', okSp, n, 100, bad.filter((b) => b.startsWith('зай')))
  report('Нөхцөл зайгүй залгасан', okGl, n, 70, bad.filter((b) => b.startsWith('залгаа')))
}

// 3. Гараар бичсэн өгүүлбэрүүд (хуучин бичгийн ᠶᠢ дүрмээр)
{
  const T = [['ᠮᠣᠩᠭᠣᠯ ᠬᠡᠯᠡ ᠪᠢᠴᠢᠭ', 'монгол хэл бичиг'], ['ᠪᠢ ᠰᠤᠷᠭᠠᠭᠤᠯᠢ ᠳᠤ ᠶᠠᠪᠤᠨ᠎ᠠ', 'би сургуульд явна'], ['ᠲᠡᠷᠡ ᠨᠣᠮ ᠤᠩᠰᠢᠵᠤ ᠪᠠᠶᠢᠨ᠎ᠠ', 'тэр ном уншиж байна'],
    ['ᠡᠨᠡ ᠡᠳᠦᠷ ᠴᠠᠭ ᠠᠭᠠᠷ ᠰᠠᠶᠢᠨ ᠪᠠᠶᠢᠨ᠎ᠠ', 'энэ өдөр цаг агаар сайн байна'], ['ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ ᠤᠨ ᠶᠡᠷᠦᠩᠬᠡᠶᠢᠯᠡᠭᠴᠢ', 'монгол улсын ерөнхийлөгч'], ['ᠬᠠᠮᠲᠤ ᠠᠵᠢᠯᠯᠠᠬᠤ', 'хамт ажиллах'],
    ['ᠰᠤᠷᠤᠭᠴᠢᠳ', 'сурагчид'], ['ᠡᠬᠡ ᠣᠷᠣᠨ', 'эх орон'], ['ᠪᠠᠶᠠᠷᠯᠠᠯ᠎ᠠ', 'баярлалаа'], ['ᠰᠠᠶᠢᠨ ᠪᠠᠶᠢᠨ᠎ᠠ ᠤᠤ', 'сайн байна уу'], ['ᠮᠢᠨᠦ ᠨᠡᠷ᠎ᠡ ᠪᠠᠲᠤ', 'миний нэр бат'],
    ['ᠬᠦᠮᠦᠰ ᠦᠨ ᠡᠷᠬᠡ', 'хүмүүсийн эрх'], ['ᠬᠣᠲᠠ ᠶᠢᠨ ᠵᠠᠰᠠᠭ ᠤᠨ ᠳᠠᠷᠤᠭ᠎ᠠ', 'хотын засгийн дарга'], ['ᠶᠠᠭᠤ ᠬᠢᠵᠦ ᠪᠠᠢᠭ᠎ᠠ ᠪᠤᠢ?', 'юу хийж байгаа вэ?'],
    ['ᠣᠯᠠᠨ ᠤᠯᠤᠰ ᠤᠨ ᠬᠠᠷᠢᠯᠴᠠᠭ᠎ᠠ', 'олон улсын харилцаа'], ['ᠪᠢᠳᠡ ᠬᠠᠮᠲᠤ ᠪᠠᠢᠨ᠎ᠠ', 'бид хамт байна'], ['ᠡᠳᠦᠷ ᠪᠦᠷᠢ', 'өдөр бүр'], ['ᠰᠤᠷᠭᠠᠭᠤᠯᠢ ᠠᠴᠠ ᠭᠡᠷ ᠲᠦ ᠪᠠᠨ ᠢᠷᠡᠪᠡ', 'сургуулиас гэртээ ирэв'],
    ['ᠮᠠᠷᠭᠠᠰᠢ ᠤᠴᠠᠷᠠᠶ᠎ᠠ', 'маргааш уулзъя'], ['ᠡᠬᠡ ᠶᠢᠨ ᠬᠠᠶᠢᠷ᠎ᠠ', 'ээжийн хайр']]
  let ok = 0; const bad = []
  for (const [m, c] of T) { const o = fromMongolScript(m).toLowerCase(); if (o === c) ok++; else bad.push(`${m} → ${o} (${c})`) }
  report('Гараар бичсэн өгүүлбэр → кирилл', ok, T.length, 85, bad)
}

// 3б. Үйл үгийн зөв бичлэг (дүрмээр биш, цээжээр шалгасан) ба буцаах чиглэл
{
  const T = 'тавьж ᠲᠠᠯᠪᠢᠵᠤ|тавьсан ᠲᠠᠯᠪᠢᠭᠰᠠᠨ|судалж ᠰᠤᠳᠤᠯᠵᠤ|үүсгэх ᠡᠭᠦᠰᠬᠡᠬᠦ|хөгжүүлэх ᠬᠥᠭᠵᠢᠭᠦᠯᠬᠦ|хэрэгжүүлж ᠬᠡᠷᠡᠭᠵᠢᠭᠦᠯᠵᠦ|боловсруулж ᠪᠣᠯᠪᠠᠰᠤᠷᠠᠭᠤᠯᠵᠤ|хариуцсан ᠬᠠᠷᠢᠭᠤᠴᠠᠭᠰᠠᠨ|уулзаж ᠠᠭᠤᠯᠵᠠᠵᠤ|засаж ᠵᠠᠰᠠᠵᠤ|шийдсэн ᠰᠢᠢᠳᠦᠭᠰᠡᠨ|зохиогч ᠵᠣᠬᠢᠶᠠᠭᠴᠢ|зохион ᠵᠣᠬᠢᠶᠠᠨ|шинэчилсэн ᠰᠢᠨᠡᠴᠢᠯᠡᠭᠰᠡᠨ|хамтарч ᠬᠠᠮᠲᠤᠷᠠᠵᠤ|гэвч ᠭᠡᠪᠡᠴᠦ|ирээрэй ᠢᠷᠡᠭᠡᠷᠡᠢ'.split('|').map((x) => x.split(' '))
  let ok = 0, back = 0; const bad = [], bad2 = []
  for (const [c, m] of T) {
    const o = toMongolScript(c); if (o === m) ok++; else bad.push(`${c} → ${o} (${m})`)
    const b = fromMongolScript(m).toLowerCase(); if (b === c) back++; else bad2.push(`${m} → ${b} (${c})`)
  }
  report('Үйл үгийн бичлэг', ok, T.length, 100, bad)
  report('Үйл үгийн бичлэг → кирилл', back, T.length, 100, bad2)
}

// 3в. Буцаж яг өөрөө гарах ёстой өгүүлбэрүүд (сайтынхтай адил, давтамжтай)
{
  const { toMongolScript: t, fromMongolScript: f } = await import('../spell.js')
  const T = ['Гэр лүү явлаа.', 'Морь уралдах гэж оролдов.', 'Морь уралдав', 'Энэ хүнд хэлэв, хүнд ажил байна.', 'Хурдан морьд уралдаж, уралдагч нар уралдаагүй бусдыг харав.', 'Тэнд од гялалзаж байна, одоо харна.', 'Энэ сарын 27-ныг хүртэл Ерөнхий сайд, Ерөнхийлөгчийн зарлиг гарав.', 'Тэр Болорсайхан, Батзэвэгийн хүү Одсүрэн хоёр ирэв.', 'Тэр ярианд оролцож, ажлын түвшинд ярив.', 'Энэ даавууны үнэ, сүүний үнэ буурав.', 'Алтыг шороонд булж, шуудайны амыг боов.', 'Манай нутгийнх нь БНАСАУ-ын төлөөлөгч.', 'Тэр яриад байв, дайнаас айж, шоронд хоригдов.', 'Шургуулах гэж оролдсон.', 'Хуудаслаг бүтэцтэй.', 'Хаалгаа онгойлгосон.', 'Нийгэмлэгийнхэнтэй уулзлаа.', 'Хөлбөмбөгийн тэмцээн.', 'Нью-Йоркийн их сургууль.', 'Улсын Их Хурлын дарга Д.Бат ирлээ.', 'Украины дайны асуудлаар ярив.', 'Би өөрийнхтэйгээ хамт ирлээ.', 'Орой 21:20-оор хожив.', 'Тэр Дональд Трамптай уулзав.', 'Өнөөдөр цаг үеэ даган өөрчлөгдөв.', 'Оюутолгойн уурхай ОХУ-ыг хүлээв.', 'Хурлын дараа ярилцъя.', 'НАТО-гийн гишүүн.', 'АНУ-ын Говь-Алтай аймаг.', 'Сайгүй болсон.', 'Программистуудын баг.', 'Үзүүлбэрийнхээ үеэр.', 'Анхаарч бий болгосон.', 'Хөгжиж буй улс.', 'Үүнээс хойш он удаан.', 'Газар луу очлоо.', 'Том луу нислээ.', 'Эмнэлэг рүү явлаа.', 'Ээжтэйгээ дэлгүүр орсон.', 'Мөнгөө хийчихээд ирлээ.', 'Хүн байсангүй.', 'Америкаас ирлээ.', 'Герман улсын тэргүүн ирлээ.', 'Малаа бариад ирлээ.', 'Дүнг нь харлаа.', 'Үнэт зүйл байна.', 'Улсынхаа төлөө ажиллана.', 'Зөвшөөрөлгүйгээр орж болохгүй.', 'Хэрэглэгчдэд хандана.', 'Дахиж ирнэ.', 'Нэг хэлээч.', 'Цайны цаг боллоо.', 'Ажлаа орхисон.', 'Харилцагчдынхаа төлөө ажиллаж байна.', 'Таны тусламжтайгаар амжилтад хүрлээ.', 'Үнэ буурчээ.', 'Сарын 12-ны өдөр.', 'Технологийн салбар.', 'Тэр англиар ярьдаг.', 'Компаниудад тайланг өгсөн.', 'Зун болж үнийн өсөлт буурлаа.', 'Шүүгдэгчийн өмгөөлөгч ирсэн.', 'Хөгшчүүл инээлдэж суулаа.']
  const bad = T.map((x) => [x, f(t(x))]).filter(([a, b]) => a !== b).map((x) => x.join(' → '))
  if (t('лүү') !== 'ᠤᠷᠤᠭᠤ') bad.push('лүү → ' + t('лүү'))
  report('Өгүүлбэр буцаж ижил гарах', T.length + 1 - bad.length, T.length + 1, 100, bad)
}

// 4. Бүтэн өгүүлбэр: кирилл → монгол бичиг → кирилл (таамагласан үгийг тооцохгүй)
const newsFile = process.argv[2]
if (newsFile && fs.existsSync(newsFile)) {
  const lines = fs.readFileSync(newsFile, 'utf8').split('\n').filter(Boolean).slice(0, 1500)
  let n = 0, ok = 0, exact = 0, sent = 0; const bad = new Map()
  for (const l of lines) {
    const r = toMongolScript(l, { details: true })
    const back = fromMongolScript(r.text)
    const a = words(l), b = words(back)
    if (a.length !== b.length) continue
    sent++
    let allOk = true
    a.forEach((w, i) => {
      const src = r.words.find((x) => x.word.toLowerCase() === w)?.source
      if (src === 'guess' || src === 'abbr') return
      n++
      if (w === b[i]) ok++; else { allOk = false; bad.set(w + '→' + b[i], (bad.get(w + '→' + b[i]) ?? 0) + 1) }
    })
    if (allOk) exact++
  }
  report('Мэдээний өгүүлбэр буцааж хөрвүүлэх (үг)', ok, n, 94, [...bad].sort((x, y) => y[1] - x[1]).map(([k, v]) => k + ' ×' + v))
  console.log(`   үгийн тоо таарсан өгүүлбэр ${sent}/${lines.length}, бүрэн зөв ${exact}`)
}

// Зээлдсэн үг, нэр нөхцөлтэйгээ эргэж ирнэ; mongol-bichig багц ч мөн адил
{
  const pkg = await import('../packages/mongol-bichig/index.js')
  const L = ['Би свитерээ өмсөв', 'Тэр багажниктаа хийв', 'Би термостой цай авлаа', 'Тэр зоопаркаас гарав', 'Бид хот руугаа явлаа', 'Тэр Настягийн ном', 'Энэ алмазын үнэ', 'Тэр шилэн бокалаа өргөв', 'Тэр Вовагийн ах', 'Манай балконд цэцэг бий', 'Эмч рецепт бичив', 'Елиагаас асуув', 'Елиад өгөв', 'Газрын гадаргуу', 'Ангараг гариг дээр', 'Даваа гарагт уулзъя', 'Субъектийн эрх', 'Муруйг зурав', 'Дотор эрхтнийг судлав', 'Ниневегийн хүмүүс', 'Квантчлалын алдаа', 'Диагнозын хуудас']
  const bad = []
  for (const [n, f, t] of [['spell', spellFrom, spellTo], ['багц', pkg.fromMongolScript, pkg.toMongolScript]]) for (const s of L) { const b = f(t(s)); if (b !== s) bad.push(n + ': ' + s + ' → ' + b) }
  report('Зээлдсэн үг нөхцөлтэйгээ', L.length * 2 - bad.length, L.length * 2, 100, bad)
}

// 5. Холимог текст, хязгаарын тохиолдол
{
  const cases = [
    ['', ''], ['...', '᠃᠃᠃'], ['COVID-19-ийн', null], ['2020 онд 15%', null], ['USB-г залгана', null], ['Hello world', 'Hello world'],
  ]
  let ok = 0; const bad = []
  for (const [i, want] of cases) {
    const o = toMongolScript(i)
    const keepsLatin = (i.match(/[A-Za-z0-9%]+/g) ?? []).every((x) => o.includes(x))
    const good = want === null ? keepsLatin && !/[а-яөү]/i.test(o) : o === want
    if (good) ok++; else bad.push(JSON.stringify(i) + ' → ' + JSON.stringify(o))
    const back = fromMongolScript(o)
    if ((i.match(/[A-Za-z0-9%]+/g) ?? []).some((x) => !back.includes(x))) bad.push('буцаахад алдагдсан: ' + JSON.stringify(back))
  }
  report('Холимог текст (латин, тоо, цэг таслал)', ok, cases.length, 100, bad)
  const big = 'Монгол Улсын нийслэл Улаанбаатар хотод олон хүн амьдардаг. '.repeat(800)
  let t = Date.now(); const m = toMongolScript(big); const t1 = Date.now() - t
  t = Date.now(); fromMongolScript(m); const t2 = Date.now() - t
  report(`Урт текст (${big.length} тэмдэгт): ${t1} мс / ${t2} мс`, t1 < 1000 && t2 < 1000 ? 1 : 0, 1, 100)
}
process.exit(fails ? 1 : 0)
