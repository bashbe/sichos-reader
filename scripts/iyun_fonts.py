"""Re-encode the embedded subsets used by the Seder Dach study edition.

Run from the repository root with PyMuPDF, FontTools and Brotli.
Use the glyph numbers in this exact PDF, including its legacy Vilna fonts.
"""

import logging
from collections import defaultdict
from io import BytesIO
from pathlib import Path
from struct import unpack_from

import fitz
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

logging.getLogger("fontTools.ttLib.tables._h_e_a_d").setLevel(logging.ERROR)
doc = fitz.open("books/iyun.pdf")
out = Path("fonts/iyun")
out.mkdir(exist_ok=True)
glyphs = defaultdict(dict)
sources = defaultdict(set)
for n in [2, 3, 4, 5, 15, 33, 34, 61, 73, 74, 75, 76, *range(93, 137)]:
    page = doc[n - 1]
    for ref, ext, _, name, *_ in page.get_fonts():
        if ext == "ttf":
            sources[name.split("+")[-1][:24]].add(ref)
    for span in page.get_texttrace():
        for code, gid, *_ in span["chars"]:
            glyphs[span["font"][:24]][chr(code)] = gid


def build(source, name, space, legacy=None):
    key = source[:24]
    fonts = [TTFont(BytesIO(doc.extract_font(i)[-1])) for i in sorted(sources[key])]
    upem = fonts[0]["head"].unitsPerEm
    assert all(f["head"].unitsPerEm == upem for f in fonts)
    codes = glyphs[key]
    if legacy:
        codes = {chr(1488 + i): legacy + i for i in range(27)}
        if legacy == 126:
            codes.update({'"': 5, "'": 9, ":": 28, ".": 16})
    shapes, metrics, cmap = {}, {}, {}
    shapes[".notdef"] = shapes["space"] = TTGlyphPen(None).glyph()
    metrics[".notdef"] = (upem // 2, 0)
    metrics["space"] = (round(space * upem), 0)
    cmap[32] = cmap[160] = "space"
    marks = []
    for ch, gid in sorted(codes.items()):
        if ch.isspace() or ch == "�":
            continue
        for font in fonts:
            if gid >= len(font.getGlyphOrder()):
                continue
            src = font.getGlyphName(gid)
            glyph = font["glyf"][src]
            if not glyph.numberOfContours:
                continue
            # The TT subsets can omit cmap. Resolve composite outlines via glyf.
            pen = TTGlyphPen(None)
            if glyph.isComposite():
                font.setGlyphOrder(font.getGlyphOrder())
                srcset = font.getGlyphSet()
                rec = DecomposingRecordingPen(srcset)
                srcset[src].draw(rec)
                rec.replay(pen)
            else:
                glyph.draw(pen, font["glyf"])
            w = unpack_from(
                ">H", font.reader["hmtx"], 4 * min(gid, font["hhea"].numberOfHMetrics - 1)
            )[0]
            keyname = f"uni{ord(ch):04X}"
            if ch in "ֵַָֹ":
                marks.append((keyname, round((glyph.xMin + glyph.xMax) / 2)))
                w = 0
            shapes[keyname] = pen.glyph()
            metrics[keyname] = (w, glyph.xMin)
            cmap[ord(ch)] = keyname
            break
    for ch, base in [("׳", "'"), ("״", '"'), ("־", "-")]:
        if ord(base) in cmap:
            cmap.setdefault(ord(ch), cmap[ord(base)])
    bold = name.endswith("-Bold")
    family = "Iyun " + name.split("-")[0]
    fb = FontBuilder(upem, isTTF=True)
    fb.setupGlyphOrder(list(shapes))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(shapes)
    fb.setupHorizontalMetrics(metrics)
    asc, desc = round(0.82 * upem), -round(0.26 * upem)
    fb.setupHorizontalHeader(ascent=asc, descent=desc)
    fb.setupNameTable(
        dict(
            familyName=family,
            styleName="Bold" if bold else "Regular",
            psName="Iyun-" + name,
            fullName="Iyun " + name,
            uniqueFontIdentifier="Iyun-" + name,
        )
    )
    fb.setupOS2(
        sTypoAscender=asc,
        sTypoDescender=desc,
        usWinAscent=upem,
        usWinDescent=round(0.4 * upem),
        usWeightClass=700 if bold else 400,
    )
    fb.setupPost()
    if marks:
        rules = ["languagesystem DFLT dflt;", "languagesystem hebr dflt;"]
        for mark, x in marks:
            rules.append(f"markClass {mark} <anchor {x} 0> @point;")
        rules.append("feature mark {")
        for code, k in cmap.items():
            if 1488 <= code <= 1514:
                rules.append(f"pos base {k} <anchor {metrics[k][0] // 2} 0> mark @point;")
        rules.append("} mark;")
        addOpenTypeFeaturesFromString(fb.font, "\n".join(rules))
    fb.font["head"].created = fb.font["head"].modified = 3800000000
    fb.font.recalcTimestamp = False
    fb.font.flavor = "woff2"
    fb.save(out / (name + ".woff2"))
    print(name, "".join(chr(n) for n in sorted(cmap)))


build("FbVilna-Regular", "Vilna", 0.23)
build("FbVilna-Bold", "Vilna-Bold", 0.23)
build("HadassahFriedlaender", "Hadassah", 0.24)
build("HadassahFriedlaender-Bold", "Hadassah-Bold", 0.24)
build("Miriam", "Miriam", 0.26)
build("VTVilna", "VT", 0.25, 126)
build("VTVilna,Bold", "VT-Bold", 0.25, 125)

# The 5710 heading includes a final nun absent from the other Lahak titles.
sources["VTHadassah-Bold"] = {1145}
for run in doc[6].get_texttrace():
    if run["font"] == "VTHadassah-Bold":
        for c, gid, *_ in run["chars"]:
            glyphs["VTHadassah-Bold"][chr(c - 224 + 1488 if 224 <= c <= 250 else c)] = gid
build("VTHadassah-Bold", "Heading-Bold", 0.208)
