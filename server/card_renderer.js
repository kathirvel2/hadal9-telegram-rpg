/* Fast, low-CPU 800×450 24-bit true-color PNG card renderer for PaperPulse.
 * Uses pre-baked Inter + JetBrains Mono TrueType alpha masks + native C++ zlib.deflateSync.
 * Zero external npm dependencies, ~15–25 ms per card, crystal-clear 16.7M colors. */
import zlib from 'node:zlib';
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
  red: [246, 70, 93],
  redHi: [255, 118, 136],
  redBg: [62, 21, 30],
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

// ── Precomputed CRC32 table for fast PNG chunk checksums ─────────────────────
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = data.length;
  const out = Buffer.allocUnsafe(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, 'ascii');
  if (len > 0) data.copy(out, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function encodeRgbPng(width, height, rgb) {
  const stride = width * 3;
  // Filter byte (0 = None) before each scanline; super fast native deflate
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const dst = y * (stride + 1);
    raw[dst] = 0;
    const src = y * stride;
    raw.set(rgb.subarray(src, src + stride), dst + 1);
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw, { level: 3 });
  return Buffer.concat([
    PNG_SIG,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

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

  radialGlow(cx, cy, radius, col, strength = 0.2) {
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
      for (let px = x0; px < x1; px++) this.blendPixel(px, py, col, alpha);
    }
  }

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
          if (fillCol && fillCov > 0) this.blendPixel(px, py, fillCol, fillCov);
          if (borderCol) {
            const bDist = Math.abs(dist + borderWidth * 0.5) - borderWidth * 0.5;
            const bCov = Math.max(0, Math.min(1, 0.65 - bDist));
            if (bCov > 0) this.blendPixel(px, py, borderCol, bCov);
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
        if (d < 0.8) this.blendPixel(px, py, col, Math.max(0, Math.min(1, 0.5 - d)) * alpha);
      }
    }
  }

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
        const dist = Math.hypot(wx - vx * t, wy - vy * t) - half;
        if (dist < 0.9) this.blendPixel(px, py, col, Math.max(0, Math.min(1, 0.55 - dist)) * alpha);
      }
    }
  }

  drawPolylineWithArea(points, lineCol, lineWidth = 2.8, areaBottomY = null, areaAlpha = 0.24) {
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

  toPng() {
    return encodeRgbPng(this.w, this.h, this.rgb);
  }
}

// ── Shared helpers ───────────────────────────────────────────────────────────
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

function drawCardBase(cv, subtitle, accent, glowX, glowY, badge) {
  cv.fillLinearVGradient(RGB.bgTop, RGB.bgBot);
  cv.radialGlow(glowX, glowY, 270, accent, 0.16);
  cv.radialGlow(W - 120, 70, 180, RGB.blue, 0.05);

  cv.roundRect(14, 14, W - 28, H - 28, 22, RGB.panel, RGB.border, 0.92, 1.4);
  cv.fillRect(36, 14, W - 72, 3.5, accent, 0.95);

  cv.roundRect(34, 32, 34, 34, 10, RGB.greenBg, RGB.green, 1, 1.2);
  cv.drawLineAA(42, 54, 48, 47, RGB.greenHi, 2.4);
  cv.drawLineAA(48, 47, 53, 51, RGB.greenHi, 2.4);
  cv.drawLineAA(53, 51, 60, 42, RGB.greenHi, 2.4);

  cv.text('ui', 'PaperPulse', 80, 34, RGB.white);
  cv.text('micro', subtitle, 80, 55, RGB.dim);

  const pillW = Math.max(76, cv.measure('micro', badge) + 34);
  const px = W - 34 - pillW;
  cv.roundRect(px, 36, pillW, 26, 13, RGB.card, RGB.borderHi, 1, 1);
  cv.fillCircle(px + 15, 49, 4.2, accent);
  cv.text('micro', badge, px + 26, 43, RGB.soft);

  cv.fillRect(34, 80, W - 68, 1, RGB.border, 0.85);
}

// ── Lightweight 8-second PNG cache to keep CPU near zero on rapid taps ───────
const pngCache = new Map();
function getCached(key, builder, ttlMs = 8000) {
  const hit = pngCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.buf;
  const buf = builder();
  pngCache.set(key, { at: Date.now(), buf });
  if (pngCache.size > 60) {
    const oldest = pngCache.keys().next().value;
    pngCache.delete(oldest);
  }
  return buf;
}

// ── 1. Portfolio Snapshot PNG ────────────────────────────────────────────────
export function renderPortfolioPng(portfolio, feedStatus = {}) {
  const key = `pf:${portfolio.user?.id}:${portfolio.totalEquity}:${portfolio.tradesCount}:${feedStatus.source}`;
  return getCached(key, () => {
    const cv = new RgbCanvas();
    const up = Number(portfolio.totalPnl || 0) >= 0;
    const accent = up ? RGB.green : RGB.red;
    const accentHi = up ? RGB.greenHi : RGB.redHi;
    const accentBg = up ? RGB.greenBg : RGB.redBg;

    drawCardBase(
      cv,
      'LIVE PORTFOLIO REPORT',
      accent,
      190,
      165,
      feedStatus.source === 'SIM' ? 'SIM' : 'LIVE',
    );

    cv.text('body', clipText(portfolio.user?.name || 'Trader', 22), 38, 102, RGB.dim);
    cv.text('hero', fmtUsd(portfolio.totalEquity), 36, 126, RGB.white);

    const arrow = up ? '▲' : '▼';
    const pct = Number(portfolio.totalPnlPct || 0);
    const pnlTxt = `${arrow} ${fmtUsd(portfolio.totalPnl, true)}  (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
    const pillW = Math.min(350, cv.measure('ui', pnlTxt) + 28);
    cv.roundRect(38, 198, pillW, 34, 10, accentBg, accent, 1, 1.2);
    cv.text('ui', pnlTxt, 52, 206, accentHi);

    // Equity Curve panel
    const cx = 442, cy = 102, cw = 324, ch = 132;
    cv.roundRect(cx, cy, cw, ch, 14, RGB.card, RGB.border, 0.95, 1.2);
    cv.text('micro', 'EQUITY CURVE', cx + 16, cy + 12, RGB.mute);
    cv.fillRect(cx + 16, cy + 52, cw - 32, 1, RGB.track, 0.8);
    cv.fillRect(cx + 16, cy + 88, cw - 32, 1, RGB.track, 0.8);

    const startEq = Number(portfolio.startingBalance || 10000);
    const endEq = Number(portfolio.totalEquity || startEq);
    let rawPts = (portfolio.equityCurve || []).map((c) => Number(c.equity || startEq));
    if (rawPts.length < 2) rawPts = [startEq, startEq * 0.999, endEq];
    const minP = Math.min(...rawPts);
    const maxP = Math.max(...rawPts);
    const spanP = maxP - minP || Math.max(20, endEq * 0.01);
    const stepX = (cw - 36) / Math.max(1, rawPts.length - 1);
    const polyPts = rawPts.map((v, j) => [
      cx + 18 + j * stepX,
      cy + ch - 18 - ((v - minP) / spanP) * (ch - 56),
    ]);
    cv.drawPolylineWithArea(polyPts, accentHi, 3.0, cy + ch - 14, 0.26);
    const tip = polyPts[polyPts.length - 1];
    cv.fillCircle(tip[0], tip[1], 7.5, accentHi, 0.35);
    cv.fillCircle(tip[0], tip[1], 4, accentHi);

    // Allocation bar
    const cashPct = endEq > 0 ? Math.max(0, Math.min(1, portfolio.cash / endEq)) : 1;
    const bx = 38, by = 256, bw = W - 76;
    cv.roundRect(bx, by, bw, 12, 6, RGB.track);
    const cashW = Math.round(bw * cashPct);
    const invW = bw - cashW;
    if (cashW > 4) cv.roundRect(bx, by, cashW, 12, 6, RGB.cash);
    if (invW > 4) cv.roundRect(bx + cashW, by, invW, 12, 6, accent);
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
      cv.roundRect(sx, 304, sw, 82, 14, RGB.card, RGB.border, 1, 1.1);
      cv.text('micro', s.label, sx + 18, 320, RGB.mute);
      cv.text('stat', s.val, sx + 18, 344, s.col);
    });

    const topPos = (portfolio.positions || [])[0];
    const foot = topPos
      ? `Top Holding: ${topPos.base}  •  ${fmtUsd(topPos.marketValue)}  (${topPos.pnlPct >= 0 ? '+' : ''}${topPos.pnlPct.toFixed(2)}%)`
      : `Open Positions: 0  •  Total Trades: ${portfolio.tradesCount || 0}  •  PaperPulse`;
    cv.text('body', clipText(foot, 64), 38, 404, RGB.dim);

    return cv.toPng();
  });
}

// ── 2. Live Markets Board PNG ────────────────────────────────────────────────
export function renderMarketsPng(markets, feedStatus = {}) {
  const key = `mk:${feedStatus.lastUpdatedAt || 0}:${feedStatus.source}`;
  return getCached(key, () => {
    const cv = new RgbCanvas();
    const wanted = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'NVDA', 'RELIANCE.NS', 'XAUUSD'];
    const picked = wanted.map((sym) => markets.find((m) => m.symbol === sym)).filter(Boolean);
    const rows = picked.length >= 4 ? picked.slice(0, 6) : markets.slice(0, 6);

    drawCardBase(
      cv,
      `${markets.length} LIVE MULTI-ASSET MARKETS`,
      RGB.blue,
      620,
      140,
      feedStatus.source === 'SIM' ? 'SIM' : 'LIVE',
    );

    cv.text('micro', 'INSTRUMENT', 42, 94, RGB.mute);
    cv.text('micro', '24H TREND', 370, 94, RGB.mute);
    cv.text('micro', 'PRICE / 24H CHANGE', W - 42, 94, RGB.mute, 'right');

    rows.forEach((m, idx) => {
      const ry = 114 + idx * 48;
      cv.roundRect(34, ry, W - 68, 41, 10, idx % 2 === 0 ? RGB.cardHi : RGB.card, RGB.border, 1, 1);

      const up = Number(m.change24hPct || 0) >= 0;
      const col = up ? RGB.greenHi : RGB.redHi;
      const badgeBg = up ? RGB.greenBg : RGB.redBg;

      cv.fillCircle(56, ry + 20.5, 5.5, up ? RGB.green : RGB.red);
      cv.text('ui', clipText(m.base, 11), 72, ry + 11, RGB.white);
      cv.roundRect(192, ry + 11, 66, 19, 6, RGB.panel, RGB.border);
      cv.text('micro', clipText(m.badge || m.assetClass, 7), 225, ry + 14, RGB.dim, 'center');

      const sp = m.sparkline || [];
      if (sp.length >= 2) {
        const mn = Math.min(...sp);
        const mx = Math.max(...sp);
        const span = mx - mn || 1;
        const stepX = 165 / Math.max(1, sp.length - 1);
        const pts = sp.map((v, j) => [316 + j * stepX, ry + 31 - ((v - mn) / span) * 20]);
        cv.drawPolylineWithArea(pts, col, 2.1, null);
      }

      cv.text('stat', fmtPrice(m.price, m.decimals), 648, ry + 10, RGB.white, 'right');
      const pctTxt = `${up ? '+' : ''}${Number(m.change24hPct || 0).toFixed(2)}%`;
      cv.roundRect(660, ry + 8, 90, 25, 8, badgeBg, up ? RGB.green : RGB.red, 1, 1);
      cv.text('micro', pctTxt, 705, ry + 14, col, 'center');
    });

    cv.text('body', `Crypto: ${feedStatus.source || 'SIM'}  •  Stocks/India/FX: ${feedStatus.tradFiSource || 'SIM'}  •  USD/INR ₹${Number(feedStatus.usdInr || 85.4).toFixed(2)}`, 38, 408, RGB.dim);
    return cv.toPng();
  }, 5000);
}

// ── 3. Profit / Loss / TP / SL / Limit Alert PNG ─────────────────────────────
export function renderTradeAlertPng(trade, customTitle = null) {
  const cv = new RgbCanvas();
  const reason = String(trade.reason || '').toUpperCase();
  const hasPnl = trade.pnl !== null && trade.pnl !== undefined;
  const isPositive = hasPnl ? Number(trade.pnl) >= 0 : trade.side === 'BUY';

  let theme = { accent: RGB.green, hi: RGB.greenHi, bg: RGB.greenBg, title: 'PROFIT LOCKED' };
  if (reason === 'STOP_LOSS' || (hasPnl && Number(trade.pnl) < 0)) {
    theme = { accent: RGB.red, hi: RGB.redHi, bg: RGB.redBg, title: reason === 'STOP_LOSS' ? 'STOP LOSS HIT' : 'POSITION CLOSED' };
  } else if (reason === 'TAKE_PROFIT') {
    theme = { accent: RGB.green, hi: RGB.greenHi, bg: RGB.greenBg, title: 'TAKE PROFIT HIT' };
  } else if (reason.includes('LIMIT')) {
    theme = { accent: RGB.gold, hi: RGB.goldHi, bg: RGB.goldBg, title: 'LIMIT ORDER FILLED' };
  } else if (!hasPnl) {
    theme = { accent: RGB.blue, hi: RGB.sky, bg: RGB.blueBg, title: 'ORDER EXECUTED' };
  }
  if (customTitle) theme.title = customTitle.toUpperCase();

  drawCardBase(cv, 'TRADE EXECUTION ALERT', theme.accent, W / 2, 195, 'ALERT');
  cv.radialGlow(W / 2, 200, 240, theme.accent, 0.14);

  cv.roundRect(38, 102, W - 76, 186, 18, RGB.card, theme.accent, 0.94, 1.6);

  cv.roundRect(62, 126, 78, 28, 8, theme.bg, theme.accent, 1, 1.2);
  cv.text('micro', trade.side || 'SELL', 101, 134, theme.hi, 'center');
  cv.text('title', clipText(trade.base || trade.symbol, 14), 156, 126, RGB.white);

  const pillW = Math.max(150, cv.measure('micro', theme.title) + 32);
  cv.roundRect(W - 62 - pillW, 126, pillW, 28, 8, theme.bg, theme.accent, 1, 1.2);
  cv.text('micro', theme.title, W - 62 - pillW / 2, 134, theme.hi, 'center');

  if (hasPnl) {
    const arrow = Number(trade.pnl) >= 0 ? '▲ ' : '▼ ';
    cv.text('hero', `${arrow}${fmtUsd(trade.pnl, true)}`, 62, 178, theme.hi);
  } else {
    cv.text('hero', fmtUsd(trade.notional || 0), 62, 178, RGB.white);
  }

  cv.roundRect(62, 254, W - 124, 10, 5, RGB.track);
  cv.roundRect(62, 254, W - 124, 10, 5, isPositive ? RGB.greenHi : RGB.redHi);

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
  return cv.toPng();
}

// ── 4. Leaderboard PNG ───────────────────────────────────────────────────────
export function renderRanksPng(board) {
  const topKey = (board?.leaders || []).slice(0, 5).map((r) => `${r.id}:${r.totalEquity}`).join('|');
  return getCached(`rk:${topKey}`, () => {
    const cv = new RgbCanvas();
    const leaders = (board?.leaders || []).slice(0, 5);
    const maxEq = Math.max(10000, ...leaders.map((r) => Number(r.totalEquity || 0)));

    drawCardBase(cv, 'GLOBAL LEADERBOARD', RGB.gold, 220, 180, 'TOP 5');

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

        const barX = 338, barW = 246;
        cv.roundRect(barX, ry + 19, barW, 11, 5.5, RGB.track);
        const fillW = Math.max(12, Math.round(barW * (Number(r.totalEquity || 0) / maxEq)));
        cv.roundRect(barX, ry + 19, fillW, 11, 5.5, up ? RGB.green : RGB.red);

        cv.text('stat', fmtUsd(r.totalEquity), W - 48, ry + 5, RGB.white, 'right');
        cv.text('micro', `${up ? '▲ +' : '▼ '}${Number(r.totalPnlPct || 0).toFixed(2)}%`, W - 48, ry + 31, up ? RGB.greenHi : RGB.redHi, 'right');
      });
    }

    cv.text('body', `Total Traders: ${board?.totalTraders || leaders.length}  •  Ranked live by total portfolio equity`, 38, 408, RGB.dim);
    return cv.toPng();
  }, 8000);
}
