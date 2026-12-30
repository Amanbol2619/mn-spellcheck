// Латинаас кирилл горимд (сайтын "Латин → Кирилл"): богино чат, товчлол, холбоос, инээд
import { toCyrillic } from '../spell.js'
const cases = [
  ['sn bnu', 'сайн байна уу'], ['sn uu', 'сайн уу'], ['bi', 'би'], ['zaa zaa', 'за за'],
  ['yu hiij bn', 'юу хийж байна'], ['www.ikon.mn deer bga', 'www.ikon.mn дээр байгаа'],
  ['email@gmail.com ruu yavuulaarai', 'email@gmail.com руу явуулаарай'], ['covid 19 iin daraa', 'covid 19 ийн дараа'],
  ['naiz mini', 'найз минь'], ['kkk za', 'kkk за'], ['hehe za', 'хэхэ за'], ['goe duu shu', 'гоё дуу шүү'], ['eej ny irsen', 'ээж нь ирсэн'], ['haha tiim', 'хаха тийм'], ['bi medqu', 'би мэдэхгүй'], ['28tai hun', '28тай хүн'], ['estei shuu', 'ёстой шүү'], ['bi bolqu', 'би болохгүй'], ['ee tiim', 'ээ тийм'],
  ['ochno sn uu', 'очно сайн уу'], ['Hello how are you', 'Hello how are you'], ['zvgeer', 'зүгээр'],
  ['сайн u', 'сайн уу'], ['sain u', 'сайн уу'], ['hun u', 'хүн үү'], ['margaash ireh u', 'маргааш ирэх үү'], ['tsai uu', 'цай юу'], ['сайн уу u', 'сайн уу u'], ['sain bainuu', 'сайн байна уу'],
  ['bair turees', 'байр түрээс'], ['kino filmiig uzsen', 'кино фильмийг үзсэн'], ['programmuudiin', 'программуудын'], ['paypaliig', 'paypal-ийг'],
  ['bi chamaig hvleej baina', 'би чамайг хүлээж байна'], ['Сайн уу, bi irlee', 'Сайн уу, би ирлээ'],
  ['OHU-iin yeronhiilogch BNHAU-d ailchlav', 'ОХУ-ын ерөнхийлөгч БНХАУ-д айлчлав'],
  ['ANUiin elchin said', 'АНУ-ын элчин сайд'],
  ['DNH-iin garaltai', 'ДНХ-ийн гаралтай'],
  ['USB-g avsan', 'USB-г авсан'],
  ['Bluetooth-iig asaa', 'Bluetooth-ийг асаа'],
  ['Wi-Fi holbogdohgui bna', 'Wi-Fi холбогдохгүй байна'],
  ['undur had tsohiotoi gazar', 'өндөр хад цохиотой газар'],
  ['mongoliin ih or suusan haan', 'монголын их ор суусан хаан'],
  ['unetei baina but goy', 'үнэтэй байна but гоё'],
  ['Bold and Saraa hoyor irsen', 'Болд and Сараа хоёр ирсэн'],
  ['Ain-Jaludiin tulaldaan', 'Айн-Жалудын тулалдаан'],
  ['ene ni Tigranii armi bsan', 'энэ нь Тиграны арми байсан'],
  ['Batchuluunii Anhbat ni irsen', 'Батчулууны Анхбат нь ирсэн'],
  ['margaash Ulaanbaatraas garna', 'маргааш Улаанбаатараас гарна'],
  ['margaash meetingd orno', 'маргааш meeting-д орно'], ['managereesee asuuya', 'менежерээсээ асууя'], ['bonusiin talaar yarisan', 'бонусын талаар ярьсан'],
  ['free wifi bga uu', 'free wifi байгаа юу'], ['chi yag cute yum aa', 'чи яг cute юм аа'], ['hair chini haana bna', 'хайр чинь хаана байна'], ['bi sad bna', 'би сад байна'],
  ['Sarantsetseg tsol avlaa', 'Саранцэцэг цол авлаа'], ['12dugaar sariin ehend', '12 дугаар сарын эхэнд'], ['DTsS-3 dogoldloo', 'ДЦС-3 доголдлоо'], ['AN-iin zasgiin gazar', 'АН-ын засгийн газар'],
  ['odor bvr hvn vg helne, ve shat', 'өдөр бүр хүн үг хэлнэ, үе шат'], ['NATO-giin gishuun', 'НАТО-гийн гишүүн'], ['bolorsaihan irev', 'Болорсайхан ирэв'], ['tavibal bolno', 'тавьбал болно'], ['tuvshind hursen', 'түвшинд хүрсэн'], ['emchlehgvitei hvn', 'эмчлэхгүйтэй хүн'], ['ter Yawuutiin nutag ruu yawsan', 'тэр Явуутын нутаг руу явсан'], ['managertai uulzsan', 'менежертэй уулзсан'], ['taxigaar irsen', 'таксигаар ирсэн'],
  ['tuunii ner Avvakum baisan', 'түүний нэр Аввакум байсан'],
  ['nomiig chini avsan', 'номыг чинь авсан'], ['chini nom', 'чиний ном'], ['utasnii dugaariig tani hen harsan', 'утасны дугаарыг тань хэн харсан'], ['tani ner', 'таны нэр'],
  ['Ter Mefiboshet irev', 'Тэр Мефибошет ирэв'], ['Ter Vnsej irev', 'Тэр Үнсэж ирэв'], ['Ter Nasantsengel irev', 'Тэр Насанцэнгэл ирэв'], ['kontentiig uzeh', 'контентыг үзэх'], ['emchiin retsept', 'эмчийн рецепт'],
  ['ene Timofeev gedeg hun', 'энэ Тимофеев гэдэг хүн'], ['Tiim Petrovnag harav', 'Тийм Петровнаг харав'], ['Ter Tixon irev', 'Тэр Тихон ирэв'], ['Nastyagiin eej', 'Настягийн ээж'],
  ['ene almaziin une', 'энэ алмазын үнэ'], ['bankuudiin zeel', 'банкуудын зээл'], ['masteriin nom', 'мастерын ном'], ['Italiin hun', 'Италийн хүн'], ['sviteree umsuuch', 'свитерээ өмсөөч'],
  ['bi shine divan avlaa', 'би шинэ диван авлаа'], ['sandal deer suuv', 'сандал дээр суув'], ['skuteraar yavna', 'скутераар явна'],
  ['ajliin tani ontslog', 'ажлын тань онцлог'], ['huuhduud tani irsen', 'хүүхдүүд тань ирсэн'], ['nomiin chini une', 'номын чинь үнэ'], ['Elia irev', 'Елиа ирэв'], ['ter odiig harav', 'тэр одыг харав'], ['odiig hurtel huleesen', 'өдийг хүртэл хүлээсэн'], ['ene onoog avsan', 'энэ оноог авсан'], ['onoog hurtel', 'өнөөг хүртэл'], ['ekstraktsiin arga', 'экстракцийн арга'],
  ['Spotify Paypal Netflix ashigladag', 'Spotify Paypal Netflix ашигладаг'],
]
let ok = 0
for (const [i, e] of cases) { const o = toCyrillic(i); if (o === e) ok++; else console.log(`  ${i} → ${o} (${e})`) }
console.log(`${ok === cases.length ? '✓' : '✗'} Латин богино текст: ${ok}/${cases.length}`)
if (ok !== cases.length) process.exitCode = 1
