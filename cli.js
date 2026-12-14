#!/usr/bin/env node
// mongolian-spellcheck [--json | --cyrillic | --mongol | --from-mongol] [файл | "текст"]   (аргументгүй бол stdin-ээс уншина)
import fs from 'node:fs'
import { check, toCyrillic, toMongolScript, fromMongolScript } from './spell.js'

const args = process.argv.slice(2)
const json = args.includes('--json')
const cyr = args.includes('--cyrillic') || args.includes('-c')
const mong = args.includes('--mongol') || args.includes('-m')
const fromMong = args.includes('--from-mongol')
const rest = args.filter((a) => !['--json', '--cyrillic', '-c', '--mongol', '-m', '--from-mongol'].includes(a))

if (rest.includes('-h') || rest.includes('--help')) {
  console.log(`Монгол хэлний зөв бичгийн шалгагч

  mongolian-spellcheck "Өнөдөр би сургуль руу явлаа"
  mongolian-spellcheck file.txt
  cat file.txt | mongolian-spellcheck
  --json       үр дүнг JSON-оор хэвлэх
  --cyrillic   латинаар бичсэнийг кирилл болгож хэвлэх (-c)
               mongolian-spellcheck -c "sain baina uu"  →  сайн байна уу
  --mongol     кириллийг монгол бичгээр хэвлэх (-m)
               mongolian-spellcheck -m "Монгол хэл"  →  ᠮᠣᠩᠭᠣᠯ ᠬᠡᠯᠡ
  --from-mongol  монгол бичгийг кирилл болгох`)
  process.exit(0)
}

let text
if (rest.length === 1 && fs.existsSync(rest[0])) text = fs.readFileSync(rest[0], 'utf8')
else if (rest.length) text = rest.join(' ')
else text = fs.readFileSync(0, 'utf8')

if (mong || fromMong) {
  const out = mong ? toMongolScript(text) : fromMongolScript(text)
  process.stdout.write(out + (text.endsWith('\n') ? '' : '\n'))
  process.exit(0)
}

if (cyr) {
  process.stdout.write(toCyrillic(text) + (text.endsWith('\n') ? '' : '\n'))
  process.exit(0)
}

const issues = check(text)
if (json) {
  console.log(JSON.stringify(issues, null, 2))
} else {
  // мөр, баганын дугаартай
  const lineStarts = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStarts.push(i + 1)
  const where = (pos) => {
    let l = 0
    while (l + 1 < lineStarts.length && lineStarts[l + 1] <= pos) l++
    return `${l + 1}:${pos - lineStarts[l] + 1}`
  }
  for (const i of issues) {
    const sugs = i.suggestions.length ? ' → ' + i.suggestions.map((s) => s || '(устгах)').join(', ') : ''
    console.log(`${where(i.start)}  ${i.word.trim()}  [${i.type}] ${i.message}${sugs}`)
  }
  if (!issues.length) console.log('Алдаа олдсонгүй')
}
process.exitCode = issues.some((i) => i.type !== 'name') ? 1 : 0
