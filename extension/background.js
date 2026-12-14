// Шалгах хүсэлтийг энд илгээнэ: хуудасны CSP, CORS хязгаарт баригдахгүй
const API = 'https://mn-spellcheck.onrender.com/api/v1'
const HEADERS = { 'Content-Type': 'application/json', 'X-Client': 'zuv-bichig-ext' }

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'check') {
    fetch(`${API}/check`, { method: 'POST', headers: HEADERS, body: JSON.stringify({ text: msg.text, ignore: msg.ignore ?? [] }) })
      .then((r) => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then((j) => reply({ ok: true, issues: j.issues ?? [] }))
      .catch((e) => reply({ ok: false, error: String(e.message ?? e) }))
    return true
  }
  if (msg?.type === 'feedback') {
    // Зөвхөн нэг үг ба сонголт: бүтэн текст илгээхгүй
    fetch(`${API}/feedback`, { method: 'POST', headers: HEADERS, body: JSON.stringify({ events: msg.events }) }).catch(() => {})
    return false
  }
})
