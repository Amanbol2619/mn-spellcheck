// Автоматыг шахаж бэлтгэнэ: node dict/pack.mjs <гаралт.tsv>
import fs from 'node:fs'
import z from 'node:zlib'
const p = { [z.constants.BROTLI_PARAM_QUALITY]: 11, [z.constants.BROTLI_PARAM_LGWIN]: 24 }
for (const [a, b] of [['.dawg', 'words'], ['.names.dawg', 'names']]) { const o = z.brotliCompressSync(fs.readFileSync(process.argv[2] + a), { params: p }); fs.writeFileSync(new URL('./' + b + '.dawg.br', import.meta.url), o); console.log(b, o.length) }
