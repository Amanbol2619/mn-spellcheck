// Хуучин гарын үсэг (є, ї, ѳ, v), салсан том үсэг, таслагдсан гарчиг: node test/old-letters.mjs
import { check, toCyrillic, toMongolScript } from '../spell.js'
let bad = 0
const ok = (n, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('✗', n, JSON.stringify(a), '≠', JSON.stringify(b)) } }
const fix = (s) => { let t = s; for (const i of check(s).sort((a, b) => b.start - a.start)) if (i.suggestions[0]) t = t.slice(0, i.start) + i.suggestions[0] + t.slice(i.end); return t }
for (const [a, b] of [['Тєрийн алба хаагч ажилдаа ирлээ', 'Төрийн алба хаагч ажилдаа ирлээ'], ['хїн vйлдвэр Yйл ажиллагаа', 'хүн үйлдвэр Үйл ажиллагаа'], ['Энэ сарын 4-ний ѳдөр ирлээ.', 'Энэ сарын 4-ний өдөр ирлээ.'], ['Монгол Yлсын Их хурал', 'Монгол Улсын Их хурал'], ['ємнє нь бvх зvйл єєр байсан', 'өмнө нь бүх зүйл өөр байсан'],
  ['М онгол улсын ерөнхийлөгч', 'Монгол улсын ерөнхийлөгч'], ['Говийн 16 суманд ажиллаа.', 'Говийн 16 суманд ажиллалаа.'], ['Бид нар тоглоо.', 'Бид нар тоглолоо.'], ['Зарлал зарлаа.', 'Зарлал зарлалаа.']]) ok(a, fix(a), b)
for (const s of ['TV үзэж байна. YouTube-ийн суваг. V анги, XV зуун', 'Бид TVны дэлгэц авсан. Nova-гийн шинэ хувилбар', 'Win+V дарна.', 'Би А ангийн сурагч', 'Төмөр за ...', 'Оюутны сургалтын тө...', ...(process.env.OWN_DICT !== '0' ? ['Ханх сумын "Ходон" гэдэг газар'] : [])]) ok(s, check(s), [])
ok('байрлал', check('Сайн хvн бол Тєрийн эзэн').map((i) => [i.word, i.start, i.end]), [['хvн', 5, 8], ['Тєрийн', 13, 19]])
ok('ignore', check('Сайн хvн', ['хvн']), [])
ok('монгол бичиг', toMongolScript('Тєрийн хvн'), toMongolScript('Төрийн хүн'))
for (const [a, b] of [['tsagaa olj uulziy', 'цагаа олж уулзъя'], ['huitrah n gej', 'хүйтрэх нь гэж']]) ok(a, toCyrillic(a), b)
console.log(bad ? `${bad} алдаа` : '✓ хуучин үсэг, салсан үг')
process.exit(bad ? 1 : 0)
