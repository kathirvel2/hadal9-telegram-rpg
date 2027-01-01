import { MARKETS, MARKET_BY_SYMBOL } from './config.js';

const BINANCE_INTERVALS = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
  '1d': '1d',
};

const BYBIT_INTERVALS = {
  '1m': '1',
  '5m': '5',
  '15m': '15',
  '1h': '60',
  '4h': '240',
  '1d': 'D',
};

const INTERVAL_SECONDS = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json', 'user-agent': 'PaperPulse/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function deterministicHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function roundPrice(value, decimals) {
  const factor = 10 ** Math.max(2, Math.min(8, decimals + 1));
  return Math.round(value * factor) / factor;
}

export class MarketService {
  constructor() {
    this.tickers = new Map();
    this.klineCache = new Map(); // key: `${symbol}:${interval}` -> { at, candles }
    this.feedSource = 'SIM'; // 'BINANCE' | 'BYBIT' | 'COINGECKO' | 'SIM'
    this.lastUpdatedAt = 0;
    this.refreshPromise = null;
    this.simTick = 0;

    // Seed initial snapshot so API never returns empty on cold start
    for (const m of MARKETS) {
      const rand = seededRand(deterministicHash(m.symbol));
      const changePct = (rand() - 0.48) * 9.5;
      const open = m.seedPrice / (1 + changePct / 100);
      const high = Math.max(open, m.seedPrice) * (1 + rand() * 0.03);
      const low = Math.min(open, m.seedPrice) * (1 - rand() * 0.03);
      this.tickers.set(m.symbol, {
        ...m,
        price: m.seedPrice,
        open24h: roundPrice(open, m.decimals),
        high24h: roundPrice(high, m.decimals),
        low24h: roundPrice(low, m.decimals),
        change24hPct: Number(changePct.toFixed(2)),
        volume24h: Math.round(5e7 + rand() * 1.4e9),
        sparkline: this._generateSparkline(m.symbol, open, m.seedPrice, m.decimals),
      });
    }
  }

  _generateSparkline(symbol, open, current, decimals, points = 24) {
    const rand = seededRand(deterministicHash(`${symbol}:spark:${Math.floor(Date.now() / 60000)}`));
    const arr = [];
    for (let i = 0; i < points; i++) {
      const t = i / (points - 1);
      const trend = open + (current - open) * t;
      const wave = Math.sin(t * Math.PI * 2 + rand() * 2) * current * 0.008;
      const noise = (rand() - 0.5) * current * 0.012;
      arr.push(roundPrice(Math.max(trend + wave + noise, current * 0.5), decimals));
    }
    arr[arr.length - 1] = roundPrice(current, decimals);
    return arr;
  }

  async start() {
    await this.refreshTickers().catch(() => {});
  }

  async refreshTickers(force = false) {
    const now = Date.now();
    if (!force && now - this.lastUpdatedAt < 4000) {
      return this.getMarkets();
    }
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      try {
        const ok =
          (await this._tryBinance()) ||
          (await this._tryBybit()) ||
          (await this._tryCoinGecko());
        if (!ok) {
          this._stepSimulation();
          this.feedSource = 'SIM';
        }
        this.lastUpdatedAt = Date.now();
      } finally {
        this.refreshPromise = null;
      }
      return this.getMarkets();
    })();

    return this.refreshPromise;
  }

  async _tryBinance() {
    try {
      const symbolsParam = encodeURIComponent(JSON.stringify(MARKETS.map((m) => m.symbol)));
      const data = await fetchJsonWithTimeout(`https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`);
      if (!Array.isArray(data) || data.length === 0) return false;
      for (const row of data) {
        const meta = MARKET_BY_SYMBOL.get(row.symbol);
        if (!meta) continue;
        const price = Number(row.lastPrice);
        if (!Number.isFinite(price) || price <= 0) continue;
        const open = Number(row.openPrice) || price;
        const prev = this.tickers.get(row.symbol);
        const spark = prev?.sparkline ? [...prev.sparkline.slice(1), roundPrice(price, meta.decimals)] : this._generateSparkline(meta.symbol, open, price, meta.decimals);
        this.tickers.set(row.symbol, {
          ...meta,
          price,
          open24h: open,
          high24h: Number(row.highPrice) || price,
          low24h: Number(row.lowPrice) || price,
          change24hPct: Number(Number(row.priceChangePercent || 0).toFixed(2)),
          volume24h: Math.round(Number(row.quoteVolume || 0)),
          sparkline: spark,
        });
      }
      this.feedSource = 'BINANCE';
      return true;
    } catch {
      return false;
    }
  }

  async _tryBybit() {
    try {
      const payload = await fetchJsonWithTimeout('https://api.bybit.com/v5/market/tickers?category=spot');
      const list = payload?.result?.list;
      if (!Array.isArray(list) || list.length === 0) return false;
      const bySym = new Map(list.map((item) => [item.symbol, item]));
      let updated = 0;
      for (const meta of MARKETS) {
        const row = bySym.get(meta.symbol);
        if (!row) continue;
        const price = Number(row.lastPrice);
        if (!Number.isFinite(price) || price <= 0) continue;
        const prev24 = Number(row.prevPrice24h) || price;
        const pct = Number(row.price24hPcnt || 0) * 100;
        const prev = this.tickers.get(meta.symbol);
        const spark = prev?.sparkline ? [...prev.sparkline.slice(1), roundPrice(price, meta.decimals)] : this._generateSparkline(meta.symbol, prev24, price, meta.decimals);
        this.tickers.set(meta.symbol, {
          ...meta,
          price,
          open24h: prev24,
          high24h: Number(row.highPrice24h) || price,
          low24h: Number(row.lowPrice24h) || price,
          change24hPct: Number(pct.toFixed(2)),
          volume24h: Math.round(Number(row.turnover24h || 0)),
          sparkline: spark,
        });
        updated++;
      }
      if (updated === 0) return false;
      this.feedSource = 'BYBIT';
      return true;
    } catch {
      return false;
    }
  }

  async _tryCoinGecko() {
    try {
      const ids = MARKETS.map((m) => m.coingeckoId).join(',');
      const data = await fetchJsonWithTimeout(
        `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`,
      );
      if (!data || typeof data !== 'object') return false;
      let updated = 0;
      for (const meta of MARKETS) {
        const row = data[meta.coingeckoId];
        if (!row || !Number.isFinite(Number(row.usd))) continue;
        const price = Number(row.usd);
        const pct = Number(row.usd_24h_change || 0);
        const open = price / (1 + pct / 100 || 1);
        const prev = this.tickers.get(meta.symbol);
        const spark = prev?.sparkline ? [...prev.sparkline.slice(1), roundPrice(price, meta.decimals)] : this._generateSparkline(meta.symbol, open, price, meta.decimals);
        this.tickers.set(meta.symbol, {
          ...meta,
          price,
          open24h: roundPrice(open, meta.decimals),
          high24h: roundPrice(Math.max(open, price) * 1.015, meta.decimals),
          low24h: roundPrice(Math.min(open, price) * 0.985, meta.decimals),
          change24hPct: Number(pct.toFixed(2)),
          volume24h: Math.round(Number(row.usd_24h_vol || 0)),
          sparkline: spark,
        });
        updated++;
      }
      if (updated === 0) return false;
      this.feedSource = 'COINGECKO';
      return true;
    } catch {
      return false;
    }
  }

  _stepSimulation() {
    this.simTick += 1;
    for (const meta of MARKETS) {
      const prev = this.tickers.get(meta.symbol);
      if (!prev) continue;
      const vol = meta.category === 'Meme' ? 0.008 : meta.base === 'BTC' ? 0.0022 : 0.0038;
      const drift = (Math.random() - 0.495) * vol * 2;
      const price = roundPrice(Math.max(prev.price * (1 + drift), meta.seedPrice * 0.4), meta.decimals);
      const change24hPct = Number((((price - prev.open24h) / prev.open24h) * 100).toFixed(2));
      const high24h = Math.max(prev.high24h, price);
      const low24h = Math.min(prev.low24h, price);
      const sparkline = [...prev.sparkline.slice(1), price];
      this.tickers.set(meta.symbol, {
        ...prev,
        price,
        high24h,
        low24h,
        change24hPct,
        sparkline,
      });
    }
  }

  getMarkets() {
    return MARKETS.map((m) => this.tickers.get(m.symbol)).filter(Boolean);
  }

  getTicker(symbol) {
    return this.tickers.get(String(symbol || '').toUpperCase()) || null;
  }

  getPrice(symbol) {
    const t = this.getTicker(symbol);
    return t ? t.price : null;
  }

  async getKlines(symbol, interval = '15m', limit = 100) {
    const sym = String(symbol || '').toUpperCase();
    const meta = MARKET_BY_SYMBOL.get(sym);
    if (!meta) return [];
    const safeInterval = BINANCE_INTERVALS[interval] ? interval : '15m';
    const cacheKey = `${sym}:${safeInterval}`;
    const cached = this.klineCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 15000) {
      return cached.candles;
    }

    let candles = null;
    // Try Binance
    try {
      const data = await fetchJsonWithTimeout(
        `https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${BINANCE_INTERVALS[safeInterval]}&limit=${limit}`,
      );
      if (Array.isArray(data) && data.length > 5) {
        candles = data.map((k) => ({
          time: Math.floor(Number(k[0]) / 1000),
          open: Number(k[1]),
          high: Number(k[2]),
          low: Number(k[3]),
          close: Number(k[4]),
          volume: Number(k[5]),
        }));
      }
    } catch {
      // fall through
    }

    // Try Bybit
    if (!candles) {
      try {
        const payload = await fetchJsonWithTimeout(
          `https://api.bybit.com/v5/market/kline?category=spot&symbol=${sym}&interval=${BYBIT_INTERVALS[safeInterval]}&limit=${limit}`,
        );
        const list = payload?.result?.list;
        if (Array.isArray(list) && list.length > 5) {
          candles = list
            .slice()
            .reverse()
            .map((k) => ({
              time: Math.floor(Number(k[0]) / 1000),
              open: Number(k[1]),
              high: Number(k[2]),
              low: Number(k[3]),
              close: Number(k[4]),
              volume: Number(k[5]),
            }));
        }
      } catch {
        // fall through
      }
    }

    // Fallback synthetic candles aligned to live ticker price
    if (!candles) {
      const ticker = this.getTicker(sym);
      candles = this._generateCandles(sym, safeInterval, limit, ticker?.price || meta.seedPrice, meta.decimals);
    }

    this.klineCache.set(cacheKey, { at: Date.now(), candles });
    return candles;
  }

  _generateCandles(symbol, interval, limit, currentPrice, decimals) {
    const stepSec = INTERVAL_SECONDS[interval] || 900;
    const nowSec = Math.floor(Date.now() / 1000);
    const alignedNow = nowSec - (nowSec % stepSec);
    const rand = seededRand(deterministicHash(`${symbol}:${interval}:${Math.floor(alignedNow / (stepSec * 2))}`));

    // Walk backward from current price so the last candle closes right at live price
    const raw = [];
    let close = currentPrice;
    const vol = interval === '1m' ? 0.0025 : interval === '5m' ? 0.005 : interval === '1d' ? 0.032 : 0.011;

    for (let i = 0; i < limit; i++) {
      const time = alignedNow - i * stepSec;
      const move = (rand() - 0.5) * 2 * vol;
      const open = close / (1 + move);
      const bodyMax = Math.max(open, close);
      const bodyMin = Math.min(open, close);
      const high = bodyMax * (1 + rand() * vol * 0.8);
      const low = bodyMin * (1 - rand() * vol * 0.8);
      const volume = Math.round((400 + rand() * 3200) * (1 + Math.abs(move) * 25));
      raw.push({
        time,
        open: roundPrice(open, decimals),
        high: roundPrice(high, decimals),
        low: roundPrice(low, decimals),
        close: roundPrice(close, decimals),
        volume,
      });
      close = open;
    }

    raw.reverse();
    return raw;
  }

  getStatus() {
    return {
      source: this.feedSource,
      lastUpdatedAt: this.lastUpdatedAt,
      marketsCount: MARKETS.length,
    };
  }
}
