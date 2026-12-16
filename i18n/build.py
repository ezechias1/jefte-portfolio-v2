#!/usr/bin/env python3
"""Make the translated copies of sonderscene.com.

The English pages in the repo root (index, work, about, contact) are the
source. This script:

  1. finds every piece of visible text, title, alt text and link preview on
     them and saves the list to i18n/translations/en.json,
  2. builds a copy of each page in every language in i18n/languages.json
     (fr/index.html, fr/work.html, ...) from i18n/translations/<code>.json,
  3. adds the language switch and the hreflang tags to every page,
  4. rewrites sitemap.xml with every language.

Text that has no translation yet stays in English on that language's page,
and the script lists it, so nothing ever breaks.

Run from the repo root:

    python3 i18n/build.py            # build everything, list what is missing
    python3 i18n/build.py --todo fr  # print the English text still missing in French
"""
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from bs4 import BeautifulSoup, NavigableString  # noqa: E402
from bs4.formatter import HTMLFormatter  # noqa: E402

from segments import Finder, check, from_template, parse, seg_id  # noqa: E402

SITE = "https://sonderscene.com"
PAGES = ["index.html", "work.html", "about.html", "contact.html"]
ASSET_DIRS = {"css", "js", "images", "favicon.ico", "site.webmanifest", "sitemap.xml", "robots.txt"}
TDIR = os.path.join(HERE, "translations")

# Text the JavaScript and the language switch show. The keys are the English
# text; main.js looks them up in window.SS_T on translated pages.
UI = [
    "Menu", "Close", "Video player", "Watch on YouTube", "Video", "Play", "Sending…",
    "This form isn’t switched on yet, so nothing was sent.",
    "You can also email <x1>jeftenotwstudios@gmail.com</x1> or <x2>WhatsApp us</x2>.",
    "Thank you. Your message is with us, and we’ll be in touch soon.",
    "Sorry, that didn’t send.",
    "Language",
    "Read this site in English",
    "No thanks",
]
UI_TAGS = {
    "You can also email <x1>jeftenotwstudios@gmail.com</x1> or <x2>WhatsApp us</x2>.": {
        1: ("a", ' href="mailto:jeftenotwstudios@gmail.com"'),
        2: ("a", ' href="https://wa.me/27761708151" target="_blank" rel="noopener"'),
    }
}
MARKER = re.compile(r"\s*<!-- i18n:(\w+) -->.*?<!-- /i18n:\1 -->", re.S)
GLOBE = ('<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" '
         'stroke="currentColor" stroke-width="1.1"><circle cx="8" cy="8" r="6.5"/>'
         '<ellipse cx="8" cy="8" rx="2.8" ry="6.5"/><path d="M1.5 8h13M2.6 4.6h10.8M2.6 11.4h10.8"/></svg>')


class KeepOrder(HTMLFormatter):
    """Write attributes in their original order."""

    def __init__(self):
        super().__init__(entity_substitution=HTMLFormatter.REGISTRY["minimal"].entity_substitution,
                         void_element_close_prefix="", empty_attributes_are_booleans=True)

    def attributes(self, tag):
        return list(tag.attrs.items())


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    if load(path, None) != data or not os.path.exists(path):
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
    if old != text:
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        return True
    return False


def esc(s):
    return s.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;").replace(">", "&gt;")


# ---------- addresses ----------

def slug(page):
    return "" if page == "index.html" else page[:-5]


def path_for(page, code):
    s = slug(page)
    if code == "en":
        return "/" + s
    return "/" + code + ("/" + s if s else "")


def url_for(page, code):
    return SITE + path_for(page, code)


def localise_href(href, code):
    if not href.startswith("/") or href.startswith("//"):
        return href
    path, sep, rest = re.match(r"([^?#]*)([?#]?)(.*)", href).groups()
    first = path.strip("/").split("/")[0]
    if first in ASSET_DIRS:
        return href
    new = "/" + code if path in ("", "/") else "/" + code + path
    return new + sep + rest


# ---------- the parts added to every page ----------

def head_block(page, lang, langs, t):
    lines = ['<link rel="alternate" hreflang="en" href="%s">' % url_for(page, "en")]
    for l in langs:
        lines.append('<link rel="alternate" hreflang="%s" href="%s">' % (l["hreflang"], url_for(page, l["code"])))
    lines.append('<link rel="alternate" hreflang="x-default" href="%s">' % url_for(page, "en"))
    if lang and lang.get("fonts"):
        lines.append('<link href="https://fonts.googleapis.com/css2?%s&display=swap" rel="stylesheet">'
                     % lang["fonts"].replace("&", "&amp;"))
    if lang:
        ui = {}
        for s in UI:
            tr = t.get(seg_id(s))
            if tr and check(s, tr):
                html = from_template(tr, UI_TAGS[s])[0] if s in UI_TAGS else tr
                ui[from_template(s, UI_TAGS[s])[0] if s in UI_TAGS else s] = html
        js = json.dumps(ui, ensure_ascii=False).replace("</", "<\\/")
        lines.append("<script>window.SS_T=%s;</script>" % js)
    return "\n  <!-- i18n:head -->\n  " + "\n  ".join(lines) + "\n  <!-- /i18n:head -->\n"


def switch_block(page, code, langs, tr_all):
    def ui(lang_code, s):
        t = tr_all.get(lang_code, {}).get(seg_id(s))
        return t if t and check(s, t) else s

    here = next((l["name"] for l in langs if l["code"] == code), "English")
    items = []
    for c, name, hl in [("en", "English", "en")] + [(l["code"], l["name"], l["hreflang"]) for l in langs]:
        items.append(
            '<li><a href="%s" lang="%s" hreflang="%s" data-lang="%s" data-offer="%s" data-no="%s"%s>%s</a></li>'
            % (path_for(page, c), hl, hl, c, esc(ui(c, "Read this site in English")), esc(ui(c, "No thanks")),
               ' aria-current="true"' if c == code else "", esc(name)))
    return (
        '\n      <!-- i18n:switch -->\n'
        '      <details class="lang" data-lang-switch data-i18n-skip>\n'
        '        <summary aria-label="%s: %s">%s<span>%s</span></summary>\n'
        '        <ul class="lang-list">\n          %s\n        </ul>\n'
        '      </details>\n'
        '      <!-- /i18n:switch -->'
        % (esc(ui(code, "Language")), esc(here), GLOBE, code.upper(), "\n          ".join(items)))


def inject(html, page, code, lang, langs, t, tr_all):
    html = MARKER.sub("", html)
    html = html.replace("</head>", head_block(page, lang, langs, t) + "</head>", 1)
    m = re.search(r'<button[^>]*class="menu-toggle"', html)
    i = m.start() if m else -1
    if i == -1:
        raise SystemExit("No menu button on %s, so nowhere to put the language switch" % page)
    line_start = html.rfind("\n", 0, i)
    html = html[:line_start] + switch_block(page, code, langs, tr_all) + html[line_start:]
    return html


# ---------- translating one page ----------

def translate_page(source, page, lang, t, missing):
    soup = parse(source)
    for opt in soup.find_all("option"):
        if not opt.has_attr("value"):
            opt["value"] = opt.get_text().strip()
    found = Finder(soup).run()

    def get(tmpl):
        tr = t.get(seg_id(tmpl))
        if tr is None:
            missing.setdefault(seg_id(tmpl), tmpl)
            return None
        if not check(tmpl, tr):
            missing.setdefault(seg_id(tmpl), tmpl)
            print("  [%s] placeholders don't match, kept English: %s" % (lang["code"], tmpl[:60]))
            return None
        return tr

    later = []
    for kind, target, tmpl, tags in found:
        if kind == "html":
            later.append((target, tmpl))
            continue
        tr = get(tmpl)
        if tr is None:
            continue
        if kind == "title":
            target.string = tr
        elif kind.startswith("attr:"):
            target[kind[5:]] = tr
        elif kind == "text":
            old = str(target)
            lead = old[:len(old) - len(old.lstrip())]
            trail = old[len(old.rstrip()):]
            target.replace_with(NavigableString(lead + tr + trail))
    from segments import to_template
    for target, tmpl in later:
        tr = get(tmpl)
        if tr is None:
            continue
        _, tags = to_template(target)  # attributes inside may have just been translated
        html, _ = from_template(tr, tags)
        frag = BeautifulSoup(html, "html.parser")
        target.clear()
        for c in list(frag.contents):
            target.append(c)

    root = soup.find("html")
    root["lang"] = lang["hreflang"]
    if lang.get("dir"):
        root["dir"] = lang["dir"]
    for a in soup.find_all(href=True):
        if a.name == "a":
            a["href"] = localise_href(a["href"], lang["code"])
    canon = soup.find("link", rel="canonical")
    if canon:
        canon["href"] = url_for(page, lang["code"])
    for m in soup.find_all("meta", property="og:url"):
        m["content"] = url_for(page, lang["code"])
    for m in soup.find_all("meta", property="og:locale"):
        m["content"] = lang["locale"]
    return soup.decode(formatter=KeepOrder())


# ---------- sitemap ----------

def sitemap(langs):
    today = datetime.date.today().isoformat()
    codes = ["en"] + [l["code"] for l in langs]
    hreflang = {"en": "en", **{l["code"]: l["hreflang"] for l in langs}}
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
           'xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for page in PAGES:
        for c in codes:
            out.append("  <url>")
            out.append("    <loc>%s</loc>" % url_for(page, c))
            out.append("    <lastmod>%s</lastmod>" % today)
            for c2 in codes:
                out.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (hreflang[c2], url_for(page, c2)))
            out.append('    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % url_for(page, "en"))
            out.append("    <priority>%s</priority>" % ("1.0" if page == "index.html" and c == "en" else "0.8"))
            out.append("  </url>")
    out.append("</urlset>")
    return "\n".join(out) + "\n"


# ---------- main ----------

def main():
    langs = load(os.path.join(HERE, "languages.json"), [])
    sources = {}
    english = {}
    for page in PAGES:
        with open(os.path.join(ROOT, page), encoding="utf-8") as f:
            sources[page] = MARKER.sub("", f.read())
        for _, _, tmpl, _ in Finder(parse(sources[page])).run():
            english.setdefault(seg_id(tmpl), tmpl)
    for s in UI:
        english.setdefault(seg_id(s), s)
    save(os.path.join(TDIR, "en.json"), english)

    tr_all = {}
    for l in langs:
        t = load(os.path.join(TDIR, l["code"] + ".json"), {})
        t = {k: v for k, v in t.items() if k in english}  # drop text that left the site
        tr_all[l["code"]] = t

    if len(sys.argv) == 3 and sys.argv[1] == "--todo":
        t = tr_all.get(sys.argv[2], {})
        todo = {k: v for k, v in english.items() if k not in t or not check(v, t[k])}
        print(json.dumps(todo, ensure_ascii=False, indent=1))
        return

    changed = []
    for page in PAGES:
        html = inject(sources[page], page, "en", None, langs, {}, tr_all)
        if write(os.path.join(ROOT, page), html):
            changed.append(page)
    report = []
    for l in langs:
        t = tr_all[l["code"]]
        save(os.path.join(TDIR, l["code"] + ".json"), {k: t[k] for k in english if k in t})
        missing = {}
        for page in PAGES:
            html = translate_page(sources[page], page, l, t, missing)
            html = inject(html, page, l["code"], l, langs, t, tr_all)
            if write(os.path.join(ROOT, l["code"], page), html):
                changed.append(l["code"] + "/" + page)
        for s in UI:
            if seg_id(s) not in t:
                missing.setdefault(seg_id(s), s)
        report.append((l["code"], len(missing)))
    if write(os.path.join(ROOT, "sitemap.xml"), sitemap(langs)):
        changed.append("sitemap.xml")

    print("Pieces of text on the site: %d" % len(english))
    for code, n in report:
        print("  %-3s %s" % (code, "all translated" if n == 0 else "%d still in English (run --todo %s)" % (n, code)))
    print("Files changed: %d" % len(changed))


if __name__ == "__main__":
    main()
