// Монгол бичгийн бичлэгийн зөв эсэх: гараар шалгасан хэлбэрүүд + толиос нуусан үгсийг таах хэмжилт
// node test/mongol-spelling.mjs        («_» = нарийн зай U+202F, «~» = MVS U+180E)
import { readData } from '../store.js'
import fs from 'node:fs'
import { toMongolScript, fromMongolScript as fromMongolOnly, _internal } from '../mongol-bichig.js'
import { fromMongolScript, spell } from '../spell.js'
const { C2M, FQ, harmonize, bare } = _internal
let fails = 0
const report = (name, ok, n, min, bad = []) => {
  const p = 100 * ok / n
  if (p < min) fails++
  console.log(`${p >= min ? '✓' : '✗'} ${name}: ${ok}/${n} (${p.toFixed(1)}%, доод хязгаар ${min}%)`)
  for (const x of bad.slice(0, 12)) console.log('   ' + x)
}
const show = (s) => s.replace(/\u202f/g, '_').replace(/\u180e/g, '~')
const FORMS = `юань=ᠶᠤᠸᠠᠨ;тэрбээр=ᠲᠡᠷᠡ_ᠪᠡᠷ;энэхүү=ᠡᠨᠡ_ᠬᠦ;эм=ᠡᠮ;ав=ᠠᠪ;хуульд=ᠬᠠᠤᠯᠢ_ᠳᠤ;хуралд=ᠬᠤᠷᠠᠯ_ᠳᠤ;зээлд=ᠵᠡᠭᠡᠯᠢ_ᠳᠦ;багт=ᠪᠠᠭ_ᠲᠤ;гарт=ᠭᠠᠷ_ᠲᠤ;цагаар=ᠴᠠᠭ_ᠢᠶᠠᠷ
өөрийн=ᠥᠪᠡᠷ_ᠦᠨ;өөрт=ᠥᠪᠡᠷ_ᠲᠦ;өөртөө=ᠥᠪᠡᠷ_ᠲᠡᠭᠡᠨ;өгнө=ᠥᠭᠦᠨ~ᠡ;дүрмийн=ᠳᠦᠷᠢᠮ_ᠦᠨ;ялангуяа=ᠢᠯᠠᠩᠭᠤᠶ~ᠠ;хэдий=ᠬᠡᠳᠦᠢ;ерөнхий=ᠶᠡᠷᠦᠩᠬᠡᠢ;бичгийн=ᠪᠢᠴᠢᠭ_ᠦᠨ;хэмжээний=ᠬᠡᠮᠵᠢᠶᠡᠨ_ᠦ
байгаад=ᠪᠠᠢᠭᠠᠳ;уншаад=ᠤᠩᠰᠢᠭᠠᠳ;явлаа=ᠶᠠᠪᠤᠯ~ᠠ;ирлээ=ᠢᠷᠡᠯ~ᠡ;баймаар=ᠪᠠᠢᠮᠠᠷ;үзмээр=ᠦᠵᠡᠮᠡᠷ;салшгүй=ᠰᠠᠯᠤᠰᠢ ᠦᠭᠡᠢ;халдашгүй=ᠬᠠᠯᠳᠠᠰᠢ ᠦᠭᠡᠢ;жагсаасан=ᠵᠢᠭᠰᠠᠭᠠᠭᠰᠠᠨ
тоглоомнууд=ᠲᠣᠭᠯᠠᠭᠠᠮ_ᠨᠤᠭᠤᠳ;цаад=ᠴᠠᠭᠠᠳᠤ;цаадах=ᠴᠠᠭᠠᠳᠠᠬᠢ;автобусны=ᠠᠤ᠋ᠲ᠋ᠣᠪᠤᠰ_ᠤᠨ;санхүү=ᠰᠠᠩᠬᠦᠦ;Ганхүүгийн=ᠭᠠᠩᠬᠦᠦ_ᠶᠢᠨ;хоёрдугаар=ᠬᠣᠶᠠᠳᠤᠭᠠᠷ;нэгдэх=ᠨᠢᠭᠡᠳᠬᠦ;аваачих=ᠠᠪᠠᠴᠢᠬᠤ;мишээх=ᠮᠢᠰᠢᠶᠡᠬᠦ;өмнөх=ᠡᠮᠦᠨᠡᠬᠢ;талаарх=ᠲᠠᠯᠠᠭᠠᠷᠬᠢ;дагуух=ᠳᠠᠭᠠᠭᠤᠬᠢ;судалгаанууд=ᠰᠤᠳᠤᠯᠭ~ᠠ_ᠨᠤᠭᠤᠳ;байгууллагууд=ᠪᠠᠢᠭᠤᠯᠤᠯᠭ~ᠠ_ᠨᠤᠭᠤᠳ;орнууд=ᠣᠷᠣᠨᠤᠳ;арванхоёрдугаар=ᠠᠷᠪᠠᠨᠬᠣᠶᠠᠳᠤᠭᠠᠷ;багийнхан=ᠪᠠᠭ_ᠤᠨ_ᠬᠢᠨ
киногоор=ᠺᠢᠨᠣ᠋_ᠪᠠᠷ;жүдогийн=ᠵᠦᠳᠣ_ᠶᠢᠨ;мутацид=ᠮᠤᠲᠠᠼᠢ_ᠳᠤ;голчлон=ᠭᠣᠯᠴᠢᠯᠠᠨ;тусгайлан=ᠲᠤᠰᠬᠠᠢᠯᠢᠨ;сууринг=ᠰᠠᠭᠤᠷᠢᠩ
Дорж нар=ᠳᠣᠷᠵᠢ ᠨᠠᠷ;багш нарын=ᠪᠠᠭᠰᠢ ᠨᠠᠷ_ᠤᠨ;Өнөөдөр нар гарлаа=ᠥᠨᠥᠳᠥᠷ ᠨᠠᠷᠠ ᠭᠠᠷᠤᠯ~ᠠ;энэ хүнд=ᠡᠨᠡ ᠬᠦᠮᠦᠨ_ᠳᠦ;хүнд өвчин=ᠬᠦᠨᠳᠦ ᠡᠪᠡᠳᠴᠢᠨ
монголынх=ᠮᠣᠩᠭᠣᠯ_ᠤᠨ_ᠬᠢ;багшийнх=ᠪᠠᠭᠰᠢ_ᠶᠢᠨ_ᠬᠢ;айлынх=ᠠᠢᠯ_ᠤᠨ_ᠬᠢ;ахынх=ᠠᠬ~ᠠ_ᠶᠢᠨ_ᠬᠢ;улсынхаас=ᠤᠯᠤᠰ_ᠤᠨ_ᠬᠢ_ᠠᠴᠠ;танайх=ᠲᠠᠨ_ᠤ_ᠬᠢ;автоматжуулалтад=ᠠᠤᠲᠣᠮᠠᠲᠤᠵᠢᠭᠤᠯᠤᠯᠲᠠ_ᠳᠤ`
{
  const list = FORMS.split(/[;\n]/).map((x) => x.split('=')), bad = []
  for (const [c, m] of list) { const r = show(toMongolScript(c)); if (r !== m) bad.push(`${c}: ${r} (${m})`) }
  report('Гараар шалгасан бичлэг', list.length - bad.length, list.length, 100, bad)
  const back = list.map(([c]) => c.toLowerCase()).filter((c) => !/ |тэрбээр|жагсаасан/.test(c))
  const miss = back.filter((c) => fromMongolScript(toMongolScript(c)).toLowerCase() !== c)
  report('Гараар шалгасан бичлэг → кирилл', back.length - miss.length, back.length, 90, miss)
}
{
  const bad = []
  let n = 0
  for (const w of [...FQ.keys()].filter((x) => /^[а-яөүё]{3,}$/.test(x)).slice(0, 12000)) {
    n++
    const m = toMongolScript(w)
    if (/\u180e(?![ᠠᠡ][\u180b-\u180f]*(?![\u1820-\u1842]))|\u202f(?:[\u202f ]|$)|^\u202f|undefined|null|[а-яөүё]/.test(m)) bad.push(w + ' ' + show(m))
  }
  report('Тэмдэгтийн бүтэц (MVS зөвхөн төгсгөлд, нарийн зай зөв)', n - bad.length, n, 100, bad)
}
{
  // Үгсийн 1/8-ийг толиос нууж, тэдгээрийн бичлэгийг таалгана
  const N = (s) => harmonize(bare(s)).replace(/ᠣ/g, 'ᠤ').replace(/ᠥ/g, 'ᠦ').replace(/([ᠠᠡᠢᠣᠤᠥᠦᠧ])ᠶᠢ/g, '$1ᠢ').replace(/[ \u202f]/g, ' ').replace(/ᠺ/g, 'ᠻ')
  const hidden = []
  for (const [w, ms] of [...C2M]) {
    if (/[\s-]/.test(w) || w.length < 3) continue
    let x = 7
    for (const c of w) x = (x * 31 + c.charCodeAt(0)) >>> 0
    if ((x >>> 3) % 8 === 0) { hidden.push([w, ms]); C2M.delete(w) }
  }
  const plain = hidden.filter(([w, ms]) => /^[а-яөүё]{4,}$/.test(w) && !/[\u202f ]/.test(ms[0]))
  // өмнөх хэмжилтэд сургасан жишээг цэвэрлэхийн тулд шинэ хуулбар ашиглана
  _internal.reset()
  let ok = 0, n = 0
  for (const [w, ms] of hidden) {
    const r = toMongolScript(w, { details: true }).words[0]
    if (r.source !== 'guess') continue
    n++
    if (ms.some((z) => N(z) === N(r.to))) ok++
  }
  report('Толиос нуусан үгийн бичлэгийг таах', ok, n, 60)
  report('Толиос нуусан үгийг кирилл рүү буцаах', plain.filter(([w, ms]) => _internal.similarRev(bare(harmonize(ms[0])))[0] === w).length, plain.length, 65)
  for (const [w, ms] of hidden) C2M.set(w, ms)
  _internal.reset()
}
{
  // Зөв бичгийн тольгүй (npm-ийн mongol-bichig багц): нэг л удаа тааралдсан ховор үгс
  const W = readData('freq').split('\n').map((l) => l.split('\t')).filter(([w, f]) => +f === 1 && /^[а-яөүё]{4,}$/.test(w)).map((x) => x[0]).filter((_, i) => i % 17 === 0).filter(spell)
  report('Ховор үгсийг тольгүйгээр буцаах', W.filter((w) => fromMongolOnly(toMongolScript(w)).toLowerCase() === w).length, W.length, 73)
}
process.exit(fails ? 1 : 0)
