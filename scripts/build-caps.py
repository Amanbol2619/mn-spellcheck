# data/caps.tsv: өгүүлбэр дунд бараг үргэлж том үсгээр бичигддэг үгс (Википедиа). Монгол бичгээс буцаахад нэрийг томруулна.
# Ажиллуулах: python scripts/build-caps.py mnwiki-….xml.bz2 data/caps.tsv   (~1 мин; дараа нь npm run pack-data)
# Мөр: "орос" үг өөрөө; "монгол улсын" өмнөх үгийн дараа; "өвөр>монгол" дараагийн үгийн өмнө; "!…" тэр хөрштэй жижиг; "-…" нөхцөлтэй ч жижиг
import bz2, collections, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SUF = 'ын|ийн|ы|ий|ыг|ийг|н|г|т|д|ад|эд|од|өд|аас|ээс|оос|өөс|аар|ээр|оор|өөр|тай|тэй|той|руу|рүү|гийн|гийг|чууд|чүүд|чуудын|чүүдийн'
WORD = re.compile(r"[А-Яа-яӨөҮүЁё]+(?:-[А-Яа-яӨөҮүЁё]+)*|[.!?:;\"“”«»()\[\]|=*#•\n—–]")
TAG = re.compile(r"<[^>]*>|&lt;.*?&gt;|\{\{[^{}]*\}\}|\[\[[^\[\]|]*\||''+|https?://\S+|&quot;")
LOW = re.compile(r'[а-яөү]{3}')
COMMON = re.compile(r'^(сум|аймаг|аймги|баг|дүүрэг|дүүрги|хот|тосгон|гол|нуур|нутаг|нутги|хүн|хүм|ба$|болон|нь$)')

# Тестийн өгүүлбэрүүдийг хасна
held = set()
for l in open(os.path.join(HERE, '../test/random-sentences.txt'), encoding='utf8'):
    w = re.findall(r'[А-Яа-яӨөҮүЁё]+', l.lower())
    for i in range(max(1, len(w) - 4)): held.add(' '.join(w[i:i + 5]))

C, L, BC, BL = (collections.Counter() for _ in range(4))
for l in bz2.open(sys.argv[1], 'rt', encoding='utf8', errors='ignore'):
    if len(l) < 60 or len(LOW.findall(l)) < 6 or (l.lstrip().startswith(('|', '{', '=', '*', '#', '!', '[[Файл', '[[File', '<')) and '<text' not in l): continue
    x = WORD.findall(TAG.sub(' ', l).replace('[[', '').replace(']]', ''))
    lw = [a.lower() for a in x]
    words = [a for a in lw if a[0].isalpha()]
    if any(' '.join(words[i:i + 5]) in held for i in range(max(0, len(words) - 4))): continue
    for i in range(1, len(x)):
        a = x[i]
        if not a[0].isalpha() or not x[i - 1][0].isalpha() or len(a) < 2 or a.isupper(): continue
        c = a[0].isupper()
        (C if c else L)[lw[i]] += 1
        (BC if c else BL)[lw[i - 1] + ' ' + lw[i]] += 1
        if i + 1 < len(x) and x[i + 1][0].isalpha(): (BC if c else BL)[lw[i] + '>' + lw[i + 1]] += 1

# Ерөнхий хэллэг: олон улсын, улсын их хэмжээний (Улсын Их Хурал-ыг код өөрөө таньдаг)
SKIP = re.compile(r'^(олон[ >]улс|улсын[ >]их$)')
head = lambda k: k.split(' ')[1] if ' ' in k else k.split('>')[0]
U = {w for w, c in C.items() if (c >= 3 and c / (c + L[w]) >= .6 or c >= 1000 and c / (c + L[w]) >= .54) and not COMMON.match(w)}
suf = re.compile('^(' + SUF + ')$')
covered = lambda w: any(w[:j] in U and suf.match(w[j:]) for j in range(4, len(w)))
V = {w for w in U if not covered(w)}
B = {k for k, c in BC.items() if c >= 5 and c / (c + BL[k]) >= .65 and head(k) not in U and not COMMON.match(head(k)) and not SKIP.match(k)}
N = {'!' + k for k, c in BL.items() if c >= 5 and c / (c + BC[k]) >= .5 and head(k) in U}
X = {'-' + w for w, c in L.items() if c >= 5 and w not in U and covered(w)}
with open(sys.argv[2], 'w', encoding='utf8', newline='\n') as f:
    for s in (V, B, N, X): f.write('\n'.join(sorted(s)) + '\n')
print(len(V), len(B), len(N), len(X))
