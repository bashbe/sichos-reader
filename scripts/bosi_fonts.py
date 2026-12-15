"""Rebuild Bosi LeGani's embedded subsets for Unicode text in this edition.

Run at the repo root with PyMuPDF, fonttools and Brotli. Object numbers
and legacy encodings refer specifically to the bundled 56-page PDF.
"""
from collections import defaultdict
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from struct import unpack_from
import logging

import fitz
from fontTools.cffLib import CFFFontSet
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

logging.getLogger('fontTools.ttLib.tables._h_e_a_d').setLevel(logging.ERROR)
doc = fitz.open('books/bosi.pdf')
out = Path('fonts/bosi')
out.mkdir(exist_ok=True)
codes = defaultdict(dict)
for page in list(doc)[2:-2]:
    ids = {f[3].split('+')[-1]:f[0] for f in reversed(page.get_fonts())}
    for run in page.get_texttrace():
        ref = ids[run['font'].split('+')[-1]]
        for code, gid, _, _ in run['chars']:
            codes[ref][gid] = chr(code)

# Type 1 fonts store Hebrew in the MacRoman high byte range. TrueType
# uses Latin-1. Several CID subsets refer directly to consecutive glyph IDs.
starts = {250:66, 254:66, 255:64, 259:64, 261:116, 262:66, 266:66,
          279:64, 281:66}
symbols = {
    232:{26:'פּ', 27:'ַ', 55:'ָ'}, 243:{94:'-'},
    254:{123:'ָ'}, 281:{52:'פּ', 123:'ָ', 124:'ַ'},
    262:{124:'ַ', 157:'־'}, 266:{160:'—'},
    261:{5:'"', 9:"'", 14:',', 16:'.', 44:'—'},
    280:{39:'ל',63:'ע'},
}
latin = {211,220}
abc = ''.join(chr(1488+i) for i in range(27))


def unicode_char(k, gid, char):
    if k in latin:
        return char
    if gid in symbols.get(k, {}):
        return symbols[k][gid]
    if k in starts:
        index = gid - starts[k]
        if 0 <= index < 27:
            return abc[index]
        if char == '\ufffd' or k in (259,262,266):
            return {5:'"',10:"'",15:',',16:'.',28:':',159:'—'}.get(gid)
        return {'Z':'"', 'Ð':'—', 'Î':'־'}.get(char, char if char.isascii() else None)
    if char == 'Z':
        return '—'
    encoding = 'mac_roman' if k in (232,238,249) else 'latin1'
    letters = bytes(range(224,251)).decode(encoding)
    if char in letters:
        return abc[letters.index(char)]
    return char if char.isascii() else None


@lru_cache(None)
def source(k):
    _, ext, _, data = doc.extract_font(k)
    if ext == 'cff':
        cff = CFFFontSet()
        cff.decompile(BytesIO(data), None)
        return cff[0]
    return TTFont(BytesIO(data))


def outline(k, gid):
    f = source(k)
    shape = RecordingPen()
    if isinstance(f, TTFont):
        # The PDF trims the unused tail of hmtx on some CID fonts.
        gid_metric = min(gid, f['hhea'].numberOfHMetrics-1)
        width = unpack_from('>H', f.reader['hmtx'], 4*gid_metric)[0]
        glyph = f['glyf'][f.getGlyphName(gid)]
        glyph.draw(shape, f['glyf'])
        scale = 1000/f['head'].unitsPerEm
    else:
        glyph = f.CharStrings[f.charset[gid]]
        glyph.draw(shape)
        width, scale = glyph.width, 1
    pen = RecordingPen()
    shape.replay(TransformPen(pen, (scale,0,0,scale,0,0)))
    return round(width*scale), pen


def build(name, refs, space=None, accents=()):
    chars = {}
    for k in refs:
        for gid, code in sorted(codes[k].items()):
            ch = unicode_char(k, gid, code)
            if ch and ch != ' ' and ch not in chars:
                width, pen = outline(k,gid)
                if pen.value:
                    chars[ch] = width, pen
    if space is None:
        space = outline(refs[0], 3)[0] if isinstance(source(refs[0]),TTFont) else outline(refs[0],1)[0]
    chars[' '] = space, RecordingPen()
    aliases = {'\xa0':' ', '׳':"'", '״':'"', '־':'-'}
    for ch,k,gid in accents:
        chars[ch] = outline(k,gid)
    # These signs were printed as separate overlaid glyphs. Keep the
    # source outlines and center the zero-advance marks on their base.
    marks = [ch for ch in chars if ch in 'ַָּ']
    if 'פּ' in chars and 'פ' in chars:
        chars['ּ'] = 0, RecordingPen()
    names = {ch:f'uni{ord(ch):04X}' for ch in chars}
    cmap = {ord(ch):n for ch,n in names.items()}
    for ch,base in aliases.items():
        if base in names:
            cmap.setdefault(ord(ch),names[base])
    metrics, drawings = {}, {}
    for ch,(width,pen) in [(None,(500,RecordingPen())),*chars.items()]:
        key = names.get(ch,'.notdef')
        box = BoundsPen(None)
        pen.replay(box)
        if ch in marks:
            width = 0
        metrics[key] = width, round(box.bounds[0]) if box.bounds else 0
        drawing = T2CharStringPen(width,None)
        pen.replay(drawing)
        drawings[key] = drawing.getCharString()
    fb = FontBuilder(1000,isTTF=False)
    fb.setupGlyphOrder(list(drawings))
    fb.setupCharacterMap(cmap)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=820,descent=-280)
    family = 'Bosi '+name.removesuffix('-Bold')
    ps = 'Bosi-'+name
    bold = name.endswith('-Bold')
    fb.setupNameTable(dict(familyName=family,styleName='Bold' if bold else 'Regular',
                           psName=ps,fullName='Bosi '+name,uniqueFontIdentifier=ps))
    fb.setupOS2(sTypoAscender=820,sTypoDescender=-280,usWinAscent=940,
                usWinDescent=340,usWeightClass=700 if bold else 400)
    fb.setupPost()
    fb.setupCFF(ps,dict(FullName='Bosi '+name,FamilyName=family,
                        Weight='Bold' if bold else 'Regular'),drawings,{})
    features = ['languagesystem DFLT dflt;', 'languagesystem hebr dflt;']
    if 'ּ' in names:
        features.append('feature ccmp { sub uni05E4 uni05BC by uniFB44; } ccmp;')
    if marks:
        for ch in marks:
            features.append(f'markClass {names[ch]} <anchor {chars[ch][0]//2} 0> @below;')
        features.append('feature mark {')
        for ch in abc+'פּ':
            if ch in chars:
                features.append(f'pos base {names[ch]} <anchor {chars[ch][0]//2} 0> mark @below;')
        features.append('} mark;')
    addOpenTypeFeaturesFromString(fb.font, '\n'.join(features))
    fb.font['head'].created = fb.font['head'].modified = 3800000000
    fb.font.recalcTimestamp = False
    fb.font.flavor = 'woff2'
    path = out/(name+'.woff2')
    fb.save(path)
    print(name, ''.join(c for c in abc if c in chars), len(cmap))


build('VTFrank',[232])
build('VTFrank-Bold',[233])
build('VTNarksim',[240])
build('VTNarksim-Bold',[239])
build('VTHadassah',[243])
build('VTHadassah-Bold',[242,261],208)
build('VTMiryam',[238])
build('VTDavid',[249])
build('VTDavid-Bold',[247])
build('Heilig',[254,281,262],279)
build('Heilig-Bold',[266,250],279)
build('Meilig',[255,279,259],253)
build('LetterTitle-Bold',[280],230,[('ָ',281,123)])
build('LetterLabel-Bold',[276],230)
build('Translation',[257],220)
build('Palatino',[220])
build('PalatinoItalic',[211])
