// Дүрмээс санамсаргүй гарсан, лавлахад ч манай текстэд ч байхгүй богино хэлбэрийг хасна: node dict/ban.mjs <forms>
import fs from 'node:fs'
import zlib from 'node:zlib'
import readline from 'node:readline'
import { buildDawg } from './dawg.mjs'
import { readData } from '../store.js'
const { loadHunspell } = await import('../vendor/hunspell.mjs'), ref = (await import('dictionary-mn')).default
const hun = await loadHunspell(), REF = hun.create(hun.mountBuffer(ref.aff, 'mn.aff'), hun.mountBuffer(ref.dic, 'mn.dic'))
const F = new Set(readData('freq').split('\n').map((l) => l.split('\t')[0])), hand = new Set(fs.readFileSync(new URL('./own-words.txt', import.meta.url), 'utf8').split(/\s+/)), ban = []
for (const l of fs.readFileSync(new URL('./stems.tsv', import.meta.url), 'utf8').split('\n')) { const [w, t] = l.split('\t'); if (w.length > 3 && (t === 'k' || !REF.spell(w))) hand.add(w) } // лавлахад байхгүй ч манай сан мэдэх шинэ, харь үг: лимонад, абрикос
const mine = (w) => { for (let i = w.length; i > 2; i--) if (hand.has(w.slice(0, i))) return true; return false }
for await (const w of readline.createInterface({ input: fs.createReadStream(process.argv[2]) })) if (w.length > 1 && w.length < 8 && !F.has(w) && !mine(w) && !REF.spell(w)) ban.push(w)
const d = buildDawg([...new Set(ban)].sort()), o = zlib.brotliCompressSync(Buffer.from(d.buffer, d.byteOffset, d.byteLength), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } })
fs.writeFileSync(new URL('./ban.dawg.br', import.meta.url), o); console.log('хориг', ban.length, o.length, ban.sort(() => Math.random() - .5).slice(0, 80).join(' '))
