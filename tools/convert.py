"""Turns the saved copy of the old site into plain pages in public/. Run: python3 tools/convert.py COPY_DIR SLOTS_JSON FONTS_DIR"""
import sys, re, json, os, hashlib, shutil, html
from pathlib import Path
from urllib.parse import unquote
SRC, SLOTS, FONTS = Path(sys.argv[1]), json.load(open(sys.argv[2])), Path(sys.argv[3])
OUT = Path(__file__).resolve().parent.parent / 'public'
SITE = 'https://www.sayitwith-music.com'
man = json.load(open(SRC / 'manifest.json'))
for d in ('assets/css', 'assets/fonts', 'media', 'embeds'): (OUT / d).mkdir(parents=True, exist_ok=True)

# ---- media: same pictures, very large ones capped at 2000px ----
from PIL import Image
media = {}
for url, rel in man['map'].items():
    if not rel.startswith('media/'): continue
    name = rel[6:].replace('~mv2', ''); media[url] = '/media/' + name; dst = OUT / 'media' / name
    if dst.exists(): continue
    if name.lower().endswith(('jpg', 'jpeg', 'png')) and (SRC / rel).stat().st_size > 400_000:
        im = Image.open(SRC / rel); fmt = im.format; im.thumbnail((2000, 2000))
        im.save(dst, fmt, **({'quality': 86, 'optimize': True} if fmt == 'JPEG' else {'optimize': True}))
        if dst.stat().st_size < (SRC / rel).stat().st_size: continue
    shutil.copy(SRC / rel, dst)
EXTRA = {f'11062b_{h}~mv2.png': f'/media/11062b_{h}.png' for h in ('f4e3e7f537ff4762a1914aa14e3e36b9', '7edd292d29b34c309100535a26dc5033', '603340b7bcb14e7785c7b65b233cd9f9', 'c67939a99eaf442d95d3f851857ceedf')}  # footer icons
byid = {unquote(u.split('/')[-1]): p for u, p in media.items() if 'wixstatic' in u} | EXTRA
missing = set()
def pic(m):
    i = unquote(m[1])
    if i in byid: return byid[i]
    missing.add(i); return m[0]
def links(t):
    t = re.sub(r'https://static\.wixstatic\.com/media/((?:[\w.-]|~|%7E)+?\.(?:jpe?g|png|webp|gif|svg|avif))(?:/v1/[^"\'\s)<>]*?/(?:[\w.-]|~|%[0-9A-F]{2})+\.(?:jpe?g|png|webp|gif|avif))?', pic, t, flags=re.I)
    for u, p in media.items():
        if 'grok.me' in u: t = t.replace(u, p)
    t = re.sub(r'https?://(?:www\.sayitwith-music\.com|(?:tamayal|avaj9)\.wixstudio\.com/siwm)(/[\w./-]*)?(?=["\'#?\s&])', lambda m: (m[1] or '/').rstrip('/') or '/', t)
    for old, new in {'/about-music-curriculum': '/selbooks', '/quoterequest': '/booking-page'}.items(): t = t.replace(f'href="{old}"', f'href="{new}"')  # old draft addresses
    t = t.replace('var S="/blank-4"', 'var S="/shop"')
    return t

# ---- fonts, hosted with the site ----
def fill(m):  # pictures the old site added with a script
    tag, body = m[1], m[2]
    if re.search(r'<img[^>]*\ssrc="[^"]', body): return m[0]
    i = json.loads(html.unescape(re.search(r'data-image-info="([^"]*)"', tag)[1]))['imageData']; u = byid.get(i['uri'])
    if not u: missing.add(i['uri']); return m[0]
    fit = 'contain' if i.get('displayMode') == 'fit' else 'cover'
    return tag + re.sub(r'<img', f'<img src="{u}" loading="lazy" style="width:100%;height:100%;object-fit:{fit}"', re.sub(r'(<img[^>]*?) style="[^"]*"', r'\1', body), count=1) + '</wow-image>'
FAM = [("syne", 'syne', [400, 500, 600, 700, 800], ['Syne', 'syne']), ("outfit", 'outfit', [300, 400, 500, 600, 700], ['Outfit', 'outfit']),
       ("poppins", 'poppins', [300, 400, 500, 600, 700], ['poppins-v2', 'Poppins']), ("dm-sans", 'dm-sans', [400, 500, 600, 700], ['dm-sans', 'DM Sans']),
       ("fahkwang", 'fahkwang', [400, 700], ['fahkwang']), ("bricolage-grotesque", 'bricolage-grotesque', [400, 700], ['bricolage-grotesque']), ("wix-madefor-text", 'wix-madefor-text', [400, 500, 700], ['madefor-text', 'Madefor'])]
css = []
def face(fam, file, w): css.append(f"@font-face{{font-family:'{fam}';font-weight:{w};font-display:swap;src:url(/assets/fonts/{file}) format('woff2')}}")
def font(pkg, w):
    n = f'{pkg}-latin-{w}-normal.woff2'; shutil.copy(FONTS / pkg / 'files' / n, OUT / 'assets/fonts' / n); return n
for pkg, _, ws, fams in FAM:
    for w in ws:
        n = font(pkg, w)
        for f in fams: face(f, n, w)
    shutil.copy(FONTS / pkg / 'LICENSE', OUT / 'assets/fonts' / f'{pkg}-LICENSE.txt')
face('syne-extrabold', font('syne', 800), '400 800'); face('madefor-text-mediumbold', font('wix-madefor-text', 500), '400 700')
face('madefor-display-bold', font('wix-madefor-display', 700), '400 700')
# the owner's three uploaded fonts are weights of Outfit
allp = '\n'.join((SRC / 'pages' / f).read_text() for f in ('index.html', 'schoolinfo.html', 'about.html', 'career-paths.html', 'psychofmusic.html'))
own = {}
for hid, w in re.findall(r'(wfont_a0c786_[0-9a-f]{32})[^;"}]*?orig_outfit_(\w+)', allp): own[hid] = {'regular': 400, 'medium': 500, 'semibold': 600, 'bold': 700}[w]
for hid, w in own.items():
    face(hid, font('outfit', w), '100 900'); face('wf_' + hid[13:13 + 25], font('outfit', w), '100 900')
(OUT / 'assets/fonts-embed.css').write_text('\n'.join(css))
for w in (500, 600, 800): css = [c for c in css if not re.search(rf"family:'(?:Syne|syne)';font-weight:{w};", c)]
(OUT / 'assets/fonts.css').write_text('\n'.join(css))
print('own fonts', own)

# ---- typos the owner asked to fix, 30 December 2026 ----
TYPOS = {'Mcnair': 'McNair', 'scress': 'stress', 'asense of': 'a sense of', 'toolds': 'tools', 'a interactive': 'an interactive', 'aseembly': 'assembly', 'Rappahanock': 'Rappahannock', 'competencies; ,': 'competencies,'}
def typos(t):
    for a, b in TYPOS.items(): t = re.sub(r'(?<![\w/-])' + re.escape(a) + r'(?![\w-])', b, t)
    return t

# ---- embeds ----
def embed(t):
    t = re.sub(r'<meta[^>]+(?:twitter:|og:|x:game)[^>]*>', '', t)
    t = re.sub(r'<link[^>]+(?:fonts\.g|__grok|rel="(?:manifest|icon|apple-touch-icon|preconnect)")[^>]*>', '', t)
    t = re.sub(r'<link[^>]+rel="modulepreload"[^>]*>|<script[^>]*type="module"[^>]*src="[^"]*/assets/[^"]*"[^>]*></script>', '', t)
    t = re.sub(r'<script[^>]*grok\.com[^>]*></script>', '', t)
    t = re.sub(r'@import url\([^)]*fonts\.googleapis[^)]*\);?', '', t)
    t = re.sub(r'@font-face\s*{[^}]*gstatic[^}]*}', '', t)
    t = re.sub(r'(<head[^>]*>)', r'\1<link rel="stylesheet" href="/assets/fonts-embed.css"><base target="_top">', t, count=1)
    return links(t)
for f in (SRC / 'embeds').iterdir(): (OUT / 'embeds' / f.name).write_text(typos(embed(f.read_text())))

# ---- pages ----
STACK = json.load(open(Path(__file__).with_name('stack.json')))  # sections that need one column on small screens
ORDER = json.load(open(Path(__file__).with_name('order.json')))  # keeps the desktop reading order
used = {}
def style(m):
    a, c = m[1], re.sub(r'@font-face\s*{[^}]*}', '', links(m[2]))
    if not c.strip(): return ''
    if 'data-href' in a or 'data-url' in a or len(c) > 3000:
        h = hashlib.sha1(c.encode()).hexdigest()[:12]; used[h] = used.get(h, 0) + 1
        (OUT / 'assets/css' / f'{h}.css').write_text(c); return f'<link rel="stylesheet" href="/assets/css/{h}.css">'
    return f'<style{a}>{c}</style>'
for f in (OUT / 'assets/css').glob('*.css'): f.unlink()
for path, o in SLOTS.items():
    s = (SRC / 'pages' / ((path[1:].replace('/', '__') or 'index') + '.html')).read_text()
    slot = dict(o['map'])
    if o['left']: slot[o['rest'][-1]] = '/embeds/' + o['left'][0]
    title = html.escape(re.search(r'<title[^>]*>(.*?)</title>', s, re.S)[1].split('|')[0].strip()[:80], quote=True)
    for cid, src in slot.items():
        logo = '22a6cf_e12' in src
        fr = f'<iframe src="{src}" title="{"Say It With Music logo" if logo else title}" style="width:100%;height:100%;border:0;display:block;background:transparent"{"" if logo else " allow=\"autoplay; fullscreen; encrypted-media; picture-in-picture; payment\""} allowfullscreen></iframe>'
        n = s.count(f'<div id="{cid}"></div>'); assert n == 1, (path, cid, n)
        s = s.replace(f'<div id="{cid}"></div>', f'<div id="{cid}">{fr}</div>')
    s = re.sub(r'(<wow-image[^>]*>)(.*?)</wow-image>', fill, s, flags=re.S)
    canon = re.search(r'<link rel="canonical"[^>]*>', s); ogs = re.findall(r'<meta property="og:(?:url|image)"[^>]*>', s)
    s = re.sub(r'<style([^>]*)>(.*?)</style>', style, s, flags=re.S)
    s = re.sub(r'<!--(?!\[).*?-->', '', s, flags=re.S)
    s = re.sub(r'<link[^>]+href="https://(?:static|siteassets)\.(?:parastorage|wixstatic)\.com[^>]*>|<meta[^>]+(?:generator|X-Wix|wix)[^>]*>|<link[^>]+fonts\.g[^>]*>', '', s)
    s = re.sub(r'<wow-image([^>]*)>', lambda m: '<wow-image' + m[1] + '>', s)
    s = re.sub(r'\s(?:srcset|srcSet)="[^"]*"', '', s)
    s = links(s)
    if canon: s = re.sub(r'<link rel="canonical"[^>]*>', canon[0], s)
    for g in ogs:
        k = re.match(r'<meta property="og:\w+"', g)[0]; v = links(g) if 'image' in k else g
        if 'image' in k: v = v.replace('content="/media', f'content="{SITE}/media')
        s = re.sub(re.escape(k) + r'[^>]*>', lambda m: v, s, count=1)
    small = STACK.get(path, {})
    rules = ''.join(f'@media(max-width:{w}px){{{",".join(v)}{{display:flex!important;flex-direction:column!important;height:auto!important;gap:14px}}{",".join(x + ">*" for x in v)}{{position:relative!important;inset:auto!important;width:auto!important;max-width:100%!important;height:auto!important;min-height:0!important;margin-top:0!important;margin-bottom:0!important;align-self:stretch!important}}}}' for w, v in small.items() if v)
    s = re.sub(r'<meta[^>]*name="viewport"[^>]*>', '', s).replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1">', 1)
    if path in ORDER: rules += '@media(max-width:1000px){' + ''.join(f'#{i}{{order:{n}}}' for i, n in ORDER[path].items()) + '}'
    if rules: s = s.replace('</head>', f'<style>{rules}</style></head>', 1)
    s = s.replace('</head>', '<link rel="icon" href="/media/favicon.svg"><link rel="stylesheet" href="/assets/fonts.css"><link rel="stylesheet" href="/assets/site.css"><link rel="stylesheet" href="/assets/cart.css"></head>', 1)
    s = s.replace('</body>', '<script src="/assets/site.js" defer></script><script src="/assets/cart.js" defer></script></body>', 1)
    if path == '/shop':  # owner's rule, December 2026: the minimum covers student books only
        assert len(re.findall(r'Minimum order of 30 on all[^<]*orders', s)) >= 1, 'minimum text moved'
        s = re.sub(r'Minimum order of 30 on all[^<]*orders', 'Minimum order of 30 on all student book orders', s)
    if path.startswith('/product-page/'):  # the old page drew the description with a script
        ld = next(json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S) if '"Product"' in x)
        s, n = re.subn(r'(<div id="[^"]*product-page-details-9"[^>]*>)', lambda m: m[1] + f'<div class="siwm-desc">{html.escape(html.unescape(ld.get("description", "")))}</div>', s, count=1); assert n == 1
    s = re.sub(r'<div class="[^"]*" data-hook="DoNotSellMyData-wrapper">.*?</button></div>', '', s, flags=re.S)  # removed at the owner's request, 30 December 2026
    s = re.sub(r'\n\s*\n+', '\n', s)
    dst = OUT / ((path[1:] or 'index') + '.html'); dst.parent.mkdir(parents=True, exist_ok=True); dst.write_text(typos(s))
print('pages', len(SLOTS), 'css files', len(used), 'pictures not in copy', len(missing), list(missing)[:12])

# ---- fewer, sturdier requests: combine the many small style files ----
import collections
LINK = re.compile(r'<link rel="stylesheet" href="(/assets/[^"]+)">\n?')
docs = {p: p.read_text() for p in OUT.rglob('*.html') if 'embeds' not in p.parts and p.name != 'checkout.html' and not p.name.startswith('access-')}
seen = collections.Counter(h for t in docs.values() for h in set(LINK.findall(t)))
order = [h for h in LINK.findall(docs[OUT / 'schoolinfo.html']) if seen[h] >= 75]
def save(text, name):
    h = hashlib.sha1(text.encode()).hexdigest()[:12]; f = OUT / 'assets/css' / f'{name}-{h}.css'; f.write_text(text); return f'/assets/css/{f.name}'
squeeze = lambda t: re.sub(r'\n\s*\n+', '\n', t)
RETRY = "onerror=\"if(!this.dataset.t){this.dataset.t=1;this.href+='?again'}\""  # one more try if a file does not arrive
base = save(squeeze('\n'.join((OUT / h[1:]).read_text() for h in order)), 'base')
for p, t in docs.items():
    first = [1]
    def one(m):
        h = m[1]
        if h in order:
            if first: first.clear(); return f'<link rel="stylesheet" href="{base}" {RETRY}>'
            return ''
        c = squeeze((OUT / h[1:]).read_text())
        return f'<style>{c}</style>' if len(c) < 20000 else f'<link rel="stylesheet" href="{save(c, "page")}" {RETRY}>'
    p.write_text(LINK.sub(one, t))
for f in (OUT / 'assets/css').glob('*.css'):
    if not f.name.startswith(('base-', 'page-')): f.unlink()
print('style files now', len(list((OUT / 'assets/css').glob('*.css'))), 'most on one page', max(len(re.findall('rel="stylesheet"', p.read_text())) for p in docs))

# ---- shop fixes the owner asked for, 30 December 2026 ----
GUIDE = 'the-psychological-effects-of-music-1st-4th-grade-instructors-guide'
allp, inst = OUT / 'category/all-products.html', OUT / 'category/instructional-editions.html'
a, t = allp.read_text(), inst.read_text()
card = lambda s, slug: next(x for x in re.findall(r'<li data-hook="product-list-grid-item".*?</li>', s, re.S) if f'data-slug="{slug}"' in x)
if GUIDE not in t:  # the guide was never put in this category
    first = card(t, 'the-psychological-effects-of-music-instructors-book-for-schools')
    t = t.replace(first, first + card(a, GUIDE), 1); t, n = re.subn(r'2( products?<)', r'3\1', t); assert n
    grab = lambda s: next(m for m in re.finditer(r'(<script[^>]*ld\+json[^>]*>)(.*?)(</script>)', s, re.S) if 'ItemList' in m[2])
    m = grab(t); j = json.loads(m[2]); j['itemListElement'].insert(1, next(x for x in json.loads(grab(a)[2])['itemListElement'] if GUIDE in json.dumps(x)))
    for i, x in enumerate(j['itemListElement']): x['position'] = i + 1
    t = t[:m.start(2)] + json.dumps(j, ensure_ascii=False) + t[m.end(2):]; inst.write_text(t)
a = re.sub(r'/media/27747f_584acee2d2cc4319ac4dbf98179b2f93\.jpg', '/media/shop-banner.jpg', a)  # was a sample picture from Wix
allp.write_text(re.sub(r'<meta[^>]*"(?:og|twitter):image"[^>]*>', '', a))
DESC = json.load(open(Path(__file__).with_name('descriptions.json')))  # new wording, 30 December 2026: client pages use the HER Force client type records
SHARE = f'{SITE}/media/share.jpg'
# ---- search engines: product pictures, full addresses, sitemap, robots, missing page ----
def full(m):
    fix = lambda v: {k: fix(x) for k, x in v.items()} if isinstance(v, dict) else [fix(x) for x in v] if isinstance(v, list) else SITE + v if isinstance(v, str) and re.match(r'/[\w-][^\s]*$', v) else v
    return m[1] + json.dumps(fix(json.loads(m[2])), ensure_ascii=False).replace('</', '<\\/') + m[3]
for path in SLOTS:
    f = OUT / ((path[1:] or 'index') + '.html'); t = f.read_text()
    t = re.sub(r'(<script[^>]*ld\+json[^>]*>)(.*?)(</script>)', full, t, flags=re.S)
    old = (SRC / 'pages' / ((path[1:].replace('/', '__') or 'index') + '.html')).read_text()
    for kind, key in (('property', 'og:image'), ('name', 'twitter:image')):
        m = re.search(rf'<meta[^>]*"{key}"[^>]*content="([^"]*)"', old)
        if m and '584acee' not in m[1] and f'"{key}"' not in t:
            u = links('"' + m[1] + '"').strip('"')
            assert u.startswith('/media/'), (path, u)
            t = t.replace('</head>', f'<meta {kind}="{key}" content="{SITE}{u}"></head>', 1)
    if path in DESC:
        if m := re.search(r'<meta[^>]*name="description"[^>]*content="([^"]*)"[^>]*>', t):  # client pages: replace the old text everywhere it was used
            t = re.sub(r'<meta[^>]*"(?:description|og:description|twitter:description)"[^>]*>', '', t)
        d = html.escape(DESC[path], quote=True); add = f'<meta name="description" content="{d}">'
        for kind, key in (('property', 'og:description'), ('name', 'twitter:description')):
            if f'"{key}"' not in t: add += f'<meta {kind}="{key}" content="{d}">'
        t = t.replace('</head>', add + '</head>', 1)
    if '"og:image"' not in t:
        t = t.replace('</head>', f'<meta property="og:image" content="{SHARE}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Say It With Music: a singer in headphones at a studio microphone"><meta name="twitter:image" content="{SHARE}"></head>', 1)
    f.write_text(t)
(OUT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + '\n'.join(f'<url><loc>{SITE}{"" if p == "/" else p}</loc></url>' for p in sorted(SLOTS) if 'content="noindex' not in (OUT / ((p[1:] or 'index') + '.html')).read_text()) + '\n</urlset>\n')
(OUT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /checkout\n\nUser-agent: PetalBot\nDisallow: /\n\nSitemap: {SITE}/sitemap.xml\n')
(OUT / '404.html').write_text('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | Say It With Music</title><link rel="icon" href="/media/favicon.svg"><link rel="stylesheet" href="/assets/fonts.css"></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0b0a;color:#f3eee4;font:18px/1.6 Outfit,system-ui,sans-serif;text-align:center"><main style="padding:24px"><h1 style="font:700 30px/1.2 Syne,sans-serif;color:#0088cb">Page not found</h1><p>That page may have moved.</p><p><a style="color:#00a8e8" href="/">Go to the home page</a> or <a style="color:#00a8e8" href="/contact-us">contact us</a>.</p></main></body></html>')
