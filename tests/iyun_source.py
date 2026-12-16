"""Compare the reader's output with this printing. See README for invocation."""

import json
import re
import sys
from collections import Counter
from functools import lru_cache

from fontTools.ttLib import TTFont
from lxml import html

sys.path.insert(0, "scripts")

from iyun import d, decode, oldrows, rows, tanya_rows

js = json.load(open(sys.argv[1]))
book = json.load(open("books/iyun.json"))
chapters = {c["page"]: c for c in book["chapters"]}


def norm(t):
    return Counter(
        re.findall("[א-תa-zA-Z0-9\u05b0-\u05bc\ufb30-\ufb4e]", re.sub(r"<[^>]+>", "", t))
    )


def normcall(text):
    return norm(re.sub(r"<sup>(?:<a[^>]+>)?\*\d+(?:</a>)?</sup>", "*", text))


transcripts = json.load(open("scripts/iyun_sources.json"))
assert len(transcripts) == 41
for p, render in js.items():
    p = int(p)
    c = chapters[p]
    if "scans" in c:
        for page, _ in c["offsets"]:
            src = transcripts[str(page)]
            visible = "".join(v for j, v, r in render["words"] if j == page)
            letters = lambda text: re.findall("[א-ת0-9]", re.sub("<[^>]+>", "", text))
            roles = {"title", "date", "key-title", "item", "body"}
            selected = "".join(t for role, t in src["paragraphs"] if role in roles)
            assert letters(visible) == letters(selected), page
            assert all(role != "note" for role, _ in src["paragraphs"])
            notes = [n for n in c["notes"] if n.get("anchor") and n["page"] == page]
            entries = src.get("phraseNotes", [])
            assert len(notes) == len(entries), page
            for note, entry in zip(notes, entries):
                assert note["anchor"] == dict(section=page-p+1, **entry["anchor"])
                assert letters(note["html"]) == letters(entry["text"]), page
            for key, line in src.get("notes", {}).items():
                if key.isdigit() and not (8 <= int(key) <= 49 or 262 <= int(key) <= 273):
                    assert all(n.get("label") != key for n in c["notes"])
                    continue
                note = next(n for n in c["notes"] if n.get("label") == key)
                assert note["page"] == page and letters(note["html"]) == letters(key + line)
        continue
    allnotes = Counter()

    for n, _ in c.get("offsets", [[p, 0]]):
        t = "".join(v for j, v, r in render["words"] if j == n)
        a = normcall(t)
        if n in (75, 76):
            # The final word on p.75 announces the first word on p.76.
            # The grey opening of chapter 2 starts below the last black line.
            limit = 602 if n == 75 else 410
            b = norm("".join(t for y, t in tanya_rows(n) if y < limit))
            if n == 75:
                b.update(norm("שער היחוד והאמונה"))
        elif n in range(7, 14):
            b = Counter()
            for row in oldrows(n):
                if any(z >= 13 for y, x, right, z, s in row):
                    b += norm("".join(el[4] for el in row))
                else:
                    allnotes += norm("".join(el[4] for el in row))
            if n == 8:
                b.update("ַַַ")
        elif 17 <= n <= 72:
            kk = [
                s
                for block in d[n - 1].get_text("dict", flags=0)["blocks"]
                for l in block["lines"]
                for s in l["spans"]
                if 74 < s["origin"][1] < 615 and round(s["size"], 1) != 8
            ]
            end = max(s["origin"][1] for s in kk if s["size"] >= 12.8)
            b = norm(
                "".join(decode(s["text"]).replace("«", "ַ") for s in kk if s["origin"][1] <= end + 2)
            )
            allnotes += norm("".join(decode(s["text"]) for s in kk if s["origin"][1] > end + 2))
        else:
            b = Counter()
            for y, x, l, r in rows(n):
                if y >= 620 or (p in (95, 111) and y < 52):
                    continue
                dest = (
                    allnotes
                    if p != 3 and max(c[3] for c in r) <= (10 if p in (95, 111) else 8)
                    else b
                )
                dest.update(norm("".join(c[2] for c in r)))
        assert a == b, ("body", n, a - b, b - a)
    f = norm("".join(q["html"] for q in c.get("notes", [])))
    assert f == allnotes, ("notes", p, f - allnotes, allnotes - f)
print(
    "Selected passages match all 41 transcriptions. Body inventories match for 75 digital pages. Note inventories match by chapter."
)


# Intended faces in iyun.css, independent of browser shaping.
@lru_cache(None)
def coverage(f):
    return set(chr(k) for k in TTFont("fonts/" + f + ".woff2").getBestCmap())


def only(t):
    return Counter(re.findall("[א-תa-zA-Z0-9\u05b0-\u05bc\ufb30-\ufb4e]", t))


for p, render in js.items():
    p = int(p)
    tree = html.fromstring("<div>" + render["html"] + "</div>")
    fonts = {}
    for word in tree.xpath("//text()"):
        el = word.getparent()
        if word.is_tail:
            el = el.getparent()
        chain = [el] + list(el.iterancestors())
        cls = " ".join(e.get("class", "") for e in chain)
        bold = any(e.tag == "b" for e in chain)
        if p in [7, 17, 63]:
            f = "bosi/VTFrank"
            if "book-heading" in cls:
                f = "iyun/Heading" if p == 7 else "bosi/VTHadassah"
            if "lightface" in cls:
                f = "bosi/VTMiryam"
        elif p == 75 and "book-heading main" not in cls:
            f = "iyun/VT"
        elif p == 3 and "imprint" in cls:
            f = "iyun/Miriam"
        elif (
            p in [95, 111]
            and "book-heading" in cls
            or p in [123, 127]
            and "lightface" not in cls
            and not (p == 127 and "book-heading main" in cls)
        ):
            f = "iyun/Hadassah"
            if p == 127 and "book-heading secondary" in cls:
                bold = True
        else:
            f = "iyun/Vilna"
            if "lightface" in cls:
                bold = True
        if not only(word):
            continue
        if bold or "source-item" in cls:
            f += "-Bold"
        missing = set(only(word)) - coverage(f)
        if f == "bosi/VTFrank":
            missing -= coverage("bosi/Palatino")
        if missing:
            fonts.setdefault(f, set()).update(missing)

    assert not fonts, (p, fonts)
for p, c in chapters.items():
    for row in c.get("sheet", {}).get("rows", []):
        font = "iyun/Vilna" + ("-Bold" if row["kind"] in ["title", "year"] else "")
        assert not set(only(row["text"] + row.get("folio", ""))) - coverage(font), (p, row)
print("All letters, numbers and vowel marks have mapped glyphs.")
