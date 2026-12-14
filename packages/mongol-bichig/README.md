# mongol-bichig

Кирилл ↔ монгол бичиг хөрвүүлэгч. Хамаарал (dependency) байхгүй, интернэтгүй ажиллана. Node болон хөтөч дээр ажиллана.

Cyrillic ↔ traditional Mongolian script (Unicode) converter. Offline, zero dependencies, Node and browsers.

```sh
npm install mongol-bichig
```

```js
import { toMongolScript, fromMongolScript } from 'mongol-bichig'

toMongolScript('Монгол Улсын нийслэл')      // 'ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ ᠤᠨ ᠨᠡᠢᠰᠯᠡᠯ'
toMongolScript('Би сургуульдаа явлаа.')     // 'ᠪᠢ ᠰᠤᠷᠭᠠᠭᠤᠯᠢ ᠳᠠᠭᠠᠨ ᠶᠠᠪᠤᠯᠠᠭ᠎ᠠ᠃'
fromMongolScript('ᠰᠠᠶᠢᠨ ᠪᠠᠶᠢᠨ᠎ᠠ ᠤᠤ')        // 'Сайн байна уу'
```

## Юу хийдэг вэ

- 30 мянга орчим үгийн толь дээр тулгуурлаж, хувирсан хэлбэрийг үндэс + нөхцлөөр бүтээнэ (номын → ᠨᠣᠮ ᠤᠨ, болсон → ᠪᠣᠯᠤᠭᠰᠠᠨ, боломжгүй → ᠪᠣᠯᠣᠮᠵᠢ ᠦᠭᠡᠢ).
- Нөхцлийг нарийн зайгаар (U+202F) залгана.
- Монгол бичгээс кирилл рүү хөрвүүлэхдээ ᠶᠢ/ᠢ, FVS, ZWJ, энгийн зай, зайгүй залгасан нөхцөл зэрэг бичлэгийн ялгааг тэвчинэ.
- Тольд олдоогүй үгийг таамаглана. `details: true` өгвөл үг бүрийн `source` (`dict`, `rule`, `guess`, `abbr`) буцаана.

```js
toMongolScript(text, { details: true })  // { text, words: [{ word, to, source, alternatives }] }
```

## Нарийвчлал

Мэдээний текстийн үгсийн 86% нь толь эсвэл дүрмээр хөрвөнө, үлдсэн нь таамаг. Толь, дүрмээр хөрвөсөн үгсийг буцааж кирилл болгоход 97% нь анхны үгээрээ гарна.

Үгийн алдаа шалгах, латинаас кирилл рүү хөрвүүлэх хэрэгтэй бол [mongolian-spellcheck](https://www.npmjs.com/package/mongolian-spellcheck) багцыг үзнэ үү. Ижил хөрвүүлэгч англи нэрээр: [mongolian-script](https://www.npmjs.com/package/mongolian-script). Онлайн хувилбар: https://mn-spellcheck.onrender.com/mongol-bichig

## Эх сурвалж, лиценз

Код: MIT. Толь: [suragch/mongolian-datasets](https://github.com/suragch/mongolian-datasets) (CC0), Wiktionary (CC BY-SA 4.0). Үгийн давтамж: Монгол Википедиа (CC BY-SA 4.0).
