// Санамсаргүй өгүүлбэрийн тест: ажиллуулах бүрд өөр өгүүлбэр сугалж, латин → кирилл, алдаа засах, худал дохио, монгол бичгийг зэрэг шалгана
// node test/random-text.mjs [тоо=400]    SEED=123 давтахад, SHOW=1 алдаануудыг бүгдийг харуулна
import fs from 'node:fs'
import { check, toCyrillic, toMongolScript, fromMongolScript, spell } from '../spell.js'
const seed0 = +(process.env.SEED ?? (Date.now() ^ process.pid) % 1e9 >>> 0), N = +(process.argv[2] ?? 400)
let a = seed0 >>> 0
const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const pick = (l) => l[Math.floor(rnd() * l.length)]
const pool = fs.readFileSync(new URL('./random-sentences.txt', import.meta.url), 'utf8').split(/\r?\n/).filter(Boolean)
for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
const lines = pool.slice(0, N), CYR = /[А-Яа-яӨөҮүЁё]+/g, ANY = /[A-Za-zА-Яа-яӨөҮүЁё]+/g
const all = new Set(lines.join(' ').toLowerCase().match(CYR))
const L = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'ii', ь: 'i', э: 'e', ю: 'yu', я: 'ya', ө: 'u', ү: 'u' }
const latin = (s) => { const m = { ...L, ө: pick(['u', 'o', 'ö']), ү: pick(['u', 'v', 'ü']), х: pick(['h', 'h', 'kh']), й: pick(['i', 'y']), в: pick(['v', 'w']) }; return [...s].map((c) => { const l = c.toLowerCase(), x = m[l]; return x === undefined ? c : c === l || !x ? x : x[0].toUpperCase() + x.slice(1) }).join('') }
const KEYS = 'йцукенгшүзхфыворолдпячёсмитьбюаэөжъ'
const TYPO = {
  'үсэг дутуу': (w, i) => w.slice(0, i) + w.slice(i + 1), 'үсэг давхардсан': (w, i) => w.slice(0, i) + w[i] + w.slice(i),
  'байр солигдсон': (w, i) => w.slice(0, i) + (w[i + 1] ?? '') + w[i] + w.slice(i + 2), 'хөрш товч': (w, i) => w.slice(0, i) + (KEYS[KEYS.indexOf(w[i]) + (rnd() < 0.5 ? 1 : -1)] ?? 'а') + w.slice(i + 1),
  'ө/ү → о/у': (w) => w.replace(/ө/g, 'о').replace(/ү/g, 'у'),
}
let fails = 0
const report = (name, ok, n, min, bad) => {
  const p = 100 * ok / n
  if (p < min) fails++
  console.log(`${p >= min ? '✓' : '✗'} ${name}: ${ok}/${n} (${p.toFixed(1)}%, доод хязгаар ${min}%)`)
  for (const x of process.env.SHOW ? bad : bad.slice(0, 3)) console.log('   ' + x)
}
for (const [name, conv, min] of [['Латин → кирилл, үг', (s) => toCyrillic(latin(s)), 98.5], ['Кирилл → монгол бичиг → кирилл, үг', (s) => fromMongolScript(toMongolScript(s)), 98.3]]) {
  let n = 0, ok = 0
  const bad = []
  for (const s of lines) {
    const x = s.match(CYR), y = conv(s).match(ANY) ?? []
    if (x.length !== y.length) { n++; bad.push('үгийн тоо зөрсөн: ' + s); continue }
    x.forEach((w, i) => { if ((i && /^[А-ЯӨҮЁ]/.test(w)) || !spell(w)) return; n++; w.toLowerCase() === y[i].toLowerCase() ? ok++ : bad.push(`${w} → ${y[i]}   ← ${x.slice(Math.max(0, i - 3), i + 4).join(' ')}`) })
  }
  report(name, ok, n, min, bad)
}
{
  // Шалгагч хуудсанд латин монголыг өөрөө таньж «Кирилл болгох» товч гаргах ёстой
  const bad = lines.map(latin).filter((l) => !check(l).some((i) => i.type === 'latin'))
  report('Латин монголыг таньсан, өгүүлбэр', lines.length - bad.length, lines.length, 98.5, bad)
}
{
  let ok = 0
  const bad = []
  for (const s of lines) { const r = check(s).filter((i) => i.type !== 'name'); r.length ? bad.push(r.map((i) => `${i.word}→${i.suggestions[0] ?? '?'}`).join(' ') + '   ← ' + s) : ok++ }
  report('Зөв өгүүлбэрт худал дохио өгөөгүй', ok, lines.length, 97.5, bad)
}
{
  let n = 0, top = 0, three = 0, silent = 0
  const bad = []
  for (const s of lines) {
    const ms = [...s.matchAll(/(?<![А-Яа-яӨөҮүЁё-])[а-яөүё]{4,}(?![а-яөүё-])/g)]
    if (!ms.length) continue
    const m = pick(ms), w = m[0], kind = pick(Object.keys(TYPO)), x = TYPO[kind](w, 1 + Math.floor(rnd() * (w.length - 2)))
    if (x === w || spell(x)) continue
    n++
    const g = check(s.slice(0, m.index) + x + s.slice(m.index + w.length)).find((i) => i.start <= m.index && i.end >= m.index + x.length)
    if (!g) silent++
    const c = g?.suggestions ?? []
    if (c[0] === w) top++
    else bad.push(`${x} → ${c.slice(0, 3).join(', ') || '—'}   (${w}, ${kind})`)
    if (c.slice(0, 3).includes(w)) three++
  }
  report('Өгүүлбэр бүрт нэг алдаа: эхний санал зөв', top, n, 85, bad)
  report('   эхний гурвын дотор', three, n, 92, [])
  report('   алдааг олж харсан', n - silent, n, 98, [])
}
{
  // Монгол латин өгүүлбэрт хольж бичсэн англи үг (meeting, wallet) утгагүй кирилл болохгүй
  const EN = fs.readFileSync(new URL('../data/english.tsv', import.meta.url), 'utf8').split(/\r?\n/).filter((w) => w.length >= 4)
  const bad = []
  let n = 0, ok = 0
  for (const s of lines) {
    const x = latin(s).split(' '), e = pick(EN)
    if (x.length < 4 || x.some((w) => w.toLowerCase() === e)) continue
    x.splice(1 + Math.floor(rnd() * (x.length - 2)), 0, e)
    const o = toCyrillic(x.join(' ')).split(' ')
    n++
    // Тогтсон зээлсэн үг (manager → менежер) толинд байх кирилл болно
    const at = o.findIndex((w, i) => x[i] === e)
    o[at] === e || spell(o[at] ?? '') ? ok++ : bad.push(`${e} → ${o[at]}`)
  }
  report('Хольж бичсэн англи үг хэвээр', ok, n, 98, bad)
}
{
  // Монгол бичигт том үсэг байхгүй: буцаахад нэрийн том үсэг сэргэх ёстой
  let n = 0, ok = 0, low = 0, up = 0
  const bad = []
  for (const s of lines) {
    const x = s.match(CYR), y = fromMongolScript(toMongolScript(s)).match(CYR) ?? []
    if (x.length !== y.length) continue
    x.forEach((w, i) => {
      if (!i || w.length < 2 || w.toLowerCase() !== y[i].toLowerCase()) return
      const u = y[i][0] !== y[i][0].toLowerCase()
      if (w[0] !== w[0].toLowerCase()) { n++; u ? ok++ : bad.push(w) } else { low++; if (u) up++ }
    })
  }
  report('Монгол бичгээс буцаахад нэр том үсгээр', ok, n, 65, bad)
  report('   энгийн үг жижгээрээ', low - up, low, 98.5, [])
}
console.log(`${lines.length} санамсаргүй өгүүлбэр, ${all.size} өөр үг, SEED=${seed0}`)
process.exit(fails ? 1 : 0)
