const DEFAULTS = { enabled: true, names: false, disabledSites: [], dict: [] }
const $ = (id) => document.getElementById(id)

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  let host = ''
  try { host = new URL(tab?.url ?? '').hostname } catch {}
  $('host').textContent = host || '—'
  chrome.storage.sync.get(DEFAULTS, (s) => {
    $('enabled').checked = s.enabled
    $('names').checked = s.names
    $('site').checked = !s.disabledSites.includes(host)
    $('site').disabled = !host
    showDict(s.dict)
  })
  $('enabled').onchange = (e) => chrome.storage.sync.set({ enabled: e.target.checked })
  $('names').onchange = (e) => chrome.storage.sync.set({ names: e.target.checked })
  $('site').onchange = (e) => chrome.storage.sync.get(DEFAULTS, (s) => {
    const set = new Set(s.disabledSites)
    if (e.target.checked) set.delete(host); else set.add(host)
    chrome.storage.sync.set({ disabledSites: [...set] })
  })
})

function showDict(dict) {
  $('count').textContent = dict.length
  const box = $('words')
  box.textContent = ''
  for (const w of dict) {
    const s = document.createElement('span')
    s.textContent = w
    s.title = 'Толиноос хасах'
    s.onclick = () => chrome.storage.sync.get(DEFAULTS, (st) => {
      const next = st.dict.filter((x) => x !== w)
      chrome.storage.sync.set({ dict: next }, () => showDict(next))
    })
    box.appendChild(s)
  }
}
$('toggle').onclick = () => { $('words').hidden = !$('words').hidden; $('toggle').textContent = $('words').hidden ? 'харах' : 'нуух' }
