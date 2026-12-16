"""Compose Seder Dach, Maamarim LeIyuna. Run from repo root with PyMuPDF and Pillow.
The page numbers, glyph tables and text boundaries apply only to this printing.
"""

import json
import re
from collections import Counter, defaultdict
from html import escape
from pathlib import Path

import fitz
from PIL import Image

d = fitz.open("books/iyun.pdf")
assert len(d) == 140
out = Path("books/iyun")
out.mkdir(exist_ok=True)
chapters = []


def add(n, title, **kwargs):
    obj = dict(page=n, title=title, **kwargs)
    chapters.append(obj)
    return obj


def plain(text):
    return re.sub(r"<[^>]+>|\s", "", text)


def para(s, k=""):
    return "<p" + (' class="' + k + '"' if k else "") + ">" + s.strip() + "</p>"


def index(n, title, items):
    rows = []
    for part, label in items:
        if part:
            rows.append(dict(kind="entry", text=label, part=part, folio=str(part - 2)))
        else:
            rows.append(dict(kind="year", text=label))
    if n in [2, 4]:
        rows.insert(0, dict(kind="title", text=title))
    if n == 2:
        rows.append(dict(kind="seal", text="SederDach770.com"))
    add(n, title, sheet=dict(layout="index", rows=rows))


def divider(n, title):
    add(n, title, sheet=dict(layout="divider", rows=[dict(kind="title", text=title)]))


def photo(start, end, title):
    sheets = []
    for n in range(start, end + 1):
        path = out / f"{n}.webp"
        if not path.exists():
            pix = d[n - 1].get_pixmap(matrix=fitz.Matrix(3, 3))
            im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            if 35 <= n <= 91:
                x, y, r, b = im.convert("L").point(lambda c: 255 if c < 185 else 0).getbbox()
                im = im.crop(
                    (max(0, x - 24), max(0, y - 24), min(im.width, r + 24), min(im.height, b + 24))
                )
            im.save(path, quality=90, method=5)
            if n == 1:
                im.thumbnail((400, 600))
                im.save(out / "cover.webp", quality=93)
        sheets.append(dict(page=n, src=str(path)))
    add(start, title, src=sheets[0]["src"], sheets=sheets)


def rows(n):
    chars = []
    for b in d[n - 1].get_text("rawdict", flags=0)["blocks"]:
        for line in b["lines"]:
            for s in line["spans"]:
                for c in s["chars"]:
                    if c.get("synthetic") or c["c"].isspace():
                        continue
                    x, y = c["origin"]
                    chars.append((y, x, c["c"], round(s["size"], 1), s["font"], c["bbox"][2]))
    lines = []
    for item in sorted(chars):
        if not lines or item[0] - lines[-1][0][0] > 5:
            lines.append([])
        lines[-1].append(item)
    for line in lines:
        line.sort(key=lambda c: -c[1])
        yield round(max(c[0] for c in line)), round(line[0][-1]), round(line[-1][1]), line


# The PDF mixes logical Hebrew, visual punctuation and positioned vowel signs.
# Rebuild words by the space between printed glyphs, never by extraction order.
def compose_line(n, y, row, foot=False, head=False):
    words = []
    prev = None
    for _, x, ch, z, f, right in row:
        if ch in "ֵַָֹ":
            # A zero-width vowel lies inside the base glyph's advance.
            continue
        ch = ch.translate(str.maketrans("()[]", ")(]["))
        sup = not foot and (z in (6, 6.5, 7, 8.5) or (n == 123 and y == 60 and ch == "*"))
        style = "sup" if sup else ""
        if not sup:
            if 123 <= n <= 126 and f == "FbVilna-Bold":
                style = "source"
            elif f.endswith(("Bold", "-Bol")):
                style = "b"
        if prev is None or (prev - right > 0.105 * z and not sup):
            words.append([])
        vowels = "".join(c for _, vx, c, _, _, _ in row if c in "ֵַָֹ" and x <= vx < right - 0.05)
        words[-1].append((style, ch + vowels))
        prev = x
    result = []
    for group in words:
        # Word-level emphasis prevents switching typeface inside בתוכם.
        if any(st == "b" for st, _ in group) and any(
            st == "" and re.search("[א-ת]", v) for st, v in group
        ):
            group = [("b" if not st and re.search("[א-ת]", v) else st, v) for st, v in group]
        seq = []
        for style, t in group:
            if seq and seq[-1][0] == style:
                seq[-1][1] += t
            else:
                seq.append([style, t])
        parts = []
        for style, t in seq:
            t = escape(re.sub(r"\d+", lambda m: m[0][::-1], t), quote=False)
            if style == "source":
                t = '<span class="lightface">' + t + "</span>"
            elif style == "sup":
                t = "<sup>" + t + "</sup>"
            elif style == "b" and not head:
                t = "<b>" + t + "</b>"
            parts.append(t)
        result.append("".join(parts))
    text = " ".join(result)
    text = re.sub(r" +([,.;:?!\)\]])", r"\1", text)
    text = re.sub(r"([\(\[]) +", r"\1", text)
    return text.replace("</b> <b>", " ").replace('</span> <span class="lightface">', " ")


def digital(start, end, title, style):
    offsets = []
    sections = []
    notes = {}
    body = []
    sec = ""
    lastleft = 0
    is_yi = style == "transcript"

    def close():
        if body:
            sections.append(dict(label=sec, html="".join(body)))
        body.clear()

    for n in range(start, end + 1):
        off = sum(len(plain(s["html"])) for s in sections) + len(plain("".join(body)))
        offsets.append([n, off])
        for y, x, l, row in rows(n):
            if y >= 620 or (is_yi and y < 52):
                continue
            maxz = max(c[3] for c in row)
            foot = maxz <= (10 if is_yi else 8)
            heading = (
                (is_yi and n == start and y <= 132)
                or (n == 123 and y == 60)
                or (start == 127 and (maxz >= 16 or (x < 350 and y < 135)))
            )
            t = compose_line(n, y, row, foot, heading)
            if t and not t.strip("_"):
                continue
            if foot:
                t = t.replace("<b>*</b>", "*")
                m = re.match(r"^(\d+|\*)\)?\s*", t)
                if m:
                    key = m[1]
                    assert key not in notes, (n, t)
                    notes[key] = key + (" " if n == 123 and key == "*" else ") ") + t[m.end() :]
                else:
                    notes[key] += " " + t
                continue
            if heading:
                if maxz == 16 and start == 127:
                    if sec:
                        close()
                    sec = re.search("[א-ו]", t)[0]
                body.append(para(t if maxz == 11 else "<b>" + t + "</b>", "book-heading"))
            elif t.replace(" ", "") == "***":
                body.append(para("* * *", "stars"))
            else:
                new = not body or 'class="book-heading"' in body[-1] or 'class="stars"' in body[-1]
                if is_yi:
                    new |= maxz == 15
                elif start == 123:
                    new |= lastleft > 96 or (n == 123 and y in [215, 353, 464])
                else:
                    new |= 355 <= x <= 371
                if new:
                    body.append(para(t))
                else:
                    body[-1] = body[-1][:-4] + " " + t + "</p>"
            lastleft = l
    close()
    calls = re.findall("<sup>(.*?)</sup>", "".join(s["html"] for s in sections))
    assert Counter(calls) == Counter(list(notes)), (start, calls, notes.keys())
    add(
        start,
        title,
        style=style,
        lang="yi" if is_yi else "he",
        sections=sections,
        notes=[dict(label=k, html=para(t)) for k, t in notes.items()],
        offsets=offsets,
    )


def tanya_rows(n):
    rows_by_y = defaultdict(list)
    for span in d[n - 1].get_texttrace():
        if not span["font"].startswith("VTV") or span["type"] != 0:
            continue
        bold = span["font"].endswith("Bold")
        start = 125 if bold else 126
        for _, gid, (x, y), bbox in span["chars"]:
            if y < 65:
                continue
            val = (
                chr(1488 + gid - start)
                if start <= gid < start + 27
                else {5: '"', 9: "'", 16: ".", 28: ":"}[gid]
            )
            rows_by_y[round(y)].append((x, bbox[2], val, bold))
        if n == 76 and len(span["chars"]) == 353:
            break
    for y, row in sorted(rows_by_y.items()):
        text = ""
        prev = None
        for x, right, t, b in sorted(row, reverse=True):
            if prev is not None and prev - right > 1.5:
                text += " "
            text += t
            prev = x
        yield y, text


def decode(t):
    for enc in ["mac_roman", "latin1"]:
        t = t.translate(
            str.maketrans(bytes(range(224, 251)).decode(enc), "".join(map(chr, range(1488, 1515))))
        )
    return re.sub(
        r"\d+", lambda m: m[0][::-1], t[::-1].translate(str.maketrans("()[]", ")(]["))
    ).replace("Z", "—")


def oldrows(n):
    spans = []
    for b in d[n - 1].get_text("dict", flags=0)["blocks"]:
        for line in b["lines"]:
            for s in line["spans"]:
                x, y = s["origin"]
                z = round(s["size"], 1)
                if y < 72 or y > 615 or "Zapf" in s["font"] or s["text"] == "«":
                    continue
                spans.append((y, x, s["bbox"][2], z, decode(s["text"])))
    grouped = []
    for item in sorted(spans):
        if not grouped or item[0] - grouped[-1][0][0] > 6:
            grouped.append([])
        grouped[-1].append(item)
    for row in grouped:
        yield sorted(row, key=lambda h: -h[1])


def first_discourse():
    notes = {}
    parts = []
    offsets = []
    stars = 0
    for n in range(7, 14):
        offsets.append(
            [n, sum(len(plain(re.sub(r"<sup>\*[0-9]+</sup>", "*", s["html"]))) for s in parts)]
        )
        for row in oldrows(n):
            line = ""
            prev = None
            body = any(z >= 13 for y, x, right, z, t in row)
            for y, x, right, z, t in row:
                if body and z in (7.2, 10.3):
                    if t == "*":
                        stars += 1
                        t = "*" + str(stars)
                    line += "<sup>" + t + "</sup>"
                else:
                    if (
                        prev is not None
                        and prev - right > 1.3
                        and not t.startswith((" ", ".", ",", ")", ":", ";"))
                    ):
                        line += " "
                    if z == 18.5:
                        t = "<b>" + t + "</b>"
                    if z == 8.3:
                        t = '<span class="lightface">' + t + "</span>"
                    line += t
                prev = x
            line = " ".join(line.split())
            # Three legacy overlay signs on p. 8 are patah marks.
            if n == 8 and round(row[0][0]) == 323:
                assert line.endswith(" א")
                line += "ַ"
            if n == 8 and round(row[0][0]) == 338:
                line = line.replace("פארמאכטער", "פאַרמאַכטער")
            if body:
                if n == 7 and row[0][0] < 130:
                    title = para("<b>" + line + "</b>", "book-heading")
                elif "<b>" in line:
                    label = re.match(r"^([א-ת]+)\)", line)[1]
                    parts.append(
                        dict(label=label, page=n, html=(title if not parts else "") + para(line))
                    )
                else:
                    parts[-1]["html"] = parts[-1]["html"][:-4] + " " + line + "</p>"
            elif row[0][3] == 8.3:
                key = "*" + str(1 + sum(k.startswith("*") for k in notes))
                notes[key] = line
            elif re.match(r"^\d+\)", line):
                key = line.split(")")[0]
                notes[key] = line
            else:
                notes[key] += " " + line
    assert stars == 15 and len(notes) == 36
    add(
        7,
        "המשך באתי לגני ה׳שי״ת • פרקים טז–כ",
        style="maamar",
        sections=parts,
        offsets=offsets,
        notes=[dict(label=k, html=para(t)) for k, t in notes.items()],
    )


def discourse(n, other, count):
    # The two editions use identical Lahak pages. Confirm every body and note
    # character in the PDF before reusing the checked text and its anchors.
    earlier = fitz.open("books/bosi.pdf")

    def ink(p):
        return "".join(
            t
            for b in p.get_text("dict", flags=0)["blocks"]
            for l in b["lines"]
            for s in l["spans"]
            if 74 < s["origin"][1] < 615
            for t in s["text"]
            if not t.isspace()
        )

    for i in range(count):
        assert ink(d[n + i - 1]) == ink(earlier[other + i - 1])
    c = next(
        c for c in json.loads(Path("books/bosi.json").read_text())["chapters"] if c["page"] == other
    )
    c["page"] = n
    for s in c["sections"]:
        s["page"] += n - other
    c["offsets"] = [[p + n - other, o] for p, o in c["offsets"]]
    chapters.append(c)


def preface():
    paragraphs = []
    for y, x, l, row in rows(3):
        t = compose_line(3, y, row)
        if (
            y in (45, 80, 148, 168, 182, 228, 274, 306, 367, 386, 442, 459, 470, 481)
            or not paragraphs
            or 90 < y < 110
        ):
            kind = {
                45: "dateline",
                80: "book-heading",
                148: "stars",
                367: "stars",
                442: "signature",
                459: "imprint",
                470: "imprint",
                481: "imprint",
            }.get(y, "")
            paragraphs.append(para(t, kind))
        else:
            paragraphs[-1] = paragraphs[-1][:-4] + " " + t + "</p>"
    add(3, "פתח דבר", style="foreword", sections=[dict(html="".join(paragraphs))])


def tanya():
    a = dict(tanya_rows(75))
    b = dict(tanya_rows(76))
    assert a[602] == b[82].split()[0] == "מאמרות"
    title = para("<b>שער היחוד והאמונה</b>", "book-heading") + para(
        a[82] + " " + a[93], "book-heading"
    )
    first = (
        "<b>"
        + a[120]
        + "</b> "
        + " ".join(text for y, text in a.items() if y == 118 or 120 < y < 602)
    )
    rest = " ".join(t for y, t in b.items() if y < 410)
    add(
        75,
        "תניא • שער היחוד והאמונה",
        style="tanya",
        sections=[
            dict(label="א", html=title + para(first + " " + rest)),
        ],
        offsets=[[75, 0], [76, len(plain(title + first))]],
    )


s67 = [
    (35, 'כתי"ק - מראי מקומות'),
    (36, 'ס"ד: אדמו"ר הרש"ב - ד"ה צאינה וראינה תרנ"ד'),
    (39, 'הוספה לד"ה צאינה וראינה תרנ"ד'),
    (41, 'ס"ה: אדמו"ר הזקן - ד"ה ועתה ישראל תקס"ב'),
    (43, 'ס"ו: אדמו"ר האמצעי - שער היחוד פרק יא'),
    (46, 'ס"ח: אדמו"ר הצמח צדק - אור התורה בשלח'),
    (49, 'ס"ח: הבעש"ט - מאור עינים יתרו'),
    (52, 'ס"ח: הה"מ - אור תורה עקב סימן קס'),
    (83, 'ס"י: אדמו"ר הזקן - תו"א בשלח (סב, ג.)'),
    (54, 'ס"י: אדמו"ר המהר"ש - ד"ה ועתה יגדל נא תרכ"ו'),
    (57, 'סי"א: אדמו"ר הרש"ב - ד"ה אתם נצבים תרד"ע'),
]
s87 = [
    (75, 'ס"ו: הבעש"ט - תניא שעהיוה"א פ"א'),
    (77, 'ס"ו: הה"מ - אור תורה סימן יד'),
    (80, 'ס"ח: אדמו"ר האמצעי - תו"ח בשלח'),
    (82, 'ס"ח: אדמו"ר הצמח צדק - אור התורה בשלח'),
    (83, 'ס"ח: אדמו"ר הזקן - תו"א בשלח'),
    (87, 'ס"ח: אדמו"ר המהר"ש - ד"ה נפתלי אילה תרכ"ז'),
    (89, 'ס"ח: אדמו"ר הרש"ב - ד"ה ויאמר אד\' ה\' עטר"ת'),
]
a67 = "באתי לגני ה'תשכ\"ז"
a87 = "באתי לגני ה'תשמ\"ז"
first = "מאמר הרביעי בהמשך באתי לגני ה'שי\"ת"
transcripts = [
    (95, 'מאמר ד"ה ' + a67 + " – רשימה מילולית"),
    (111, 'מאמר ד"ה ' + a87 + " – רשימה מילולית"),
]
extra = [(123, 'ביאור משולב על סעיף י"ז'), (127, "עיונים")]


SOURCE_CALL = re.compile(r"\{(\d+|[א-ת]{1,2})\}")


def source_paragraph(role, text):
    # The transcription uses {label} only for references seen on the scan.
    text = SOURCE_CALL.sub(r"<sup>\1</sup>", escape(text, quote=False))
    if role == "key-title":
        return para("<b>" + text + "</b>", "book-heading source-key")
    if role in ("title", "date"):
        return para("<b>" + text + "</b>" if role == "title" else text, "book-heading")
    if role == "body":
        # These are type changes at the beginnings of extracts in this printing.
        text = re.sub(
            r"^((?:\(?[א-ת]{1,2}\) )?)(ולהבין|וביאור|ועתה|והנמשל|והנה|קיצור[.]?|וידבר|אך|ולכן|והעצה|מה|ונמשיל|במדרש|ולכאורה|ועל|גם|וזהו|והענין|לסוסתי|והמשכה)(?= )",
            r"\1<b>\2</b>",
            text,
        )
        return para(text)
    return para(text, "source-" + role)


def sources(items, end):
    transcription = json.loads(Path("scripts/iyun_sources.json").read_text())
    for (n, title), stop in zip(items, [n for n, _ in items[1:]] + [end + 1]):
        # Preserve the page images as optional witnesses for uncertain readings.
        photo(n, stop - 1, title)
        chapter = chapters[-1]
        chapter.pop("src")
        scans = chapter.pop("sheets")
        if n == 35:
            # Just the handwriting, with the printed corrections applied.
            manuscript = d[n - 1].get_pixmap(
                matrix=fitz.Matrix(5, 5), clip=fitz.Rect(211, 181, 410, 581), colorspace=fitz.csGRAY
            )
            path = out / "manuscript.png"
            manuscript.save(str(path))
            chapter["manuscript"] = dict(src=str(path), width=manuscript.width, height=manuscript.height)
        sections, offsets, notes = [], [], []
        offset = 0
        # A note may be printed on a different leaf from its call.
        calls = set()
        for scan in scans:
            number = scan["page"]
            data = transcription[str(number)]
            paragraphs = []
            for role, text in data["paragraphs"]:
                if role in ("context", "muted-note", "muted-title"):
                    continue
                if role == "note":
                    raise ValueError(f"Page {number}: put unnumbered references in phraseNotes")
                calls.update(SOURCE_CALL.findall(text))
                paragraphs.append(source_paragraph(role, text))
            body = "".join(paragraphs)
            sections.append(dict(label=str(number - 2), html=body))
            if data.get("continues"):
                sections[-1]["continues"] = True
            for entry in data.get("phraseNotes", []):
                anchor = dict(section=len(sections), **entry["anchor"])
                notes.append(dict(anchor=anchor, page=number, html=para(escape(entry["text"], quote=False))))
            offsets.append([number, offset])
            offset += len(plain(body))
        for number, _ in offsets:
            for key, line in transcription[str(number)].get("notes", {}).items():
                if key in calls:
                    html = para(key + ") " + escape(line, quote=False))
                    notes.append(dict(label=key, page=number, html=html))
        chapter.update(
            style="archive", scans=scans, sections=sections, offsets=offsets, notes=notes
        )


def build():
    photo(1, 1, "שער")
    index(
        2,
        "מפתח כללי",
        [
            (3, "פתח דבר"),
            (4, "מפתח"),
            (5, first),
            (15, 'מאמר ד"ה ' + a67),
            (33, 'דרושי רבותינו נשיאנו - תשכ"ז'),
            (61, 'מאמר ד"ה ' + a87),
            (73, 'דרושי רבותינו נשיאנו - תשמ"ז'),
            (93, "רשימה מילולית של המאמרים"),
            (121, 'הוספות לסעיף י"ז'),
        ],
    )
    pix = d[1].get_pixmap(matrix=fitz.Matrix(4, 4), clip=fitz.Rect(182, 499, 250, 577))
    pix.save(str(out / "seal.png"))
    preface()
    index(
        4,
        "מפתח",
        [
            (0, first),
            (7, "פרקים ט\"ז – כ'"),
            (0, a67),
            (17, 'מאמר ד"ה ' + a67 + "."),
            *s67,
            (0, a87),
            (63, 'מאמר ד"ה ' + a87 + "."),
            *s87,
            (0, "רשימה מילולית"),
            *transcripts,
            (0, 'הוספות לסעיף י"ז'),
            *extra,
        ],
    )
    divider(5, first)
    first_discourse()
    divider(15, a67)
    discourse(17, 10, 16)
    divider(33, 'דרושי רבותינו נשיאנו - תשכ"ז -')
    index(34, "מראי מקומות • תשכ״ז", s67)
    sources([pair for pair in s67 if pair[0] != 83], 60)
    divider(61, a87)
    discourse(63, 27, 10)
    divider(73, 'דרושי רבותינו נשיאנו - תשמ"ז -')
    index(74, "מראי מקומות • תשמ״ז", s87)
    tanya()
    sources(s87[1:], 91)
    divider(93, "רשימה מילולית")
    index(94, "מפתח • רשימה מילולית", transcripts)
    digital(95, 109, "רשימה מילולית • תשכ״ז", "transcript")
    digital(111, 120, "רשימה מילולית • תשמ״ז", "transcript")
    divider(121, 'הוספות לסעיף י"ז')
    index(122, "מפתח • הוספות לסעיף י״ז", extra)
    digital(123, 126, extra[0][1], "commentary")
    digital(127, 136, "עיונים בסעיף י״ז", "study")
    photo(139, 139, "פרטי הדפוס")
    photo(140, 140, "כריכה אחורית")
    ids = {c["page"] for c in chapters}
    assert len(ids) == len(chapters)
    # The shared Lahak text inherits this edition's faces and running header.
    for c in chapters:
        kind = c.pop("style", c.get("sheet", {}).get("layout", "image"))
        if "preset" in c:
            assert c["preset"] == "maamar-lahak"
            c["preset"] = "maamar-seder-dach"
        elif kind == "archive":
            c["preset"] = "archive-manuscript" if "manuscript" in c else "archive-vilna"
        elif kind == "maamar":
            c["preset"] = "maamar-seder-dach-glosses"
        elif kind in ("image", "foreword", "index", "divider"):
            c["preset"] = kind + "-seder-dach"
        else:
            c["preset"] = kind
        for r in c.get("sheet", {}).get("rows", []):
            if "part" in r:
                assert r["part"] in ids
    Path("books/iyun.json").write_text(
        json.dumps(
            dict(presentationVersion=1, title="Bosi LeGani · LeIyuna", pdf="books/iyun.pdf", chapters=chapters),
            ensure_ascii=False,
            indent=2,
        )
        + "\n"
    )


if __name__ == "__main__":
    build()
