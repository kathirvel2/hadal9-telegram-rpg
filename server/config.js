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
  { symbol: 'BTCUSDT', base: 'BTC', name: 'Bitcoin', category: 'Top', coingeckoId: 'bitcoin', color: '#f7931a', seedPrice: 94200, decimals: 2 },
  { symbol: 'ETHUSDT', base: 'ETH', name: 'Ethereum', category: 'Top', coingeckoId: 'ethereum', color: '#627eea', seedPrice: 3280, decimals: 2 },
  { symbol: 'SOLUSDT', base: 'SOL', name: 'Solana', category: 'Layer 1', coingeckoId: 'solana', color: '#14f195', seedPrice: 192.4, decimals: 2 },
  { symbol: 'BNBUSDT', base: 'BNB', name: 'BNB', category: 'Top', coingeckoId: 'binancecoin', color: '#f3ba2f', seedPrice: 695.0, decimals: 2 },
  { symbol: 'XRPUSDT', base: 'XRP', name: 'XRP', category: 'Top', coingeckoId: 'ripple', color: '#00a5df', seedPrice: 2.34, decimals: 4 },
  { symbol: 'ADAUSDT', base: 'ADA', name: 'Cardano', category: 'Layer 1', coingeckoId: 'cardano', color: '#0068ff', seedPrice: 0.94, decimals: 4 },
  { symbol: 'DOGEUSDT', base: 'DOGE', name: 'Dogecoin', category: 'Meme', coingeckoId: 'dogecoin', color: '#c2a633', seedPrice: 0.342, decimals: 4 },
  { symbol: 'AVAXUSDT', base: 'AVAX', name: 'Avalanche', category: 'Layer 1', coingeckoId: 'avalanche-2', color: '#e84142', seedPrice: 38.6, decimals: 2 },
  { symbol: 'SUIUSDT', base: 'SUI', name: 'Sui', category: 'Layer 1', coingeckoId: 'sui', color: '#4da2ff', seedPrice: 4.18, decimals: 4 },
  { symbol: 'TONUSDT', base: 'TON', name: 'Toncoin', category: 'Layer 1', coingeckoId: 'the-open-network', color: '#0098ea', seedPrice: 5.56, decimals: 3 },
  { symbol: 'LINKUSDT', base: 'LINK', name: 'Chainlink', category: 'DeFi', coingeckoId: 'chainlink', color: '#2a5ada', seedPrice: 21.8, decimals: 2 },
  { symbol: 'UNIUSDT', base: 'UNI', name: 'Uniswap', category: 'DeFi', coingeckoId: 'uniswap', color: '#ff007a', seedPrice: 13.45, decimals: 2 },
  { symbol: 'AAVEUSDT', base: 'AAVE', name: 'Aave', category: 'DeFi', coingeckoId: 'aave', color: '#2ebac6', seedPrice: 318.5, decimals: 2 },
  { symbol: 'PEPEUSDT', base: 'PEPE', name: 'Pepe', category: 'Meme', coingeckoId: 'pepe', color: '#3d9970', seedPrice: 0.0000182, decimals: 7 },
  { symbol: 'SHIBUSDT', base: 'SHIB', name: 'Shiba Inu', category: 'Meme', coingeckoId: 'shiba-inu', color: '#ffa409', seedPrice: 0.0000224, decimals: 7 },
  { symbol: 'LTCUSDT', base: 'LTC', name: 'Litecoin', category: 'Top', coingeckoId: 'litecoin', color: '#9aa4b2', seedPrice: 106.2, decimals: 2 },
];

export const MARKET_BY_SYMBOL = new Map(MARKETS.map((m) => [m.symbol, m]));

const rawToken = (process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || '').trim();

export const CONFIG = {
  botToken: rawToken && !rawToken.includes('replace-with') ? rawToken : '',
  port: Number(process.env.PORT || 25375),
  miniAppUrl: (process.env.MINIAPP_URL || 'https://fgsrkeu86r.apps.bot-hosting.cloud').replace(/\/+$/, ''),
  dataFile: path.resolve(process.env.DATA_FILE || './data/paperpulse_state.json'),
  startingBalance: Number(process.env.STARTING_BALANCE || 10000),
  feeRate: 0.0005, // 0.05% taker fee (realistic & clean)
};
