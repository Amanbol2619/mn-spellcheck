// Үйл үг бүр аль хэвийг авдаггүйг тэмдэглэнэ (сандаргах → сандаргалдах биш): node dict/voice.mjs (grow.mjs-ийн дараа)
// Хэвийг өөрийн дүрмээр залгаж, бичлэгийг нь лавлана. Авдаггүй хэв: үндэс + ъ + үсэг гэж verbs.dawg.br-д хадгална
import fs from 'node:fs'
import zlib from 'node:zlib'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { harmony } from './rules.mjs'
import { buildDawg, walk } from './dawg.mjs'
const F = new URL('./verbs.dawg.br', import.meta.url), b = zlib.brotliDecompressSync(fs.readFileSync(F)), V = [...walk(new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))].filter((w) => !w.includes('ъ'))
const N = 14
if (!isMainThread) {
  const { loadHunspell } = await import('../vendor/hunspell.mjs'), ref = (await import('dictionary-mn')).default
  const hun = await loadHunspell(), REF = hun.create(hun.mountBuffer(ref.aff, 'mn.aff'), hun.mountBuffer(ref.dic, 'mn.dic')), out = []
  const any = (l) => l.some((x) => REF.spell(x)) || l.some((x) => /хий(?:гд|лц|лд|лг)[аоө]х$|хийцг/.test(x) && REF.spell(x.replace(/[аоө](?=х$)|[аоө]{2}$/, (v) => 'э'.repeat(v.length)))) // хий-н дараа э: тархийлгэх
  for (let i = workerData; i < V.length; i += N) {
    const f = V[i].slice(0, -1), fr = /(?:гүй|[^аэоөуүийяеёнр]хий)[^аоуяё]*$/.test(f), h = fr ? 'э' : harmony(f), u = !fr && /[аоуяё]/.test(f) ? 'у' : 'ү', c = f.replace(/([^аэоөуүийяеё])[аэоөи]$/, '$1'), sw = c.replace(/([^аэоөуүийяеё])([^аэоөуүийяеё])$/, (_, x, y) => x + (/[жчш]/.test(x) ? 'и' : h) + y)
    const B = [...new Set([f, c + h, c + 'и'])], C = [...new Set([f, c, sw, c + 'ь'])], L = /[аэоөуүийяеё]$/.test(c)
    if (!any(B.map((x) => x + 'гд' + h + 'х'))) out.push(f + 'ъг')
    if (!any(B.map((x) => x + 'лц' + h + 'х'))) out.push(f + 'ъц')
    if (!any(B.map((x) => x + 'лд' + h + 'х'))) out.push(f + 'ъд')
    if (!any([c + u + u + 'лах', c + u + u + 'лэх', c + u + u + 'лох', c + u + u + 'лөх', c + 'иулах', ...(L ? [f + 'лг' + h + 'х', f + 'лгах', f + u + 'лах', f + u + 'лэх'] : [c + 'лг' + h + 'х', c + 'илг' + h + 'х', f + 'лг' + h + 'х', c + h + h + 'лг' + h + 'х'])])) out.push(f + 'ъу')
    if (!any(C.map((x) => x + 'схийх'))) out.push(f + 'ъс')
    if (!any(C.map((x) => x + 'цг' + h + h))) out.push(f + 'ъа')
  }
  parentPort.postMessage(out); process.exit(0)
}
const D = (await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: i }).on('message', ok).on('error', no))))).flat()
const n = {}; for (const x of D) n[x.at(-1)] = (n[x.at(-1)] ?? 0) + 1
const d = buildDawg([...V, ...D].sort()), o = zlib.brotliCompressSync(Buffer.from(d.buffer, d.byteOffset, d.byteLength), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } })
fs.writeFileSync(F, o); console.log('үндэс', V.length, 'авдаггүй хэв', n, 'хэмжээ', o.length)
