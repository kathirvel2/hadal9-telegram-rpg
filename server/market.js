import { CONFIG, MARKETS, CRYPTO_MARKETS, YAHOO_MARKETS, MARKET_BY_SYMBOL } from './config.js';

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

const YAHOO_INTERVAL_MAP = {
  '1m': { interval: '1m', range: '1d' },
  '5m': { interval: '5m', range: '5d' },
  '15m': { interval: '15m', range: '5d' },
  '1h': { interval: '60m', range: '1mo' },
  '4h': { interval: '60m', range: '3mo' },
  '1d': { interval: '1d', range: '6mo' },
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
      headers: {
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (compatible; PaperPulse/1.1)',
      },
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
    this.klineCache = new Map(); // `${symbol}:${interval}` -> { at, candles }
    this.feedSource = 'SIM'; // crypto feed source
    this.tradFiSource = 'SIM'; // stocks/india/metals feed source
    this.usdInr = CONFIG.defaultUsdInr;
    this.lastUpdatedAt = 0;
    this.lastTradFiAt = 0;
    this.refreshPromise = null;
    this.tradFiPromise = null;

    // Seed initial snapshot across all 39 multi-asset pairs
    for (const m of MARKETS) {
      const rand = seededRand(deterministicHash(m.symbol));
      const changePct = (rand() - 0.48) * (m.assetClass === 'Crypto' ? 8.5 : 3.4);
      const open = m.seedPrice / (1 + changePct / 100);
      const high = Math.max(open, m.seedPrice) * (1 + rand() * 0.02);
      const low = Math.min(open, m.seedPrice) * (1 - rand() * 0.02);
      const nativePrice =
        m.nativeCurrency === 'INR' && m.symbol !== 'USDINR'
          ? roundPrice(m.seedPrice * this.usdInr, 2)
          : m.seedPrice;

      this.tickers.set(m.symbol, {
        ...m,
        price: m.seedPrice,
        nativePrice,
        open24h: roundPrice(open, m.decimals),
        high24h: roundPrice(high, m.decimals),
        low24h: roundPrice(low, m.decimals),
        change24hPct: Number(changePct.toFixed(2)),
        volume24h: Math.round(2e7 + rand() * 9e8),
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
      const wave = Math.sin(t * Math.PI * 2 + rand() * 2) * current * 0.006;
      const noise = (rand() - 0.5) * current * 0.009;
      arr.push(roundPrice(Math.max(trend + wave + noise, current * 0.5), decimals));
    }
    arr[arr.length - 1] = roundPrice(current, decimals);
    return arr;
  }

  async start() {
    await Promise.allSettled([this.refreshTickers(true), this.refreshTradFi(true)]);
  }

  async refreshTickers(force = false) {
    const now = Date.now();
    // Kick off TradFi refresh quietly if stale (> 45s)
    if (force || now - this.lastTradFiAt > 45000) {
      this.refreshTradFi(force).catch(() => {});
    }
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
          this._stepSimulation(CRYPTO_MARKETS);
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

  async refreshTradFi(force = false) {
    const now = Date.now();
    if (!force && now - this.lastTradFiAt < 45000) return;
    if (this.tradFiPromise) return this.tradFiPromise;

    this.tradFiPromise = (async () => {
      try {
        // 1. Update USD/INR first so NSE prices convert accurately
        await this._fetchYahooTicker(MARKET_BY_SYMBOL.get('USDINR')).catch(() => false);
        const fx = this.tickers.get('USDINR');
        if (fx && fx.price > 50 && fx.price < 150) {
          this.usdInr = fx.price;
        }

        // 2. Fetch remaining Yahoo Finance assets in small batches to stay fast and polite
        const list = YAHOO_MARKETS.filter((m) => m.symbol !== 'USDINR');
        let hits = fx ? 1 : 0;
        const batchSize = 6;
        for (let i = 0; i < list.length; i += batchSize) {
          const chunk = list.slice(i, i + batchSize);
          const results = await Promise.allSettled(chunk.map((m) => this._fetchYahooTicker(m)));
          for (const r of results) {
            if (r.status === 'fulfilled' && r.value) hits++;
          }
        }
        if (hits >= 3) {
          this.tradFiSource = 'YAHOO';
        } else {
          this._stepSimulation(YAHOO_MARKETS);
          this.tradFiSource = 'SIM';
        }
        this.lastTradFiAt = Date.now();
      } finally {
        this.tradFiPromise = null;
      }
    })();

    return this.tradFiPromise;
  }

  async _fetchYahooTicker(meta) {
    if (!meta?.yahooSymbol) return false;
    try {
      const encoded = encodeURIComponent(meta.yahooSymbol);
      const data = await fetchJsonWithTimeout(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=5d&interval=1h`,
        4500,
      );
      const result = data?.chart?.result?.[0];
      const info = result?.meta;
      const rawPrice = Number(info?.regularMarketPrice);
      if (!Number.isFinite(rawPrice) || rawPrice <= 0) return false;

      const rawPrev = Number(info?.chartPreviousClose || info?.previousClose || rawPrice);
      const rawHigh = Number(info?.regularMarketDayHigh || rawPrice);
      const rawLow = Number(info?.regularMarketDayLow || rawPrice);
      const rawVol = Number(info?.regularMarketVolume || 0);

      // Convert INR-quoted NSE stocks/index into USD for unified paper portfolio accounting
      const isInrAsset = meta.nativeCurrency === 'INR' && meta.symbol !== 'USDINR';
      const divisor = isInrAsset && this.usdInr > 0 ? this.usdInr : 1;

      const price = roundPrice(rawPrice / divisor, meta.decimals);
      const open24h = roundPrice(rawPrev / divisor, meta.decimals);
      const high24h = roundPrice(Math.max(rawHigh, rawPrice) / divisor, meta.decimals);
      const low24h = roundPrice(Math.min(rawLow, rawPrice) / divisor, meta.decimals);
      const pct = rawPrev > 0 ? ((rawPrice - rawPrev) / rawPrev) * 100 : 0;

      const closes = (result?.indicators?.quote?.[0]?.close || [])
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v) && v > 0);
      const sparkline =
        closes.length >= 6
          ? closes.slice(-24).map((v) => roundPrice(v / divisor, meta.decimals))
          : this._generateSparkline(meta.symbol, open24h, price, meta.decimals);

      this.tickers.set(meta.symbol, {
        ...meta,
        price,
        nativePrice: roundPrice(rawPrice, meta.decimals),
        open24h,
        high24h,
        low24h,
        change24hPct: Number(pct.toFixed(2)),
        volume24h: Math.round(rawVol * price) || 0,
        sparkline,
      });
      return true;
    } catch {
      return false;
    }
  }

  async _tryBinance() {
    try {
      const symbolsParam = encodeURIComponent(JSON.stringify(CRYPTO_MARKETS.map((m) => m.symbol)));
      const data = await fetchJsonWithTimeout(`https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`);
      if (!Array.isArray(data) || data.length === 0) return false;
      for (const row of data) {
        const meta = MARKET_BY_SYMBOL.get(row.symbol);
        if (!meta) continue;
        const price = Number(row.lastPrice);
        if (!Number.isFinite(price) || price <= 0) continue;
        const open = Number(row.openPrice) || price;
        const prev = this.tickers.get(row.symbol);
        const spark = prev?.sparkline
          ? [...prev.sparkline.slice(1), roundPrice(price, meta.decimals)]
          : this._generateSparkline(meta.symbol, open, price, meta.decimals);
        this.tickers.set(row.symbol, {
          ...meta,
          price,
          nativePrice: price,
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
      for (const meta of CRYPTO_MARKETS) {
        const row = bySym.get(meta.symbol);
        if (!row) continue;
        const price = Number(row.lastPrice);
        if (!Number.isFinite(price) || price <= 0) continue;
        const prev24 = Number(row.prevPrice24h) || price;
        const pct = Number(row.price24hPcnt || 0) * 100;
        const prev = this.tickers.get(meta.symbol);
        const spark = prev?.sparkline
          ? [...prev.sparkline.slice(1), roundPrice(price, meta.decimals)]
          : this._generateSparkline(meta.symbol, prev24, price, meta.decimals);
        this.tickers.set(meta.symbol, {
          ...meta,
          price,
          nativePrice: price,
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
      const ids = CRYPTO_MARKETS.map((m) => m.coingeckoId).join(',');
      const data = await fetchJsonWithTimeout(
        `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`,
      );
      if (!data || typeof data !== 'object') return false;
      let updated = 0;
      for (const meta of CRYPTO_MARKETS) {
        const row = data[meta.coingeckoId];
        if (!row || !Number.isFinite(Number(row.usd))) continue;
        const price = Number(row.usd);
        const pct = Number(row.usd_24h_change || 0);
        const open = price / (1 + pct / 100 || 1);
        const prev = this.tickers.get(meta.symbol);
        const spark = prev?.sparkline
          ? [...prev.sparkline.slice(1), roundPrice(price, meta.decimals)]
          : this._generateSparkline(meta.symbol, open, price, meta.decimals);
        this.tickers.set(meta.symbol, {
          ...meta,
          price,
          nativePrice: price,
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

  _stepSimulation(targetList = MARKETS) {
    for (const meta of targetList) {
      const prev = this.tickers.get(meta.symbol);
      if (!prev) continue;
      const vol = meta.category === 'Meme' ? 0.008 : meta.assetClass === 'Crypto' ? 0.0032 : 0.0016;
      const drift = (Math.random() - 0.495) * vol * 2;
      const price = roundPrice(Math.max(prev.price * (1 + drift), meta.seedPrice * 0.4), meta.decimals);
      const isInrAsset = meta.nativeCurrency === 'INR' && meta.symbol !== 'USDINR';
      const nativePrice = isInrAsset ? roundPrice(price * this.usdInr, 2) : price;
      const change24hPct = Number((((price - prev.open24h) / prev.open24h) * 100).toFixed(2));
      const high24h = Math.max(prev.high24h, price);
      const low24h = Math.min(prev.low24h, price);
      const sparkline = [...prev.sparkline.slice(1), price];
      this.tickers.set(meta.symbol, {
        ...prev,
        price,
        nativePrice,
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
    if (cached && Date.now() - cached.at < 20000) {
      return cached.candles;
    }

    let candles = null;

    if (meta.provider === 'yahoo') {
      candles = await this._getYahooKlines(meta, safeInterval, limit);
    } else {
      // Binance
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

      // Bybit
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
    }

    if (!candles) {
      const ticker = this.getTicker(sym);
      candles = this._generateCandles(sym, safeInterval, limit, ticker?.price || meta.seedPrice, meta.decimals);
    }

    this.klineCache.set(cacheKey, { at: Date.now(), candles });
    return candles;
  }

  async _getYahooKlines(meta, interval, limit) {
    try {
      const spec = YAHOO_INTERVAL_MAP[interval] || YAHOO_INTERVAL_MAP['15m'];
      const encoded = encodeURIComponent(meta.yahooSymbol);
      const data = await fetchJsonWithTimeout(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=${spec.range}&interval=${spec.interval}`,
        5000,
      );
      const result = data?.chart?.result?.[0];
      const ts = result?.timestamp || [];
      const q = result?.indicators?.quote?.[0] || {};
      const isInrAsset = meta.nativeCurrency === 'INR' && meta.symbol !== 'USDINR';
      const divisor = isInrAsset && this.usdInr > 0 ? this.usdInr : 1;

      const out = [];
      for (let i = 0; i < ts.length; i++) {
        const o = Number(q.open?.[i]);
        const h = Number(q.high?.[i]);
        const l = Number(q.low?.[i]);
        const c = Number(q.close?.[i]);
        if (![o, h, l, c].every((v) => Number.isFinite(v) && v > 0)) continue;
        out.push({
          time: Number(ts[i]),
          open: roundPrice(o / divisor, meta.decimals),
          high: roundPrice(h / divisor, meta.decimals),
          low: roundPrice(l / divisor, meta.decimals),
          close: roundPrice(c / divisor, meta.decimals),
          volume: Number(q.volume?.[i] || 0),
        });
      }
      if (out.length < 5) return null;
      return out.slice(-limit);
    } catch {
      return null;
    }
  }

  _generateCandles(symbol, interval, limit, currentPrice, decimals) {
    const stepSec = INTERVAL_SECONDS[interval] || 900;
    const nowSec = Math.floor(Date.now() / 1000);
    const alignedNow = nowSec - (nowSec % stepSec);
    const rand = seededRand(deterministicHash(`${symbol}:${interval}:${Math.floor(alignedNow / (stepSec * 2))}`));

    const raw = [];
    let close = currentPrice;
    const vol = interval === '1m' ? 0.0022 : interval === '5m' ? 0.0045 : interval === '1d' ? 0.028 : 0.01;

    for (let i = 0; i < limit; i++) {
      const time = alignedNow - i * stepSec;
      const move = (rand() - 0.5) * 2 * vol;
      const open = close / (1 + move);
      const bodyMax = Math.max(open, close);
      const bodyMin = Math.min(open, close);
      const high = bodyMax * (1 + rand() * vol * 0.7);
      const low = bodyMin * (1 - rand() * vol * 0.7);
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
      tradFiSource: this.tradFiSource,
      usdInr: Number(this.usdInr.toFixed(2)),
      lastUpdatedAt: this.lastUpdatedAt,
      marketsCount: MARKETS.length,
    };
  }
}
