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

### ✨ Латинаар бичсэнийг кирилл болгоно — `toCyrillic()`

Чат, мессеж, сэтгэгдэлд олон хүн монгол үгийг латин үсгээр бичдэг (`sain baina uu`). `toCyrillic()` ийм текстийг зөв кирилл бичиг болгоно. Үсэг бүрийг шууд солихгүй: тухайн үсгийн хослолоос гарч болох бүх кирилл хэлбэрийг бодит монгол текстэд хэр олон тохиолддогоор нь жиших замаар хамгийн магадлалтай үгийг сонгоно.

```js
import { toCyrillic } from 'mongolian-spellcheck'

toCyrillic('sain baina uu? bi unuudur ajil deeree yavj baina')
// 'сайн байна уу? би өнөөдөр ажил дээрээ явж байна'

toCyrillic('Ulaanbaatar hotod tsas orood mash huiten baina')
// 'Улаанбаатар хотод цас ороод маш хүйтэн байна'

toCyrillic('ter n ireh uu? hen ch medehgui')
// 'тэр нь ирэх үү? хэн ч мэдэхгүй'
```

#### Юуг шийддэг вэ

| Латинаар | Кирилл | Тайлбар |
|---|---|---|
| `unuudur`, `hun`, `ugluu` | өнөөдөр, хүн, өглөө | `u` → у/ү/ө, `o` → о/ө: аль нь бодит үг болохыг давтамжаар сонгоно |
| `huvd`, `surguul` | хувьд, сургууль | бичихдээ орхисон **ь**-г нөхнө |
| `hun uu`, `ochih uu`, `hiih uu` | хүн үү, очих уу, хийх үү | асуух сул үгийг өмнөх үгийн **эгшиг зохицлоор** |
| `neg bus avmaar`, `ene ug ni` | нэг **бүс** авмаар, энэ **үг** нь | хоёрдмол үгийг (бус/бүс, уг/үг) **хөрш үгсээр** нь ялгана |
| `kh`, `ch`, `sh`, `ts`, `ya`, `yu`, `yo`, `ii` | х, ч, ш, ц, я, ю, ё, ий | олон янзын бичлэгийг (`h`/`kh`, `q`=ө, `w`=в) хүлээн авна |
| `bna`, `bnuu`, `n`, `ch`, `l`, `ym` | байна, байна уу, нь, ч, л, юм | чатын товчлол, сул үг |
| `yavii`, `tegii`, `hurgey` | явъя, тэгье, хүргэе | чатын бичлэгийн төгсгөл |
| `SAIN BAINA UU` | САЙН БАЙНА УУ | том, жижиг үсгийг хадгална (`Ulaanbaatar` → Улаанбаатар) |

**Хөндөхгүй зүйлс:** англи үг (`Facebook`, `hello`, `the`), товчлол (`USB`, `NASA`), тоо, цэг таслал. Товчлолын ард залгасан нөхцөлийг л солино:

```js
toCyrillic('Facebook deer zurag tavilaa, USB-g avlaa')
// 'Facebook дээр зураг тавилаа, USB-г авлаа'
```

#### Сонголтууд

```js
toCyrillic(text, { auto: true })     // текстийн ихэнх нь латин монгол биш бол (англи текст) огт өөрчлөхгүй
toCyrillic(text, { details: true })  // юуг юу болгосныг, бусад хувилбарыг буцаана
```

`auto` нь хэрэглэгчийн оруулсан текст англи эсвэл монгол уу гэдгийг мэдэхгүй үед хэрэгтэй (чат бот, сэтгэгдлийн систем). Анхдагчаар (`auto` байхгүй) текстийг латин монгол гэж үзэж, таньсан бүх үгийг хөрвүүлнэ.

`details: true` үед:

```js
toCyrillic('bi neg bus avmaar bna', { details: true })
// {
//   text: 'би нэг бүс авмаар байна',
//   words: [
//     { start: 0, end: 2, word: 'bi', to: 'би', alternatives: [] },
//     { start: 7, end: 10, word: 'bus', to: 'бүс', alternatives: ['бус', 'бөс'] },
//     ...
//   ]
// }
```

`alternatives`-ийг хэрэглэгчид сонголт болгон харуулж болно (жишээ нь, үгэн дээр дарахад).

#### Нарийвчлал

- Мэдээний 10,800 үгийг латинаар бичээд буцааж хөрвүүлэхэд **92%** нь яг зөв гарсан.
- Чатын хэллэгийн 47 өгүүлбэр дээр үгийн **97%** зөв.
- Англи текстийн 148 мянган үгээс (npm-ийн баримт бичиг) `auto` горимд **0** үг хөрвүүлсэн.
- Хурд: богино мессеж ~0.1 мс, санах ой нэмэлтээр ~12 MB.

Алдах тохиолдол: ижил латин бичлэгтэй хоёр түгээмэл үг (`duu` → дуу/дүү, `zuun` → зуун/зүүн) хөршөөрөө ялгагдахгүй бол давтамж ихтэйг нь сонгоно; толь, корпуст байхгүй шинэ үг, хүний нэрийг хөрвүүлэхгүй орхино.

#### `check()`-тэй хамт

`check()` латинаар бичсэн монгол өгүүлбэрийг автоматаар таньж, үг бүрийг `type: 'latin'` болгон буцаана. `suggestions[0]` нь кирилл хэлбэр. Ингэснээр нэг товчоор бүгдийг солих эсвэл үг бүрээр санал болгох боломжтой (сайт дээрх «Кирилл болгох» товч ингэж ажилладаг).

#### Командын мөр ба вэб API

```
npx mongolian-spellcheck -c "sain baina uu"     # сайн байна уу
cat chat.txt | npx mongolian-spellcheck --cyrillic
```

```
POST https://mn-spellcheck.onrender.com/api/v1/cyrillic
{ "text": "sain baina uu", "auto": false }
→ { "text": "сайн байна уу", "words": [...], "ms": 1 }
```

`type`: `spelling` алдаа · `suspect` толинд байгаа ч буруу байх магадлалтай · `name` толинд байхгүй нэр · `repeat` давхардсан үг · `latin` кирилл үгэнд латин үсэг, эсвэл латинаар бичсэн монгол үг.

**Хаана ашиглах вэ:** Node.js backend (Express, NestJS), Next.js/Nuxt-ийн серверийн хэсэг (API route). Хөтөч дотор (React, Vue frontend) ажиллахгүй — тэнд вэб API-г дуудна эсвэл өөрийн backend-ээ дамжуулна. Жишээнүүд: https://mn-spellcheck.onrender.com/api-docs

## Командын мөр

```
npx mongolian-spellcheck "Өнөдөр би сургуль руу явлаа"
npx mongolian-spellcheck file.txt
npx mongolian-spellcheck --json file.txt
npx mongolian-spellcheck -c "sain baina uu"   # латинаас кирилл
```

## Вэб API

Суулгахгүйгээр: `POST https://mn-spellcheck.onrender.com/api/v1/check` `{ "text": "…" }`, латинаас кирилл: `POST /api/v1/cyrillic`. Дэлгэрэнгүй: https://mn-spellcheck.onrender.com/api-docs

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
