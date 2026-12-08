// Вэб сервер: Node-ийн http (нэмэлт сан хэрэггүй, npm сангийн хамаарлыг цөөн байлгана)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { check } from './spell.js'

const PUBLIC = fileURLToPath(new URL('./public', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' }
const MAX_BODY = 200 * 1024

// IP тус бүрд минутад RATE_LIMIT хүсэлт (үнэгүй серверийг хэт ачаалахаас сэргийлнэ)
const RATE_LIMIT = +(process.env.RATE_LIMIT ?? 120)
const hits = new Map()
setInterval(() => hits.clear(), 60_000).unref()

// Хэрэглэгчийн санал хүсэлт: зөвхөн нэг үг ба сонгосон засвар (бүтэн текст биш)
const FEEDBACK_FILE = process.env.FEEDBACK_FILE ?? fileURLToPath(new URL('./feedback.jsonl', import.meta.url))
const EVENT_TYPES = new Set(['accept', 'ignore', 'add', 'wrong'])
const tally = new Map() // "type\tword\tsuggestion" → тоо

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
      if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy() } else chunks.push(c)
    })
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) } catch { reject(Object.assign(new Error('bad json'), { status: 400 })) }
    })
    req.on('error', reject)
  })
}

const cleanIgnore = (ignore) => (Array.isArray(ignore) ? ignore.slice(0, 5000).filter((w) => typeof w === 'string') : [])

async function api(req, res, url) {
  const ip = (req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }
  if (req.method === 'OPTIONS') return send(res, 204, '', cors)
  const n = (hits.get(ip) ?? 0) + 1
  hits.set(ip, n)
  const h = { ...cors, 'X-RateLimit-Limit': String(RATE_LIMIT), 'X-RateLimit-Remaining': String(Math.max(0, RATE_LIMIT - n)) }
  if (n > RATE_LIMIT) return send(res, 429, { error: 'Хэт олон хүсэлт. Минутын дараа дахин оролдоно уу.' }, h)

  const p = url.pathname
  if (req.method === 'POST' && (p === '/api/check' || p === '/api/v1/check')) {
    const { text, ignore } = await readJson(req)
    if (typeof text !== 'string') return send(res, 400, { error: 'text шаардлагатай' }, h)
    if (text.length > 50000) return send(res, 413, { error: 'Текст хэт урт (50,000 тэмдэгтээс ихгүй)' }, h)
    const t = Date.now()
    const issues = check(text, cleanIgnore(ignore))
    return send(res, 200, { issues, ms: Date.now() - t }, h)
  }
  // Нэг үгийн шалгалт: GET /api/v1/suggest?word=мунгу
  if (req.method === 'GET' && p === '/api/v1/suggest') {
    const word = (url.searchParams.get('word') ?? '').trim()
    if (!word || word.length > 40 || /\s/.test(word)) return send(res, 400, { error: 'word: нэг үг (40 тэмдэгтээс богино)' }, h)
    const issue = check(word)[0]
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
  return send(res, 404, { error: 'not found' }, h)
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed')
  let rel = decodeURIComponent(url.pathname)
  if (rel.endsWith('/')) rel += 'index.html'
  let file = path.join(PUBLIC, path.normalize(rel))
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden')
  if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html' // /api-docs → api-docs.html
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' })
    send(res, 200, data, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' })
  })
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url)
    else serveStatic(req, res, url)
  } catch (e) {
    if (!res.headersSent) send(res, e.status ?? 500, { error: e.status ? 'Буруу хүсэлт' : 'Серверийн алдаа' }, { 'Access-Control-Allow-Origin': '*' })
    if (!e.status) console.error(e)
  }
})

const port = process.env.PORT || process.argv[2] || 3000
server.listen(port, () => console.log(`http://localhost:${port}`))
