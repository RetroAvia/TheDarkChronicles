// Dumps the pixel font's glyphs as JSON for tools/build-font.py.
import { GLYPHS, FONT_METRICS } from '../src/art/font.js';
const glyphs = {};
for (const [ch, g] of GLYPHS) glyphs[ch] = g;
process.stdout.write(JSON.stringify({ metrics: FONT_METRICS, glyphs }));
