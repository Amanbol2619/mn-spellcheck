// Hunspell (WASM) + монгол хэлний түгээмэл алдааны дүрэм
import { loadModule } from 'hunspell-asm'
import dict from 'dictionary-mn'

const factory = await loadModule()
const aff = factory.mountBuffer(dict.aff, 'mn.aff')
const dic = factory.mountBuffer(dict.dic, 'mn.dic')
const hs = factory.create(aff, dic)

// Ихэвчлэн андуурдаг үсгүүд
const CONFUSE = { 'о': 'ө', 'ө': 'о', 'у': 'ү', 'ү': 'у', 'е': 'ё', 'ё': 'е', 'и': 'й', 'й': 'и', 'ь': 'ъ', 'ъ': 'ь' }
// Кирилл үгийн дунд орсон латин үсэг
const LATIN = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х' }

// Толинд дутуу байгаа, зөв бичигддэг үгс
const EXTRA = new Set(['руу', 'рүү'])

const spellCache = new Map()
const suggestCache = new Map()

function spell(w) {
  let r = spellCache.get(w)
  if (r === undefined) {
    r = EXTRA.has(w.toLowerCase()) || hs.spell(w)
    if (spellCache.size > 200000) spellCache.clear()
    spellCache.set(w, r)
  }
  return r
}

// Андуурдаг үсгүүдийг сольж үзээд зөв болох хувилбаруудыг олно (2 хүртэл солилт)
function confusionVariants(word) {
  const lower = word.toLowerCase()
  const idx = []
  for (let i = 0; i < lower.length; i++) if (CONFUSE[lower[i]]) idx.push(i)
  if (idx.length > 12) return []
  const out = new Set()
  const apply = (positions) => {
    const chars = [...word]
    for (const i of positions) {
      const c = chars[i], lc = c.toLowerCase(), rep = CONFUSE[lc]
      chars[i] = c === lc ? rep : rep.toUpperCase()
    }
    const v = chars.join('')
    if (spell(v)) out.add(v)
  }
  for (let a = 0; a < idx.length; a++) {
    apply([idx[a]])
    for (let b = a + 1; b < idx.length; b++) apply([idx[a], idx[b]])
  }
  // "ын" ↔ "ийн" (гэрын → гэрийн)
  for (const [from, to] of [['ын', 'ийн'], ['ийн', 'ын'], ['ыг', 'ийг'], ['ийг', 'ыг']]) {
    if (lower.endsWith(from)) {
      const v = word.slice(0, -from.length) + to
      if (spell(v)) out.add(v)
    }
  }
  return [...out]
}

function suggest(word) {
  let r = suggestCache.get(word)
  if (r) return r
  const first = confusionVariants(word)
  const rest = hs.suggest(word)
  r = [...new Set([...first, ...rest])].slice(0, 6)
  if (suggestCache.size > 20000) suggestCache.clear()
  suggestCache.set(word, r)
  return r
}

const WORD_RE = /[А-Яа-яЁёӨөҮүA-Za-z]+(?:-[А-Яа-яЁёӨөҮүA-Za-z]+)*/g
const CYR = /[А-Яа-яЁёӨөҮү]/
const LAT = /[A-Za-z]/

export function check(text, ignore = []) {
  const ignoreSet = new Set(ignore.map((w) => w.toLowerCase()))
  const issues = []
  let prev = null
  for (const m of text.matchAll(WORD_RE)) {
    const word = m[0]
    const start = m.index, end = start + word.length
    const lower = word.toLowerCase()

    // Давхар үг: "байна байна"
    if (prev && prev.lower === lower && /^\s+$/.test(text.slice(prev.end, start)) && word.length > 1) {
      issues.push({ start: prev.end, end, word: text.slice(prev.end, end), type: 'repeat', message: 'Үг давхардсан', suggestions: [''] })
    }
    prev = { lower, end }

    if (ignoreSet.has(lower)) continue
    const hasCyr = CYR.test(word), hasLat = LAT.test(word)
    if (!hasCyr) continue // латин үгийг шалгахгүй

    if (hasLat) {
      const fixed = [...word].map((c) => LATIN[c] ?? c).join('')
      issues.push({ start, end, word, type: 'latin', message: 'Кирилл үгэнд латин үсэг орсон', suggestions: [fixed] })
      continue
    }

    // Товчилсон үг (МУИС, ААН)
    if (word.length <= 6 && word === word.toUpperCase() && word.length > 1) continue

    if (spell(word)) continue
    // Зураастай үгийн хэсэг бүр зөв бол зөвшөөрнө
    if (word.includes('-') && word.split('-').every((p) => spell(p))) continue

    issues.push({ start, end, word, type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: suggest(word) })
  }
  return issues
}
