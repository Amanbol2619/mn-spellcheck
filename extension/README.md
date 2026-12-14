# Зөв бичиг — Chrome өргөтгөл

Facebook, Gmail, Messenger гэх мэт хаана ч бичсэн монгол текстийн үсгийн алдааг доогуур нь зурж, дарахад засах санал гаргана.
Шалгалтыг https://mn-spellcheck.onrender.com API хийнэ.

## Өөрийн Chrome дээр турших (Store-гүйгээр)

1. Chrome дээр `chrome://extensions` хуудсыг нээнэ (Edge дээр `edge://extensions`).
2. Баруун дээд буланд **Developer mode**-ийг асаана.
3. **Load unpacked** дарж энэ `extension` хавтсыг сонгоно.
4. Ямар нэг сайтад монголоор бичиж үзнэ. Кодоо өөрчилсөн бол extensions хуудаснаас ↻ (reload) дарна.

## Chrome Web Store-д нийтлэх

1. https://chrome.google.com/webstore/devconsole хаягаар орж developer бүртгэл нээнэ (нэг удаа $5).
2. **New item** → `zuv-bichig-extension-<хувилбар>.zip` файлыг оруулна. Zip-ийг үүсгэх:
   `python -c "import zipfile,os; z=zipfile.ZipFile('zuv-bichig-extension-1.0.0.zip','w',zipfile.ZIP_DEFLATED); [z.write(os.path.join(r,f), os.path.relpath(os.path.join(r,f),'extension').replace(os.sep,'/')) for r,_,fs in os.walk('extension') for f in fs if f!='README.md']"` (PowerShell-ийн Compress-Archive замыг \\-ээр бичдэг тул Store татгалздаг)
3. Store listing:
   - **Нэр:** Зөв бичиг — монгол үсгийн алдаа шалгагч
   - **Ангилал:** Productivity (Workflow & Planning) эсвэл Tools
   - **Хэл:** Mongolian
   - **Товч тайлбар:** manifest.json-ийн description
   - **Дэлгэрэнгүй тайлбар:**
     > Монголоор бичихдээ үг үсгийн алдаагаа шууд олж засаарай. Зөв бичиг өргөтгөл Facebook, Messenger, Gmail зэрэг ихэнх сайтын бичих талбарт ажиллана (Google Docs-оос бусад).
     > • Алдаатай үгийг улаанаар доогуур зурж, дарахад засах санал гаргана
     > • Чатын товчлол (бн → байна), асуух сул үг (уу/үү, вэ/бэ), латин үсэг холилдсоныг илрүүлнэ
     > • Нэр, нэр томьёогоо "Миний толь"-д нэмнэ
     > • Сайт тус бүрээр унтрааж болно
     > • Нууц үг, имэйлийн талбарыг шалгахгүй; текстийг хадгалахгүй
   - **Дэлгэцийн зураг:** 1280×800 (тест хуудас эсвэл Facebook дээр алдаа зурагдсан байдал)
   - **Жижиг зураг (promo tile):** 440×280
4. **Privacy practices:**
   - Single purpose: монгол текстийн үсгийн алдаа шалгах
   - `storage`: тохиргоо, хувийн толь хадгалах
   - `activeTab`: popup-д одоогийн сайтын нэрийг харуулж, тухайн сайтад унтраах
   - Host permission (`mn-spellcheck.onrender.com`): шалгах API руу хандах
   - Content script `<all_urls>`: аль ч сайтын бичих талбарт ажиллах
   - Data usage: "Website content" (бичиж буй текст) — зөвхөн үйлчилгээ үзүүлэхэд, зарахгүй, хадгалахгүй
   - Privacy policy URL: https://mn-spellcheck.onrender.com/privacy

## Хязгаарлалт

- Google Docs нь текстээ canvas дээр зурдаг тул ажиллахгүй.
- Нэг талбарт 20,000-аас олон тэмдэгттэй бол шалгахгүй.
- Үнэгүй сервер унтсан байвал эхний шалгалт 30–50 секунд хүлээгдэж болно (UptimeRobot сэрүүн байлгадаг).
