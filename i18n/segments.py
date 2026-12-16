"""Find the text on a SonderScene page that needs translating.

A "segment" is one piece of text: a heading, a paragraph, a button label,
an alt text or a meta description. Inline tags inside it (em, a, span, br)
are swapped for numbered placeholders like <x1>...</x1> so a translator
can move them around without touching their attributes.
"""
import hashlib
import re

from bs4 import BeautifulSoup, NavigableString, Tag, Comment

INLINE = {"a", "abbr", "b", "br", "cite", "em", "i", "mark", "q", "s", "small",
          "span", "strong", "sub", "sup", "u", "time", "wbr", "bdi"}
SKIP = {"script", "style", "svg", "noscript", "template", "iframe", "code", "pre"}
ATTRS = ("alt", "title", "aria-label", "placeholder")
META_NAMES = {"description", "twitter:title", "twitter:description"}
META_PROPS = {"og:title", "og:description", "og:site_name", "og:image:alt"}
# Text that stays the same in every language.
KEEP = {"SonderScene", "Sonderscene", "Jefte Mulamba", "Email", "WhatsApp",
        "Instagram", "YouTube", "Sonderscene.", "SonderScene · Jefte Mulamba",
        "Adobe Premiere Pro", "DaVinci Resolve", "After Effects", "Final Cut Pro",
        "Photoshop", "EN · AF"}
# Elements that hold one piece of text even when it is split over inline tags.
TEXTBLOCK = {"p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "label", "button",
             "option", "a", "figcaption", "blockquote", "dt", "dd", "th", "td",
             "summary", "legend", "title", "cite", "small", "em", "strong", "q"}
# Film titles stay as they are.
KEEP_CLASSES = {"work-title"}
LETTER = re.compile(r"[^\W\d_]", re.UNICODE)


def seg_id(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:10]


def norm(text):
    return re.sub(r"\s+", " ", text).strip()


HANDLE = re.compile(r"^(@[\w.]+|[\w.+-]+@[\w.-]+|https?://\S+)$")


def wanted(text):
    t = norm(text)
    return bool(t) and bool(LETTER.search(t)) and t not in KEEP and not HANDLE.match(t)


def skipped(el):
    return (el.name in SKIP or el.get("translate") == "no" or "data-i18n-skip" in el.attrs
            or bool(KEEP_CLASSES & set(el.get("class") or [])))


def inline_only(el):
    for d in el.descendants:
        if isinstance(d, Tag) and (d.name not in INLINE or skipped(d)):
            return False
    return True


def own_letters(el):
    return any(isinstance(c, NavigableString) and not isinstance(c, Comment) and wanted(str(c))
               for c in el.descendants)


def has_letters(node):
    if isinstance(node, Comment):
        return False
    if isinstance(node, NavigableString):
        return wanted(str(node))
    return any(isinstance(c, NavigableString) and not isinstance(c, Comment) and wanted(str(c))
               for c in node.descendants)


def direct_letters(el):
    return any(isinstance(c, NavigableString) and not isinstance(c, Comment) and wanted(str(c))
               for c in el.children)


def unwrap_target(el):
    """Step into a lone wrapper (li > a > text) so the segment holds only text."""
    while not direct_letters(el):
        lettered = [c for c in el.children if isinstance(c, Tag) and has_letters(c)]
        if len(lettered) == 1 and lettered[0].name != "br":
            el = lettered[0]
        else:
            break
    return el


def to_template(el):
    """Inner HTML of el with inline tags replaced by <xN> placeholders.

    Returns (template, tags) where tags[N] is the original opening tag string."""
    tags = {}
    out = []
    counter = [0]

    def walk(node):
        for c in node.children:
            if isinstance(c, Comment):
                continue
            if isinstance(c, NavigableString):
                out.append(str(c))
            elif isinstance(c, Tag):
                counter[0] += 1
                n = counter[0]
                attrs = "".join(' %s="%s"' % (k, escape_attr(" ".join(v) if isinstance(v, list) else v))
                                if v != "" else " %s" % k for k, v in c.attrs.items())
                tags[n] = (c.name, attrs)
                if c.name in ("br", "wbr"):
                    out.append("<x%d/>" % n)
                else:
                    out.append("<x%d>" % n)
                    walk(c)
                    out.append("</x%d>" % n)
    walk(el)
    return norm("".join(out)), tags


def escape(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def escape_attr(s):
    return escape(s).replace('"', "&quot;")


def from_template(text, tags):
    """Turn a translated template back into HTML, using the original tags."""
    used = set()

    def open_tag(m):
        n = int(m.group(1))
        name, attrs = tags[n]
        used.add(n)
        return "<%s%s>" % (name, attrs) if not m.group(2) else "<%s%s>" % (name, attrs)

    parts = re.split(r"(</?x\d+/?>)", text)
    out = []
    for p in parts:
        m = re.fullmatch(r"<x(\d+)(/?)>", p)
        if m:
            out.append(open_tag(m))
            continue
        m = re.fullmatch(r"</x(\d+)>", p)
        if m:
            out.append("</%s>" % tags[int(m.group(1))][0])
            continue
        out.append(escape(p))
    return "".join(out), used


def check(template_en, translated):
    """Same placeholders, each once, nothing else that looks like a tag."""
    ph = lambda s: sorted(re.findall(r"</?x\d+/?>", s))
    if ph(template_en) != ph(translated):
        return False
    rest = re.sub(r"</?x\d+/?>", "", translated)
    return "<" not in rest and ">" not in rest


class Finder:
    """Walks a parsed page and yields (kind, target, template, tags)."""

    def __init__(self, soup):
        self.soup = soup
        self.found = []

    def run(self):
        head = self.soup.head
        t = head.find("title")
        if t and wanted(t.get_text()):
            self.found.append(("title", t, norm(t.get_text()), {}))
        for m in head.find_all("meta"):
            key = m.get("name") if m.get("name") in META_NAMES else (
                m.get("property") if m.get("property") in META_PROPS else None)
            if key and wanted(m.get("content", "")):
                self.found.append(("attr:content", m, norm(m["content"]), {}))
        self.walk(self.soup.body)
        return self.found

    def attrs(self, el):
        for a in ATTRS:
            if el.has_attr(a) and wanted(el[a]):
                self.found.append(("attr:" + a, el, norm(el[a]), {}))
        if el.name == "input" and el.get("type") in ("submit", "button") and wanted(el.get("value", "")):
            self.found.append(("attr:value", el, norm(el["value"]), {}))

    def walk(self, el):
        if skipped(el):
            return
        self.attrs(el)
        if inline_only(el) and own_letters(el) and (direct_letters(el) or el.name in TEXTBLOCK
                                                    or len([c for c in el.children if isinstance(c, Tag) and has_letters(c)]) == 1):
            target = unwrap_target(el)
            for d in [el] + el.find_all(True):
                if d is not el:
                    self.attrs(d)
            tmpl, tags = to_template(target)
            if wanted(re.sub(r"</?x\d+/?>", "", tmpl)):
                self.found.append(("html", target, tmpl, tags))
            return
        for c in list(el.children):
            if isinstance(c, Comment):
                continue
            if isinstance(c, NavigableString):
                if wanted(str(c)):
                    self.found.append(("text", c, norm(str(c)), {}))
            elif isinstance(c, Tag):
                self.walk(c)


def parse(html):
    return BeautifulSoup(html, "html.parser")
