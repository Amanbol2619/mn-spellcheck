// Hunspell WASM-ийг шууд ачаалагч. hunspell-asm 4.0.2-ийн build (vendor/hunspell.cjs)-ийг ашиглана,
// харин түүний emscripten-wasm-loader, nanoid хамаарлыг авахгүй (nanoid-ийн хуучин хувилбар npm audit-д гардаг).
import { createRequire } from 'node:module'
import fs from 'node:fs'
import zlib from 'node:zlib'

const runtime = createRequire(import.meta.url)('./hunspell.cjs')

export async function loadHunspell(timeout = 10000) {
  // Модуль өөрөө then-тэй тул resolve(m) гацна, тиймээс { m } гэж ороож өгнө
  const { m: mod } = await new Promise((resolve, reject) => {
    const m = { wasmBinary: zlib.brotliDecompressSync(fs.readFileSync(new URL('./hunspell.wasm.br', import.meta.url))) }
    const t = setTimeout(() => reject(new Error('Hunspell WASM ачаалж чадсангүй')), timeout)
    m.onAbort = (r) => { clearTimeout(t); reject(r instanceof Error ? r : new Error(String(r))) }
    m.onRuntimeInitialized = () => { clearTimeout(t); resolve({ m }) }
    runtime(m)
  })
  const { cwrap, FS, _free, _malloc, allocateUTF8, getValue, UTF8ToString } = mod
  const api = {
    create: cwrap('Hunspell_create', 'number', ['number', 'number']),
    spell: cwrap('Hunspell_spell', 'number', ['number', 'number']),
    suggest: cwrap('Hunspell_suggest', 'number', ['number', 'number', 'number']),
    freeList: cwrap('Hunspell_free_list', null, ['number', 'number', 'number']),
    add: cwrap('Hunspell_add', 'number', ['number', 'number'])
  }
  FS.mkdir('/dict')
  // Мөрийг WASM санах ойд хуулж fn-д дамжуулаад чөлөөлнө
  const withStr = (s, fn) => {
    const p = allocateUTF8(s.normalize())
    try { return fn(p) } finally { _free(p) }
  }
  return {
    mountBuffer(buf, name) {
      const path = `/dict/${name}`
      FS.writeFile(path, buf, { encoding: 'binary' })
      return path
    },
    create(affPath, dicPath) {
      const h = withStr(affPath, (a) => withStr(dicPath, (d) => api.create(a, d)))
      return {
        spell: (w) => !!withStr(w, (p) => api.spell(h, p)),
        suggest(w) {
          const listPtr = _malloc(4)
          const n = withStr(w, (p) => api.suggest(h, listPtr, p))
          const arr = getValue(listPtr, '*')
          const out = []
          for (let i = 0; i < n; i++) out.push(UTF8ToString(getValue(arr + i * 4, '*')))
          api.freeList(h, listPtr, n)
          _free(listPtr)
          return out
        },
        addWord: (w) => withStr(w, (p) => api.add(h, p))
      }
    }
  }
}
