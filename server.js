// Вэб сервер: Node-ийн http (нэмэлт сан хэрэггүй, npm сангийн хамаарлыг цөөн байлгана)
import './limits.js'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'
import { check, toCyrillic, toMongolScript, fromMongolScript, warmMongol } from './spell.js'

const PUBLIC = fileURLToPath(new URL('./public', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
  '.apk': 'application/vnd.android.package-archive' }
const MAX_BODY = 200 * 1024

// IP тус бүрд минутад RATE_LIMIT хүсэлт (үнэгүй серверийг хэт ачаалахаас сэргийлнэ)
const RATE_LIMIT = +(process.env.RATE_LIMIT ?? 120)
const hits = new Map()
setInterval(() => hits.clear(), 60_000).unref()

// Хэрэглэгчийн санал хүсэлт: зөвхөн нэг үг ба сонгосон засвар (бүтэн текст биш)
const FEEDBACK_FILE = process.env.FEEDBACK_FILE ?? fileURLToPath(new URL('./feedback.jsonl', import.meta.url))
const EVENT_TYPES = new Set(['accept', 'ignore', 'add', 'wrong'])
const tally = new Map() // "type\tword\tsuggestion" → тоо

// Хэрэглээний нэргүй тоо: хэдэн шалгалт, хэдэн тэмдэгт, хэдэн өөр зочин. Текст, IP хадгалахгүй
// (зочныг ялгахдаа IP-г санамсаргүй давстай hash болгож, зөвхөн тоог нь авна). Цаг тутам логт бичнэ.
const SALT = crypto.randomBytes(16).toString('hex')
const day = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) // Улаанбаатарын цаг
const newUsage = () => ({ day: day(), pages: 0, web: 0, api: 0, ext: 0, suggest: 0, chars: 0, visitors: new Set() })
let usage = newUsage()
const total = { since: new Date().toISOString(), pages: 0, web: 0, api: 0, ext: 0, suggest: 0, chars: 0 }
let usageDirty = false
const usageJson = (u) => ({ day: u.day, pages: u.pages, checks_web: u.web, checks_api: u.api, checks_ext: u.ext, suggest: u.suggest, chars: u.chars, visitors: u.visitors.size })
function logUsage() {
  if (usageDirty) console.log('usage ' + JSON.stringify(usageJson(usage)))
  usageDirty = false
  if (usage.day !== day()) usage = newUsage()
}
setInterval(logUsage, 3600e3).unref()
// Шинэ хувилбар солигдох үед: ирсээр байгаа хүсэлтэд 4 сек хариулсаар, эхэлсэн хариуг дуусгаад унтарна
let stopping = false
process.on('SIGTERM', () => {
  if (stopping) return
  stopping = true
  logUsage()
  setTimeout(() => {
    server.close(() => process.exit(0))
    server.closeIdleConnections()
    setTimeout(() => process.exit(0), 15000).unref()
  }, 4000)
})
function count(key, ip, chars = 0) {
  if (usage.day !== day()) logUsage()
  usage[key]++; total[key]++
  usage.chars += chars; total.chars += chars
  usage.visitors.add(crypto.createHash('sha256').update(SALT + ip).digest('base64').slice(0, 12))
  usageDirty = true
}
const isBot = (req) => /uptimerobot|bot|crawler|spider|monitor/i.test(req.headers['user-agent'] ?? '')
const clientIp = (req) => (req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body)
  res.writeHead(status, { ...(isJson ? { 'Content-Type': 'application/json; charset=utf-8' } : {}), ...headers })
  res.end(isJson ? JSON.stringify(body) : body)
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      // Бага зэрэг хэтэрсэн биеийг уншиж хаяна: шууд тасалбал хөтөч 413 хариуг биш «холбогдсонгүй» гэж үзнэ
      if (size > MAX_BODY * 20) req.destroy()
      else if (size > MAX_BODY) { chunks.length = 0; reject(Object.assign(new Error('too large'), { status: 413 })) } else chunks.push(c)
    })
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) } catch { reject(Object.assign(new Error('bad json'), { status: 400 })) }
    })
    req.on('error', reject)
  })
}

// Хүнд ажлыг нэг нэгээр нь хийж, хооронд нь бусад хүсэлтэд (health) хариулна. Хэт олон хүлээгдвэл татгалзана
const MAX_QUEUE = 400000 // хүлээгдэж буй нийт тэмдэгт
let queue = Promise.resolve(), waiting = 0
function heavy(text, fn) {
  const n = text.length + 500
  if (waiting && waiting + n > MAX_QUEUE) return Promise.reject(Object.assign(new Error('busy'), { status: 503 }))
  waiting += n
  const r = queue.then(() => new Promise((ok) => setImmediate(ok))).then(fn)
  queue = r.catch(() => {}).then(() => { waiting -= n })
  return r
}

const cleanIgnore = (ignore) => (Array.isArray(ignore) ? ignore.slice(0, 5000).filter((w) => typeof w === 'string') : [])

async function api(req, res, url) {
  const ip = clientIp(req)
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Client' }
  if (req.method === 'OPTIONS') return send(res, 204, '', cors)
  const n = (hits.get(ip) ?? 0) + 1
  hits.set(ip, n)
  const h = { ...cors, 'X-RateLimit-Limit': String(RATE_LIMIT), 'X-RateLimit-Remaining': String(Math.max(0, RATE_LIMIT - n)) }
  if (n > RATE_LIMIT) return send(res, 429, { error: 'Хэт олон хүсэлт. Минутын дараа дахин оролдоно уу.' }, h)

  const p = url.pathname
  if (req.method === 'POST' && (p === '/api/check' || p === '/api/v1/check')) {
    const { text, ignore, latin, style } = await readJson(req)
    if (typeof text !== 'string') return send(res, 400, { error: 'text шаардлагатай' }, h)
    if (text.length > 50000) return send(res, 413, { error: 'Текст хэт урт (50,000 тэмдэгтээс ихгүй)' }, h)
    const t = Date.now()
    // latin: 'auto' (анхдагч), 'force' (латинаар бичсэнийг заавал кирилл болгох санал), 'off'
    const issues = await heavy(text, () => check(text, cleanIgnore(ignore), { latin: ['force', 'off'].includes(latin) ? latin : 'auto', style: style === true }))
    // Манай вэб хуудаснаас уу, гаднаас API-аар уу
    const ref = req.headers.referer ?? ''
    const src = req.headers['x-client'] === 'zuv-bichig-ext' ? 'ext' : ref && new URL(ref, 'http://x').host === req.headers.host ? 'web' : 'api'
    if (!isBot(req)) count(src, ip, text.length)
    return send(res, 200, { issues, ms: Date.now() - t }, h)
  }
  // Латинаас кирилл: POST /api/v1/cyrillic { text, auto? }
  if (req.method === 'POST' && p === '/api/v1/cyrillic') {
    const { text, auto } = await readJson(req)
    if (typeof text !== 'string') return send(res, 400, { error: 'text шаардлагатай' }, h)
    if (text.length > 50000) return send(res, 413, { error: 'Текст хэт урт (50,000 тэмдэгтээс ихгүй)' }, h)
    const t = Date.now()
    const r = await heavy(text, () => toCyrillic(text, { details: true, auto: auto === true }))
    if (!isBot(req)) count('api', ip, text.length)
    return send(res, 200, { ...r, ms: Date.now() - t }, h)
  }
  // Монгол бичиг: POST /api/v1/mongol { text, to?: 'mongol' | 'cyrillic' }
  if (req.method === 'POST' && p === '/api/v1/mongol') {
    const { text, to } = await readJson(req)
    if (typeof text !== 'string') return send(res, 400, { error: 'text шаардлагатай' }, h)
    if (text.length > 50000) return send(res, 413, { error: 'Текст хэт урт (50,000 тэмдэгтээс ихгүй)' }, h)
    const t = Date.now()
    const dir = to === 'cyrillic' || (to == null && /[\u1820-\u1842]/.test(text) && !/[а-яөү]/i.test(text)) ? 'cyrillic' : 'mongol'
    const r = await heavy(text, () => dir === 'cyrillic' ? fromMongolScript(text, { details: true }) : toMongolScript(text, { details: true }))
    if (!isBot(req)) count('api', ip, text.length)
    return send(res, 200, { ...r, to: dir, ms: Date.now() - t }, h)
  }
  // Нэг үгийн шалгалт: GET /api/v1/suggest?word=мунгу
  if (req.method === 'GET' && p === '/api/v1/suggest') {
    const word = (url.searchParams.get('word') ?? '').trim()
    if (!word || word.length > 40 || /\s/.test(word)) return send(res, 400, { error: 'word: нэг үг (40 тэмдэгтээс богино)' }, h)
    const issue = (await heavy(word, () => check(word)))[0]
    if (!isBot(req)) count('suggest', ip)
    return send(res, 200, { word, correct: !issue, type: issue?.type ?? null, suggestions: issue ? issue.suggestions : [] }, h)
  }
  if (req.method === 'POST' && p === '/api/v1/feedback') {
    const body = await readJson(req)
    const events = Array.isArray(body?.events) ? body.events.slice(0, 50) : []
    const ok = []
    for (const e of events) {
      if (!e || !EVENT_TYPES.has(e.type)) continue
      const word = typeof e.word === 'string' ? e.word.trim().slice(0, 40) : ''
      const suggestion = typeof e.suggestion === 'string' ? e.suggestion.trim().slice(0, 60) : ''
      if (!word || /\s/.test(word)) continue
      const rec = { t: new Date().toISOString(), type: e.type, word, suggestion, issue: String(e.issue ?? '').slice(0, 12) }
      ok.push(rec)
      const k = `${rec.type}\t${word.toLowerCase()}\t${suggestion}`
      tally.set(k, (tally.get(k) ?? 0) + 1)
    }
    if (ok.length) {
      fs.appendFile(FEEDBACK_FILE, ok.map((r) => JSON.stringify(r)).join('\n') + '\n', () => {})
      for (const r of ok) console.log('feedback ' + JSON.stringify(r))
    }
    return send(res, 200, { received: ok.length }, h)
  }
  // Нэгтгэл: зөвхөн ADMIN_KEY тохируулсан үед
  if (req.method === 'GET' && p === '/api/v1/feedback/summary') {
    if (!process.env.ADMIN_KEY || url.searchParams.get('key') !== process.env.ADMIN_KEY) return send(res, 404, { error: 'not found' }, h)
    const rows = [...tally].sort((a, b) => b[1] - a[1]).slice(0, 500).map(([k, c]) => {
      const [type, word, suggestion] = k.split('\t')
      return { type, word, suggestion, n: c }
    })
    return send(res, 200, { rows }, h)
  }
  if (p === '/api/health') return send(res, 200, { ok: true }, h)
  // Хэрэглээний нэгтгэл (зөвхөн тоо): өнөөдөр ба сервер ассанаас хойш
  if (req.method === 'GET' && p === '/api/v1/stats') return send(res, 200, { today: usageJson(usage), since_start: { since: total.since, pages: total.pages, checks_web: total.web, checks_api: total.api, checks_ext: total.ext, suggest: total.suggest, chars: total.chars } }, h)
  return send(res, 404, { error: 'not found' }, h)
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed')
  let rel = decodeURIComponent(url.pathname)
  if (rel.endsWith('/')) rel += 'index.html'
  let file = path.join(PUBLIC, path.normalize(rel))
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden')
  if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html' // /api-docs → api-docs.html
  // Монгол бичгийн фонт: 375 КБ → 105 КБ (шахсан хувилбар), жилээр хадгална
  const font = file.endsWith('.ttf'), br = font && /\bbr\b/.test(req.headers['accept-encoding'] ?? '') && fs.existsSync(file + '.br')
  if (font) res.setHeader('Vary', 'Accept-Encoding')
  if (br) res.setHeader('Content-Encoding', 'br')
  fs.readFile(br ? file + '.br' : file, (err, data) => {
    if (err) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' })
    if (req.method === 'GET' && file.endsWith('.html') && !isBot(req)) count('pages', clientIp(req))
    send(res, 200, data, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': font ? 'public, max-age=31536000' : 'no-cache' })
  })
}

const server = http.createServer(async (req, res) => {
  if (stopping) res.setHeader('Connection', 'close')
  const url = new URL(req.url, 'http://x')
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url)
    else serveStatic(req, res, url)
  } catch (e) {
    if (!res.headersSent) send(res, e.status ?? 500, { error: e.status === 413 ? 'Текст хэт урт (50,000 тэмдэгтээс ихгүй)' : e.status === 503 ? 'Сервер ачаалалтай байна. Түр хүлээгээд дахин оролдоно уу.' : e.status ? 'Буруу хүсэлт' : 'Серверийн алдаа' }, { 'Access-Control-Allow-Origin': '*' })
    if (!e.status) console.error(e)
  }
})

const port = process.env.PORT || process.argv[2] || 3000
// Эхний хэрэглэгч удаан, хялбаршуулсан хариу авахгүйн тулд тооллын жагсаалт, хайлтыг урьдчилан ачаална
check('Монгол Улсын ерөгхийлгч хэлжээ. Тэр маш яглатай байна. Маш сайрхан өдөр байлаа.')
toCyrillic('sain baina uu, minii egch margaasj irne')
// Монгол бичгийн индексийг ажиллаж эхэлснийхээ дараа жижиг хэсгээр бэлдэнэ: хүсэлтүүд хооронд нь үйлчлүүлнэ
const warm = () => warmMongol() ? fromMongolScript('ᠴᠣᠴᠢᠷᠳᠠᠭᠤᠯᠠᠨ ᠬᠣᠲᠠ') : setTimeout(warm, 5)
server.listen(port, () => { console.log(`http://localhost:${port}`); setTimeout(warm, 200) })
