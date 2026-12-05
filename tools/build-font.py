"""Builds the "RetroAvia Pixel" web font from the game's own bitmap glyphs
(src/art/font.js) — self-hosted, no third-party font request.

    node tools/font-json.mjs > /tmp/glyphs.json
    python3 tools/build-font.py /tmp/glyphs.json public/fonts/retroavia-pixel

Writes .woff (and .ttf). Each pixel becomes a 100x100 square in a 1000
units-per-em grid, so the font is pixel-exact at 10px, 20px, 30px...
Outlines are traced from the pixel edges (no overlapping squares), so
nothing shows hairline seams at any size.
"""
import json, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

src, out = sys.argv[1], sys.argv[2]
data = json.load(open(src, encoding='utf8'))
M = data['metrics']
U = 100                      # units per pixel
UPM = 1000
BASE = M['baseline']         # rows above the baseline in the glyph grid (0..10)
ASC = BASE * U               # 900: accent zone + cap height
DESC = (M['accent'] + M['cap'] + M['descent'] - BASE) * U  # 200

def trace(rows):
    """Pixel union → closed contours (clockwise outer, TrueType style)."""
    h = len(rows); w = len(rows[0]) if rows else 0
    on = lambda x, y: 0 <= y < h and 0 <= x < w and rows[y][x] == '#'
    contours = []
    # Note: a vertex can start two edges where two pixels touch diagonally;
    # handle it with a multimap.
    multi = {}
    for y in range(h):
        for x in range(w):
            if not on(x, y): continue
            if not on(x, y - 1): multi.setdefault((x, y), []).append((x + 1, y))
            if not on(x + 1, y): multi.setdefault((x + 1, y), []).append((x + 1, y + 1))
            if not on(x, y + 1): multi.setdefault((x + 1, y + 1), []).append((x, y + 1))
            if not on(x - 1, y): multi.setdefault((x, y + 1), []).append((x, y))
    while multi:
        start = next(iter(multi))
        pts = [start]
        cur = start
        prev_dir = None
        while True:
            outs = multi[cur]
            nxt = outs.pop(0)
            if not outs: del multi[cur]
            if nxt == start:
                break
            pts.append(nxt)
            cur = nxt
            if cur not in multi:
                break
        # drop collinear points
        simple = []
        n = len(pts)
        for i in range(n):
            a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]
            if (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) != 0:
                simple.append(b)
        # traced clockwise with y pointing down → reverse, so outer contours
        # are clockwise in the font's y-up space (TrueType convention)
        contours.append(simple[::-1])
    return contours

fb = FontBuilder(UPM, isTTF=True)
names = ['.notdef', 'space']
cmap = {32: 'space'}
glyph_rows = {}
for ch, g in data['glyphs'].items():
    cp = ord(ch)
    name = f'uni{cp:04X}' if cp < 0x10000 else f'u{cp:05X}'
    if name in glyph_rows: 
        cmap[cp] = name
        continue
    names.append(name)
    cmap[cp] = name
    glyph_rows[name] = g
fb.setupGlyphOrder(names)
fb.setupCharacterMap(cmap)

glyphs = {}
metrics = {}
def empty():
    return TTGlyphPen(None).glyph()
nd = TTGlyphPen(None)
for (x0, y0, x1, y1) in [(50, 0, 450, 700)]:
    nd.moveTo((x0, y0)); nd.lineTo((x0, y1)); nd.lineTo((x1, y1)); nd.lineTo((x1, y0)); nd.closePath()
glyphs['.notdef'] = nd.glyph(); metrics['.notdef'] = (500, 50)
glyphs['space'] = empty(); metrics['space'] = ((M['spaceWidth'] + M['spacing']) * U, 0)
for name, g in glyph_rows.items():
    pen = TTGlyphPen(None)
    for contour in trace(g['rows']):
        pts = [(x * U, (BASE - y) * U) for (x, y) in contour]
        pen.moveTo(pts[0])
        for p in pts[1:]: pen.lineTo(p)
        pen.closePath()
    glyphs[name] = pen.glyph()
    metrics[name] = ((g['w'] + M['spacing']) * U, 0)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=ASC, descent=-DESC)
fb.setupNameTable({'familyName': 'RetroAvia Pixel', 'styleName': 'Regular',
                   'uniqueFontIdentifier': 'RetroAviaPixel-Regular', 'fullName': 'RetroAvia Pixel',
                   'psName': 'RetroAviaPixel-Regular', 'version': 'Version 1.0',
                   'copyright': 'RetroAvia — The Dark Chronicles. Font disegnato per il gioco.'})
fb.setupOS2(sTypoAscender=ASC, sTypoDescender=-DESC, sTypoLineGap=100, usWinAscent=ASC, usWinDescent=DESC,
            sxHeight=M['xHeight'] * U, sCapHeight=M['cap'] * U, fsType=0)
fb.setupPost()
fb.save(out + '.ttf')
fb.font.flavor = 'woff'
fb.font.save(out + '.woff')
print('glyphs:', len(names), '→', out + '.woff')
