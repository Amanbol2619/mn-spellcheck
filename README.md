# mongolian-spellcheck

Монгол хэлний зөв бичгийн шалгагч. Алдаатай үгийг илрүүлж, засварын санал гаргана. Онлайн: https://mn-spellcheck.onrender.com

**Mongolian spell checker** for Node.js (Cyrillic script), with **Latin → Cyrillic conversion** of Mongolian written in Latin letters (`sain baina uu` → `сайн байна уу`). Detects misspellings, wrong case endings, merged words and real-word errors (хол → хоол), and suggests corrections that occur in real Mongolian text. Works offline; also available as a free web API.

```
npm install mongolian-spellcheck
```

```js
import { check, suggest, spell } from 'mongolian-spellcheck'

check('Өнөдөр би сургуль руу явлаа')
// [
//   { start: 0, end: 6, word: 'Өнөдөр', type: 'spelling', message: 'Үсгийн алдаатай байж магадгүй', suggestions: ['Өнөөдөр', 'Өндөр'] },
//   { start: 10, end: 17, word: 'сургуль', type: 'spelling', message: '…', suggestions: ['сургууль'] }
// ]

suggest('мунгу')   // ['мөнгө']
spell('мөнгө')     // true
check(text, ['Батаа'])  // 2 дахь аргумент: алдаа гэж тооцохгүй үгс (хэрэглэгчийн толь)
```

### ✨ Латинаар бичсэнийг кирилл болгоно

Чат, мессежинд латинаар бичсэн монгол текстийг автоматаар таньж, кирилл болгоно. Англи текст, нэр, товчлолыг хөндөхгүй.

```js
import { toCyrillic } from 'mongolian-spellcheck'

toCyrillic('sain baina uu? bi unuudur ajil deeree yavj baina')
// 'сайн байна уу? би өнөөдөр ажил дээрээ явж байна'
toCyrillic('Ulaanbaatar hotod tsas orood mash huiten baina')
// 'Улаанбаатар хотод цас ороод маш хүйтэн байна'
```

`u` → у/ү/ө, `o` → о/ө, `h`/`kh` → х, `ch`, `sh`, `ts`, `ya`/`yu`/`yo`, орхисон ь (`huvd` → хувьд), асуух сул үгийн эгшиг зохицол (`hun uu` → хүн үү) зэргийг бодит текстийн давтамжаар шийднэ. Мэдээний текст дээр үгийн ~92% зөв хөрвөнө; англи текстийг (148 мянган үг) бараг огт хөндөөгүй.
`check()` ийм үгийг `type: 'latin'` болгож, санал (`suggestions`) дотор кирилл хэлбэрийг өгнө.

`type`: `spelling` алдаа · `suspect` толинд байгаа ч буруу байх магадлалтай · `name` толинд байхгүй нэр · `repeat` давхардсан үг · `latin` кирилл үгэнд латин үсэг, эсвэл латинаар бичсэн монгол үг.

**Хаана ашиглах вэ:** Node.js backend (Express, NestJS), Next.js/Nuxt-ийн серверийн хэсэг (API route). Хөтөч дотор (React, Vue frontend) ажиллахгүй — тэнд вэб API-г дуудна эсвэл өөрийн backend-ээ дамжуулна. Жишээнүүд: https://mn-spellcheck.onrender.com/api-docs

## Командын мөр

```
npx mongolian-spellcheck "Өнөдөр би сургуль руу явлаа"
npx mongolian-spellcheck file.txt
npx mongolian-spellcheck --json file.txt
```

## Вэб API

Суулгахгүйгээр: `POST https://mn-spellcheck.onrender.com/api/v1/check` `{ "text": "…" }`. Дэлгэрэнгүй: https://mn-spellcheck.onrender.com/api-docs

## Юуг барьдаг вэ

- о/ө, у/ү, е/ё, и/й, ь/ъ андуурал, орос гараар бичсэн (хуухдууд → хүүхдүүд), латин зуршил (мунгу → мөнгө, иум → юм)
- давхар үсэг, эгшиг дутуу/илүү (сургуль → сургууль, мэдэлэл → мэдээлэл)
- нөхцөл, дагавар (хотийн → хотын, банкиний → банкны, эхлэнэ → эхэлнэ, уулзая → уулзъя)
- нийлүүлж бичсэн үг (сайнбайна → сайн байна, гэрлүү → гэр лүү, хэзээч → хэзээ ч)
- асуух сул үг (юу бэ → юу вэ, ирсэн уу → ирсэн үү, байгаа уу → байгаа юу)
- чатын товчлол (бн → байна, бгаа → байгаа), жижиг үсгээр бичсэн оноосон нэр (улаанбаатар → Улаанбаатар)
- толинд байгаа ч бараг хэрэглэгддэггүй хэлбэр (агарын → агаарын)
- үгийн дунд зай орсон (мон гол → монгол), нийлүүлсэн сул үг (байгааюм → байгаа юм, юмбэ → юм бэ)
- тоонд залгасан нөхцөлийн эгшиг зохицол (1-ны → 1-ний, 4-аас → 4-өөс)
- контекстоор: толинд байгаа ч буруу үг (олон хун ирсэн → хүн); ө/ү-гүй бичсэн текстэд хун → хүн, бух → бүх
- латинаар бичсэн монгол текст (sain baina uu → сайн байна уу)
- зураастай үг (баян-өлгий → Баян-Өлгий, тогт-вортой → тогтвортой, хот-ын → хотын)
- нэг текстэд тогтмол бичигдсэн танихгүй нэрийг (Уайтхид, Жуффрегийн) дахин дахин тэмдэглэхгүй

Зөвхөн бодит текстэд гардаг үгийг санал болгоно (зохиомол хэлбэр гаргахгүй).

## Хөгжүүлэлт

```
npm install
npm start                                 # http://localhost:3000 (вэб + API)
node test/bench.mjs                        # гараар бэлдсэн алдааны жагсаалт
CASES=cases2.txt node test/bench.mjs       # тохируулгад ашиглаагүй жагсаалт (cases3-5 мөн)
node test/synth.mjs <freq.tsv> 3000        # автоматаар алдаа оруулж шалгах
node test/fp.mjs <зөв текстийн хавтас>      # зөв текстэд буруу тэмдэглэх хувь
```

## Эх сурвалж

- Толь: [dictionary-mn](https://www.npmjs.com/package/dictionary-mn) / [zuv.bichig.dev](https://zuv.bichig.dev) (Hunspell mn_MN, LPPL-1.3c), [hunspell-asm](https://www.npmjs.com/package/hunspell-asm)-ийн WASM build (MIT, `vendor/` дотор хуулсан; Hunspell нь MPL-1.1/GPL-2.0/LGPL-2.1)
- Үгийн давтамж: Монгол Википедиа, Leipzig Corpora (mon_news_2020), CC-100 вэб текст

## Холбоо барих

Санал хүсэлт, алдаа, хамтран ажиллах: Amo, amanbolamo@gmail.com

MIT лиценз (код). Толь нь тусдаа багц, өөрийн лицензтэй.
