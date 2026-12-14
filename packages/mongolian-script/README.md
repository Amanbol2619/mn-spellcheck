# mongolian-script

Convert between **traditional Mongolian script** (Mongol bichig, монгол бичиг) and Mongolian **Cyrillic**, in both directions. Works offline with no dependencies, in Node and in browsers, and ships TypeScript types.

```sh
npm install mongolian-script
```

```js
import { toMongolScript, fromMongolScript } from 'mongolian-script'

toMongolScript('Монгол Улсын нийслэл')      // 'ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ ᠤᠨ ᠨᠡᠢᠰᠯᠡᠯ'
toMongolScript('Би сургуульдаа явлаа.')     // 'ᠪᠢ ᠰᠤᠷᠭᠠᠭᠤᠯᠢ ᠳᠠᠭᠠᠨ ᠶᠠᠪᠤᠯᠠᠭ᠎ᠠ᠃'
fromMongolScript('ᠰᠠᠶᠢᠨ ᠪᠠᠶᠢᠨ᠎ᠠ ᠤᠤ')        // 'Сайн байна уу'
```

## How it works

- **Lexicon.** It uses a lexicon of about 30,000 words and builds inflected forms as a stem plus a suffix, following classical orthography: номын → ᠨᠣᠮ ᠤᠨ, болсон → ᠪᠣᠯᠤᠭᠰᠠᠨ, боломжгүй → ᠪᠣᠯᠣᠮᠵᠢ ᠦᠭᠡᠢ.
- **Suffixes.** Case suffixes are attached with a narrow no-break space (U+202F), as Unicode recommends.
- **Spelling variants.** Script → Cyrillic accepts ᠶᠢ/ᠢ spellings, FVS and ZWJ characters, suffixes written after a plain space, and suffixes glued to the word.
- **Ambiguous words.** Words with the same script spelling, such as газрын/газарын or дарга/дараа, are resolved by word frequency and context.
- **Unknown words.** Words missing from the lexicon are guessed and marked. Pass `details: true` to get each word's `source`: `dict`, `rule`, `guess` or `abbr`.

```js
toMongolScript(text, { details: true })  // { text, words: [{ word, to, source, alternatives }] }
```

## Accuracy

On news text, 86% of words are converted from the lexicon or by rule; the rest are guesses. Of the lexicon and rule conversions, 97% come back as the original word when converted back to Cyrillic.

The same converter is published as [`mongol-bichig`](https://www.npmjs.com/package/mongol-bichig). It is also part of [`mongolian-spellcheck`](https://www.npmjs.com/package/mongolian-spellcheck), which adds spell checking and Latin → Cyrillic conversion. Try it online: https://mn-spellcheck.onrender.com/mongol-bichig

## Монгол хэлээр

Кирилл ↔ монгол бичиг хөрвүүлэгч. Хамааралгүй, интернэтгүй ажиллана. `toMongolScript` нь кириллээс монгол бичиг рүү, `fromMongolScript` нь монгол бичгээс кирилл рүү хөрвүүлнэ.

## Sources and license

- **Code:** MIT.
- **Lexicon:** [suragch/mongolian-datasets](https://github.com/suragch/mongolian-datasets) (CC0) and Wiktionary (CC BY-SA 4.0).
- **Word frequencies:** Mongolian Wikipedia (CC BY-SA 4.0).
