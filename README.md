# Зөв бичиг: монгол хэлний алдаа шалгагч (MVP)

```
npm install
npm start          # http://localhost:3000  (PORT env эсвэл `node server.js 3010`)
```

- `spell.js`: Hunspell (hunspell-asm, WASM) + `dictionary-mn` толь, дээр нь о/ө, у/ү, е/ё, и/й, ь/ъ, -ын/-ийн андуурлын дүрэм, латин үсэг холилдсон үг, давхар үг шалгана.
- `server.js`: `POST /api/check { text, ignore[] }` → `{ issues: [{ start, end, word, type, message, suggestions }] }`
- `public/index.html`: editor. Хэрэглэгчийн толь localStorage-д хадгалагдана.

Толь: https://zuv.bichig.dev (LPPL-1.3c).
