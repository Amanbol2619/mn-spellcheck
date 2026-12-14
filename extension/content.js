// Зөв бичиг: бичих талбар дахь монгол текстийн алдааг доогуур нь зурж, засах санал өгнө.
// Текстийг зөвхөн бичиж байх үед, кирилл үсэгтэй бол шалгуулна. Нууц үг, имэйл, тоон талбарыг шалгахгүй.
(() => {
  if (window.__zuvBichig) return
  window.__zuvBichig = true

  const DEBOUNCE_MS = 700
  const MAX_CHARS = 20000
  const CYR = /[а-яөүё]/i
  const SKIP_TYPES = new Set(['password', 'email', 'url', 'number', 'tel', 'date', 'time', 'datetime-local', 'month', 'week', 'color', 'range', 'file', 'hidden', 'checkbox', 'radio', 'submit', 'button'])
  const COLORS = { spelling: '#d23b2f', latin: '#c27a00', repeat: '#c27a00', suspect: '#c27a00', name: '#9a978d' }
  const MESSAGES_OK = 'Алдаа олдсонгүй'

  let settings = { enabled: true, names: false, disabledSites: [], dict: [] }
  const host = location.hostname
  const siteOff = () => !settings.enabled || settings.disabledSites.includes(host)
  chrome.storage.sync.get(settings, (s) => { settings = { ...settings, ...s }; if (siteOff()) clearAll() })
  chrome.storage.onChanged.addListener((ch) => {
    for (const k in ch) settings[k] = ch[k].newValue
    if (siteOff()) clearAll(); else if (active) schedule(active, 0)
  })
  const sessionIgnore = new Set()

  // ---------- Давхарга (shadow DOM: сайтын CSS нөлөөлөхгүй) ----------
  const hostEl = document.createElement('zuv-bichig')
  hostEl.style.cssText = 'all: initial; position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;'
  const root = hostEl.attachShadow({ mode: 'closed' })
  root.innerHTML = `<style>
    :host { all: initial; }
    .u { position: absolute; height: 3px; pointer-events: auto; cursor: pointer; border-radius: 1px; }
    .u.dot { background: none !important; border-bottom: 2px dotted; height: 2px; }
    .badge { position: absolute; pointer-events: auto; cursor: pointer; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box;
      border-radius: 9px; font: 600 11px/18px "Segoe UI", system-ui, sans-serif; color: #fff; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,.25); opacity: .9 }
    .badge.ok { background: #2e8b57; } .badge.err { background: #d23b2f; } .badge.busy { background: #8a8780; }
    .pop { position: absolute; pointer-events: auto; background: #fff; color: #1d1d1b; border: 1px solid #e4e2db; border-radius: 10px;
      box-shadow: 0 6px 24px rgba(0,0,0,.18); padding: 10px 12px; min-width: 190px; max-width: 320px; font: 14px/1.4 "Segoe UI", system-ui, sans-serif; }
    .pop .w { font-weight: 600; text-decoration: line-through; text-decoration-color: #d23b2f; }
    .pop .m { color: #6b6a65; font-size: 12px; margin: 2px 0 8px; }
    .pop .s { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
    .pop button { font: inherit; cursor: pointer; border-radius: 6px; padding: 3px 9px; }
    .pop .s button { border: 1px solid #c9d8f2; background: #eef3fc; color: #1f5fbf; font-weight: 600; }
    .pop .s button:hover { background: #1f5fbf; color: #fff; }
    .pop .a { display: flex; gap: 6px; } .pop .a button { border: 1px solid #e4e2db; background: #fff; color: #6b6a65; font-size: 12px; }
    .pop .a button:hover { color: #1d1d1b; border-color: #b9b6ad; }
    .pop .list { max-height: 260px; overflow: auto; }
    .pop .row { padding: 6px 0; border-top: 1px solid #f0eee8; } .pop .row:first-child { border-top: 0; }
    .pop .ft { margin-top: 6px; font-size: 11px; color: #9a978d; } .pop .ft a { color: #1f5fbf; }
  </style><div id="layer"></div>`
  const layer = root.getElementById('layer')
  const attach = () => { if (!hostEl.isConnected) document.documentElement.appendChild(hostEl) }

  // ---------- Талбар таних ----------
  function editableOf(t) {
    if (!(t instanceof Element)) return null
    if (t.closest('zuv-bichig')) return null
    if (t instanceof HTMLTextAreaElement) return t.readOnly || t.disabled ? null : t
    if (t instanceof HTMLInputElement) {
      const type = (t.getAttribute('type') || 'text').toLowerCase()
      if (SKIP_TYPES.has(type) || t.readOnly || t.disabled) return null
      if (/cc-|password|one-time-code|email|username/i.test(t.autocomplete || '')) return null
      return t
    }
    if (t.isContentEditable) {
      let el = t
      while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement
      if (el === document.body && document.designMode !== 'on' && !el.hasAttribute('contenteditable')) return null
      return el
    }
    return null
  }
  const isPlain = (el) => el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement

  // ---------- contenteditable-ийн текст ба байрлал ----------
  const BLOCK = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TR|TABLE|SECTION|ARTICLE)$/
  function richModel(el) {
    let text = ''
    const segs = [] // { node, start }
    const walk = (n) => {
      for (let c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { segs.push({ node: c, start: text.length }); text += c.data }
        else if (c.nodeType === 1) {
          if (c.tagName === 'BR') { text += '\n'; continue }
          if (/^(SCRIPT|STYLE|NOSCRIPT)$/.test(c.tagName) || c.getAttribute('contenteditable') === 'false') continue
          const block = BLOCK.test(c.tagName)
          if (block && text && !text.endsWith('\n')) text += '\n'
          walk(c)
          if (block && text && !text.endsWith('\n')) text += '\n'
        }
      }
    }
    walk(el)
    return { text, segs }
  }
  function pointAt(model, off, end) {
    const { segs } = model
    let lo = 0, hi = segs.length - 1, best = -1
    while (lo <= hi) { const m = (lo + hi) >> 1; if (segs[m].start <= off) { best = m; lo = m + 1 } else hi = m - 1 }
    if (best < 0) return null
    let s = segs[best]
    // Төгсгөлийн цэг дараагийн node-ийн эхэнд таарвал өмнөх node-ийн төгсгөлийг авна
    if (end && off === s.start && best > 0) s = segs[best - 1]
    const k = off - s.start
    if (k > s.node.data.length) return null
    return { node: s.node, offset: k }
  }
  function richRange(model, start, end) {
    const a = pointAt(model, start, false), b = pointAt(model, end, true)
    if (!a || !b) return null
    const r = document.createRange()
    try { r.setStart(a.node, a.offset); r.setEnd(b.node, b.offset) } catch { return null }
    return r
  }

  // ---------- textarea/input-ийн байрлал: толин тусгал div ----------
  const MIRROR_PROPS = ['boxSizing', 'width', 'height', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth',
    'borderBottomWidth', 'borderLeftWidth', 'borderStyle', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'fontStretch', 'letterSpacing',
    'wordSpacing', 'lineHeight', 'textTransform', 'textIndent', 'textAlign', 'direction', 'tabSize']
  function plainRects(el, issues) {
    const cs = getComputedStyle(el)
    const m = document.createElement('div')
    for (const p of MIRROR_PROPS) m.style[p] = cs[p]
    const single = el instanceof HTMLInputElement
    m.style.position = 'absolute'; m.style.visibility = 'hidden'; m.style.top = '0'; m.style.left = '-99999px'
    m.style.whiteSpace = single ? 'pre' : 'pre-wrap'; m.style.overflowWrap = 'break-word'; m.style.overflow = 'hidden'
    m.style.borderColor = 'transparent'
    if (!single) m.style.width = el.clientWidth + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) + 'px'
    const text = el.value
    let pos = 0
    const spans = []
    for (const i of issues) {
      if (i.start < pos) { spans.push(null); continue }
      m.appendChild(document.createTextNode(text.slice(pos, i.start)))
      const sp = document.createElement('span'); sp.textContent = text.slice(i.start, i.end)
      m.appendChild(sp); spans.push(sp); pos = i.end
    }
    m.appendChild(document.createTextNode(text.slice(pos) + '\n'))
    document.body.appendChild(m)
    const mr = m.getBoundingClientRect(), er = el.getBoundingClientRect()
    const out = spans.map((sp) => sp ? [...sp.getClientRects()].map((r) => new DOMRect(
      er.left + (r.left - mr.left) - el.scrollLeft, er.top + (r.top - mr.top) - el.scrollTop, r.width, r.height)) : [])
    m.remove()
    return out
  }

  // ---------- Талбар бүрийн төлөв ----------
  const fields = new WeakMap() // el → { issues, text, model, seq, timer }
  let active = null
  let pop = null // { el, idx } | { el, list: true }

  const getText = (el) => isPlain(el) ? { text: el.value, model: null } : (() => { const m = richModel(el); return { text: m.text, model: m } })()
  const visible = (issues) => issues.filter((i) => (settings.names || i.type !== 'name') && !sessionIgnore.has(i.word.toLowerCase()))

  function schedule(el, delay = DEBOUNCE_MS) {
    const f = fields.get(el) ?? {}
    fields.set(el, f)
    clearTimeout(f.timer)
    f.timer = setTimeout(() => run(el), delay)
  }
  function run(el) {
    if (siteOff() || !el.isConnected) return
    const f = fields.get(el)
    const { text, model } = getText(el)
    if (!CYR.test(text) || text.length > MAX_CHARS) { f.issues = []; f.text = text; f.model = model; draw(); return }
    if (text === f.text && f.issues) { f.model = model; draw(); return }
    const seq = (f.seq = (f.seq ?? 0) + 1)
    f.busy = true; draw()
    chrome.runtime.sendMessage({ type: 'check', text, ignore: settings.dict }, (res) => {
      if (chrome.runtime.lastError || seq !== f.seq) return
      f.busy = false
      if (!res?.ok) { f.error = res?.error; draw(); return }
      // Хариу ирэх хооронд текст өөрчлөгдсөн бол дахин шалгана
      const now = getText(el)
      if (now.text !== text) { schedule(el, 200); return }
      f.error = null; f.issues = res.issues; f.text = text; f.model = now.model
      draw()
    })
  }

  // ---------- Зурах ----------
  let raf = 0
  const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw() }) }
  function clearAll() { layer.textContent = ''; pop = null }

  function draw() {
    layer.textContent = ''
    const el = active
    if (!el || !el.isConnected || siteOff()) return
    const f = fields.get(el)
    if (!f) return
    attach()
    const sx = scrollX, sy = scrollY
    const er = el.getBoundingClientRect()
    if (er.width === 0 || er.height === 0) return
    const issues = visible(f.issues ?? [])
    // Текст засагдаж байх үед (хариу ирээгүй) хуучин байрлалыг зурахгүй
    const fresh = getText(el)
    const stale = fresh.text !== f.text
    if (!stale && issues.length) {
      const rects = isPlain(el) ? plainRects(el, issues) : issues.map((i) => {
        const r = fresh.model && richRange(fresh.model, i.start, i.end)
        return r ? [...r.getClientRects()] : []
      })
      issues.forEach((i, n) => {
        for (const r of rects[n]) {
          if (r.width < 2) continue
          const bottom = r.bottom - 1
          if (bottom < er.top + 2 || bottom > er.bottom + 1 || r.right < er.left || r.left > er.right) continue // талбарын харагдах хэсгээс гадна
          const u = document.createElement('div')
          const dotted = i.type === 'name' || i.type === 'suspect'
          u.className = 'u' + (dotted ? ' dot' : '')
          u.style.cssText = `left:${r.left + sx}px;top:${bottom - 2 + sy}px;width:${r.width}px;background:${COLORS[i.type] ?? COLORS.spelling};border-color:${COLORS[i.type] ?? COLORS.spelling};`
          u.title = i.message
          u.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); pop = { el, word: i.word, start: i.start }; draw() })
          layer.appendChild(u)
        }
      })
    }
    // Баруун доод буланд тоо
    const b = document.createElement('div')
    const n = issues.length
    b.className = 'badge ' + (f.busy || stale ? 'busy' : n ? 'err' : 'ok')
    b.textContent = f.error ? '!' : f.busy || stale ? '…' : n ? String(n) : '✓'
    b.title = f.error ? 'Зөв бичиг: сервертэй холбогдож чадсангүй' : n ? `Зөв бичиг: ${n} алдаа` : 'Зөв бичиг: ' + MESSAGES_OK
    const ecs = getComputedStyle(el)
    const sb = Math.max(0, el.offsetWidth - el.clientWidth - parseFloat(ecs.borderLeftWidth) - parseFloat(ecs.borderRightWidth)) // гүйлгэх мөр
    b.style.left = er.right - 26 - sb + sx + 'px'
    b.style.top = er.bottom - 24 + sy + 'px'
    if (!CYR.test(fresh.text)) b.style.display = 'none'
    b.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); pop = pop?.list ? null : { el, list: true }; draw() })
    layer.appendChild(b)

    if (pop && pop.el === el && !stale) drawPop(el, issues, er, sx, sy)
  }

  function suggestionButtons(i) {
    const s = document.createElement('div'); s.className = 's'
    for (const sug of (i.suggestions ?? []).slice(0, 5)) {
      const btn = document.createElement('button'); btn.textContent = sug
      btn.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); replace(i, sug) })
      s.appendChild(btn)
    }
    return s
  }
  function actionButtons(i) {
    const a = document.createElement('div'); a.className = 'a'
    const mk = (label, fn) => { const x = document.createElement('button'); x.textContent = label; x.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); fn() }); a.appendChild(x) }
    mk('Алгасах', () => { sessionIgnore.add(i.word.toLowerCase()); feedback('ignore', i); pop = null; draw() })
    if (i.type !== 'repeat' && !/\s/.test(i.word)) mk('Толинд нэмэх', () => {
      const dict = [...new Set([...(settings.dict ?? []), i.word])]
      chrome.storage.sync.set({ dict }); sessionIgnore.add(i.word.toLowerCase()); feedback('add', i); pop = null; draw()
    })
    return a
  }

  function drawPop(el, issues, er, sx, sy) {
    const p = document.createElement('div'); p.className = 'pop'
    p.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation() })
    let anchor
    if (pop.list) {
      if (!issues.length) { p.textContent = MESSAGES_OK }
      else {
        const list = document.createElement('div'); list.className = 'list'
        for (const i of issues) {
          const row = document.createElement('div'); row.className = 'row'
          const w = document.createElement('div'); w.className = 'w'; w.textContent = i.word
          const m = document.createElement('div'); m.className = 'm'; m.textContent = i.message
          row.append(w, m, suggestionButtons(i))
          list.appendChild(row)
        }
        p.appendChild(list)
      }
      const ft = document.createElement('div'); ft.className = 'ft'
      ft.innerHTML = 'Зөв бичиг · <a href="https://mn-spellcheck.onrender.com" target="_blank" rel="noopener">сайт</a>'
      p.appendChild(ft)
      anchor = { left: er.right - 320, top: er.bottom + 4 }
    } else {
      const i = issues.find((x) => x.start === pop.start && x.word === pop.word)
      if (!i) { pop = null; return }
      const w = document.createElement('div'); w.className = 'w'; w.textContent = i.word
      const m = document.createElement('div'); m.className = 'm'; m.textContent = i.message
      p.append(w, m)
      if (i.suggestions?.length) p.appendChild(suggestionButtons(i))
      p.appendChild(actionButtons(i))
      const rects = isPlain(el) ? plainRects(el, [i])[0] : (() => { const r = richRange(richModel(el), i.start, i.end); return r ? [...r.getClientRects()] : [] })()
      const r = rects[0]
      anchor = r ? { left: r.left, top: r.bottom + 4 } : { left: er.left, top: er.bottom + 4 }
    }
    p.style.left = Math.max(4, Math.min(anchor.left, innerWidth - 330)) + sx + 'px'
    p.style.top = anchor.top + sy + 'px'
    layer.appendChild(p)
    // Доош багтахгүй бол дээш нь гаргана
    const h = p.offsetHeight
    if (anchor.top + h > innerHeight - 8) p.style.top = Math.max(4, (pop.list ? er.top : anchor.top - 8) - h - 4) + sy + 'px'
  }

  // ---------- Засах ----------
  function replace(i, sug) {
    const el = active
    if (!el) return
    const f = fields.get(el)
    el.focus()
    let ok = false
    if (isPlain(el)) {
      if (el.value.slice(i.start, i.end) !== i.word) { pop = null; schedule(el, 0); return }
      el.setSelectionRange(i.start, i.end)
      ok = document.execCommand('insertText', false, sug)
      if (!ok || el.value.slice(i.start, i.start + sug.length) !== sug) {
        el.setRangeText(sug, i.start, i.end, 'end')
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: sug }))
      }
    } else {
      const model = richModel(el)
      if (model.text.slice(i.start, i.end) !== i.word) { pop = null; schedule(el, 0); return }
      const r = richRange(model, i.start, i.end)
      if (!r) return
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r)
      ok = document.execCommand('insertText', false, sug)
      if (!ok) { r.deleteContents(); r.insertNode(document.createTextNode(sug)); el.dispatchEvent(new InputEvent('input', { bubbles: true })) }
    }
    feedback('accept', i, sug)
    // Бусад алдааны байрлалыг шилжүүлж, дахин шалгуулна
    const d = sug.length - (i.end - i.start)
    f.issues = (f.issues ?? []).filter((x) => x !== i).map((x) => x.start > i.start ? { ...x, start: x.start + d, end: x.end + d } : x)
    f.text = getText(el).text
    pop = null
    draw()
    schedule(el)
  }

  function feedback(type, i, suggestion = '') {
    const word = i.word.trim()
    if (!word || /\s/.test(word)) return
    chrome.runtime.sendMessage({ type: 'feedback', events: [{ type, word, suggestion, issue: i.type }] }, () => void chrome.runtime.lastError)
  }

  // ---------- Үйл явдал ----------
  document.addEventListener('focusin', (e) => {
    const t = e.composedPath?.()[0] ?? e.target
    const el = editableOf(t)
    // Шалгахгүй талбар (нууц үг гэх мэт) руу шилжвэл өмнөх зураасыг арилгана
    if (!el && t instanceof Element && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) { active = null; clearAll(); return }
    if (!el || siteOff()) return
    if (active !== el) { active = el; pop = null }
    schedule(el, 0)
  }, true)
  document.addEventListener('input', (e) => {
    const el = editableOf(e.composedPath?.()[0] ?? e.target)
    if (!el || siteOff()) return
    active = el
    if (pop) pop = null
    redraw()
    schedule(el)
  }, true)
  document.addEventListener('mousedown', (e) => { if (pop && !e.composedPath().includes(hostEl)) { pop = null; redraw() } }, true)
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop) { pop = null; redraw() } }, true)
  addEventListener('scroll', redraw, true)
  addEventListener('resize', redraw)
  // Хуудасны бүтэц өөрчлөгдөхөд (чат, лент) байрлал алдагдахаас сэргийлнэ
  setInterval(() => { if (active) { if (!active.isConnected) { active = null; clearAll() } else redraw() } }, 1000)
})()
