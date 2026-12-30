// Кирилл ↔ монгол бичиг хөрвүүлэгч. Сервергүй, хөтөч болон Node дээр ажиллана.
// Толь: data/mongol-lexicon.js (suragch/mongolian-datasets CC0, Wiktionary CC BY-SA 4.0)
// Тольд байхгүй хувирсан хэлбэрийг (номын, болсон, усанд …) үндэс + нөхцлөөр бүтээнэ.
import LEX from './data/mongol-lexicon.js'
import REV_WORDS from './data/mongol-rev.js'
import ALIGN from './data/mongol-align.js'

const NN = ' ' // нарийн зай: нөхцлийг үгэнд залгана (Unicode-ийн дүрэм)
const FVS = /[᠋-᠍᠏]/g
const C2M = new Map() // кирилл → [монгол бичгийн хэлбэрүүд]
const FQ = new Map() // кирилл → давтамж
for (const line of LEX.split('\n')) {
  const [c, f, ...ms] = line.split('\t')
  C2M.set(c, ms)
  FQ.set(c, +f || 0)
}
// Эх сурвалжид буруу эрэмбэлэгдсэн цөөн сул үг
// Ярианд түгээмэл зээлдсэн үг, орос нэр: толинд байхгүй ч зөв бичлэг нь тогтсон
export const LOANS = new Set('телеграм гараж руль торт суши журган цоморлиг сурвалжлага дэгдээхэй эрвээхэй автозам автокран борщ гелий дуэль желе лимонад магма манго сидр шланг профиль морен хумус лагер адрон лагун монополь вафль ваниль букс радиаль силл нейтраль синод шифер даун фонон лизосом эксон супермодель эндотел чатни опиум ген геном промоутер плазмид плазмин мочевин электролит экзон интрон индивид изотоп маржинал рибозим рибоз инсулин харизм микроконтроллер текстур диффуз радиал цистин серотонин лимфоцит лейкоцит тромбоцит эритроцит фибриноген энтероцит бластоцист апоптоз апоптозис спор момент шлиф биоиндикатор тамбур анизотропи изотропи хроматограф изолини изохиет шунт каротид эффектор варус зигот анероид элеватор субдураль пульп биоэтанол жалюзи маринад рикотта гауда ризотто лазанья тортилья буррито орегано американо макиато эпоксид изолятор деаэратор экструдер эхограф энцефалограмм маммографи отоларинголог моноцит липаз гипофиз пиелонефрит простатит пневмони синусит фарингит отит астигматизм эндокард шизофрени лептоспир хламиди гонорея папиллом радиоактив коррози эстер эконометрик габбро мрамор кварцит биотит мусковит галит топаз гематит бентонит карст эрози пиксель сатир ирони композиц танго аллегро крещендо метроном айкидо дайвинг афази миопи рендер квантчлал кабель зонд эргономик анизотроп эпидураль эндоспор эпикондилит невроз кворум квант фиброз панель сервер спираль феромон дезодорант маджента рефрактометр аорт меандр папиллома меланома экстракц экстракт затвор гадаргуу сесс дисплей адаптер рецепт диагноз инвестор балкон фолдер поэм объектив планет форум датабейс контейнер транзистор миссионер сканнер макроскоп микроскоп эндотель гликопротеин микрорельеф поларон дифосфат статор виртуоз нейтрофил нейробик мессеж хромосом кроссворд рубрик туннель фишинг гидромеханик секант рекурс матрикс цитоплазм радиус вектор алгоритм сенсор процессор монитор принтер роутер модем драйвер браузер контент дизайн маркетинг менежер стартап блогер чатбот самовар балалайка манжет рояль скрипка контрабас тромбон гардероб диван табурет шифоньер холодильник пылесос утюг миксер блендер термос тарелка бокал графин рюкзак портфель сумка шарф галстук жакет плащ комбинезон свитер джинс вафли зефир горчица помидор баклажан петрушка укроп скутер вертолёт паром катер прицеп генератор глушитель бампер капот багажник зоопарк снүүкер шантааж манкурт алмаз шланз'.split(' '))
export const LOAN_NAMES = new Set('Чарльз Ньютон Хабаккук Иуда Нахум Ниневе Иехоиаким Елиа Екатерина Елена Сеул Париж Валенсия Рим Стокгольм Хельсинк Гамбург Каир Пусан Ехова Есүс Ионатан Самуел Иохан Левит Мефибошет Микронези Португаль Ниагара Норманди Холливуд Болливуд Виолет Настя Петя Света Дарья Полина Олег София Софья Даша Вова Оля Татьяна Мария Алина Игорь Кирилл Римма Эльза Ваня Миша Коля Кристина Тихон Руслан Макар Захар Тимофей Валерьевна Семёнов Семенов Першин Володя Серёжа Женя Лёша Дима Юра Толя Гриша Паша'.split(' '))
const NAME_YA = new Set([...LOAN_NAMES].filter((w) => /[аяе]$/.test(w)).map((w) => w.toLowerCase()))
const hasLoan = (w) => { for (let n = w.length - 1; n >= 4 && n >= w.length - 5; n--) if (LOANS.has(w.slice(0, n))) return true; return LOANS.has(w) }
// -х залгаж тодотгол болдог орон зай, цагийн үг: өмнөх ᠡᠮᠦᠨᠡᠬᠢ, дараах
const ATTR = /^(?:өмнө|дагуу|дараа|төлөө|ойролцоо|гадна|дунда?|мөнөө|удаа|зэргэлдээ|тэртээ|гадаа|энэ|тэрэ?|хаана|хойно|өнөө|цаана|наана|урьда?|урда|дотоодо|дорно|өрнө|дэргэдэ?|хойши|цааши|нааши|дээши|урагши|хажууда?|цаада|наада|одоо|саяа?|дээдэ|доодо|дотро|эндэ|тэндэ)$/
const OVERRIDE = { хаанаас: 'ᠬᠠᠮᠢᠭ\u180Eᠠ\u202Fᠠᠴᠠ', хойших: 'ᠬᠣᠢᠰᠢᠬᠢ', түүж: 'ᠲᠡᠭᠦᠵᠦ', тавиад: 'ᠲᠠᠪᠢᠭᠠᠳ', тайланд: 'ᠲᠠᠢᠯᠠᠨᠳ᠋', исланд: 'ᠢᠰᠯᠠᠨᠳ᠋', гранд: 'ᠭᠷᠠᠨᠳ᠋', олонх: 'ᠣᠯᠠᠩᠬᠢ', цөөнх: 'ᠴᠥᠭᠡᠩᠬᠢ', мөрний: 'ᠮᠥᠷᠡᠨ ᠦ', мөрөнд: 'ᠮᠥᠷᠡᠨ ᠳᠦ', цаад: 'ᠴᠠᠭᠠᠳᠤ', наад: 'ᠨᠠᠭᠠᠳᠤ', цаадах: 'ᠴᠠᠭᠠᠳᠠᠬᠢ', наадах: 'ᠨᠠᠭᠠᠳᠠᠬᠢ', автобус: 'ᠠᠤ᠋ᠲ᠋ᠣᠪᠤᠰ', судалгаа: 'ᠰᠤᠳᠤᠯᠭ᠎ᠠ', хоёрдугаар: 'ᠬᠣᠶᠠᠳᠤᠭᠠᠷ', нэгдэх: 'ᠨᠢᠭᠡᠳᠬᠦ', генийн: 'ᠭᠧᠨ ᠦ', гений: 'ᠭᠧᠨᠢ', настя: 'ᠨᠠᠰᠲᠢᠶ᠎ᠠ', од: 'ᠣᠳᠤᠨ', одны: 'ᠣᠳᠤᠨ ᠤ', одтой: 'ᠣᠳᠤᠲᠠᠢ', яриад: 'ᠶᠠᠷᠢᠭᠠᠳ', шоронд: 'ᠱᠣᠷᠤᠩ ᠳᠤ', амийг: 'ᠠᠮᠢ ᠶᠢ', үеэ: 'ᠦᠶ᠎ᠡ ᠪᠡᠨ', оюутолгой: 'ᠣᠶᠤᠲᠣᠯᠣᠭᠠᠢ', дараа: 'ᠳᠠᠷᠠᠭ᠎ᠠ', уу: 'ᠤᠤ', үү: 'ᠦᠦ', юу: 'ᠶᠠᠭᠤ', хүрлээ: 'ᠬᠦᠷᠦᠯᠡᠭᠡ', тулгуур: 'ᠲᠤᠯᠭᠠᠭᠤᠷᠢ', англи: 'ᠠᠩᠭᠯᠢ',
  тус: 'ᠲᠤᠰ', эм: 'ᠡᠮ', ав: 'ᠠᠪ', бич: 'ᠪᠢᠴᠢ', юань: 'ᠶᠤᠸᠠᠨ', тэрбээр: 'ᠲᠡᠷᠡ ᠪᠡᠷ', энэхүү: 'ᠡᠨᠡ ᠬᠦ', хуульд: 'ᠬᠠᠤᠯᠢ ᠳᠤ', хуралд: 'ᠬᠤᠷᠠᠯ ᠳᠤ', зээлд: 'ᠵᠡᠭᠡᠯᠢ ᠳᠦ', санд: 'ᠰᠠᠩ ᠳᠤ', багт: 'ᠪᠠᠭ ᠲᠤ',
  гарт: 'ᠭᠠᠷ ᠲᠤ', тушаалд: 'ᠲᠤᠰᠢᠶᠠᠯ ᠳᠤ', цагаар: 'ᠴᠠᠭ ᠢᠶᠠᠷ', дүрмийн: 'ᠳᠦᠷᠢᠮ ᠦᠨ', эмэгтэйчүүдийн: 'ᠡᠮᠡᠭᠲᠡᠢᠴᠦᠳ ᠦᠨ', ялангуяа: 'ᠢᠯᠠᠩᠭᠤᠶ᠎ᠠ', өгнө: 'ᠥᠭᠦᠨ᠎ᠡ', өнөө: 'ᠥᠨᠥᠭᠡ', хэдий: 'ᠬᠡᠳᠦᠢ', асан: 'ᠠᠭᠰᠠᠨ',
  өөрт: 'ᠥᠪᠡᠷ ᠲᠦ', өөртөө: 'ᠥᠪᠡᠷ ᠲᠡᠭᠡᠨ', алдарт: 'ᠠᠯᠳᠠᠷᠲᠤ', нэрт: 'ᠨᠡᠷᠡᠲᠦ', нарын: 'ᠨᠠᠷ ᠤᠨ' }
// Толийн буруу бичлэгийг гараар нягталж зассан нь: үг, үйл үг (үйл үгийн бүх хэлбэр энэ үндсээр бүтнэ)
const FIX_W = 'ийн ᠡᠢᠨ;дагуу ᠳᠠᠭᠠᠭᠤ;хэрхэн ᠬᠡᠷᠬᠢᠨ;эсрэг ᠡᠰᠡᠷᠭᠦ;онцгой ᠣᠨᠴᠤᠭᠤᠢ;япон ᠶᠠᠫᠣᠨ;ил ᠢᠯᠡ;нэгж ᠨᠢᠭᠡᠴᠡ;банк ᠪᠠᠩᠺᠢ;дор ᠳᠣᠣᠷ\u180Eᠠ;дүр ᠳᠦᠷᠢ;өрөө ᠥᠷᠦᠭᠡ;хэр ᠬᠡᠷ;зүтгэлтэн ᠵᠢᠳᠬᠦᠯᠲᠡᠨ;бүртгэл ᠪᠦᠷᠢᠳᠬᠡᠯ;бүртгэгч ᠪᠦᠷᠢᠳᠬᠡᠭᠴᠢ;зүйлс ᠵᠦᠢᠯᠡᠰ;жолооч ᠵᠢᠯᠤᠭᠤᠴᠢ;саяхан ᠰᠠᠶᠢᠬᠠᠨ;номхон ᠨᠣᠮᠤᠬᠠᠨ;тэргүүлэгч ᠲᠡᠷᠢᠭᠦᠯᠡᠭᠴᠢ;элсэн ᠡᠯᠡᠰᠦᠨ;далд ᠳᠠᠯᠳᠠ;наяд ᠨᠠᠶᠤᠳ;иймэрхүү ᠡᠢᠮᠦᠷᠬᠡᠦ;шилэн ᠰᠢᠯᠢᠨ;бирж ᠪᠢᠷᠵᠢ;амьсгал ᠠᠮᠢᠰᠬᠤᠯ;чех ᠴᠧᠾ;бодит ᠪᠣᠳᠠᠲᠤ;бодитой ᠪᠣᠳᠠᠲᠠᠢ;аан ᠠᠨ;болтол ᠪᠣᠯᠲᠠᠯ\u180Eᠠ;хэмжээнд ᠬᠡᠮᠵᠢᠶᠡᠨ\u202Fᠳᠦ;сүлжээнд ᠰᠦᠯᠵᠢᠶᠡᠨ\u202Fᠳᠦ;хэмжээнээс ᠬᠡᠮᠵᠢᠶᠡᠨ\u202Fᠡᠴᠡ;сүлжээнээс ᠰᠦᠯᠵᠢᠶᠡᠨ\u202Fᠡᠴᠡ;коллеж ᠺᠣᠯᠯᠧᠵᠢ;вашингтон ᠸᠠᠱᠢᠩᠲ᠋ᠣᠨ;жорж ᠵᠣᠷᠵᠢ;ковид ᠺᠣᠸᠢᠳ;механик ᠮᠧᠬᠠᠨᠢᠺ;буурч ᠪᠠᠭᠤᠷᠴᠤ;урам ᠤᠷᠮᠠ;урамшуулал ᠤᠷᠮᠠᠰᠢᠭᠤᠯᠤᠯ;гэрчилгээ ᠭᠡᠷᠡᠴᠢᠯᠡᠭᠡ;түрэг ᠲᠦᠷᠦᠭ;хунтайж ᠬᠤᠩᠲᠠᠢᠵᠢ;тулаан ᠲᠤᠯᠤᠭᠠᠨ;үүдэн ᠡᠭᠦᠳᠡᠨ;дөрвөлжин ᠳᠥᠷᠪᠡᠯᠵᠢᠨ;дөрвөлж ᠳᠥᠷᠪᠡᠯᠵᠢ;хуур ᠬᠤᠭᠤᠷ;хуурч ᠬᠤᠭᠤᠷᠴᠢ;царай ᠴᠢᠷᠠᠢ;царайлаг ᠴᠢᠷᠠᠢᠯᠢᠭ;зөвлөгөөн ᠵᠥᠪᠯᠡᠭᠡᠨ;цөм ᠴᠥᠮ;хүчирхийлэл ᠬᠦᠴᠦᠷᠬᠡᠢᠯᠡᠯ;католик ᠺᠠᠲ᠋ᠣᠯᠢᠺ;үүгээр ᠡᠭᠦᠪᠡᠷ;түүгээр ᠲᠡᠭᠦᠪᠡᠷ;дархлаа ᠳᠠᠷᠬᠠᠯᠠᠭ\u180Eᠠ;инженерчлэл ᠢᠨᠵᠧᠨᠧᠷᠴᠢᠯᠡᠯ;борооны ᠪᠣᠷᠤᠭᠠᠨ\u202Fᠤ;сарны ᠰᠠᠷᠠᠨ\u202Fᠤ;бонд ᠪᠣᠨᠳ;бакалавр ᠪᠠᠺᠠᠯᠠᠸᠷ;дэслэгч ᠳᠡᠰᠯᠡᠭᠴᠢ;хүсэн ᠬᠦᠰᠦᠨ;хөөн ᠬᠥᠭᠡᠨ;ливерпүүл ᠯᠢᠸᠧᠷᠫᠦᠦᠯ;изотоп ᠢᠽᠣᠲ᠋ᠣᠫ;швейцар ᠱᠸᠧᠢᠼᠠᠷ;хит ᠬᠢᠲ;сервер ᠰᠧᠷᠸᠧᠷ;худаг ᠬᠤᠳᠳᠤᠭ;чарльз ᠴᠠᠷᠯᠢᠽ;бостон ᠪᠣᠰᠲ᠋ᠣᠨ;словак ᠰᠯᠣᠸᠠᠺ;словаки ᠰᠯᠣᠸᠠᠺᠢ;элсэлт ᠡᠯᠰᠡᠯᠲᠡ;литва ᠯᠢᠲ᠋ᠸᠠ;анна ᠠᠨᠨᠠ;хажуу ᠬᠠᠵᠠᠭᠤ;цусан ᠴᠢᠰᠤᠨ;чан ᠴᠠᠩ;яармаг ᠶᠠᠭᠠᠷᠮᠠᠭ;байг ᠪᠠᠢᠭ;мөчид ᠮᠥᠴᠢᠳ;тэртээ ᠲᠡᠷᠡᠲᠡᠭᠡ;гвиней ᠭᠸᠢᠨᠧᠢ;өвчтөн ᠡᠪᠡᠳᠴᠢᠲᠡᠨ;өвчтэй ᠡᠪᠡᠳᠴᠢᠲᠡᠢ;жонсон ᠵᠣᠨᠰᠣᠨ;нөхөрсөг ᠨᠥᠬᠦᠷᠰᠦᠭ;оношилгоо ᠣᠨᠣᠰᠢᠯᠠᠭ\u180Eᠠ;стивен ᠰᠲ᠋ᠢᠸᠧᠨ;эстони ᠧᠰᠲ᠋ᠣᠨᠢ;хөхтөн ᠬᠥᠬᠦᠲᠡᠨ;сартай ᠰᠠᠷᠠᠲᠠᠢ;уриалга ᠤᠷᠢᠶᠠᠯᠭ\u180Eᠠ;хагалгаа ᠬᠠᠭᠠᠯᠭ\u180Eᠠ;хьюстон ᠾᠶᠦᠰᠲ᠋ᠣᠨ;конвенц ᠺᠣᠨᠸᠧᠨᠼ;хассан ᠾᠠᠰᠰᠠᠨ;бавари ᠪᠠᠸᠠᠷᠢ;болохуйц ᠪᠣᠯᠬᠤᠢᠴᠠ;югослав ᠶᠤᠭᠣᠰᠯᠠᠸ;идэвхжил ᠢᠳᠡᠪᠬᠢᠵᠢᠯ;киев ᠺᠢᠶᠧᠸ;техас ᠲᠧᠾᠠᠰ;бичвэр ᠪᠢᠴᠢᠪᠦᠷᠢ;даллас ᠳᠠᠯᠯᠠᠰ;босго ᠪᠣᠰᠤᠭ\u180Eᠠ;дүрслэл ᠳᠦᠷᠰᠦᠯᠡᠯ;улбар ᠤᠯᠪᠠᠷ;уругвай ᠤᠷᠤᠭᠸᠠᠢ;чехословак ᠴᠧᠾᠣᠰᠯᠣᠸᠠᠺ;үзүүлбэр ᠦᠵᠡᠭᠦᠯᠪᠦᠷᠢ;тохиргоо ᠲᠣᠬᠢᠷᠠᠭ\u180Eᠠ;хамбург ᠾᠠᠮᠪᠤᠷᠭ;сацуу ᠰᠠᠴᠠᠭᠤ;яллагдагч ᠶᠠᠯᠠᠯᠠᠭᠳᠠᠭᠴᠢ;жоохон ᠵᠣᠭᠤᠬᠠᠨ;драм ᠳᠷᠠᠮ;эмгэнэл ᠡᠮᠭᠡᠨᠢᠯ;эмгэнэлт ᠡᠮᠭᠡᠨᠢᠯᠲᠦ;хенри ᠾᠧᠨᠷᠢ;утсан ᠤᠲᠠᠰᠤᠨ;бууч ᠪᠤᠤᠴᠢ;цагаач ᠴᠠᠭᠠᠴᠢ;молдав ᠮᠣᠯᠳᠠᠸ;хүндэвтэр ᠬᠦᠨᠳᠦᠪᠲᠦᠷ;штутгарт ᠱᠲ᠋ᠤᠲᠭᠠᠷᠲ᠋;викториа ᠸᠢᠺᠲ᠋ᠣᠷᠢᠶ\u180Eᠠ;арьсан ᠠᠷᠢᠰᠤᠨ;кувейт ᠺᠦᠸᠧᠢᠲ;лев ᠯᠧᠸ;саксон ᠰᠠᠺᠰᠣᠨ;түгжрэл ᠲᠦᠭᠵᠢᠷᠡᠯ;эрмэлзэл ᠡᠷᠡᠮᠡᠯᠵᠡᠯ;бөөгнөрөл ᠪᠥᠭᠡᠭᠡᠨᠡᠷᠡᠯ;шид ᠰᠢᠳᠢ;шидэт ᠰᠢᠳᠢᠲᠦ;оклахома ᠣᠺᠯᠠᠾᠣᠮᠠ;денвер ᠳᠧᠨᠸᠧᠷ;судан ᠰᠤᠳᠠᠨ;тур ᠲᠤᠷ;бэлдмэл ᠪᠡᠯᠡᠳᠦᠮᠡᠯ;камбож ᠺᠠᠮᠪᠣᠵᠢ;ленинград ᠯᠧᠨᠢᠨᠭᠷᠠᠳ;консерватив ᠺᠣᠨᠰᠧᠷᠸᠠᠲ᠋ᠢᠸ;шүүлтүүр ᠰᠢᠭᠦᠯᠲᠡᠭᠦᠷ;суу ᠰᠠᠭᠤ;данзан ᠳᠠᠨᠵᠠᠨ;саятан ᠰᠠᠶᠠᠲᠠᠨ;буурай ᠪᠠᠭᠤᠷᠠᠢ;захиалгат ᠵᠠᠬᠢᠶᠠᠯᠭᠠᠲᠤ;социологи ᠰᠣᠼᠢᠣᠯᠣᠭᠢ;тавь ᠲᠠᠪᠢ;диего ᠳᠢᠶᠧᠭᠣ;алгоритм ᠠᠯᠭᠣᠷᠢᠲ᠋ᠮ;мария ᠮᠠᠷᠢᠶ\u180Eᠠ;кёльн ᠺᠶᠣᠯᠨ;романтик ᠷᠣᠮᠠᠨᠲ᠋ᠢᠺ;игорь ᠢᠭᠣᠷᠢ;евгений ᠶᠧᠸᠭᠧᠨᠢ;кинг ᠺᠢᠩ;слав ᠰᠯᠠᠸ;агсан ᠠᠭᠰᠠᠨ;женев ᠵᠧᠨᠧᠸ;варшав ᠸᠠᠷᠱᠠᠸ;косово ᠺᠣᠰᠣᠸᠣ;амтат ᠠᠮᠲᠠᠲᠤ;жастин ᠵᠠᠰᠲ᠋ᠢᠨ;томилгоо ᠲᠣᠮᠢᠯᠠᠭ\u180Eᠠ;даагч ᠳᠠᠭᠠᠭᠠᠭᠴᠢ;зөрчин ᠵᠥᠷᠴᠢᠨ;сэн ᠰᠡᠩ;шарлотт ᠱᠠᠷᠯᠣᠲ᠋ᠲ᠋;татам ᠲᠠᠲᠠᠮ;истанбул ᠢᠰᠲ᠋ᠠᠨᠪᠤᠯ;жамсран ᠵᠠᠮᠰᠠᠷᠠᠩ;сэдэл ᠰᠡᠳᠡᠯ;новгород ᠨᠣᠸᠭᠣᠷᠣᠳ;хатад ᠬᠠᠲᠤᠳ;махбод ᠮᠠᠬᠠᠪᠣᠳ;ливи ᠯᠢᠸᠢ;мьянмар ᠮᠢᠶᠠᠨᠮᠠᠷ;этиоп ᠧᠲ᠋ᠢᠣᠫ;онигоо ᠣᠨᠢᠭ\u180Eᠠ;цех ᠼᠧᠾ;донор ᠳᠣᠨᠣᠷ;парагвай ᠫᠠᠷᠠᠭᠸᠠᠢ;сиэтл ᠰᠢᠧᠲ᠋ᠯ;хир ᠬᠢᠷ;дэгдэлт ᠳᠡᠭᠳᠡᠯᠲᠡ;ванкувер ᠸᠠᠨᠺᠤᠸᠧᠷ;даашинз ᠳᠠᠱᠢᠨᠵᠠ;хинди ᠾᠢᠨᠳᠢ;жава ᠵᠠᠸᠠ;сүүлч ᠰᠡᠭᠦᠯᠴᠢ;йемен ᠶᠧᠮᠧᠨ;азарга ᠠᠵᠢᠷᠭ\u180Eᠠ;ая ᠠᠶ\u180Eᠠ;аятай ᠠᠶᠠᠲᠠᠢ;чат ᠴᠠᠲ᠋;лувсан ᠯᠤᠪᠰᠠᠩ;гартал ᠭᠠᠷᠲᠠᠯ\u180Eᠠ;элгэн ᠡᠯᠢᠭᠡᠨ;жексон ᠵᠧᠺᠰᠣᠨ;хуудсан ᠬᠠᠭᠤᠳᠠᠰᠤᠨ;судлал ᠰᠤᠳᠤᠯᠤᠯ;бичин ᠪᠡᠴᠢᠨ;казахстан ᠺᠠᠽᠠᠾᠰᠲ᠋ᠠᠨ;анхлан ᠠᠩᠬᠠᠯᠠᠨ;ерөөл ᠢᠷᠦᠭᠡᠯ;англичууд ᠠᠩᠭᠯᠢᠴᠤᠳ;австралийн ᠠᠤᠰᠲ᠋ᠷᠠᠯᠢᠶ\u180Eᠠ\u202Fᠶᠢᠨ;улцар ᠤᠯᠴᠠᠷ;хөрсөнд ᠬᠥᠷᠦᠰᠦᠨ\u202Fᠳᠦ;гүндий ᠭᠦᠨᠳᠢ;түрээсээ ᠲᠦᠷᠢᠭᠡᠰᠦ\u202Fᠪᠡᠨ;багаасаа ᠪᠠᠭ\u180Eᠠ\u202Fᠠᠴᠠ\u202Fᠪᠠᠨ'
const FIX_V = 'зүтгэх ᠵᠢᠳᠬᠦᠬᠦ;бүртгэх ᠪᠦᠷᠢᠳᠬᠡᠬᠦ;бүртгүүлэх ᠪᠦᠷᠢᠳᠬᠡᠭᠦᠯᠬᠦ;дээшлэх ᠳᠡᠭᠡᠭᠰᠢᠯᠡᠬᠦ;дээшлүүлэх ᠳᠡᠭᠡᠭᠰᠢᠯᠡᠭᠦᠯᠬᠦ;тэргүүлэх ᠲᠡᠷᠢᠭᠦᠯᠡᠬᠦ;түрүүлэх ᠲᠦᠷᠦᠭᠦᠯᠡᠬᠦ;өгүүлэх ᠥᠭᠦᠯᠡᠬᠦ;дүрслэх ᠳᠦᠷᠰᠦᠯᠡᠬᠦ;унах ᠤᠨᠠᠬᠤ;огцрох ᠣᠭᠴᠤᠷᠠᠬᠤ;огцруулах ᠣᠭᠴᠤᠷᠠᠭᠤᠯᠬᠤ;бутлах ᠪᠤᠲᠠᠯᠠᠬᠤ;зарцуулах ᠵᠠᠷᠤᠴᠠᠭᠤᠯᠬᠤ;урамших ᠤᠷᠮᠠᠰᠢᠬᠤ;урамшуулах ᠤᠷᠮᠠᠰᠢᠭᠤᠯᠬᠤ;хүчирхийлэх ᠬᠦᠴᠦᠷᠬᠡᠢᠯᠡᠬᠦ;тэмдэглэх ᠲᠡᠮᠳᠡᠭᠯᠡᠬᠦ;элсэх ᠡᠯᠰᠡᠬᠦ;элсүүлэх ᠡᠯᠰᠡᠭᠦᠯᠬᠦ;анхлах ᠠᠩᠬᠠᠯᠠᠬᠤ;өртөх ᠥᠷᠲᠦᠬᠦ;оношлох ᠣᠨᠣᠰᠢᠯᠠᠬᠤ;даах ᠳᠠᠭᠠᠭᠠᠬᠤ;идэвхжих ᠢᠳᠡᠪᠬᠢᠵᠢᠬᠦ;идэвхжүүлэх ᠢᠳᠡᠪᠬᠢᠵᠢᠭᠦᠯᠬᠦ;уйлах ᠤᠬᠢᠯᠠᠬᠤ;яллах ᠶᠠᠯᠠᠯᠠᠬᠤ;адилтгах ᠠᠳᠠᠯᠢᠳᠬᠠᠬᠤ;шархдах ᠰᠢᠷᠬᠠᠳᠠᠬᠤ;нуух ᠨᠢᠭᠤᠬᠤ;түгжрэх ᠲᠦᠭᠵᠢᠷᠡᠬᠦ;эрмэлзэх ᠡᠷᠡᠮᠡᠯᠵᠡᠬᠦ;бэлдэх ᠪᠡᠯᠡᠳᠬᠦ;барагдах ᠪᠠᠷᠠᠭᠳᠠᠬᠤ;барагдуулах ᠪᠠᠷᠠᠭᠳᠠᠭᠤᠯᠬᠤ;гялалзах ᠭᠢᠯᠠᠯᠵᠠᠬᠤ;хавсаргах ᠬᠠᠪᠰᠤᠷᠭᠠᠬᠤ;хутгах ᠬᠤᠳᠬᠤᠬᠤ;зээх ᠵᠡᠭᠡᠭᠡᠬᠦ;ерөөх ᠢᠷᠦᠭᠡᠬᠦ;мялаах ᠮᠢᠯᠢᠶᠠᠬᠤ;сунах ᠰᠤᠩᠬᠤ;тоох ᠲᠣᠭᠤᠬᠤ;шилэх ᠰᠢᠯᠬᠦ;өргөх ᠡᠷᠭᠦᠬᠦ'
const FIXED_V = []
for (const l of (FIX_W + ';' + FIX_V).split(';')) { const [c, m] = l.split(' '); OVERRIDE[c] = m }
for (const l of FIX_V.split(';')) { const c = l.split(' ')[0]; FIXED_V.push(c); FQ.set(c, (FQ.get(c) || 0) + 1e6) }
for (const [c, m] of Object.entries(OVERRIDE)) C2M.set(c, [m, ...(C2M.get(c) ?? []).filter((x) => x !== m)])

// Үйлдүүлэх -уулах: ᠭᠤᠯ + ᠬᠤ, дунд нь эгшиг орохгүй (ᠣᠷᠤᠭᠤᠯᠬᠤ, ᠲᠠᠲᠠᠭᠤᠯᠬᠤ). Урт эгшигт -аах: ᠭᠠᠬᠤ (ᠭᠣᠮᠤᠳᠠᠭᠠᠬᠤ)
const V_M = /[ᠠᠡᠢᠣᠤᠥᠦᠧ]$/
function infFix(c, m) {
  let x
  if (/.{2}(?:уул|үүл)[аэоө]х$/.test(c) && !/^адгуулах$/.test(c) && (x = m.match(/^(.+?)(ᠭ?[ᠤᠦᠥ]᠋?[ᠤᠦ]?|ᠤᠭ[ᠤᠦ][ᠤᠦ]?|ᠦᠭ[ᠤᠦ][ᠤᠦ]?|[ᠤᠦ]ᠭ[ᠤᠦ])ᠯ[ᠠᠡᠣᠤᠥᠦ]?ᠬ([ᠤᠦ])$/))) {
    const u = x[3], b = x[1].replace(FVS, '')
    return x[1] + (V_M.test(b) ? 'ᠭ' : u + 'ᠭ') + u + 'ᠯᠬ' + u
  }
  if (/[^аэоө](аа|ээ|оо|өө)х$/.test(c) && c.length >= 5 && (x = m.match(/^(.+[^ᠭᠶ][ᠠᠡᠤᠦ])ᠬ([ᠤᠦ])$/))) return x[1] + (x[2] === 'ᠤ' ? 'ᠭᠠᠬᠤ' : 'ᠭᠡᠬᠦ')
  return m
}
for (const [c, ms] of C2M) {
  if (OVERRIDE[c]) continue
  if (/х$/.test(c) && ms.length) ms[0] = infFix(c, ms[0])
  else if (/.{2}гүй$/.test(c) && ms.length && C2M.get(c.slice(0, -3))?.length && !/ᠦᠭᠡᠢ/.test(ms[0])) ms.unshift(C2M.get(c.slice(0, -3))[0] + ' ᠦᠭᠡᠢ')
}

// Таамагласан үгийн төгсгөл: дагаврын тогтсон бичлэг (уйтгарамтгай ᠮᠠᠲᠠᠭᠠᠢ, автамхай ᠮᠠᠬᠠᠢ, -дорж ᠳᠣᠷᠵᠢ)
const TAILS = [
  [/мтг[аэоө]й$/, /ᠮ[ᠠᠡᠤᠦ]?[ᠲᠳ][ᠤᠦᠠᠡ]?[ᠬᠭ][ᠠᠡ]ᠢ$/, 'ᠮᠠᠲᠠᠭᠠᠢ', 'ᠮᠡᠲᠡᠭᠡᠢ'], [/мх[аэоө]й$/, /ᠮ[ᠠᠡᠤᠦ]?ᠬ[ᠠᠡ]ᠢ$/, 'ᠮᠠᠬᠠᠢ', 'ᠮᠡᠬᠡᠢ'],
  [/.дорж$/, /ᠳ[ᠣᠥ]ᠷ[ᠵᠴ][ᠢᠤᠦ]?$/, 'ᠳᠣᠷᠵᠢ', 'ᠳᠣᠷᠵᠢ'],
  [/.(?<!^[дхп])(уул|үүл)[аэ]гч$/, /[ᠤᠦ]?[ᠤᠦ]ᠯ(?:[ᠠᠡᠢᠤᠦ]ᠭᠴᠢ|ᠭ[ᠠᠡ]?ᠴᠢ)$/, 'ᠤᠯᠤᠭᠴᠢ', 'ᠦᠯᠦᠭᠴᠢ'], [/.(?<!^[дхп])(уул|үүл)[аэ]лт$/, /[ᠤᠦ]?[ᠤᠦ]ᠯ[ᠠᠡᠤᠦ]?ᠯᠲ[ᠠᠡᠤᠦ]?$/, 'ᠤᠯᠤᠯᠲᠠ', 'ᠦᠯᠦᠯᠲᠡ'],
  [/.{3}(?:[аэоөуү]|(?<!ү)[ий])(дуу|дүү)$/, /ᠳ[ᠠᠡ]?ᠭ?[ᠤᠦ]{1,2}$/, 'ᠳᠠᠭᠤ', 'ᠳᠡᠭᠦ'],
  [/.үүлэг$/, /ᠯ(?:ᠭ[ᠠᠡ]|[ᠠᠡᠢ]ᠭ)$/, 'ᠯᠭᠡ', 'ᠯᠭᠡ'], [/(?<!уйл|бэ|дэ|тунга|бу|уу|үү|уй)(?<=.{2})(лаг|лэг|лог|лөг)$/, /ᠯ(?:ᠭ[ᠠᠡ]|[ᠠᠡ]ᠭ)$/, 'ᠯᠢᠭ', 'ᠯᠢᠭ'],
  [/г[аэоө]?н[аэоө]х$/, /ᠨᠬ[ᠤᠦ]$/, 'ᠨᠠᠬᠤ', 'ᠨᠡᠬᠦ'],
]
const tailFix = (c, m) => { for (const [cr, mr, a, e] of TAILS) if (cr.test(c)) return m.replace(mr, /[ауоя]/.test(c) ? a : e); return m }

// Үйл үг: "болох → ᠪᠣᠯᠬᠤ" мөрөөс үндэс "бол → ᠪᠣᠯ" гаргана
const CONS = /[бвгджзйклмнпрстфхцчшщ]/
const VERB = new Map()
const VALT = new Map()
for (const [c, ms] of C2M) {
  const m = ms[0]?.replace(FVS, '')
  if (!m || !/х$/.test(c) || !/ᠬ[ᠤᠦ]$/.test(m) || c.length < 3) continue
  const stem = /[аэоөи]х$/.test(c) && CONS.test(c.at(-3)) && c.at(-3) !== 'й' ? c.slice(0, -2) : c.slice(0, -1)
  const ent = { s: m.slice(0, -2), f: FQ.get(c), v: stem.length < c.length - 1 ? c.at(-2) : '' }
  if (!VALT.has(stem)) VALT.set(stem, [])
  VALT.get(stem).push(ent)
  const prev = VERB.get(stem)
  if (!prev || prev.f < FQ.get(c)) VERB.set(stem, ent)
}

// Тольд нэр хэлбэр (болох) байхгүй ч хувирсан хэлбэр (орж → ᠣᠷᠣᠵᠤ, гарсан → ᠭᠠᠷᠤᠭᠰᠠᠨ) байвал үндсийг тэндээс гаргана
const harmV = (c) => { const v = (c.match(/[аэоөуүяеёю]/g) ?? []).at(-1) ?? 'э'; return v === 'о' || v === 'ё' ? 'о' : v === 'ө' ? 'ө' : 'аяуюы'.includes(v) ? 'а' : 'э' }
const DERIV = [[/[жч]$/, /[ᠵᠴ][ᠤᠦ]$/, 1, 2], [/[сc][аэоө]н$/, /ᠭ?ᠰ[ᠠᠡ]ᠨ$/, 3, 0], [/[аэоө]{2}д$/, /ᠭ[ᠠᠡ]ᠳ$/, 3, 3]]
const derived = new Map()
for (const [c, ms] of C2M) {
  const m = ms[0]?.replace(FVS, '')
  if (!m || c.length < 3 || /[ᠠ-ᡂ] /.test(m) || /\s/.test(m)) continue
  for (const [cre, mre, cl, ml] of DERIV) {
    if (!cre.test(c) || !mre.test(m)) continue
    let st = c.slice(0, -cl), sm
    if (ml) sm = m.slice(0, -ml)
    else sm = m.replace(/ᠭ?ᠰ[ᠠᠡ]ᠨ$/, '')
    if (cl === 3 && ml === 0 && /ᠭᠰ/.test(m.slice(-4)) && !/[ᠠᠡᠢᠣᠤᠥᠦ]$/.test(sm)) break
    if (!sm || st.length < 2) break
    let v = ''
    if (/ь$/.test(st)) { st = st.slice(0, -1); v = 'и' }
    else if (/[жчшй]$/.test(st)) v = 'и'
    else if (CONS.test(st.at(-1))) v = harmV(st)
    // эцсийн эгшгийг (ᠣᠷᠣ → ᠣᠷ) хадгална: хуучин бичгийн үндэс
    const key = st, prev = derived.get(key)
    if (!prev || prev.f < FQ.get(c)) derived.set(key, { s: sm, f: FQ.get(c), v })
    break
  }
}
const DERIVED_V = []
for (const [k, e] of derived) if (!VERB.has(k) && !C2M.get(k + (e.v || '') + 'х')?.some((m) => /ᠬ[ᠤᠦ]$/.test(m))) { VERB.set(k, e); DERIVED_V.push([k, e]) }

for (const [st, e] of VERB) if (/.{2}(?:уул|үүл)$|(?:аа|ээ|оо|өө)$/.test(st)) { const u = /[ᠠᠣᠤ]/.test(e.s) ? 'ᠤ' : 'ᠦ'; e.s = infFix(st + (/л$/.test(st) ? 'ах' : 'х'), e.s + 'ᠬ' + u).slice(0, -2) }
const VOW = 'ᠠᠡᠢᠣᠤᠥᠦᠧ'
// Үйл үгээс гарсан хэлбэрийг үндсээр нь жигдэлнэ: тогтоож ᠲᠣᠭᠲᠠᠭᠠᠵᠤ, засалт ᠵᠠᠰᠠᠯᠲᠠ, номлогч ᠨᠣᠮᠯᠠᠭᠴᠢ
for (const [c, ms] of C2M) {
  let m = ms[0], x
  if (!m || OVERRIDE[c]) continue
  if (/[^н]ж$/.test(c) && /ᠵᠢ$/.test(m) && VERB.has(c.slice(0, -1))) ms[0] = m.slice(0, -1) + (/[ᠠᠣᠤ]/.test(m) ? 'ᠤ' : 'ᠦ')
  else if (/.лт$/.test(c) && /ᠯᠲ[ᠤᠦ]$/.test(m) && (VERB.has(c.slice(0, -2)) || VERB.has(c.slice(0, -3)))) ms[0] = m.slice(0, -1) + (/ᠦ$/.test(m) ? 'ᠡ' : 'ᠠ')
  else if ((x = c.match(/^(.+[лр])[аэоө]гч$/)) && /ᠢᠭᠴᠢ$/.test(m) && VERB.has(x[1])) { const b = VERB.get(x[1]).s; if (V_M.test(b)) ms[0] = b + 'ᠭᠴᠢ' }
}
const bare = (m) => m.replace(FVS, '')
const lastSeg = (m) => bare(m).split(/[  ]/).at(-1)
const front = (m) => { const s = bare(m); return /[ᠡᠥᠦ]/.test(s) || !/[ᠠᠣᠤ]/.test(s) || /ᠧ[^ᠠᠣᠤ]*$/.test(s) }
const lastOf = (m) => lastSeg(m).replace(/᠎/g, '').at(-1) ?? ''
const isV = (ch) => VOW.includes(ch)
const soft = (ch) => isV(ch) || 'ᠨᠮᠯᠩ'.includes(ch) // ᠳᠤ/ᠵᠤ, бусад үед ᠲᠤ/ᠴᠤ

// Нэрийн нөхцөл: [кирилл төгсгөл, төрөл, далд н]
const NOUN_END = [
  ['гийн', 'gen'], ['ийн', 'gen'], ['йн', 'gen'], ['йг', 'acc'], ['ын', 'gen'], ['ины', 'gen', 0, 'ь'], ['ний', 'gen', 1], ['ны', 'gen', 1], ['ий', 'gen'], ['ы', 'gen'], ['н', 'gen'],
  ['гийг', 'acc'], ['ийг', 'acc'], ['ыг', 'acc'], ['г', 'acc'],
  ['анд', 'dat', 1], ['энд', 'dat', 1], ['онд', 'dat', 1], ['өнд', 'dat', 1], ['нд', 'dat', 1],
  ['ад', 'dat'], ['эд', 'dat'], ['од', 'dat'], ['өд', 'dat'], ['д', 'dat'], ['т', 'dat'],
  ['гаас', 'abl'], ['гээс', 'abl'], ['гоос', 'abl'], ['гөөс', 'abl'], ['наас', 'abl', 1], ['нээс', 'abl', 1], ['ноос', 'abl', 1], ['нөөс', 'abl', 1],
  ['аас', 'abl'], ['ээс', 'abl'], ['оос', 'abl'], ['өөс', 'abl'],
  ['гаар', 'ins'], ['гээр', 'ins'], ['гоор', 'ins'], ['гөөр', 'ins'], ['аар', 'ins'], ['ээр', 'ins'], ['оор', 'ins'], ['өөр', 'ins'],
  ['тай', 'com'], ['тэй', 'com'], ['той', 'com'],
  ['гаа', 'racc'], ['гээ', 'racc'], ['гоо', 'racc'], ['гөө', 'racc'], ['аа', 'racc'], ['ээ', 'racc'], ['оо', 'racc'], ['өө', 'racc'],
  ['нууд', 'pln'], ['нүүд', 'pln'], ['ууд', 'pl'], ['үүд', 'pl'], ['чууд', 'plc'], ['чүүд', 'plc'], ['гүй', 'priv'], ['х', 'attr'], ['ид', 'pld'], ['д', 'pld', 0, 'н'], ['ид', 'dat'],
  ['ар', 'ins'], ['эр', 'ins'], ['ор', 'ins'], ['ас', 'abl'], ['эс', 'abl'], ['ос', 'abl'], ['уд', 'pl'], ['үд', 'pl'],
  ['иа', 'racc', 0, 'ь'], ['иас', 'abl', 0, 'ь'], ['иар', 'ins', 0, 'ь'], ['иэс', 'abl', 0, 'ь'], ['иэр', 'ins', 0, 'ь'], ['иуд', 'pl', 0, 'ь'],
]
// Өөрийн хамаатуулах: нэрээ, гэртээ, гэрээсээ …
const REFL = [['аа', 1], ['ээ', 1], ['оо', 1], ['өө', 1]]

function nounSuffix(stem, kind, hidN) {
  const f = front(stem)
  let s = stem
  if (hidN && isV(lastOf(s)) && !/\u180E[ᠠᠡ]$/.test(bare(s)) && ['gen', 'dat', 'abl'].includes(kind)) s += 'ᠨ'
  const l = lastOf(s), V = isV(l)
  switch (kind) {
    case 'gen': return s + NN + (V ? 'ᠶᠢᠨ' : l === 'ᠨ' ? (f ? 'ᠦ' : 'ᠤ') : (f ? 'ᠦᠨ' : 'ᠤᠨ'))
    case 'attn': return s.replace(/\u180E([ᠠᠡ])$/, '$1') + 'ᠨ' // тэмээн сүрэг, тоон
    case 'acc': return s + NN + (V ? 'ᠶᠢ' : 'ᠢ')
    case 'dat': return s + NN + (soft(l) ? (f ? 'ᠳᠦ' : 'ᠳᠤ') : (f ? 'ᠲᠦ' : 'ᠲᠤ'))
    case 'abl': return s + NN + (f ? 'ᠡᠴᠡ' : 'ᠠᠴᠠ')
    case 'ins': return s + NN + (V ? (f ? 'ᠪᠡᠷ' : 'ᠪᠠᠷ') : (f ? 'ᠢᠶᠡᠷ' : 'ᠢᠶᠠᠷ'))
    case 'com': return s + NN + (f ? 'ᠲᠡᠢ' : 'ᠲᠠᠢ')
    case 'racc': return s + NN + (V ? (f ? 'ᠪᠡᠨ' : 'ᠪᠠᠨ') : (f ? 'ᠢᠶᠡᠨ' : 'ᠢᠶᠠᠨ'))
    case 'pld': return s.replace(/ᠨ$/, '') + (V || l === 'ᠨ' ? 'ᠳ' : (f ? 'ᠦᠳ' : 'ᠤᠳ'))
    case 'plc': return s + (f ? 'ᠴᠦᠳ' : 'ᠴᠤᠳ')
    case 'priv': return s + ' ᠦᠭᠡᠢ'
    case 'attr': return /[\u202F ]/.test(s) ? null : s.replace(/\u180E([ᠠᠡ])$/, '$1') + 'ᠬᠢ'
    case 'vn': return /[\u202F ]/.test(s) ? null : s.replace(/\u180E([ᠠᠡ])$/, '$1') + (front(s) ? 'ᠬᠦ' : 'ᠬᠤ') // аваачих, бондгонох: үйл үг
    case 'pl': return s + (V ? NN + (f ? 'ᠨᠦᠭᠦᠳ' : 'ᠨᠤᠭᠤᠳ') : (f ? 'ᠦᠳ' : 'ᠤᠳ'))
    case 'pln': return s + NN + (f ? 'ᠨᠦᠭᠦᠳ' : 'ᠨᠤᠭᠤᠳ') // тоглоом-нууд, судалгаа-нууд
  }
}
function reflSuffix(form, kind) {
  const f = front(form), l = lastOf(form)
  switch (kind) {
    case 'acc': return form.replace(new RegExp(NN + '(ᠶᠢ|ᠢ)$'), '') + NN + (isV(l) && /ᠶᠢ$/.test(form) ? (f ? 'ᠪᠡᠨ' : 'ᠪᠠᠨ') : (f ? 'ᠢᠶᠡᠨ' : 'ᠢᠶᠠᠨ'))
    case 'dat': return form.replace(/[ᠳᠲ][ᠤᠦ]$/, (x) => x[0] + (f ? 'ᠡᠭᠡᠨ' : 'ᠠᠭᠠᠨ'))
    case 'abl': return form + (f ? 'ᠭᠡᠨ' : 'ᠭᠠᠨ')
    case 'ins': return form + NN + (f ? 'ᠢᠶᠡᠨ' : 'ᠢᠶᠠᠨ')
    case 'com': return form + NN + (f ? 'ᠪᠡᠨ' : 'ᠪᠠᠨ')
  }
  return null
}

// Үйл үгийн нөхцөл: кирилл төгсгөл (холбох эгшгийн өмнөх) → төрөл
const VERB_END = [
  [/^[жч]$/, 'jv'], [/^с[аэоө]н$/, 'san'], [/^н[аэоө]$/, 'na'], [/^г?[аэоө]{2}д$/, 'aad'], [/^д[аэоө]г$/, 'dag'],
  [/^в$/, 'v'], [/^л[аэоө]{2}$/, 'laa'], [/^в[аэоө]л$/, 'val'], [/^хгүй$/, 'hgui'], [/^х$/, 'h'], [/^гүй$/, 'gui'], [/^г?[аэоө]{2}гүй$/, 'aagui'], [/^иагүй$/, 'aagui'], [/^иад$/, 'aad'],
  [/^ж[аэоө]{2}$/, 'jee'], [/^(ъя|ъё|ье|ьё|я|е|ё)$/, 'ya'], [/^ч[аэоө]{2}$/, 'jee'], [/^с[аэоө]н[аэоө]{2}$/, 'sanaa'],
  [/^т[аэоө]л$/, 'tal'], [/^г?[аэоө]{2}ч$/, 'aach'], [/^н$/, 'n'], [/^вч$/, 'vch'], [/^б[аэо]л$/, 'val'], [/^лт$/, 'lt'], [/^с[аэоө]{2}р$/, 'saar'], [/^м[аэоө]гц$/, 'magts'], [/^г?[аэоө]{2}р[аэо]й$/, 'aarai'],
  [/^д[аэоө]ггүй$/, 'daggui'], [/^с[аэоө]нгүй$/, 'sgui'], [/^лгүй$/, 'lgui'], [/^м[аэоө]{2}р$/, 'maar'],
]
function verbSuffix(stem, kind) {
  const f = front(stem), l = lastOf(stem), V = isV(l)
  switch (kind) {
    case 'jv': return stem + (soft(l) ? (f ? 'ᠵᠦ' : 'ᠵᠤ') : (f ? 'ᠴᠦ' : 'ᠴᠤ'))
    case 'san': return stem + (V ? (f ? 'ᠭᠰᠡᠨ' : 'ᠭᠰᠠᠨ') : (f ? 'ᠦᠭᠰᠡᠨ' : 'ᠤᠭᠰᠠᠨ'))
    case 'sanaa': return stem + (V ? (f ? 'ᠭᠰᠡᠨ' : 'ᠭᠰᠠᠨ') : (f ? 'ᠦᠭᠰᠡᠨ' : 'ᠤᠭᠰᠠᠨ')) + NN + (f ? 'ᠢᠶᠡᠨ' : 'ᠢᠶᠠᠨ')
    case 'na': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠨ᠎ᠡ' : 'ᠨ᠎ᠠ')
    case 'aad': return stem + (V ? (f ? 'ᠭᠡᠳ' : 'ᠭᠠᠳ') : (f ? 'ᠦᠭᠡᠳ' : 'ᠤᠭᠠᠳ'))
    case 'dag': return stem + (f ? 'ᠳᠡᠭ' : 'ᠳᠠᠭ')
    case 'n': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + 'ᠨ'
    case 'vch': return stem + (f ? 'ᠪᠡᠴᠦ' : 'ᠪᠠᠴᠤ')
    case 'lt': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠯᠲᠡ' : 'ᠯᠲᠠ')
    case 'saar': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠭᠰᠡᠭᠡᠷ' : 'ᠭᠰᠠᠭᠠᠷ')
    case 'magts': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠮᠡᠭᠴᠡ' : 'ᠮᠠᠭᠴᠠ')
    case 'aarai': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠭᠡᠷᠡᠢ' : 'ᠭᠠᠷᠠᠢ')
    case 'daggui': return verbSuffix(stem, 'dag') + ' ᠦᠭᠡᠢ'
    case 'lgui': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + 'ᠯ ᠦᠭᠡᠢ'
    case 'maar': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠮᠡᠷ' : 'ᠮᠠᠷ')
    case 'v': return stem + (f ? 'ᠪᠡ' : 'ᠪᠠ')
    case 'laa': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠯ᠎ᠡ' : 'ᠯ᠎ᠠ')
    case 'aach': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠭᠡᠴᠢ' : 'ᠭᠠᠴᠢ')
    case 'tal': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠲᠡᠯ᠎ᠡ' : 'ᠲᠠᠯ᠎ᠠ')
    case 'val': return stem + (f ? 'ᠪᠡᠯ' : 'ᠪᠠᠯ')
    case 'h': return stem + (f ? 'ᠬᠦ' : 'ᠬᠤ')
    case 'hgui': return stem + (f ? 'ᠬᠦ' : 'ᠬᠤ') + ' ᠦᠭᠡᠢ'
    case 'aagui': return stem + (V ? (f ? 'ᠭᠡ' : 'ᠭ᠎ᠠ') : (f ? 'ᠦᠭᠡ' : 'ᠤᠭ᠎ᠠ')) + ' ᠦᠭᠡᠢ'
    case 'gui': if (/ᠴᠢᠬ[ᠠᠡ]$/.test(stem)) return verbSuffix(stem, 'hgui') // хаячихгүй
    // falls through
    case 'sgui': return stem + (V ? (f ? 'ᠭᠰᠡᠨ' : 'ᠭᠰᠠᠨ') : (f ? 'ᠦᠭᠰᠡᠨ' : 'ᠤᠭᠰᠠᠨ')) + ' ᠦᠭᠡᠢ'
    case 'ya': return stem + (V ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠶ᠎ᠡ' : 'ᠶ᠎ᠠ')
    case 'jee': return stem + (soft(l) ? (f ? 'ᠵᠡᠢ' : 'ᠵᠠᠢ') : (f ? 'ᠴᠡᠢ' : 'ᠴᠠᠢ'))
  }
}

// Зассан үйл үгийн толинд байсан хуучин хэлбэрүүд (уйлж, унасан): шинэ үндсээр бүтээж түрүүнд нь тавина
for (const inf of FIXED_V) {
  const st = VERB.has(inf.slice(0, -2)) && VERB.get(inf.slice(0, -2)).s + 'ᠬ' === C2M.get(inf)[0].slice(0, -1) ? inf.slice(0, -2) : inf.slice(0, -1), e = VERB.get(st)
  if (!e) continue
  for (const v of ['', 'а', 'э', 'о', 'ө', 'и']) for (const q of ['ж', 'ч', 'сан', 'сэн', 'сон', 'сөн', 'аад', 'ээд', 'оод', 'өөд', 'даг', 'дэг', 'дог', 'дөг', 'на', 'нэ', 'но', 'нө', 'в', 'лаа', 'лээ', 'лоо', 'лөө', 'вал', 'вэл', 'вол', 'вөл', 'жээ', 'чээ', 'н']) {
    const c = st + v + q, k = VERB_END.find(([re]) => re.test(q))?.[1], old = k && !OVERRIDE[c] && C2M.get(c)
    if (old) { const m = verbSuffix(e.s, k); if (m !== old[0]) C2M.set(c, [m, ...old.filter((x) => x !== m)]) }
  }
}

// Нөхцлийн өмнөх кирилл үндсээс тольд байж болох хэлбэрүүд: гээгдсэн эгшиг, ь
function stemVariants(r) {
  const out = [[r, 0]]
  if (r.length < 2) return out
  for (const v of 'аэоөи') out.push([r + v, 1])
  out.push([r + 'ь', 1])
  if (CONS.test(r.at(-1)) && CONS.test(r.at(-2))) for (const v of 'аэоөиу') out.push([r.slice(0, -1) + v + r.at(-1), 1])
  return out
}

// Үйл үгийн үндэс: толиос, эсвэл үүсмэл: ажил+ла (ажиллах), ор+уул (оруулах), ор+олц (оролцох)
function verbStem(st) {
  const v = VERB.get(st)
  if (v) return v
  // барь-ж → бар(их)
  if (/ь$/.test(st)) { const a = VALT.get(st.slice(0, -1))?.find((x) => x.v === 'и') ?? (VERB.get(st.slice(0, -1))?.v === 'и' ? VERB.get(st.slice(0, -1)) : null); if (a) return a }
  let m = st.match(/^(.{2,}?)(?:уул|үүл)$/)
  if (m && VERB.has(m[1])) { /* доор: тат-уул */ } else if ((m = st.match(/^(.{3,}?)л$/)) && C2M.has(m[1]) && !CONS.test(m[1].at(-1)) || (m = st.match(/^(.{2,}л)л$/)) && C2M.has(m[1])) {
    const n = C2M.get(m[1])[0].replace(/\u180E([ᠠᠡ])$/, '$1')
    return { s: n + (front(n) ? 'ᠯᠡ' : 'ᠯᠠ'), f: (FQ.get(m[1]) ?? 0) / 4, derived: 1 }
  }
  // тулгуур-л(ах), өндөр-л(өх), хэсэг-чл(эх): гийгүүлэгчээр төгссөн нэрээс
  if ((m = st.match(/^(.{3,}?[^аэиоөуүыйь])(чл|л)$/)) && C2M.has(m[1])) {
    const n = C2M.get(m[1])[0].replace(/\u180E([ᠠᠡ])$/, '$1')
    if (!/[\s\u202F]/.test(n)) return { s: n + (m[2] === 'чл' ? 'ᠴᠢ' : '') + (front(n) ? 'ᠯᠡ' : 'ᠯᠠ'), f: (FQ.get(m[1]) ?? 0) / 8, derived: 1 }
  }
  if ((m = st.match(/^(.{2,}?)(уул|үүл)$/)) && VERB.has(m[1])) {
    const b = VERB.get(m[1]).s, f = front(b)
    return { s: b + (isV(lastOf(b)) ? (f ? 'ᠭᠦᠯ' : 'ᠭᠤᠯ') : (f ? 'ᠦᠭᠦᠯ' : 'ᠤᠭᠤᠯ')), f: VERB.get(m[1]).f / 4, derived: 1 }
  }
  // Үйлдэгдэхүүн: нэм-эгд (ᠨᠡᠮᠡᠭᠳᠡ), хар-агд, холбо-гд
  if (/гд$/.test(st) && VERB.has(st.slice(0, -2)) && !VERB.get(st.slice(0, -2)).derived) { // нээ-гд, зохио-гд
    const b = VERB.get(st.slice(0, -2)), f = front(b.s)
    return { s: b.s + (isV(lastOf(b.s)) ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠭᠳᠡ' : 'ᠭᠳᠠ'), f: b.f / 4, derived: 1 }
  }
  if ((m = st.match(/^(.{2,}?)[аэоөи]?гд$/)) && verbStem(m[1]) && !verbStem(m[1]).derived) {
    const b = verbStem(m[1]).s, f = front(b)
    return { s: b + (isV(lastOf(b)) ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠭᠳᠡ' : 'ᠭᠳᠠ'), f: verbStem(m[1]).f / 4, derived: 1 }
  }
  // Олноор үйлдэх: яв-цгаа (ᠶᠠᠪᠤᠴᠠᠭᠠ), идэ-цгээ
  if ((m = st.match(/^(.{2,}?)[аэоө]?ц(гаа|гээ|гоо|гөө)$/)) && (verbStem(m[1]) ?? verbStem(m[1] + 'ц'))) { // суралцгаая: суралц-цгаа
    const b = verbStem(m[1]) ?? verbStem(m[1] + 'ц'), f = front(b.s)
    return { s: b.s + (isV(lastOf(b.s)) ? '' : f ? 'ᠦ' : 'ᠤ') + (f ? 'ᠴᠡᠭᠡ' : 'ᠴᠠᠭᠠ'), f: b.f / 4, derived: 1 }
  }
  // Төгс хийх: хий-чих (ᠬᠢᠴᠢᠬᠡ), ор-чих
  if ((m = st.match(/^(.{2,}?)[аэоө]?чих$/)) && (verbStem(m[1]) || /[аэоө]л$/.test(m[1]) && VERB.has(m[1].replace(/[аэоө]л$/, 'л')))) {
    const b = verbStem(m[1]) ?? VERB.get(m[1].replace(/[аэоө]л$/, 'л'))
    return { s: b.s + (front(b.s) ? 'ᠴᠢᠬᠡ' : 'ᠴᠢᠬᠠ'), f: b.f / 4, derived: 1 }
  }
  // Үйлдүүлэх: бай-гуул (ᠪᠠᠢᠭᠤᠯ), тогтоо-гоол биш
  if ((m = st.match(/^(.{2,}?)(гуул|гүүл)$/)) && VERB.has(m[1])) {
    const b = VERB.get(m[1]).s, f = front(b)
    return { s: b + (f ? 'ᠭᠦᠯ' : 'ᠭᠤᠯ'), f: VERB.get(m[1]).f / 4, derived: 1 }
  }
  if ((m = st.match(/^(.{2,}?)[аэоө]?лц$/)) && VERB.has(m[1])) {
    const b = VERB.get(m[1]).s, f = front(b)
    return { s: b.replace(/[ᠠᠡᠣᠤᠥᠦ]$/, '') + (f ? 'ᠦᠯᠴᠡ' : 'ᠤᠯᠴᠠ'), f: VERB.get(m[1]).f / 4, derived: 1 }
  }
  return null
}

// -ынхаа/-ийнхээ: харьяалах + өөрийн хамаатуулах (улсынхаа → ᠤᠯᠤᠰ ᠤᠨ ᠢᠶᠠᠨ)
function genRefl(w, depth) {
  const m = w.match(/^(.+(?:ы|ий)н?|.+[аэоөуүи]йн?)н?х(аа|ээ|оо|өө)$/)
  if (!m || depth) return null
  for (const g of [m[1], m[1].replace(/н$/, '')]) {
    const c = (C2M.get(g) ? null : analyze(g.replace(/чд(?=[ыи])/, 'чид')).find((x) => x.kind === 'gen'))
    if (c) return { ...c, m: c.m + NN + (isV(lastOf(c.m)) ? (front(c.m) ? 'ᠪᠡᠨ' : 'ᠪᠠᠨ') : front(c.m) ? 'ᠢᠶᠡᠨ' : 'ᠢᠶᠠᠨ'), kind: 'gen+refl' }
  }
  return null
}
function analyze(w, depth = 0) {
  const cands = []
  const gr = genRefl(w, depth)
  if (gr) return [gr]
  const push = (m, stem, kind, cost) => cands.push({ m, score: Math.log1p(FQ.get(stem) ?? VERB.get(stem)?.f ?? 0) - cost * 1.5 + stem.length * 0.15, stem, kind })
  for (const [end, kind, hidN, add] of NOUN_END) {
    for (const [refl] of [['', 0], ...REFL]) {
      const tail = end + (refl && kind === 'com' ? 'г' : '') + refl // багштайгаа
      if (!w.endsWith(tail) || w.length - tail.length < 2) continue
      if (refl && !['acc', 'dat', 'abl', 'ins', 'com'].includes(kind)) continue
      const r = w.slice(0, -tail.length)
      // үнэт, чөлөөт, хаант: -т нь г, в, р, с-ийн ард л өгөх оршихын тийн ялгал, бусад үед тэмдэг нэр (ᠦᠨᠡᠲᠦ)
      if (end === 'т' && !refl && /[тчр][аэоөи]$/.test(r) && w.length > 5) { const ms = C2M.get(r.slice(0, -1)); if (ms) { const b = ms[0].replace(/\u180E/g, ''); if (isV(lastOf(b))) push(b + (front(b) ? 'ᠲᠦ' : 'ᠲᠤ'), r.slice(0, -1), 'adj', 0) } }
      if (end === 'т' && !refl && !/[гврсдк]$/.test(r)) { const ms = C2M.get(r) ?? C2M.get(r + 'ь'); if (ms) { const b = ms[0].replace(/\u180E/g, ''); push(b + (front(b) ? 'ᠲᠦ' : 'ᠲᠤ'), r, 'adj', 0) } continue }
      const LVr = /([аэоөуүя])\1$|[аэоөуүи]й$|[еяёю]$/.test(r)
      if (/^г[иаэоө]/.test(end) && !LVr && !(/н$/.test(r) && /ᠩ$/.test(C2M.get(r)?.[0] ?? ''))) continue
      if (add === 'н' && C2M.has(r)) continue // дэлхий-д
      if (end === 'н' && !LVr) continue
      if (/^й/.test(end) && !/и$/.test(r)) continue
      if (/^([аэо][рс]|[уү]д)$/.test(end) && !(/[ие]$/.test(r) && C2M.has(r))) continue // англиар, биеэр, компаниуд
      if (end === 'г' && CONS.test(r.at(-1)) && !/й$/.test(r) && !(/н$/.test(r) && /ᠩ$/.test(C2M.get(r)?.[0] ?? 'ᠩ'))) continue // мөнгө-ө (мөн-гөө биш)
      const kindOf = kind === 'attr' && !ATTR.test(r) && (r === 'жив' || !CONS.test(r.at(-1)) || /й$/.test(r) && !/^тухай$/.test(r)) ? 'vn' : kind
      const vars = add ? [[r + add, 0]] : kind === 'attr' ? [[r, 0]] : stemVariants(r)
      for (const [st, cost] of vars) {
        // Нэр үг, эсвэл нэршсэн үйл үг: мэдээлсэн-ээр, хийх-ийн, болдог-ийг
        const ms = C2M.get(st) ?? ((depth === 0 || (depth === 1 && /гч$/.test(st))) && /(с[аэоө]н|д[аэоө]г|х|гч|лт|ууд|үүд|иуд|д)$/.test(st) ? analyze(st, depth + 1).filter((c) => ['san', 'dag', 'h', 'agent', 'lt', 'pl', 'pln', 'pld', 'plc'].includes(c.kind)).slice(0, 1).map((c) => c.m) : null)
        if (!ms?.length) continue
        // Урт эгшгийн ард -ны/-нд нь далд н биш: ажиллагааны → ᠠᠵᠢᠯᠯᠠᠭ᠎ᠠ ᠶᠢᠨ
        let m = nounSuffix(ms[0], end === 'н' && !refl && /([аэоөуү])\1$/.test(r) ? 'attn' : kindOf, hidN && !/([аэоөуү])\1$|[аэоөуүи]й$/.test(st))
        if (kindOf === 'vn' && m) m = infFix(w, m)
        if (refl) m = reflSuffix(m, kind)
        // -ид: -гч/-ч нэр үгэнд олон тоо (сурагчид), бусдад өгөх оршихын тийн ялгал (багшид)
        const pen = kind === 'pld' && end === 'ид' && !/ч$/.test(st) ? 0.4 : kind === 'dat' && end === 'ид' && /ч$/.test(st) ? 0.4 : 0
        if (m) push(m, st, kind + (refl ? '+refl' : ''), cost + pen + (refl || kind === 'racc' ? 0.5 : 0) + (hidN && C2M.has(st + 'н') ? 3 : 0) + (tail.length === 1 ? 0.5 : 0) + (kind === 'pln' ? 1 : 0) + (kind === 'dat' && /([аэоө])\1д$/.test(w) && verbStem(w.slice(0, -3).replace(/г$/, '')) ? 5 : 0) + (/[жч]ээ$/.test(w) && kind === 'racc' && !C2M.has(w) && verbStem(w.slice(0, -3).replace(/[аэоөи]$/, '')) ? 5 : 0))
      }
    }
  }
  for (let i = w.length - 1; i >= 2; i--) {
    let tail = w.slice(i)
    for (const [stem, epi] of [[w.slice(0, i), 0], [w.slice(0, i - 1), 1]]) {
      const t = epi ? w.slice(i - 1) : tail
      if (epi && !/^[аэоөиу]/.test(t)) continue
      if (epi && t[0] !== 'и' && cyrFrontW(stem + 'х') !== 'эөү'.includes(t[0]) && /[аэоөуү]/.test(stem)) continue
      if (epi && stem.length < 2 && !(VERB.get(stem)?.v === t[0])) continue
      const tt = epi ? t.slice(1) : t
      if (!VERB_END.some(([re]) => re.test(tt))) continue
      // амьдар-даг → амьдр(ах): кирилл үндсэнд гийгүүлэгчийн хооронд орсон эгшгийг хасна
      const v = verbStem(stem) ?? (/[аэоөи][рлнс]$/.test(stem) && !epi ? verbStem(stem.replace(/[аэоөи]([рлнс])$/, '$1')) : null)
      if (!v) continue
      // гарга-ад (гар-гаад биш): г-тэй хувилбар зөвхөн урт эгшиг, хос эгшгийн ард
      if (/^г[аэоө]{2}/.test(tt) && !/([аэоөуү])\1$|й$|[еёяюи][аэоөуү]?$/.test(stem)) continue
      // барсан → барах, барьсан → барих
      const alt = VALT.get(stem)
      const vv = alt?.length > 1 && !/[жчшй]$/.test(stem) && CONS.test(stem.at(-1)) ? alt.find((x) => (epi ? t : tt)[0] === 'и' ? x.v === 'и' : x.v !== 'и') ?? v : v
      for (const [re, kind] of VERB_END) if (re.test(tt)) push(verbSuffix(vv.s, kind), stem, kind, epi * 0.3 + (v.derived ? 0.5 : 0) + (kind === 'n' ? 0.7 : 0))
    }
  }
  // Үйлдэгч нэр: шүү-гч (ᠰᠢᠭᠦᠭᠴᠢ), хамгаал-а-гч, сур-а-гч
  const ag = w.match(/^(.{2,}?)([аэоөи]?)гч$/)
  if (ag) {
    const v = verbStem(ag[1]) ?? (ag[2] ? verbStem(ag[1] + ag[2]) : null)
    if (v) push(v.s + (isV(lastOf(v.s)) ? '' : front(v.s) ? 'ᠦ' : 'ᠤ') + 'ᠭᠴᠢ', ag[1], 'agent', v.derived ? 0.5 : 0)
  }
  cands.sort((a, b) => b.score - a.score)
  return cands
}

// Тольд ч, дүрмээр ч олдохгүй үгийг үсэг үсгээр нь таамаглана (сул)
const LET = { а: 'ᠠ', э: 'ᠡ', и: 'ᠢ', о: 'ᠣ', у: 'ᠤ', ө: 'ᠥ', ү: 'ᠦ', н: 'ᠨ', б: 'ᠪ', п: 'ᠫ', х: 'ᠬ', г: 'ᠭ', м: 'ᠮ', л: 'ᠯ', с: 'ᠰ', ш: 'ᠱ', т: 'ᠲ', д: 'ᠳ', ч: 'ᠴ', ж: 'ᠵ', й: 'ᠢ', р: 'ᠷ', в: 'ᠪ', ц: 'ᠴ', з: 'ᠵ', ф: 'ᠹ', к: 'ᠻ', ы: 'ᠢ', ь: 'ᠢ', ъ: '', я: 'ᠶᠠ', е: 'ᠶᠡ', ё: 'ᠶᠣ', ю: 'ᠶᠤ', щ: 'ᠱ' }
const cyrFrontW = (w) => /[эөү]/.test(w) || !/[аоуяёю]/.test(w)
function spellOut(w) {
  const loan = /[фкщ]|^[вп]|ци$|[а-я]изм$|[бвгджзйклмнпрстфхцчшщ]е/.test(w)
  const f = loan && /о/.test(w) && !/[өү]/.test(w) ? false : cyrFrontW(w)
  // Хуучин бичгийн уртын тэмдэглэгээ: аа → ᠠᠭᠠ (улаан → ᠤᠯᠠᠭᠠᠨ), эхний үеийнхээс бусад
  let s = w.replace(/(?<=[аэоөуүи][^аэоөуүи]+)(аа|ээ|оо|өө|уу|үү)/g, (x) => ({ аа: 'аГа', ээ: 'эГэ', оо: 'оГо', өө: 'өГэ', уу: 'уГу', үү: 'үГү' })[x])
  s = s.replace(/([аэоөуүи])\1/g, '$1').replace(/ий/g, 'и').replace(/ы/g, 'и').replace(/ь$/, '').replace(/Г/g, 'г')
  s = s.replace(/нг(?=[аэиоөуү])/g, 'ᠩᠭ').replace(/нг(?=[^аэиоөуүяеёю]|$)/g, 'ᠩ')
  // Гийгүүлэгчийн ард "е" нь зөвхөн гадаад үгэнд (менежер → ᠮᠧᠨᠧᠵᠧᠷ), үгийн эхний "в" мөн адил; ши, төгсгөлийн ш → ᠰᠢ
  s = s.replace(/(?<=[бвгджзйклмнпрстфхцчшщ])е/g, 'ᠧ').replace(/^в/, 'ᠸ').replace(/ш(?=и)/g, 'ᠰ')
  let out = ''
  for (const ch of s) out += ch === 'ю' && f ? 'ᠶᠦ' : loan && ch === 'з' ? 'ᠽ' : loan && ch === 'ц' ? 'ᠼ' : LET[ch] ?? ch
  return out
}

// Тольд байхгүй үгийн бичлэгийг хамгийн төстэй бичигддэг толины үгсээс таамаглана (амьдралтай ~ амьдрах, сэтгэгдэл ~ сэтгэл):
// үсэг бүрийн бичлэгийг хоёр талын үсэг нь хамгийн урт таарсан үгсийн саналаар сонгоно
const LONG = { аа: '1', ээ: '2', оо: '3', өө: '4', уу: '5', үү: '6', ий: '7' }
const units = (c) => c.replace(/аа|ээ|оо|өө|уу|үү|ий/g, (x) => LONG[x])
const trainPairs = () => {
  const out = []
  for (const [c, ms] of C2M) {
    if (c.length < 2 || c.length > 30 || !ms[0] || /[^а-яөүё]/.test(c)) continue
    const x = bare(harmonize(ms[0]))
    if (!/[\u202F ]/.test(x)) out.push([units(c), x])
  }
  return out
}
let SIM = null, simJob = null
// Индексийг хэсэг хэсгээр бүтээнэ: сервер ажиллаж эхлээд завсраараа warmUp(1)-ийг дуудна, эс бөгөөс анхны хэрэгцээнд бүгдийг
function warmUp(steps = 1) {
  while (!SIM && steps-- > 0) {
    const x = (simJob ??= buildSimilar()).next()
    if (x.done) { SIM = x.value; simJob = null }
  }
  return SIM
}
function* buildSimilar() {
  const T = {}
  for (const l of ALIGN.split('\n')) { const [k, p] = l.split(' '); (T[k[0]] ??= []).push([k.slice(1), -p / 10]) }
  const X = [], RP = [], RID = new Map(), RX = new Map()
  const W = [], KEY = [], KID = new Map(), KEYS = [], IX = new Map()
  const add = (k, v) => { const a = IX.get(k); a ? a.push(v) : IX.set(k, [v]) }
  let done = 0
  for (const [c, x] of trainPairs()) {
    if (++done % 200 === 0) yield
    let D = new Map([[0, [0, null]]])
    for (const ch of c) {
      const E = new Map()
      for (const [j, d] of D) for (const [o, p] of T[ch] ?? []) {
        if (!x.startsWith(o, j)) continue
        const q = d[0] + p - (ch < 'а' ? 0 : Math.max(0, o.length - 1) * 0.5), e = E.get(j + o.length)
        if (!e || e[0] < q) E.set(j + o.length, [q, d, o])
      }
      D = E
    }
    let r = D.get(x.length)
    if (!r) continue
    const os = []
    for (; r[1]; r = r[1]) os.unshift(r[2])
    const s = '^' + c + '$', w = W.length
    let pre = ''
    W.push(s)
    X.push('^' + x + '$')
    // Буцаах чиглэл: бичигддэггүй кирилл үсгийг өмнөх хэсэгт нь нийлүүлнэ
    const P = []
    os.forEach((o, i) => { if (o || !P.length) P.push([o, c[i]]); else P.at(-1)[1] += c[i] })
    if (!P[0][0] && P[1]) { P[1][1] = P[0][1] + P[1][1]; P.shift() }
    let at = 1
    for (const [o, t] of P) {
      const k = o + '|' + t, z = '^' + x + '$'
      if (!RID.has(k)) { RID.set(k, RP.length); RP.push([o, t]) }
      const v = [w * 32 + at, RID.get(k)], n = at + o.length
      if (at < 32) for (const q of ['=' + z.slice(at - 1, n + 1), '-' + z.slice(at - 1, n), '+' + z.slice(at, n + 1)]) { const a = RX.get(q); a ? a.push(...v) : RX.set(q, v.slice()) }
      at = n
    }
    // үсгийн бичлэг + өмнөх 3 тэмдэгт → дугаар (хурдан нийлбэрлэхэд)
    KEY.push(Uint16Array.from([0, ...os.map((o) => {
      const h = pre.slice(-3), k = o + '|' + h
      pre += o
      if (!KID.has(k)) { KID.set(k, KEYS.length); KEYS.push([o, h]) }
      return KID.get(k)
    })]))
    for (let i = 1; i < s.length - 1; i++) {
      const v = w * 32 + i
      add(s.slice(i - 1, i + 2), v); add('<' + s.slice(i - 1, i + 1), v); add('>' + s.slice(i, i + 2), v)
    }
  }
  return { X, RP, RX, W, KEY, KEYS, IX, SUM: new Float64Array(KEYS.length) }
}
const EXP = Array.from({ length: 7 }, (_, l) => Array.from({ length: 7 }, (_, r) => Math.exp(2.5 * l + 3 * r)))
const EXP1 = [1, Math.E, Math.exp(2), Math.exp(3)]
function similar(word) {
  const { W, KEY, KEYS, IX, SUM } = warmUp(Infinity)
  const c = '^' + units(word) + '$'
  let beam = [['', 0]]
  for (let i = 1; i < c.length - 1; i++) {
    let L = IX.get(c.slice(i - 1, i + 2)) ?? []
    if (L.length < 5) L = [...new Set([...L, ...(IX.get('<' + c.slice(i - 1, i + 1)) ?? []), ...(IX.get('>' + c.slice(i, i + 2)) ?? [])])]
    if (!L.length) return null
    const used = []
    for (let n = 0; n < L.length; n++) {
      const p = L[n]
      const w = p >> 5, j = p & 31, d = W[w]
      let l = 0, r = 0
      while (l < 6 && i - l > 0 && j - l > 0 && c.charCodeAt(i - l - 1) === d.charCodeAt(j - l - 1)) l++
      while (r < 6 && i + r + 1 < c.length && c.charCodeAt(i + r + 1) === d.charCodeAt(j + r + 1)) r++
      const k = KEY[w][j]
      if (!SUM[k]) used.push(k)
      SUM[k] += EXP[l][r]
    }
    const C = used.map((k) => { const x = SUM[k]; SUM[k] = 0; return [KEYS[k][0], x, KEYS[k][1]] }), nb = new Map()
    for (const [s, q] of beam) {
      const V = new Map()
      let T = 0
      for (const [o, x, h] of C) {
        let k = 0
        while (k < 3 && k < h.length && k < s.length && h.charCodeAt(h.length - 1 - k) === s.charCodeAt(s.length - 1 - k)) k++
        const y = x * EXP1[k]
        T += y
        V.set(o, (V.get(o) ?? 0) + y)
      }
      for (const [o, y] of V) { const z = q + Math.log(y / T); if (!(nb.get(s + o) >= z)) nb.set(s + o, z) }
    }
    beam = [...nb].sort((a, b) => b[1] - a[1]).slice(0, 4)
  }
  // Дунд нь салангид ᠠ/ᠡ байхгүй, төгсгөлийн нг → ᠩ
  // Монгол үгэнд байдаггүй эгшгийн дараалал гарвал (ᠬᠣᠬᠢᠷᠠᠤᠭᠠᠬᠤ) дараагийн хувилбарыг авна
  beam = beam.filter(([m]) => !/[ᠠᠡᠣᠤᠥᠦ][ᠠᠡ]|[ᠠᠡ][ᠣᠥ]|[ᠠᠡ][ᠤᠦ]ᠭ|ᠢ[ᠠᠡᠣᠤᠥᠦ]/.test(m))
  if (!beam.length) return null
  return (/[лчжг][аэоө]н$/.test(word) ? beam[0][0].replace(/ᠩ$/, 'ᠨ') : /[^аэоөуүи]г[ао]$/.test(word) ? beam[0][0].replace(/ᠭᠠ$/, 'ᠭ᠎ᠠ') : /мж$/.test(word) ? beam[0][0].replace(/ᠵ[ᠤᠦ]?$/, 'ᠵᠢ') : beam[0][0]).replace(/\u180E(?=.{2})/g, '').replace(/[ᠨᠩ]ᠭ$/, /нг$/.test(word) ? 'ᠩ' : '$&')
}
// Монгол бичиг → кирилл мөн адил: хэсэг бүрийг хоёр талаараа хамгийн урт таарсан толины үгсийн саналаар
const RLONG = { 1: 'аа', 2: 'ээ', 3: 'оо', 4: 'өө', 5: 'уу', 6: 'үү', 7: 'ий' }
const simRevCache = new Map()
function similarRev(m) {
  if (simRevCache.has(m)) return simRevCache.get(m)
  const { X, RP, RX } = warmUp(Infinity), z = '^' + m + '$', E = z.length - 1
  const B = Array.from({ length: E + 1 }, () => [])
  B[1] = [['', 0]]
  for (let i = 1; i < E; i++) {
    if (!B[i].length) continue
    B[i] = B[i].sort((a, b) => b[1] - a[1]).slice(0, 8)
    const V = new Map()
    let T = 0
    for (let n = i + 1; n <= Math.min(E, i + 5); n++) {
      let L = RX.get('=' + z.slice(i - 1, n + 1)) ?? []
      if (L.length < 10) L = [...L, ...(RX.get('-' + z.slice(i - 1, n)) ?? []), ...(RX.get('+' + z.slice(i, n + 1)) ?? [])]
      for (let q = 0; q < L.length; q += 2) {
        const d = X[L[q] >> 5], j = L[q] & 31
        let l = 0, r = 0
        while (l < 6 && i - l > 0 && j - l > 0 && z.charCodeAt(i - l - 1) === d.charCodeAt(j - l - 1)) l++
        while (r < 6 && n + r <= E && z.charCodeAt(n + r) === d.charCodeAt(j + n - i + r)) r++
        const x = Math.exp(REVW[0] * l + REVW[1] * r + REVW[2] * (n - i))
        V.set(L[q + 1], (V.get(L[q + 1]) ?? 0) + x)
        T += x
      }
    }
    for (const [id, x] of V) if (x > T * 0.002) for (const [s, q] of B[i]) B[i + RP[id][0].length].push([s + RP[id][1], q + Math.log(x / T)])
  }
  const best = new Map()
  for (const [s, q] of B[E]) { const c = s.replace(/\d/g, (d) => RLONG[d]); if (!(best.get(c) >= q)) best.set(c, q) }
  const out = [...best].sort((a, b) => b[1] - a[1]).slice(0, REVW[4]).map(([c, q]) => [c, q + REVW[3] * cyrLM(c)]).sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 4)
  if (simRevCache.size > 5000) simRevCache.clear()
  simRevCache.set(m, out)
  return out
}
const REVW = [2, 2, 2, 0.6, 12]
// Кирилл үгийн үсгийн дараалал хэр байдаг вэ (шибэлз ✗)
let LM = null
function cyrLM(c) {
  if (!LM) {
    LM = new Map()
    for (const w of C2M.keys()) { const z = '^^' + w + '$'; for (let i = 2; i < z.length; i++) for (const k of [z.slice(i - 2, i + 1), z.slice(i - 2, i) + '*', z.slice(i - 1, i + 1) + '-', z[i - 1] + '-*']) LM.set(k, (LM.get(k) ?? 0) + 1) }
  }
  const z = '^^' + c + '$', g = (k) => LM.get(k) ?? 0
  let q = 0
  for (let i = 2; i < z.length; i++) {
    const p2 = (g(z.slice(i - 1, i + 1) + '-') + 0.05) / (g(z[i - 1] + '-*') + 2)
    q += Math.log((g(z.slice(i - 2, i + 1)) + 5 * p2) / (g(z.slice(i - 2, i) + '*') + 5))
  }
  return q
}
// Үндэс нь толинд байгаа үүсмэл үг: улаан-хан, санваар-тан, сэтгүүл-ч, арванхоёр-дугаар
const DERIVED_N = [[/(тан|тэн|тон|төн)$/, 'ᠲᠠᠨ', 'ᠲᠡᠨ'], [/(хан|хэн|хон|хөн)$/, 'ᠬᠠᠨ', 'ᠬᠡᠨ'], [/чин$/, 'ᠴᠢᠨ', 'ᠴᠢᠨ'], [/ч$/, 'ᠴᠢ', 'ᠴᠢ'], [/т$/, 'ᠲᠤ', 'ᠲᠦ'], [/(лаг|лог)$/, 'ᠯᠢᠭ', 'ᠯᠢᠭ'], [/чид$/, 'ᠴᠢᠳ', 'ᠴᠢᠳ'],
  [/(дугаар|дүгээр)$/, 'ᠳᠤᠭᠠᠷ', 'ᠳᠦᠭᠡᠷ'], [/(чууд|чүүд)$/, 'ᠴᠤᠳ', 'ᠴᠦᠳ']]
// Хоёр үгийн нийлэмж, хүний нэр: төв-төмөр, цэцэн-цэнгэл, улс-төр
function compound(w) {
  let best = null, bs = 0
  const min = isName ? 3 : 4 // энгийн үгэнд богино хэсэг санамсаргүй таардаг
  for (let i = min; i <= w.length - min; i++) {
    const a = w.slice(0, i), b = w.slice(i), x = C2M.get(a)?.[0], y = C2M.get(b)?.[0], s = Math.min(FQ.get(a) ?? 0, FQ.get(b) ?? 0)
    if (x && y && s >= 20 && s > bs && !/[\u202F ]/.test(x + y)) { best = x.replace(/\u180E/g, '') + y; bs = s }
  }
  return best
}
function derive(w) {
  for (const [re, a, e] of DERIVED_N) {
    const m = w.match(re)
    if (!m || m.index < 3) continue
    const st = w.slice(0, m.index), b = C2M.get(st)?.[0] ?? compound(st)
    if (b && !/[\u202F ]/.test(b)) return b.replace(/\u180E/g, '') + (front(b) ? e : a)
  }
  return null
}

const FOREIGN = /[фкщ]|^[впр]|^[бгдзмнпст][рлнмтв]|[бвгджзйклмнпрстфхцчшщ]е|пп|рр|ау|ао|оа|иа|ио|уа|ци$|.изм$/
let isName = false // гадаад байж болох нэрийг үсэгчлэн галиглана (Чарльз, Отто)
const guess = (w) => derive(w) || (/.{3}(ууд|үүд)$/.test(w) && nounSuffix(guess(w.slice(0, -3)), 'pl')) || compound(w) || (!isName && w.length > 2 && !FOREIGN.test(w) && similar(w)) || spellOut(w)

const WORD = /[А-ЯЁӨҮа-яёөү]+/g
const PUNCT = { ',': '᠂', '.': '᠃', ':': '᠄', ';': '᠄' }

// Эх өгөгдөлд ᠤ/ᠦ, ᠣ/ᠥ хольсон нь бий (дунд байрлалд адилхан харагдана): эр/эм үгийн зохицлоор засна
const harmonize = (m) => m.split(/([\u202F ])/).map((seg) => {
  seg = seg.replace(/\u180E(?=[\u1820-\u1842][\u180B-\u180F]*[\u1820-\u1842])/g, '') // салангид ᠠ/ᠡ зөвхөн үгийн төгсгөлд
  const b = bare(seg)
  // санхүү, Ганхүү: «хүү» эр үгийн дотор ч эмээрээ
  const h = seg.search(/ᠬᠦᠦ/)
  if (h > 0 && /ᠠ|ᠣ|ᠤ/.test(b)) return harmonize(seg.slice(0, h)) + seg.slice(h)
  if (/ᠠ/.test(b) && !/[ᠡᠧ]/.test(b)) return seg.replace(/(?<=[^\u202F ][^]*)ᠦ/g, 'ᠤ').replace(/(?<=[^\u202F ][^]*)ᠥ/g, 'ᠣ')
  if (/ᠡ/.test(b) && !/ᠠ/.test(b)) return seg.replace(/(?<=[\u1820-\u1842][^]*[\u1820-\u1842][^]*)ᠤ/g, 'ᠦ').replace(/(?<=[\u1820-\u1842][^]*[\u1820-\u1842][^]*)ᠣ/g, 'ᠥ')
  return seg
}).join('')

// Үндэс тольд алга ч нөхцөл нь танигдвал: үндсийг таамаглаад нөхцлийг дүрмээр залгана
const CONS_M = /[ᠨ-ᡂ]$/
const lastVowel = (w) => (w.match(/[аоөүуэ](?=[^аоөүуэ]*$)/) ?? ['э'])[0].replace('у', 'а').replace('ү', 'э')
function guessMorph(w) {
  const der = derive(w)
  if (der) return der
  // мутацийн, гравитацид: -ци-гээр төгссөн харь үг
  const ci = w.match(/^(.{2,}ци)(йн|йг|д|йд|тай|тэй|той|гаас|гээс|йгаас|йгаар|гаар|гээр)$/)
  if (ci) return nounSuffix(C2M.get(ci[1])?.[0] ?? guess(ci[1]), { н: 'gen', г: 'acc', д: 'dat', й: 'com', с: 'abl', р: 'ins' }[ci[2].at(-1)], 0)
  const ord = w.match(/^(.{3,})(дугаар|дүгээр)$/)
  if (ord) return guess(ord[1]) + (ord[2] === 'дугаар' ? 'ᠳᠤᠭᠠᠷ' : 'ᠳᠦᠭᠡᠷ')
  // салшгүй → ᠰᠠᠯᠤᠰᠢ ᠦᠭᠡᠢ, баймааргүй → ᠪᠠᠢᠮᠠᠷ ᠦᠭᠡᠢ
  const nm = w.match(/^(.{2,}?)(ш|м[аэоө]{2}р)гүй$/)
  if (nm && !C2M.has(nm[1] + nm[2])) {
    const vs = verbStem(nm[1]) ?? verbStem(nm[1].replace(/[аэоөи]$/, '')), f = vs ? front(vs.s) : !/[аоуяёю]/.test(w.slice(0, -3))
    const s = vs?.s ?? guess(nm[1] + (/[аэоөуүи]$/.test(nm[1]) ? '' : lastVowel(nm[1])) + 'х').replace(/ᠬ[ᠤᠦ]?$/, '')
    return harmonize(s + (nm[2] === 'ш' ? (CONS_M.test(s) ? (f ? 'ᠦ' : 'ᠤ') : '') + 'ᠰᠢ' : f ? 'ᠮᠡᠷ' : 'ᠮᠠᠷ')) + ' ᠦᠭᠡᠢ'
  }
  if (/.{2}гүй$/.test(w)) { const b = w.slice(0, -3); return harmonize(C2M.get(b)?.[0] ?? analyze(b).find((c) => !/racc|refl/.test(c.kind))?.m ?? guess(b)) + ' ᠦᠭᠡᠢ' }
  if (/.[аэоөуүиглхмнбдт]ч$/.test(w)) return guess(w.slice(0, -1)) + 'ᠴᠢ' // найрагч, нийтлэлч
  for (const [re, kind, min] of [[/(сан|сэн|сон|сөн)$/, 'san', 2], [/(даг|дэг|дог|дөг)$/, 'dag', 2], [/(аад|ээд|оод|өөд)$/, 'aad', 2], [/(гаад|гээд|гоод|гөөд)$/, 'aad', 2],
    [/(лаа|лээ|лоо|лөө)$/, 'laa', 2], [/(хгүй)$/, 'hgui', 2], [/[аэоөи]?х$/, 'h', 2], [/ж$/, 'jv', 3], [/ч$/, 'jv', 3], [/(?<=[лрдтгсшчжхв])(на|нэ|но|нө)$/, 'na', 3]]) {
    const m = w.match(re)
    if (!m || m.index < min) continue
    let st = w.slice(0, m.index).replace(/ь$/, 'и')
    if (kind === 'jv' && /([аэоөуү])\1$|[мн]$/.test(st)) continue // ээж, ааж нэр үг байх магадлалтай
    if (CONS.test(st.at(-1)) && CONS.test(st.at(-2))) st += /[жчш]$/.test(st) ? 'и' : cyrFrontW(st) ? 'э' : 'а'
    let r = verbSuffix(guess(st), kind)
    if (kind === 'jv' && /ч$/.test(w)) r = r.replace(/ᠵ([ᠤᠦ])$/, 'ᠴ$1')
    return r
  }
  // тайланг: -н-ээр төгссөн урт үгэнд засагдах
  if (/.{2}[лр][аэоө]нг$/.test(w)) { const n = w.slice(0, -1); return nounSuffix(C2M.get(n)?.[0] ?? guess(n), 'acc', 0) }
  if (/.{2}(аа|ээ|оо|өө|уу|үү)г$/.test(w)) return nounSuffix(guess(w.slice(0, -1)), 'acc', 0) // дархлааг
  // москвагийн, экологийн, норвегийн: үндэс нь эгшгээр төгссөн харь үг
  const ln = w.match(/^(.{2,}?)(г?)(ийн|ийг)$/), lk = ln && (ln[3] === 'ийн' ? 'gen' : 'acc')
  if (ln && ln[2] && C2M.has(ln[1]) && isV(lastOf(C2M.get(ln[1])[0]))) return nounSuffix(C2M.get(ln[1])[0], lk, 0)
  if (ln && (C2M.has(ln[1] + ln[2] + 'и') || /ло$/.test(ln[1]) && ln[2])) { const c = ln[1] + ln[2] + 'и'; return nounSuffix(C2M.get(c)?.[0] ?? guess(c), lk, 0) }
  for (const [end, kind] of [['ийн', 'gen'], ['ын', 'gen'], ['ийг', 'acc'], ['ыг', 'acc'], ['аас', 'abl'], ['ээс', 'abl'], ['оос', 'abl'], ['өөс', 'abl'],
    ['аар', 'ins'], ['ээр', 'ins'], ['оор', 'ins'], ['өөр', 'ins'], ['тай', 'com'], ['тэй', 'com'], ['той', 'com'], ['ууд', 'pl'], ['үүд', 'pl'], ['нд', 'dat']]) {
    // киногоор, жүдогийн: эгшгээр төгссөн харь үгэнд г жийрэглэнэ
    const gl = w.endsWith('г' + end) && w.slice(0, -end.length - 1)
    if (gl && gl.length > 2 && /[^аэоөуүи][аоуэи]$/.test(gl) && (C2M.has(gl) || /[ои]$/.test(gl))) return nounSuffix(C2M.get(gl)?.[0] ?? guess(gl), kind, 0)
    if (w.endsWith(end) && w.length - end.length >= 3) return nounSuffix(guess(w.slice(0, -end.length)), kind, kind === 'dat')
  }
  // тунах-ад, хурцдах-ад, автоматжуулалт-ад
  let e = w.match(/^(.{2,}(?:[аэоөи]х|[лрн]т|[^аэоөуүи]с))(ад|эд|од|өд)$/)
  if (e) return nounSuffix(C2M.get(e[1])?.[0] ?? guessMorph(e[1]), 'dat', 0)
  e = w.match(/^(.{2,}[аэоөуүий]н)(ы|ий)$/)
  if (e) return nounSuffix(guess(e[1]), 'gen', 0)
  if ((e = w.match(/^(.{3,}[^аэоөуүиыйяеёюь])(ны|ний)$/) ?? w.match(/^(.{2,}(?:аа|ээ|оо|өө|уу|үү|ё|я|ь))(ны|ний)$/))) return nounSuffix(guess(e[1]), 'gen', CONS.test(e[1].at(-1)))
  if ((e = w.match(/^(.{4,})(даа|дээ|доо|дөө)$/))) return reflSuffix(nounSuffix(guess(e[1]), 'dat', 0), 'dat')
  return guess(w)
}
// Тоо, товчилсон үгийн ард зураасаар залгасан нөхцөл: 2019-ийн, COVID-19-өөс
const SUF_ALONE = { гийн: 'ᠶᠢᠨ', ын: 'ᠤ', ийн: 'ᠦ', ны: 'ᠤ', ний: 'ᠦ', н: 'ᠤ', д: 'ᠳᠤ', т: 'ᠲᠤ', нд: 'ᠳᠤ', ад: 'ᠳᠤ', эд: 'ᠳᠦ', од: 'ᠳᠤ', өд: 'ᠳᠦ',
  аас: 'ᠠᠴᠠ', ээс: 'ᠡᠴᠡ', оос: 'ᠠᠴᠠ', өөс: 'ᠡᠴᠡ', наас: 'ᠠᠴᠠ', нээс: 'ᠡᠴᠡ', аар: 'ᠢᠶᠠᠷ', ээр: 'ᠢᠶᠡᠷ', оор: 'ᠢᠶᠠᠷ', өөр: 'ᠢᠶᠡᠷ',
  тай: 'ᠲᠠᠢ', тэй: 'ᠲᠡᠢ', той: 'ᠲᠠᠢ', г: 'ᠢ', ыг: 'ᠢ', ийг: 'ᠢ', ныг: 'ᠢ', нийг: 'ᠢ', ч: 'ᠴᠦ' }

function convertWord(raw, prevFront) {
  const w = raw.toLowerCase()
  if (raw.length >= 2 && raw.length <= 5 && raw === raw.toUpperCase() && /[А-ЯЁӨҮ]{2}/.test(raw)) return { to: raw, source: 'abbr', alternatives: [] }
  if (/^(ЮНЕСКО|ЮНИСЕФ|ИНТЕРПОЛ|БНАСАУ|ЭХЭМҮТ|МОНЦАМЭ|МҮОНРТ|ЗСБНХУ|ХБНСЮУ)$/.test(raw)) return { to: raw, source: 'abbr', alternatives: [] }
  if (/^([кМГТ]?(Вт|ВА?)|кг|км|см|мм|МВтц|кВтц)$/.test(raw) && raw !== 'В') return { to: raw, source: 'abbr', alternatives: [] } // хэмжих нэгж
  const jn = w.match(/^(.+[аоу]й)н([ао])\2с$/) // нохойноос = нохойгоос
  if (jn && C2M.has(jn[1]) && !C2M.has(w) && !(C2M.has(jn[1] + 'н') && !C2M.get(jn[1] + 'н')[0].includes(NN))) return convertWord(raw.slice(0, jn[1].length) + 'г' + jn[2] + jn[2] + 'с', prevFront)
  const nn = w.match(/^(арван|хорин|гучин)(.{2,}(?:дугаар|дүгээр).*)$/) // арваннэгдүгээр
  if (nn) { const a = convertWord(nn[1], prevFront), b = convertWord(nn[2], prevFront); return { to: a.to + b.to, source: 'rule', alternatives: [] } }
  if (w === 'ч' || w === 'л') {
    const f = prevFront ?? true
    return { to: w === 'ч' ? (f ? 'ᠴᠦ' : 'ᠴᠤ') : (f ? 'ᠯᠡ' : 'ᠯᠠ'), source: 'dict', alternatives: [] }
  }
  const ms = C2M.get(w)
  if (ms) return { to: harmonize(ms[0]), source: 'dict', alternatives: ms.slice(1) }
  if (/.{2}йны$/.test(w) && C2M.has(w.slice(0, -2)) && !(C2M.has(w.slice(0, -1)) && !C2M.get(w.slice(0, -1))[0].includes(NN))) return convertWord(raw.slice(0, -1), prevFront) // нохойны = нохойн
  // зөвшөөрөлгүйгээр → … ᠦᠭᠡᠢ ᠪᠡᠷ
  const gm = w.match(/^(.{2,}гүй)(гээр|гээс|г|н|д|тэй)$/)
  if (gm) {
    const b = convertWord(gm[1], prevFront)
    if (/ᠦᠭᠡᠢ$/.test(b.to)) return { ...b, to: b.to.replace(NN + 'ᠦᠭᠡᠢ', ' ᠦᠭᠡᠢ') + NN + { гээр: 'ᠪᠡᠷ', гээс: 'ᠡᠴᠡ', г: 'ᠶᠢ', н: 'ᠶᠢᠨ', д: 'ᠳᠦ', тэй: 'ᠲᠡᠢ' }[gm[2]], alternatives: [] }
  }
  // тусламжтайгаар → … ᠲᠠᠢ ᠪᠠᠷ
  const tm = w.match(/^(.{2,}т[аэо]й)г(аар|ээр|оор)$/)
  if (tm) {
    const b = convertWord(tm[1], prevFront)
    if (b.source !== 'guess' && /ᠲ[ᠠᠡ]ᠢ$/.test(b.to)) return { ...b, to: b.to + NN + (/ᠲᠡᠢ$/.test(b.to) ? 'ᠪᠡᠷ' : 'ᠪᠠᠷ'), alternatives: [] }
  }
  // нийгэмлэгийн-хэн, хөдөөний-хөн: харьяалах + ᠬᠢᠨ (манайхан ᠮᠠᠨ ᠤ ᠬᠢᠨ)
  const hm = w.match(/^(.{2,}(?:ын|ийн|ны|ний))х(?:[аэоө]н(?=$|д|т)|н(?=[ыиаэоө]))(д|ы|ий|ыг|ийг|тай|той|тэй|аас|ээс|оос|өөс|аар|ээр|оор|өөр)?$/)
  if (hm) {
    const b = convertWord(hm[1], prevFront)
    if (new RegExp(NN + '(ᠶᠢᠨ|[ᠤᠦ]ᠨ?)$').test(b.to)) return { ...b, source: b.source === 'dict' ? 'rule' : b.source, alternatives: [],
      to: b.to + NN + 'ᠬᠢᠨ' + (hm[2] ? NN + { д: front(b.to) ? 'ᠳᠦ' : 'ᠳᠤ', ы: 'ᠤ', ий: 'ᠦ', ыг: 'ᠢ', ийг: 'ᠢ', тай: 'ᠲᠠᠢ', той: 'ᠲᠠᠢ', тэй: 'ᠲᠡᠢ', аас: 'ᠠᠴᠠ', оос: 'ᠠᠴᠠ', ээс: 'ᠡᠴᠡ', өөс: 'ᠡᠴᠡ', аар: 'ᠢᠶᠠᠷ', оор: 'ᠢᠶᠠᠷ', ээр: 'ᠢᠶᠡᠷ', өөр: 'ᠢᠶᠡᠷ' }[hm[2]] : '') }
  }
  // монголынх, багшийнхаас: харьяалах + ᠬᠢ (танайх ᠲᠠᠨ ᠤ ᠬᠢ)
  const xm = w.match(/^(.{2,}(?:ын|ийн|ны|ний))х([аэоө]д|ыг|ийг|тай|той|тэй|аас|ээс|оос|өөс|аар|ээр|оор|өөр)?$/)
  if (xm) {
    const b = convertWord(xm[1], prevFront), f = front(b.to)
    if (new RegExp(NN + '(ᠶᠢᠨ|[ᠤᠦ]ᠨ?)$').test(b.to)) return { ...b, source: b.source === 'dict' ? 'rule' : b.source, alternatives: [],
      to: b.to + NN + 'ᠬᠢ' + (xm[2] ? NN + { д: f ? 'ᠳᠦ' : 'ᠳᠤ', г: 'ᠶᠢ', й: f ? 'ᠲᠡᠢ' : 'ᠲᠠᠢ', с: f ? 'ᠡᠴᠡ' : 'ᠠᠴᠠ', р: f ? 'ᠪᠡᠷ' : 'ᠪᠠᠷ' }[xm[2].at(-1)] : '') }
  }
  // хаагчдын → хаагчид + ын: гээгдсэн и-г сэргээнэ
  const cs = analyze(/чд(?=[аэоөуүыи])/.test(w) ? w.replace(/чд(?=[аэоөуүыи])/, 'чид') : w)
  if (cs.length) return { to: harmonize(tailFix(w, infFix(w, cs[0].m))), source: 'rule', stem: cs[0].stem, alternatives: [...new Set(cs.slice(1, 4).map((c) => c.m))].filter((m) => m !== cs[0].m) }
  return { to: harmonize(tailFix(w, infFix(w, guessMorph(w.replace(/чд(?=[аэоөуүыи])/, 'чид'))))), source: 'guess', alternatives: [] }
}

// Ижил бичлэгтэй кирилл үгийг өмнөх үгээр нь ялгана: Дорж нар ᠨᠠᠷ / нар мандлаа ᠨᠠᠷᠠ; энэ хүнд ᠬᠦᠮᠦᠨ ᠳᠦ / хүнд өвчин ᠬᠦᠨᠳᠦ
const PERSON = /^(та|тэд|эд|манай|бид|багш|эмч|ах|эгч|дүү|аав|ээж|эцэг|эх|өвөө|эмээ|найз|нөхөр|гишүүн|дарга|сайд|лам|хаан|ноён|хатан|авга|нагац|хүү|охин|баатар|гуай|захирал|ерөнхийлөгч)$|.{3}(ч|гч)$/
const HUMAN = /^(энэ|тэр|нэг|олон|ямар|хэн|хэдэн|хоёр|гурван|зарим|бусад|өөр|тийм|ийм|хөгшин|залуу|монгол|сайн|муу|ганц|эл|аль|бүх|мянган|зуун|эрүүл|ажилтай|завгүй)$|(сан|сэн|сон|сөн|даг|дэг|дог|дөг|тай|тэй|той|гүй)$/
const NAR = { нар: 'ᠨᠠᠷ', нарын: 'ᠨᠠᠷ~ᠤᠨ', нарт: 'ᠨᠠᠷ~ᠲᠤ', нарыг: 'ᠨᠠᠷ~ᠢ', нараас: 'ᠨᠠᠷ~ᠠᠴᠠ', нартай: 'ᠨᠠᠷ~ᠲᠠᠢ' }
function byContext(lw, prev, gap) {
  if (!prev || !/^\s+$/.test(gap)) return null
  const p = prev.toLowerCase()
  if (NAR[lw] && (PERSON.test(p) || (prev !== p && !/^(өнөөдөр|маргааш|өглөө|орой|энэ|тэр|улаан|шар)$/.test(p)))) return NAR[lw].replace('~', NN)
  if (lw === 'хүнд' && HUMAN.test(p)) return 'ᠬᠦᠮᠦᠨ' + NN + 'ᠳᠦ'
  return null
}

/**
 * Кирилл бичвэрийг монгол бичиг рүү хөрвүүлнэ.
 * @param {string} text
 * @param {{details?: boolean}} [opts] details: үг бүрийн эх сурвалж (dict | rule | guess | abbr), хувилбаруудыг буцаана
 */
export function toMongolScript(text, opts = {}) {
  text = String(text).replace(/\u00AD/g, '').replace(/([сС]уб|(?<![а-яөүё])[оО]б)ь(?=ект)/g, '$1ъ') // субьект → субъект
  const words = [], src = String(text), names = new Set()
  for (const mt of src.matchAll(WORD)) if (/^[А-ЯЁӨҮ]/.test(mt[0]) && (opts.isName?.(mt[0].toLowerCase()) || !/(^|[.!?…:\n«"“(-])\s*$/.test(src.slice(Math.max(0, mt.index - 8), mt.index)))) names.add(mt[0].toLowerCase())
  let out = '', last = 0, prevFront = null
  for (const mt of String(text).matchAll(WORD)) {
    const gap = text.slice(last, mt.index)
    const lw = mt[0].toLowerCase()
    if (/([0-9A-Za-z%)"”»']|[А-ЯЁӨҮ]{2}|Вт|кВ|кг|км)-$/.test(text.slice(0, mt.index)) && SUF_ALONE[lw]) {
      out += punct(gap.slice(0, -1)) + NN + SUF_ALONE[lw]
      words.push({ start: mt.index, end: mt.index + mt[0].length, word: mt[0], to: SUF_ALONE[lw], source: 'rule', alternatives: [] })
      last = mt.index + mt[0].length
      continue
    }
    out += punct(gap)
    isName = names.has(lw)
    const ctx = byContext(lw, words.at(-1)?.word, gap)
    // Хүний нэрийн эхний үсэг: Б.Болд
    const r = ctx ? { to: ctx, source: 'dict', alternatives: C2M.get(lw) ?? [] } : /^[А-ЯЁӨҮ]$/.test(mt[0]) && text[mt.index + 1] === '.' ? { to: guess(lw), source: 'abbr', alternatives: [] }
      // гэр лүү, газар луу → ᠤᠷᠤᠭᠤ (р-ийн ард биш "луу" нь амьтан)
      : lw === 'лүү' || (lw === 'луу' && /р\s+$/i.test(text.slice(0, mt.index))) ? { to: 'ᠤᠷᠤᠭᠤ', source: 'dict', alternatives: [] } : convertWord(mt[0], prevFront)
    prevFront = r.source === 'abbr' ? prevFront : front(r.to)
    words.push({ start: mt.index, end: mt.index + mt[0].length, word: mt[0], ...r })
    out += r.to
    last = mt.index + mt[0].length
  }
  isName = false
  out += punct(text.slice(last))
  return opts.details ? { text: out, words } : out
}
const punct = (s) => s === '-' ? ' ' : s.replace(/[,.:;](?!\d)/g, (c) => PUNCT[c])

// ───────── Монгол бичиг → кирилл ─────────
// Нэг монгол бичгийн хэлбэрт хэд хэдэн кирилл хэлбэр тохирно (газрын/газарын): бүгдийг үүсгээд
// opts.freq өгөгдсөн бол хамгийн их хэрэглэгддэгийг, үгүй бол дүрмийн эхний хувилбарыг сонгоно.
let M2C = null
// Бичлэгийн хувилбаруудыг нэгтгэнэ: FVS, MVS, нирүгү, ZWJ, эгшгийн ард ᠶᠢ/ᠢ (ᠪᠠᠶᠢᠨ᠎ᠠ = ᠪᠠᠢᠨ᠎ᠠ), ᠣ/ᠤ, ᠥ/ᠦ
const mkey = (m) => harmonize(bare(m).replace(/[\u180A\u200C\u200D]/g, '')).replace(/\u180E/g, '')
  .replace(/([ᠠᠡᠢᠣᠤᠥᠦᠧ])ᠶᠢ/g, '$1ᠢ').replace(/ᠣ/g, 'ᠤ').replace(/ᠥ/g, 'ᠦ').replace(/ᠧ/g, 'ᠡ')
  .replace(/\u202F(?=ᠨ[ᠤᠦ]ᠭ[ᠤᠦ]ᠳ(?![\u1820-\u1842]))/g, '') // олон тоог салгаж ч, залгаж ч бичдэг
// Дүрмээр буцаахад алдагддаг бодит үгс (scripts/build-mongol-rev.mjs): урагш хөрвүүлсэн бичлэгээр нь олно
// Бүгдийг нэг дор хөрвүүлэхэд удаан тул гийгүүлэгчийн араг ясаар нь бүлэглээд, хэрэгтэй бүлгийг л хөрвүүлнэ
const SKEL = {}
for (const g of ['тдᠲᠳ', 'чцᠴᠼ', 'жзᠵᠽ', 'сшщᠰᠱ', 'бвпᠪᠸᠫ', 'мᠮ', 'лᠯ', 'рᠷ', 'фᠹ']) for (const x of g) SKEL[x] = g[0]
const skel = (s) => { let o = ''; for (const x of s) o += SKEL[x] ?? ''; return o }
let REV = null
const revBucket = new Map()
function revWords(k) {
  if (!REV) {
    // «|»-ын өмнөх нь араг яс нь бичлэгтэйгээ зөрдөг үгс (ирснээс … ᠠᠴᠠ): үг=араг яс
    REV = new Map()
    const [odd, rest = ''] = REV_WORDS.split('|')
    for (const l of odd.split(' ')) if (l) { const [w, s] = l.split('='), a = REV.get(s); a ? a.push(w) : REV.set(s, [w]) }
    for (const w of rest.split(' ')) { const s = skel(w), a = REV.get(s); a ? a.push(w) : REV.set(s, [w]) }
  }
  const s = skel(k)
  let m = revBucket.get(s)
  if (!m) {
    revBucket.set(s, m = new Map())
    for (const w of REV.get(s) ?? []) { const x = w && mkey(convertWord(w, null).to); if (x) m.set(x, [...(m.get(x) ?? []), w]) }
  }
  return m.get(k)
}
function buildReverse() {
  M2C = new Map()
  for (const [c, ms] of C2M) for (const m of ms) {
    const k = mkey(m)
    if (!M2C.has(k)) M2C.set(k, [])
    M2C.get(k).push(c)
  }
  for (const v of M2C.values()) v.sort((a, b) => (FQ.get(b) ?? 0) - (FQ.get(a) ?? 0))
}
const VC = 'аэоөуүияеёю'
// Гадаад үгийн эгшиг зохицол тогтворгүй (километрийн, Америкаас): nounToCyr хоёуланг нь гаргаж, давтамжаар сонгоно
let loanFront = null
const isLoan = (c) => /[^аэоөуүияеёюйьъ]е/.test(c) && /[аоуяёю]/.test(c) && !/[эөү]/.test(c)
const cyrFront = (c) => /[эөү]/.test(c) || !/[аоуяёю]/.test(c) || (isLoan(c) && (loanFront ?? /е[^аоуяёю]*$/.test(c)))
const lastV = (c) => [...c].reverse().find((x) => 'аэоөуү'.includes(x)) ?? ''
const harm = (c, a, e, o, ö) => cyrFront(c) ? (lastV(c) === 'ө' ? ö : e) : (lastV(c) === 'о' ? o : a)
const cyrLV = (c) => /([аэоөуү])\1$|[аэоөуүи]й$/.test(c)
const cyrV = (c) => new RegExp(`[${VC}]$`).test(c)
// Эгшиг эхтэй нөхцлийн өмнө сүүлийн богино эгшиг гээгдэх: газар → газр-ын
function dropV(c) {
  if (c === 'гараг') return null
  const m = c.match(new RegExp(`^(.*[${VC}].*[^${VC}])([аэоөи])([^${VC}йь])$`))
  if (m && ((m[3] === 'х' && c.length > 4) || (m[2] === 'и' && !/[жчшг]$/.test(m[1])) || (m[2] !== 'и' && /[^аэиоөуүыйьяеёю][мнлргвб]$/.test(m[1])) || (m[2] !== 'и' && /[^аэиоөуүыйьяеёю]{3}$/.test(m[1])))) return null // эрсдэлээс, магтахыг, танхимаас, ирмэгүүд
  return m && m[1].at(-1) !== m[2] ? m[1] + m[3] : null
}
// Эгшиг эхтэй нөхцөл: [эгшгийн дараа гийн, богино эгшгийн дараа …, гийгүй хувилбар]
function vowelSuffix(c, back, frontS, gForm) {
  const ii = cyrFront(c) || /[жчшгкь]$/.test(c) ? frontS : back
  const out = []
  if (cyrLV(c) || (/^(ын|ыг)$/.test(back) && /и[аоэ]$/.test(c))) { if (gForm) out.push(...gForm(c)); return out }
  if (/ь$/.test(c)) { // сургууль → сургуулийн, сургуулиас
    const b = c.slice(0, -1), suf = /^(ын|ийн)$/.test(back) ? 'ийн' : /^(ыг|ийг)$/.test(back) ? 'ийг' : /^([аэоө])\1/.test(back) ? 'и' + back.slice(1) : back
    return [b + suf, b + 'и' + back]
  }
  if (/и$/.test(c)) return [c + 'й' + ii.slice(-1), c + ii.slice(1)]
  if (/[еяёю]$/.test(c)) return [c + frontS.replace(/^ы/, 'и'), c + ii]
  if (cyrV(c)) return [c.slice(0, -1) + ii, ...(/^(ын|ийн)$/.test(ii) ? [] : [c + ii.slice(-1)]), c + (gForm ? 'г' : '') + ii]
  const d = dropV(c)
  const keep = c + ii, drop = d && d + (cyrFront(c) || /[жчшгк]$/.test(d) ? frontS : back)
  return (/[оө]/.test(lastV(c)) && !/чи[дн]$/.test(c)) || !drop ? [keep, drop].filter(Boolean) : [drop, keep]
}
const caseToCyr = {
  gen: (c, n) => n ? [...(dropV(c) && /с[аэоө]н$/.test(c) ? [dropV(c) + (cyrFront(c) ? 'ий' : 'ы')] : []), c + (cyrFront(c) ? 'ий' : 'ы'), c + (cyrFront(c) ? 'ний' : 'ны'), ...(dropV(c) ? [dropV(c) + (cyrFront(c) ? 'ий' : 'ы')] : [])]
    : /й$/.test(c) ? [c + 'н'] : vowelSuffix(c, 'ын', 'ийн', (x) => x.length <= 4 ? [x + 'гийн', x + (cyrFront(x) ? 'ний' : 'ны'), x + 'н'] : [x + (cyrFront(x) ? 'ний' : 'ны'), x + 'гийн', x + 'н']),
  acc: (c) => vowelSuffix(c, 'ыг', 'ийг', (x) => [x + 'г']),
  dat: (c) => cyrLV(c) ? [c + 'д', c + 'нд'] : cyrV(c) ? [c + 'д', c.slice(0, -1) + harm(c, 'ад', 'эд', 'од', 'өд'), c + 'нд']
    : /[гврб]$/.test(c) ? [c + 'т', c + 'д', c + harm(c, 'ад', 'эд', 'од', 'өд')] : /[жчш]$/.test(c) ? [c + 'ид', c + 'д', c + harm(c, 'ад', 'эд', 'од', 'өд')]
    : /чид$/.test(c) ? [c.slice(0, -2) + 'д' + harm(c, 'ад', 'эд', 'од', 'өд')] : /[дтзцхс]$/.test(c) ? [c + harm(c, 'ад', 'эд', 'од', 'өд'), c + 'т'] : [c + 'д', c + harm(c, 'ад', 'эд', 'од', 'өд')],
  abl: (c) => cyrLV(c) ? [c + harm(c, 'гаас', 'гээс', 'гоос', 'гөөс')] : vowelSuffix(c, harm(c, 'аас', 'ээс', 'оос', 'өөс'), harm(c, 'аас', 'ээс', 'оос', 'өөс')),
  ins: (c) => cyrLV(c) ? [c + harm(c, 'гаар', 'гээр', 'гоор', 'гөөр')] : vowelSuffix(c, harm(c, 'аар', 'ээр', 'оор', 'өөр'), harm(c, 'аар', 'ээр', 'оор', 'өөр')),
  com: (c) => [c + harm(c, 'тай', 'тэй', 'той', 'той')],
  racc: (c) => cyrLV(c) ? [c + harm(c, 'гаа', 'гээ', 'гоо', 'гөө'), c + 'г' + harm(c, 'аа', 'ээ', 'оо', 'өө')]
    : [...vowelSuffix(c, harm(c, 'аа', 'ээ', 'оо', 'өө'), harm(c, 'аа', 'ээ', 'оо', 'өө')), ...vowelSuffix(c, 'ыг', 'ийг').map((x) => x + harm(c, 'аа', 'ээ', 'оо', 'өө'))],
}
const REFL2 = (w) => w + (/й$/.test(w) ? 'г' : '') + harm(w, 'аа', 'ээ', 'оо', 'өө')
// Монгол бичгийн нөхцөл → төрөл
const SUFKIND = [
  [/^(ᠶᠢᠨ|ᠢᠨ|ᠤᠨ|ᠦᠨ)$/, 'gen'], [/^[ᠤᠦ]$/, 'genN'], [/^(ᠶᠢ|ᠢ)$/, 'acc'], [/^[ᠳᠲ][ᠤᠦ]ᠷ?$/, 'dat'], [/^[ᠳᠲ][ᠠᠡ]ᠭ[ᠠᠡ]ᠨ$/, 'dat+r'],
  [/^[ᠠᠡ]ᠴ[ᠠᠡ]$/, 'abl'], [/^[ᠠᠡ]ᠴ[ᠠᠡ]ᠭ[ᠠᠡ]ᠨ$/, 'abl+r'], [/^(ᠪ[ᠠᠡ]ᠷ|ᠢᠶ[ᠠᠡ]ᠷ)$/, 'ins'], [/^ᠲ[ᠠᠡ]ᠢ$/, 'com'], [/^(ᠪ[ᠠᠡ]ᠨ|ᠢᠶ[ᠠᠡ]ᠨ)$/, 'racc'],
]
// Тольд байхгүй нэрийн үндэс: үйлдэгч нэр (ᠰᠢᠭᠦᠭᠴᠢ → шүүгч), олон тоо (ᠢᠷᠭᠡᠳ → иргэд)
function nounStemsRev(sk) {
  if (M2C.has(sk)) return M2C.get(sk)
  const out = []
  const ag = sk.match(/[ᠤᠦ]?ᠭᠴᠢ$/)
  if (ag && ag.index > 1) for (const b of [...verbStemsRev(sk.slice(0, ag.index)), ...(ag[0].length > 3 ? verbStemsRev(sk.slice(0, ag.index + 1)) : [])]) out.push(b.c + (cyrV(b.c) || cyrLV(b.c) ? '' : b.v === 'и' ? 'и' : b.v || harm(b.inf, 'а', 'э', 'о', 'ө')) + 'гч')
  const pl = sk.match(/(ᠨᠤᠭᠤᠳ|ᠨᠦᠭᠦᠳ|[ᠤᠦ]ᠳ)$/)
  if (pl) for (const c of [...(M2C.get(sk.slice(0, pl.index)) ?? []), ...(M2C.get(sk.slice(0, pl.index) + 'ᠠ') ?? []), ...(M2C.get(sk.slice(0, pl.index) + 'ᠡ') ?? [])]) {
    const d = dropV(c), u = cyrFront(c) ? 'үүд' : 'ууд'
    // судалгаа-нууд, тоглоом-нууд ↔ хот-ууд
    if (pl[0].length > 2 && (cyrLV(c) || /[ёяе][аоэ]$/.test(c))) { out.push(c + 'н' + u); continue }
    if (pl[0].length > 2 && !cyrV(c)) out.push(c + 'н' + u)
    if (d) out.push(d + u)
    out.push((cyrV(c) && !cyrLV(c) ? c.slice(0, -1) : c) + u)
  }
  if (/ᠴ[ᠤᠦ]ᠳ$/.test(sk)) for (const c of M2C.get(sk.slice(0, -3)) ?? []) out.push(c + (cyrFront(c) ? 'чүүд' : 'чууд'))
  if (/ᠳ$/.test(sk) && !pl) {
    for (const c of M2C.get(sk.slice(0, -1) + 'ᠨ') ?? []) if (/н$/.test(c)) out.push(c.slice(0, -1) + 'д')
    for (const c of M2C.get(sk.slice(0, -1)) ?? (/ᠭᠴᠢᠳ$/.test(sk) ? nounStemsRev(sk.slice(0, -1)) : [])) if (/[чжш]$/.test(c)) out.push(c + 'ид')
  }
  return out
}
function nounToCyr(stems, sufs) {
  if (loanFront === null && stems.some(isLoan)) {
    const a = /^(ᠶ?ᠢᠨ?|[ᠤᠦ]ᠨ?)$/.test(mkey(sufs[0] ?? '')) ? nounToCyr1(stems, sufs) : [] // Америкийн, харин концертоос, анкетаар
    try { return [...new Set([...a, ...[false, true].flatMap((x) => { loanFront = x; return nounToCyr1(stems, sufs) })])] } finally { loanFront = null }
  }
  return nounToCyr1(stems, sufs)
}
function nounToCyr1(stems, sufs) {
  let forms = stems.map((c) => [c, false])
  for (const suf of sufs) {
    const k = mkey(suf)
    const hit = SUFKIND.find(([re]) => re.test(k))
    if (!hit) return []
    const kind = hit[1]
    const next = []
    for (const [c, prevCase] of forms) {
      if (kind === 'racc' && prevCase) { next.push([prevCase === 'gen' ? c + 'х' + harm(c, 'аа', 'ээ', 'оо', 'өө') : REFL2(c), true]); continue } // ᠲᠠᠢ ᠪᠠᠨ → тайгаа, ᠪᠠᠷ ᠢᠶᠠᠨ → аараа
      if (kind === 'ins' && /т[аэо]й$/.test(c)) { next.push([c + harm(c, 'гаар', 'гээр', 'гоор', 'гоор'), true]); continue } // холбоотойгоор
      if (prevCase) continue
      if (kind === 'genN') { for (const x of caseToCyr.gen(c, true)) next.push([x, 'gen']); continue }
      const base = kind.replace('+r', '')
      if (kind === 'dat+r' && !cyrLV(c) && CONS.test(c.at(-1))) next.push([c + (/^ᠲ/.test(k) ? 'т' : 'д') + harm(c, 'аа', 'ээ', 'оо', 'өө'), true]) // концертдоо, явахдаа
      for (const x of caseToCyr[base](c)) next.push([kind.endsWith('+r') ? REFL2(x) : x, base === 'gen' ? 'gen' : true])
    }
    forms = next
  }
  return forms.map(([c]) => c)
}
// Үйл үгийн нөхцөл → кирилл. Гийгүүлэгчийн давхцалын дараа холбох эгшиг ордог (гарга-сан, бод-ож)
const epiV = (st) => CONS.test(st.c.at(-1)) && CONS.test(st.c.at(-2)) && !/(йр|йл|йн)$/.test(st.c) || /[^н]н$/.test(st.c)
const HARD = /[дтжчцсшх]$/
const withV = (st, rest, alwaysTry) => {
  // барих: барь-сан, барь-даг, бари-на
  if (st.v === 'и' && !/[жчшйи]$/.test(st.c) && !cyrV(st.c)) return /^[нлв]/.test(rest) || /[хгкц]$|[^аэоөуүийеяёю]{2}$/.test(st.c) ? [st.c + 'и' + rest] : [st.c + 'ь' + rest]
  const a = st.c + rest, b = st.v && st.c + st.v + rest
  if (!b || cyrV(st.c)) return [a]
  const ins = /[^аэоөуүи][рлн]$/.test(st.c) && CONS.test(st.c.at(-2)) ? st.c.slice(0, -1) + st.v + st.c.at(-1) + rest : null
  if (epiV(st) && /^[сдлвт]/.test(rest) && HARD.test(st.c)) return [a, b] // нэмэгд-сэн, шүтэлц-сэн
  return epiV(st) ? [b, ins, a].filter(Boolean) : alwaysTry ? [a, b] : [a]
}
const VSUF = [
  [/[ᠤᠦ]?ᠭᠰ[ᠠᠡ]ᠨ$/, (st, inf) => withV(st, harm(inf, 'сан', 'сэн', 'сон', 'сөн'))],
  [/[ᠵᠴ][ᠤᠦ]$/, (st, inf, m) => st.v === 'и' && !/[жчшйи]$/.test(st.c) && !cyrV(st.c) ? [st.c + (/[хгкц]$|[^аэоөуүийеяёю]{2}$/.test(st.c) ? 'иж' : 'ьж')] : /[шжч]$/.test(st.c) ? [st.c + 'иж'] : m[0][0] === 'ᠴ' ? [st.c + 'ч', st.c + st.v + 'ж'] : st.v && !/[лрвгбй]$/.test(st.c) ? [st.c + st.v + 'ж', st.c + 'ж'] : withV(st, 'ж')],
  [/[ᠤᠦ]?ᠨ[ᠠᠡ]$/, (st, inf) => withV(st, harm(inf, 'на', 'нэ', 'но', 'нө'))],
  [/[ᠤᠦ]?ᠭ[ᠠᠡ]ᠦᠭᠡᠢ$/, (st, inf) => [st.c + (st.v === 'и' && !/[жчшйи]$/.test(st.c) && !cyrV(st.c) ? 'иа' : cyrV(st.c) || cyrLV(st.c) ? harm(inf, 'гаа', 'гээ', 'гоо', 'гөө') : harm(inf, 'аа', 'ээ', 'оо', 'өө')) + 'гүй']],
  [/[ᠤᠦ]?ᠭ[ᠠᠡ]ᠳ$/, (st, inf) => [st.c + (st.v === 'и' && !/[жчшйи]$/.test(st.c) && !cyrV(st.c) ? 'иад' : cyrV(st.c) || cyrLV(st.c) ? harm(inf, 'гаад', 'гээд', 'гоод', 'гөөд') : harm(inf, 'аад', 'ээд', 'оод', 'өөд'))]],
  [/[ᠳᠲ][ᠠᠡ]ᠭ$/, (st, inf) => withV(st, harm(inf, 'даг', 'дэг', 'дог', 'дөг'), true)],
  [/[ᠤᠦ]?ᠯ[ᠠᠡ]ᠭ[ᠠᠡ]$/, (st, inf) => withV(st, harm(inf, 'лаа', 'лээ', 'лоо', 'лөө'))],
  [/[ᠤᠦ]?ᠯ[ᠠᠡ]$/, (st, inf) => withV(st, harm(inf, 'лаа', 'лээ', 'лоо', 'лөө'))],
  [/[ᠤᠦ]?ᠮ[ᠠᠡ]ᠷ$/, (st, inf) => withV(st, harm(inf, 'маар', 'мээр', 'моор', 'мөөр')), 0.5],
  [/ᠪ[ᠠᠡ]ᠯ$/, (st, inf) => [...new Set(HARD.test(st.c) ? [st.c, joinV(st)] : [joinV(st), st.c])].map((b) => b + 'в' + harm(inf, 'ал', 'эл', 'ол', 'өл'))],
  [/ᠪ[ᠠᠡ]$/, (st) => [(cyrV(st.c) || cyrLV(st.c) ? st.c : st.c + st.v) + 'в']],
  [/[ᠵᠴ][ᠠᠡ]ᠢ$/, (st, inf, m) => [...(/р$/.test(st.c) && st.v && st.v !== 'и' ? [st.c + 'чээ'] : []), st.c + (m[0][0] === 'ᠴ' ? 'ч' : 'ж') + 'ээ']],
  [/ᠬ[ᠤᠦ]$/, (st) => [st.c + st.v + 'х']],
  [/[ᠤᠦ]?ᠶ[ᠠᠡ]$/, (st, inf) => cyrV(st.c) || /[йь]$/.test(st.c) ? [st.c + (cyrFront(inf) ? 'е' : /оо$/.test(st.c) ? 'ё' : 'я')] : [st.c + (cyrFront(inf) ? (lastV(inf) === 'ө' ? 'ьё' : 'ье') : (lastV(inf) === 'о' ? 'ъё' : 'ъя'))]],
  // Ховор нь доогуур эрэмбэтэй (3 дахь утга): зохион, гэвч, оруулалт, явсаар, ирмэгц, ирээрэй, хийлгүй, тодруулбал
  [/[ᠤᠦ]?ᠨ$/, (st) => [joinV(st) + 'н'], 1],
  [/ᠪ[ᠠᠡ]ᠴ[ᠤᠦ]$/, (st) => [joinV(st) + 'вч'], 0.5],
  [/ᠪ[ᠠᠡ]ᠯ$/, (st, inf) => /[лвмн]$/.test(st.c) ? [st.c + 'б' + harm(inf, 'ал', 'эл', 'ол', 'өл')] : [], 0.5],
  [/[ᠤᠦ]?ᠭ[ᠠᠡ]ᠴᠢ$/, (st, inf) => [st.c + (st.v === 'и' && !/[жчшйи]$/.test(st.c) && !cyrV(st.c) ? 'иач' : (cyrV(st.c) || cyrLV(st.c) ? 'г' : '') + harm(inf, 'аач', 'ээч', 'ооч', 'өөч'))], 0.6],
  [/[ᠤᠦ]?ᠲ[ᠠᠡ]ᠯ[ᠠᠡ]$/, (st, inf) => withV(st, harm(inf, 'тал', 'тэл', 'тол', 'төл'), true), 0.5],
  [/[ᠤᠦ]?ᠯᠲ[ᠠᠡ]$/, (st) => [joinV(st) + 'лт'], 0.5],
  [/[ᠤᠦ]?ᠭᠰ[ᠠᠡ]ᠭ[ᠠᠡ]ᠷ$/, (st, inf) => withV(st, harm(inf, 'саар', 'сээр', 'соор', 'сөөр')), 0.5],
  [/[ᠤᠦ]?ᠮ[ᠠᠡ]ᠭᠴ[ᠠᠡ]$/, (st, inf) => [joinV(st) + harm(inf, 'магц', 'мэгц', 'могц', 'мөгц')], 0.5],
  [/[ᠤᠦ]?ᠭ[ᠠᠡ]ᠷ[ᠠᠡ]ᠢ$/, (st, inf) => [st.c + (cyrV(st.c) || cyrLV(st.c) ? 'г' : '') + harm(inf, 'аарай', 'ээрэй', 'оорой', 'өөрэй')], 0.5],
  [/[ᠤᠦ]?ᠯᠦᠭᠡᠢ$/, (st) => [joinV(st) + 'лгүй'], 0.5],
]
const joinV = (st) => cyrV(st.c) || cyrLV(st.c) || /й$/.test(st.c) ? st.c : st.c + st.v
// Гийгүүлэгч + л/р/н үндэс (шинэчл-, хамтр-): гийгүүлэгчээр эхэлсэн нөхцлийн өмнө эгшиг нь урагшилна (шинэчилсэн, хамтарч)
function shiftV(c, st) {
  if (!st.v || !/[лрн]$/.test(st.c) || !CONS.test(st.c.at(-2) ?? '') || !c.startsWith(st.c)) return []
  let t = c.slice(st.c.length)
  if (t[0] === st.v) t = t.slice(1)
  if (!/^(ж|ч|с[аэоө]|н[аэоө]|д[аэоө]г|л[аэоө]{2})/.test(t)) return []
  const b = st.c.slice(0, -1) + (/[жчш]$/.test(st.c.slice(0, -1)) ? 'и' : st.v) + st.c.at(-1)
  return t === 'ж' && /р$/.test(b) ? [b + 'ч'] : [b + t]
}
// Үсгийн ялгаа монгол бичигт байхгүй (б/в, с/ш, ч/ц, ж/з, т/д, үү/үг …): таамагласан үгийн хувилбаруудаас бодит хэрэглэгддэгийг сонгоно
const AMB = { б: 'бв', в: 'вб', с: 'сш', ч: 'чц', ж: 'жз', ү: 'үөу', ө: 'өоү', у: 'уо', о: 'оу', э: 'эе', й: 'йи', х: 'хг' }
// Кирилл хувилбарыг буцааж хөрвүүлэхэд яг ижил монгол бичлэг гарч байж л зөвшөөрнө (байринд → байранд, хамтадаа → хамтдаа)
function verified(w, k, freq) {
  if (!freq || w.length > 18 || w.length < 3 || (freq(w) ?? 0) > 0) return w
  let best = w, bf = 4
  const V = 'аэоөуүиы'
  const edits = (v) => {
    const o = []
    for (let i = 1; i < v.length; i++) {
      const c = v[i], h = v.slice(0, i), t = v.slice(i + 1)
      if (V.includes(c)) { o.push(h + t); for (const x of V) if (x !== c) o.push(h + x + t); if (c === 'и') o.push(h + 'ь' + t) } else if (AMB[c]) for (const x of AMB[c].slice(1)) o.push(h + x + t)
      if (CONS.test(c) && CONS.test(v[i - 1])) for (const x of V) o.push(h + x + v.slice(i))
      if (c === 'н') o.push(h + 'нг' + t)
    }
    return o
  }
  const oo = w.replace(/а/g, 'о').replace(/(?<=о.*)у(?!у)/g, 'о') // сонгугдасан → сонгогдсон
  const one = [...new Set([...edits(w), ...(oo !== w && /^[^аэөүиу]*о/.test(w) ? [oo, ...edits(oo)] : [])])]
  const test = (c) => { const f = freq(c) ?? 0; if (f > bf && mkey(convertWord(c, null).to) === k) { bf = f; best = c } }
  one.forEach(test)
  if (best === w && w.length <= 14) for (const v of new Set(one.flatMap(edits))) test(v)
  return best
}
function byFreq(w, freq) {
  if (!freq || w.length > 16) return w
  let best = w, bf = freq(w) ?? 0
  if (bf > 0) return w
  const pos = [...w].map((c, i) => [i, AMB[c]]).filter((x) => x[1])
  let level = [w]
  // 3 хүртэл үсэг солиод үзнэ
  for (let d = 0; d < 3 && !bf; d++) {
    const next = new Set()
    for (const v of level) for (const [i, alts] of pos) if (v[i] === w[i]) for (const a of alts.slice(1)) {
      const c = v.slice(0, i) + a + v.slice(i + 1)
      if (next.has(c)) continue
      next.add(c)
      const f = freq(c) ?? 0
      if (f > bf) { bf = f; best = c }
    }
    if (next.size > 1500) break
    level = [...next]
  }
  return bf >= 3 ? best : w
}
// Үйл үгийн үндсийн түлхүүр → [{c: кирилл үндэс, v: холбох эгшиг, inf}] (үүсмэл ажилла- → ажилл-)
let REVV = null
function verbStemsRev(sk) {
  if (!REVV) {
    REVV = new Map()
    for (const [c, e] of DERIVED_V) { const k = mkey(e.s); if (!REVV.has(k)) REVV.set(k, []); REVV.get(k).push({ c, v: e.v, inf: c + e.v + 'х', f: e.f }) }
  }
  const out = [...(REVV.get(sk) ?? [])]
  for (const inf of [...(M2C.get(sk + 'ᠬᠤ') ?? []), ...(M2C.get(sk + 'ᠬᠦ') ?? [])]) {
    if (!/х$/.test(inf)) continue
    const two = /[аэоөи]х$/.test(inf) && CONS.test(inf.at(-3)) && inf.at(-3) !== 'й'
    out.push({ c: two ? inf.slice(0, -2) : inf.slice(0, -1), v: two ? inf.at(-2) : '', inf })
  }
  // ᠨᠡᠮᠡᠭᠳᠡ → нэмэгд, ᠪᠠᠢᠭᠤᠯ → байгуул
  let dm
  if ((dm = sk.match(/[ᠤᠦ]?ᠭᠳ[ᠠᠡ]$/)) && dm.index > 1) for (const b of verbStemsRev(sk.slice(0, dm.index))) {
    if (b.derived) continue
    const c = b.c + (cyrV(b.c) || /й$/.test(b.c) ? '' : b.v || harm(b.inf, 'а', 'э', 'о', 'ө')) + 'гд'
    out.push({ c, v: harm(b.inf, 'а', 'э', 'о', 'ө'), inf: c + harm(b.inf, 'ах', 'эх', 'ох', 'өх'), derived: 1 })
  }
  if ((dm = sk.match(/ᠴᠢᠬ[ᠠᠡ]$/)) && dm.index > 0) for (const b of verbStemsRev(sk.slice(0, dm.index))) {
    if (/чих$/.test(b.c)) continue
    for (const c of new Set(epiV(b) && !HARD.test(b.c) ? [joinV(b) + 'чих', b.c + 'чих'] : [b.c + 'чих', joinV(b) + 'чих'])) out.push({ c, v: harm(b.inf, 'а', 'э', 'о', 'ө'), inf: c + harm(b.inf, 'ах', 'эх', 'ох', 'өх'), derived: 1 })
  }
  if ((dm = sk.match(/[ᠤᠦ]?ᠭ[ᠤᠦ]ᠯ$/)) && dm.index > 1) for (const b of verbStemsRev(sk.slice(0, dm.index))) {
    if (b.derived) continue
    const uu = cyrFront(b.inf) ? 'үүл' : 'уул'
    const c = b.c + (cyrV(b.c) || /й$/.test(b.c) || cyrLV(b.c) ? 'г' + uu : uu)
    out.push({ c, v: harm(b.inf, 'а', 'э', 'а', 'э'), inf: c + harm(b.inf, 'ах', 'эх', 'ах', 'эх'), derived: 1 })
  }
  if ((dm = sk.match(/[ᠤᠦ]?ᠴ[ᠠᠡ]ᠭ[ᠠᠡ]$/)) && dm.index > 1) for (const b of [...verbStemsRev(sk.slice(0, -4)), ...(dm[0].length > 4 ? verbStemsRev(sk.slice(0, dm.index)) : [])]) {
    const long = harm(b.inf, 'гаа', 'гээ', 'гоо', 'гөө'), joint = /[аэоөуүийврлнгсм]$/.test(b.c) && !/[^аэиоөуүыйь]{2}$/.test(b.c)
    const c = (/ц$/.test(b.c) ? b.c.slice(0, -1) : joint ? b.c : joinV(b)) + 'ц' + long
    out.push({ c, v: '', inf: c + 'х', derived: 1 })
  }
  if (/ᠴᠢᠯ[ᠠᠡ]$/.test(sk)) for (const n of M2C.get(sk.slice(0, -4)) ?? []) if (n.length > 2 && !cyrV(n)) {
    const inf = n + 'чл' + harm(n, 'ах', 'эх', 'ох', 'өх')
    out.push({ c: n + 'чл', v: inf.at(-2), inf, derived: 1 })
  }
  if (/ᠯ[ᠠᠡ]$/.test(sk)) for (const n of M2C.get(sk.slice(0, -2)) ?? []) {
    if (n.length < 3) continue
    const inf = n + 'л' + harm(n, 'ах', 'эх', 'ох', 'өх')
    out.push({ c: n + 'л', v: inf.at(-2), inf, derived: 1 })
  }
  return out
}
function verbToCyr(k) {
  const out = []
  for (const [re, mk, low = 0] of VSUF) {
    const m = k.match(re)
    if (!m || m.index < 1) continue
    const sks = [k.slice(0, m.index)]
    if (/^[ᠤᠦ]/.test(m[0]) && !/^[ᠤᠦ]ᠭᠰ|^[ᠤᠦ]ᠭ[ᠠᠡ]ᠳ/.test(m[0])) sks.push(k.slice(0, m.index + 1))
    if (/^[ᠤᠦ]/.test(m[0])) sks.push(k.slice(0, m.index + 1))
    for (const sk of new Set(sks)) for (const st of verbStemsRev(sk)) {
      const mm = sk.length > m.index ? [m[0].slice(1)] : m
      const cs = mk(st, st.inf, mm)
      const sh = [...new Set(cs.flatMap((c) => shiftV(c, st)))]
      // буур-ч, дага-ж: үндсийн төгсгөлөөс хамаарсан хоёр дахь хэлбэр
      if (/ж$/.test(cs[0] ?? '') && st.v && !cyrV(st.c)) cs.push(...(/р$/.test(st.c) ? [st.c + 'ч'] : []), st.c + st.v + 'ж')
      if (/с[аэоө]н$/.test(cs[0] ?? '') && st.v && st.v !== 'и') cs.push(st.c + st.v + cs[0].slice(-3))
      out.push(...[...sh, ...cs].map((c, i) => ({ c, i: i + low + (st.derived ? 0.5 : 0) })))
    }
  }
  return out
}

// Нөхцлийг зайгүй залгаж бичсэн бол (ᠨᠣᠮᠤᠨ) таслана
const GLUED = ['ᠶᠢᠨ', 'ᠢᠨ', 'ᠤᠨ', 'ᠦᠨ', 'ᠶᠢ', 'ᠳᠤ', 'ᠳᠦ', 'ᠲᠤ', 'ᠲᠦ', 'ᠠᠴᠠ', 'ᠡᠴᠡ', 'ᠪᠠᠷ', 'ᠪᠡᠷ', 'ᠢᠶᠠᠷ', 'ᠢᠶᠡᠷ', 'ᠲᠠᠢ', 'ᠲᠡᠢ', 'ᠢ']
const HIN = { '': '', ᠳᠤ: 'д', ᠲᠤ: 'д', ᠤ: 'ы', ᠢ: 'ыг', ᠲᠠᠢ: 'тай', ᠠᠴᠠ: 'аас', ᠢᠶᠠᠷ: 'аар' }
function reverseWord(piece, freq) {
  piece = piece.replace(/\u202F(?=ᠨ[ᠤᠦ]ᠭ[ᠤᠦ]ᠳ(?![\u1820-\u1842]))/g, '')
  // намынхных, өөрийнхтэйгээ: давхар нөхцөлийг дотор талаас нь буцаана
  const dm = piece.match(/^(.+\u202Fᠬᠢᠨ\u202F[ᠤᠦ])\u202Fᠬᠢ$/) ?? piece.match(/^(.+\u202Fᠬᠢᠨ?\u202Fᠲ[ᠠᠡ]ᠢ)\u202Fᠪ[ᠠᠡ]ᠨ$/)
  if (dm && !M2C.has(mkey(piece))) { const b = reverseWord(dm[1], freq); return { to: b.to + (/ᠬᠢ$/.test(piece) ? 'х' : harm(b.to, 'гаа', 'гээ', 'гоо', 'гөө')), source: b.source, alternatives: [] } }
  // ᠪᠠᠭ ᠤᠨ ᠬᠢᠨ ᠢ → багийнхныг
  const hm = piece.match(new RegExp('^(.+' + NN + '.+)' + NN + 'ᠬᠢᠨ(?:' + NN + '(.+))?$'))
  if (hm && !M2C.has(mkey(piece))) {
    const b = reverseWord1(hm[1], freq), s = HIN[mkey(hm[2] ?? '').replace(/ᠦ/g, 'ᠤ').replace(/ᠡ/g, 'ᠠ')]
    if (s !== undefined) {
      const fr = cyrFront(b.to), h = harm(b.to, 'а', 'э', 'о', 'ө')
      const to = b.to + (/^[ыа]/.test(s) ? 'хн' : 'х' + h + 'н') + (fr ? s.replace('ы', 'ий').replace(/а/g, h) : s.replace(/а(?!й)/g, h).replace('ай', h === 'о' ? 'ой' : 'ай'))
      return { to: to.replace(/тө/, 'тэ'), source: b.source, alternatives: [] }
    }
  }
  const xm = piece.match(new RegExp('^(.+' + NN + '.+)' + NN + 'ᠬᠢ(?:' + NN + '(.+))?$'))
  if (xm && !M2C.has(mkey(piece))) {
    const b = reverseWord1(xm[1], freq), h = harm(b.to, 'а', 'э', 'о', 'ө'), k = mkey(xm[2] ?? '')
    if (freq) { const v = (x) => (freq(x + 'х') ?? 0) * 100 + (freq(x.replace(/(ы|ий|ны|ний|ын|ийн)$/, '')) ?? 0) + (/н(ы|ий)$/.test(x) ? freq(x.slice(0, /ий$/.test(x) ? -2 : -1)) ?? 0 : 0); b.to = [b.to, ...b.alternatives].sort((x, y) => v(y) - v(x))[0] } // сайных, саяных биш
    const s = !k ? '' : /^[ᠳᠲ][ᠤᠦ]$/.test(k) ? h + 'д' : /^ᠶ?ᠢ$/.test(k) ? (cyrFront(b.to) ? 'ийг' : 'ыг') : /^ᠲ[ᠠᠡ]ᠢ$/.test(k) ? harm(b.to, 'тай', 'тэй', 'той', 'тэй') : /ᠴ/.test(k) ? h + h + 'с' : /ᠷ$/.test(k) ? h + h + 'р' : null
    if (s !== null && /н$|ны$|ний$/.test(b.to)) return { to: b.to + 'х' + s, source: b.source, alternatives: [] }
  }
  const r = reverseWord1(piece, freq)
  if (r.source !== 'guess' || piece.includes(NN)) return r
  const k = mkey(piece)
  for (const g of [...GLUED, 'ᠤ', 'ᠦ']) if (k.endsWith(g) && (g.length > 1 || /ᠨ$/.test(k.slice(0, -1))) && k.length > g.length + 1) {
    const st = k.slice(0, -g.length)
    // далд н: ᠤᠰᠤᠨᠳᠤ → ᠤᠰᠤ + ᠨ + ᠳᠤ
    if (!M2C.has(st) && !(/ᠨ$/.test(st) && M2C.has(st.slice(0, -1)))) continue
    if (g === 'ᠢᠨ' && !/[ᠠᠡᠢᠣᠤᠥᠦ]$/.test(st)) continue
    const r2 = reverseWord1(st + NN + g, freq)
    if (r2.source !== 'guess') return r2
  }
  return r
}
const RL = { ь: 'ь', ᠠ: 'а', ᠡ: 'э', ᠢ: 'и', ᠣ: 'о', ᠤ: 'у', ᠥ: 'ө', ᠦ: 'ү', ᠧ: 'э', ᠨ: 'н', ᠩ: 'нг', ᠪ: 'б', ᠫ: 'п', ᠬ: 'х', ᠭ: 'г', ᠮ: 'м', ᠯ: 'л', ᠰ: 'с', ᠱ: 'ш',
  ᠲ: 'т', ᠳ: 'д', ᠴ: 'ч', ᠵ: 'ж', ᠶ: 'й', ᠷ: 'р', ᠸ: 'в', ᠹ: 'ф', ᠺ: 'к', ᠻ: 'к', ᠼ: 'ц', ᠽ: 'з', ᠾ: 'х', ᠿ: 'ж', ᡀ: 'лх', ᡁ: 'ж', ᡂ: 'ч' }
// Таамаг: түгээмэл нөхцлийг тасдаж кирилл дүрмээр, үндсийг үсэг үсгээр
const RG_SUF = [[/[ᠤᠦ]?ᠭᠰ([ᠠᠡ])ᠨ$/, 'сан', 'сэн'], [/[ᠤᠦ]?ᠭ([ᠠᠡ])ᠳ$/, 'аад', 'ээд'], [/([ᠳᠲ])([ᠠᠡ])ᠭ$/, 'даг', 'дэг'], [/[ᠵ][ᠤᠦ]$/, 'ж', 'ж'], [/[ᠴ][ᠤᠦ]$/, 'ч', 'ч'],
  [/ᠬ[ᠤᠦ]$/, 'х', 'х'], [/[ᠤᠦ]?ᠯ[ᠠᠡ]ᠭ[ᠠᠡ]$/, 'лаа', 'лээ'], [/ᠨ[ᠤᠦ]ᠭ[ᠤᠦ]ᠳ$/, 'нууд', 'нүүд'], [/ᠴ[ᠤᠦ](?:ᠭ[ᠤᠦ])?ᠳ$/, 'чууд', 'чүүд'], [/[ᠤᠦ](?:ᠭ[ᠤᠦ])?ᠳ$/, 'ууд', 'үүд'], [/ᠯᠠᠭᠴᠢ$|ᠯᠡᠭᠴᠢ$/, 'лагч', 'лэгч'], [/ᠭᠴᠢ$/, 'гч', 'гч']]
// Төстэй үгсээс таамагласан хувилбарууд: үйл үг бол -х хэлбэрийг нь таамаглаад нөхцлийг дүрмээр залгана
function rguessAll(m) {
  const b = harmonize(bare(m).replace(/[\u180A\u200C\u200D]/g, '')), k = b.replace(/\u180E/g, ''), out = []
  if (k.length < 4 || /[\u202F ]/.test(b)) return [rguess(m)]
  const back = !front(b), old = rguess(m), loan = /[ᠧᠹᠺᠻᠸᠫᠼᠽ]/.test(k)
  if (loan) out.push(old)
  for (const [re, mk, low = 0] of VSUF) {
    const x = k.match(re)
    if (!x || x.index < 2 || low >= 1) continue
    const sks = [k.slice(0, x.index)]
    if (/^[ᠤᠦ]/.test(x[0])) sks.push(k.slice(0, x.index + 1))
    for (const sk of sks) for (const inf of similarRev(sk + (back ? 'ᠬᠤ' : 'ᠬᠦ')).slice(0, 3)) {
      if (!/.{2}х$/.test(inf)) continue
      const two = /[аэоөи]х$/.test(inf) && CONS.test(inf.at(-3)) && inf.at(-3) !== 'й'
      const st = { c: two ? inf.slice(0, -2) : inf.slice(0, -1), v: two ? inf.at(-2) : '', inf }
      const cs = mk(st, inf, sk.length > x.index ? [x[0].slice(1)] : x)
      out.push(...cs.flatMap((c) => shiftV(c, st)), ...cs)
    }
  }
  const pl = k.match(/(ᠨ[ᠤᠦ]ᠭ[ᠤᠦ]|[ᠤᠦ])ᠳ$/)
  if (pl && pl.index > 1) for (const c of similarRev(b.slice(0, pl.index))) out.push((cyrV(c) && !cyrLV(c) ? c.slice(0, -1) : c) + (pl[1].length > 1 && cyrLV(c) ? 'н' : '') + (cyrFront(c) ? 'үүд' : 'ууд'))
  out.push(...similarRev(b), old)
  return [...new Set(out)]
}
const sameScript = (c, k) => mkey(convertWord(c, null).to) === k
const rbest = (m, freq) => { const a = rguessAll(m), k = mkey(m), v = a.slice(0, 12).filter((c) => sameScript(c, k)); return (freq && v.filter((c) => freq(c) > 0).sort((x, y) => freq(y) - freq(x))[0]) ?? v[0] ?? a.find((c) => /^[а-яөүё]+$/.test(c)) ?? a[0] }
function rguess(m) {
  const k0 = harmonize(bare(m).replace(/[\u180A\u180E\u200C\u200D\u202F ]/g, ''))
  const f0 = /[ᠡᠥᠦᠧ]/.test(k0) || !/[ᠠᠣᠤ]/.test(k0)
  for (const [re, a, e] of RG_SUF) {
    const x = k0.match(re)
    if (!x || x.index < 2) continue
    const sv = x[0].match(/[ᠠᠡᠤᠦ](?=[^ᠠᠡᠤᠦ]*$)/), f = /ᠧ/.test(k0) && sv ? /[ᠡᠦ]/.test(sv[0]) : f0 // харь үгэнд нөхцөл нь зохицлыг заана: ᠷᠧᠻᠯᠠᠮᠤᠳ → рекламууд
    let st = rguess1(k0.slice(0, x.index), f, true)
    let suf = f ? e : a
    suf = lastV(st) === 'о' ? suf.replace(/а/g, 'о') : lastV(st) === 'ө' ? suf.replace(/э/g, 'ө') : suf
    if (/^[аэоө]{2}/.test(suf) && /[аэоөуүи]$/.test(st)) st = /([аэоөуү])\1$|[аэоөуү]й$/.test(st) ? st + 'г' : st.slice(0, -1)
    // Хоёр гийгүүлэгчийн ард гийгүүлэгчээр эхэлсэн нөхцөл: шургуулах, онгойлгосон
    if (/[^аэиоөуүыйьяеёю]$/.test(st) && ((/^х$/.test(suf) && !/([аэоө])\1р$/.test(st)) || (/^(с|д|л|ж$|ч$)/.test(suf) && /[^аэиоөуүыйьяеёю]{2}$/.test(st) && !/(нг|[лр][дтжч])$/.test(st)))) st += { о: 'о', ө: 'ө' }[lastV(st)] ?? (f ? 'э' : 'а')
    return st + suf
  }
  return rguess1(m).replace(/(?<=.{3})ойд$/, 'оид') // диплоид, австралоид
}
function rguess1(m, fh, stemOnly) {
  let k = bare(m).replace(/[\u180A\u200C\u200D]/g, '')
  const mvs = /\u180E[ᠠᠡ]$/.test(k)
  k = k.replace(/\u180E/g, '')
  const f = fh ?? (/[ᠡᠥᠦ]/.test(k) || !/[ᠠᠣᠤ]/.test(k)) // ᠧ нь харь үгийн тэмдэг, эгшиг зохицол заахгүй (ᠫᠷᠣᠼᠧᠰᠰ)
  // Хуучин бичгийн V+ᠭ+V → урт эгшиг, хос эгшиг
  k = k.replace(/ᠩᠭ/g, 'ᠩ').replace(/(?<=.)ᠠᠭᠠ/g, 'A').replace(/(?<=.)ᠡᠭᠡ/g, 'E').replace(/(?<=.)ᠣᠭᠣ/g, f ? 'U' : 'O').replace(/(?<=.)ᠤᠭᠤ/g, 'U').replace(/(?<=.)[ᠥᠦ]ᠭ[ᠥᠦ]/g, 'U').replace(/(?<=ᠥ.*)ᠥᠭᠡ/g, 'Q')
  // Үгийн төгсгөлийн ᠤ/ᠦ орчин үеийн бичигт гээгддэг (ᠤᠰᠤ → ус)
  if (!mvs && (k.match(/[ᠠᠡᠢᠣᠤᠥᠦAEUO]/g) ?? []).length > 1) k = k.replace(stemOnly ? /(?<=[^ᠠᠡᠢᠣᠤᠥᠦ])[ᠣᠤᠥᠦ]$/ : /(?<=[^ᠠᠡᠢᠣᠤᠥᠦ])[ᠤᠦ]$/, '')
  k = k.replace(/(?<=.[^ᠢ]*)ᠴᠢ$/, 'ᠴ') // найрагч, гээч
  if (stemOnly) k = k.replace(/(?<=[^ᠠᠡᠢᠣᠤᠥᠦᠧᠵᠴᠱ])ᠢ$/, 'ь')
  k = k.replace(/ᠧᠢ/g, 'ᠧй') // музейн, швейцар
  if (!stemOnly) k = k.replace(/(?<=[ᠠᠡᠣᠤᠥᠦ])ᠢ$/, 'й')
  // Үгийн дундах ᠪ эгшиг, ᠷ, ᠯ-ийн ард в болно (ᠠᠪᠤᠷᠠᠬᠤ → аврах)
  let out = ''
  for (let i = 0; i < k.length; i++) {
    const ch = k[i], nx = k[i + 1]
    if (ch === 'A') { out += 'аа'; continue } if (ch === 'E') { out += 'ээ'; continue }
    if (ch === 'U') { out += f ? 'үү' : 'уу'; continue } if (ch === 'O') { out += 'оо'; continue } if (ch === 'Q') { out += 'өө'; continue }
    if (ch === 'ᠶ' && i === 0 && nx && 'ᠠᠡᠣᠤᠥᠦ'.includes(nx)) { out += { ᠠ: 'я', ᠡ: 'е', ᠣ: 'ё', ᠤ: f ? 'ю' : 'ю', ᠥ: 'ё', ᠦ: 'ю' }[nx]; i++; continue }
    if ((ch === 'ᠤ' || ch === 'ᠣ') && f) { out += i === 0 || !/[ᠠᠡᠢᠣᠤᠥᠦ]/.test(k.slice(0, i)) ? (ch === 'ᠣ' ? 'ө' : 'ү') : 'ү'; continue }
    if (ch === 'ᠢ' && i > 0 && 'ᠠᠡᠣᠤᠥᠦ'.includes(k[i - 1])) { out += 'й'; continue }
    if (ch === 'ᠶ' && i > 0 && (nx === 'ᠤ' || nx === 'ᠦ') && !/[ᠠᠡᠢᠣᠤᠥᠦᠧAEUO]/.test(k[i - 1])) { out += 'ю'; i++; continue } // мюнхен, брюссель
    if (ch === 'ᠧ' && i > 0 && !/[ᠠᠡᠢᠣᠤᠥᠦᠧ]/.test(k[i - 1])) { out += 'е'; continue }
    if (ch === 'ᠪ' && i > 0 && /[ᠠᠡᠢᠣᠤᠥᠦᠷᠯAEUO]/.test(k[i - 1])) { out += 'в'; continue }
    out += RL[ch] ?? ch
  }
  // ойутолгой → оюутолгой, үйэ → үе; ᠰᠢ → ши (харь үсэгтэй бол си)
  out = out.replace(/йа/g, 'я').replace(/йэ/g, 'е').replace(/йо/g, 'ё').replace(/й[уү]/g, 'ю').replace(/сь/g, 'ш').replace(/ч(?=г(аа|ээ|оо|өө))/g, 'ц').replace(/инх(?=[аэоөны]|$)/g, 'ийнх')
  return /[фквпэ]|е/.test(out) && /[ᠧᠹᠺᠻᠸᠫᠼᠽ]/.test(k) ? out : out.replace(/си/g, 'ши')
}
const SUF_BACK = { ᠤ: 'ын', ᠦ: 'ийн', ᠶᠢᠨ: 'ийн', ᠤᠨ: 'ын', ᠦᠨ: 'ийн', ᠳᠤ: 'д', ᠳᠦ: 'д', ᠲᠤ: 'т', ᠲᠦ: 'т', ᠠᠴᠠ: 'аас', ᠡᠴᠡ: 'ээс', ᠢᠶᠠᠷ: 'аар', ᠢᠶᠡᠷ: 'ээр', ᠪᠠᠷ: 'аар', ᠪᠡᠷ: 'ээр', ᠲᠠᠢ: 'тай', ᠲᠡᠢ: 'тэй', ᠢ: 'г', ᠶᠢ: 'г' }
const REV_FIX = { ᠰᠠᠭᠤᠯᠠᠭᠠ: 'суулаа', ᠴᠤ: 'ч', ᠴᠦ: 'ч', ᠯᠠ: 'л', ᠯᠡ: 'л', ᠤᠤ: 'уу', ᠦᠦ: 'үү', ᠨᠢ: 'нь' }
const QWORD = /(^|\s)(юу|юуг|юунд|юуны|яаж|яагаад|хэн|хэнийг|хэнд|хаана|хаашаа|хаанаас|ямар|хэзээ|хэд|хэдэн|хэдий|хэрхэн|аль|алин|яах|яасан|юун|хэдийд)(\s|$)/i
function reverseWord1(piece, freq) {
  const k = mkey(piece)
  if (REV_FIX[k]) return { to: REV_FIX[k], source: 'dict', alternatives: [] }
  let [stem, ...sufs] = piece.split(NN)
  // Нийлмэл үг (ᠬᠥᠯ ᠪᠥᠮᠪᠦᠭᠡ) + нөхцөл: хөлбөмбөгийн
  for (let i = sufs.length - 1; i > 0; i--) { if (SUFKIND.some(([re]) => re.test(mkey(sufs[0])))) break; const st = [stem, ...sufs.slice(0, i)].join(NN); if (M2C.has(mkey(st))) { sufs = sufs.slice(i); stem = st; break } }
  const cands = []
  const add = (list, source, prior) => list.forEach((c, i) => cands.push({ c, source, prior: prior - i * 0.01 }))
  for (const c of M2C.get(k) ?? []) cands.push({ c, source: 'dict', prior: 1.5 + Math.min(Math.log1p(FQ.get(c) ?? 0) / 3, 1.5) + (bare(C2M.get(c)?.[0] ?? '') === bare(piece) ? 1.5 : 0) }) // яг ижил үсэгтэй нь түрүүлнэ (ᠵᠤᠨ: зун, жон биш)
  if (freq) for (const c of revWords(k) ?? []) cands.push({ c, source: 'rule', prior: 2 })
  if (sufs.length) {
    const sk = mkey(stem)
    add(nounToCyr(nounStemsRev(sk), sufs), 'rule', M2C.has(sk) ? 2 : 1.7)
    // Нэршсэн үйл үг + нөхцөл: ᠮᠡᠳᠡᠭᠡᠯᠡᠭᠰᠡᠨ ᠢᠶᠡᠷ → мэдээлснээр, ᠪᠣᠯᠤᠭᠰᠠᠨ ᠤ → болсны
    if (!M2C.has(sk) && sufs.length === 1) for (const x of verbToCyr(sk)) {
      const c = x.c, kk = (SUFKIND.find(([re]) => re.test(mkey(sufs[0]))) ?? [])[1]
      if (!kk) continue
      if (/с[аэоө]н$/.test(c)) {
        const fr = cyrFront(c), b = /[^аэиоөуүыйьяеёю]{2}с[аэоө]н$/.test(c) ? null : c.slice(0, -2)
        if (!b) { cands.push(...nounToCyr1([c], sufs).filter((y) => y.startsWith(c)).slice(0, 1).map((y) => ({ c: kk === 'gen' || kk === 'genN' ? c + (fr ? 'ий' : 'ы') : y, source: 'rule', prior: 1.9 - x.i * 0.05 }))); continue } // нэмэгдсэнээс
        const form = { gen: b + (fr ? 'ний' : 'ны'), genN: b + (fr ? 'ний' : 'ны'), acc: b + (fr ? 'нийг' : 'ныг'), dat: c + 'д', abl: b + harm(c, 'наас', 'нээс', 'ноос', 'нөөс'), ins: b + harm(c, 'наар', 'нээр', 'ноор', 'нөөр'), com: c + harm(c, 'тай', 'тэй', 'той', 'той') }[kk]
        if (form) cands.push({ c: form, source: 'rule', prior: 1.9 - x.i * 0.05 })
      } else if (/(х|д[аэоө]г|лт)$/.test(c)) for (const y of nounToCyr([c], sufs)) cands.push({ c: y, source: 'rule', prior: 1.85 })
    }
    // Далд н: ᠤᠰᠤᠨ ᠤ → усны, ᠤᠰᠤᠨ ᠠᠴᠠ → уснаас
    const k1 = mkey(sufs[0])
    if (/ᠨ$/.test(sk) && sufs.length === 1 && /^([ᠤᠦ]|[ᠠᠡ]ᠴ[ᠠᠡ]|[ᠳᠲ][ᠤᠦ])$/.test(k1))
      for (const c of M2C.get(sk.slice(0, -1)) ?? []) {
        if (cyrV(c) && !cyrLV(c)) continue
        cands.push({ c: c + (/^[ᠳᠲ]/.test(k1) ? harm(c, 'анд', 'энд', 'онд', 'өнд') : /ᠴ/.test(k1) ? harm(c, 'наас', 'нээс', 'ноос', 'нөөс') : cyrFront(c) ? 'ний' : 'ны'), source: 'rule', prior: 2.2 })
      }
  }
  // үнэт, хаант (ᠦᠨᠡᠲᠦ, ᠬᠠᠭᠠᠨᠲᠤ)
  if (!sufs.length && /ᠲ[ᠤᠦ]$/.test(k)) for (const c of M2C.get(k.slice(0, -2)) ?? []) cands.push({ c: c.replace(/ь$/, 'ь') + 'т', source: 'rule', prior: 1.2 })
  // ᠰᠠᠩ ᠤᠨ → сангийн: төгсгөлийн ᠩ-д г гарна
  if (freq && sufs.length === 1 && /ᠩ$/.test(mkey(stem))) for (const c of M2C.get(mkey(stem)) ?? []) if (/н$/.test(c)) {
    const fr = cyrFront(c), g = { gen: 'гийн', genN: 'гийн', acc: 'г', abl: harm(c, 'гаас', 'гээс', 'гоос', 'гөөс'), ins: harm(c, 'гаар', 'гээр', 'гоор', 'гөөр') }[(SUFKIND.find(([re]) => re.test(mkey(sufs[0]))) ?? [])[1]]
    if (g && freq(c + g) > 0) cands.push({ c: c + g, source: 'rule', prior: 1.9 })
  }
  // тэмээн, тоон (ᠲᠡᠮᠡᠭᠡᠨ, ᠲᠣᠭᠠᠨ)
  if (!sufs.length && /[ᠠᠡᠢᠤᠦ]ᠨ$/.test(k)) for (const c of M2C.get(k.slice(0, -1)) ?? []) if (/([аэоөуү])\1$/.test(c)) cands.push({ c: c + 'н', source: 'rule', prior: 1 })
  // Олон тоо: ᠨᠣᠮᠤᠳ → номууд
  const pl = k.match(/(ᠨᠤᠭᠤᠳ|ᠨᠦᠭᠦᠳ|ᠤᠳ|ᠦᠳ)$/)
  if (pl && !sufs.length) for (const c of [...(M2C.get(k.slice(0, pl.index)) ?? []), ...(M2C.get(k.slice(0, pl.index) + 'ᠠ') ?? []), ...(M2C.get(k.slice(0, pl.index) + 'ᠡ') ?? [])])
    for (const [b, p] of [[cyrV(c) && !cyrLV(c) ? c.slice(0, -1) : c, 1], [dropV(c), /[аэи]/.test(lastV(c)) ? 1.05 : 0.95]]) if (b) cands.push({ c: b + (cyrFront(c) ? 'үүд' : 'ууд'), source: 'rule', prior: p })
  // -чууд олон тоо: ᠡᠬᠡᠴᠦᠳ → эхчүүд
  const plc = k.match(/ᠴ[ᠤᠦ]ᠳ$/)
  if (plc && !sufs.length) for (const c of M2C.get(k.slice(0, plc.index)) ?? []) cands.push({ c: c + (cyrFront(c) ? 'чүүд' : 'чууд'), source: 'rule', prior: 1.3 })
  // -д олон тоо: ᠰᠤᠷᠤᠭᠴᠢᠳ → сурагчид, ᠢᠷᠭᠡᠳ → иргэд
  if (!sufs.length && /ᠳ$/.test(k)) {
    if (/ᠭᠴᠢᠳ$/.test(k) && !M2C.has(k.slice(0, -1))) for (const c of nounStemsRev(k)) cands.push({ c, source: 'rule', prior: 1.6 })
    for (const c of M2C.get(k.slice(0, -1)) ?? []) cands.push({ c: /[чжш]$/.test(c) ? c + 'ид' : cyrV(c) ? c + 'д' : c + 'ид', source: 'rule', prior: /ᠢ$/.test(k.slice(0, -1)) ? 1.2 : 0.8 })
    for (const c of M2C.get(k.slice(0, -1) + 'ᠨ') ?? []) if (/н$/.test(c)) cands.push({ c: c.slice(0, -1) + 'д', source: 'rule', prior: 0.95 })
  }
  if (!sufs.length) for (const x of verbToCyr(k)) cands.push({ c: x.c, source: 'rule', prior: 1.8 - x.i * 0.05 })
  // Үйлдэгч нэр ᠰᠢᠭᠦᠭᠴᠢ → шүүгч; -х: ᠡᠮᠦᠨᠡᠬᠢ → өмнөх
  if (!sufs.length && /ᠭᠴᠢ$/.test(k) && !M2C.has(k)) for (const c of nounStemsRev(k)) cands.push({ c, source: 'rule', prior: 1.6 })
  if (!sufs.length && /ᠬᠢ$/.test(k)) for (const c of M2C.get(k.slice(0, -2)) ?? []) cands.push({ c: c + 'х', source: 'rule', prior: 1.2 })
  // цайны, хонины, сарны, ярианы: далд н-тэй харьяалах (бодит хэрэглээтэй бол)
  if (freq && sufs.length && /^(ᠶᠢᠨ|ᠢᠨ|ᠤᠨ|ᠦᠨ)$/.test(mkey(sufs[0]))) for (const c of M2C.get(mkey(stem)) ?? []) {
    const n = (cyrFront(c) ? 'ний' : 'ны'), tl = sufs.length === 2 && mkey(sufs[1]).match(/^(ᠪ[ᠠᠡ]ᠨ|ᠢᠶ[ᠠᠡ]ᠨ)$/) ? 'х' + harm(c, 'аа', 'ээ', 'оо', 'өө') : sufs.length === 1 ? '' : null
    if (tl !== null) for (const x of [c + n, c.replace(/ь$/, 'и') + n]) { const y = x + (tl && 'н' + tl); if (freq(y) > 0 && mkey(convertWord(y, null).to) === k) cands.push({ c: y, source: 'rule', prior: 1.9 }) }
  }
  // -хдаа: ᠪᠠᠢᠬᠤ ᠳᠠᠭᠠᠨ → байхдаа; гээгддэг эгшиг: хүүхэдэд → хүүхдэд, театрийн → театрын
  if (freq && sufs.length) for (const x of cands.slice()) {
    const v = [x.c.replace(/х[аэоө]д([аэоө])\1$/, 'хд$1$1'), x.c.replace(/([^аэоөуүийяеёю])[аэоө]([^аэоөуүийяеёю][аэоө]д(?:[аэоө]{2})?)$/, '$1$2'), x.c.replace(/ийн$/, 'ын'), x.c.replace(/([аэоө])\1гүй$/, '$1гүй'), x.c.replace(/([аоэө])\1г\1\1с$/, '$1$1н$1$1с'), x.c.replace(/т([аэоө])\1$/, 'д$1$1')]
    for (const c of v) if (c !== x.c && freq(c) > 0) cands.push({ c, source: 'rule', prior: x.prior - 0.3 })
  }
  if (!cands.length) {
    // Тольд олдоогүй: үсэг үсгээр нь таамаглана (нөхцлийг дүрмээр)
    const [st, ...sf] = piece.split(NN)
    const g = rbest(st, freq)
    const nf = sf.length ? nounToCyr([g], sf) : []
    const w = sf.length ? nf.slice(0, 6).find((c) => sameScript(c, k)) ?? nf[0] ?? g + ' ' + sf.map(rguess).join(' ') : g
    const vw = verified(w, k, freq)
    // люксембург, процессын, георгий: харь үгийн хувилбараас бодит хэрэглээтэйг нь сонгоно
    let to = vw !== w ? vw : byFreq(w, freq)
    if (freq) for (const x of [/.{4}[лнрст]$/.test(to) ? to + 'ь' : to, to.replace(/ийн$/, 'ын'), to.replace(/ын$/, 'ийн'), to.replace(/ийг$/, 'ыг'), to.replace(/и$/, 'ий'), to.replace(/ийн$/, 'гийн')]) if ((freq(x) ?? 0) > (freq(to) ?? 0)) to = x
    return { to, source: 'guess', alternatives: [] }
  }
  const score = (x) => freq ? Math.log1p(freq(x.c) ?? 0) * 2 + x.prior : x.prior
  const seen = new Set()
  const uniq = cands.filter((x) => !seen.has(x.c) && seen.add(x.c)).sort((a, b) => score(b) - score(a))
  const top = verified(uniq[0].c, k, freq)
  if (top !== uniq[0].c) uniq.unshift({ c: top, source: 'rule' })
  return { to: uniq[0].c, source: uniq[0].source, alternatives: uniq.slice(1, 4).map((x) => x.c) }
}

const MWORD = /[\u1820-\u18AF][\u180A-\u180F\u1820-\u18AF\u202F\u200C\u200D]*/g
const CPUNCT = { '᠂': ',', '᠃': '.', '᠄': ':', '᠁': '…' }
const cpunct = (s) => s.replace(/[᠂᠃᠄᠁]/g, (c) => CPUNCT[c])

/**
 * Монгол бичгийн бичвэрийг кирилл рүү хөрвүүлнэ.
 * @param {string} text
 * @param {{details?: boolean, freq?: (word: string) => number}} [opts]
 *   freq: кирилл үгийн давтамж (байвал хэд хэдэн боломжит хэлбэрээс зөвийг нь илүү сайн сонгоно)
 */
const HYPH_NAME = /(?<![А-ЯЁӨҮа-яёөү])(говь алтай|замын үүд|баян өлгий|улаан үд|дархан уул(?=\S* айм)|хан уул(?=\S* дүүр)|говь сүмбэр(?=\S* айм))/gi
// Монгол бичигт том үсэг байхгүй: Монгол, Орос, Улсын Их Хурал зэрэг нэрийг жагсаалтаар (scripts/build-caps.py) томруулна.
// caps: "орос" үг өөрөө, "монгол улсын" өмнөх үгийн дараа, "өвөр>монгол" дараагийн үгийн өмнө, "!…" тэр хөрштэй жижиг, "-…" нөхцөлтэй ч жижиг
const CAP_SUF = /^(ын|ийн|ы|ий|ыг|ийг|н|г|т|д|ад|эд|од|өд|аас|ээс|оос|өөс|аар|ээр|оор|өөр|тай|тэй|той|руу|рүү|гийн|гийг|чууд|чүүд|чуудын|чүүдийн)$/
// Нийлмэл монгол нэр: Болорсайхан, Батзэвэг, Эрхэмбаатарын
const NAME_WORD = new RegExp('^(?!наранцэцэг)(?:алтан|амар|ариун|ануу|анх|ар|ариу|бадам|баатар|базар|балдан|барс|бат|батбаяр|баян|баяр|билгүүн|болд|болор|буд|булган|буян|бямба|галт|ган|ганбаатар|ганзориг|гантулга|гэрэл|дава|даваа|дагва|даш|дамдин|доной|дорж|дэлгэр|дэмбэрэл|жавхлан|жамъян|жамба|жаргал|лувсан|лхагва|магнай|мөнх|мядаг|мягмар|нандин|наран|нацаг|ням|нямаа|номин|номун|од|одон|оргил|отгон|оюун|оюу|өлзий|өнөр|өсөх|пүрэв|равдан|саран|саруул|содном|солонго|сон|соёл|сүх|сэргэлэн|тогтох|төгс|төмөр|төр|түвшин|түмэн|уран|уян|үүрийн|улаан|хатан|хишиг|хулан|хүрэл|цагаан|цогт|цэвээн|цэдэн|цэнд|цэрэн|цэцэг|чулуун|чимэд|чин|шинэ|шүрэн|эрдэнэ|энх|эрхэм|эрхэс|янжин|золжаргал|зол|золбоо|ихэр|тэгш|туяа|уртнасан|хандсүрэн|жигжид|галсан|гомбо|гончиг|гүн|дугар|ишдорж|лодой|мижид|ойдов|очир|пунцаг|рэнцэн|самдан|сампил|сандаг|сэнгэ|тогоо|цэнгэл|цэвэг|чойжил|шарав|ядам)(?:баатар|баяр|болд|болор|бат|билэг|билэгт|булаг|гэрэл|дорж|дулам|дэлгэр|жаргал|зориг|зул|зэвэг|мөнх|мандал|маа|нар|наран|өлзий|сайхан|санаа|сүрэн|сүх|сэцэн|тогтох|төгс|төмөр|тулга|туул|туяа|түвшин|уул|уяа|уянга|үүл|хүү|хуяг|цацрал|цогт|цоож|цэнгэл|цэрэн|цэцэг|чимэг|чулуун|чулуу|шүр|эрдэнэ|энх|очир|рагчаа|жав|сүрэнхорол|хорол|ханд|лхам|лхагва|самбуу|дагва|даваа|пүрэв|нямбуу|шагдар|дэмбэрэл|бямба|насан|өнөр|алтай|хишиг|хүрэл|жин|учрал|уран|мөрөн|пил|санжаа|хайрхан|сувд|солонго|сарнай|номин|хулан|гэрэлт|дарь|батор|сум|сүм|вандан|намжил|нямаа|аюуш)(?:ын|ийн|ы|ий|н|ыг|ийг|г|д|т|аас|ээс|оос|өөс|аар|ээр|оор|өөр|тай|тэй|той|гийн|гийг)?$')
function capStem(w, caps) {
  if (w.length > 5 && NAME_WORD.test(w)) return true
  if (caps.has(w)) return true
  if (caps.has('-' + w)) return false
  for (let j = 4; j < w.length; j++) if (caps.has(w.slice(0, j)) && CAP_SUF.test(w.slice(j))) return true
  return false
}
// Албан байгууллага, тушаалын нэрийн эхний үг: Ерөнхий сайд, Улсын ерөнхий прокурор, Гадаад харилцааны яам
const OFFICIAL = /^(ерөнхий сайд|(элчин|шадар) сайд|(сангийн|боловсролын|соёлын|батлан хамгаалахын|гадаад харилцааны|эрүүл мэндийн|эрчим хүчний|хууль зүйн) (сайд|яам)|улсын (ерөнхий прокурор|дээд шүүх|бүртгэлийн ерөнхий|онцгой комисс)|(сонгуулийн|цагдаагийн|татварын|гаалийн|тагнуулын) ерөнхий|онцгой байдлын (ерөнхий|газ)|(ардын|ардчилсан) нам(?!тар)|төрийн (шагнал|албаны зөвлөл)|европын (холбоо|комисс)|үндэсний (статистикийн хороо|аюулгүй байдлын зөвлөл|баялгийн сан)|(сонгинохайрхан|баянзүрх|баянгол|сүхбаатар|чингэлтэй|налайх|багануур|багахангай) дүүр)/
function capNames(text, caps) {
  const T = [...text.matchAll(/[А-Яа-яӨөҮүЁё]+(?:-[А-Яа-яӨөҮүЁё]+)*/g)]
  const next = (a, b) => a && b && text.slice(a.index + a[0].length, b.index) === ' '
  let out = '', at = 0
  T.forEach((m, i) => {
    const w = m[0]
    if (w.length < 2 || w !== w.toLowerCase()) return
    const a = next(T[i - 1], m) ? T[i - 1][0].toLowerCase() : '', b = next(m, T[i + 1]) ? T[i + 1][0].toLowerCase() : ''
    const p = a && a + ' ' + w, n = b && w + '>' + b
    // Албан нэр: Улсын Их Хурал, Засгийн газар, Монгол Улс
    const off = OFFICIAL.test([w, b, next(T[i + 1], T[i + 2]) ? T[i + 2][0].toLowerCase() : ''].join(' ')) || (/^ерөнхийлөг(ч|чийн|чийг|чид|чөө|чөөс|чтэй|чөөр)$/.test(w) && a !== 'дэд') || (w === 'засгийн' && /^газ[ар]/.test(b)) || (/^хурал|^хурл/.test(w) && a === 'их' && T[i - 2]?.[0].toLowerCase() === 'улсын') || (/^улс(?!төр)/.test(w) && a === 'монгол') || (w === 'улсын' && b === 'их' && /^хур/i.test(T[i + 2]?.[0] ?? '')) || (w === 'их' && a === 'улсын' && /^хур/.test(b))
    if (!off && !caps.has(p) && !caps.has(n) && !(capStem(w, caps) && !caps.has('!' + p) && !caps.has('!' + n))) return
    out += text.slice(at, m.index) + w[0].toUpperCase()
    at = m.index + 1
  })
  return out + text.slice(at)
}
const LOAN_CAP = new RegExp(`^(?:${[...LOAN_NAMES].map((w) => w.toLowerCase()).join('|')})(?:[ыи]?й?[нг]|г?ийн|т|д|т[аэо]й|г?аас|ээс|оос|г?аар|ээр|оор)?$`)
function capResult(r, caps) {
  r.text = capNames(r.text, caps).replace(/(?<![А-Яа-яӨөҮүЁё])[а-яөүё]{4,}/g, (w) => { const m = LOAN_CAP.exec(w); return m ? w[0].toUpperCase() + w.slice(1) : w })
  const low = r.text.toLowerCase()
  let at = 0
  r.words = r.words.map((w) => {
    const i = low.indexOf(w.to.toLowerCase(), at)
    if (i < 0) return w
    at = i + w.to.length
    return { ...w, to: r.text.slice(i, at) }
  })
  return r
}
// Тоо, хашилт, товчлолын ард залгах нөхцөлийн эгшгийг тааруулна: 21:20-оор, “толбо”-той, ОХУ-ыг, “хууль”-ийг
const DIGIT_H = { 1: 'э', 2: 'о', 3: 'а', 4: 'ө', 5: 'а', 6: 'а', 7: 'о', 8: 'а', 9: 'ө', '00': 'а', 10: 'а', 20: 'о', 30: 'а', 40: 'ө', 50: 'а', 60: 'а', 70: 'а', 80: 'а', 90: 'э' }
function attachHarm(before, sa) {
  const q = before.match(/([а-яёөү]+)["”»]$/i)?.[1].toLowerCase(), d = before.match(/(\d?\d)$/)?.[1], ab = before.match(/[А-ЯЁӨҮ]{2,}$/)?.[0]
  if (sa === 'г') {
    if (q) return /[аэоөуүыияеё]й?$/.test(q) ? 'г' : cyrFront(q) || /[жчшгкь]$/.test(q) ? 'ийг' : 'ыг'
    if (ab) return /[АОУ][^ЭӨҮИЯЕЮЁ]?$|^(УИХ|НҮБ)$/.test(ab) ? (/[АО]$/.test(ab) ? 'г' : 'ыг') : /[ЭӨҮИЯЕЮЁ]$/.test(ab) ? 'г' : 'ийг'
    return sa
  }
  const m = sa.match(/^(т?)(аас|ээс|аар|ээр|ай|эй)$/)
  if (!m) return sa
  const v = q ? harm(q, 'а', 'э', 'о', 'ө') : d ? DIGIT_H[d] ?? DIGIT_H[d.at(-1)] : null
  if (!v) return sa
  return m[1] ? 'т' + (v === 'ө' ? 'э' : v) + 'й' : v + v + m[2].at(-1)
}
export function fromMongolScript(text, opts = {}) {
  text = String(text).replace(/\u00AD/g, '')
  if (!M2C) buildReverse()
  // Нөхцлийг энгийн зайгаар тусгаарласан бол нарийн зайгаар солино: ᠬᠣᠲᠠ ᠳᠤ → ᠬᠣᠲᠠ\u202Fᠳᠤ
  // Нарийн зай хэрэглэсэн текстэд энгийн зай нь жинхэнэ зай: үеэ даган, ажиллагаа түр
  if (!text.includes(NN)) text = text.replace(/(?<=[\u1820-\u18AF\u180B-\u180F]) ([\u1820-\u18AF\u180B-\u180F]+)(?=[^\u1800-\u18AF\u202F]|$)/g, (x, suf) =>
    !/^(ᠣ|ᠲᠦᠷ$)/.test(suf) && SUFKIND.some(([re]) => re.test(mkey(suf))) ? NN + suf : x) // ᠣᠨ (он) нь ᠤᠨ, ᠲᠦᠷ (түр) нь ᠲᠤᠷ нөхцөл биш
  const freq = opts.freq
  const words = []
  let out = '', last = 0, sentStart = true, prev = null
  for (const mt of text.matchAll(MWORD)) {
    const gap = cpunct(text.slice(last, mt.index))
    // Тоо, товчилсон үгийн ард залгасан нөхцөл: 2019\u202Fᠦ → 2019-ийн, ЦЕГ\u202Fᠤ → ЦЕГ-ын
    let sa = /\u202F$/.test(gap) && /([0-9A-Za-zА-ЯЁӨҮ%)"”»']|Вт|кг|км)\u202F$/.test(out + gap) && SUF_BACK[mkey(mt[0])]
    if (sa === 'ийн' && mkey(mt[0]) === 'ᠶᠢᠨ' && /([^0-9А-ЯЁӨҮ]|[АОУЭӨҮИ])\u202F$/.test(out + gap)) sa = 'гийн' // A-гийн, УЕФА-гийн
    const abbrGen = sa === 'гийн'
    if (sa) sa = attachHarm(out + gap.slice(0, -1), sa)
    // Эгшгээр төгссөн товчлолын ард: НАХЯ-ны
    if (sa && !abbrGen && /[АЭОӨУҮЯЕИЫ]\u202F$/.test(out + gap)) sa = /У\u202F$/.test(out + gap) ? (/^(ын|ийн)$/.test(sa) ? 'ын' : sa) : /О\u202F$/.test(out + gap) && sa === 'ийн' ? 'гийн' : { ын: 'ны', ийн: 'ний' }[sa] ?? sa // АНУ-ын, НАТО-гийн
    // Огноо: 12-ны өдөр, 1-ний
    if (sa && /^(ын|ийн)$/.test(sa) && /(^|\D)([12]?\d|3[01])\u202F$/.test(out + gap)) sa = /(^|\D)([12]?[149]|)\u202F$/.test(out + gap) ? 'ний' : 'ны'
    if (sa && /сарын \d{1,2}\u202F$/i.test(out + gap)) sa = { д: 'нд', аас: 'наас', ээс: 'нээс', г: /[149]\u202F$/.test(out + gap) ? 'нийг' : 'ныг', ыг: 'ныг', ийг: 'нийг' }[sa] ?? sa // сарын 30-нд, 1-нээс
    if (sa) {
      out += gap.slice(0, -1) + '-' + sa
      last = mt.index + mt[0].length
      words.push({ start: mt.index, end: last, word: mt[0], to: sa, source: 'rule', alternatives: [] })
      prev = null
      sentStart = false
      continue
    }
    const prevNow = prev
    prev = null
    out += gap
    if (/[.!?]/.test(gap)) sentStart = true
    if (/[0-9A-Za-zА-ЯЁӨҮа-яёөү]/.test(gap)) sentStart = false
    // байна аа. / үгүй ээ!: сул үг, товчилсон нэр (Э.Бат) биш
    const tone = mkey(mt[0]) === 'ᠡ' && gap === ' ' && /^\s*($|[᠃᠂!?.,…](\s|$))/.test(text.slice(mt.index + mt[0].length)) && (out.match(/([а-яёөү]+) $/i) ?? [])[1]
    const initial = !tone && /^[\u1820-\u1842]$/.test(mkey(mt[0])) && text[mt.index + mt[0].length] === '᠃'
    last = mt.index + mt[0].length
    let r = reverseWord(mt[0], freq)
    // ᠪᠤᠢ асуултын төгсгөлд: вэ/бэ (в, м, н-ийн ард бэ)
    const tail = out.slice(-200), clause = tail.slice(Math.max(tail.lastIndexOf('.'), tail.lastIndexOf('!'), tail.lastIndexOf('?'), tail.lastIndexOf(',')) + 1)
    if (mkey(mt[0]) === 'ᠪᠤᠢ' && (/^\s*[?？]/.test(text.slice(mt.index + mt[0].length)) || (QWORD.test(clause) && !/[жч] $/.test(out) && !/^\s*ᠪᠣᠯ/.test(text.slice(mt.index + mt[0].length))) || /^[\s\u202F]*ᠭᠡ(ᠵᠦ|ᠬᠦ|ᠭᠰᠡᠨ|ᠰᠡᠨ)/.test(text.slice(mt.index + mt[0].length)))) r = { to: /[внм] $/.test(out) ? 'бэ' : 'вэ', source: 'rule', alternatives: [] }
    // ᠬᠤ ᠦᠭᠡᠢ → -хгүй, ᠭᠠᠷᠤᠭ᠎ᠠ ᠦᠭᠡᠢ → гараагүй, ᠠᠷᠭ᠎ᠠ ᠦᠭᠡᠢ → аргагүй
    const ug = mkey(mt[0]).match(new RegExp('^ᠦᠭᠡᠢ(?:' + NN + '(.+))?$')), ugs = ug && (ug[1] ? { ᠪᠡᠷ: 'гээр', ᠡᠴᠡ: 'гээс', ᠢ: 'г', ᠶᠢ: 'г', ᠢᠨ: 'н', ᠶᠢᠨ: 'н', ᠳᠦ: 'д', ᠲᠡᠢ: 'тэй' }[ug[1]] : '')
    if (ug && ugs !== undefined && prevNow && gap === ' ') {
      let merged = null
      if (/х$/.test(prevNow.to)) merged = prevNow.to.replace(/чих[аэоө]х$/, 'чих') + 'гүй' // хийчихгүй
      else {
        const vs = /ᠭ[ᠠᠡ]$/.test(prevNow.k) ? verbToCyr(prevNow.k + 'ᠦᠭᠡᠢ').map((x) => x.c) : []
        const sc = (c) => freq ? freq(c) ?? 0 : 0
        if (vs.length) merged = [...vs, prevNow.to + 'гүй'].sort((a, b) => sc(b) - sc(a))[0]
        else if (freq && revWords(prevNow.k + ' ᠦᠭᠡᠢ')) merged = [...revWords(prevNow.k + ' ᠦᠭᠡᠢ'), prevNow.to + 'гүй'].sort((a, b) => sc(b) - sc(a))[0]
        else if (/ᠯ$/.test(prevNow.k) && !M2C.has(prevNow.k) && verbToCyr(prevNow.k + 'ᠦᠭᠡᠢ').length) merged = verbToCyr(prevNow.k + 'ᠦᠭᠡᠢ').map((x) => x.c).sort((a, b) => sc(b) - sc(a))[0] // хийлгүй
        else if (/ᠭᠰ[ᠠᠡ]ᠨ$/.test(prevNow.k) && /с[аэоө]н$/.test(prevNow.to)) { // байсангүй, бүтээгүй
          const b = prevNow.to.slice(0, -3), a = b + (/([аэоөуү])\1$/.test(b) ? '' : prevNow.to.at(-2).repeat(2)) + 'гүй', n = prevNow.to + 'гүй'
          const w = !freq ? (/([аэоөуү])\1$/.test(b) ? a : n) : /чихс[аэоө]н$/.test(prevNow.to) || sc(n) > 0 && !(sc(a) > sc(n) && /([аэоөуү])\1$/.test(b)) ? n : a // хэлсэнгүй; үндэс нь урт эгшигтэй бол тараагүй
          if (sc(w) > 0 || !freq || /чихс[аэоө]н$/.test(prevNow.to)) merged = w
        }
        else if (/ᠳ[ᠠᠡ]ᠭ$/.test(prevNow.k)) merged = prevNow.to + 'гүй' // болдоггүй
        // Нэр + ᠦᠭᠡᠢ → -гүй (боломжгүй); "ч үгүй", "эсвэл үгүй" тусдаа
        else if (freq && /ᠠᠢ$/.test(prevNow.k) && /ая$/.test(prevNow.to) && sc(prevNow.to.replace(/я$/, 'йгүй')) > 0) merged = prevNow.to.replace(/я$/, 'йгүй') // сайгүй
        else if ((prevNow.source !== 'guess' || (freq?.(prevNow.to.toLowerCase() + 'гүй') > 0)) && !/ᠭᠰ[ᠠᠡ]ᠨ$/.test(prevNow.k) && !REV_FIX[prevNow.k] && (opts.freq ? (opts.freq(prevNow.to.toLowerCase() + 'гүй') ?? 0) > 0 : true)) merged = prevNow.to + 'гүй'
        else if (prevNow.source === 'guess' && /^[а-яөүё]/.test(prevNow.to)) merged = prevNow.to.replace(/ши$/, 'ш') + 'гүй' // салши үгүй биш, салшгүй
      }
      if (merged) {
        merged += ugs
        const cap = /^[А-ЯЁӨҮ]/.test(out.slice(prevNow.at))
        out = out.slice(0, prevNow.at)
        const w0 = words.pop()
        last = mt.index + mt[0].length
        const to = cap ? merged[0].toUpperCase() + merged.slice(1) : merged
        words.push({ start: w0.start, end: last, word: w0.word + ' ' + mt[0], to, source: 'rule', alternatives: [] })
        out += to
        continue
      }
    }
    if (tone) r = { to: harm(tone.toLowerCase(), 'аа', 'ээ', 'оо', 'өө'), source: 'rule', alternatives: [] }
    if (initial) r = { to: rguess(mt[0]).toUpperCase(), source: 'abbr', alternatives: [] }
    // Ижил бичлэгтэй үгсийг орчноор нь ялгана
    const pw = (out.slice(-60).match(/([а-яёөү]+)[\s\u202F]*$/i) ?? [])[1]?.toLowerCase() ?? ''
    const after = text.slice(mt.index + mt[0].length)
    const pick = (c, why) => { if (why && r.to !== c) r = { ...r, to: c, source: 'rule', alternatives: [r.to, ...r.alternatives.filter((x) => x !== c)] } }
    const mk = mkey(mt[0])
    const ya = /^(.+?)([аяе]?)(ийг|ийн|ын|ыг|аас|аар)$/.exec(r.to), yn = ya && ['а', 'я', 'е'].map((v) => ya[1] + v).find((x) => (!ya[2] || x.endsWith(ya[2])) && NAME_YA.has(x)) // Настягийн, Еховагаас
    if (yn) pick(yn + 'г' + (/г$/.test(ya[3]) ? '' : /н$/.test(ya[3]) ? 'ийн' : ya[3]), true)
    if (r.source === 'rule' && !hasLoan(r.to)) pick(r.alternatives.find(hasLoan), r.alternatives.some(hasLoan)) // бокалаа (боклаа биш)
    // Гээгдэх эгшиг: эрхтний, эрсдлийг (эрхтэний, эрсдэлийг биш) — хэрэглээнд байгаа хэлбэрийг
    const sy = opts.freq && /^(rule|guess)$/.test(r.source) && /^(.+[бвгджзклмнрстхцчш])[аэоө]([лнргмсд](?:ын|ийн|н?ы|н?ий|ний?г|ыг|ийг|аас|ээс|оос|өөс|аар|ээр|оор|өөр|аа|ээ|оо|өө))$/i.exec(r.to)
    if (sy && opts.freq((sy[1] + sy[2]).toLowerCase()) >= Math.max(20, 8 * (opts.freq(r.to.toLowerCase()) ?? 0))) pick(sy[1] + sy[2], true)
    if (/ь(ууд|үүд)/.test(r.to)) pick(r.to.replace(/ь(ууд|үүд)(ийн|ийг|ээс|ээр|эд|тэй)?/, (x, a, b) => 'иуд' + ({ ийн: 'ын', ийг: 'ыг', ээс: 'аас', ээр: 'аар', эд: 'ад', тэй: 'тай' }[b] ?? '')), true) // кабелиуд
    if (/^мурий(?=г|д|н|т)/i.test(r.to)) pick(r.to.replace(/ий/, 'уй'), true) // муруйг
    if (/^ᠭᠧᠨ[\s\u202F]ᠦ$/.test(mt[0])) pick('генийн', true)
    if (/^загал(?:д|ын|аар|аас)?$/i.test(r.to) && !/^[\s\u202F]*(ᠮᠣᠷᠢ|ᠦᠬᠡᠷ|ᠰᠢᠪᠠᠭᠤ|ᠠᠳᠤᠭᠤ|ᠵᠡᠭᠡᠷᠳᠡ|ᠪᠤᠭᠤ)/.test(after)) pick(r.to.replace(/загал/i, 'заал'), true) // спорт заал; загал морь
    // Даваа гараг ↔ Ангараг гариг
    if (/^гар[аи]г(?!уй)/i.test(r.to)) pick(r.to.replace(/(?<=^г)ар[аи]г/i, /^(даваа|мягмар|лхагва|пүрэв|баасан|бямба|ням|дэх|дахь|ямар|энэ|тэр)$/.test(pw) ? 'араг' : 'ариг'), true)
    // Хүний нэр: Эрдэнэсүрэнгийн, Сүхрагчаагийн, Должинмаагаас
    if (/.{3}сүр(н|эн)ий(г|н)$/.test(r.to)) pick(r.to.replace(/сүрэ?н(ий[гн])$/, 'сүрэнг$1'), true)
    else if (/.{2}(рагчаа|[нвлгд]маа)(ний|ны)н?$/.test(r.to)) pick(r.to.replace(/(ний|ны)н?$/, 'гийн'), true)
    if (/.{2}баатрийн$/.test(r.to)) pick(r.to.replace(/рийн$/, 'арын'), true)
    if (/.{3}зэвгийн$/.test(r.to)) pick(r.to.replace(/гийн$/, 'эгийн'), true)
    if (/^төвшн?и?н?/.test(r.to)) pick(r.to.replace('төв', 'түв'), true) // хэвлэлд түвшин
    if (/^баржээ$/.test(r.to) && mk.startsWith('ᠪᠠᠷᠢ')) pick('барьжээ', true)
    if (/^шоро[но]д$/i.test(r.to) && mk.startsWith('ᠰᠢᠷᠤᠢ')) pick(r.to.slice(0, -2) + 'онд', true)
    if (mk === 'ᠠᠮᠠ ᠶᠢ') pick('амыг', true)
    if (mt[0].startsWith('ᠤᠷᠤᠯᠳ') && /^оролд/i.test(r.to)) pick('ур' + r.to.slice(2).replace(/о/g, 'а'), true) // уралдагч, оролдогч
    if (r.to === 'дарааных') pick('дараагийнх', true)
    if (r.to === 'дотнын') pick('дотны', true)
    if (/^номянээний$/i.test(r.to)) pick('Номингийн', true)
    if (/^нутагийнх/.test(r.to)) pick(r.to.replace('таг', 'тг'), true)
    if (/.ууд?н$|.үүн$/.test(r.to) && /[\u202F ]ᠶᠢᠨ$/.test(mk)) pick(r.to + (/үүн$/.test(r.to) ? 'ий' : 'ы'), true) // даавууны, сүүний
    if (/^шуудайн$/.test(r.to)) pick('шуудайны', true)
    if (/иад$/.test(r.to) && /ᠢᠶ\u180E?ᠠ[\u202F ][ᠳᠲ]ᠤ$/.test(mk)) pick(r.to.slice(0, -1) + 'нд', true) // ярианд, тарианд
    // ᠬᠤᠭᠤᠴᠠᠭ᠎ᠠ ᠳᠤ: хугацаанд; хугацаад биш
    if (/ᠭ[ᠠᠡ][\u202F ][ᠳᠲ][ᠤᠦ]$/.test(mk) && /(аа|ээ|оо|өө)д$/.test(r.to)) pick(r.to.slice(0, -1) + 'нд', true)
    if (mk === 'ᠯᠠ' && /^\s*(ᠠᠰᠠᠭ|ᠨᠤᠭᠤᠳ)/.test(after)) pick('лаа', true)
    else if (/^ᠯ[ᠠᠡ]$/.test(mk) && /(на|нэ|но|нө|сан|сэн|сон|сөн|даг|дэг|дог|дөг|гүй|юм)$/.test(pw) && /^\s*($|[᠃!?.…])/.test(after)) pick('лээ', true) // гэнэ лээ, байна лээ
    // ᠳᠠᠷᠤᠭ᠎ᠠ: "ирсний дараа", "жилийн дараа", "дараа нь" ↔ "хотын дарга"
    // Их Хурлын дарга, дарга Д.Бат
    if (mk === 'ᠳᠠᠷᠤᠭᠠ' && (/их хурлын $/i.test(out) || /^\s*[\u1820-\u1842]{1,2}᠃/.test(after))) pick('дарга', true)
    else if (mk === 'ᠳᠠᠷᠤᠭᠠ') pick('дараа', /(с|сн|х)(ы|ий|ний|ны)$|^(хоногийн|жилийн|сарын|өдрийн|цагийн|минутын|хоног|жил|сар|өдөр|цаг|минут|үүний|түүний|үүнээс|үйлдлийн|хурлын|тоглолтын|сонгуулийн|арга|хэмжээний)$/.test(pw) || /^[\s]*ᠨᠢ/.test(after))
    if (mk === 'ᠳᠠᠷᠤᠭᠠ' + NN + 'ᠶᠢᠨ' || mk === 'ᠳᠠᠷᠤᠭᠠ' + NN + 'ᠢᠨ') pick(!/(ын|ийн|ны|ний|гийн)$/.test(pw) && /^\s*(ᠵᠢᠯ|ᠰᠠᠷ|ᠡᠳᠦᠷ|ᠥᠳᠦᠷ|ᠤᠳᠠᠭ|ᠳᠣᠯᠤᠭ|ᠬᠣᠨᠤᠭ|ᠴᠠᠭ|ᠦᠶ᠎ᠡ|ᠲᠣᠭᠯᠠᠯᠲᠠ|ᠠᠯᠬᠤᠮ)/.test(after) ? 'дараагийн' : 'даргын', true) // дараагийн жил (хуучин бичлэг) ↔ хотын даргын
    if (mt[0] === 'ᠴᠠᠭ ᠲᠠᠭᠠᠨ' || mt[0] === 'ᠴᠠᠭ\u202Fᠲᠠᠭᠠᠨ') pick('цагтаа', true)
    // ᠲᠠᠨ᠎ᠤ → танай (ᠲᠠᠨ ᠤ → таны)
    if (mt[0] === 'ᠲᠠᠨ\u180Eᠤ') pick('танай', true)
    // ᠡᠪᠦᠭᠡ: өвөг дээдэс ↔ өвөө
    if (mk === 'ᠡᠪᠦᠭᠡ') pick(/^\s*(ᠳᠡᠭᠡᠳᠦ|ᠡᠴᠢᠭᠡ)/.test(after) ? 'өвөг' : 'өвөө', true)
    if (/^ᠡᠪᠦᠭᠡ[\u202F ]?ᠡᠴᠡ$/.test(mk) && /^\s*(ᠡᠭᠦᠰ|ᠤᠯᠠᠮᠵᠢ|ᠰᠠᠯᠪᠤᠷᠢ|ᠭᠠᠷᠤᠯ)/.test(after)) pick('өвгөөс', true)
    if (mk === 'ᠳᠠᠭᠠᠨ') pick('даган', !/^\s*ᠴ[ᠤᠦ]/.test(after)) // үеэ даган; даан ч
    if (/^ᠰᠠᠢᠨ[\u202F ]ᠤ$/.test(mk)) pick('сайны', !/^\s*ᠨᠢᠷᠤᠭᠤ/.test(after)) // Саяны нуруу биш бол
    if (mk === 'ᠡᠭᠦᠯᠡᠨ') pick('эгүүлэн', /^\s*(ᠲᠠᠲᠠ|ᠠᠪ|ᠡᠷᠭ|ᠥᠭ)/.test(after)) // эгүүлэн татах
    // ᠤᠷᠢᠳᠠ: урьд нь, урьд өмнө ↔ урд
    if (mk === 'ᠤᠷᠢᠳᠠ') pick('урьд', /^\s*(ᠨᠢ|ᠡᠮᠦᠨ|ᠥᠮᠦᠨ|ᠰᠥᠨᠢ|ᠡᠳᠦᠷ|ᠥᠳᠦᠷ|ᠣᠷᠣᠢ)/.test(after))
    // ᠤᠷᠤᠭᠤ: өмнөх үгийн эгшиг, сүүлийн р-ээр руу/рүү/луу/лүү
    if (/^ᠤᠷᠤᠭᠤ[\u202F ]ᠪ[ᠠᠡ]ᠨ$/.test(mk) && pw) pick((/р$/.test(pw) ? 'л' : 'р') + (cyrFront(pw) ? 'үүгээ' : 'уугаа'), true)
    if (mk === 'ᠤᠷᠤᠭᠤ' && pw) pick((/р$/.test(pw) ? 'л' : 'р') + (cyrFront(pw) ? 'үү' : 'уу'), true)
    // ᠪᠤᠢ: "хийж буй" ↔ "асуудал бий"
    if (mk === 'ᠪᠤᠢ' && r.to !== 'вэ' && r.to !== 'бэ') pick((/.[жч]$/.test(pw) || (pw === 'хүрээлэн' && /^\s/.test(after)) || (/.{2}([аэоө]?[дт]|.[аэоө]н)$/.test(pw) && !/^(надад|танд|чамд|түүнд|бидэнд|тэдэнд|манайд|танайд)$/.test(pw) && /^\s[\u1820-\u1842]/.test(after) && !/^\s*(ᠭᠡ|ᠴᠤ|ᠴᠦ|ᠤᠤ|ᠦᠦ|ᠶᠤᠮ|ᠪᠠᠢ)/.test(after))) && !/^\s*ᠪᠣᠯ/.test(after) ? 'буй' : 'бий', true)
    const to = sentStart ? r.to.charAt(0).toUpperCase() + r.to.slice(1) : r.to
    sentStart = false
    words.push({ start: mt.index, end: last, word: mt[0], ...r, to })
    prev = { at: out.length, to: r.to, k: mkey(mt[0]), source: r.source }
    out += to
  }
  out += cpunct(text.slice(last))
  // Зураастай газрын нэр: Говь-Алтай, Замын-Үүд, Дархан-Уул аймаг
  if (!opts.details) out = _hyphNames(out)
  return opts.details ? { text: out, words } : out
}

export default { toMongolScript, fromMongolScript }
// Тест/хэмжилтэд зориулсан дотоод хэсэг
export const _hyphNames = (s) => s.replace(HYPH_NAME, (x) => x.split(' ').map((w) => w[0].toUpperCase() + w.slice(1)).join('-'))
for (const w of [...LOANS, ...LOAN_NAMES]) {
  const c = w.toLowerCase(), m = /^(.+?)ь?я$/.exec(c)
  if (c === 'зонд') C2M.set(c, ['ᠽᠣᠨᠳ'])
  if (/ид$/.test(c) && !C2M.has(c)) C2M.set(c, [toMongolScript(c.slice(0, -1)) + 'ᠳ']) // плазмид: -д нь нөхцөл биш
  if (!C2M.has(c)) C2M.set(c, [m && !/[аоуэиөүеёюя]$/.test(m[1]) ? toMongolScript(m[1]) + 'ᠢᠶ᠎ᠠ' : toMongolScript(c)])
}
export const _internal = { capResult, NAME_WORD, similarRev, REVW, skel, warmUp, reset: () => { SIM = simJob = LM = null; simRevCache.clear() },  trainPairs, C2M, FQ, analyze, harmonize: (m) => harmonize(m), mkey, bare }
// -иа төгсгөлтэй нэрийн нөхцөл: Елиад, Елиагаас
for (const w of LOAN_NAMES) if (/иа$/.test(w)) {
  const l = w.toLowerCase(), b = C2M.get(l)[0]
  for (const [c, m] of [['д', 'ᠳᠤ'], ['гаас', 'ᠠᠴᠠ'], ['гаар', 'ᠢᠶᠠᠷ']]) { const x = b + NN + m; C2M.set(l + c, [x]) }
}
