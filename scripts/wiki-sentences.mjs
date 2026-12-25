// Монгол Википедиагийн dump-аас цэвэр өгүүлбэр гаргана
//   bzip2 -dc mnwiki-*.xml.bz2 | node scripts/wiki-sentences.mjs <гаралтын хавтас>
//   → train.txt (нийтлэлийн 95%), held.txt (5%, зөвхөн шалгахад)
import fs from 'node:fs'
import readline from 'node:readline'
const out = process.argv[2]
const files = { train: fs.createWriteStream(`${out}/train.txt`), held: fs.createWriteStream(`${out}/held.txt`) }
const ENT = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&', '&nbsp;': ' ', '&#039;': "'" }
const ent = (s) => s.replace(/&(?:lt|gt|quot|amp|nbsp|#039);/g, (m) => ENT[m])
function clean(t) {
  t = ent(ent(t)).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(ref|math|nowiki|gallery|timeline|code|pre|syntaxhighlight|table)\b[^>]*?(\/>|>[\s\S]*?<\/\1>)/gi, ' ')
  for (let i = 0, p = ''; i < 8 && p !== t; i++) { p = t; t = t.replace(/\{\{[^{}]*\}\}/g, ' ').replace(/\{\|(?:(?!\{\||\|\})[\s\S])*\|\}/g, ' ') }
  t = t.replace(/\[\[(?:[^\[\]|]*:)[^\[\]]*(?:\[\[[^\[\]]*\]\][^\[\]]*)*\]\]/g, ' ')
  t = t.replace(/\[\[(?:[^\[\]|]*\|)?([^\[\]|]*)\]\]/g, '$1').replace(/\[https?:\S+\s?([^\]]*)\]/g, '$1').replace(/https?:\S+/g, ' ')
  return t.replace(/<[^>]+>/g, ' ').replace(/'{2,}/g, '').replace(/^[=|!{}].*$/gm, '\n').replace(/^[*#:;]+/gm, '')
}
const seen = new Set()
let buf = null, ns = 0, redirect = false, pages = 0, sents = 0, words = 0
function flush() {
  if (ns !== 0 || redirect || !buf) return
  const f = pages++ % 20 === 7 ? files.held : files.train
  for (const line of clean(buf).split('\n')) for (const s of line.split(/(?<=[.!?…])\s+(?=[А-ЯӨҮЁ"«“\d])/)) {
    const x = s.replace(/\s+/g, ' ').trim()
    const w = x.match(/[А-Яа-яӨөҮүЁё]+/g) ?? []
    // Монгол өгүүлбэр: 4–60 үг, кирилл голдуу, орос/казах биш, давтагдаагүй (бот үүсгэсэн загвар нийтлэл олон)
    if (w.length < 4 || w.length > 60 || /[ґєіїқғңұһәў]/i.test(x)) continue
    if (w.join('').length < x.length * 0.6 || w.filter((a) => /[щы]$|^(и|в|на|с|по|из|от|для|не|что|как|его|был|была)$|(ого|ый|ая|ние|ость|ский|ться)$/i.test(a)).length > w.length * 0.15) continue
    const key = x.toLowerCase().replace(/[^а-яөүё ]/g, '')
    if (seen.has(key)) continue
    seen.add(key); sents++; words += w.length
    f.write(x + '\n')
  }
}
for await (const l of readline.createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (l.startsWith('  <page>')) { ns = 0; redirect = false; buf = null }
  else if (l.startsWith('    <ns>')) ns = +l.match(/\d+/)[0]
  else if (l.startsWith('    <redirect')) redirect = true
  if (buf === null) { const m = l.match(/<text[^>]*>(.*)/); if (m && !/<text[^>]*\/>/.test(l)) buf = m[1] + '\n' } else buf += l + '\n'
  if (buf !== null && buf.endsWith('</text>\n')) { buf = buf.slice(0, -8); flush(); buf = null; ns = -1 }
}
files.train.end(); files.held.end()
console.log(`${pages} нийтлэл, ${sents} өгүүлбэр, ${words} үг`)
