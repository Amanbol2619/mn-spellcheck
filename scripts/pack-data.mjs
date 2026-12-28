// data/*.tsv → data/*.tsv.br (npm багцад зөвхөн шахсан хувилбар орно; spell.js шууд задална)
// Ажиллуулах: npm run pack-data (prepublishOnly үед автоматаар)
import fs from 'node:fs'
import zlib from 'node:zlib'

for (const f of ['freq', 'known', 'context', 'latctx', 'topic', 'gram', 'caps', 'english']) {
  const src = new URL(`../data/${f}.tsv`, import.meta.url)
  const raw = Buffer.from(fs.readFileSync(src, 'utf8').replace(/\r/g, '')) // Windows дээр CRLF болсон байж болно
  const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } })
  fs.writeFileSync(new URL(`../data/${f}.tsv.br`, import.meta.url), br)
  console.log(`${f}.tsv ${(raw.length / 1e6).toFixed(2)} MB → ${(br.length / 1e6).toFixed(2)} MB`)
}
