import crypto from 'node:crypto';

/**
 * Verifies Telegram WebApp initData per official specification:
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * Returns parsed user object on success, or null if invalid.
 */
export function verifyTelegramInitData(initData, botToken, maxAgeSeconds = 86400) {
  if (!initData || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;

    const pairs = [];
    for (const [key, value] of params.entries()) {
      if (key === 'hash') continue;
      pairs.push(`${key}=${value}`);
    }
    pairs.sort((a, b) => a.localeCompare(b));
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();

    const expectedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest();

    const providedHash = Buffer.from(hash, 'hex');
    if (expectedHash.length !== providedHash.length) return null;
    if (!crypto.timingSafeEqual(expectedHash, providedHash)) return null;

    const authDate = Number(params.get('auth_date') || 0);
    if (authDate > 0 && maxAgeSeconds > 0) {
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - authDate > maxAgeSeconds) return null;
    }

    const userRaw = params.get('user');
    if (!userRaw) return null;
    const user = JSON.parse(userRaw);
    if (!user || !user.id) return null;

    return {
      id: String(user.id),
      telegramId: Number(user.id),
      name: [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.username || `Trader ${user.id}`,
      username: user.username || '',
      isTelegram: true,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the calling trader from HTTP headers.
 * - If X-Telegram-Init-Data is provided, strictly verifies HMAC-SHA256 (returns null on failure -> 401).
 * - If no initData is provided (browser preview), assigns an isolated "demo:<id>" sandbox account
 *   so browser testing never touches or spoofs numeric Telegram user IDs.
 */
export function resolveCaller(req, botToken) {
  const initData = String(req.headers['x-telegram-init-data'] || '').trim();
  if (initData) {
    if (!botToken) {
      // Bot token not configured yet — safely decode as preview-only demo user
      // so the web app still functions while the user finishes setting TELEGRAM_BOT_TOKEN.
      try {
        const params = new URLSearchParams(initData);
        const user = JSON.parse(params.get('user') || '{}');
        if (user?.id) {
          return {
            id: `demo:tg_${String(user.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`,
            telegramId: null,
            name: [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.username || 'Preview Trader',
            username: user.username || '',
            isTelegram: false,
            isPreview: true,
          };
        }
      } catch {
        // fall through to invalid
      }
      return null;
    }
    const verified = verifyTelegramInitData(initData, botToken);
    return verified;
  }

  const rawDemo = String(req.headers['x-demo-client'] || 'guest')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 24);
  const demoId = rawDemo || 'guest';
  return {
    id: `demo:${demoId}`,
    telegramId: null,
    name: demoId === 'guest' ? 'Guest Trader' : `Demo ${demoId.slice(0, 6)}`,
    username: '',
    isTelegram: false,
    isPreview: true,
  };
}
