// Хуудсан дээр санамсаргүй өгүүлбэрийг хүн шиг үсэг үсгээр бичиж шалгана: латин → кирилл товч, алдаа засах товч, монгол бичиг рүү ба буцаах
// Сайтын аль нэг хуудсан дээр window.SENTS = [өгүүлбэрүүд] (test/random-sentences.txt) өгөөд ажиллуулна
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), pick = (l) => l[Math.floor(Math.random() * l.length)]
  const L = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'ii', ь: 'i', э: 'e', ю: 'yu', я: 'ya', ө: 'u', ү: 'u' }
  const latin = (s) => { const m = { ...L, ө: pick(['u', 'o']), ү: pick(['u', 'v']) }; return [...s].map((c) => { const x = m[c.toLowerCase()]; return x === undefined ? c : c === c.toLowerCase() || !x ? x : x[0].toUpperCase() + x.slice(1) }).join('') }
  const words = (s) => s.toLowerCase().match(/[a-zа-яөүё]+/g) ?? []
  const same = (a, b) => { const x = words(a), y = words(b); return [x.filter((w, i) => w === y[i]).length, x.length] }
  const open = async (url, w, h) => { const f = document.createElement('iframe'); f.style.cssText = `position:fixed;top:0;left:0;width:${w}px;height:${h}px;z-index:9999;background:#fff`; f.src = url; document.body.append(f); await new Promise((r) => (f.onload = r)); await sleep(500); return f }
  const type = async (el, s) => { el.focus(); for (const ch of s) { el.value += ch; el.setSelectionRange?.(el.value.length, el.value.length); el.dispatchEvent(new el.ownerDocument.defaultView.Event('input', { bubbles: true })); await sleep(6) } }
  const until = async (f, ms = 6000) => { for (let t = 0; t < ms; t += 60) { const x = f(); if (x) return x; await sleep(60) } return null }
  const R = { latin: [0, 0], typo: [0, 0], toMongol: 0, back: [0, 0], bad: [] }, n = window.UI_N ?? 6
  for (const [w, h] of [[375, 812], [1280, 800]]) {
    let f = await open('/', w, h), d = f.contentDocument
    const ta = d.getElementById('text'), clear = async () => { ta.value = ''; ta.dispatchEvent(new f.contentWindow.Event('input', { bubbles: true })); await sleep(700) }
    for (let i = 0; i < n; i++) {
      const s = pick(window.SENTS), b = d.getElementById('latBtn')
      await clear(); await type(ta, latin(s))
      if (await until(() => !b.hidden)) { await sleep(700); b.click(); await until(() => !/[a-z]{2}/i.test(ta.value), 4000) }
      const [ok, all] = same(s, ta.value)
      R.latin[0] += ok; R.latin[1] += all
      if (ok < all) R.bad.push('латин: ' + s + ' ⇒ ' + ta.value)
      const t = pick(window.SENTS), ms = [...t.matchAll(/(?<![а-яөүё-])[а-яөүё]{6,}(?![а-яөүё-])/gi)].filter((m) => m[0] === m[0].toLowerCase())
      if (!ms.length) continue
      const m = pick(ms), at = 1 + Math.floor(Math.random() * (m[0].length - 3)), x = m[0].slice(0, at) + m[0][at + 1] + m[0][at] + m[0].slice(at + 2)
      if (x === m[0]) continue
      await clear(); await type(ta, t.slice(0, m.index) + x + t.slice(m.index + m[0].length))
      const btn = await until(() => [...d.querySelectorAll('#issues .issue')].find((c) => c.textContent.includes(x))?.querySelector('.sugs button'), 4000)
      btn?.click(); await sleep(200)
      R.typo[1]++
      if (ta.value === t) R.typo[0]++
      else R.bad.push(`алдаа: ${x} (${m[0]}) ⇒ ${btn?.textContent ?? 'санал алга'}`)
    }
    f.remove()
    f = await open('/mongol-bichig', w, h); d = f.contentDocument
    const src = d.getElementById('src'), out = d.getElementById('out')
    for (let i = 0; i < n; i++) {
      const s = pick(window.SENTS)
      d.getElementById('toM').click(); src.value = ''; await type(src, s)
      const n0 = words(s).length
      if (await until(() => (out.dataset.text?.match(/[\u1820-\u1842][^\s\u202f]*/g) ?? []).length >= n0 * 0.9 && out.dataset.text)) R.toMongol++
      await sleep(500)
      d.getElementById('toC').click()
      await until(() => /[а-я]/i.test(out.dataset.text ?? '')); await sleep(500)
      const [ok, all] = same(s, out.dataset.text ?? '')
      R.back[0] += ok; R.back[1] += all
      if (ok < all) R.bad.push('монгол: ' + s + ' ⇒ ' + out.dataset.text)
      d.getElementById('clearBtn').click()
    }
    f.remove()
  }
  return R
})()
