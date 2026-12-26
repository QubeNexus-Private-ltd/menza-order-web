/**
 * Strict QR & Store Code parser shared by MenzaOrderAPP & menza-order-web.
 * Rejects non-Menza QR payloads (UPI links, Wi-Fi payloads, arbitrary URLs) inline
 * so scanners can show a clear retry prompt instead of silently navigating away.
 */

export interface ParsedMenzaQrResult {
  valid: boolean;
  encId: string;
  tableId: string | number | null;
  reason?: string;
}

const NON_MENZA_PREFIXES = ['upi://', 'WIFI:', 'mailto:', 'tel:', 'sms:', 'BEGIN:VCARD', 'geo:'];

const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'assets', 'bill', 'cart', 'checkout',
  'delete-account', 'delivery', 'dinein', 'favicon', 'health', 'help',
  'invoice', 'login', 'logout', 'menu', 'orders', 'privacy', 'profile',
  'refund-policy', 'robots', 'search', 'signin', 'signup', 'sitemap',
  'staff', 'static', 'store', 'support', 'terms', 'track',
  'upi-callback', 'wallet',
]);

function isMenzaHost(hostname: string): boolean {
  const host = (hostname || '').toLowerCase();
  if (!host) return false;
  if (
    host === 'dummy.com' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === 'menzaorder.co.in' ||
    host.endsWith('.menzaorder.co.in') ||
    host === 'menza-order-web.vercel.app' ||
    host === 'lemon-mud-097d55a00.7.azurestaticapps.net'
  ) {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return host === window.location.hostname.toLowerCase();
  }
  return false;
}

export function parseMenzaQrText(decodedText: string): ParsedMenzaQrResult {
  const text = (decodedText || '').trim().replace(/[.,;:\s]+$/, '');
  if (!text) {
    return { valid: false, encId: '', tableId: null, reason: 'Empty code entered.' };
  }

  const upper = text.toUpperCase();
  if (NON_MENZA_PREFIXES.some((prefix) => upper.startsWith(prefix.toUpperCase()))) {
    return {
      valid: false,
      encId: '',
      tableId: null,
      reason: 'This looks like a payment/Wi-Fi QR code, not a Menza restaurant QR.',
    };
  }

  let encId = '';
  let tableId: string | number | null = null;

  // 1. JSON payload
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const obj = JSON.parse(text);
      encId = String(
        obj.r || obj.encRestId || obj.encryptedRestaurantId || obj.restaurantId || ''
      )
        .trim()
        .replace(/[.,;:\s]+$/, '');
      if (obj.tableId || obj.table) tableId = obj.tableId || obj.table;
      return encId
        ? { valid: true, encId, tableId }
        : { valid: false, encId: '', tableId: null, reason: 'JSON QR missing restaurant identifier.' };
    } catch {
      return { valid: false, encId: '', tableId: null, reason: 'Malformed QR payload.' };
    }
  }

  // 2. URL formats (http/https/menzaorder/relative path)
  const looksLikeUrl =
    text.includes('http://') ||
    text.includes('https://') ||
    text.includes('menzaorder://') ||
    text.includes('?') ||
    text.includes('/dinein/') ||
    text.includes('/store/');

  if (looksLikeUrl) {
    try {
      let urlStr = text;
      if (urlStr.startsWith('menzaorder://')) {
        urlStr = urlStr.replace('menzaorder://', 'https://dummy.com/');
      } else if (!urlStr.startsWith('http')) {
        urlStr = `https://dummy.com/${urlStr.replace(/^\//, '')}`;
      }

      const u = new URL(urlStr);
      const qR =
        u.searchParams.get('r') ||
        u.searchParams.get('encRestId') ||
        u.searchParams.get('enc') ||
        u.searchParams.get('restId') ||
        u.searchParams.get('restaurantId') ||
        u.searchParams.get('id');
      const qT = u.searchParams.get('tableId') || u.searchParams.get('table') || u.searchParams.get('t');

      if (qR) encId = qR.trim().replace(/[.,;:\s]+$/, '');
      if (qT) tableId = qT.trim();

      const pathMatch = u.pathname.match(/\/(?:dinein|store)\/([^/]+)(?:\/(?:table\/)?([^/]+))?/i);
      if (pathMatch) {
        if (pathMatch[1]) encId = decodeURIComponent(pathMatch[1]).trim().replace(/[.,;:\s]+$/, '');
        if (pathMatch[2]) tableId = decodeURIComponent(pathMatch[2]).trim();
      }

      // Support clean slug URLs like https://menzaorder.co.in/{storeSlug} or /{storeSlug}/table/{tableId}
      if (!encId && isMenzaHost(u.hostname)) {
        const slugMatch = u.pathname.match(/^\/([^/]+)(?:\/table\/([^/]+))?\/?$/i);
        if (slugMatch && slugMatch[1]) {
          const candidateSlug = decodeURIComponent(slugMatch[1]).trim().replace(/[.,;:\s]+$/, '');
          if (
            candidateSlug &&
            !RESERVED_SLUGS.has(candidateSlug.toLowerCase()) &&
            /^[a-z0-9][a-z0-9-]{1,99}$/i.test(candidateSlug)
          ) {
            encId = candidateSlug;
            if (slugMatch[2]) tableId = decodeURIComponent(slugMatch[2]).trim();
          }
        }
      }

      if (encId) {
        return { valid: true, encId, tableId };
      }

      return {
        valid: false,
        encId: '',
        tableId: null,
        reason: 'This URL does not contain a Menza restaurant link or store ID.',
      };
    } catch {
      return { valid: false, encId: '', tableId: null, reason: 'Unrecognized menu link format.' };
    }
  }

  // 3. Key-value query fallback
  const encMatch = text.match(/(?:encRestId|r|enc|eid)=([^&]+)/i);
  const restMatch = text.match(/(?:restaurantId|restId)=([^&]+)/i);
  if (encMatch || restMatch) {
    encId = decodeURIComponent((encMatch || restMatch)![1]).trim().replace(/[.,;:\s]+$/, '');
    const tableMatch = text.match(/(?:tableId|table|t)=([^&]+)/i);
    if (tableMatch) tableId = decodeURIComponent(tableMatch[1]).trim();
    return { valid: true, encId, tableId };
  }

  // 4. Plain Store Code / Token / Numeric ID (no whitespace, valid token chars)
  if (/^[A-Za-z0-9_-]{1,80}$/.test(text)) {
    return { valid: true, encId: text, tableId: null };
  }

  return {
    valid: false,
    encId: '',
    tableId: null,
    reason: 'Not a recognized Menza QR code or store code.',
  };
}
