// Цайвар/бараан загвар: үндсэндээ цайвар, хэрэглэгчийн сонголтыг хөтөчид хадгална
;(function () {
  var KEY = 'zb-theme'
  var root = document.documentElement
  function get() { try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light' } catch (e) { return 'light' } }
  function apply(t) {
    root.setAttribute('data-theme', t)
    var m = document.querySelector('meta[name="theme-color"]')
    if (m) m.setAttribute('content', t === 'dark' ? '#0f1420' : '#1f5fbf')
    var b = document.getElementById('themeBtn')
    if (b) {
      b.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false')
      b.title = t === 'dark' ? 'Цайвар загвар' : 'Бараан загвар'
      b.setAttribute('aria-label', b.title)
    }
  }
  apply(get())
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('themeBtn')
    if (!b) return
    apply(get())
    b.addEventListener('click', function () {
      var t = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
      try { localStorage.setItem(KEY, t) } catch (e) {}
      apply(t)
    })
  })
})()
