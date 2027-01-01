import fs from 'node:fs';
import path from 'node:path';

/**
 * Zero-dependency .env loader (never overrides real environment variables).
 */
export function loadDotEnv(filePath = '.env') {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

export const MARKETS = [
  // ── CRYPTO (24/7) ──────────────────────────────────────────────────────────
  { symbol: 'BTCUSDT', base: 'BTC', quote: 'USDT', name: 'Bitcoin', assetClass: 'Crypto', category: 'Top', provider: 'crypto', coingeckoId: 'bitcoin', color: '#f7931a', seedPrice: 94200, decimals: 2, badge: '24/7' },
  { symbol: 'ETHUSDT', base: 'ETH', quote: 'USDT', name: 'Ethereum', assetClass: 'Crypto', category: 'Top', provider: 'crypto', coingeckoId: 'ethereum', color: '#627eea', seedPrice: 3280, decimals: 2, badge: '24/7' },
  { symbol: 'SOLUSDT', base: 'SOL', quote: 'USDT', name: 'Solana', assetClass: 'Crypto', category: 'Layer 1', provider: 'crypto', coingeckoId: 'solana', color: '#14f195', seedPrice: 192.4, decimals: 2, badge: '24/7' },
  { symbol: 'BNBUSDT', base: 'BNB', quote: 'USDT', name: 'BNB', assetClass: 'Crypto', category: 'Top', provider: 'crypto', coingeckoId: 'binancecoin', color: '#f3ba2f', seedPrice: 695.0, decimals: 2, badge: '24/7' },
  { symbol: 'XRPUSDT', base: 'XRP', quote: 'USDT', name: 'XRP', assetClass: 'Crypto', category: 'Top', provider: 'crypto', coingeckoId: 'ripple', color: '#00a5df', seedPrice: 2.34, decimals: 4, badge: '24/7' },
  { symbol: 'ADAUSDT', base: 'ADA', quote: 'USDT', name: 'Cardano', assetClass: 'Crypto', category: 'Layer 1', provider: 'crypto', coingeckoId: 'cardano', color: '#0068ff', seedPrice: 0.94, decimals: 4, badge: '24/7' },
  { symbol: 'DOGEUSDT', base: 'DOGE', quote: 'USDT', name: 'Dogecoin', assetClass: 'Crypto', category: 'Meme', provider: 'crypto', coingeckoId: 'dogecoin', color: '#c2a633', seedPrice: 0.342, decimals: 4, badge: '24/7' },
  { symbol: 'AVAXUSDT', base: 'AVAX', quote: 'USDT', name: 'Avalanche', assetClass: 'Crypto', category: 'Layer 1', provider: 'crypto', coingeckoId: 'avalanche-2', color: '#e84142', seedPrice: 38.6, decimals: 2, badge: '24/7' },
  { symbol: 'SUIUSDT', base: 'SUI', quote: 'USDT', name: 'Sui', assetClass: 'Crypto', category: 'Layer 1', provider: 'crypto', coingeckoId: 'sui', color: '#4da2ff', seedPrice: 4.18, decimals: 4, badge: '24/7' },
  { symbol: 'TONUSDT', base: 'TON', quote: 'USDT', name: 'Toncoin', assetClass: 'Crypto', category: 'Layer 1', provider: 'crypto', coingeckoId: 'the-open-network', color: '#0098ea', seedPrice: 5.56, decimals: 3, badge: '24/7' },
  { symbol: 'LINKUSDT', base: 'LINK', quote: 'USDT', name: 'Chainlink', assetClass: 'Crypto', category: 'DeFi', provider: 'crypto', coingeckoId: 'chainlink', color: '#2a5ada', seedPrice: 21.8, decimals: 2, badge: '24/7' },
  { symbol: 'UNIUSDT', base: 'UNI', quote: 'USDT', name: 'Uniswap', assetClass: 'Crypto', category: 'DeFi', provider: 'crypto', coingeckoId: 'uniswap', color: '#ff007a', seedPrice: 13.45, decimals: 2, badge: '24/7' },
  { symbol: 'AAVEUSDT', base: 'AAVE', quote: 'USDT', name: 'Aave', assetClass: 'Crypto', category: 'DeFi', provider: 'crypto', coingeckoId: 'aave', color: '#2ebac6', seedPrice: 318.5, decimals: 2, badge: '24/7' },
  { symbol: 'PEPEUSDT', base: 'PEPE', quote: 'USDT', name: 'Pepe', assetClass: 'Crypto', category: 'Meme', provider: 'crypto', coingeckoId: 'pepe', color: '#3d9970', seedPrice: 0.0000182, decimals: 7, badge: '24/7' },
  { symbol: 'SHIBUSDT', base: 'SHIB', quote: 'USDT', name: 'Shiba Inu', assetClass: 'Crypto', category: 'Meme', provider: 'crypto', coingeckoId: 'shiba-inu', color: '#ffa409', seedPrice: 0.0000224, decimals: 7, badge: '24/7' },
  { symbol: 'LTCUSDT', base: 'LTC', quote: 'USDT', name: 'Litecoin', assetClass: 'Crypto', category: 'Top', provider: 'crypto', coingeckoId: 'litecoin', color: '#9aa4b2', seedPrice: 106.2, decimals: 2, badge: '24/7' },

  // ── US STOCKS & ETFs (Yahoo Finance) ───────────────────────────────────────
  { symbol: 'NVDA', base: 'NVDA', quote: 'USD', name: 'NVIDIA Corp.', assetClass: 'US Stocks', category: 'Tech', provider: 'yahoo', yahooSymbol: 'NVDA', nativeCurrency: 'USD', color: '#76b900', seedPrice: 138.5, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'AAPL', base: 'AAPL', quote: 'USD', name: 'Apple Inc.', assetClass: 'US Stocks', category: 'Tech', provider: 'yahoo', yahooSymbol: 'AAPL', nativeCurrency: 'USD', color: '#cbd5e1', seedPrice: 242.8, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'TSLA', base: 'TSLA', quote: 'USD', name: 'Tesla Inc.', assetClass: 'US Stocks', category: 'Auto / AI', provider: 'yahoo', yahooSymbol: 'TSLA', nativeCurrency: 'USD', color: '#e31937', seedPrice: 388.2, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'MSFT', base: 'MSFT', quote: 'USD', name: 'Microsoft Corp.', assetClass: 'US Stocks', category: 'Tech', provider: 'yahoo', yahooSymbol: 'MSFT', nativeCurrency: 'USD', color: '#00a4ef', seedPrice: 426.4, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'AMZN', base: 'AMZN', quote: 'USD', name: 'Amazon.com', assetClass: 'US Stocks', category: 'Tech', provider: 'yahoo', yahooSymbol: 'AMZN', nativeCurrency: 'USD', color: '#ff9900', seedPrice: 218.9, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'META', base: 'META', quote: 'USD', name: 'Meta Platforms', assetClass: 'US Stocks', category: 'Tech', provider: 'yahoo', yahooSymbol: 'META', nativeCurrency: 'USD', color: '#0866ff', seedPrice: 598.0, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'GOOGL', base: 'GOOGL', quote: 'USD', name: 'Alphabet Inc.', assetClass: 'US Stocks', category: 'Tech', provider: 'yahoo', yahooSymbol: 'GOOGL', nativeCurrency: 'USD', color: '#34a853', seedPrice: 191.2, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'AMD', base: 'AMD', quote: 'USD', name: 'AMD Inc.', assetClass: 'US Stocks', category: 'Tech', provider: 'yahoo', yahooSymbol: 'AMD', nativeCurrency: 'USD', color: '#ed1c24', seedPrice: 126.8, decimals: 2, badge: 'NASDAQ' },
  { symbol: 'SPY', base: 'SPY', quote: 'USD', name: 'S&P 500 ETF', assetClass: 'US Stocks', category: 'ETF', provider: 'yahoo', yahooSymbol: 'SPY', nativeCurrency: 'USD', color: '#38bdf8', seedPrice: 596.5, decimals: 2, badge: 'NYSE' },
  { symbol: 'QQQ', base: 'QQQ', quote: 'USD', name: 'Nasdaq 100 ETF', assetClass: 'US Stocks', category: 'ETF', provider: 'yahoo', yahooSymbol: 'QQQ', nativeCurrency: 'USD', color: '#60a5fa', seedPrice: 518.2, decimals: 2, badge: 'NASDAQ' },

  // ── INDIA / NSE (Yahoo Finance, settled in USD with live ₹ native hint) ────
  { symbol: 'RELIANCE.NS', base: 'RELIANCE', quote: 'USD', name: 'Reliance Industries', assetClass: 'India', category: 'NSE', provider: 'yahoo', yahooSymbol: 'RELIANCE.NS', nativeCurrency: 'INR', color: '#0284c7', seedPrice: 14.8, decimals: 2, badge: 'NSE' },
  { symbol: 'TCS.NS', base: 'TCS', quote: 'USD', name: 'Tata Consultancy', assetClass: 'India', category: 'NSE', provider: 'yahoo', yahooSymbol: 'TCS.NS', nativeCurrency: 'INR', color: '#0ea5e9', seedPrice: 48.2, decimals: 2, badge: 'NSE' },
  { symbol: 'INFY.NS', base: 'INFY', quote: 'USD', name: 'Infosys Ltd.', assetClass: 'India', category: 'NSE', provider: 'yahoo', yahooSymbol: 'INFY.NS', nativeCurrency: 'INR', color: '#38bdf8', seedPrice: 22.1, decimals: 2, badge: 'NSE' },
  { symbol: 'HDFCBANK.NS', base: 'HDFCBANK', quote: 'USD', name: 'HDFC Bank', assetClass: 'India', category: 'NSE', provider: 'yahoo', yahooSymbol: 'HDFCBANK.NS', nativeCurrency: 'INR', color: '#ef4444', seedPrice: 20.6, decimals: 2, badge: 'NSE' },
  { symbol: 'TATAMOTORS.NS', base: 'TATAMOTORS', quote: 'USD', name: 'Tata Motors', assetClass: 'India', category: 'NSE', provider: 'yahoo', yahooSymbol: 'TATAMOTORS.NS', nativeCurrency: 'INR', color: '#6366f1', seedPrice: 9.2, decimals: 2, badge: 'NSE' },
  { symbol: 'ICICIBANK.NS', base: 'ICICIBANK', quote: 'USD', name: 'ICICI Bank', assetClass: 'India', category: 'NSE', provider: 'yahoo', yahooSymbol: 'ICICIBANK.NS', nativeCurrency: 'INR', color: '#f97316', seedPrice: 15.1, decimals: 2, badge: 'NSE' },
  { symbol: 'ITC.NS', base: 'ITC', quote: 'USD', name: 'ITC Ltd.', assetClass: 'India', category: 'NSE', provider: 'yahoo', yahooSymbol: 'ITC.NS', nativeCurrency: 'INR', color: '#10b981', seedPrice: 5.5, decimals: 2, badge: 'NSE' },
  { symbol: 'NIFTY50', base: 'NIFTY50', quote: 'USD', name: 'NIFTY 50 Index', assetClass: 'India', category: 'Index', provider: 'yahoo', yahooSymbol: '^NSEI', nativeCurrency: 'INR', color: '#22c55e', seedPrice: 282.0, decimals: 2, badge: 'INDEX' },

  // ── METALS, ENERGY & FOREX (Yahoo Finance) ─────────────────────────────────
  { symbol: 'XAUUSD', base: 'GOLD', quote: 'USD', name: 'Gold Futures', assetClass: 'Metals & FX', category: 'Metal', provider: 'yahoo', yahooSymbol: 'GC=F', nativeCurrency: 'USD', color: '#f0b90b', seedPrice: 2665.0, decimals: 2, badge: 'COMEX' },
  { symbol: 'XAGUSD', base: 'SILVER', quote: 'USD', name: 'Silver Futures', assetClass: 'Metals & FX', category: 'Metal', provider: 'yahoo', yahooSymbol: 'SI=F', nativeCurrency: 'USD', color: '#cbd5e1', seedPrice: 30.8, decimals: 2, badge: 'COMEX' },
  { symbol: 'WTIUSD', base: 'OIL', quote: 'USD', name: 'Crude Oil WTI', assetClass: 'Metals & FX', category: 'Energy', provider: 'yahoo', yahooSymbol: 'CL=F', nativeCurrency: 'USD', color: '#a16207', seedPrice: 71.4, decimals: 2, badge: 'NYMEX' },
  { symbol: 'EURUSD', base: 'EUR/USD', quote: 'USD', name: 'Euro / US Dollar', assetClass: 'Metals & FX', category: 'Forex', provider: 'yahoo', yahooSymbol: 'EURUSD=X', nativeCurrency: 'USD', color: '#3b82f6', seedPrice: 1.042, decimals: 4, badge: 'FX' },
  { symbol: 'USDINR', base: 'USD/INR', quote: 'INR', name: 'US Dollar / Rupee', assetClass: 'Metals & FX', category: 'Forex', provider: 'yahoo', yahooSymbol: 'USDINR=X', nativeCurrency: 'INR', color: '#14b8a6', seedPrice: 85.4, decimals: 2, badge: 'FX' },
];

export const MARKET_BY_SYMBOL = new Map(MARKETS.map((m) => [m.symbol, m]));
export const CRYPTO_MARKETS = MARKETS.filter((m) => m.provider === 'crypto');
export const YAHOO_MARKETS = MARKETS.filter((m) => m.provider === 'yahoo');

const rawToken = (process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || '').trim();

export const CONFIG = {
  botToken: rawToken && !rawToken.includes('replace-with') ? rawToken : '',
  port: Number(process.env.PORT || 25375),
  miniAppUrl: (process.env.MINIAPP_URL || 'https://fgsrkeu86r.apps.bot-hosting.cloud').replace(/\/+$/, ''),
  dataFile: path.resolve(process.env.DATA_FILE || './data/paperpulse_state.json'),
  startingBalance: Number(process.env.STARTING_BALANCE || 10000),
  feeRate: 0.0005, // 0.05% taker fee
  defaultUsdInr: 85.4,
};
