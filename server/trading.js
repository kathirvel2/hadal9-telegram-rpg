import { CONFIG, MARKET_BY_SYMBOL } from './config.js';

export class TradeError extends Error {
  constructor(message, code = 'TRADE_ERROR') {
    super(message);
    this.code = code;
  }
}

const EPS = 1e-10;

function roundQty(qty) {
  return Math.round(qty * 1e8) / 1e8;
}

function roundUsd(amount) {
  return Math.round(amount * 100) / 100;
}

export class TradingService {
  constructor(store, market, notifier = null) {
    this.store = store;
    this.market = market;
    this.notifier = notifier;
  }

  setNotifier(fn) {
    this.notifier = fn;
  }

  getPortfolio(identity) {
    const user = this.store.getOrCreateUser(identity);
    return this.buildPortfolioView(user);
  }

  _recordEquitySnapshot(user, totalEquity) {
    if (!Array.isArray(user.equityCurve)) user.equityCurve = [];
    const now = Date.now();
    const last = user.equityCurve[user.equityCurve.length - 1];
    if (!last || now - last.at > 60000 || Math.abs(last.equity - totalEquity) > 0.5) {
      user.equityCurve.push({ at: now, equity: roundUsd(totalEquity) });
      if (user.equityCurve.length > 60) {
        user.equityCurve.splice(0, user.equityCurve.length - 60);
      }
    }
  }

  buildPortfolioView(user) {
    let holdingsValue = 0;
    let unrealizedPnl = 0;
    const positions = [];
    const byAssetClass = {};

    for (const pos of Object.values(user.positions || {})) {
      if (!pos || pos.qty <= EPS) continue;
      const ticker = this.market.getTicker(pos.symbol);
      const currentPrice = ticker ? ticker.price : pos.avgPrice;
      const marketValue = pos.qty * currentPrice;
      const costBasis = pos.qty * pos.avgPrice;
      const pnl = marketValue - costBasis;
      const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
      const assetClass = ticker?.assetClass || 'Crypto';

      holdingsValue += marketValue;
      unrealizedPnl += pnl;
      byAssetClass[assetClass] = roundUsd((byAssetClass[assetClass] || 0) + marketValue);

      positions.push({
        symbol: pos.symbol,
        base: ticker?.base || pos.symbol.replace('USDT', ''),
        name: ticker?.name || pos.symbol,
        assetClass,
        badge: ticker?.badge || assetClass.toUpperCase(),
        color: ticker?.color || '#0ecb81',
        decimals: ticker?.decimals ?? 2,
        qty: roundQty(pos.qty),
        avgPrice: pos.avgPrice,
        currentPrice,
        costBasis: roundUsd(costBasis),
        marketValue: roundUsd(marketValue),
        pnl: roundUsd(pnl),
        pnlPct: Number(pnlPct.toFixed(2)),
        tp: pos.tp ?? null,
        sl: pos.sl ?? null,
        openedAt: pos.openedAt,
      });
    }

    positions.sort((a, b) => b.marketValue - a.marketValue);

    const cash = roundUsd(user.cash);
    const totalEquity = roundUsd(cash + holdingsValue);
    const startingBalance = Number(user.startingBalance || CONFIG.startingBalance);
    const totalPnl = roundUsd(totalEquity - startingBalance);
    const totalPnlPct = startingBalance > 0 ? Number(((totalPnl / startingBalance) * 100).toFixed(2)) : 0;
    const closedCount = Number(user.wins || 0) + Number(user.losses || 0);
    const winRate = closedCount > 0 ? Number(((user.wins / closedCount) * 100).toFixed(1)) : 0;

    return {
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        isTelegram: Boolean(user.telegramId),
      },
      cash,
      holdingsValue: roundUsd(holdingsValue),
      totalEquity,
      startingBalance,
      totalPnl,
      totalPnlPct,
      unrealizedPnl: roundUsd(unrealizedPnl),
      realizedPnl: roundUsd(user.realizedPnl || 0),
      totalFees: roundUsd(user.totalFees || 0),
      wins: Number(user.wins || 0),
      losses: Number(user.losses || 0),
      winRate,
      tradesCount: Number(user.tradesCount || 0),
      resets: Number(user.resets || 0),
      feeRate: CONFIG.feeRate,
      byAssetClass,
      equityCurve: (user.equityCurve || []).slice(-60),
      positions,
      orders: (user.orders || []).slice().reverse(),
      history: (user.history || []).slice(0, 60),
    };
  }

  _estimateEquity(user) {
    let holdings = 0;
    for (const pos of Object.values(user.positions || {})) {
      if (!pos || pos.qty <= EPS) continue;
      const p = this.market.getPrice(pos.symbol) || pos.avgPrice;
      holdings += pos.qty * p;
    }
    return user.cash + holdings;
  }

  placeOrder(identity, payload) {
    const user = this.store.getOrCreateUser(identity);
    const symbol = String(payload?.symbol || '').toUpperCase();
    const meta = MARKET_BY_SYMBOL.get(symbol);
    if (!meta) throw new TradeError('Unsupported trading pair.', 'INVALID_SYMBOL');

    const side = String(payload?.side || '').toUpperCase();
    if (side !== 'BUY' && side !== 'SELL') {
      throw new TradeError('Order side must be BUY or SELL.', 'INVALID_SIDE');
    }

    const type = String(payload?.type || 'MARKET').toUpperCase();
    if (type !== 'MARKET' && type !== 'LIMIT') {
      throw new TradeError('Order type must be MARKET or LIMIT.', 'INVALID_TYPE');
    }

    const livePrice = this.market.getPrice(symbol);
    if (!livePrice || livePrice <= 0) {
      throw new TradeError('Market price unavailable right now.', 'PRICE_UNAVAILABLE');
    }

    const tp = payload?.tp != null && payload.tp !== '' ? Number(payload.tp) : null;
    const sl = payload?.sl != null && payload.sl !== '' ? Number(payload.sl) : null;
    if (tp !== null && (!Number.isFinite(tp) || tp <= 0)) throw new TradeError('Invalid Take Profit price.', 'INVALID_TP');
    if (sl !== null && (!Number.isFinite(sl) || sl <= 0)) throw new TradeError('Invalid Stop Loss price.', 'INVALID_SL');

    const tag = String(payload?.tag || '').trim().slice(0, 20);
    const rawUsd = payload?.usdAmount != null && payload.usdAmount !== '' ? Number(payload.usdAmount) : null;
    const rawQty = payload?.qty != null && payload.qty !== '' ? Number(payload.qty) : null;

    if (type === 'LIMIT') {
      const limitPrice = Number(payload?.limitPrice);
      if (!Number.isFinite(limitPrice) || limitPrice <= 0) {
        throw new TradeError('Enter a valid positive limit price.', 'INVALID_LIMIT_PRICE');
      }

      let qty = rawQty;
      if (qty === null && rawUsd !== null && Number.isFinite(rawUsd) && rawUsd > 0) {
        qty = rawUsd / limitPrice;
      }
      if (!qty || !Number.isFinite(qty) || qty <= 0) {
        throw new TradeError('Enter a valid order amount.', 'INVALID_AMOUNT');
      }
      qty = roundQty(qty);
      const notional = qty * limitPrice;
      if (notional < 1) throw new TradeError('Minimum order value is $1.00.', 'MIN_ORDER');

      if (side === 'BUY') {
        const fee = notional * CONFIG.feeRate;
        const required = notional + fee;
        if (required > user.cash + EPS) {
          throw new TradeError(`Insufficient cash. Need $${roundUsd(required).toFixed(2)}.`, 'INSUFFICIENT_FUNDS');
        }
        if (livePrice <= limitPrice) {
          const trade = this._executeFill(user, symbol, 'BUY', qty, livePrice, tp, sl, 'LIMIT_INSTANT', 0, tag);
          this._recordEquitySnapshot(user, this._estimateEquity(user));
          this.store.scheduleSave();
          return { filled: true, trade, portfolio: this.buildPortfolioView(user) };
        }
        user.cash = Math.max(0, user.cash - required);
        const order = {
          id: this.store.nextOrderId(),
          symbol,
          base: meta.base,
          assetClass: meta.assetClass,
          side: 'BUY',
          type: 'LIMIT',
          qty,
          limitPrice,
          reservedUsd: roundUsd(required),
          tp,
          sl,
          tag,
          createdAt: Date.now(),
        };
        user.orders.push(order);
        user.updatedAt = Date.now();
        this.store.scheduleSave();
        return { filled: false, order, portfolio: this.buildPortfolioView(user) };
      } else {
        const pos = user.positions[symbol];
        const reservedQty = user.orders
          .filter((o) => o.symbol === symbol && o.side === 'SELL')
          .reduce((sum, o) => sum + o.qty, 0);
        const available = (pos?.qty || 0) - reservedQty;
        if (qty > available + EPS) {
          throw new TradeError(`Insufficient ${meta.base}. Available: ${roundQty(Math.max(0, available))}.`, 'INSUFFICIENT_ASSET');
        }
        qty = Math.min(qty, available);
        if (livePrice >= limitPrice) {
          const trade = this._executeFill(user, symbol, 'SELL', qty, livePrice, null, null, 'LIMIT_INSTANT', 0, tag);
          this._recordEquitySnapshot(user, this._estimateEquity(user));
          this.store.scheduleSave();
          return { filled: true, trade, portfolio: this.buildPortfolioView(user) };
        }
        const order = {
          id: this.store.nextOrderId(),
          symbol,
          base: meta.base,
          assetClass: meta.assetClass,
          side: 'SELL',
          type: 'LIMIT',
          qty: roundQty(qty),
          limitPrice,
          reservedUsd: 0,
          tp: null,
          sl: null,
          tag,
          createdAt: Date.now(),
        };
        user.orders.push(order);
        user.updatedAt = Date.now();
        this.store.scheduleSave();
        return { filled: false, order, portfolio: this.buildPortfolioView(user) };
      }
    }

    // MARKET order
    let qty = rawQty;
    if (qty === null && rawUsd !== null && Number.isFinite(rawUsd) && rawUsd > 0) {
      if (side === 'BUY') {
        const netUsd = Math.min(rawUsd, user.cash) / (1 + CONFIG.feeRate);
        qty = rawUsd >= user.cash - 0.01 ? netUsd / livePrice : rawUsd / livePrice;
      } else {
        qty = rawUsd / livePrice;
      }
    }
    if (!qty || !Number.isFinite(qty) || qty <= 0) {
      throw new TradeError('Enter a valid trade amount.', 'INVALID_AMOUNT');
    }
    qty = roundQty(qty);
    if (qty * livePrice < 1) {
      throw new TradeError('Minimum order value is $1.00.', 'MIN_ORDER');
    }

    const trade = this._executeFill(user, symbol, side, qty, livePrice, tp, sl, 'MARKET', 0, tag);
    this._recordEquitySnapshot(user, this._estimateEquity(user));
    this.store.scheduleSave();
    return { filled: true, trade, portfolio: this.buildPortfolioView(user) };
  }

  _executeFill(user, symbol, side, qty, price, tp = null, sl = null, reason = 'MARKET', reservedAlready = 0, tag = '') {
    const meta = MARKET_BY_SYMBOL.get(symbol);
    let safeQty = roundQty(qty);
    let notional = safeQty * price;
    let fee = notional * CONFIG.feeRate;
    let pnl = null;

    if (side === 'BUY') {
      if (reservedAlready > 0) {
        const actualCost = notional + fee;
        const refund = reservedAlready - actualCost;
        if (refund > 0) user.cash += refund;
        else if (refund < 0) {
          if (user.cash + EPS < Math.abs(refund)) {
            throw new TradeError('Insufficient cash to complete limit buy.', 'INSUFFICIENT_FUNDS');
          }
          user.cash += refund;
        }
      } else {
        const required = notional + fee;
        if (required > user.cash + EPS) {
          throw new TradeError(`Insufficient cash. Need $${roundUsd(required).toFixed(2)}, have $${roundUsd(user.cash).toFixed(2)}.`, 'INSUFFICIENT_FUNDS');
        }
        user.cash = Math.max(0, user.cash - required);
      }

      const existing = user.positions[symbol];
      if (existing && existing.qty > EPS) {
        const totalQty = existing.qty + safeQty;
        const newAvg = (existing.qty * existing.avgPrice + safeQty * price) / totalQty;
        existing.qty = roundQty(totalQty);
        existing.avgPrice = newAvg;
        if (tp !== null) existing.tp = tp;
        if (sl !== null) existing.sl = sl;
      } else {
        user.positions[symbol] = {
          symbol,
          qty: safeQty,
          avgPrice: price,
          tp: tp ?? null,
          sl: sl ?? null,
          openedAt: Date.now(),
        };
      }
    } else {
      const pos = user.positions[symbol];
      if (!pos || pos.qty <= EPS) {
        throw new TradeError(`You don't hold any ${meta?.base || symbol} to sell.`, 'NO_POSITION');
      }
      if (safeQty > pos.qty + EPS) {
        throw new TradeError(`Insufficient ${meta?.base || symbol}. You own ${roundQty(pos.qty)}.`, 'INSUFFICIENT_ASSET');
      }
      safeQty = Math.min(safeQty, pos.qty);
      notional = safeQty * price;
      fee = notional * CONFIG.feeRate;

      const proceeds = Math.max(0, notional - fee);
      const costBasis = safeQty * pos.avgPrice;
      pnl = roundUsd(proceeds - costBasis);

      user.cash += proceeds;
      user.realizedPnl = (user.realizedPnl || 0) + pnl;
      if (pnl >= 0) user.wins = (user.wins || 0) + 1;
      else user.losses = (user.losses || 0) + 1;

      const remaining = roundQty(pos.qty - safeQty);
      if (remaining * price < 0.01 || remaining <= EPS) {
        delete user.positions[symbol];
      } else {
        pos.qty = remaining;
      }
    }

    user.totalFees = (user.totalFees || 0) + fee;
    user.tradesCount = (user.tradesCount || 0) + 1;
    user.updatedAt = Date.now();

    const trade = {
      id: this.store.nextTradeId(),
      symbol,
      base: meta?.base || symbol.replace('USDT', ''),
      assetClass: meta?.assetClass || 'Crypto',
      side,
      reason,
      tag: tag || '',
      qty: safeQty,
      price,
      notional: roundUsd(notional),
      fee: roundUsd(fee),
      pnl,
      at: Date.now(),
    };

    user.history.unshift(trade);
    if (user.history.length > 120) user.history.length = 120;
    return trade;
  }

  closePosition(identity, symbol) {
    const user = this.store.getOrCreateUser(identity);
    const sym = String(symbol || '').toUpperCase();
    const pos = user.positions[sym];
    if (!pos || pos.qty <= EPS) {
      throw new TradeError('No open position for that asset.', 'NO_POSITION');
    }
    const price = this.market.getPrice(sym);
    if (!price) throw new TradeError('Market price unavailable.', 'PRICE_UNAVAILABLE');

    user.orders = user.orders.filter((o) => !(o.symbol === sym && o.side === 'SELL'));
    const trade = this._executeFill(user, sym, 'SELL', pos.qty, price, null, null, 'CLOSE_ALL');
    this._recordEquitySnapshot(user, this._estimateEquity(user));
    this.store.scheduleSave();
    return { trade, portfolio: this.buildPortfolioView(user) };
  }

  updateProtection(identity, symbol, { tp, sl }) {
    const user = this.store.getOrCreateUser(identity);
    const sym = String(symbol || '').toUpperCase();
    const pos = user.positions[sym];
    if (!pos || pos.qty <= EPS) {
      throw new TradeError('No open position for that asset.', 'NO_POSITION');
    }
    const cleanTp = tp === null || tp === '' || tp === undefined ? null : Number(tp);
    const cleanSl = sl === null || sl === '' || sl === undefined ? null : Number(sl);
    if (cleanTp !== null && (!Number.isFinite(cleanTp) || cleanTp <= 0)) {
      throw new TradeError('Invalid Take Profit price.', 'INVALID_TP');
    }
    if (cleanSl !== null && (!Number.isFinite(cleanSl) || cleanSl <= 0)) {
      throw new TradeError('Invalid Stop Loss price.', 'INVALID_SL');
    }
    pos.tp = cleanTp;
    pos.sl = cleanSl;
    user.updatedAt = Date.now();
    this.store.scheduleSave();
    return { portfolio: this.buildPortfolioView(user) };
  }

  cancelOrder(identity, orderId) {
    const user = this.store.getOrCreateUser(identity);
    const idx = user.orders.findIndex((o) => o.id === orderId);
    if (idx === -1) throw new TradeError('Order not found.', 'ORDER_NOT_FOUND');
    const [order] = user.orders.splice(idx, 1);
    if (order.side === 'BUY' && order.reservedUsd > 0) {
      user.cash += order.reservedUsd;
    }
    user.updatedAt = Date.now();
    this.store.scheduleSave();
    return { cancelled: order, portfolio: this.buildPortfolioView(user) };
  }

  resetAccount(identity) {
    const fresh = this.store.resetUser(identity);
    return this.buildPortfolioView(fresh);
  }

  getLeaderboard(callerId = null, limit = 30) {
    const rows = this.store.getAllUsers().map((user) => {
      const view = this.buildPortfolioView(user);
      return {
        id: user.id,
        name: user.name,
        username: user.username,
        isTelegram: Boolean(user.telegramId),
        totalEquity: view.totalEquity,
        totalPnl: view.totalPnl,
        totalPnlPct: view.totalPnlPct,
        winRate: view.winRate,
        tradesCount: view.tradesCount,
      };
    });

    rows.sort((a, b) => b.totalEquity - a.totalEquity || b.tradesCount - a.tradesCount);
    const ranked = rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
    const me = callerId ? ranked.find((r) => r.id === callerId) || null : null;
    return {
      totalTraders: ranked.length,
      leaders: ranked.slice(0, limit),
      me,
    };
  }

  async processTriggers() {
    const notifications = [];
    let changed = false;

    for (const user of this.store.getAllUsers()) {
      const remainingOrders = [];
      for (const order of user.orders || []) {
        const price = this.market.getPrice(order.symbol);
        if (!price) {
          remainingOrders.push(order);
          continue;
        }
        const hit =
          (order.side === 'BUY' && price <= order.limitPrice) ||
          (order.side === 'SELL' && price >= order.limitPrice);
        if (!hit) {
          remainingOrders.push(order);
          continue;
        }
        try {
          const trade = this._executeFill(
            user,
            order.symbol,
            order.side,
            order.qty,
            price,
            order.tp,
            order.sl,
            'LIMIT_FILLED',
            order.side === 'BUY' ? order.reservedUsd : 0,
            order.tag || '',
          );
          this._recordEquitySnapshot(user, this._estimateEquity(user));
          changed = true;
          if (user.telegramId) {
            notifications.push({
              telegramId: user.telegramId,
              trade,
              text: `Limit ${trade.side} Filled: <b>${trade.qty} ${trade.base}</b> @ <b>$${trade.price}</b>${trade.pnl !== null ? ` · PnL ${trade.pnl >= 0 ? '+' : ''}$${trade.pnl.toFixed(2)}` : ''}`,
            });
          }
        } catch {
          if (order.side === 'BUY' && order.reservedUsd > 0) user.cash += order.reservedUsd;
          changed = true;
        }
      }
      user.orders = remainingOrders;

      for (const pos of Object.values({ ...(user.positions || {}) })) {
        const price = this.market.getPrice(pos.symbol);
        if (!price) continue;
        let reason = null;
        if (pos.tp && price >= pos.tp) reason = 'TAKE_PROFIT';
        else if (pos.sl && price <= pos.sl) reason = 'STOP_LOSS';
        if (!reason) continue;

        try {
          user.orders = (user.orders || []).filter((o) => !(o.symbol === pos.symbol && o.side === 'SELL'));
          const trade = this._executeFill(user, pos.symbol, 'SELL', pos.qty, price, null, null, reason);
          this._recordEquitySnapshot(user, this._estimateEquity(user));
          changed = true;
          if (user.telegramId) {
            const label = reason === 'TAKE_PROFIT' ? 'Take Profit Hit' : 'Stop Loss Hit';
            const sign = (trade.pnl || 0) >= 0 ? '+' : '';
            notifications.push({
              telegramId: user.telegramId,
              trade,
              text: `<b>${label}</b> · Closed ${trade.qty} ${trade.base} @ <b>$${trade.price}</b>\nPnL: <b>${sign}$${(trade.pnl || 0).toFixed(2)}</b>`,
            });
          }
        } catch {
          // ignore
        }
      }
    }

    if (changed) this.store.scheduleSave();
    if (this.notifier && notifications.length > 0) {
      for (const note of notifications) {
        this.notifier(note.telegramId, note.text, note.trade).catch(() => {});
      }
    }
    return notifications.length;
  }
}
