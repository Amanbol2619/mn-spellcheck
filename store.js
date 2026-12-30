// Өгөгдлийн файлыг (data/*.tsv.br) шигүү хэлбэрээс нь буцааж текст болгоно. Шахагч нь: scripts/pack-data.mjs
// Үсэг бүр 1 байт; үгийн жагсаалт цагаан толгойн дарааллаар, тоо нь тусдаа; хөрш үгс дугаараараа
import fs from 'node:fs'
import zlib from 'node:zlib'

const ODD = { 1: 0x4e9, 2: 0x4e8, 3: 0x4af, 4: 0x4ae } // өӨүҮ
const TABLE = Uint16Array.from({ length: 256 }, (_, i) => ODD[i] ?? (i < 128 ? i : 0x400 + i - 128))
const text = (b) => {
  const u = new Uint16Array(b.length)
  for (let i = 0; i < b.length; i++) u[i] = TABLE[b[i]]
  return new TextDecoder('utf-16le').decode(u)
}
const list = (b) => (b.length ? text(b).split('\n') : [])
// Тоонуудыг дараалан уншина (бүгдийг массивт хийхгүй: санах ой хэмнэнэ)
function reader(b) {
  let i = 0
  return () => {
    let x = 0, m = 1
    while (b[i] > 127) { x += (b[i++] & 127) * m; m *= 128 }
    return x + b[i++] * m
  }
}
function parts(b) {
  const out = []
  for (let i = 0; i < b.length;) { const n = b.readUInt32LE(i); out.push(b.subarray(i + 4, i + 4 + n)); i += 4 + n }
  return out
}
// add(үг, тоо): их нь эхэндээ, тэнцүү бол цагаан толгойгоор
function counts([w, n], add) {
  const ws = list(w), next = reader(n), ns = Uint32Array.from(ws, next)
  for (const i of Uint32Array.from(ws, (_, i) => i).sort((a, b) => ns[b] - ns[a] || a - b)) add(ws[i], ns[i])
}
// add('P', a, b) хосууд, add('U', үг, тоо), add('L', өмнөх, үг, тоо), add('R', үг, дараах, тоо)
function context(p, add) {
  for (const l of list(p[0])) { const [a, b] = l.split('\t'); add('P', a, b) }
  const u = reader(p[2])
  for (const w of list(p[1])) add('U', w, u())
  for (const [k, at] of [['L', 3], ['R', 8]]) {
    const near = list(p[at + 1]), size = reader(p[at + 2]), gap = reader(p[at + 3]), n = reader(p[at + 4])
    for (const w of list(p[at])) for (let c = size(), v = -1; c > 0; c--) {
      v += gap() + 1
      if (k === 'L') add(k, near[v], w, n())
      else add(k, w, near[v], n())
    }
  }
}
export const KIND = { freq: counts, known: counts, context, latctx: context }
export function unpack(name, buf) {
  const p = parts(zlib.brotliDecompressSync(buf))
  if (!KIND[name]) return text(p[0])
  const out = []
  KIND[name](p, (...a) => { out.push(a.join('\t')) })
  return out.join('\n') + '\n'
}
const file = (name) => new URL(`./data/${name}.tsv.br`, import.meta.url)
// name: 'freq', 'context' …
export const readData = (name) => (fs.existsSync(file(name)) ? unpack(name, fs.readFileSync(file(name))) : '')
// Мөр бүрийг add-д шууд дамжуулна (завсрын текст үүсгэхгүй)
export function eachRow(name, add) {
  if (fs.existsSync(file(name))) KIND[name](parts(zlib.brotliDecompressSync(fs.readFileSync(file(name)))), add)
}
