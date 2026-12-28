// Нүүр хуудасны UI-г жинхэнэ хэрэглэгч шиг шалгана. Хөтчийн консолд (эсвэл javascript_tool-оор) / хуудсан дээр ажиллуулна:
//   гар утасны өргөн (375px) болон компьютерын өргөнд тус бүр нэг удаа.
// Үр дүн: [{name, ok, detail}] — бүгд ok байх ёстой.
(async () => {
  const $ = (id) => document.getElementById(id)
  const ta = $('text'), sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const results = []
  const ok = (name, cond, detail = '') => results.push({ name, ok: !!cond, detail: cond ? '' : String(detail) })
  // шалгалтын хариу ирэх хүртэл хүлээнэ: input-ээс 450мс хойш хүсэлт явна, хүлээгдэж буй хүсэлт дуустал
  let pending = 0
  if (!window.__e2eFetch) { window.__e2eFetch = window.fetch; window.fetch = (...a) => { pending++; return window.__e2eFetch(...a).finally(() => pending--) } }
  const settle = async () => { await sleep(600); for (let i = 0; i < 100 && pending > 0; i++) await sleep(50); await sleep(80) }
  const issuesEl = $('issues')
  // Хүн шиг: үсэг бүрээр input event
  const type = async (s) => { ta.focus(); for (const ch of s) { ta.value += ch; ta.setSelectionRange(ta.value.length, ta.value.length); ta.dispatchEvent(new Event('input', { bubbles: true })); await sleep(15) } await settle() }
  const latN = () => +($('latBtn').textContent.match(/\d+/)?.[0] ?? 0)
  const convert = async () => { $('latBtn').click(); await settle() }
  const reset = async () => { ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); await settle() }

  sessionStorage.clear(); ta.value = ''
  // 1. Латин таб: эхний удаа жишээ гарна, цэвэрлээд бичихэд ажиллана (хэрэглэгчийн мэдэгдсэн алдаа)
  $('latChip').click(); await settle()
  ok('Латин таб идэвхтэй', $('latChip').classList.contains('on') && !$('toolCheck').classList.contains('on'))
  ok('Латин таб анх жишээ оруулна', /sain baina/.test(ta.value), ta.value.slice(0, 30))
  ok('Кирилл болгох товч харагдана', !$('latBtn').hidden && latN() > 5, $('latBtn').textContent)
  $('clearBtn').click(); await sleep(100)
  ok('Цэвэрлэхэд хоосон', ta.value === '')
  ok('Цэвэрлэсний дараа Буцаах гарна', /Буцаах/.test($('clearBtn').textContent))
  ok('Цэвэрлэсний дараа курсор талбарт', document.activeElement === ta)
  await type('sain u')
  ok('Цэвэрлээд бичсэн текст орсон', ta.value === 'sain u', ta.value)
  ok('sain u: 2 үг хөрвүүлэх', latN() === 2, $('latBtn').textContent)
  await convert()
  ok('sain u → сайн уу', ta.value === 'сайн уу', ta.value)
  ok('Хөрвүүлсний дараа товч идэвхгүй', $('latBtn').disabled)
  // 2. Хагас хөрвүүлээд үргэлжлүүлэн бичих (дэлгэцийн зураг дахь тохиолдол)
  await reset(); await type('yu hiij'); await convert(); await type(' bn u'); await convert()
  ok('Хагас хөрвүүлээд үргэлжлүүлэх', ta.value === 'юу хийж байна уу', ta.value)
  await reset(); await type('sn'); await convert(); await type(' bnu'); await convert()
  ok('sn → сайн, дараа нь bnu', ta.value === 'сайн байна уу', ta.value)
  // 3. Богино/тусгай бичвэр
  const any = (a) => a[Math.floor(Math.random() * a.length)]
  const site = any(['montsame', 'gogo', 'zangia', 'unegui', 'legalinfo', 'eguur', 'itoim', 'khanbank']) + '.mn'
  const nm = any([['Sarantsetseg', 'Саранцэцэг'], ['Tserendorj', 'Цэрэндорж'], ['Oyuunchimeg', 'Оюунчимэг'], ['Gantulga', 'Гантулга'], ['Narantuya', 'Нарантуяа'], ['Davaasuren', 'Даваасүрэн'], ['Altangerel', 'Алтангэрэл']])
  const vb = any([['avlaa', 'авлаа'], ['yavsan', 'явсан'], ['helsen', 'хэлсэн'], ['unshsan', 'уншсан'], ['taniltsala', 'танилцлаа']])
  const nameP = [`G.${nm[0]} ${vb[0]}`, `Г.${nm[1]} ${vb[1]}`]
  const abbrP = any([['MAN-iin darga', 'МАН-ын дарга'], ['ZG-iin shiidver', 'ЗГ-ийн шийдвэр'], ['ShUTIS-iin bagsh', 'ШУТИС-ийн багш'], ['NUB-iin tuluulugch', 'НҮБ-ын төлөөлөгч'], ['ANU-iin huuli', 'АНУ-ын хууль']])
  for (const [i, e] of [['bi', 'би'], ['zaa', 'за'], ['hool hiih u', 'хоол хийх үү'], [`www.${site} deer bga`, `www.${site} дээр байгаа`], ['kkk za', 'kkk за'], nameP, abbrP, ['2020-nii', '2020-ны']]) {
    await reset(); await type(i); await convert()
    ok(`${i} → ${e}`, ta.value === e, ta.value)
  }
  // 3б. Удаа бүр өөр 40 үг: түгээмэл үгсээс санамсаргүй сонгож латинаар бичээд хөрвүүлнэ
  const POOL = 'ажил алба амралт амьдрал ангийн асуулт аялал байгаль байшин банк баярлалаа бичиг боловсрол бороо будаа буудал бэлэг газар гар гутал гэр дасгал дугаар дуу дэвтэр дэлгүүр ерөнхий жолооч жуулчин зам зардал засвар зураг зээл ирсэн лекц малгай машин мөнгө монгол мэдээ мэндчилгээ найз ногоо номын нэхэмжлэх оюутан охин өвчин өглөө өгсөн өрөө сайхан санал сар сонин сургууль сургалт сэтгэл талх тоглоом төлбөр тусламж түрээс уулзалт унтах усны утас ухаан үйлчилгээ үнэ үнэгүй хаана хамгийн харилцаа хичээл хот хоол хувцас хурал хүргэлт хүүхэд хүсэлт хэрэгтэй хэзээ хямдрал цаг цалин цас цонх чанар чадна шалгалт шинэ эмнэлэг эмч ээж яагаад ярилцлага'.split(' ')
  const M = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', ө: 'u', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', ы: 'ii', ь: 'i', э: 'e', ю: 'yu', я: 'ya' }
  const pickW = [...POOL].sort(() => Math.random() - 0.5).slice(0, 40)
  for (let i = 0; i < 40; i += 8) {
    const g = pickW.slice(i, i + 8).join(', ')
    await reset(); await type([...g].map((c) => M[c] ?? c).join('')); await convert()
    ok('Санамсаргүй үгс: ' + g, ta.value === g, ta.value)
  }
  // 4. Буцаах
  await reset(); await type('sain baina uu'); const before = ta.value
  $('clearBtn').click(); await sleep(100); $('clearBtn').click(); await settle()
  ok('Буцаахад текст сэргэнэ', ta.value === before, ta.value)
  // 5. Үг дээр дарахад санал гарна
  await reset(); await type('bi margaash irne')
  ta.focus(); ta.setSelectionRange(5, 5); ta.dispatchEvent(new MouseEvent('click', { bubbles: true })); await sleep(200)
  ok('Үг дээр дарахад цонх гарна', $('pop').classList.contains('show') && /маргааш/.test($('pop').textContent), $('pop').textContent.slice(0, 40))
  $('pop').querySelector('.sugs button')?.click(); await settle()
  ok('Цонхноос санал сонгоход солигдоно', /маргааш/.test(ta.value), ta.value)
  // 6. Алдаа шалгах горим руу буцах
  $('toolCheck').click(); await reset(); await type('Өнөдөр би сургуль руу явлаа.')
  ok('Шалгах горим идэвхтэй', $('toolCheck').classList.contains('on') && $('latBtn').hidden)
  // Шалгах горимд ч латин бичвэрийн танихгүй нэр кирилл болно, брэнд хэвээр
  await reset(); await type('ene uvchniig Minamata uvchin gej nerleh bolson yum'); await convert()
  ok('Танихгүй нэр ч кирилл болно', ta.value === 'энэ өвчнийг Минамата өвчин гэж нэрлэх болсон юм', ta.value)
  await reset(); await type('Өнөдөр би сургуль руу явлаа.')
  const firstSug = issuesEl.querySelector('.issue .sugs button')
  ok('Алдаа олдсон', !!firstSug, issuesEl.textContent.slice(0, 60))
  firstSug?.click(); await settle()
  ok('Жагсаалтаас засахад текст засагдана', /Өнөөдөр/.test(ta.value), ta.value)
  // 6а. Зай, цэг таслал: хажуугийн үгстэйгээ харагдана, нэг товчоор бүгд засагдана
  await reset(); await type('Тэр ирсэн.Би явлаа.')
  { const c = issuesEl.querySelector('.issue.style')
    ok('Зайны алдаа үгтэйгээ харагдана', /ирсэн\.Би/.test(c?.textContent ?? '') && /ирсэн\. Би/.test(c?.querySelector('.sugs button')?.textContent ?? ''), c?.textContent)
    c?.querySelector('.sugs button')?.click(); await settle()
    ok('Зай нэмэгдэнэ', ta.value === 'Тэр ирсэн. Би явлаа.', ta.value) }
  await reset(); await type('Тэр ирсэн.Би алим ,лийр авав. Бид хятадад очсон.')
  { const b = issuesEl.querySelector('[data-sty]')
    ok('Гурваас дээш бол нэг товч', !!b, issuesEl.textContent.slice(0, 80))
    b?.click(); await settle()
    ok('Бүгдийг засах', ta.value === 'Тэр ирсэн. Би алим, лийр авав. Бид Хятадад очсон.', ta.value) }
  // 7. Байршил: хажуу тийш гүйхгүй, гар утсанд талбар текстээ дагаж өндөрсөнө
  ok('Хажуу тийш гүйдэггүй', document.documentElement.scrollWidth <= innerWidth + 1, document.documentElement.scrollWidth + ' > ' + innerWidth)
  // Зураасны давхарга бичвэртэй яг ижил өргөнтэй байж байж мөр нэг газар хугарна
  { const w = (el) => { const c = getComputedStyle(el); return el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) }, bd = $('backdrop')
    ok('Зураас үгтэйгээ давхцана', Math.abs(w(ta) - w(bd)) < 1, w(ta) + ' / ' + w(bd)) }
  if (innerWidth <= 860) {
    await reset(); await type('a\n'.repeat(30))
    ok('Урт текстэд талбар өндөрсөнө', ta.parentElement.offsetHeight >= ta.scrollHeight - 2, ta.parentElement.offsetHeight + ' < ' + ta.scrollHeight)
    for (const b of document.querySelectorAll('.toolbar button:not([hidden]), .mode')) ok('Хуруунд таарах товч: ' + (b.id || b.textContent.trim()), b.offsetHeight >= 34, b.offsetHeight)
  }
  await reset()
  return results.filter((r) => !r.ok).length ? results.filter((r) => !r.ok) : `✓ бүгд ${results.length}/${results.length}`
})()
