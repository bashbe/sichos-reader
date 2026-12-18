"""Re-encode the printed title fonts on page one of the three public booklets.

Run at the repo root with PyMuPDF, FontTools and Brotli. These PDFs use
legacy glyph IDs and, in the study edition, a nonstandard Unicode map.
"""
import json
import logging
from io import BytesIO
from pathlib import Path
from struct import unpack_from

import fitz
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

logging.getLogger("fontTools.ttLib.tables._h_e_a_d").setLevel(logging.ERROR)
out = Path("fonts/covers")
out.mkdir(exist_ok=True)
catalog = json.loads(Path("library.json").read_text())


def source(pdf, ref):
    with fitz.open(f"books/{pdf}.pdf") as doc:
        assert ref in {entry[0] for entry in doc[0].get_fonts()}
        return TTFont(BytesIO(doc.extract_font(ref)[-1]))


def build(family, mapping, sources, separator):
    chars = {" "}
    for book in catalog:
        if book.get("coverFont") == family:
            for line in book["coverTitle"].values():
                chars.update(line.replace("\n", ""))
    shapes = {".notdef": TTGlyphPen(None).glyph()}
    metrics = {".notdef": (1024, 0)}
    cmap = {}
    for char in sorted(chars):
        scale, rise = 1, 0
        if char == separator[0]:
            _, font, gid, scale, rise = separator
        else:
            gid = mapping[char]
            font = next(f for f in sources if char == " " or
                        f["glyf"][f.getGlyphName(gid)].numberOfContours)
        assert font["head"].unitsPerEm == 2048
        glyph = font["glyf"][font.getGlyphName(gid)]
        assert char == " " or glyph.numberOfContours > 0
        name = f"uni{ord(char):04X}"
        pen = TTGlyphPen(None)
        glyph.draw(TransformPen(pen, (scale, 0, 0, scale, 0, rise)), font["glyf"])
        width, bearing = unpack_from(">Hh", font.reader["hmtx"], gid * 4)
        metrics[name] = (round(width * scale), round(bearing * scale))
        shapes[name] = pen.glyph()
        cmap[ord(char)] = name

    fb = FontBuilder(2048, isTTF=True)
    fb.setupGlyphOrder(list(shapes))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(shapes)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=1580, descent=-468)
    fb.setupNameTable(dict(familyName=family, styleName="Bold", psName=family+"-Bold",
                           fullName=family+" Bold", uniqueFontIdentifier=family+"-Bold"))
    fb.setupOS2(sTypoAscender=1580, sTypoDescender=-468, usWinAscent=2048,
                usWinDescent=600, usWeightClass=700, fsSelection=32)
    fb.font["head"].macStyle = 1
    fb.setupPost()
    fb.font.flavor = "woff2"
    fb.save(out / (family+"-Bold.woff2"))


# Both Narkis subsets share glyph numbers but contain different letters.
narkis = {chr(1488+i): 174+i for i in range(27)}
narkis.update({" ": 116, "׳": 122, "״": 118})
# The JDings diamond sits two points higher than the year on the PDF.
build("JNarkis", narkis, [source("original", 696), source("bosi", 335)],
      ("♦", source("bosi", 338), 210, 18.4/28.8, round(2*2048/28.8)))
zellotana = {chr(1488+i): 63-i for i in range(27)}
zellotana.update({" ": 3, "ם": 73, "״": 5})
build("BAWSZellotana", zellotana, [source("iyun", 7594)],
      ("-", source("iyun", 7595), 16, 1, 0))
