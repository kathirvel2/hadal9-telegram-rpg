/* Pure zero-dependency GIF89a animated card renderer for PaperPulse */

// Fixed 32-color dark financial terminal palette (RGB)
const PALETTE = [
  [11, 14, 17],    // 0  bg deep
  [16, 21, 27],    // 1  panel base
  [20, 26, 34],    // 2  panel elevated
  [28, 36, 47],    // 3  surface hover / track
  [38, 49, 64],    // 4  border
  [54, 68, 86],    // 5  border strong
  [93, 106, 123],  // 6  text muted
  [139, 152, 168], // 7  text dim
  [203, 213, 225], // 8  text soft white
  [241, 245, 249], // 9  text bright white
  [14, 203, 129],  // 10 buy emerald
  [46, 232, 158],  // 11 buy emerald bright
  [12, 68, 48],    // 12 buy soft bg
  [10, 42, 32],    // 13 buy deep glow
  [246, 70, 93],   // 14 sell coral
  [255, 118, 136], // 15 sell coral bright
  [84, 24, 34],    // 16 sell soft bg
  [48, 16, 22],    // 17 sell deep glow
  [240, 185, 11],  // 18 amber / gold
  [250, 214, 92],  // 19 gold bright
  [68, 52, 14],    // 20 gold soft bg
  [59, 130, 246],  // 21 blue (US Stocks)
  [14, 165, 233],  // 22 sky (India NSE)
  [20, 44, 72],    // 23 blue soft bg
  [78, 99, 122],   // 24 cash slate
  [180, 195, 214], // 25 silver
  [205, 127, 50],  // 26 bronze
  [18, 30, 42],    // 27 header tint
  [24, 34, 46],    // 28 stripe tint
  [8, 10, 13],     // 29 shadow
  [20, 184, 166],  // 30 teal
  [6, 33, 22],     // 31 dark emerald ink
];

const C = {
  BG: 0, PANEL: 1, CARD: 2, TRACK: 3, BORDER: 4, BORDER2: 5,
  MUTE: 6, DIM: 7, SOFT: 8, WHITE: 9,
  GREEN: 10, GREEN_HI: 11, GREEN_BG: 12, GREEN_GLOW: 13,
  RED: 14, RED_HI: 15, RED_BG: 16, RED_GLOW: 17,
  GOLD: 18, GOLD_HI: 19, GOLD_BG: 20,
  BLUE: 21, SKY: 22, BLUE_BG: 23,
  CASH: 24, SILVER: 25, BRONZE: 26,
  HEAD: 27, STRIPE: 28, SHADOW: 29, TEAL: 30, DARK_GREEN: 31,
};

// Compact 5x7 bitmap font (each row is a 5-bit mask, MSB left)
const FONT_5X7 = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  'A': [14, 17, 17, 31, 17, 17, 17],
  'B': [30, 17, 17, 30, 17, 17, 30],
  'C': [14, 17, 16, 16, 16, 17, 14],
  'D': [28, 18, 17, 17, 17, 18, 28],
  'E': [31, 16, 16, 30, 16, 16, 31],
  'F': [31, 16, 16, 30, 16, 16, 16],
  'G': [14, 17, 16, 23, 17, 17, 15],
  'H': [17, 17, 17, 31, 17, 17, 17],
  'I': [14, 4, 4, 4, 4, 4, 14],
  'J': [7, 2, 2, 2, 2, 18, 12],
  'K': [17, 18, 20, 24, 20, 18, 17],
  'L': [16, 16, 16, 16, 16, 16, 31],
  'M': [17, 27, 21, 21, 17, 17, 17],
  'N': [17, 25, 21, 19, 17, 17, 17],
  'O': [14, 17, 17, 17, 17, 17, 14],
  'P': [30, 17, 17, 30, 16, 16, 16],
  'Q': [14, 17, 17, 17, 21, 18, 13],
  'R': [30, 17, 17, 30, 20, 18, 17],
  'S': [15, 16, 16, 14, 1, 1, 30],
  'T': [31, 4, 4, 4, 4, 4, 4],
  'U': [17, 17, 17, 17, 17, 17, 14],
  'V': [17, 17, 17, 17, 17, 10, 4],
  'W': [17, 17, 17, 21, 21, 27, 17],
  'X': [17, 17, 10, 4, 10, 17, 17],
  'Y': [17, 17, 10, 4, 4, 4, 4],
  'Z': [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  '$': [4, 15, 20, 14, 5, 30, 4],
  '%': [25, 25, 2, 4, 8, 19, 19],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 4, 4, 8],
  ':': [0, 12, 12, 0, 12, 12, 0],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '#': [10, 31, 10, 10, 31, 10, 0],
  '|': [4, 4, 4, 4, 4, 4, 4],
  '*': [0, 21, 14, 31, 14, 21, 0],
  '>': [8, 4, 2, 1, 2, 4, 8],
  '<': [2, 4, 8, 16, 8, 4, 2],
  '&': [12, 18, 20, 8, 21, 18, 13],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '_': [0, 0, 0, 0, 0, 0, 31],
  '@': [14, 17, 23, 21, 23, 16, 14],
  '[': [14, 8, 8, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 2, 2, 14],
  '\'': [4, 4, 8, 0, 0, 0, 0],
};

class Canvas {
  constructor(width, height, bg = C.BG) {
    this.w = width;
    this.h = height;
    this.pixels = new Uint8Array(width * height);
    if (bg !== 0) this.pixels.fill(bg);
  }

  setPixel(x, y, color) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    this.pixels[iy * this.w + ix] = color;
  }

  fillRect(x, y, w, h, color) {
    const x0 = Math.max(0, x | 0);
    const y0 = Math.max(0, y | 0);
    const x1 = Math.min(this.w, (x + w) | 0);
    const y1 = Math.min(this.h, (y + h) | 0);
    for (let py = y0; py < y1; py++) {
      const row = py * this.w;
      this.pixels.fill(color, row + x0, row + x1);
    }
  }

  strokeRect(x, y, w, h, color, t = 1) {
    this.fillRect(x, y, w, t, color);
    this.fillRect(x, y + h - t, w, t, color);
    this.fillRect(x, y, t, h, color);
    this.fillRect(x + w - t, y, t, h, color);
  }

  roundRect(x, y, w, h, r, fill, border = null) {
    const rr = Math.min(r, Math.floor(w / 2), Math.floor(h / 2));
    // Central bands
    this.fillRect(x + rr, y, w - rr * 2, h, fill);
    this.fillRect(x, y + rr, w, h - rr * 2, fill);
    // Corner fills
    for (let dy = 0; dy < rr; dy++) {
      for (let dx = 0; dx < rr; dx++) {
        const dist = Math.hypot(rr - dx - 0.5, rr - dy - 0.5);
        if (dist <= rr) {
          this.setPixel(x + dx, y + dy, fill);
          this.setPixel(x + w - 1 - dx, y + dy, fill);
          this.setPixel(x + dx, y + h - 1 - dy, fill);
          this.setPixel(x + w - 1 - dx, y + h - 1 - dy, fill);
        }
      }
    }
    if (border !== null) {
      this.fillRect(x + rr, y, w - rr * 2, 1, border);
      this.fillRect(x + rr, y + h - 1, w - rr * 2, 1, border);
      this.fillRect(x, y + rr, 1, h - rr * 2, border);
      this.fillRect(x + w - 1, y + rr, 1, h - rr * 2, border);
      for (let dy = 0; dy < rr; dy++) {
        for (let dx = 0; dx < rr; dx++) {
          const dist = Math.hypot(rr - dx - 0.5, rr - dy - 0.5);
          if (dist <= rr && dist >= rr - 1.1) {
            this.setPixel(x + dx, y + dy, border);
            this.setPixel(x + w - 1 - dx, y + dy, border);
            this.setPixel(x + dx, y + h - 1 - dy, border);
            this.setPixel(x + w - 1 - dx, y + h - 1 - dy, border);
          }
        }
      }
    }
  }

  fillCircle(cx, cy, r, color) {
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r2) this.setPixel(cx + dx, cy + dy, color);
      }
    }
  }

  drawLine(x0, y0, x1, y1, color, thickness = 1) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    const half = Math.floor(thickness / 2);

    while (true) {
      if (thickness <= 1) this.setPixel(ix0, iy0, color);
      else this.fillRect(ix0 - half, iy0 - half, thickness, thickness, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
    }
  }

  measureText(text, scale = 1) {
    const s = String(text ?? '');
    if (!s.length) return 0;
    return s.length * (6 * scale) - scale;
  }

  drawText(text, x, y, color = C.WHITE, scale = 1, align = 'left') {
    const str = String(text ?? '').toUpperCase();
    const totalW = this.measureText(str, scale);
    let curX = Math.round(x);
    if (align === 'right') curX = Math.round(x - totalW);
    else if (align === 'center') curX = Math.round(x - totalW / 2);

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const glyph = FONT_5X7[ch] || FONT_5X7[' '];
      for (let r = 0; r < 7; r++) {
        const bits = glyph[r];
        for (let c = 0; c < 5; c++) {
          if (bits & (1 << (4 - c))) {
            this.fillRect(curX + c * scale, y + r * scale, scale, scale, color);
          }
        }
      }
      curX += 6 * scale;
    }
  }
}

// ── GIF89a + LZW Encoder ─────────────────────────────────────────────────────
function writeUint16LE(out, val) {
  out.push(val & 0xff, (val >> 8) & 0xff);
}

function lzwCompress(pixels, minCodeSize = 5) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const maxDict = 4096;

  // Fast flat-keyed dictionary using Int32Array reset on clear
  let dict = new Map();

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
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      emit(prefix);
      if (nextCode < maxDict) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode);
        dict.clear();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }
  emit(prefix);
  emit(eoiCode);
  if (bitCount > 0) bytes.push(bitBuf & 0xff);

  // Pack into GIF sub-blocks (max 255 bytes each)
  const packed = [minCodeSize];
  let idx = 0;
  while (idx < bytes.length) {
    const chunk = Math.min(255, bytes.length - idx);
    packed.push(chunk);
    for (let j = 0; j < chunk; j++) packed.push(bytes[idx + j]);
    idx += chunk;
  }
  packed.push(0); // block terminator
  return packed;
}

function encodeAnimatedGif(width, height, frames) {
  const out = [];
  // Header: GIF89a
  out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
  // Logical Screen Descriptor
  writeUint16LE(out, width);
  writeUint16LE(out, height);
  out.push(0xf4, 0x00, 0x00); // GCT=1, 32 colors (size=4)
  // Global Color Table (32 * 3 = 96 bytes)
  for (let i = 0; i < 32; i++) {
    const rgb = PALETTE[i] || [0, 0, 0];
    out.push(rgb[0], rgb[1], rgb[2]);
  }
  // NETSCAPE2.0 infinite loop extension
  out.push(0x21, 0xff, 0x0b, 0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, 0x03, 0x01, 0x00, 0x00, 0x00);

  for (const frame of frames) {
    const delayCs = Math.max(2, Math.round((frame.delayMs || 90) / 10));
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x04);
    writeUint16LE(out, delayCs);
    out.push(0x00, 0x00);
    // Image Descriptor
    out.push(0x2c);
    writeUint16LE(out, 0);
    writeUint16LE(out, 0);
    writeUint16LE(out, width);
    writeUint16LE(out, height);
    out.push(0x00);
    // Image Data
    const compressed = lzwCompress(frame.canvas.pixels, 5);
    for (let i = 0; i < compressed.length; i++) out.push(compressed[i]);
  }
  out.push(0x3b); // Trailer
  return Buffer.from(out);
}

// ── Formatting helpers ───────────────────────────────────────────────────────
function safeLabel(text, maxLen = 16) {
  return String(text || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 $%+\-.,:/()!#*&=_@[\]']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function fmtUsd(val, sign = false) {
  const n = Number(val || 0);
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n < 0) return `-$${abs}`;
  if (sign && n > 0) return `+$${abs}`;
  return `$${abs}`;
}

function fmtCompactPrice(val, decimals = 2) {
  const n = Number(val || 0);
  if (n < 0.0001) return `$${n.toFixed(6)}`;
  if (n < 1) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.min(2, decimals) })}`;
}

function easeOut(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) ** 3;
}

function drawShell(cv, title, accentColor, frameIdx, totalFrames, badgeText = 'LIVE') {
  const { w, h } = cv;
  cv.roundRect(4, 4, w - 8, h - 8, 12, C.PANEL, C.BORDER2);
  // Top animated accent bar sweep
  const barW = Math.round((w - 8) * easeOut(Math.min(1, (frameIdx + 1) / Math.max(1, totalFrames * 0.55))));
  cv.fillRect(10, 4, Math.max(20, barW - 12), 4, accentColor);

  // Header strip
  cv.roundRect(14, 14, w - 28, 30, 8, C.HEAD, C.BORDER);
  // Brand icon pulse
  const dotCol = frameIdx % 2 === 0 ? C.GREEN_HI : C.GREEN;
  cv.roundRect(22, 21, 16, 16, 4, C.GREEN_BG, C.GREEN);
  cv.drawLine(25, 32, 29, 27, C.GREEN_HI, 1);
  cv.drawLine(29, 27, 32, 30, C.GREEN_HI, 1);
  cv.drawLine(32, 30, 35, 25, C.GREEN_HI, 1);

  cv.drawText('PAPERPULSE', 45, 25, C.WHITE, 1);
  cv.drawText(safeLabel(title, 20), 120, 25, C.DIM, 1);

  // Right pulsing LIVE pill
  const pillW = 58;
  cv.roundRect(w - 22 - pillW, 20, pillW, 18, 6, C.CARD, C.BORDER);
  cv.fillCircle(w - 13 - pillW + 4, 29, 3, dotCol);
  cv.drawText(safeLabel(badgeText, 5), w - 22 - pillW + 17, 26, C.SOFT, 1);
}

// ── 1. Animated Portfolio Card GIF ───────────────────────────────────────────
export function renderPortfolioGif(portfolio, feedStatus = {}) {
  const W = 480;
  const H = 270;
  const totalFrames = 14;
  const frames = [];

  const up = Number(portfolio.totalPnl || 0) >= 0;
  const accent = up ? C.GREEN : C.RED;
  const accentHi = up ? C.GREEN_HI : C.RED_HI;
  const accentBg = up ? C.GREEN_BG : C.RED_BG;
  const startEq = Number(portfolio.startingBalance || 10000);
  const endEq = Number(portfolio.totalEquity || startEq);

  // Build equity points (fallback gentle line if no curve yet)
  let pts = (portfolio.equityCurve || []).map((c) => Number(c.equity || startEq));
  if (pts.length < 2) pts = [startEq, startEq * 0.999, endEq];
  const minP = Math.min(...pts);
  const maxP = Math.max(...pts);
  const spanP = maxP - minP || Math.max(10, endEq * 0.01);

  const cashPct = endEq > 0 ? Math.max(0, Math.min(1, portfolio.cash / endEq)) : 1;

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 3));
    const cv = new Canvas(W, H, C.BG);
    const liveBadge = feedStatus.source === 'SIM' ? 'SIM' : 'LIVE';
    drawShell(cv, 'PORTFOLIO', accent, i, totalFrames, liveBadge);

    // Hero Left: Trader Name + Rolling Equity
    const traderName = safeLabel(portfolio.user?.name || 'TRADER', 16);
    cv.drawText(traderName, 22, 56, C.DIM, 1);
    const shownEq = startEq + (endEq - startEq) * p;
    cv.drawText(fmtUsd(shownEq), 22, 72, C.WHITE, 3);

    // PnL Pill
    const shownPnl = Number(portfolio.totalPnl || 0) * p;
    const shownPct = Number(portfolio.totalPnlPct || 0) * p;
    const pnlStr = `${fmtUsd(shownPnl, true)} (${shownPct >= 0 ? '+' : ''}${shownPct.toFixed(2)}%)`;
    const pillW = Math.min(250, cv.measureText(pnlStr, 1) + 20);
    cv.roundRect(22, 104, pillW, 20, 6, accentBg, accent);
    cv.drawText(pnlStr, 32, 111, accentHi, 1);

    // Animated Equity Curve Box (Right)
    const cx = 258;
    const cy = 56;
    const cw = 200;
    const ch = 72;
    cv.roundRect(cx, cy, cw, ch, 8, C.CARD, C.BORDER);
    // Faint gridlines
    cv.fillRect(cx + 8, cy + 24, cw - 16, 1, C.TRACK);
    cv.fillRect(cx + 8, cy + 48, cw - 16, 1, C.TRACK);

    const drawCount = Math.max(2, Math.round(pts.length * p));
    const stepX = (cw - 20) / Math.max(1, pts.length - 1);
    let lastX = cx + 10;
    let lastY = cy + ch / 2;
    for (let j = 1; j < drawCount; j++) {
      const x0 = cx + 10 + (j - 1) * stepX;
      const y0 = cy + ch - 10 - ((pts[j - 1] - minP) / spanP) * (ch - 22);
      const x1 = cx + 10 + j * stepX;
      const y1 = cy + ch - 10 - ((pts[j] - minP) / spanP) * (ch - 22);
      cv.drawLine(x0, y0, x1, y1, accentHi, 2);
      lastX = x1;
      lastY = y1;
    }
    cv.fillCircle(Math.round(lastX), Math.round(lastY), i % 2 === 0 ? 4 : 3, accentHi);
    cv.drawText('EQUITY CURVE', cx + 10, cy + 8, C.MUTE, 1);

    // Allocation Bar
    const bx = 22;
    const by = 140;
    const bw = W - 44;
    cv.roundRect(bx, by, bw, 10, 4, C.TRACK);
    const cashW = Math.round(bw * cashPct * p);
    const invW = Math.round(bw * (1 - cashPct) * p);
    if (cashW > 2) cv.fillRect(bx, by, cashW, 10, C.CASH);
    if (invW > 2) cv.fillRect(bx + cashW, by, Math.min(bw - cashW, invW), 10, accent);
    cv.drawText(`CASH ${Math.round(cashPct * 100)}%`, bx, by + 16, C.DIM, 1);
    cv.drawText(`INVESTED ${Math.round((1 - cashPct) * 100)}%`, bx + bw, by + 16, accentHi, 1, 'right');

    // Bottom 3 Stat Cards
    const cards = [
      { label: 'CASH USD', val: fmtUsd(portfolio.cash), col: C.WHITE },
      { label: 'REALIZED PNL', val: fmtUsd(portfolio.realizedPnl, true), col: Number(portfolio.realizedPnl || 0) >= 0 ? C.GREEN_HI : C.RED_HI },
      { label: 'WIN RATE', val: `${Number(portfolio.winRate || 0).toFixed(1)}%`, col: C.GOLD_HI },
    ];
    const cardW = 140;
    cards.forEach((sc, idx) => {
      const sx = 22 + idx * (cardW + 8);
      const sy = 176;
      cv.roundRect(sx, sy, cardW, 50, 8, C.CARD, C.BORDER);
      cv.drawText(sc.label, sx + 10, sy + 11, C.MUTE, 1);
      cv.drawText(sc.val, sx + 10, sy + 27, sc.col, 1);
    });

    // Footer tip line
    const topPos = (portfolio.positions || [])[0];
    const foot = topPos
      ? `TOP HOLDING: ${topPos.base} ${fmtUsd(topPos.marketValue)} (${topPos.pnlPct >= 0 ? '+' : ''}${topPos.pnlPct.toFixed(1)}%)`
      : `POSITIONS: 0  |  TRADES: ${portfolio.tradesCount || 0}  |  TAP BELOW TO TRADE`;
    cv.drawText(safeLabel(foot, 54), 22, 240, C.DIM, 1);

    frames.push({ canvas: cv, delayMs: i === totalFrames - 1 ? 1500 : 85 });
  }
  return encodeAnimatedGif(W, H, frames);
}

// ── 2. Animated Live Markets Board GIF ───────────────────────────────────────
export function renderMarketsGif(markets, feedStatus = {}) {
  const W = 480;
  const H = 270;
  const totalFrames = 12;
  const frames = [];

  // Show diverse snapshot: BTC, ETH, SOL, NVDA, RELIANCE, GOLD (fallback first 6)
  const wanted = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'NVDA', 'RELIANCE.NS', 'XAUUSD'];
  const picked = wanted
    .map((sym) => markets.find((m) => m.symbol === sym))
    .filter(Boolean);
  const rows = picked.length >= 4 ? picked.slice(0, 6) : markets.slice(0, 6);

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 3));
    const cv = new Canvas(W, H, C.BG);
    drawShell(cv, 'MULTI-ASSET MARKETS', C.BLUE, i, totalFrames, feedStatus.source === 'SIM' ? 'SIM' : 'LIVE');

    cv.drawText('ASSET', 24, 54, C.MUTE, 1);
    cv.drawText('TREND', 225, 54, C.MUTE, 1);
    cv.drawText('PRICE / 24H', W - 24, 54, C.MUTE, 1, 'right');

    const activeRow = i % rows.length;
    rows.forEach((m, idx) => {
      const ry = 68 + idx * 30;
      const isHighlight = idx === activeRow;
      cv.roundRect(16, ry, W - 32, 25, 6, isHighlight ? C.STRIPE : C.CARD, isHighlight ? C.BORDER2 : C.BORDER);

      const up = Number(m.change24hPct || 0) >= 0;
      const col = up ? C.GREEN_HI : C.RED_HI;

      // Asset badge dot & name
      cv.fillCircle(29, ry + 12, 4, up ? C.GREEN : C.RED);
      cv.drawText(safeLabel(m.base, 9), 40, ry + 9, C.WHITE, 1);
      cv.drawText(safeLabel(m.badge || m.assetClass, 6), 114, ry + 9, C.MUTE, 1);

      // Animated mini sparkline
      const sp = m.sparkline || [];
      if (sp.length >= 2) {
        const min = Math.min(...sp);
        const max = Math.max(...sp);
        const span = max - min || 1;
        const n = Math.max(2, Math.round(sp.length * p));
        const sx0 = 195;
        const step = 88 / Math.max(1, sp.length - 1);
        for (let j = 1; j < n; j++) {
          const x0 = sx0 + (j - 1) * step;
          const y0 = ry + 20 - ((sp[j - 1] - min) / span) * 14;
          const x1 = sx0 + j * step;
          const y1 = ry + 20 - ((sp[j] - min) / span) * 14;
          cv.drawLine(x0, y0, x1, y1, col, 1);
        }
      }

      // Price + Change pill
      const prStr = fmtCompactPrice(m.price, m.decimals);
      cv.drawText(prStr, 390, ry + 9, C.WHITE, 1, 'right');

      const pctStr = `${up ? '+' : ''}${Number(m.change24hPct || 0).toFixed(2)}%`;
      cv.roundRect(398, ry + 5, 58, 15, 4, up ? C.GREEN_BG : C.RED_BG);
      cv.drawText(pctStr, 427, ry + 9, col, 1, 'center');
    });

    cv.drawText(`FEEDS: ${safeLabel(feedStatus.source || 'SIM', 9)} / ${safeLabel(feedStatus.tradFiSource || 'SIM', 7)}  |  ${markets.length} ASSETS LIVE`, 22, 250, C.DIM, 1);
    frames.push({ canvas: cv, delayMs: i === totalFrames - 1 ? 900 : 120 });
  }
  return encodeAnimatedGif(W, H, frames);
}

// ── 3. Animated Trade / TP / SL / Limit Alert GIF ────────────────────────────
export function renderTradeAlertGif(trade, customTitle = null) {
  const W = 480;
  const H = 270;
  const totalFrames = 14;
  const frames = [];

  const reason = String(trade.reason || '').toUpperCase();
  const hasPnl = trade.pnl !== null && trade.pnl !== undefined;
  const isWin = hasPnl ? Number(trade.pnl) >= 0 : trade.side === 'BUY';

  let theme = { accent: C.GREEN, hi: C.GREEN_HI, bg: C.GREEN_BG, glow: C.GREEN_GLOW, title: 'PROFIT LOCKED' };
  if (reason === 'STOP_LOSS' || (hasPnl && Number(trade.pnl) < 0)) {
    theme = { accent: C.RED, hi: C.RED_HI, bg: C.RED_BG, glow: C.RED_GLOW, title: reason === 'STOP_LOSS' ? 'STOP LOSS HIT' : 'POSITION CLOSED' };
  } else if (reason === 'TAKE_PROFIT') {
    theme = { accent: C.GREEN, hi: C.GREEN_HI, bg: C.GREEN_BG, glow: C.GREEN_GLOW, title: 'TAKE PROFIT HIT' };
  } else if (reason.includes('LIMIT')) {
    theme = { accent: C.GOLD, hi: C.GOLD_HI, bg: C.GOLD_BG, glow: C.GOLD_BG, title: 'LIMIT FILLED' };
  } else if (!hasPnl) {
    theme = { accent: C.BLUE, hi: C.SKY, bg: C.BLUE_BG, glow: C.BLUE_BG, title: 'ORDER EXECUTED' };
  }
  if (customTitle) theme.title = safeLabel(customTitle, 20);

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 4));
    const pulse = i % 2 === 0;
    const cv = new Canvas(W, H, C.BG);
    drawShell(cv, theme.title, pulse ? theme.hi : theme.accent, i, totalFrames, 'ALERT');

    // Pulsing hero status box
    cv.roundRect(18, 56, W - 36, 128, 12, pulse ? theme.glow : C.CARD, pulse ? theme.hi : theme.accent);

    // Asset symbol + side badge
    cv.roundRect(34, 72, 62, 20, 6, theme.bg, theme.accent);
    cv.drawText(safeLabel(trade.side || 'SELL', 6), 65, 79, theme.hi, 1, 'center');
    cv.drawText(safeLabel(trade.base || trade.symbol, 12), 106, 76, C.WHITE, 2);

    // Main animated headline
    if (hasPnl) {
      const shownPnl = Number(trade.pnl) * p;
      const bigText = fmtUsd(shownPnl, true);
      cv.drawText(bigText, 34, 112, theme.hi, 4);
    } else {
      const shownTotal = Number(trade.notional || 0) * p;
      cv.drawText(fmtUsd(shownTotal), 34, 112, C.WHITE, 4);
    }

    // Sub-tag badge on right
    const badgeW = 112;
    cv.roundRect(W - 34 - badgeW, 72, badgeW, 20, 6, C.PANEL, theme.accent);
    cv.drawText(safeLabel(theme.title, 15), W - 34 - badgeW / 2, 79, theme.hi, 1, 'center');

    // Expanding progress meter
    cv.roundRect(34, 160, W - 68, 8, 4, C.TRACK);
    cv.fillRect(34, 160, Math.max(10, Math.round((W - 68) * p)), 8, isWin ? C.GREEN_HI : C.RED_HI);

    // Bottom detail chips
    const details = [
      { l: 'QTY', v: `${Number(trade.qty || 0).toFixed(trade.qty >= 1 ? 3 : 6)}` },
      { l: 'FILL PRICE', v: fmtCompactPrice(trade.price, 2) },
      { l: 'VALUE', v: fmtUsd(trade.notional || 0) },
    ];
    const dw = 140;
    details.forEach((d, idx) => {
      const dx = 22 + idx * (dw + 8);
      cv.roundRect(dx, 198, dw, 46, 8, C.CARD, C.BORDER);
      cv.drawText(d.l, dx + 10, 209, C.MUTE, 1);
      cv.drawText(safeLabel(d.v, 15), dx + 10, 224, C.WHITE, 1);
    });

    frames.push({ canvas: cv, delayMs: i === totalFrames - 1 ? 1400 : 80 });
  }
  return encodeAnimatedGif(W, H, frames);
}

// ── 4. Animated Leaderboard Card GIF ─────────────────────────────────────────
export function renderRanksGif(board) {
  const W = 480;
  const H = 270;
  const totalFrames = 12;
  const frames = [];

  const leaders = (board?.leaders || []).slice(0, 5);
  const maxEq = Math.max(10000, ...leaders.map((r) => Number(r.totalEquity || 0)));

  for (let i = 0; i < totalFrames; i++) {
    const p = easeOut(i / (totalFrames - 3));
    const cv = new Canvas(W, H, C.BG);
    drawShell(cv, 'LEADERBOARD', C.GOLD, i, totalFrames, 'TOP 5');

    if (leaders.length === 0) {
      cv.roundRect(24, 90, W - 48, 90, 10, C.CARD, C.BORDER);
      cv.drawText('NO TRADERS YET', W / 2, 120, C.WHITE, 2, 'center');
      cv.drawText('OPEN MINI APP TO CLAIM #1!', W / 2, 148, C.DIM, 1, 'center');
    } else {
      leaders.forEach((r, idx) => {
        const ry = 58 + idx * 37;
        const badgeCol = idx === 0 ? C.GOLD : idx === 1 ? C.SILVER : idx === 2 ? C.BRONZE : C.CASH;
        const up = Number(r.totalPnlPct || 0) >= 0;

        cv.roundRect(16, ry, W - 32, 31, 7, C.CARD, idx === 0 ? C.GOLD : C.BORDER);
        cv.roundRect(22, ry + 6, 22, 19, 5, badgeCol);
        cv.drawText(String(r.rank || idx + 1), 33, ry + 12, C.BG, 1, 'center');

        cv.drawText(safeLabel(r.name, 14), 52, ry + 8, C.WHITE, 1);
        cv.drawText(`${r.tradesCount || 0} TRADES  ${Number(r.winRate || 0).toFixed(0)}% WIN`, 52, ry + 19, C.MUTE, 1);

        // Animated equity bar
        const barX = 200;
        const barW = 132;
        cv.roundRect(barX, ry + 12, barW, 8, 3, C.TRACK);
        const fillW = Math.max(8, Math.round(barW * (Number(r.totalEquity || 0) / maxEq) * p));
        cv.fillRect(barX, ry + 12, fillW, 8, up ? C.GREEN : C.RED);

        cv.drawText(fmtUsd(r.totalEquity), W - 24, ry + 7, C.WHITE, 1, 'right');
        cv.drawText(`${up ? '+' : ''}${Number(r.totalPnlPct || 0).toFixed(2)}%`, W - 24, ry + 19, up ? C.GREEN_HI : C.RED_HI, 1, 'right');
      });
    }

    cv.drawText(`TOTAL TRADERS: ${board?.totalTraders || leaders.length}  |  RANKED BY LIVE EQUITY`, 22, 248, C.DIM, 1);
    frames.push({ canvas: cv, delayMs: i === totalFrames - 1 ? 1500 : 85 });
  }
  return encodeAnimatedGif(W, H, frames);
}
