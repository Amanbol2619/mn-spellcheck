# mongolian-spellcheck

Монгол хэлний зөв бичгийн шалгагч Node.js-д зориулсан сан. Алдаатай үгийг олж, засварын санал өгнө. Латинаар бичсэн монгол текстийг кирилл болгох, кириллийг монгол бичиг рүү (мөн эсрэгээр) хөрвүүлэх боломжтой. Онлайн хувилбар: https://mn-spellcheck.onrender.com

**Mongolian spell checker** for Node.js (Cyrillic). Finds misspellings and suggests fixes; also converts Mongolian written in Latin letters to Cyrillic, and Cyrillic ↔ traditional Mongolian script (Mongol bichig).

```
npm install mongolian-spellcheck
```

## 1. Алдаа шалгах

```js
import { check, suggest, spell } from 'mongolian-spellcheck'

check('Өнөдөр би сургуль руу явлаа')
// [
//   { start: 0,  end: 6,  word: 'Өнөдөр',  type: 'spelling', suggestions: ['Өнөөдөр', 'Өндөр'] },
//   { start: 10, end: 17, word: 'сургуль', type: 'spelling', suggestions: ['сургууль'] }
// ]

suggest('мунгу')   // ['мөнгө']
spell('мөнгө')     // true
check(text, ['Батаа'])   // 2 дахь аргумент: алдаа гэж тооцохгүй үгс
```

`type`:

| Утга | Юу гэсэн үг вэ |
|---|---|
| `spelling` | үсгийн алдаа |
| `suspect` | толинд байгаа ч буруу байх магадлалтай (олон **хун** → хүн) |
| `name` | толинд байхгүй нэр |
| `repeat` | давхардсан үг |
| `latin` | латин үсэг холилдсон, эсвэл латинаар бичсэн үг |
| `style` | зай, цэг таслал, том үсэг (зөвхөн `check(text, [], { style: true })` үед) |

**Юуг барьдаг вэ**

- о/ө, у/ү, е/ё, и/й, ь/ъ андуурал: мунгу → мөнгө, хуухдууд → хүүхдүүд
- давхар үсэг, эгшиг дутуу: сургуль → сургууль, мэдэлэл → мэдээлэл
- нөхцөл, дагавар: хотийн → хотын, банкиний → банкны, уулзая → уулзъя
- нийлүүлж, салгаж бичсэн: сайнбайна → сайн байна, мон гол → монгол
- асуух сул үг: юу бэ → юу вэ, ирсэн уу → ирсэн үү
- тоон дээрх нөхцөл: 1-ны → 1-ний, 4-аас → 4-өөс, 25ны → 25-ны, 1990оны → 1990 оны
- `style: true` бол: ирсэн.Би → ирсэн. Би, Алим ,лийр → Алим, лийр, монголд → Монголд, өгүүлбэрийн эхний том үсэг
- зураастай үг: баян-өлгий → Баян-Өлгий, тогт-вортой → тогтвортой
- контекстоор: олон хун ирсэн → хүн
- чатын товчлол: бн → байна, бгаа → байгаа

Зөвхөн бодит текстэд гардаг үгийг санал болгоно, зохиомол хэлбэр гаргахгүй.

## 2. Латинаас кирилл

```js
import { toCyrillic } from 'mongolian-spellcheck'

toCyrillic('sain baina uu? margaash uulzah uu')
// 'сайн байна уу? маргааш уулзах уу'

toCyrillic('bi odoo zavgvi bn, hiihu')
// 'би одоо завгүй байна, хийх үү'
```

Чатад түгээмэл бичлэгийг таньдаг: `u`/`v` → у/ү/ө, орхисон ь (`huvd` → хувьд), `-gu` → -гүй, товчлол (`bn`, `n`, `ch`). Хоёрдмол үгийг хөрш үгээр нь ялгана (`neg bus avmaar` → нэг **бүс** авмаар). Англи үг, товчлол хэвээр үлдэнэ (`Facebook`, `USB`).

```js
toCyrillic(text, { auto: true })     // англи текст бол огт өөрчлөхгүй
toCyrillic(text, { details: true })  // { text, words: [{ word, to, alternatives }] }
```

Нарийвчлал: мэдээний текстэд 95%, чатын хэллэгт 97% үг зөв хөрвөнө.

## 3. Монгол бичиг

```js
import { toMongolScript, fromMongolScript } from 'mongolian-spellcheck'

toMongolScript('Монгол Улсын нийслэл')   // 'ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ ᠤᠨ ᠨᠡᠢᠰᠯᠡᠯ'
fromMongolScript('ᠬᠣᠲᠠ ᠳᠤ ᠣᠯᠠᠨ ᠬᠦᠮᠦᠨ')     // 'Хотод олон хүн'
```

30 мянга орчим үгийн толь дээр тулгуурлаж, хувирсан хэлбэрийг үндэс + нөхцлөөр бүтээнэ (номын → ᠨᠣᠮ ᠤᠨ, болсон → ᠪᠣᠯᠤᠭᠰᠠᠨ). Нөхцлийг нарийн зайгаар (U+202F) залгана. Тольд олдоогүй үгийг таамаглана: `details: true` өгвөл үг бүрийн `source` (`dict`, `rule`, `guess`) буцаана.

```js
toMongolScript(text, { details: true })  // { text, words: [{ word, to, source, alternatives }] }
```

Зөвхөн хөрвүүлэгч хэрэгтэй бол тусдаа жижиг багц бий (хамааралгүй, хөтөч дээр ч ажиллана, ~0.5 МБ): `npm install mongolian-script` (эсвэл ижил агуулгатай `mongol-bichig`), дараа нь `import { toMongolScript } from 'mongolian-script'`.

Нарийвчлал: мэдээний текстийн үгсийн 86% нь толь эсвэл дүрмээр хөрвөнө, үлдсэн нь таамаг. Толь, дүрмээр хөрвөсөн үгсийг буцааж кирилл болгоход 97% нь анхны үгээрээ гарна.

## Командын мөр

```
npx mongolian-spellcheck "Өнөдөр би сургуль руу явлаа"
npx mongolian-spellcheck --json file.txt
npx mongolian-spellcheck -c "sain baina uu"     # сайн байна уу
npx mongolian-spellcheck -m "Монгол хэл"         # ᠮᠣᠩᠭᠣᠯ ᠬᠡᠯᠡ
npx mongolian-spellcheck --from-mongol "ᠮᠣᠩᠭᠣᠯ ᠬᠡᠯᠡ"  # монгол хэл
```

## Вэб API

Суулгахгүйгээр ашиглах: `POST /api/v1/check`, `POST /api/v1/cyrillic`, `POST /api/v1/mongol`. Дэлгэрэнгүй: https://mn-spellcheck.onrender.com/api-docs

**Хаана ашиглах вэ:** Node.js backend (Express, NestJS), Next.js/Nuxt-ийн серверийн хэсэг. Хөтөч дотор ажиллахгүй: тэнд вэб API-г дуудна.

## Хөгжүүлэлт

```
npm install
npm start                                 # http://localhost:3000 (вэб + API)
node test/bench.mjs                        # гараар бэлдсэн алдааны жагсаалт
CASES=cases2.txt node test/bench.mjs       # тохируулгад ашиглаагүй жагсаалт (cases3-5 мөн)
node test/synth.mjs <freq.tsv> 3000        # автоматаар алдаа оруулж шалгах
node test/fp.mjs <зөв текстийн хавтас>      # зөв текстэд буруу тэмдэглэх хувь
node test/sentence-convert.mjs             # бүтэн өгүүлбэр: латин (4 хэв), монгол бичгийн хөрвүүлэлт
node test/random-text.mjs                   # ажиллуулах бүрд өөр 400 өгүүлбэр: латин, алдаа, худал дохио, монгол бичиг
node test/joins.mjs                        # үгийн дунд зай, наалдсан үг, PDF-ийн мөр таслал
node test/mistakes.mjs                     # үсэг андуурсан, нэг үгэнд хоёр алдаатай; өдөр тутмын зөв өгүүлбэр
node test/style.mjs                        # зай, цэг таслал, том үсэг, тоо, харь үг, хүний нэр
```

## Эх сурвалж

- Толь (`dict/`): Wiktionary, Википедиа (CC BY-SA 4.0), mongolian-datasets (CC0), [Gege Toli contributors](https://github.com/gege-mn/gege-toli) (CC BY 4.0; дутуу үгсийг сонгож, дүрмээр хувилгасан). `dict/stems.tsv` болон түүнээс гарсан файлууд CC BY-SA 4.0
- Монгол бичгийн толь: [mongolian-datasets](https://github.com/suragch/mongolian-datasets) (Greg Eck, Mazaalai; CC0 1.0), Wiktionary-ийн монгол үгс [kaikki.org](https://kaikki.org/dictionary/Mongolian/)-оор (CC BY-SA 4.0). `data/mongol-lexicon.js` файл CC BY-SA 4.0, бусад код MIT.
- Бичлэг лавлах, харьцуулах тестэд (багцад ороогүй): [dictionary-mn](https://www.npmjs.com/package/dictionary-mn) / [zuv.bichig.dev](https://zuv.bichig.dev) (LPPL-1.3c), [hunspell-asm](https://www.npmjs.com/package/hunspell-asm)-ийн WASM (MIT, `vendor/`; Hunspell нь MPL-1.1/GPL-2.0/LGPL-2.1)
- Хөрш үгийн холбоос (`data/gram.tsv`, `data/pairs.bin.br`), `test/wiki-sentences.txt`: [Монгол Википедиа](https://mn.wikipedia.org)-гаас (CC BY-SA 4.0)
- Үгийн давтамж: Монгол Википедиа, Leipzig Corpora (mon_news_2020), CC-100 вэб текст

## Холбоо барих

Санал хүсэлт, алдаа, хамтран ажиллах: Amo, amanbolamo@gmail.com

MIT лиценз (код). Толь болон үгийн өгөгдөл CC BY-SA 4.0.
