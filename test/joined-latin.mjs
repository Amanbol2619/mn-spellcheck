// Нийлүүлж бичсэн сул үг, утасдах мэт шинэ үйл үг, хоёр үгтэй латин мессеж
import { check, toCyrillic, spell } from '../spell.js'
let bad = 0
const fail = (...t) => { bad++; console.log('✗', ...t) }
const first = (t) => check(t).filter((i) => i.type !== 'style').map((i) => i.word + '→' + i.suggestions[0]).join(' ')
for (const [t, x] of [['Чи хэзээ ирхүү?', 'ирхүү→ирэх үү'], ['Тэр миний найз юмсан.', 'юмсан→юм сан'], ['Маргааш ирж болноо.', 'болноо→болно оо'], ['Гэрлүүгээ яаран алхав.', 'Гэрлүүгээ→Гэр лүүгээ'], ['Хэнч намайг ойлгохгүй байна.', 'Хэнч→Хэн ч'],
  ['Тэд ирсэн байхаа.', 'байхаа→байх аа'], ['Тэр их уурласан байналээ.', 'байналээ→байна лээ'], ['Би маргааш амарнашт.', 'амарнашт→амарна шүү дээ'], ['Чи ирэх юу?', 'юу→үү'], ['Сайн байгаараа.', 'байгаараа→байгаарай'],
  ['Тэр хүн хуруугаа зүсэв.', ''], ['Нуруугаа тэнийлгэв.', ''], ['Би тэнд байхаа мартав.', ''], ['Ийнхүү тэр явав.', ''], ['Энэ юу?', ''], ['Чи юу хийх вэ?', ''], ['Нүдээрээ үзэв.', ''], ['Шилдэг харваачаа шалгарууллаа.', ''], ['Тэр унаа.', ''], ['Замын дүрмийг баримтал.', '']]) if (first(t) !== x) fail(t, first(t))
for (const w of 'утасдах утасдаж утасдаарай утасдъя утасдсан утасдахгүй гүүглдэж'.split(' ')) if (!spell(w)) fail(w)
for (const w of 'утасдээрэй утасдэж картдэх'.split(' ')) if (spell(w)) fail(w)
const fix = (t) => { let o = t; for (const i of check(t).filter((i) => i.suggestions[0]).sort((a, b) => b.start - a.start)) o = o.slice(0, i.start) + i.suggestions[0] + o.slice(i.end); return o.toLowerCase() }
for (const [t, x] of [['hurdan ireerei', 'хурдан ирээрэй'], ['bitgii uurlaarai', 'битгий уурлаарай'], ['hool idii', 'хоол идье'], ['kino uzii', 'кино үзье'], ['ta sainuu', 'та сайн уу'], ['utasdaarai za', 'утасдаарай за'], ['minii duu surguulid orson', 'миний дүү сургуульд орсон'], ['minii duu goy', 'миний дуу гоё'],
  ['eejruugee yavlaa', 'ээж рүүгээ явлаа'], ['bi gerluugee yavlaa', 'би гэр лүүгээ явлаа'], ...['privet kak dela', 'hola amigo', 'samsung galaxy', 'docker compose', 'happy birthday', 'guten morgen', 'machine learning', 'bon appetit'].map((x) => [x, x])]) if (fix(t) !== x) fail(t, fix(t))
const cy = toCyrillic('shine jiliin mend hurgeye'); if ((cy.text ?? cy).toLowerCase() !== 'шинэ жилийн мэнд хүргэе') fail(cy)
console.log(bad ? 'алдаа ' + bad : '✓ бүгд зөв'); process.exitCode = bad ? 1 : 0
