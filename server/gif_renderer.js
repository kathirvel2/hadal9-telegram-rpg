/* Studio-quality pure-JS 800×450 256-color anti-aliased GIF89a card renderer
 * Uses pre-baked Inter + JetBrains Mono TrueType alpha masks (zero runtime deps). */
import { drawAtlasText, measureAtlasText } from './font_atlas.js';

const W = 800;
const H = 450;

// Exact RGB design tokens (matching Mini App dark terminal aesthetic)
const RGB = {
  bgTop: [12, 16, 22],
  bgBot: [7, 9, 13],
  panel: [17, 22, 29],
  card: [22, 28, 37],
  cardHi: [28, 36, 48],
  header: [15, 20, 27],
  track: [34, 43, 56],
  border: [39, 49, 63],
  borderHi: [58, 72, 92],
  white: [244, 247, 251],
  soft: [203, 213, 225],
  dim: [142, 155, 172],
  mute: [94, 108, 126],
  green: [14, 203, 129],
  greenHi: [56, 238, 168],
  greenBg: [13, 52, 39],
  greenGlow: [12, 82, 58],
  red: [246, 70, 93],
  redHi: [255, 118, 136],
  redBg: [62, 21, 30],
  redGlow: [92, 24, 36],
  gold: [240, 185, 11],
  goldHi: [252, 217, 104],
  goldBg: [56, 43, 14],
  blue: [59, 130, 246],
  sky: [56, 189, 248],
  blueBg: [18, 40, 68],
  cash: [86, 108, 132],
  silver: [192, 204, 220],
  bronze: [209, 134, 64],
  inkDark: [8, 12, 16],
};

// ── True-color 24-bit RGB anti-aliased canvas ────────────────────────────────
class RgbCanvas {
  constructor(w = W, h = H) {
    this.w = w;
    this.h = h;
    this.rgb = new Uint8Array(w * h * 3);
  }

  fillLinearVGradient(topRgb, botRgb) {
    const { w, h, rgb } = this;
    for (let y = 0; y < h; y++) {
      const t = y / (h - 1);
      const r = Math.round(topRgb[0] + (botRgb[0] - topRgb[0]) * t);
      const g = Math.round(topRgb[1] + (botRgb[1] - topRgb[1]) * t);
      const b = Math.round(topRgb[2] + (botRgb[2] - topRgb[2]) * t);
      const row = y * w * 3;
      for (let x = 0; x < w; x++) {
        const i = row + x * 3;
        rgb[i] = r;
        rgb[i + 1] = g;
        rgb[i + 2] = b;
      }
    }
  }

  blendPixel(x, y, col, alpha) {
    if (alpha <= 0) return;
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const i = (iy * this.w + ix) * 3;
    if (alpha >= 1) {
      this.rgb[i] = col[0];
      this.rgb[i + 1] = col[1];
      this.rgb[i + 2] = col[2];
    } else {
      const inv = 1 - alpha;
      this.rgb[i] = Math.round(this.rgb[i] * inv + col[0] * alpha);
      this.rgb[i + 1] = Math.round(this.rgb[i + 1] * inv + col[1] * alpha);
      this.rgb[i + 2] = Math.round(this.rgb[i + 2] * inv + col[2] * alpha);
    }
  }

  radialGlow(cx, cy, radius, col, strength = 0.28) {
    const x0 = Math.max(0, Math.floor(cx - radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + radius));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + radius));
    const rInv = 1 / radius;
    const { rgb, w } = this;
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * w * 3;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const d = Math.hypot(dx, dy) * rInv;
        if (d >= 1) continue;
        // Smooth cubic falloff
        const a = strength * (1 - d) * (1 - d) * (1 - d * 0.5);
        const i = row + x * 3;
        rgb[i] = Math.min(255, Math.round(rgb[i] + col[0] * a));
        rgb[i + 1] = Math.min(255, Math.round(rgb[i + 1] + col[1] * a));
        rgb[i + 2] = Math.min(255, Math.round(rgb[i + 2] + col[2] * a));
      }
    }
  }

  fillRect(x, y, w, h, col, alpha = 1) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blendPixel(px, py, col, alpha);
      }
    }
  }

  /**
   * Signed-distance anti-aliased rounded rectangle with optional border & glass top highlight.
   */
  roundRect(x, y, w, h, r, fillCol, borderCol = null, fillAlpha = 1, borderWidth = 1) {
    const rr = Math.min(r, w / 2, h / 2);
    const pad = Math.ceil(borderWidth + 2);
    const x0 = Math.max(0, Math.floor(x - pad));
    const y0 = Math.max(0, Math.floor(y - pad));
    const x1 = Math.min(this.w - 1, Math.ceil(x + w + pad));
    const y1 = Math.min(this.h - 1, Math.ceil(y + h + pad));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const hx = w / 2 - rr;
    const hy = h / 2 - rr;

    for (let py = y0; py <= y1; py++) {
      const qy = Math.abs(py + 0.5 - cy) - hy;
      for (let px = x0; px <= x1; px++) {
        const qx = Math.abs(px + 0.5 - cx) - hx;
        const ox = Math.max(qx, 0);
        const oy = Math.max(qy, 0);
        const dist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - rr;

        if (dist < 0.75) {
          const fillCov = Math.max(0, Math.min(1, 0.5 - dist)) * fillAlpha;
          if (fillCol && fillCov > 0) {
            this.blendPixel(px, py, fillCol, fillCov);
          }
          if (borderCol) {
            const bDist = Math.abs(dist + borderWidth * 0.5) - borderWidth * 0.5;
            const bCov = Math.max(0, Math.min(1, 0.65 - bDist));
            if (bCov > 0) {
              this.blendPixel(px, py, borderCol, bCov);
            }
          }
        }
      }
    }
  }

  fillCircle(cx, cy, r, col, alpha = 1) {
    const x0 = Math.max(0, Math.floor(cx - r - 2));
    const y0 = Math.max(0, Math.floor(cy - r - 2));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + 2));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + 2));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - r;
        if (d < 0.8) {
          const a = Math.max(0, Math.min(1, 0.5 - d)) * alpha;
          this.blendPixel(px, py, col, a);
        }
      }
    }
  }

  /**
   * Smooth anti-aliased capsule line segment (zero jagged stair-stepping).
   */
  drawLineAA(x0, y0, x1, y1, col, width = 2.4, alpha = 1) {
    const half = width / 2;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - half - 2));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1) + half + 2));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - half - 2));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1) + half + 2));
    const vx = x1 - x0;
    const vy = y1 - y0;
    const lenSq = vx * vx + vy * vy || 1;

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const wx = px + 0.5 - x0;
        const wy = py + 0.5 - y0;
        const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
        const dx = wx - vx * t;
        const dy = wy - vy * t;
        const dist = Math.hypot(dx, dy) - half;
        if (dist < 0.9) {
          const a = Math.max(0, Math.min(1, 0.55 - dist)) * alpha;
          this.blendPixel(px, py, col, a);
        }
      }
    }
  }

  drawPolylineWithArea(points, lineCol, lineWidth = 2.8, areaBottomY = null, areaAlpha = 0.22) {
    if (points.length < 2) return;
    if (areaBottomY !== null) {
      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const xStart = Math.max(0, Math.floor(Math.min(p0[0], p1[0])));
        const xEnd = Math.min(this.w - 1, Math.ceil(Math.max(p0[0], p1[0])));
        const dx = p1[0] - p0[0] || 1;
        for (let px = xStart; px <= xEnd; px++) {
          const t = Math.max(0, Math.min(1, (px - p0[0]) / dx));
          const topY = p0[1] + (p1[1] - p0[1]) * t;
          const span = Math.max(1, areaBottomY - topY);
          const y0 = Math.max(0, Math.floor(topY));
          const y1 = Math.min(this.h - 1, Math.ceil(areaBottomY));
          for (let py = y0; py <= y1; py++) {
            const frac = 1 - (py - topY) / span;
            this.blendPixel(px, py, lineCol, areaAlpha * frac * frac);
          }
        }
      }
    }
    for (let i = 0; i < points.length - 1; i++) {
      this.drawLineAA(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], lineCol, lineWidth);
    }
  }

  text(fontName, str, x, y, col = RGB.white, align = 'left') {
    return drawAtlasText(this.rgb, this.w, this.h, fontName, str, x, y, col, align);
  }

  measure(fontName, str) {
    return measureAtlasText(fontName, str);
  }
}

// ── Fast 256-color palette quantizer (median cut + pinned UI accents) ────────
function buildPaletteFromFrame(rgb, maxColors = 256) {
  const pinned = [
    RGB.bgTop, RGB.bgBot, RGB.panel, RGB.card, RGB.cardHi,
    RGB.border, RGB.borderHi, RGB.white, RGB.soft, RGB.dim, RGB.mute,
    RGB.green, RGB.greenHi, RGB.red, RGB.redHi, RGB.gold, RGB.goldHi,
    RGB.blue, RGB.sky, RGB.cash, RGB.silver, RGB.bronze,
  ];
  // Collect sampled pixels (stride 4 pixels = 12 bytes) into median-cut bucket
  const samples = [];
  for (let i = 0; i < rgb.length; i += 12) {
    samples.push([rgb[i], rgb[i + 1], rgb[i + 2]]);
  }

  const targetCount = Math.max(16, maxColors - pinned.length);
  const buckets = [samples];

  while (buckets.length < targetCount) {
    let splitIdx = -1;
    let bestRange = -1;
    let bestCh = 0;
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (b.length < 4) continue;
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
      for (let j = 0; j < b.length; j += 2) {
        const p = b[j];
        if (p[0] < rMin) rMin = p[0];
        if (p[0] > rMax) rMax = p[0];
        if (p[1] < gMin) gMin = p[1];
        if (p[1] > gMax) gMax = p[1];
        if (p[2] < bMin) bMin = p[2];
        if (p[2] > bMax) bMax = p[2];
      }
      const rr = rMax - rMin, gr = gMax - gMin, br = bMax - bMin;
      const mx = Math.max(rr, gr, br);
      if (mx > bestRange) {
        bestRange = mx;
        splitIdx = i;
        bestCh = mx === rr ? 0 : mx === gr ? 1 : 2;
      }
    }
    if (splitIdx === -1 || bestRange <= 3) break;
    const b = buckets.splice(splitIdx, 1)[0];
    b.sort((a, c) => a[bestCh] - c[bestCh]);
    const mid = b.length >> 1;
    buckets.push(b.slice(0, mid), b.slice(mid));
  }

  const palette = [...pinned];
  for (const b of buckets) {
    if (palette.length >= maxColors) break;
    if (!b.length) continue;
    let sr = 0, sg = 0, sb = 0;
    for (let i = 0; i < b.length; i++) {
      sr += b[i][0]; sg += b[i][1]; sb += b[i][2];
    }
    palette.push([Math.round(sr / b.length), Math.round(sg / b.length), Math.round(sb / b.length)]);
  }
  while (palette.length < 256) palette.push([0, 0, 0]);
  return palette;
}

function quantizeFrame(rgb, palette, lutCache) {
  const n = W * H;
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let idx = lutCache[key];
    if (idx === -1) {
      let best = 0;
      let bestDist = Infinity;
      for (let p = 0; p < 256; p++) {
        const pal = palette[p];
        const dr = r - pal[0];
        const dg = g - pal[1];
        const db = b - pal[2];
        // Perceptual RGB weighting (green matters most to human eyes)
        const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
        if (d < bestDist) {
          bestDist = d;
          best = p;
          if (d === 0) break;
        }
      }
      lutCache[key] = best;
      idx = best;
    }
    out[i] = idx;
  }
  return out;
}

// ── GIF89a + LZW Encoder (256 colors, minCodeSize = 8) ───────────────────────
function writeU16(out, v) {
  out.push(v & 0xff, (v >> 8) & 0xff);
}

function lzwCompress8(pixels) {
  const clearCode = 256;
  const eoiCode = 257;
  let codeSize = 9;
  let nextCode = 258;
  const map = new Map();
  const bytes = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emit = (code) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      bytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  emit(clearCode);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i];
    const key = (prefix << 8) | k;
    const hit = map.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      emit(prefix);
      if (nextCode < 4096) {
        map.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode);
        map.clear();
        codeSize = 9;
        nextCode = 258;
      }
      prefix = k;
    }
  }
  emit(prefix);
  emit(eoiCode);
  if (bitCount > 0) bytes.push(bitBuf & 0xff);

  const packed = [8]; // minCodeSize = 8 for 256 colors
  let idx = 0;
  while (idx < bytes.length) {
    const chunk = Math.min(255, bytes.length - idx);
    packed.push(chunk);
    for (let j = 0; j < chunk; j++) packed.push(bytes[idx + j]);
    idx += chunk;
  }
  packed.push(0);
  return packed;
}

function encodeGifFrames(rgbFrames, delaysMs) {
  // Build optimal 256-color palette from the hero (final) frame
  const palette = buildPaletteFromFrame(rgbFrames[rgbFrames.length - 1], 256);
  const lut = new Int16Array(64 * 64 * 64);
  lut.fill(-1);

  const out = [];
  // Header GIF89a
  out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
  writeU16(out, W);
  writeU16(out, H);
  out.push(0xf7, 0x00, 0x00); // GCT=1, 256 colors (size=7)
  for (let i = 0; i < 256; i++) {
    out.push(palette[i][0], palette[i][1], palette[i][2]);
  }
  // Infinite loop NETSCAPE2.0
  out.push(0x21, 0xff, 0x0b, 0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, 0x03, 0x01, 0x00, 0x00, 0x00);

  for (let f = 0; f < rgbFrames.length; f++) {
    const delayCs = Math.max(2, Math.round((delaysMs[f] || 80) / 10));
    out.push(0x21, 0xf9, 0x04, 0x04);
    writeU16(out, delayCs);
    out.push(0x00, 0x00);
    out.push(0x2c);
    writeU16(out, 0);
    writeU16(out, 0);
    writeU16(out, W);
    writeU16(out, H);
    out.push(0x00);

    const indexed = quantizeFrame(rgbFrames[f], palette, lut);
    const lzw = lzwCompress8(indexed);
    for (let i = 0; i < lzw.length; i++) out.push(lzw[i]);
  }
  out.push(0x3b);
  return Buffer.from(out);
}

// ── Shared helpers & sleek card shell ────────────────────────────────────────
function easeOut(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) ** 3;
}

function fmtUsd(val, sign = false) {
  const n = Number(val || 0);
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n < 0) return `-$${abs}`;
  if (sign && n > 0) return `+$${abs}`;
  return `$${abs}`;
}

function fmtPrice(val, decimals = 2) {
  const n = Number(val || 0);
  if (n < 0.0001) return `$${n.toFixed(6)}`;
  if (n < 1) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.min(2, decimals) })}`;
}

function clipText(str, maxLen = 22) {
  const s = String(str || '').trim();
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}.` : s;
}

function drawCardBase(cv, subtitle, accent, glowX, glowY, badge, frameIdx, totalFrames) {
  cv.fillLinearVGradient(RGB.bgTop, RGB.bgBot);
  cv.radialGlow(glowX, glowY, 270, accent, 0.16);
  cv.radialGlow(W - 120, 70, 180, RGB.blue, 0.05);

  // Main rounded frame
  cv.roundRect(14, 14, W - 28, H - 28, 22, RGB.panel, RGB.border, 0.9, 1.4);

  // Animated top progress accent bar
  const barProg = easeOut((frameIdx + 1) / Math.max(1, totalFrames * 0.6));
  cv.fillRect(36, 14, (W - 72) * barProg, 3.5, accent, 0.95);

  // Header
  cv.roundRect(34, 32, 34, 34, 10, RGB.greenBg, RGB.green, 1, 1.2);
  cv.drawLineAA(42, 54, 48, 47, RGB.greenHi, 2.4);
  cv.drawLineAA(48, 47, 53, 51, RGB.greenHi, 2.4);
  cv.drawLineAA(53, 51, 60, 42, RGB.greenHi, 2.4);

  cv.text('ui', 'PaperPulse', 80, 34, RGB.white);
  cv.text('micro', subtitle, 80, 55, RGB.dim);

  // Live pill badge
  const pillW = Math.max(76, cv.measure('micro', badge) + 34);
  const px = W - 34 - pillW;
  cv.roundRect(px, 36, pillW, 26, 13, RGB.card, RGB.borderHi, 1, 1);
  const dotCol = frameIdx % 2 === 0 ? RGB.greenHi : RGB.green;
  cv.fillCircle(px + 15, 49, 4.2, dotCol);
  cv.text('micro', badge, px + 26, 43, RGB.soft);

  // Subtle divider
  cv.fillRect(34, 80, W - 68, 1, RGB.border, 0.85);
}

// ── 1. HD Animated Portfolio Card ────────────────────────────────────────────
export function renderPortfolioGif(portfolio, feedStatus = {}) {
  const totalFrames = 10;
  const frames = [];
  const delays = [];

  const up = Number(portfolio.totalPnl || 0) >= 0;
  const accent = up ? RGB.green : RGB.red;
  const accentHi = up ? RGB.greenHi : RGB.redHi;
  const accentBg = up ? RGB.greenBg : RGB.redBg;

  const startEq = Number(portfolio.startingBalance || 10000);
  const endEq = Number(portfolio.totalEquity || startEq);
  let rawPts = (portfolio.equityCurve || []).map((c) => Number(c.equity || startEq));
  if (rawPts.length < 2) rawPts = [startEq, startEq * 0.999, endEq];
  const minP = Math.min(...rawPts);
  const maxP = Math.max(...rawPts);
  const spanP = maxP - minP || Math.max(20, endEq * 0.01);
  const cashPct = endEq > 0 ? Math.max(0, Math.min(1, portfolio.cash / endEq)) : 1;

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 2));
    const cv = new RgbCanvas();
    drawCardBase(
      cv,
      'LIVE PORTFOLIO REPORT',
      accent,
      190,
      165,
      feedStatus.source === 'SIM' ? 'SIM' : 'LIVE',
      i,
      totalFrames,
    );

    // Trader label + hero equity
    cv.text('body', clipText(portfolio.user?.name || 'Trader', 22), 38, 102, RGB.dim);
    const shownEq = startEq + (endEq - startEq) * p;
    cv.text('hero', fmtUsd(shownEq), 36, 126, RGB.white);

    // PnL pill badge
    const shownPnl = Number(portfolio.totalPnl || 0) * p;
    const shownPct = Number(portfolio.totalPnlPct || 0) * p;
    const arrow = shownPnl >= 0 ? '▲' : '▼';
    const pnlTxt = `${arrow} ${fmtUsd(shownPnl, true)}  (${shownPct >= 0 ? '+' : ''}${shownPct.toFixed(2)}%)`;
    const pillW = Math.min(350, cv.measure('ui', pnlTxt) + 28);
    cv.roundRect(38, 198, pillW, 34, 10, accentBg, accent, 1, 1.2);
    cv.text('ui', pnlTxt, 52, 206, accentHi);

    // Equity Curve card (right)
    const cx = 442, cy = 102, cw = 324, ch = 132;
    cv.roundRect(cx, cy, cw, ch, 14, RGB.card, RGB.border, 0.95, 1.2);
    cv.text('micro', 'EQUITY CURVE', cx + 16, cy + 12, RGB.mute);
    cv.fillRect(cx + 16, cy + 52, cw - 32, 1, RGB.track, 0.8);
    cv.fillRect(cx + 16, cy + 88, cw - 32, 1, RGB.track, 0.8);

    const drawCount = Math.max(2, Math.round(rawPts.length * p));
    const stepX = (cw - 36) / Math.max(1, rawPts.length - 1);
    const polyPts = [];
    for (let j = 0; j < drawCount; j++) {
      const px = cx + 18 + j * stepX;
      const py = cy + ch - 18 - ((rawPts[j] - minP) / spanP) * (ch - 56);
      polyPts.push([px, py]);
    }
    cv.drawPolylineWithArea(polyPts, accentHi, 3.0, cy + ch - 14, 0.24);
    const tip = polyPts[polyPts.length - 1];
    cv.fillCircle(tip[0], tip[1], i % 2 === 0 ? 7.5 : 5.5, accentHi, 0.35);
    cv.fillCircle(tip[0], tip[1], 4, accentHi);

    // Allocation bar
    const bx = 38, by = 256, bw = W - 76;
    cv.roundRect(bx, by, bw, 12, 6, RGB.track);
    const cashW = Math.round(bw * cashPct * p);
    const invW = Math.round(bw * (1 - cashPct) * p);
    if (cashW > 4) cv.roundRect(bx, by, cashW, 12, 6, RGB.cash);
    if (invW > 4) cv.roundRect(bx + cashW, by, Math.min(bw - cashW, invW), 12, 6, accent);
    cv.text('micro', `CASH  ${Math.round(cashPct * 100)}%`, bx, by + 18, RGB.dim);
    cv.text('micro', `INVESTED  ${Math.round((1 - cashPct) * 100)}%`, bx + bw, by + 18, accentHi, 'right');

    // Bottom 3 Stat cards
    const stats = [
      { label: 'AVAILABLE CASH', val: fmtUsd(portfolio.cash), col: RGB.white },
      { label: 'REALIZED PNL', val: fmtUsd(portfolio.realizedPnl, true), col: Number(portfolio.realizedPnl || 0) >= 0 ? RGB.greenHi : RGB.redHi },
      { label: 'WIN RATE', val: `${Number(portfolio.winRate || 0).toFixed(1)}%`, col: RGB.goldHi },
    ];
    const sw = 232;
    stats.forEach((s, idx) => {
      const sx = 38 + idx * (sw + 14);
      const sy = 304;
      cv.roundRect(sx, sy, sw, 82, 14, RGB.card, RGB.border, 1, 1.1);
      cv.text('micro', s.label, sx + 18, sy + 16, RGB.mute);
      cv.text('stat', s.val, sx + 18, sy + 40, s.col);
    });

    // Footer line
    const topPos = (portfolio.positions || [])[0];
    const foot = topPos
      ? `Top Holding: ${topPos.base}  •  ${fmtUsd(topPos.marketValue)}  (${topPos.pnlPct >= 0 ? '+' : ''}${topPos.pnlPct.toFixed(2)}%)`
      : `Open Positions: 0  •  Total Trades: ${portfolio.tradesCount || 0}  •  PaperPulse Bot`;
    cv.text('body', clipText(foot, 64), 38, 404, RGB.dim);

    frames.push(cv.rgb);
    delays.push(i === totalFrames - 1 ? 2200 : 75);
  }
  return encodeGifFrames(frames, delays);
}

// ── 2. HD Animated Live Markets Board ────────────────────────────────────────
export function renderMarketsGif(markets, feedStatus = {}) {
  const totalFrames = 9;
  const frames = [];
  const delays = [];

  const wanted = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'NVDA', 'RELIANCE.NS', 'XAUUSD'];
  const picked = wanted.map((sym) => markets.find((m) => m.symbol === sym)).filter(Boolean);
  const rows = picked.length >= 4 ? picked.slice(0, 6) : markets.slice(0, 6);

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 2));
    const cv = new RgbCanvas();
    drawCardBase(
      cv,
      `${markets.length} LIVE MULTI-ASSET MARKETS`,
      RGB.blue,
      620,
      140,
      feedStatus.source === 'SIM' ? 'SIM' : 'LIVE',
      i,
      totalFrames,
    );

    cv.text('micro', 'INSTRUMENT', 42, 94, RGB.mute);
    cv.text('micro', '24H TREND', 370, 94, RGB.mute);
    cv.text('micro', 'PRICE / 24H CHANGE', W - 42, 94, RGB.mute, 'right');

    const activeIdx = i % rows.length;
    rows.forEach((m, idx) => {
      const ry = 114 + idx * 48;
      const hi = idx === activeIdx;
      cv.roundRect(34, ry, W - 68, 41, 10, hi ? RGB.cardHi : RGB.card, hi ? RGB.borderHi : RGB.border, 1, 1);

      const up = Number(m.change24hPct || 0) >= 0;
      const col = up ? RGB.greenHi : RGB.redHi;
      const badgeBg = up ? RGB.greenBg : RGB.redBg;

      cv.fillCircle(56, ry + 20.5, 5.5, up ? RGB.green : RGB.red);
      cv.text('ui', clipText(m.base, 11), 72, ry + 11, RGB.white);
      cv.roundRect(192, ry + 11, 66, 19, 6, RGB.panel, RGB.border);
      cv.text('micro', clipText(m.badge || m.assetClass, 7), 225, ry + 14, RGB.dim, 'center');

      // Anti-aliased sparkline
      const sp = m.sparkline || [];
      if (sp.length >= 2) {
        const mn = Math.min(...sp);
        const mx = Math.max(...sp);
        const span = mx - mn || 1;
        const count = Math.max(2, Math.round(sp.length * p));
        const stepX = 165 / Math.max(1, sp.length - 1);
        const pts = [];
        for (let j = 0; j < count; j++) {
          pts.push([316 + j * stepX, ry + 31 - ((sp[j] - mn) / span) * 20]);
        }
        cv.drawPolylineWithArea(pts, col, 2.1, null);
      }

      // Price & pill
      cv.text('stat', fmtPrice(m.price, m.decimals), 648, ry + 10, RGB.white, 'right');
      const pctTxt = `${up ? '+' : ''}${Number(m.change24hPct || 0).toFixed(2)}%`;
      cv.roundRect(660, ry + 8, 90, 25, 8, badgeBg, up ? RGB.green : RGB.red, 1, 1);
      cv.text('micro', pctTxt, 705, ry + 14, col, 'center');
    });

    cv.text('body', `Crypto: ${feedStatus.source || 'SIM'}  •  Stocks/India/FX: ${feedStatus.tradFiSource || 'SIM'}`, 38, 408, RGB.dim);
    frames.push(cv.rgb);
    delays.push(i === totalFrames - 1 ? 1800 : 110);
  }
  return encodeGifFrames(frames, delays);
}

// ── 3. HD Animated Profit / Loss / TP / SL / Limit Alert Card ────────────────
export function renderTradeAlertGif(trade, customTitle = null) {
  const totalFrames = 10;
  const frames = [];
  const delays = [];

  const reason = String(trade.reason || '').toUpperCase();
  const hasPnl = trade.pnl !== null && trade.pnl !== undefined;
  const isPositive = hasPnl ? Number(trade.pnl) >= 0 : trade.side === 'BUY';

  let theme = {
    accent: RGB.green,
    hi: RGB.greenHi,
    bg: RGB.greenBg,
    glow: RGB.greenGlow,
    title: 'PROFIT LOCKED',
  };
  if (reason === 'STOP_LOSS' || (hasPnl && Number(trade.pnl) < 0)) {
    theme = {
      accent: RGB.red,
      hi: RGB.redHi,
      bg: RGB.redBg,
      glow: RGB.redGlow,
      title: reason === 'STOP_LOSS' ? 'STOP LOSS HIT' : 'POSITION CLOSED',
    };
  } else if (reason === 'TAKE_PROFIT') {
    theme = {
      accent: RGB.green,
      hi: RGB.greenHi,
      bg: RGB.greenBg,
      glow: RGB.greenGlow,
      title: 'TAKE PROFIT HIT',
    };
  } else if (reason.includes('LIMIT')) {
    theme = {
      accent: RGB.gold,
      hi: RGB.goldHi,
      bg: RGB.goldBg,
      glow: RGB.goldBg,
      title: 'LIMIT ORDER FILLED',
    };
  } else if (!hasPnl) {
    theme = {
      accent: RGB.blue,
      hi: RGB.sky,
      bg: RGB.blueBg,
      glow: RGB.blueBg,
      title: 'ORDER EXECUTED',
    };
  }
  if (customTitle) theme.title = customTitle.toUpperCase();

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 2));
    const pulse = i % 2 === 0;
    const cv = new RgbCanvas();
    drawCardBase(cv, 'TRADE EXECUTION ALERT', theme.accent, W / 2, 195, 'ALERT', i, totalFrames);

    // Extra centered ambient pulse
    cv.radialGlow(W / 2, 200, pulse ? 260 : 210, theme.accent, pulse ? 0.16 : 0.08);

    // Main hero alert panel
    cv.roundRect(38, 102, W - 76, 186, 18, RGB.card, pulse ? theme.hi : theme.accent, 0.94, 1.8);

    // Side & Asset
    cv.roundRect(62, 126, 78, 28, 8, theme.bg, theme.accent, 1, 1.2);
    cv.text('micro', trade.side || 'SELL', 101, 134, theme.hi, 'center');
    cv.text('title', clipText(trade.base || trade.symbol, 14), 156, 126, RGB.white);

    // Right status pill
    const pillW = Math.max(150, cv.measure('micro', theme.title) + 32);
    cv.roundRect(W - 62 - pillW, 126, pillW, 28, 8, theme.bg, theme.accent, 1, 1.2);
    cv.text('micro', theme.title, W - 62 - pillW / 2, 134, theme.hi, 'center');

    // Giant animated PnL / Notional readout
    if (hasPnl) {
      const shown = Number(trade.pnl) * p;
      const arrow = shown >= 0 ? '▲ ' : '▼ ';
      cv.text('hero', `${arrow}${fmtUsd(shown, true)}`, 62, 178, theme.hi);
    } else {
      const shown = Number(trade.notional || 0) * p;
      cv.text('hero', fmtUsd(shown), 62, 178, RGB.white);
    }

    // Progress bar inside alert box
    cv.roundRect(62, 254, W - 124, 10, 5, RGB.track);
    cv.roundRect(62, 254, Math.max(12, (W - 124) * p), 10, 5, isPositive ? RGB.greenHi : RGB.redHi);

    // Bottom 3 detail cards
    const qtyNum = Number(trade.qty || 0);
    const details = [
      { l: 'QUANTITY', v: qtyNum >= 1 ? qtyNum.toFixed(4) : qtyNum.toFixed(6) },
      { l: 'FILL PRICE', v: fmtPrice(trade.price, 2) },
      { l: 'ORDER VALUE', v: fmtUsd(trade.notional || 0) },
    ];
    const dw = 232;
    details.forEach((d, idx) => {
      const dx = 38 + idx * (dw + 14);
      cv.roundRect(dx, 306, dw, 82, 14, RGB.card, RGB.border, 1, 1.1);
      cv.text('micro', d.l, dx + 18, 322, RGB.mute);
      cv.text('stat', d.v, dx + 18, 346, RGB.white);
    });

    cv.text('body', `Reason: ${reason || 'MARKET'}  •  Zero Real Money Risk`, 38, 408, RGB.dim);
    frames.push(cv.rgb);
    delays.push(i === totalFrames - 1 ? 2200 : 80);
  }
  return encodeGifFrames(frames, delays);
}

// ── 4. HD Animated Leaderboard Card ──────────────────────────────────────────
export function renderRanksGif(board) {
  const totalFrames = 9;
  const frames = [];
  const delays = [];

  const leaders = (board?.leaders || []).slice(0, 5);
  const maxEq = Math.max(10000, ...leaders.map((r) => Number(r.totalEquity || 0)));

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 2));
    const cv = new RgbCanvas();
    drawCardBase(cv, 'GLOBAL LEADERBOARD', RGB.gold, 220, 180, 'TOP 5', i, totalFrames);

    if (leaders.length === 0) {
      cv.roundRect(42, 130, W - 84, 210, 16, RGB.card, RGB.border);
      cv.text('title', 'No Traders Ranked Yet', W / 2, 200, RGB.white, 'center');
      cv.text('body', 'Open PaperPulse Mini App to place your first trade and claim #1.', W / 2, 240, RGB.dim, 'center');
    } else {
      leaders.forEach((r, idx) => {
        const ry = 104 + idx * 58;
        const badgeCol = idx === 0 ? RGB.gold : idx === 1 ? RGB.silver : idx === 2 ? RGB.bronze : RGB.cash;
        const up = Number(r.totalPnlPct || 0) >= 0;

        cv.roundRect(34, ry, W - 68, 49, 12, RGB.card, idx === 0 ? RGB.gold : RGB.border, 1, idx === 0 ? 1.5 : 1);
        cv.roundRect(46, ry + 10, 30, 29, 8, badgeCol);
        cv.text('ui', String(r.rank || idx + 1), 61, ry + 15, RGB.inkDark, 'center');

        cv.text('ui', clipText(r.name, 16), 90, ry + 8, RGB.white);
        cv.text('micro', `${r.tradesCount || 0} trades  •  ${Number(r.winRate || 0).toFixed(0)}% win`, 90, ry + 29, RGB.mute);

        // Smooth animated equity progress bar
        const barX = 338, barW = 246;
        cv.roundRect(barX, ry + 19, barW, 11, 5.5, RGB.track);
        const fillW = Math.max(12, Math.round(barW * (Number(r.totalEquity || 0) / maxEq) * p));
        cv.roundRect(barX, ry + 19, fillW, 11, 5.5, up ? RGB.green : RGB.red);

        cv.text('stat', fmtUsd(r.totalEquity), W - 48, ry + 5, RGB.white, 'right');
        cv.text('micro', `${up ? '▲ +' : '▼ '}${Number(r.totalPnlPct || 0).toFixed(2)}%`, W - 48, ry + 31, up ? RGB.greenHi : RGB.redHi, 'right');
      });
    }

    cv.text('body', `Total Traders: ${board?.totalTraders || leaders.length}  •  Ranked live by total portfolio equity`, 38, 408, RGB.dim);
    frames.push(cv.rgb);
    delays.push(i === totalFrames - 1 ? 2200 : 85);
  }
  return encodeGifFrames(frames, delays);
}
