import express from 'express'
import { fileURLToPath } from 'node:url'
import { check } from './spell.js'

const app = express()
app.use(express.json({ limit: '200kb' }))
app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))))

app.post('/api/check', (req, res) => {
  const { text, ignore } = req.body ?? {}
  if (typeof text !== 'string') return res.status(400).json({ error: 'text шаардлагатай' })
  if (text.length > 50000) return res.status(413).json({ error: 'Текст хэт урт (50,000 тэмдэгтээс ихгүй)' })
  const t = Date.now()
  const issues = check(text, Array.isArray(ignore) ? ignore.slice(0, 5000).filter((w) => typeof w === 'string') : [])
  res.json({ issues, ms: Date.now() - t })
})

const port = process.env.PORT || process.argv[2] || 3000
app.listen(port, () => console.log(`http://localhost:${port}`))
