/* PaperPulse — Telegram Paper Trading Mini App */

const tg = window.Telegram?.WebApp || null;
const initData = tg?.initData || '';

function getDemoClientId() {
  const key = 'paperpulse_demo_id';
  let id = '';
  try {
    id = localStorage.getItem(key) || '';
    if (!id) {
      id = `web_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, id);
    }
  } catch {
    id = 'web_guest';
  }
  return id;
}

if (tg) {
  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#0b0e11');
    tg.setBackgroundColor?.('#0b0e11');
  } catch {
    // ignore older WebApp clients
  }
}

const demoClientId = getDemoClientId();

const state = {
  tab: 'markets',
  subtab: 'positions',
  category: 'All',
  search: '',
  selectedSymbol: 'BTCUSDT',
  interval: '15m',
  side: 'BUY',
  orderType: 'MARKET',
  markets: [],
  feedSource: 'SYNC',
  portfolio: null,
  leaderboard: null,
  candles: [],
  chart: null,
  candleSeries: null,
  volumeSeries: null,
  usingFallbackChart: false,
  confirmAction: null,
  previewMode: false,
  submitting: false,
};

function haptic(type = 'light') {
  try {
    if (!tg?.HapticFeedback) return;
    if (type === 'success' || type === 'error' || type === 'warning') {
      tg.HapticFeedback.notificationOccurred(type);
    } else {
      tg.HapticFeedback.impactOccurred(type);
    }
  } catch {
    // noop
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtUsd(value, withSign = false) {
  const num = Number(value || 0);
  const abs = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (num < 0) return `-$${abs}`;
  if (withSign && num > 0) return `+$${abs}`;
  return `$${abs}`;
}

function fmtPrice(value, decimals = 2) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '$—';
  if (num < 0.0001) return `$${num.toFixed(7)}`;
  if (num < 0.01) return `$${num.toFixed(6)}`;
  if (num < 1) return `$${num.toFixed(4)}`;
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: Math.min(2, decimals),
    maximumFractionDigits: Math.min(4, Math.max(2, decimals)),
  })}`;
}

function fmtQty(value) {
  const num = Number(value || 0);
  if (num >= 1000) return num.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (num >= 1) return num.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return num.toFixed(6).replace(/0+$/, '').replace(/\.$/, '') || '0';
}

function fmtVol(value) {
  const num = Number(value || 0);
  if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
  if (num >= 1e6) return `$${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `$${(num / 1e3).toFixed(0)}K`;
  return `$${num.toFixed(0)}`;
}

function fmtTime(ms) {
  const d = new Date(ms);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

let toastTimer = null;
function showToast(msg, kind = 'info') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast ${kind === 'ok' ? 'ok' : kind === 'err' ? 'err' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

async function apiFetch(path, options = {}) {
  const headers = {
    'content-type': 'application/json',
    ...(options.headers || {}),
  };
  if (initData) headers['x-telegram-init-data'] = initData;
  else headers['x-demo-client'] = demoClientId;

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function getMarket(symbol = state.selectedSymbol) {
  return state.markets.find((m) => m.symbol === symbol) || null;
}

function getPosition(symbol = state.selectedSymbol) {
  return state.portfolio?.positions?.find((p) => p.symbol === symbol) || null;
}

function getAvailableSellQty(symbol = state.selectedSymbol) {
  const pos = getPosition(symbol);
  if (!pos) return 0;
  const reserved = (state.portfolio?.orders || [])
    .filter((o) => o.symbol === symbol && o.side === 'SELL')
    .reduce((sum, o) => sum + Number(o.qty || 0), 0);
  return Math.max(0, pos.qty - reserved);
}

function renderSparklineSvg(points, positive) {
  if (!Array.isArray(points) || points.length < 2) return '';
  const w = 68;
  const h = 24;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = w / (points.length - 1);
  const coords = points.map((p, i) => {
    const x = i * step;
    const y = h - 3 - ((p - min) / span) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = positive ? '#0ecb81' : '#f6465d';
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${coords.join(' ')}" />
  </svg>`;
}

function updateHeaderAndSummary() {
  const badge = document.getElementById('feedBadge');
  const feedText = document.getElementById('feedText');
  feedText.textContent = state.feedSource === 'SIM' ? 'SIM FEED' : `${state.feedSource} LIVE`;
  badge.classList.toggle('sim', state.feedSource === 'SIM');

  document.getElementById('chartSourceTag').textContent = state.feedSource;
  document.getElementById('previewBanner').classList.toggle('hidden', !state.previewMode);

  if (!state.portfolio) return;
  const p = state.portfolio;
  document.getElementById('headerEquity').textContent = fmtUsd(p.totalEquity);
  document.getElementById('mktEquity').textContent = fmtUsd(p.totalEquity);

  const mktPnl = document.getElementById('mktPnl');
  const sign = p.totalPnl >= 0 ? '+' : '';
  mktPnl.textContent = `${fmtUsd(p.totalPnl, true)} (${sign}${p.totalPnlPct.toFixed(2)}%)`;
  mktPnl.className = `mono summary-val ${p.totalPnl > 0 ? 'pos' : p.totalPnl < 0 ? 'neg' : 'muted'}`;
}

function renderMarkets() {
  const listEl = document.getElementById('marketList');
  const query = state.search.trim().toLowerCase();
  const filtered = state.markets.filter((m) => {
    if (state.category !== 'All' && m.category !== state.category) return false;
    if (query) {
      return (
        m.base.toLowerCase().includes(query) ||
        m.name.toLowerCase().includes(query) ||
        m.symbol.toLowerCase().includes(query)
      );
    }
    return true;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">No pairs match "${escapeHtml(state.search)}".</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((m) => {
      const pos = m.change24hPct >= 0;
      const sign = pos ? '+' : '';
      return `
        <button type="button" class="market-row" data-symbol="${escapeHtml(m.symbol)}">
          <div class="mkt-left">
            <span class="coin-avatar" style="background:${escapeHtml(m.color)}">${escapeHtml(m.base.slice(0, 1))}</span>
            <div class="mkt-info">
              <div class="mkt-sym">${escapeHtml(m.base)}<span>/USDT</span></div>
              <div class="mkt-name">${escapeHtml(m.name)}</div>
            </div>
          </div>
          <div class="spark-wrap">${renderSparklineSvg(m.sparkline, pos)}</div>
          <div class="mkt-right">
            <span class="mono mkt-price">${fmtPrice(m.price, m.decimals)}</span>
            <span class="mono chg-pill ${pos ? 'pos' : 'neg'}">${sign}${m.change24hPct.toFixed(2)}%</span>
          </div>
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll('.market-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic('light');
      openTradePair(btn.dataset.symbol);
    });
  });
}

function renderPairSheet() {
  const sheetList = document.getElementById('pairSheetList');
  sheetList.innerHTML = state.markets
    .map((m) => {
      const pos = m.change24hPct >= 0;
      const sign = pos ? '+' : '';
      return `
        <button type="button" class="market-row" data-symbol="${escapeHtml(m.symbol)}">
          <div class="mkt-left">
            <span class="coin-avatar" style="background:${escapeHtml(m.color)}">${escapeHtml(m.base.slice(0, 1))}</span>
            <div class="mkt-info">
              <div class="mkt-sym">${escapeHtml(m.base)}<span>/USDT</span></div>
              <div class="mkt-name">${escapeHtml(m.name)}</div>
            </div>
          </div>
          <div class="spark-wrap">${renderSparklineSvg(m.sparkline, pos)}</div>
          <div class="mkt-right">
            <span class="mono mkt-price">${fmtPrice(m.price, m.decimals)}</span>
            <span class="mono chg-pill ${pos ? 'pos' : 'neg'}">${sign}${m.change24hPct.toFixed(2)}%</span>
          </div>
        </button>
      `;
    })
    .join('');

  sheetList.querySelectorAll('.market-row').forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic('light');
      document.getElementById('pairSheet').classList.add('hidden');
      openTradePair(btn.dataset.symbol);
    });
  });
}

function renderTradeHeader() {
  const m = getMarket();
  if (!m) return;
  const badge = document.getElementById('tradeCoinBadge');
  badge.textContent = m.base.slice(0, 1);
  badge.style.background = m.color;
  document.getElementById('tradeSymbol').textContent = `${m.base}/USDT`;
  document.getElementById('tradeCoinName').textContent = `${m.name} · Spot Paper`;
  document.getElementById('tradePrice').textContent = fmtPrice(m.price, m.decimals);

  const chg = document.getElementById('tradeChange');
  const pos = m.change24hPct >= 0;
  chg.textContent = `${pos ? '+' : ''}${m.change24hPct.toFixed(2)}%`;
  chg.className = `mono pair-change ${pos ? 'pos' : 'neg'}`;

  document.getElementById('tradeHigh').textContent = fmtPrice(m.high24h, m.decimals);
  document.getElementById('tradeLow').textContent = fmtPrice(m.low24h, m.decimals);
  document.getElementById('tradeVol').textContent = fmtVol(m.volume24h);
}

function updateOrderFormUi() {
  const m = getMarket();
  if (!m) return;
  const isBuy = state.side === 'BUY';
  const isLimit = state.orderType === 'LIMIT';

  document.getElementById('sideBuyBtn').classList.toggle('active', isBuy);
  document.getElementById('sideSellBtn').classList.toggle('active', !isBuy);
  document.getElementById('typeMarketBtn').classList.toggle('active', !isLimit);
  document.getElementById('typeLimitBtn').classList.toggle('active', isLimit);
  document.getElementById('limitPriceGroup').classList.toggle('hidden', !isLimit);
  document.getElementById('tpslDetails').classList.toggle('hidden', !isBuy);

  const submitBtn = document.getElementById('submitOrderBtn');
  submitBtn.className = `submit-btn ${isBuy ? 'buy' : 'sell'}`;
  submitBtn.textContent = `${isLimit ? 'Limit ' : ''}${isBuy ? 'Buy' : 'Sell'} ${m.base}`;

  const cash = state.portfolio?.cash || 0;
  const availQty = getAvailableSellQty(m.symbol);

  if (isBuy) {
    document.getElementById('amountLabel').textContent = 'Order Amount (USD)';
    document.getElementById('amountUnit').textContent = 'USD';
    document.getElementById('availText').textContent = fmtUsd(cash);
  } else {
    document.getElementById('amountLabel').textContent = `Order Amount (${m.base})`;
    document.getElementById('amountUnit').textContent = m.base;
    document.getElementById('availText').textContent = `${fmtQty(availQty)} ${m.base}`;
  }

  recalcOrderEstimate();
  renderCurrentPairPosition();
}

function recalcOrderEstimate() {
  const m = getMarket();
  if (!m) return;
  const amountVal = Number(document.getElementById('amountInput').value || 0);
  const limitVal = Number(document.getElementById('limitPriceInput').value || 0);
  const refPrice = state.orderType === 'LIMIT' && limitVal > 0 ? limitVal : m.price;
  const feeRate = state.portfolio?.feeRate ?? 0.0005;

  if (state.side === 'BUY') {
    const qty = refPrice > 0 && amountVal > 0 ? amountVal / refPrice : 0;
    const fee = amountVal > 0 ? amountVal * feeRate : 0;
    document.getElementById('estQtyText').textContent = `≈ ${fmtQty(qty)} ${m.base}`;
    document.getElementById('estFeeText').textContent = fmtUsd(fee);
  } else {
    const usd = amountVal > 0 ? amountVal * refPrice : 0;
    const fee = usd * feeRate;
    document.getElementById('estQtyText').textContent = `≈ ${fmtUsd(usd)}`;
    document.getElementById('estFeeText').textContent = fmtUsd(fee);
  }
}

function renderCurrentPairPosition() {
  const card = document.getElementById('pairPositionCard');
  const pos = getPosition(state.selectedSymbol);
  if (!pos) {
    card.classList.add('hidden');
    card.innerHTML = '';
    return;
  }
  const pnlPos = pos.pnl >= 0;
  card.classList.remove('hidden');
  card.innerHTML = `
    <div class="item-head">
      <strong>Your ${escapeHtml(pos.base)} Position</strong>
      <span class="mono ${pnlPos ? 'pos' : 'neg'}">${fmtUsd(pos.pnl, true)} (${pnlPos ? '+' : ''}${pos.pnlPct.toFixed(2)}%)</span>
    </div>
    <div class="item-meta-grid" style="margin-top:8px;">
      <div><span class="micro-label">Holding</span><span class="mono">${fmtQty(pos.qty)}</span></div>
      <div><span class="micro-label">Avg Entry</span><span class="mono">${fmtPrice(pos.avgPrice, pos.decimals)}</span></div>
      <div><span class="micro-label">Value</span><span class="mono">${fmtUsd(pos.marketValue)}</span></div>
    </div>
    <div class="item-actions" style="margin-top:10px;">
      <button type="button" class="btn-sm close" id="quickClosePairBtn">Close Position (${fmtUsd(pos.marketValue)})</button>
    </div>
  `;
  document.getElementById('quickClosePairBtn').addEventListener('click', () => handleClosePosition(pos.symbol));
}

/* CHART (TradingView Lightweight Charts + Canvas fallback) */
function drawFallbackCanvasChart(container, candles, decimals) {
  container.innerHTML = '';
  const canvas = document.createElement('canvas');
  const width = container.clientWidth || 340;
  const height = container.clientHeight || 220;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  if (!candles || candles.length === 0) return;

  const padRight = 56;
  const padTop = 10;
  const padBottom = 20;
  const chartW = width - padRight;
  const chartH = height - padTop - padBottom;

  let min = Infinity;
  let max = -Infinity;
  for (const c of candles) {
    if (c.low < min) min = c.low;
    if (c.high > max) max = c.high;
  }
  const span = max - min || max * 0.01 || 1;
  const yOf = (price) => padTop + ((max - price) / span) * chartH;

  // Grid lines & right labels
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7b8798';
  for (let i = 0; i <= 4; i++) {
    const y = padTop + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(chartW, y);
    ctx.stroke();
    const p = max - (span / 4) * i;
    ctx.fillText(fmtPrice(p, decimals).replace('$', ''), chartW + 5, y + 3);
  }

  // Candles
  const step = chartW / candles.length;
  const bodyW = Math.max(2, step * 0.62);
  candles.forEach((c, i) => {
    const x = i * step + step / 2;
    const up = c.close >= c.open;
    const color = up ? '#0ecb81' : '#f6465d';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.moveTo(x, yOf(c.high));
    ctx.lineTo(x, yOf(c.low));
    ctx.stroke();

    const yOpen = yOf(c.open);
    const yClose = yOf(c.close);
    const top = Math.min(yOpen, yClose);
    const h = Math.max(1.5, Math.abs(yClose - yOpen));
    ctx.fillRect(x - bodyW / 2, top, bodyW, h);
  });
}

function renderChart(candles) {
  const container = document.getElementById('chartContainer');
  if (!container) return;
  const m = getMarket();
  const decimals = m?.decimals ?? 2;

  if (!window.LightweightCharts) {
    state.usingFallbackChart = true;
    drawFallbackCanvasChart(container, candles, decimals);
    return;
  }

  if (!state.chart || state.usingFallbackChart) {
    state.usingFallbackChart = false;
    container.innerHTML = '';
    const width = container.clientWidth || 340;
    const height = container.clientHeight || 220;
    state.chart = window.LightweightCharts.createChart(container, {
      width,
      height,
      layout: {
        background: { color: '#141920' },
        textColor: '#8b98a8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      rightPriceScale: {
        borderColor: '#232c38',
      },
      timeScale: {
        borderColor: '#232c38',
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        mode: window.LightweightCharts.CrosshairMode.Normal,
      },
    });

    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: '#0ecb81',
      downColor: '#f6465d',
      borderVisible: false,
      wickUpColor: '#0ecb81',
      wickDownColor: '#f6465d',
    });

    state.volumeSeries = state.chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    state.volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });
  }

  const precision = decimals >= 6 ? 7 : decimals >= 4 ? 4 : 2;
  const minMove = 10 ** -precision;
  state.candleSeries.applyOptions({
    priceFormat: { type: 'price', precision, minMove },
  });

  state.candleSeries.setData(
    candles.map((c) => ({
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    })),
  );

  state.volumeSeries.setData(
    candles.map((c) => ({
      time: c.time,
      value: c.volume,
      color: c.close >= c.open ? 'rgba(14, 203, 129, 0.28)' : 'rgba(246, 70, 93, 0.28)',
    })),
  );

  state.chart.timeScale().fitContent();
}

async function loadKlines() {
  try {
    const data = await apiFetch(
      `/api/klines?symbol=${encodeURIComponent(state.selectedSymbol)}&interval=${encodeURIComponent(state.interval)}&limit=90`,
    );
    state.candles = data.candles || [];
    if (state.tab === 'trade') {
      renderChart(state.candles);
    }
  } catch (err) {
    console.warn('Klines load failed:', err.message);
  }
}

function renderPortfolio() {
  const p = state.portfolio;
  if (!p) return;

  document.getElementById('pfEquity').textContent = fmtUsd(p.totalEquity);
  const pnlLine = document.getElementById('pfPnlLine');
  const sign = p.totalPnl >= 0 ? '+' : '';
  pnlLine.textContent = `${fmtUsd(p.totalPnl, true)} (${sign}${p.totalPnlPct.toFixed(2)}%) all-time`;
  pnlLine.className = `mono hero-pnl ${p.totalPnl > 0 ? 'pos' : p.totalPnl < 0 ? 'neg' : 'muted'}`;

  const cashPct = p.totalEquity > 0 ? Math.max(0, Math.min(100, (p.cash / p.totalEquity) * 100)) : 100;
  document.getElementById('allocCash').style.width = `${cashPct.toFixed(1)}%`;
  document.getElementById('allocCrypto').style.width = `${(100 - cashPct).toFixed(1)}%`;

  document.getElementById('pfCash').textContent = fmtUsd(p.cash);
  document.getElementById('pfHoldings').textContent = fmtUsd(p.holdingsValue);
  const realEl = document.getElementById('pfRealized');
  realEl.textContent = fmtUsd(p.realizedPnl, true);
  realEl.className = `mono ${p.realizedPnl > 0 ? 'pos' : p.realizedPnl < 0 ? 'neg' : ''}`;
  document.getElementById('pfWinRate').textContent = `${p.winRate.toFixed(1)}% (${p.wins}W/${p.losses}L)`;

  document.getElementById('positionsCount').textContent = String(p.positions.length);
  document.getElementById('ordersCount').textContent = String(p.orders.length);

  // Positions
  const posPanel = document.getElementById('pfPositionsPanel');
  if (p.positions.length === 0) {
    posPanel.innerHTML = `<div class="empty-state">No open positions yet.<br><button type="button" class="ghost-btn" id="emptyGoTradeBtn">Browse Markets</button></div>`;
    document.getElementById('emptyGoTradeBtn')?.addEventListener('click', () => switchTab('markets'));
  } else {
    posPanel.innerHTML = p.positions
      .map((pos) => {
        const up = pos.pnl >= 0;
        const ps = up ? '+' : '';
        const tpsl =
          pos.tp || pos.sl
            ? `<div class="micro-label">TP: ${pos.tp ? fmtPrice(pos.tp, pos.decimals) : '—'} · SL: ${pos.sl ? fmtPrice(pos.sl, pos.decimals) : '—'}</div>`
            : '';
        return `
          <div class="item-card">
            <div class="item-head">
              <div class="mkt-left">
                <span class="coin-avatar" style="background:${escapeHtml(pos.color)}">${escapeHtml(pos.base.slice(0, 1))}</span>
                <div>
                  <strong>${escapeHtml(pos.base)}/USDT</strong>
                  <div class="micro-label">${fmtQty(pos.qty)} ${escapeHtml(pos.base)}</div>
                </div>
              </div>
              <div style="text-align:right;">
                <div class="mono" style="font-weight:700;">${fmtUsd(pos.marketValue)}</div>
                <div class="mono ${up ? 'pos' : 'neg'}" style="font-size:11px;">${fmtUsd(pos.pnl, true)} (${ps}${pos.pnlPct.toFixed(2)}%)</div>
              </div>
            </div>
            <div class="item-meta-grid">
              <div><span class="micro-label">Avg Entry</span><span class="mono">${fmtPrice(pos.avgPrice, pos.decimals)}</span></div>
              <div><span class="micro-label">Live Price</span><span class="mono">${fmtPrice(pos.currentPrice, pos.decimals)}</span></div>
              <div><span class="micro-label">Cost Basis</span><span class="mono">${fmtUsd(pos.costBasis)}</span></div>
            </div>
            ${tpsl}
            <div class="item-actions">
              <button type="button" class="btn-sm" data-trade-sym="${escapeHtml(pos.symbol)}">Trade</button>
              <button type="button" class="btn-sm close" data-close-sym="${escapeHtml(pos.symbol)}">Close</button>
            </div>
          </div>
        `;
      })
      .join('');
    posPanel.querySelectorAll('[data-trade-sym]').forEach((b) =>
      b.addEventListener('click', () => openTradePair(b.dataset.tradeSym)),
    );
    posPanel.querySelectorAll('[data-close-sym]').forEach((b) =>
      b.addEventListener('click', () => handleClosePosition(b.dataset.closeSym)),
    );
  }

  // Open Orders
  const ordPanel = document.getElementById('pfOrdersPanel');
  if (p.orders.length === 0) {
    ordPanel.innerHTML = `<div class="empty-state">No pending limit orders.</div>`;
  } else {
    ordPanel.innerHTML = p.orders
      .map((o) => {
        const m = getMarket(o.symbol);
        const dec = m?.decimals ?? 2;
        return `
          <div class="item-card">
            <div class="item-head">
              <div>
                <span class="chg-pill ${o.side === 'BUY' ? 'pos' : 'neg'}">${o.side} LIMIT</span>
                <strong style="margin-left:6px;">${escapeHtml(o.base)}/USDT</strong>
              </div>
              <button type="button" class="ghost-btn" data-cancel-id="${escapeHtml(o.id)}">Cancel</button>
            </div>
            <div class="item-meta-grid">
              <div><span class="micro-label">Target</span><span class="mono">${fmtPrice(o.limitPrice, dec)}</span></div>
              <div><span class="micro-label">Qty</span><span class="mono">${fmtQty(o.qty)}</span></div>
              <div><span class="micro-label">Live</span><span class="mono">${m ? fmtPrice(m.price, dec) : '—'}</span></div>
            </div>
          </div>
        `;
      })
      .join('');
    ordPanel.querySelectorAll('[data-cancel-id]').forEach((b) =>
      b.addEventListener('click', () => handleCancelOrder(b.dataset.cancelId)),
    );
  }

  // History
  const histPanel = document.getElementById('pfHistoryPanel');
  if (p.history.length === 0) {
    histPanel.innerHTML = `<div class="empty-state">No trades executed yet.</div>`;
  } else {
    histPanel.innerHTML = p.history
      .map((t) => {
        const m = getMarket(t.symbol);
        const dec = m?.decimals ?? 2;
        const pnlBadge =
          t.pnl !== null && t.pnl !== undefined
            ? `<span class="mono ${t.pnl >= 0 ? 'pos' : 'neg'}" style="font-size:11px;">PnL ${fmtUsd(t.pnl, true)}</span>`
            : `<span class="micro-label">${escapeHtml(t.reason)}</span>`;
        return `
          <div class="item-card">
            <div class="item-head">
              <div>
                <span class="chg-pill ${t.side === 'BUY' ? 'pos' : 'neg'}">${t.side}</span>
                <strong style="margin-left:6px;">${escapeHtml(t.base)}</strong>
                <span class="micro-label" style="margin-left:6px;">${fmtTime(t.at)}</span>
              </div>
              ${pnlBadge}
            </div>
            <div class="item-meta-grid">
              <div><span class="micro-label">Qty</span><span class="mono">${fmtQty(t.qty)}</span></div>
              <div><span class="micro-label">Price</span><span class="mono">${fmtPrice(t.price, dec)}</span></div>
              <div><span class="micro-label">Total</span><span class="mono">${fmtUsd(t.notional)}</span></div>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

function renderLeaderboard() {
  const board = state.leaderboard;
  const list = document.getElementById('leaderboardList');
  const myCard = document.getElementById('myRankCard');
  if (!board) return;

  if (board.me) {
    const up = board.me.totalPnlPct >= 0;
    myCard.classList.remove('hidden');
    myCard.innerHTML = `
      <div>
        <div class="micro-label">Your Rank</div>
        <strong>#${board.me.rank} · ${escapeHtml(board.me.name)}</strong>
      </div>
      <div style="text-align:right;">
        <div class="mono" style="font-weight:700;">${fmtUsd(board.me.totalEquity)}</div>
        <div class="mono ${up ? 'pos' : 'neg'}" style="font-size:11px;">${up ? '+' : ''}${board.me.totalPnlPct.toFixed(2)}%</div>
      </div>
    `;
  } else {
    myCard.classList.add('hidden');
  }

  if (!board.leaders || board.leaders.length === 0) {
    list.innerHTML = `<div class="empty-state">No traders on the board yet.</div>`;
    return;
  }

  list.innerHTML = board.leaders
    .map((r) => {
      const topClass = r.rank === 1 ? 'top1' : r.rank === 2 ? 'top2' : r.rank === 3 ? 'top3' : '';
      const isMe = board.me && r.id === board.me.id;
      const up = r.totalPnlPct >= 0;
      return `
        <div class="rank-row ${isMe ? 'me' : ''}">
          <div class="rank-num ${topClass}">${r.rank}</div>
          <div class="rank-info">
            <div class="rank-name">${escapeHtml(r.name)} ${isMe ? '<span class="micro-label pos">(You)</span>' : ''}</div>
            <div class="rank-meta">${r.tradesCount} trades · ${r.winRate.toFixed(0)}% win rate</div>
          </div>
          <div class="rank-right">
            <div class="mono" style="font-weight:700;">${fmtUsd(r.totalEquity)}</div>
            <div class="mono ${up ? 'pos' : 'neg'}" style="font-size:11px;">${up ? '+' : ''}${r.totalPnlPct.toFixed(2)}%</div>
          </div>
        </div>
      `;
    })
    .join('');
}

async function refreshAll() {
  try {
    const [mktRes, pfRes] = await Promise.all([apiFetch('/api/markets'), apiFetch('/api/portfolio')]);
    state.markets = mktRes.markets || [];
    state.feedSource = mktRes.status?.source || 'SIM';
    state.portfolio = pfRes.portfolio;
    state.previewMode = Boolean(pfRes.preview);

    updateHeaderAndSummary();
    renderMarkets();
    renderTradeHeader();
    updateOrderFormUi();
    renderPortfolio();
  } catch (err) {
    console.warn('Refresh error:', err.message);
  }
}

async function refreshLeaderboard() {
  try {
    state.leaderboard = await apiFetch('/api/leaderboard');
    renderLeaderboard();
  } catch (err) {
    showToast(err.message, 'err');
  }
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));

  if (tab === 'trade') {
    renderTradeHeader();
    updateOrderFormUi();
    loadKlines();
    setTimeout(() => {
      if (state.chart) {
        const container = document.getElementById('chartContainer');
        state.chart.resize(container.clientWidth || 340, container.clientHeight || 220);
        state.chart.timeScale().fitContent();
      }
    }, 50);
  } else if (tab === 'portfolio') {
    renderPortfolio();
  } else if (tab === 'ranks') {
    refreshLeaderboard();
  }
}

function openTradePair(symbol) {
  state.selectedSymbol = symbol;
  document.getElementById('amountInput').value = '';
  document.getElementById('limitPriceInput').value = '';
  document.getElementById('tpInput').value = '';
  document.getElementById('slInput').value = '';
  switchTab('trade');
}

async function handleSubmitOrder() {
  if (state.submitting) return;
  const m = getMarket();
  if (!m) return;

  const amountVal = Number(document.getElementById('amountInput').value || 0);
  if (!amountVal || amountVal <= 0) {
    haptic('warning');
    showToast('Enter a valid amount first.', 'err');
    return;
  }

  const payload = {
    symbol: m.symbol,
    side: state.side,
    type: state.orderType,
  };

  if (state.side === 'BUY') payload.usdAmount = amountVal;
  else payload.qty = amountVal;

  if (state.orderType === 'LIMIT') {
    const lp = Number(document.getElementById('limitPriceInput').value || 0);
    if (!lp || lp <= 0) {
      haptic('warning');
      showToast('Enter a valid limit price.', 'err');
      return;
    }
    payload.limitPrice = lp;
  }

  if (state.side === 'BUY') {
    const tp = document.getElementById('tpInput').value;
    const sl = document.getElementById('slInput').value;
    if (tp) payload.tp = Number(tp);
    if (sl) payload.sl = Number(sl);
  }

  const btn = document.getElementById('submitOrderBtn');
  state.submitting = true;
  btn.disabled = true;
  try {
    const res = await apiFetch('/api/order', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    state.portfolio = res.portfolio;
    document.getElementById('amountInput').value = '';
    updateHeaderAndSummary();
    updateOrderFormUi();
    renderPortfolio();
    haptic('success');

    if (res.filled) {
      const t = res.trade;
      const pnlPart = t.pnl !== null && t.pnl !== undefined ? ` · PnL ${fmtUsd(t.pnl, true)}` : '';
      showToast(`${t.side} ${fmtQty(t.qty)} ${t.base} @ ${fmtPrice(t.price, m.decimals)}${pnlPart}`, 'ok');
    } else {
      showToast(`Limit ${res.order.side} placed @ ${fmtPrice(res.order.limitPrice, m.decimals)}`, 'ok');
    }
  } catch (err) {
    haptic('error');
    showToast(err.message, 'err');
  } finally {
    state.submitting = false;
    btn.disabled = false;
  }
}

async function handleClosePosition(symbol) {
  try {
    const res = await apiFetch('/api/position/close', {
      method: 'POST',
      body: JSON.stringify({ symbol }),
    });
    state.portfolio = res.portfolio;
    updateHeaderAndSummary();
    updateOrderFormUi();
    renderPortfolio();
    haptic('success');
    showToast(`Closed ${res.trade.base} · PnL ${fmtUsd(res.trade.pnl, true)}`, 'ok');
  } catch (err) {
    haptic('error');
    showToast(err.message, 'err');
  }
}

async function handleCancelOrder(orderId) {
  try {
    const res = await apiFetch(`/api/order/${encodeURIComponent(orderId)}`, { method: 'DELETE' });
    state.portfolio = res.portfolio;
    updateHeaderAndSummary();
    updateOrderFormUi();
    renderPortfolio();
    haptic('light');
    showToast('Limit order cancelled.', 'ok');
  } catch (err) {
    haptic('error');
    showToast(err.message, 'err');
  }
}

function openConfirm({ title, desc, okLabel, onConfirm }) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmDesc').textContent = desc;
  document.getElementById('confirmOkBtn').textContent = okLabel;
  state.confirmAction = onConfirm;
  document.getElementById('confirmModal').classList.remove('hidden');
}

function wireEvents() {
  document.querySelectorAll('.nav-btn').forEach((btn) =>
    btn.addEventListener('click', () => {
      haptic('light');
      switchTab(btn.dataset.tab);
    }),
  );

  document.getElementById('headerEquityBtn').addEventListener('click', () => switchTab('portfolio'));

  document.getElementById('marketSearch').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderMarkets();
  });

  document.querySelectorAll('#categoryChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      haptic('light');
      state.category = chip.dataset.cat;
      document.querySelectorAll('#categoryChips .chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderMarkets();
    });
  });

  document.getElementById('pairPickerBtn').addEventListener('click', () => {
    renderPairSheet();
    document.getElementById('pairSheet').classList.remove('hidden');
  });

  document.getElementById('closePairSheetBtn').addEventListener('click', () => {
    document.getElementById('pairSheet').classList.add('hidden');
  });

  document.getElementById('pairSheet').addEventListener('click', (e) => {
    if (e.target.id === 'pairSheet') e.target.classList.add('hidden');
  });

  document.querySelectorAll('#tfRow .tf-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic('light');
      state.interval = btn.dataset.tf;
      document.querySelectorAll('#tfRow .tf-btn').forEach((b) => b.classList.toggle('active', b === btn));
      loadKlines();
    });
  });

  document.getElementById('sideBuyBtn').addEventListener('click', () => {
    haptic('light');
    state.side = 'BUY';
    document.getElementById('amountInput').value = '';
    updateOrderFormUi();
  });

  document.getElementById('sideSellBtn').addEventListener('click', () => {
    haptic('light');
    state.side = 'SELL';
    document.getElementById('amountInput').value = '';
    updateOrderFormUi();
  });

  document.getElementById('typeMarketBtn').addEventListener('click', () => {
    state.orderType = 'MARKET';
    updateOrderFormUi();
  });

  document.getElementById('typeLimitBtn').addEventListener('click', () => {
    state.orderType = 'LIMIT';
    const m = getMarket();
    if (m && !document.getElementById('limitPriceInput').value) {
      document.getElementById('limitPriceInput').value = m.price;
    }
    updateOrderFormUi();
  });

  document.getElementById('useLastPriceBtn').addEventListener('click', () => {
    const m = getMarket();
    if (m) {
      document.getElementById('limitPriceInput').value = m.price;
      recalcOrderEstimate();
    }
  });

  document.getElementById('amountInput').addEventListener('input', recalcOrderEstimate);
  document.getElementById('limitPriceInput').addEventListener('input', recalcOrderEstimate);

  document.querySelectorAll('.pct-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      haptic('light');
      const pct = Number(btn.dataset.pct);
      const input = document.getElementById('amountInput');
      if (state.side === 'BUY') {
        const cash = state.portfolio?.cash || 0;
        const val = pct >= 1 ? Math.floor(cash * 100) / 100 : Math.floor(cash * pct * 100) / 100;
        input.value = val > 0 ? String(val) : '';
      } else {
        const avail = getAvailableSellQty();
        const val = avail * pct;
        input.value = val > 0 ? String(Number(val.toFixed(8))) : '';
      }
      recalcOrderEstimate();
    });
  });

  document.getElementById('submitOrderBtn').addEventListener('click', handleSubmitOrder);

  document.querySelectorAll('.subtab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      haptic('light');
      const target = tabBtn.dataset.subtab;
      state.subtab = target;
      document.querySelectorAll('.subtab').forEach((b) => b.classList.toggle('active', b === tabBtn));
      document.getElementById('pfPositionsPanel').classList.toggle('active', target === 'positions');
      document.getElementById('pfOrdersPanel').classList.toggle('active', target === 'orders');
      document.getElementById('pfHistoryPanel').classList.toggle('active', target === 'history');
    });
  });

  document.getElementById('resetAccountBtn').addEventListener('click', () => {
    openConfirm({
      title: 'Reset Paper Account?',
      desc: 'This clears all open positions, pending orders, and trade history, restoring your balance to $10,000.00 virtual cash.',
      okLabel: 'Reset to $10k',
      onConfirm: async () => {
        try {
          const res = await apiFetch('/api/reset', { method: 'POST' });
          state.portfolio = res.portfolio;
          updateHeaderAndSummary();
          updateOrderFormUi();
          renderPortfolio();
          haptic('success');
          showToast('Account reset to $10,000.00!', 'ok');
        } catch (err) {
          showToast(err.message, 'err');
        }
      },
    });
  });

  document.getElementById('refreshRanksBtn').addEventListener('click', () => {
    haptic('light');
    refreshLeaderboard();
  });

  document.getElementById('confirmCancelBtn').addEventListener('click', () => {
    document.getElementById('confirmModal').classList.add('hidden');
    state.confirmAction = null;
  });

  document.getElementById('confirmOkBtn').addEventListener('click', async () => {
    const fn = state.confirmAction;
    document.getElementById('confirmModal').classList.add('hidden');
    state.confirmAction = null;
    if (fn) await fn();
  });

  window.addEventListener('resize', () => {
    if (state.tab === 'trade' && state.candles.length > 0) {
      const container = document.getElementById('chartContainer');
      if (state.chart && !state.usingFallbackChart) {
        state.chart.resize(container.clientWidth || 340, container.clientHeight || 220);
      } else {
        renderChart(state.candles);
      }
    }
  });
}

async function boot() {
  wireEvents();
  await refreshAll();
  await loadKlines();

  setInterval(refreshAll, 4000);
  setInterval(() => {
    if (state.tab === 'trade') loadKlines();
    if (state.tab === 'ranks') refreshLeaderboard();
  }, 15000);
}

boot();
