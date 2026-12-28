import axios from 'axios';
import { ENV } from '../config/env';
import { logger } from './logger';
import {
  getCartRestaurantId,
  resolveCartRestaurantSwitch,
} from '@shared/cartUtils';
import {
  getHardwareFingerprint,
  getHardwareCanvasDeviceId,
  getHardwareFingerprintMetadata,
} from './fingerprint';
import {
  consumeRateLimit,
  checkRateLimit,
  getCooldownSeconds,
  resetRateLimit,
  broadcastRateLimitExceeded,
  onRateLimitExceeded,
  RATE_LIMIT_RULES,
} from './rateLimiter';

export {
  getHardwareFingerprint,
  getHardwareCanvasDeviceId,
  getHardwareFingerprintMetadata,
  consumeRateLimit,
  checkRateLimit,
  getCooldownSeconds,
  resetRateLimit,
  broadcastRateLimitExceeded,
  onRateLimitExceeded,
  RATE_LIMIT_RULES,
};

/* =========================================================
   API CONFIG
========================================================= */

export const getBaseUrl = () => API_BASE_URL;

let API_BASE_URL = ENV.API_BASE_URL;

let authToken =
  typeof localStorage !== 'undefined'
    ? localStorage.getItem('menza_token')
    : null;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: ENV.API_TIMEOUT_MS,
});

/* =========================================================
   AXIOS INTERCEPTORS (AUTH & RATE LIMITING & VERCEL LOGS)
========================================================= */

api.interceptors.request.use(
  (config) => {
    config._startTime = Date.now();
    if (authToken) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${authToken}`;
    }

    return config;
  },
  (error) => {
    logger.api('API_ERROR', 'Axios request interceptor failed', { error: error?.message });
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    const durationMs = Date.now() - (response.config?._startTime || Date.now());
    if (durationMs > 3500) {
      logger.api(
        'API_SLOW_REQUEST',
        `Slow API response: ${response.config?.method?.toUpperCase()} ${response.config?.url} took ${durationMs}ms`,
        { durationMs },
        {
          apiEndpoint: response.config?.url,
          httpMethod: response.config?.method?.toUpperCase(),
          statusCode: response.status,
          durationMs,
        }
      );
    }
    return response;
  },
  (error) => {
    const durationMs = Date.now() - (error.config?._startTime || Date.now());
    const status = error?.response?.status;
    const url = error.config?.url;
    const method = error.config?.method?.toUpperCase();

    if (status === 429) {
      const retryAfter =
        Number(error.response?.headers?.['retry-after']) ||
        error.response?.data?.retryAfterSeconds ||
        30;
      const message =
        error.response?.data?.message ||
        `Rate limit exceeded. Please wait ${retryAfter}s before retrying.`;

      broadcastRateLimitExceeded({
        status: 429,
        retryAfterSeconds: retryAfter,
        message,
        url,
      });

      logger.api(
        'API_ERROR',
        `Rate Limit Exceeded (HTTP 429) on ${method} ${url}`,
        { retryAfterSeconds: retryAfter, message },
        { apiEndpoint: url, httpMethod: method, statusCode: 429, durationMs }
      );

      const rateLimitError = new Error(message);
      rateLimitError.name = 'RateLimitError';
      rateLimitError.status = 429;
      rateLimitError.retryAfterSeconds = retryAfter;
      rateLimitError.isRateLimited = true;
      return Promise.reject(rateLimitError);
    }

    // Log all 4xx/5xx/Network failures directly to Vercel runtime logs
    logger.api(
      'API_ERROR',
      `API request failed: ${method} ${url} -> ${status || 'Network Error'} (${error?.message || ''})`,
      {
        responseBody: error.response?.data,
        errorMessage: error.message,
      },
      {
        apiEndpoint: url,
        httpMethod: method,
        statusCode: status,
        durationMs,
        errorName: error.name,
        errorMessage: error.message,
        errorStack: error.stack,
      }
    );

    return Promise.reject(error);
  }
);

/* =========================================================
   API BASE URL
========================================================= */

export const setApiBaseUrl = (url) => {
  if (!url) return;

  API_BASE_URL = url;
  api.defaults.baseURL = url;
};

export const setAuthToken = (token) => {
  authToken = token || null;

  if (typeof localStorage !== 'undefined') {
    if (token) {
      localStorage.setItem('menza_token', token);
    } else {
      localStorage.removeItem('menza_token');
    }
  }
};

export const getAuthToken = () => authToken;

/* =========================================================
   DEVICE ID
========================================================= */

export const getDeviceId = () => {
  if (typeof localStorage === 'undefined') {
    return 'dev_server_test';
  }

  // Use persistent Hardware Canvas Device ID (persists across Incognito & cache wipes)
  try {
    const hwDeviceId = getHardwareCanvasDeviceId();
    if (hwDeviceId) {
      localStorage.setItem('menza_device_id', hwDeviceId);
      return hwDeviceId;
    }
  } catch (err) {
    console.warn('Hardware canvas fingerprint fallback:', err);
  }

  let devId = localStorage.getItem('menza_device_id');

  if (!devId) {
    devId =
      'dev_' +
      Math.random().toString(36).substring(2, 11) +
      '_' +
      Date.now().toString(36);

    localStorage.setItem('menza_device_id', devId);
  }

  return devId;
};

/* =========================================================
   RESTAURANT ID ENCRYPTION
========================================================= */

export const KNOWN_ENCRYPTED_IDS = {
  1: 'uqQTzsGyDJy4_TBVeYXCfg',
  2: 'NQZ2reN9sW5CZS6DkQ29FA',
  3: '23wyKebRn6V9eo24j8_htQ',
  4: 'VWYmJZnTsQyCyA7ps2VBmw',
  5: 'eUZSapvQWCkXfrrkCOaXew',
};

export const REVERSE_ENCRYPTED_IDS = {
  uqQTzsGyDJy4_TBVeYXCfg: 1,
  NQZ2reN9sW5CZS6DkQ29FA: 2,
  '23wyKebRn6V9eo24j8_htQ': 3,
  VWYmJZnTsQyCyA7ps2VBmw: 4,
  eUZSapvQWCkXfrrkCOaXew: 5,
};

export const encryptRestaurantId = (restaurantId) => {
  const num = Number(restaurantId) || 1;

  if (KNOWN_ENCRYPTED_IDS[num]) {
    return KNOWN_ENCRYPTED_IDS[num];
  }

  const salt = ENV.ENCRYPTION_SALT || 'MenzaSalt2026';
  const rawStr = `${salt}_${num}_Key`;

  try {
    return (
      'enc_' +
      btoa(rawStr)
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
    );
  } catch (error) {
    return `enc_${num}`;
  }
};

export const decryptRestaurantId = (encryptedId) => {
  if (!encryptedId) return 1;

  const cleanStr = String(encryptedId).trim();

  if (REVERSE_ENCRYPTED_IDS[cleanStr]) {
    return REVERSE_ENCRYPTED_IDS[cleanStr];
  }

  try {
    let clean = cleanStr
      .replace(/^enc_/, '')
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    while (clean.length % 4 !== 0) {
      clean += '=';
    }

    const decodedStr = atob(clean);
    const salt = ENV.ENCRYPTION_SALT || 'MenzaSalt2026';
    const saltRegex = new RegExp(`(?:${salt}|MenzaSalt2026)_(\\d+)_Key`);

    const match = decodedStr.match(saltRegex);

    if (match && match[1]) {
      return Number(match[1]);
    }
  } catch (error) {}

  return 1;
};

export const decryptIdentifier = (token) => {
  if (!token || typeof token !== 'string') return token;
  if (token.startsWith('mza_')) {
    try {
      const hex = token.slice(4);
      const key = 0x5a;
      let res = '';
      for (let i = 0; i < hex.length; i += 2) {
        const byte = parseInt(hex.substring(i, i + 2), 16);
        res += String.fromCharCode(byte ^ key);
      }
      return res;
    } catch {
      return token;
    }
  }
  return token;
};

/* =========================================================
   INDIAN MOBILE HELPERS & VALIDATION
========================================================= */

export const sanitizeIndianMobile = (input) => {
  if (!input) return '';
  let digits = String(input).replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length > 10) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length > 10) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
};

export const isValidIndianMobile = (phone) => {
  if (!phone) return false;
  const clean = sanitizeIndianMobile(phone);
  return /^[6-9]\d{9}$/.test(clean);
};

/* =========================================================
   AUTH (STAFF)
========================================================= */

export const generateOtp = async (
  mobile,
  deviceId
) => {
  const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
  consumeRateLimit('OTP_GENERATE', cleanMobile || getDeviceId());

  const res = await api.post(
    '/api/Auth/GenerateOtp',
    {
      mobileNumber: cleanMobile,
      mobile: cleanMobile,
      deviceId: deviceId || getDeviceId(),
    }
  );

  return res.data;
};

export const resendOtp = async (
  mobile,
  deviceId
) => {
  const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
  consumeRateLimit('OTP_GENERATE', cleanMobile || getDeviceId());

  const res = await api.post(
    '/api/Auth/ResendOtp',
    {
      mobileNumber: cleanMobile,
      mobile: cleanMobile,
      deviceId: deviceId || getDeviceId(),
    }
  );

  return res.data;
};

export const loginWithOtp = async (
  mobile,
  otpCode
) => {
  const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
  consumeRateLimit('OTP_VERIFY', cleanMobile || getDeviceId());

  const res = await api.post(
    '/api/Auth/Login',
    {
      mobileNumber: cleanMobile,
      mobile: cleanMobile,
      otpCode,
      otp: otpCode,
      deviceId: getDeviceId(),
    }
  );

  if (res.data?.token) {
    setAuthToken(res.data.token);
  }

  if (res.data?.accessToken) {
    setAuthToken(res.data.accessToken);
  }

  return res.data;
};

/* =========================================================
   CUSTOMER OTP & LOGIN
========================================================= */

export const generateCustomerOtp = async (
  mobile,
  restaurantId = null,
  encryptedRestaurantId = null
) => {
  const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
  const deviceId = getDeviceId();

  consumeRateLimit('OTP_GENERATE', cleanMobile || deviceId);

  try {
    const res = await api.post(
      '/api/public/store/auth/generate-otp',
      {
        mobileNumber: cleanMobile,
        mobile: cleanMobile,
        deviceId,
        restaurantId,
        encryptedRestaurantId,
      }
    );
    return res.data;
  } catch (err) {
    if (err.isRateLimited) throw err;
    // Fallback to /api/Auth/GenerateOtp
    const res = await api.post(
      '/api/Auth/GenerateOtp',
      {
        mobileNumber: cleanMobile,
        mobile: cleanMobile,
        deviceId,
      }
    );
    return res.data;
  }
};

export const isPlaceholderCustomerName = (val) => {
  const s = String(val || '').trim();
  if (!s) return true;
  return /^(guest(\s+\d+)?|customer|valued\s+diner)$/i.test(s);
};

export const normalizeCustomerAuth = (raw, fallbackMobile = '') => {
  if (!raw && !fallbackMobile) return null;
  const cleanMob = sanitizeIndianMobile(raw?.mobileNumber || raw?.mobile || fallbackMobile || '');
  const cleanName = String(raw?.name || '').trim();
  return {
    ...(raw && typeof raw === 'object' ? raw : {}),
    mobile: cleanMob,
    mobileNumber: cleanMob,
    name: cleanName || (cleanMob ? `Guest ${cleanMob.slice(-4)}` : 'Customer'),
  };
};

export const verifyCustomerOtpAndLogin = async (
  mobile,
  otpCode,
  name = '',
  restaurantId = null,
  encryptedRestaurantId = null
) => {
  const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
  const deviceId = getDeviceId();

  consumeRateLimit('OTP_VERIFY', cleanMobile || deviceId);

  try {
    const res = await api.post(
      '/api/public/store/auth/verify-otp',
      {
        mobileNumber: cleanMobile,
        mobile: cleanMobile,
        otpCode,
        otp: otpCode,
        name,
        deviceId,
        restaurantId,
        encryptedRestaurantId,
      }
    );

    const normalized = normalizeCustomerAuth(res.data, cleanMobile);
    if (res.data?.token) {
      setAuthToken(res.data.token);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(
          'menza_customer_user',
          JSON.stringify(normalized)
        );
      }
    }

    return normalized;
  } catch (err) {
    if (err.isRateLimited) throw err;
    // Fallback to /api/Auth/Login
    const res = await api.post(
      '/api/Auth/Login',
      {
        mobileNumber: cleanMobile,
        mobile: cleanMobile,
        otpCode,
        otp: otpCode,
        name,
        deviceId,
        restaurantId,
      }
    );

    const normalized = normalizeCustomerAuth(res.data, cleanMobile);
    if (res.data?.token) {
      setAuthToken(res.data.token);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(
          'menza_customer_user',
          JSON.stringify(normalized)
        );
      }
    }

    return normalized;
  }
};

export const getSavedCustomer = () => {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem('menza_customer_user');
    return raw ? normalizeCustomerAuth(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

export const updateSavedCustomerName = (nextName) => {
  const cleanName = String(nextName || '').trim();
  const current = getSavedCustomer();
  if (!current || !cleanName) return current;
  const updated = normalizeCustomerAuth({ ...current, name: cleanName }, current.mobileNumber);
  if (typeof localStorage !== 'undefined' && updated) {
    try {
      localStorage.setItem('menza_customer_user', JSON.stringify(updated));
      const cleanMob = sanitizeIndianMobile(updated.mobileNumber || updated.mobile || '');
      if (cleanMob) {
        localStorage.setItem(
          'menza_guest_profile',
          JSON.stringify({ name: updated.name, mobileNumber: cleanMob })
        );
      }
    } catch {}
  }
  return updated;
};

/**
 * After OTP verification, fetch saved addresses and order history for this mobile number,
 * enrich customer name from account/address/order records if generic, and persist locally.
 */
export const hydrateCustomerProfileByMobile = async (
  mobile,
  authPayload = null,
  restaurantId = null
) => {
  const cleanMob = sanitizeIndianMobile(mobile || authPayload?.mobileNumber || authPayload?.mobile || '');
  const baseCustomer = normalizeCustomerAuth(authPayload || getSavedCustomer(), cleanMob);

  const [addrRes, ordRes] = await Promise.allSettled([
    cleanMob ? getCustomerDeliveryAddresses(cleanMob) : Promise.resolve([]),
    cleanMob ? getRestaurantOrders(restaurantId || null, cleanMob) : Promise.resolve([]),
  ]);

  const addresses = addrRes.status === 'fulfilled' && Array.isArray(addrRes.value) ? addrRes.value : [];
  const orders = ordRes.status === 'fulfilled' && Array.isArray(ordRes.value) ? ordRes.value : [];
  const defaultAddress = addresses.find((a) => a.isDefault) || addresses[0] || null;

  let resolvedName = String(baseCustomer?.name || '').trim();
  if (isPlaceholderCustomerName(resolvedName)) {
    const addrWithName = addresses.find((a) => !isPlaceholderCustomerName(a?.recipientName));
    const ordWithName = orders.find((o) => !isPlaceholderCustomerName(o?.customerName));
    if (addrWithName?.recipientName) {
      resolvedName = String(addrWithName.recipientName).trim();
    } else if (ordWithName?.customerName) {
      resolvedName = String(ordWithName.customerName).trim();
    }
  }

  const enrichedCustomer = normalizeCustomerAuth(
    {
      ...baseCustomer,
      name: resolvedName || baseCustomer?.name,
    },
    cleanMob
  );

  if (typeof localStorage !== 'undefined' && enrichedCustomer) {
    try {
      localStorage.setItem('menza_customer_user', JSON.stringify(enrichedCustomer));
      const existingGuestRaw = localStorage.getItem('menza_guest_profile');
      const existingGuest = existingGuestRaw ? JSON.parse(existingGuestRaw) : {};
      const finalName = !isPlaceholderCustomerName(enrichedCustomer.name)
        ? enrichedCustomer.name
        : !isPlaceholderCustomerName(existingGuest?.name)
        ? existingGuest.name
        : enrichedCustomer.name;
      localStorage.setItem(
        'menza_guest_profile',
        JSON.stringify({
          name: finalName,
          mobileNumber: cleanMob,
        })
      );
      if (finalName !== enrichedCustomer.name) {
        enrichedCustomer.name = finalName;
        localStorage.setItem('menza_customer_user', JSON.stringify(enrichedCustomer));
      }
    } catch {}
  }

  return {
    customer: enrichedCustomer,
    addresses,
    defaultAddress,
    orders,
  };
};

export const clearCustomerAuth = () => {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('menza_customer_user');
    localStorage.removeItem('menza_token');
  }
  setAuthToken(null);
};

export const getMyRestaurants = async () => {
  try {
    const res = await api.get(
      '/api/Auth/MyRestaurants'
    );

    return res.data || [];
  } catch (error) {
    console.error(
      'getMyRestaurants error:',
      error
    );

    return [];
  }
};

export const switchRestaurant = async (
  restaurantId
) => {
  const res = await api.post(
    '/api/Auth/SwitchRestaurant',
    {
      restaurantId,
    }
  );

  return res.data;
};

/* =========================================================
   ORDER TYPES
========================================================= */

export const getOrderTypes = async (restaurantId = null) => {
  const filterActiveOrderTypes = (list) => {
    if (!Array.isArray(list)) return [];
    return list.filter((t) => t && t.isActive !== false);
  };

  // 1. Try restaurant-specific active order types if restaurantId is provided
  if (restaurantId && Number(restaurantId) > 0) {
    try {
      const res = await api.get(`/api/OrderTypeMaster/restaurant/${restaurantId}/active`);
      if (Array.isArray(res.data) && res.data.length > 0) {
        return filterActiveOrderTypes(res.data);
      }
    } catch (err) {
      console.warn('Restaurant-specific order types unavailable, trying platform master:', err?.message);
    }
  }

  // 2. Fetch platform master order types from OrderTypeMaster
  try {
    const res = await api.get('/api/OrderTypeMaster');
    if (Array.isArray(res.data) && res.data.length > 0) {
      return filterActiveOrderTypes(res.data);
    }
  } catch (error) {
    console.warn('Platform OrderTypeMaster unavailable, trying fallback:', error?.message);
  }

  // 3. Fallback to /api/Order/Types
  try {
    const fallbackRes = await api.get('/api/Order/Types');
    if (fallbackRes.data && Array.isArray(fallbackRes.data) && fallbackRes.data.length > 0) {
      return filterActiveOrderTypes(fallbackRes.data);
    }
  } catch {
    console.log('OrderType API unavailable, using fallback.');
  }

  return [
    {
      id: 1,
      typeName: 'Dine-In',
      description: 'Dine-In order type',
    },
    {
      id: 2,
      typeName: 'Self Pickup',
      description: 'Self Pickup / Takeaway',
    },
    {
      id: 3,
      typeName: 'Delivery',
      description: 'Home delivery from restaurant',
    },
    {
      id: 4,
      typeName: 'Counter POS Ordering',
      description: 'Express counter POS order processing',
    },
  ];
};

/* =========================================================
   IMAGE URL & DEFAULTS
========================================================= */

export const IMAGE_NOT_AVAILABLE =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'><rect width='400' height='300' fill='%230f172a'/><rect x='2' y='2' width='396' height='296' rx='8' fill='none' stroke='%23334155' stroke-width='1.5'/><g transform='translate(200, 115)' text-anchor='middle'><rect x='-30' y='-30' width='60' height='60' rx='14' fill='%231e293b' stroke='%23334155' stroke-width='1.5'/><path d='M-14 -6 L-14 12 L14 12 L14 -6 Z' fill='none' stroke='%2364748b' stroke-width='2' stroke-linejoin='round'/><circle cx='-6' cy='-1' r='2.5' fill='%2364748b'/><path d='M-14 8 L-7 1 L0 7 L6 2 L14 8' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/><line x1='-18' y1='-18' x2='18' y2='18' stroke='%23ef4444' stroke-width='2.5' stroke-linecap='round'/><text y='56' fill='%2394a3b8' font-family='sans-serif' font-size='13' font-weight='600'>Image Not Available</text></g></svg>";

export const DEFAULT_ITEM_IMAGE = IMAGE_NOT_AVAILABLE;

export const DEFAULT_VEG_IMAGE = ENV.DEFAULT_VEG_IMAGE;

export const DEFAULT_NON_VEG_IMAGE = ENV.DEFAULT_NON_VEG_IMAGE;

export const getDefaultItemImage = () => {
  return IMAGE_NOT_AVAILABLE;
};

const AZURE_BLOB_BASE = ENV.AZURE_BLOB_BASE_URL;

export const getOriginalImageUrl = (url) => {
  if (!url || typeof url !== 'string') {
    return '';
  }

  const trimmed = url.trim().replace(/^["']|["']$/g, '');
  const lower = trimmed.toLowerCase();

  if (
    !trimmed ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'string' ||
    trimmed === IMAGE_NOT_AVAILABLE
  ) {
    return '';
  }

  // Keep local bundled static assets & blob URIs intact
  if (
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('images/') || trimmed.startsWith('assets/')) {
    return `/${trimmed}`;
  }

  // Recover external Unsplash URLs that were mistakenly wrapped as Azure Blob SAS URLs by older backend versions
  const unsplashWrappedMatch = trimmed.match(/\.blob\.core\.windows\.net\/[^/]+\/(photo-[^/?#]+)/i);
  if (unsplashWrappedMatch && unsplashWrappedMatch[1]) {
    return `https://images.unsplash.com/${unsplashWrappedMatch[1]}?auto=format&fit=crop&w=900&q=80`;
  }
  if (/^photo-[a-zA-Z0-9_-]+$/i.test(trimmed)) {
    return `https://images.unsplash.com/${trimmed}?auto=format&fit=crop&w=900&q=80`;
  }

  // If already an absolute URL
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    // Correct legacy misspelled domain if present
    if (trimmed.includes('sarestaurantdev.blob.core.windows.net')) {
      return trimmed
        .replace('sarestaurantdev.blob.core.windows.net/screstdev/', 'screstdev.blob.core.windows.net/sarest/')
        .replace('sarestaurantdev.blob.core.windows.net/', 'screstdev.blob.core.windows.net/sarest/');
    }

    // Correct swapped storage account/container if present
    if (trimmed.includes('screstdev.blob.core.windows.net/screstdev/')) {
      return trimmed.replace('screstdev.blob.core.windows.net/screstdev/', 'screstdev.blob.core.windows.net/sarest/');
    }

    return trimmed;
  }

  let cleanPath = trimmed.replace(/^\/+/, '');

  if (cleanPath.startsWith('sarest/')) {
    cleanPath = cleanPath.substring('sarest/'.length);
  } else if (cleanPath.startsWith('screstdev/')) {
    cleanPath = cleanPath.substring('screstdev/'.length);
  }

  return `${AZURE_BLOB_BASE}${cleanPath}`;
};

export const getItemImageUrl = (imageUrl, isVeg = true) => {
  const original = getOriginalImageUrl(imageUrl);
  if (original) return original;
  return getDefaultItemImage(isVeg);
};

/* =========================================================
   UNIT DESCRIPTION HELPER
========================================================= */

export const getUnitDescription = (item) => {
  if (!item) return 'no.';

  // 1. Direct text fields from API
  const direct =
    item.unitName ||
    item.unitDescription ||
    item.unitTypeName ||
    item.unitTitle ||
    item.unitOfMeasure ||
    item.uom ||
    item.unit_name ||
    item.unit?.name ||
    item.unit?.unitName ||
    item.unit?.description ||
    item.unit?.title;

  if (direct && typeof direct === 'string' && isNaN(Number(direct.trim()))) {
    return direct.trim();
  }

  // 2. Unit property itself if it's already a descriptive string
  if (typeof item.unit === 'string' && item.unit.trim() !== '' && isNaN(Number(item.unit.trim()))) {
    return item.unit.trim();
  }

  // 3. Map common numeric unit IDs to human-readable descriptions
  const rawId =
    item.unit !== undefined && item.unit !== null
      ? item.unit
      : (item.unitId || item.unitTypeId);
  const numId = Number(rawId);

  if (!isNaN(numId) && numId > 0) {
    switch (numId) {
      case 1:
        return 'no.';
      case 2:
        return 'Plate';
      case 3:
        return 'Portion';
      case 4:
        return 'Serving';
      case 5:
        return 'Bowl';
      case 6:
        return 'Glass';
      case 7:
        return 'Cup';
      case 8:
        return 'Pack';
      case 9:
        return 'Bottle';
      default:
        return 'no.';
    }
  }

  return 'no.';
};

export const formatServingUnitLabel = (item) => {
  if (!item) return '';
  const hasExplicitUnit = Boolean(
    item.unitName ||
      item.unitDescription ||
      item.unitTypeName ||
      item.unitTitle ||
      item.unitOfMeasure ||
      item.uom ||
      item.unit_name ||
      item.unit?.name ||
      item.unit?.unitName ||
      (typeof item.unit === 'string' && item.unit.trim() !== '' && isNaN(Number(item.unit.trim()))) ||
      Number(item.unitId || item.unitTypeId || (typeof item.unit === 'number' ? item.unit : 0)) > 1
  );
  if (!hasExplicitUnit) return '';
  const unitLabel = getUnitDescription(item);
  if (!unitLabel || unitLabel === 'no.') return '';
  const rawQty = Number(item.quantity ?? item.portionQuantity ?? 1);
  const qty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
  const qtyText = Number.isInteger(qty) ? String(qty) : String(Number(qty.toFixed(2)));
  return `${qtyText} ${unitLabel}`;
};

/* =========================================================
   FALLBACK MENU
========================================================= */

const getCuratedFallbackItems = () => [];

/* =========================================================
   NORMALIZE MENU
========================================================= */

export const normalizeItemVegFlag = (item) => {
  const rawVeg =
    item?.isVeg ??
    item?.IsVeg ??
    item?.isVegetarian ??
    item?.IsVegetarian;
  if (rawVeg === undefined || rawVeg === null) return true;
  if (typeof rawVeg === 'string') {
    const v = rawVeg.trim().toLowerCase();
    return !['false', '0', 'no', 'nonveg', 'non-veg', 'non_veg'].includes(v);
  }
  return Boolean(Number(rawVeg) !== 0 && rawVeg !== false);
};

const normalizeCatalogData = (
  data,
  fallbackRestId,
  encToken = ''
) => {
  if (!data) return null;

  const rawItems = Array.isArray(data.items)
    ? data.items
    : data.items?.items ||
      data.items?.Items ||
      [];

  const actualRestId =
    data.restaurantId ||
    fallbackRestId ||
    1;

  const actualEncId =
    data.encryptedRestaurantId ||
    encToken ||
    encryptRestaurantId(actualRestId);

  const normalizedItems = rawItems.map(
    (item) => ({
      ...item,

      itemId:
        item.itemId ||
        item.id,

      itemName:
        item.itemName ||
        item.name ||
        'Unnamed Dish',

      categoryId:
        item.categoryId ||
        item.category?.id ||
        1,

      description:
        item.itemDescription ||
        item.description ||
        '',

      price:
        item.amount !== undefined
          ? Number(item.amount)
          : Number(item.price || 0),

      amount:
        item.amount !== undefined
          ? Number(item.amount)
          : Number(item.price || 0),

      isVeg: normalizeItemVegFlag(item),

      isAvailable:
        item.isAvailable !== undefined
          ? item.isAvailable
          : true,

      imageUrl: getItemImageUrl(
        item.imageUrl ||
          item.ImageURL ||
          item.image ||
          item.photoUrl ||
          item.img,
        item.isVeg !== undefined ? item.isVeg : true
      ),

      preparationTimeMinutes:
        item.preparationTimeMinutes !== undefined && item.preparationTimeMinutes !== null
          ? Number(item.preparationTimeMinutes)
          : item.PreparationTimeMinutes !== undefined && item.PreparationTimeMinutes !== null
          ? Number(item.PreparationTimeMinutes)
          : 15,

      restaurantId:
        actualRestId,
    })
  );

  return {
    restaurantId: actualRestId,

    encryptedRestaurantId:
      actualEncId,

    storeSlug:
      data.storeSlug ||
      data.StoreSlug ||
      null,

    fssaiNumber:
      data.fssaiNumber ||
      data.FssaiNumber ||
      null,

    fssaiExpiryDate:
      data.fssaiExpiryDate ||
      data.FssaiExpiryDate ||
      null,

    restaurantName:
      data.restaurantName ||
      data.name ||
      (actualRestId ? `Restaurant #${actualRestId}` : 'Restaurant'),

    restaurantAddress:
      data.restaurantAddress ||
      data.address ||
      [data.address, data.city, data.state].filter(Boolean).join(', ') ||
      '',

    address:
      data.address ||
      data.restaurantAddress ||
      '',

    city:
      data.city ||
      '',

    state:
      data.state ||
      '',

    imageUrl: getOriginalImageUrl(
      data.imageUrl ||
      data.ImageUrl ||
      data.restaurantImage ||
      data.RestaurantImage ||
      data.restaurantImageUrl ||
      data.RestaurantImageUrl ||
      data.bannerImage ||
      data.bannerUrl ||
      data.image ||
      data.Image ||
      data.storeImage ||
      data.storeImageUrl ||
      ''
    ),

    logoUrl: getOriginalImageUrl(
      data.logoUrl ||
      data.LogoUrl ||
      data.storeImageUrl ||
      data.storeImage ||
      data.logo ||
      data.Logo ||
      data.restaurantLogo ||
      data.RestaurantLogo ||
      data.restaurantLogoUrl ||
      data.RestaurantLogoUrl ||
      data.storeLogo ||
      data.StoreLogo ||
      ''
    ),

    isSubscriptionActive:
      data.isSubscriptionActive !==
      undefined
        ? data.isSubscriptionActive
        : true,

    isTableOrderingEnabled:
      data.isTableOrderingEnabled !==
      undefined
        ? data.isTableOrderingEnabled
        : true,

    isTableBookingEnabled:
      data.isTableBookingEnabled !==
      undefined
        ? data.isTableBookingEnabled
        : true,

    isKitchenActive:
      data.isKitchenActive !== undefined
        ? Boolean(data.isKitchenActive)
        : data.IsKitchenActive !== undefined
        ? Boolean(data.IsKitchenActive)
        : data.isLiveKitchenStatusEnabled !== undefined
        ? Boolean(data.isLiveKitchenStatusEnabled)
        : data.IsLiveKitchenStatusEnabled !== undefined
        ? Boolean(data.IsLiveKitchenStatusEnabled)
        : true,

    isLiveKitchenStatusEnabled:
      data.isKitchenActive !== undefined
        ? Boolean(data.isKitchenActive)
        : data.IsKitchenActive !== undefined
        ? Boolean(data.IsKitchenActive)
        : data.isLiveKitchenStatusEnabled !== undefined
        ? Boolean(data.isLiveKitchenStatusEnabled)
        : data.IsLiveKitchenStatusEnabled !== undefined
        ? Boolean(data.IsLiveKitchenStatusEnabled)
        : true,

    tables:
      Array.isArray(data.tables) &&
      data.tables.length > 0
        ? data.tables
        : Array.isArray(data.availableTables)
        ? data.availableTables
        : [],

    categories:
      Array.isArray(data.categories) &&
      data.categories.length > 0
        ? data.categories.map((c) => ({
            ...c,
            categoryId:
              c.id ??
              c.categoryId,
            categoryName:
              c.categoryName ||
              c.name ||
              'Category',
          }))
        : [],

    gstNumber:
      typeof (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo) === 'string' &&
      (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo).trim().length > 0
        ? (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo).trim()
        : null,

    hasGst: Boolean(
      typeof (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo) === 'string' &&
      (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo).trim().length > 0
    ),

    cgstPercentage:
      (typeof (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo) === 'string' &&
      (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo).trim().length > 0)
        ? Number(data.cgstPercentage ?? data.CgstPercentage ?? data.cgstRate ?? 2.5)
        : 0,

    sgstPercentage:
      (typeof (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo) === 'string' &&
      (data.gstNumber || data.GstNumber || data.gstin || data.Gstin || data.gstNo || data.GstNo).trim().length > 0)
        ? Number(data.sgstPercentage ?? data.SgstPercentage ?? data.sgstRate ?? 2.5)
        : 0,

    bankerUpiId:
      data.bankerUpiId ||
      data.BankerUpiId ||
      data.upiId ||
      data.UpiId ||
      null,

    upiId:
      data.upiId ||
      data.UpiId ||
      data.bankerUpiId ||
      data.BankerUpiId ||
      null,

    bankerAccountHolderName:
      data.bankerAccountHolderName ||
      data.BankerAccountHolderName ||
      data.restaurantName ||
      data.RestaurantName ||
      null,

    printUpiQrOnReceipts:
      data.printUpiQrOnReceipts !== undefined
        ? Boolean(data.printUpiQrOnReceipts)
        : data.PrintUpiQrOnReceipts !== undefined
        ? Boolean(data.PrintUpiQrOnReceipts)
        : true,

    contactNumber:
      data.contactNumber ||
      data.ContactNumber ||
      data.contactPhone ||
      null,

    bannerImageUrl: getOriginalImageUrl(
      data.bannerImageUrl ||
      data.BannerImageUrl ||
      data.imageUrl ||
      data.ImageUrl ||
      data.logoUrl ||
      data.LogoUrl ||
      ''
    ) || null,

    isDeliveryEnabled:
      data.isDeliveryEnabled !== undefined
        ? Boolean(data.isDeliveryEnabled)
        : data.IsDeliveryEnabled !== undefined
        ? Boolean(data.IsDeliveryEnabled)
        : true,

    isDineInEnabled:
      data.isDineInEnabled !== undefined
        ? Boolean(data.isDineInEnabled)
        : data.IsDineInEnabled !== undefined
        ? Boolean(data.IsDineInEnabled)
        : true,

    isSelfPickupEnabled:
      data.isSelfPickupEnabled !== undefined
        ? Boolean(data.isSelfPickupEnabled)
        : data.IsSelfPickupEnabled !== undefined
        ? Boolean(data.IsSelfPickupEnabled)
        : true,

    deliveryRadiusKm: Number(data.deliveryRadiusKm ?? data.DeliveryRadiusKm ?? 5),
    deliveryFee: Number(data.deliveryFee ?? data.DeliveryFee ?? 0),
    freeDeliveryAbove: Number(data.freeDeliveryAbove ?? data.FreeDeliveryAbove ?? 0),
    minDeliveryOrderAmount: Number(data.minDeliveryOrderAmount ?? data.MinDeliveryOrderAmount ?? 0),

    isPaymentRequiredForDelivery:
      data.isPaymentRequiredForDelivery !== undefined
        ? Boolean(data.isPaymentRequiredForDelivery)
        : data.IsPaymentRequiredForDelivery !== undefined
        ? Boolean(data.IsPaymentRequiredForDelivery)
        : true,

    allowCashOnDelivery:
      data.allowCashOnDelivery !== undefined
        ? Boolean(data.allowCashOnDelivery)
        : data.AllowCashOnDelivery !== undefined
        ? Boolean(data.AllowCashOnDelivery)
        : false,

    isRazorpayEnabled: Boolean(
      data.isRazorpayOAuthConnected ??
        data.IsRazorpayOAuthConnected ??
        data.isRazorpayEnabled ??
        data.IsRazorpayEnabled ??
        data.razorpay ??
        data.Razorpay ??
        false
    ),
    isRazorpayOAuthConnected: Boolean(
      data.isRazorpayOAuthConnected ??
        data.IsRazorpayOAuthConnected ??
        false
    ),
    razorpay: Boolean(
      data.isRazorpayOAuthConnected ??
        data.IsRazorpayOAuthConnected ??
        data.isRazorpayEnabled ??
        data.IsRazorpayEnabled ??
        data.razorpay ??
        data.Razorpay ??
        false
    ),
    razorpayKeyId: data.razorpayKeyId || data.RazorpayKeyId || null,
    razorpayAccountId: data.razorpayAccountId || data.RazorpayAccountId || null,
    fssaiNumber:
      data.fssaiNumber ||
      data.FssaiNumber ||
      data.fssaiLicenseNumber ||
      data.FssaiLicenseNumber ||
      data.fssaiLicNo ||
      null,
    stateCode: data.stateCode || data.StateCode || null,

    dietaryType: data.dietaryType || data.DietaryType || 'VegAndNonVeg',

    cuisines: Array.isArray(data.cuisines)
      ? data.cuisines
      : Array.isArray(data.Cuisines)
      ? data.Cuisines
      : typeof (data.cuisines || data.Cuisines) === 'string'
      ? String(data.cuisines || data.Cuisines)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],

    latitude:
      data.latitude !== undefined && data.latitude !== null
        ? Number(data.latitude)
        : data.Latitude !== undefined && data.Latitude !== null
        ? Number(data.Latitude)
        : null,

    longitude:
      data.longitude !== undefined && data.longitude !== null
        ? Number(data.longitude)
        : data.Longitude !== undefined && data.Longitude !== null
        ? Number(data.Longitude)
        : null,

    avgPrepTimeMinutes: Number(data.avgPrepTimeMinutes ?? data.AvgPrepTimeMinutes ?? 20),
    ratingAvg: Number(data.ratingAvg ?? data.RatingAvg ?? 0),
    ratingCount: Number(data.ratingCount ?? data.RatingCount ?? 0),

    items: normalizedItems,
  };
};

/* =========================================================
   MENU APIs
========================================================= */

export const getCachedMenuCatalog = (encryptedRestaurantId) => {
  if (typeof localStorage === 'undefined') return null;
  try {
    const cleanEncId = (encryptedRestaurantId || '').trim();
    if (cleanEncId) {
      const specificRaw = localStorage.getItem(`menza_cached_catalog_${cleanEncId}`);
      if (specificRaw) {
        const parsed = JSON.parse(specificRaw);
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          return parsed;
        }
      }
      return null;
    }
    const raw = localStorage.getItem('menza_cached_catalog');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
      return parsed;
    }
  } catch (e) {}
  return null;
};

export const getCatalog = (encryptedRestaurantId, tableId = null) =>
  getMenuCatalogByEncryptedId(encryptedRestaurantId, tableId);

export const getMenuCatalogByEncryptedId =
  async (encryptedRestaurantId, tableId = null) => {
    const cleanEncId = (encryptedRestaurantId || '')
      .trim()
      .replace(/[.,;:\s]+$/, '');
    if (!cleanEncId) return null;

    let catalogData = null;
    let decryptedRestId = null;

    const isSlugCandidate =
      !/^\d+$/.test(cleanEncId) &&
      !cleanEncId.startsWith('mzs_') &&
      !cleanEncId.startsWith('mzt_') &&
      !cleanEncId.startsWith('mza_') &&
      !cleanEncId.startsWith('enc_') &&
      /^[a-z0-9-]+$/i.test(cleanEncId);

    // 1. Try public store menu endpoint with query parameter 'r' or 'slug' (and optional table token 't')
    try {
      const qs = new URLSearchParams();
      if (isSlugCandidate) {
        qs.set('slug', cleanEncId.toLowerCase());
      } else {
        qs.set('r', cleanEncId);
      }
      if (tableId) {
        qs.set('t', String(tableId));
      }
      const menuUrl = `/api/public/store/menu?${qs.toString()}`;
      const pubRes = await api.get(menuUrl);
      const rawPubData = pubRes?.data?.data || pubRes?.data;
      if (
        rawPubData &&
        (rawPubData.restaurantId ||
          (Array.isArray(rawPubData.items) && rawPubData.items.length > 0))
      ) {
        decryptedRestId =
          rawPubData.restaurantId ||
          decryptRestaurantId(
            cleanEncId
          );
        catalogData = rawPubData;
      }
    } catch (e) {
      console.log(
        'Public store menu fallback to MenuCatalog:',
        e?.message
      );
    }

    // 1b. Backwards-compatible slug fallback when remote API has not yet deployed ?slug= resolution
    if (!catalogData && isSlugCandidate) {
      const targetSlug = cleanEncId.toLowerCase();
      const slugify = (val) =>
        String(val || '')
          .trim()
          .toLowerCase()
          .replace(/&/g, ' and ')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');

      try {
        let resolvedFallbackEnc = null;
        const recent = getRecentRestaurants();
        const recentHit = Array.isArray(recent)
          ? recent.find(
              (r) =>
                (r?.storeSlug && String(r.storeSlug).toLowerCase() === targetSlug) ||
                slugify(r?.restaurantName) === targetSlug
            )
          : null;
        if (recentHit) {
          resolvedFallbackEnc = recentHit.encryptedRestaurantId || encryptRestaurantId(recentHit.restaurantId);
        }

        if (!resolvedFallbackEnc) {
          const searchWords = targetSlug.replace(/-/g, ' ');
          const nearbyRes = await api
            .get(`/api/public/store/nearby?q=${encodeURIComponent(searchWords)}&radiusKm=5000&page=1&pageSize=25`)
            .catch(() => null);
          const nearbyItems = nearbyRes?.data?.data?.items || nearbyRes?.data?.items || [];
          const matchedRest = Array.isArray(nearbyItems)
            ? nearbyItems.find(
                (r) =>
                  (r?.storeSlug && String(r.storeSlug).toLowerCase() === targetSlug) ||
                  slugify(r?.restaurantName || r?.name) === targetSlug
              )
            : null;
          if (matchedRest) {
            resolvedFallbackEnc =
              matchedRest.encryptedRestaurantId ||
              (matchedRest.restaurantId ? encryptRestaurantId(matchedRest.restaurantId) : null);
          }
        }

        if (resolvedFallbackEnc) {
          const fallbackUrl = tableId
            ? `/api/public/store/menu?r=${encodeURIComponent(resolvedFallbackEnc)}&t=${encodeURIComponent(String(tableId))}`
            : `/api/public/store/menu?r=${encodeURIComponent(resolvedFallbackEnc)}`;
          const fbRes = await api.get(fallbackUrl);
          const fbRaw = fbRes?.data?.data || fbRes?.data;
          if (fbRaw && (fbRaw.restaurantId || (Array.isArray(fbRaw.items) && fbRaw.items.length > 0))) {
            decryptedRestId = fbRaw.restaurantId || decryptRestaurantId(resolvedFallbackEnc);
            catalogData = fbRaw;
          }
        }
      } catch (slugErr) {
        console.log('Slug discovery fallback skipped:', slugErr?.message);
      }
    }

    // 2. If cleanEncId is a session token (starts with mzs_ or mzt_), try resolving store profile or URL restId
    if (!catalogData && (cleanEncId.startsWith('mzs_') || cleanEncId.startsWith('mzt_'))) {
      try {
        let candidateRestId = null;
        if (typeof window !== 'undefined') {
          const sp = new URLSearchParams(window.location.search);
          const urlRestId = sp.get('restId') || sp.get('restaurantId');
          if (urlRestId && !isNaN(Number(urlRestId))) {
            candidateRestId = Number(urlRestId);
          }
        }

        if (!candidateRestId) {
          const profRes = await api.get(`/api/public/store/profile?r=${encodeURIComponent(cleanEncId)}`);
          const profData = profRes?.data?.data || profRes?.data;
          if (profData?.restaurantId) {
            candidateRestId = Number(profData.restaurantId);
          }
        }

        if (candidateRestId) {
          decryptedRestId = candidateRestId;
          const mappedEncId = KNOWN_ENCRYPTED_IDS[candidateRestId] || encryptRestaurantId(candidateRestId);
          const catRes = await api.get(`/api/MenuCatalog/encrypted/${encodeURIComponent(mappedEncId)}`);
          const catData = catRes?.data?.data || catRes?.data;
          if (catData && (catData.restaurantId || (Array.isArray(catData.items) && catData.items.length > 0))) {
            catalogData = catData;
          }
        }
      } catch (profErr) {
        console.log('Store profile resolution fallback:', profErr?.message);
      }
    }

    // 3. Try /api/MenuCatalog/encrypted/:encId when Step 1 failed OR returned an empty items list
    const resolvedCatalogEncId =
      catalogData?.encryptedRestaurantId ||
      (!isSlugCandidate && !cleanEncId.startsWith('mzs_') && !cleanEncId.startsWith('mzt_')
        ? cleanEncId
        : '');
    const needsCatalogItemsFallback =
      Boolean(resolvedCatalogEncId) &&
      (!catalogData || !Array.isArray(catalogData.items) || catalogData.items.length === 0);

    if (needsCatalogItemsFallback) {
      try {
        const res = await api.get(
          `/api/MenuCatalog/encrypted/${encodeURIComponent(resolvedCatalogEncId)}`
        );
        const resData = res?.data?.data || res?.data;
        if (
          resData &&
          (resData.restaurantId ||
            (Array.isArray(resData.items) && resData.items.length > 0))
        ) {
          decryptedRestId =
            resData?.restaurantId ||
            decryptedRestId ||
            decryptRestaurantId(resolvedCatalogEncId);
          // Merge while keeping live Razorpay OAuth, delivery, and storeSlug metadata from Step 1
          catalogData = catalogData
            ? {
                ...resData,
                ...catalogData,
                categories:
                  Array.isArray(catalogData.categories) && catalogData.categories.length > 0
                    ? catalogData.categories
                    : resData.categories,
                items:
                  Array.isArray(catalogData.items) && catalogData.items.length > 0
                    ? catalogData.items
                    : resData.items,
                isLiveKitchenStatusEnabled:
                  resData.isLiveKitchenStatusEnabled ?? catalogData.isLiveKitchenStatusEnabled,
              }
            : resData;
        }
      } catch (err) {
        console.log('MenuCatalog fallback failed:', err?.message);
      }
    }

    // 4. Cached catalog fallback (only for exact matching restaurant token)
    if (!catalogData || !Array.isArray(catalogData.items) || catalogData.items.length === 0) {
      const cached = getCachedMenuCatalog(cleanEncId);
      if (cached) {
        catalogData = cached;
        decryptedRestId = cached.restaurantId || decryptedRestId || decryptRestaurantId(cleanEncId);
      }
    }

    if (!catalogData || !Array.isArray(catalogData.items) || catalogData.items.length === 0) {
      return null;
    }

    // Dynamically fetch live UPI configuration directly from API for this specific restaurant
    try {
      let liveUpiRes = null;
      const upiLookupKey = catalogData.encryptedRestaurantId || (!isSlugCandidate ? cleanEncId : '');
      if (upiLookupKey) {
        liveUpiRes = await api.get(`/api/public/store/upi-config?r=${encodeURIComponent(upiLookupKey)}`).catch(() => null);
      }
      if (!liveUpiRes?.data?.bankerUpiId && !liveUpiRes?.data?.upiId && decryptedRestId) {
        liveUpiRes = await api.get(`/api/public/store/restaurant/${decryptedRestId}/upi-config`).catch(() => null);
      }
      const liveUpi = liveUpiRes?.data?.data || liveUpiRes?.data;
      if (liveUpi && (liveUpi.bankerUpiId || liveUpi.upiId)) {
        catalogData.bankerUpiId = (liveUpi.bankerUpiId || liveUpi.upiId).trim();
        catalogData.upiId = (liveUpi.upiId || liveUpi.bankerUpiId).trim();
        if (liveUpi.bankerAccountHolderName) {
          catalogData.bankerAccountHolderName = liveUpi.bankerAccountHolderName.trim();
        }
        if (liveUpi.contactNumber) {
          catalogData.contactNumber = liveUpi.contactNumber.trim();
        }
      }
    } catch (e) {
      console.log('Live restaurant UPI config fetch skipped:', e?.message);
    }

    // Dynamically fetch live store delivery/profile/payment metadata if catalog response omitted them
    if (
      catalogData.isDeliveryEnabled === undefined &&
      catalogData.IsDeliveryEnabled === undefined ||
      (catalogData.isRazorpayEnabled === undefined && catalogData.IsRazorpayEnabled === undefined && catalogData.razorpay === undefined)
    ) {
      try {
        const spParams = new URLSearchParams();
        if (isSlugCandidate) {
          spParams.set('slug', cleanEncId.toLowerCase());
        } else if (cleanEncId) {
          spParams.set('r', cleanEncId);
        }
        if (decryptedRestId) spParams.set('restaurantId', String(decryptedRestId));
        const spRes = await api.get(`/api/public/store/profile?${spParams.toString()}`).catch(() => null);
        const spData = spRes?.data?.data || spRes?.data;
        if (spData) {
          catalogData = {
            ...catalogData,
            storeSlug: spData.storeSlug ?? spData.StoreSlug ?? catalogData.storeSlug,
            isDeliveryEnabled: spData.isDeliveryEnabled ?? catalogData.isDeliveryEnabled,
            isDineInEnabled: spData.isDineInEnabled ?? catalogData.isDineInEnabled,
            isSelfPickupEnabled: spData.isSelfPickupEnabled ?? catalogData.isSelfPickupEnabled,
            deliveryRadiusKm: spData.deliveryRadiusKm ?? catalogData.deliveryRadiusKm,
            deliveryFee: spData.deliveryFee ?? catalogData.deliveryFee,
            freeDeliveryAbove: spData.freeDeliveryAbove ?? catalogData.freeDeliveryAbove,
            minDeliveryOrderAmount: spData.minDeliveryOrderAmount ?? catalogData.minDeliveryOrderAmount,
            isPaymentRequiredForDelivery: spData.isPaymentRequiredForDelivery ?? catalogData.isPaymentRequiredForDelivery,
            allowCashOnDelivery: spData.allowCashOnDelivery ?? catalogData.allowCashOnDelivery,
            isRazorpayOAuthConnected: spData.isRazorpayOAuthConnected ?? catalogData.isRazorpayOAuthConnected,
            isRazorpayEnabled: spData.isRazorpayOAuthConnected ?? spData.isRazorpayEnabled ?? spData.razorpay ?? catalogData.isRazorpayEnabled,
            razorpay: spData.isRazorpayOAuthConnected ?? spData.razorpay ?? spData.isRazorpayEnabled ?? catalogData.razorpay,
            razorpayKeyId: spData.razorpayKeyId ?? catalogData.razorpayKeyId,
            razorpayAccountId: spData.razorpayAccountId ?? catalogData.razorpayAccountId,
            fssaiNumber: spData.fssaiNumber ?? spData.fssaiLicenseNumber ?? catalogData.fssaiNumber,
            stateCode: spData.stateCode ?? catalogData.stateCode,
            dietaryType: spData.dietaryType ?? catalogData.dietaryType,
            cuisines: spData.cuisines ?? catalogData.cuisines,
            latitude: spData.latitude ?? catalogData.latitude,
            longitude: spData.longitude ?? catalogData.longitude,
            avgPrepTimeMinutes: spData.avgPrepTimeMinutes ?? catalogData.avgPrepTimeMinutes,
            ratingAvg: spData.ratingAvg ?? catalogData.ratingAvg,
            ratingCount: spData.ratingCount ?? catalogData.ratingCount,
            bannerImageUrl: spData.bannerImageUrl ?? catalogData.bannerImageUrl,
          };
        }
      } catch {}
    }

    const normalized = normalizeCatalogData(
      catalogData,
      decryptedRestId,
      cleanEncId
    );

    if (typeof localStorage !== 'undefined' && normalized && Array.isArray(normalized.items) && normalized.items.length > 0) {
      try {
        localStorage.setItem(`menza_cached_catalog_${cleanEncId}`, JSON.stringify(normalized));
        localStorage.setItem('menza_cached_catalog', JSON.stringify(normalized));
      } catch (e) {}
    }

    return normalized;
  };

export const getStoreProfile = async (
  encryptedRestaurantId,
  restaurantId = 1,
  encryptedTableId = null,
  tableId = null
) => {
  try {
    const params = new URLSearchParams();
    if (encryptedRestaurantId) params.set('r', encryptedRestaurantId);
    if (restaurantId) params.set('restaurantId', String(restaurantId));

    if (encryptedTableId) {
      params.set('t', String(encryptedTableId));
      params.set('encryptedTableId', String(encryptedTableId));
    }
    if (tableId) params.set('tableId', String(tableId));
    const devId = getDeviceId();
    if (devId) params.set('deviceId', devId);

    const res = await api.get(`/api/public/store/profile?${params.toString()}`);
    if (res?.data) {
      return res.data;
    }
  } catch (e) {
    if (e?.response?.status >= 500 || e?.code === 'ECONNABORTED') {
      return null;
    }
    try {
      const rId = Number(restaurantId) || 1;
      let res2 = null;
      try {
        res2 = await api.get(`/api/RestaurantConfig/${rId}/OperatingStatus`);
      } catch {
        res2 = await api.get(`/api/RestaurantConfig/OperatingStatus?restaurantId=${rId}`);
      }
      if (res2?.data) {
        return res2.data?.data ?? res2.data;
      }
    } catch {}
  }
  return null;
};

export const getRestaurantUpiConfig = async (
  encryptedRestaurantId,
  restaurantId = null
) => {
  try {
    const params = new URLSearchParams();
    if (encryptedRestaurantId) params.set('r', encryptedRestaurantId);
    if (restaurantId) params.set('restaurantId', String(restaurantId));

    let res = null;
    try {
      res = await api.get(`/api/public/store/upi-config?${params.toString()}`);
    } catch {
      if (restaurantId) {
        res = await api.get(`/api/public/store/restaurant/${restaurantId}/upi-config`);
      }
    }

    if (res?.data) {
      return res.data;
    }
  } catch (e) {
    logger.warn('Failed to fetch restaurant UPI config', { error: e?.message });
  }
  return null;
};

export const getEncryptedRestaurantIdFromApi =
  async (restaurantId = 1) => {
    const rId =
      Number(restaurantId) || 1;

    try {
      const res = await api.get(
        `/api/MenuCatalog/encrypt-id/${rId}`
      );

      if (
        res.data &&
        res.data.encryptedRestaurantId
      ) {
        KNOWN_ENCRYPTED_IDS[rId] =
          res.data.encryptedRestaurantId;

        REVERSE_ENCRYPTED_IDS[
          res.data.encryptedRestaurantId
        ] = rId;

        return res.data;
      }
    } catch (error) {
      console.log(
        'Encrypted restaurant API fallback:',
        error?.message
      );
    }

    return {
      restaurantId: rId,
      encryptedRestaurantId:
        encryptRestaurantId(rId),
    };
  };

export const getMenuCatalogTree =
  async (restaurantId = 1) => {
    const result =
      await getEncryptedRestaurantIdFromApi(
        restaurantId
      );

    return getMenuCatalogByEncryptedId(
      result.encryptedRestaurantId
    );
  };

export const getMenuCatalog = getMenuCatalogTree;

export const getCategories =
  async (restaurantId = 1) => {
    const catalog =
      await getMenuCatalogTree(
        restaurantId
      );

    return catalog?.categories || [];
  };

export const getItems =
  async (restaurantId = 1) => {
    const catalog =
      await getMenuCatalogTree(
        restaurantId
      );

    return catalog?.items || [];
  };

/* =========================================================
   LOCAL CART
========================================================= */

let inMemoryCart = null;
let cartEpoch = 0;

const ORDER_REMARKS_STORAGE_KEY = 'menza_order_remarks';

const clearSessionOrderRemarks = () => {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(ORDER_REMARKS_STORAGE_KEY);
  } catch {}
};

const createEmptyCart = (restaurantId = null, restaurantName = '') => {
  const normalizedRestId =
    Number.isFinite(Number(restaurantId)) && Number(restaurantId) > 0
      ? Number(restaurantId)
      : null;
  return {
    userId: 0,
    deviceId: getDeviceId(),
    restaurantId: normalizedRestId,
    restaurantName: restaurantName ? String(restaurantName).trim() : '',
    items: [],
    itemTotal: 0,
    subTotal: 0,
    discountAmount: 0,
    taxableAmount: 0,
    gstNumber: null,
    hasGst: false,
    cgstPercentage: 0,
    sgstPercentage: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    taxAmount: 0,
    deliveryFee: 0,
    totalAmount: 0,
    platformFee: 0,
    vendorPayoutAmount: 0,
    availableOrderTypes: [],
    hasUnavailableItems: false,
  };
};

const getLocalCart = () => {
  if (inMemoryCart) {
    return inMemoryCart;
  }

  if (
    typeof localStorage !==
    'undefined'
  ) {
    const saved =
      localStorage.getItem(
        'menza_user_cart'
      );

    if (saved) {
      try {
        inMemoryCart =
          JSON.parse(saved);

        return inMemoryCart;
      } catch (error) {}
    }
  }

  inMemoryCart =
    createEmptyCart();

  return inMemoryCart;
};

const saveLocalCart = (cart) => {
  inMemoryCart = cart;

  if (
    typeof localStorage !==
    'undefined'
  ) {
    localStorage.setItem(
      'menza_user_cart',
      JSON.stringify(cart)
    );
  }
};

const recalculateCart = (cart) => {
  const items =
    Array.isArray(cart.items)
      ? cart.items
      : [];

  const subTotal = items.reduce(
    (sum, item) =>
      sum +
      Number(
        item.unitPrice ??
          item.amount ??
          item.price ??
          0
      ) *
        Number(item.quantity || 1),
    0
  );

  const roundedSubTotal =
    Math.round(subTotal * 100) /
    100;

  const discountAmount = Number(cart.discountAmount || 0);
  const taxableAmount = Math.max(0, roundedSubTotal - discountAmount);

  const rawCartGst = cart.gstNumber || cart.GstNumber || null;
  const cleanCartGst = typeof rawCartGst === 'string' && rawCartGst.trim().length > 0 ? rawCartGst.trim() : null;
  const hasGst = Boolean(cleanCartGst);

  const cgstPercentage = hasGst
    ? Number(cart.cgstPercentage !== undefined && cart.cgstPercentage !== null ? cart.cgstPercentage : 2.5)
    : 0;
  const sgstPercentage = hasGst
    ? Number(cart.sgstPercentage !== undefined && cart.sgstPercentage !== null ? cart.sgstPercentage : 2.5)
    : 0;

  const cgstAmount = hasGst
    ? Math.round(taxableAmount * (cgstPercentage / 100) * 100) / 100
    : 0;

  const sgstAmount = hasGst
    ? Math.round(taxableAmount * (sgstPercentage / 100) * 100) / 100
    : 0;

  const taxAmount = hasGst
    ? Math.round(
        (cgstAmount +
          sgstAmount) *
          100
      ) / 100
    : 0;

  const platformFee = Number(cart.platformFee || 0);

  const totalAmount =
    Math.round(
      (taxableAmount +
        taxAmount +
        platformFee) *
        100
    ) / 100;

  return {
    ...cart,
    items,
    itemTotal: roundedSubTotal,
    subTotal: roundedSubTotal,
    discountAmount,
    taxableAmount,
    hasGst,
    cgstPercentage,
    sgstPercentage,
    gstNumber: cleanCartGst,
    cgstAmount,
    sgstAmount,
    taxAmount,
    totalAmount,
    platformFee,
    hasUnavailableItems:
      items.some(
        (item) =>
          item.isAvailable === false
      ),
  };
};

/* =========================================================
   GET CART
========================================================= */

export const getCart = async () => {
  const requestEpoch = cartEpoch;
  const localCart =
    getLocalCart();

  try {
    const res = await api.get(
      '/api/Cart',
      {
        params: {
          deviceId: getDeviceId(),
        },
      }
    );

    // Discard stale server responses if cart was cleared or switched while this request was in flight
    if (requestEpoch !== cartEpoch) {
      return recalculateCart(getLocalCart());
    }

    if (
      res.data &&
      Array.isArray(
        res.data.items
      )
    ) {
      const currentLocalCart = getLocalCart();
      const serverItems =
        res.data.items.map(
          (item) => ({
            itemId:
              item.itemId,

            itemName:
              item.itemName ||
              'Unnamed Dish',

            itemDescription:
              item.itemDescription ||
              '',

            imageUrl:
              getItemImageUrl(
                item.imageUrl,
                item.isVeg !== undefined ? item.isVeg : true
              ),

            quantity:
              Number(
                item.quantity || 1
              ),

            amount:
              Number(
                item.amount || 0
              ),

            unitPrice:
              Number(
                item.unitPrice ??
                  item.amount ??
                  item.price ??
                  0
              ),

            price:
              Number(
                item.price ??
                  item.unitPrice ??
                  item.amount ??
                  0
              ),

            totalAmount:
              Number(
                item.totalAmount ??
                  Number(
                    item.amount || item.unitPrice || item.price || 0
                  ) *
                    Number(
                      item.quantity ||
                        1
                    )
              ),

            variantId:
              item.variantId ||
              null,

            variantName:
              item.variantName ||
              null,

            variantPrice:
              Number(item.variantPrice || 0) > 0
                ? Number(item.variantPrice)
                : undefined,

            modifiers:
              Array.isArray(
                item.modifiers
              )
                ? item.modifiers
                : [],

            cookingInstruction:
              item.cookingInstruction ||
              '',

            isAvailable:
              item.isAvailable !==
              undefined
                ? item.isAvailable
                : true,

            restaurantId:
              item.restaurantId ||
              res.data.restaurantId ||
              0,

            unit:
              item.unit || 1,

            unitName:
              item.unitName ||
              getUnitDescription(item),
          })
        );

      const localRestId = getCartRestaurantId(currentLocalCart);
      const serverRestId = getCartRestaurantId({
        restaurantId: res.data.restaurantId,
        items: serverItems,
      });

      // Prevent stale backend cart items from resurrecting after switching restaurants
      if (
        serverItems.length > 0 &&
        localRestId !== null &&
        serverRestId !== null &&
        serverRestId !== localRestId
      ) {
        return clearCart({
          restaurantId: localRestId,
          restaurantName: currentLocalCart.restaurantName || '',
        });
      }

      // Preserve the active empty restaurant binding when the server cart is empty
      if (serverItems.length === 0 && localRestId !== null && serverRestId === null) {
        const syncedEmpty = createEmptyCart(localRestId, currentLocalCart.restaurantName || '');
        saveLocalCart(syncedEmpty);
        return syncedEmpty;
      }

      const availableOrderTypes =
        Array.isArray(res.data.availableOrderTypes) && res.data.availableOrderTypes.length > 0
          ? res.data.availableOrderTypes
          : currentLocalCart.availableOrderTypes || [];

      const rawServerGst = res.data.gstNumber ?? currentLocalCart.gstNumber ?? null;
      const cleanServerGst = typeof rawServerGst === 'string' && rawServerGst.trim().length > 0 ? rawServerGst.trim() : null;
      const hasServerGst = Boolean(cleanServerGst);

      const updated =
        recalculateCart({
          ...currentLocalCart,
          ...res.data,
          restaurantId: serverRestId ?? localRestId ?? null,
          items: serverItems,
          gstNumber: cleanServerGst,
          cgstPercentage: hasServerGst ? Number(res.data.cgstPercentage ?? currentLocalCart.cgstPercentage ?? 2.5) : 0,
          sgstPercentage: hasServerGst ? Number(res.data.sgstPercentage ?? currentLocalCart.sgstPercentage ?? 2.5) : 0,
          cgstAmount: hasServerGst ? res.data.cgstAmount : 0,
          sgstAmount: hasServerGst ? res.data.sgstAmount : 0,
          availableOrderTypes,
        });

      saveLocalCart(updated);

      return updated;
    }
  } catch (error) {
    console.log(
      'Cart server sync unavailable:',
      error?.message
    );
  }

  return recalculateCart(
    getLocalCart()
  );
};

/* =========================================================
   ADD TO CART
========================================================= */

export const addToCart = async (
  restaurantId,
  itemId,
  quantity = 1,
  options = {}
) => {
  const targetRestId = Number(restaurantId) || 1;
  const targetRestName = options.restaurantName || options.item?.restaurantName || '';
  const switchCheck = resolveCartRestaurantSwitch(getLocalCart(), targetRestId);
  const baseCart = switchCheck.shouldReset
    ? createEmptyCart(targetRestId, targetRestName)
    : getLocalCart();

  if (switchCheck.shouldReset) {
    cartEpoch += 1;
    clearSessionOrderRemarks();
    saveLocalCart(baseCart);
  }

  const currentItems = [
    ...(baseCart.items || []),
  ];

  const itemInfo =
    options.item || {};

  const existingIndex =
    currentItems.findIndex(
      (item) =>
        Number(item.itemId) ===
        Number(itemId)
    );

  const unitPrice =
    Number(
      itemInfo.price ??
        itemInfo.amount ??
        options.price ??
        options.amount ??
        0
    );

  const itemName =
    itemInfo.itemName ||
    options.itemName ||
    `Dish #${itemId}`;

  const isItemVeg =
    itemInfo.isVeg !== undefined
      ? itemInfo.isVeg
      : options.isVeg !== undefined
      ? options.isVeg
      : true;

  const imageUrl =
    getItemImageUrl(
      itemInfo.imageUrl ||
        options.imageUrl ||
        '',
      isItemVeg
    );

  const unitName =
    itemInfo.unitName ||
    itemInfo.unitDescription ||
    options.unitName ||
    options.unitDescription ||
    getUnitDescription(itemInfo || options);

  const unitId = Number(
    itemInfo.unit ||
      itemInfo.unitId ||
      options.unit ||
      options.unitId ||
      1
  );

  const finalQuantity = Number(quantity || 1);

  if (existingIndex >= 0) {
    const oldItem =
      currentItems[
        existingIndex
      ];

    const newQty =
      Number(oldItem.quantity || 1) +
      Number(quantity);

    currentItems[
      existingIndex
    ] = {
      ...oldItem,
      quantity: newQty,
      unitName: oldItem.unitName || unitName,
      unitDescription: oldItem.unitDescription || unitName,
      totalAmount:
        Number(
          oldItem.unitPrice ||
            oldItem.amount ||
            unitPrice
        ) * newQty,
    };
  } else {
    currentItems.push({
      itemId:
        Number(itemId),

      itemName,

      itemDescription:
        itemInfo.description ||
        options.description ||
        '',

      imageUrl,

      quantity:
        finalQuantity,

      unitName,

      unitDescription:
        unitName,

      unit:
        unitId,

      unitId,

      unitPrice,

      price:
        unitPrice,

      amount:
        unitPrice,

      totalAmount:
        unitPrice *
        finalQuantity,

      variantId:
        options.variantId ||
        itemInfo.variantId ||
        null,

      variantName:
        options.variantName ||
        itemInfo.variantName ||
        null,

      variantPrice:
        Number(
          options.variantPrice ||
            itemInfo.variantPrice ||
            0
        ) > 0
          ? Number(options.variantPrice || itemInfo.variantPrice)
          : undefined,

      modifiers:
        Array.isArray(
          options.modifiers ||
            itemInfo.modifiers
        )
          ? options.modifiers ||
            itemInfo.modifiers
          : [],

      cookingInstruction:
        options.cookingInstruction ||
        '',

      isVeg:
        isItemVeg,

      isAvailable: true,

      restaurantId:
        Number(restaurantId) || 1,
    });
  }

  const updatedCart =
    recalculateCart({
      ...baseCart,
      restaurantId: targetRestId,
      restaurantName:
        targetRestName ||
        baseCart.restaurantName ||
        '',
      items:
        currentItems,
    });

  saveLocalCart(
    updatedCart
  );

  /* Background server sync */
  try {
    await api.post(
      '/api/Cart/add',
      {
        restaurantId: targetRestId,

        itemId:
          Number(itemId),

        quantity:
          finalQuantity,

        unitName,

        unitId,

        unit:
          unitId,

        variantId:
          options.variantId ||
          null,

        modifierIds:
          options.modifierIds ||
          null,

        cookingInstruction:
          options.cookingInstruction ||
          null,

        deviceId:
          getDeviceId(),
      }
    );
  } catch (error) {
    console.log(
      'Cart add server sync failed:',
      error?.message
    );
  }

  return updatedCart;
};

/* =========================================================
   UPDATE CART QUANTITY
========================================================= */

export const updateCartQuantity =
  async (
    itemId,
    quantity,
    options = {}
  ) => {
    const localCart =
      getLocalCart();

    let items = [
      ...(localCart.items || []),
    ];

    const note =
      typeof options === 'string'
        ? options
        : options?.cookingInstruction ??
          null;

    if (
      Number(quantity) <= 0
    ) {
      items =
        items.filter(
          (item) =>
            Number(item.itemId) !==
            Number(itemId)
        );
    } else {
      items =
        items.map((item) => {
          if (
            Number(item.itemId) ===
            Number(itemId)
          ) {
            const newQty =
              Number(quantity);

            return {
              ...item,
              quantity:
                newQty,
              totalAmount:
                Number(
                  item.unitPrice ||
                    item.amount ||
                    0
                ) * newQty,
              cookingInstruction:
                note !== null
                  ? note
                  : item.cookingInstruction,
            };
          }

          return item;
        });
    }

    const updated =
      recalculateCart({
        ...localCart,
        items,
      });

    saveLocalCart(updated);

    try {
      if (
        Number(quantity) <= 0
      ) {
        await api.delete(
          `/api/Cart/remove/${itemId}`,
          {
            params: {
              deviceId:
                getDeviceId(),
            },
          }
        );
      } else {
        await api.put(
          '/api/Cart/update-quantity',
          {
            itemId:
              Number(itemId),

            quantity:
              Number(quantity),

            cookingInstruction:
              note,

            deviceId:
              getDeviceId(),
          }
        );
      }
    } catch (error) {
      console.log(
        'Cart quantity sync failed:',
        error?.message
      );
    }

    return updated;
  };

/* =========================================================
   REMOVE CART ITEM
========================================================= */

export const removeFromCart =
  async (itemId) => {
    const cart =
      getLocalCart();

    const items =
      (cart.items || [])
        .filter(
          (item) =>
            Number(item.itemId) !==
            Number(itemId)
        );

    const updated =
      recalculateCart({
        ...cart,
        items,
      });

    saveLocalCart(updated);

    try {
      await api.delete(
        `/api/Cart/remove/${itemId}`,
        {
          params: {
            deviceId:
              getDeviceId(),
          },
        }
      );
    } catch (error) {
      console.log(
        'Cart remove sync failed:',
        error?.message
      );
    }

    return updated;
  };

/* =========================================================
   CLEAR CART
========================================================= */

export const clearCart =
  async (options = {}) => {
    const {
      restaurantId = null,
      restaurantName = '',
      clearRemarks = true,
    } = options || {};

    cartEpoch += 1;
    const cleared = createEmptyCart(restaurantId, restaurantName);
    saveLocalCart(cleared);

    if (clearRemarks) {
      clearSessionOrderRemarks();
    }

    try {
      await api.delete(
        '/api/Cart/clear',
        {
          params: {
            deviceId:
              getDeviceId(),
          },
        }
      );
    } catch (error) {
      console.log(
        'Cart clear server sync failed:',
        error?.message
      );
    }

    return cleared;
  };

/**
 * Enforces the strict one-restaurant-per-cart rule when entering or scanning a restaurant.
 * - Same restaurantId: preserves existing cart items and totals.
 * - Different restaurantId (or stale metadata from another store): clears items, resets all
 *   calculated amounts & remarks, rebinds cart to the new restaurantId, and clears backend cart.
 */
export const ensureCartForRestaurant = async (
  targetRestaurantId,
  targetRestaurantName = ''
) => {
  const targetRestId = Number(targetRestaurantId ?? 0);
  const currentCart = getLocalCart();

  if (!Number.isFinite(targetRestId) || targetRestId <= 0) {
    return {
      cart: recalculateCart(currentCart),
      wasCleared: false,
      previousRestaurantId: null,
      previousRestaurantName: '',
    };
  }

  const decision = resolveCartRestaurantSwitch(currentCart, targetRestId);
  const hadItems = Array.isArray(currentCart.items) && currentCart.items.length > 0;

  if (decision.shouldReset) {
    const clearedCart = await clearCart({
      restaurantId: targetRestId,
      restaurantName: targetRestaurantName,
      clearRemarks: true,
    });
    return {
      cart: clearedCart,
      wasCleared: hadItems,
      previousRestaurantId: decision.existingRestaurantId,
      previousRestaurantName: decision.existingRestaurantName || '',
    };
  }

  // Same restaurant (or fresh empty cart): bind metadata without touching items/totals
  const nextName = targetRestaurantName || currentCart.restaurantName || '';
  if (currentCart.restaurantId !== targetRestId || (nextName && currentCart.restaurantName !== nextName)) {
    const bound = recalculateCart({
      ...currentCart,
      restaurantId: targetRestId,
      restaurantName: nextName,
    });
    saveLocalCart(bound);
    return {
      cart: bound,
      wasCleared: false,
      previousRestaurantId: decision.existingRestaurantId,
      previousRestaurantName: '',
    };
  }

  return {
    cart: recalculateCart(currentCart),
    wasCleared: false,
    previousRestaurantId: decision.existingRestaurantId,
    previousRestaurantName: '',
  };
};

/* =========================================================
   LOCAL ORDERS
========================================================= */

export const getSavedActiveOrder = () => {
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem('menza_active_order');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && (parsed.id || parsed.orderId || parsed.Id || parsed.OrderId)) {
          return parsed;
        }
      }
    } catch (e) {}

    try {
      const rawPending = localStorage.getItem('pending_cf_order_latest');
      if (rawPending) {
        const parsed = JSON.parse(rawPending);
        if (parsed && (parsed.id || parsed.orderId || parsed.Id || parsed.OrderId)) {
          return parsed;
        }
      }
    } catch (e) {}

    try {
      const saved = localStorage.getItem('menza_local_orders');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const nonTerminal = parsed.find(
            (o) => o && !['Cancelled', 'Settled', 'Completed'].includes(o.orderStatus || o.status)
          );
          if (nonTerminal && (nonTerminal.id || nonTerminal.orderId || nonTerminal.Id || nonTerminal.OrderId)) {
            return nonTerminal;
          }
        }
      }
    } catch (e) {}
  }
  return null;
};

export const getLocalOrders = () => {
  let list = [];
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem('menza_local_orders');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch (error) {}

    try {
      const activeSaved = localStorage.getItem('menza_active_order');
      if (activeSaved) {
        const activeOrd = JSON.parse(activeSaved);
        const activeId = Number(activeOrd?.id || activeOrd?.orderId || activeOrd?.Id || activeOrd?.OrderId);
        if (activeId) {
          const exists = list.some(
            (o) => Number(o?.id || o?.orderId || o?.Id || o?.OrderId) === activeId
          );
          if (!exists) {
            list.unshift(activeOrd);
          }
        }
      }
    } catch (error) {}

    try {
      const pendingRaw = localStorage.getItem('pending_cf_order_latest');
      if (pendingRaw) {
        const pendingOrd = JSON.parse(pendingRaw);
        const pendingId = Number(pendingOrd?.id || pendingOrd?.orderId || pendingOrd?.Id || pendingOrd?.OrderId);
        if (pendingId) {
          const exists = list.some(
            (o) => Number(o?.id || o?.orderId || o?.Id || o?.OrderId) === pendingId
          );
          if (!exists) {
            list.unshift(pendingOrd);
          }
        }
      }
    } catch (error) {}
  }

  return list;
};

export const saveLocalOrders = (orders) => {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(
      'menza_local_orders',
      JSON.stringify(orders)
    );

    try {
      const activeSaved = localStorage.getItem('menza_active_order');
      if (activeSaved) {
        const activeOrd = JSON.parse(activeSaved);
        const activeId = Number(activeOrd?.id || activeOrd?.orderId || activeOrd?.Id || activeOrd?.OrderId);
        const match = orders.find(
          (o) => Number(o?.id || o?.orderId || o?.Id || o?.OrderId) === activeId
        );
        if (match) {
          localStorage.setItem('menza_active_order', JSON.stringify({ ...activeOrd, ...match }));
        }
      }
    } catch (e) {}
  }
};

export const updateLocalOrderStatus = (orderId, orderStatus = null, kitchenStatus = null) => {
  if (!orderId) return;
  const numId = Number(orderId);
  const orders = getLocalOrders();
  let changed = false;
  const updatedOrders = orders.map((o) => {
    if (Number(o.id || o.orderId) === numId) {
      changed = true;
      const targetOrderStatus = orderStatus || o.orderStatus;
      let targetKitchenStatus = kitchenStatus || o.kitchenStatus;
      const stLower = String(targetOrderStatus || '').toLowerCase();
      if (stLower.includes('serve') || stLower.includes('deliver') || stLower.includes('complete') || stLower.includes('settled')) {
        targetKitchenStatus = 'Served';
      }
      return {
        ...o,
        orderStatus: targetOrderStatus,
        kitchenStatus: targetKitchenStatus,
      };
    }
    return o;
  });
  if (changed) {
    saveLocalOrders(updatedOrders);
  }
};

/* =========================================================
   NORMALIZE ORDER
   VERY IMPORTANT FOR TRACKER
========================================================= */

const extractOrderGstCompliance = (source, baseSubtotal, discountAmount = 0) => {
  const isHomeDelivery = Boolean(
    source.isHomeDelivery ||
      source.IsHomeDelivery ||
      Number(source.orderTypeId ?? source.OrderTypeId) === 3 ||
      Number(source.deliveryFee ?? source.DeliveryFee ?? 0) > 0 ||
      String(source.deliveryType || source.DeliveryType || '')
        .toLowerCase()
        .includes('delivery')
  );

  const rawGst = source.gstNumber || source.GstNumber || null;
  const cleanGst = typeof rawGst === 'string' && rawGst.trim().length > 0 ? rawGst.trim() : null;

  const explicitCgst = Number(source.cgstAmount ?? source.CgstAmount ?? source.cgst ?? 0);
  const explicitSgst = Number(source.sgstAmount ?? source.SgstAmount ?? source.sgst ?? 0);
  const explicitCgstPct =
    source.cgstPercentage ??
    source.CgstPercentage ??
    source.foodCgstPercentage ??
    source.FoodCgstPercentage;
  const explicitSgstPct =
    source.sgstPercentage ??
    source.SgstPercentage ??
    source.foodSgstPercentage ??
    source.FoodSgstPercentage;
  const hasFoodGst = Boolean(cleanGst);

  const cgstPercentage = hasFoodGst
    ? Number(explicitCgstPct !== undefined && explicitCgstPct !== null ? explicitCgstPct : 2.5)
    : 0;
  const sgstPercentage = hasFoodGst
    ? Number(explicitSgstPct !== undefined && explicitSgstPct !== null ? explicitSgstPct : 2.5)
    : 0;

  const taxableFoodBase = Math.max(0, Number(baseSubtotal || 0) - Number(discountAmount || 0));
  const cgstAmount = hasFoodGst
    ? Number(
        source.cgstAmount ??
          source.CgstAmount ??
          source.cgst ??
          Math.round(taxableFoodBase * (cgstPercentage / 100) * 100) / 100
      )
    : 0;
  const sgstAmount = hasFoodGst
    ? Number(
        source.sgstAmount ??
          source.SgstAmount ??
          source.sgst ??
          Math.round(taxableFoodBase * (sgstPercentage / 100) * 100) / 100
      )
    : 0;
  const foodTaxAmount = Math.round((cgstAmount + sgstAmount) * 100) / 100;

  const deliveryFee = isHomeDelivery ? Number(source.deliveryFee ?? source.DeliveryFee ?? 0) : 0;
  // Never calculate or carry delivery GST when the restaurant has no GST number.
  const deliveryGstAmount = isHomeDelivery && hasFoodGst
    ? Number(source.deliveryGstAmount ?? source.DeliveryGstAmount ?? 0)
    : 0;
  const deliveryCgstAmount = isHomeDelivery && hasFoodGst
    ? Number(source.deliveryCgstAmount ?? source.DeliveryCgstAmount ?? 0)
    : 0;
  const deliverySgstAmount = isHomeDelivery && hasFoodGst
    ? Number(source.deliverySgstAmount ?? source.DeliverySgstAmount ?? 0)
    : 0;
  const deliveryIgstAmount = isHomeDelivery && hasFoodGst
    ? Number(source.deliveryIgstAmount ?? source.DeliveryIgstAmount ?? 0)
    : 0;
  const deliveryGstPercentage = isHomeDelivery && hasFoodGst
    ? Number(source.deliveryGstPercentage ?? source.DeliveryGstPercentage ?? (deliveryGstAmount > 0 ? 18 : 0))
    : 0;

  const platformFee = isHomeDelivery ? Number(source.platformFee ?? source.PlatformFee ?? 0) : 0;
  const platformFeeGstAmount = isHomeDelivery
    ? Number(source.platformFeeGstAmount ?? source.PlatformFeeGstAmount ?? 0)
    : 0;
  const platformFeeCgstAmount = isHomeDelivery
    ? Number(source.platformFeeCgstAmount ?? source.PlatformFeeCgstAmount ?? 0)
    : 0;
  const platformFeeSgstAmount = isHomeDelivery
    ? Number(source.platformFeeSgstAmount ?? source.PlatformFeeSgstAmount ?? 0)
    : 0;
  const platformFeeIgstAmount = isHomeDelivery
    ? Number(source.platformFeeIgstAmount ?? source.PlatformFeeIgstAmount ?? 0)
    : 0;
  const platformFeeGstPercentage = isHomeDelivery
    ? Number(
        source.platformFeeGstPercentage ??
          source.PlatformFeeGstPercentage ??
          (platformFeeGstAmount > 0 ? 18 : 0)
      )
    : 0;

  const rawComputedTotal =
    Math.round(
      (taxableFoodBase +
        foodTaxAmount +
        deliveryFee +
        deliveryGstAmount +
        platformFee +
        platformFeeGstAmount) *
        100
    ) / 100;
  const roundedComputedTotal = Math.floor(rawComputedTotal + 0.5 + 1e-9);

  const explicitTotal = Number(source.totalAmount ?? source.TotalAmount ?? 0);
  const totalAmount = explicitTotal > 0 ? explicitTotal : roundedComputedTotal;

  // Every bill / invoice is issued strictly by the respective restaurant.
  const isEcoSection95 = false;
  const collectorType = 'RESTAURANT_DIRECT';
  const platformGstin = null;

  const resolvedInvoiceNumber =
    source.invoiceNumber ||
    source.InvoiceNumber ||
    source.foodInvoiceNumber ||
    source.FoodInvoiceNumber ||
    null;

  return {
    isHomeDelivery,
    cleanGst,
    hasFoodGst,
    cgstPercentage,
    sgstPercentage,
    foodCgstPercentage: Number(source.foodCgstPercentage ?? source.FoodCgstPercentage ?? cgstPercentage),
    foodSgstPercentage: Number(source.foodSgstPercentage ?? source.FoodSgstPercentage ?? sgstPercentage),
    cgstAmount,
    sgstAmount,
    foodTaxAmount,
    deliveryFee,
    deliveryGstAmount,
    deliveryCgstAmount,
    deliverySgstAmount,
    deliveryIgstAmount,
    deliveryGstPercentage,
    platformFee,
    platformFeeGstAmount,
    platformFeeCgstAmount,
    platformFeeSgstAmount,
    platformFeeIgstAmount,
    platformFeeGstPercentage,
    totalAmount,
    collectorType,
    isEcoSection95: false,
    ecoGstNumber: null,
    placeOfSupplyStateCode: source.placeOfSupplyStateCode || source.PlaceOfSupplyStateCode || null,
    deliveryState: source.deliveryState || source.DeliveryState || null,
    deliveryStateCode: source.deliveryStateCode || source.DeliveryStateCode || null,
    invoiceNumber: resolvedInvoiceNumber,
    foodInvoiceNumber: source.foodInvoiceNumber || source.FoodInvoiceNumber || resolvedInvoiceNumber,
    platformInvoiceNumber: null,
    platformLegalName: null,
    platformGstin: null,
    platformStateCode: null,
    platformStateName: null,
    platformAddress: null,
  };
};

export const normalizeOrder = (
  order
) => {
  if (!order) {
    return null;
  }

  const rawItems =
    (Array.isArray(order.items) && order.items.length > 0)
      ? order.items
      : (Array.isArray(order.orderItems) && order.orderItems.length > 0)
      ? order.orderItems
      : (Array.isArray(order.OrderItems) && order.OrderItems.length > 0)
      ? order.OrderItems
      : (Array.isArray(order.Items) && order.Items.length > 0)
      ? order.Items
      : (Array.isArray(order.orderDetails) && order.orderDetails.length > 0)
      ? order.orderDetails
      : (Array.isArray(order.OrderDetails) && order.OrderDetails.length > 0)
      ? order.OrderDetails
      : Array.isArray(order.items)
      ? order.items
      : [];

  const normalizedItems =
    rawItems.map(
      (item) => {
        const quantity =
          Number(
            item.quantity || 1
          );

        const amount =
          Number(
            item.amount ??
              item.unitPrice ??
              item.price ??
              0
          );

        return {
          itemId:
            item.itemId,

          itemName:
            item.itemName ||
            item.name ||
            'Dish Item',

          quantity,

          amount,

          unitPrice:
            amount,

          unitName:
            item.unitName ||
            item.unit ||
            null,

          totalAmount:
            Number(
              item.totalAmount ??
                amount *
                  quantity
            ),

          cookingInstruction:
            item.cookingInstruction ||
            null,

          preparationTimeMinutes:
            item.preparationTimeMinutes !== undefined && item.preparationTimeMinutes !== null
              ? Number(item.preparationTimeMinutes)
              : item.PreparationTimeMinutes !== undefined && item.PreparationTimeMinutes !== null
              ? Number(item.PreparationTimeMinutes)
              : undefined,
        };
      }
    );

  const calculatedSubtotal =
    normalizedItems.reduce(
      (sum, item) =>
        sum +
        (item.totalAmount > 0 ? item.totalAmount : item.amount * item.quantity),
      0
    );

  const effectiveSubtotal =
    Number(
      (order.subTotal > 0 ? order.subTotal : null) ??
      (order.orderAmount > 0 ? order.orderAmount : null) ??
      (order.itemTotal > 0 ? order.itemTotal : null) ??
      calculatedSubtotal
    ) || 0;

  const discountAmount = Number(order.discountAmount ?? order.DiscountAmount ?? 0);
  const gstMeta = extractOrderGstCompliance(order, effectiveSubtotal, discountAmount);
  const cleanOrderGst = gstMeta.cleanGst;
  const hasOrderGst = gstMeta.hasFoodGst;
  const orderCgstRate = gstMeta.cgstPercentage;
  const orderSgstRate = gstMeta.sgstPercentage;
  const cgst = gstMeta.cgstAmount;
  const sgst = gstMeta.sgstAmount;
  const deliveryFee = gstMeta.deliveryFee;
  const deliveryGstAmount = gstMeta.deliveryGstAmount;
  const platformFee = gstMeta.platformFee;
  const calculatedTotal = gstMeta.totalAmount;

  const rawPaymentMode = (order.paymentMode || order.PaymentMode || order.paymentMethod || order.PaymentMethod || order.paymentType || order.PaymentType || '').toString();
  const isOnline =
    rawPaymentMode.toUpperCase().includes('ONLINE') ||
    rawPaymentMode.toUpperCase().includes('CASHFREE') ||
    rawPaymentMode.toUpperCase().includes('RAZORPAY') ||
    rawPaymentMode.toUpperCase().includes('UPI') ||
    order.isOnline === true;
  const paymentStatus = order.paymentStatus || order.PaymentStatus || (isOnline ? 'Paid' : 'Pending');
  const isRazorpayMode = rawPaymentMode.toUpperCase().includes('RAZORPAY') || Boolean(order.razorpayOrderId || order.razorpayPaymentId);
  const paymentType = order.paymentType || order.PaymentType || (isRazorpayMode ? 'ONLINE_RAZORPAY' : (isOnline ? 'Cashfree Online' : 'Counter Cash'));
  const paymentMode = order.paymentMode || order.PaymentMode || order.paymentMethod || order.PaymentMethod || (isRazorpayMode ? 'RAZORPAY' : (isOnline ? 'ONLINE' : 'CASH'));
  const isHomeDelivery = gstMeta.isHomeDelivery;
  const orderTypeIdNum = Number(order.orderTypeId ?? order.OrderTypeId ?? (order.tableId ? 1 : 0));
  const resolvedDefaultDeliveryType =
    isHomeDelivery || orderTypeIdNum === 3
      ? 'Delivery'
      : orderTypeIdNum === 2
      ? 'Takeaway'
      : orderTypeIdNum === 1 || orderTypeIdNum === 4 || order.tableId
      ? 'Dine-In'
      : 'Takeaway';
  const deliveryType = order.deliveryType || resolvedDefaultDeliveryType;
  let orderStatus = order.orderStatus || order.status || (isOnline ? 'Confirmed' : 'Placed');

  // If order status is missing, default based on payment
  if (!orderStatus) {
    orderStatus = isOnline ? 'Confirmed' : 'Placed';
  }

  const isSettled = resolveOrderSettledState({
    ...order,
    orderStatus,
    paymentStatus,
    deliveryType,
    isOnline,
  });

  const isPaidState = ['paid', 'success', 'captured', 'completed'].includes(String(paymentStatus).trim().toLowerCase());
  const requiresCashierConfirmation = !isOnline && !isPaidState && !isSettled && (orderStatus === 'Placed' || orderStatus === 'Pending');

  return {
    ...order,

    id:
      Number(order.id || order.orderId || order.Id || order.OrderId),

    orderId:
      order.orderId ||
      order.OrderId ||
      Number(order.id || order.orderId || order.Id || order.OrderId),

    orderStatus,

    kitchenStatus: (() => {
      // Kitchen status resolves to server status or order status

      const rawKitchen =
        order.kitchenStatus ||
        order.KitchenStatus ||
        order.kitchenOrderStatus ||
        order.KitchenOrderStatus ||
        null;

      const stLower = String(orderStatus || '').toLowerCase();
      // If the master order status is already Served, Delivered, Completed, or Settled, the kitchen CANNOT be Pending
      if (stLower.includes('serve') || stLower.includes('deliver') || stLower.includes('complete') || stLower.includes('settled')) {
        return 'Served';
      }

      if (rawKitchen) {
        const rawLower = String(rawKitchen).toLowerCase();
        if (rawLower.includes('serve') || rawLower.includes('deliver') || rawLower.includes('complete') || rawLower.includes('settled')) return 'Served';
        if (rawLower.includes('ready')) return 'Ready';
        if (rawLower.includes('prep') || rawLower.includes('cook') || rawLower.includes('kitchen')) return 'Preparing';
        if (stLower.includes('ready')) return 'Ready';
        if (stLower.includes('prep') || stLower.includes('cook') || stLower.includes('kitchen')) return 'Preparing';
        if (rawLower.includes('pending') || rawLower.includes('placed') || rawLower.includes('new') || rawLower.includes('created')) {
          if (stLower.includes('confirm')) return 'Confirmed';
          return 'Pending';
        }
        return rawKitchen;
      }

      if (stLower.includes('ready')) return 'Ready';
      if (stLower.includes('prep') || stLower.includes('cook') || stLower.includes('kitchen')) return 'Preparing';
      if (stLower.includes('confirm')) return 'Confirmed';

      if (typeof localStorage !== 'undefined') {
        try {
          const savedRaw = localStorage.getItem('menza_active_order');
          if (savedRaw) {
            const parsed = JSON.parse(savedRaw);
            if (Number(parsed?.id || parsed?.orderId) === Number(order.id || order.orderId) && parsed.kitchenStatus) {
              const savedLower = String(parsed.kitchenStatus).toLowerCase();
              if (savedLower.includes('serve') || savedLower.includes('deliver') || savedLower.includes('complete') || savedLower.includes('settled')) return 'Served';
              return parsed.kitchenStatus;
            }
          }
        } catch {}
      }
      return null;
    })(),

    paymentStatus,

    paymentMode,

    paymentType,

    deliveryType,

    isOnline,

    isSettled,

    requiresCashierConfirmation,

    tableName:
      order.tableName ||
      (order.tableId
        ? `Table #${order.tableId}`
        : isHomeDelivery || orderTypeIdNum === 3
        ? 'Home Delivery'
        : orderTypeIdNum === 2
        ? 'Self Pickup'
        : 'Dine-In'),

    tableId:
      order.tableId
        ? Number(order.tableId)
        : null,

    items:
      normalizedItems,

    itemTotal:
      effectiveSubtotal,

    subTotal:
      effectiveSubtotal,

    orderAmount:
      effectiveSubtotal,

    cgstAmount:
      cgst,

    sgstAmount:
      sgst,

    taxAmount:
      hasOrderGst
        ? Number(
            order.taxAmount ??
              order.TaxAmount ??
              gstMeta.foodTaxAmount
          )
        : 0,

    totalAmount:
      calculatedTotal,

    gstNumber:
      cleanOrderGst,

    hasGst:
      hasOrderGst,

    cgstPercentage:
      hasOrderGst ? orderCgstRate : 0,

    sgstPercentage:
      hasOrderGst ? orderSgstRate : 0,

    foodCgstPercentage: gstMeta.foodCgstPercentage,
    foodSgstPercentage: gstMeta.foodSgstPercentage,

    isHomeDelivery,
    deliveryFee,
    deliveryGstAmount,
    deliveryCgstAmount: gstMeta.deliveryCgstAmount,
    deliverySgstAmount: gstMeta.deliverySgstAmount,
    deliveryIgstAmount: gstMeta.deliveryIgstAmount,
    deliveryGstPercentage: gstMeta.deliveryGstPercentage,
    platformFee,
    platformFeeGstAmount: gstMeta.platformFeeGstAmount,
    platformFeeCgstAmount: gstMeta.platformFeeCgstAmount,
    platformFeeSgstAmount: gstMeta.platformFeeSgstAmount,
    platformFeeIgstAmount: gstMeta.platformFeeIgstAmount,
    platformFeeGstPercentage: gstMeta.platformFeeGstPercentage,
    collectorType: gstMeta.collectorType,
    isEcoSection95: gstMeta.isEcoSection95,
    ecoGstNumber: gstMeta.ecoGstNumber,
    placeOfSupplyStateCode: gstMeta.placeOfSupplyStateCode,
    deliveryState: gstMeta.deliveryState,
    deliveryStateCode: gstMeta.deliveryStateCode,
    invoiceNumber: gstMeta.invoiceNumber,
    foodInvoiceNumber: gstMeta.foodInvoiceNumber,
    platformInvoiceNumber: gstMeta.platformInvoiceNumber,
    platformLegalName: gstMeta.platformLegalName,
    platformGstin: gstMeta.platformGstin,
    platformStateCode: gstMeta.platformStateCode,
    platformStateName: gstMeta.platformStateName,
    platformAddress: gstMeta.platformAddress,
    deliveryAddress: order.deliveryAddress || order.DeliveryAddress || null,
    fssaiNumber: order.fssaiNumber || order.FssaiNumber || order.fssaiLicenseNumber || null,
    stateCode: order.stateCode || order.StateCode || null,

    paymentOrderId:
      order.paymentOrderId ||
      order.razorpayOrderId ||
      order.cashfreeOrderId ||
      null,

    cashfreeOrderId:
      order.cashfreeOrderId ||
      (!isRazorpayMode ? order.paymentOrderId : null) ||
      null,

    razorpayOrderId:
      order.razorpayOrderId ||
      (isRazorpayMode ? order.paymentOrderId : null) ||
      null,

    razorpayPaymentId:
      order.razorpayPaymentId ||
      order.transactionId ||
      null,

    createdDateUtc:
      order.createdDateUtc ||
      order.CreatedDateUtc ||
      order.createdAt ||
      order.createdOn ||
      order.orderDate ||
      null,

    estimatedPickupTime:
      order.estimatedPickupTime ||
      order.EstimatedPickupTime ||
      null,

    pickupToken:
      order.pickupToken ||
      order.PickupToken ||
      null,

    tokenNumber:
      order.tokenNumber ??
      order.TokenNumber ??
      null,

    handoverOtp:
      order.handoverOtp ||
      order.HandoverOtp ||
      null,

    isHandoverOtpVerified:
      order.isHandoverOtpVerified !== undefined
        ? Boolean(order.isHandoverOtpVerified)
        : order.IsHandoverOtpVerified !== undefined
        ? Boolean(order.IsHandoverOtpVerified)
        : false,

    requiresHandoverOtp:
      order.requiresHandoverOtp !== undefined
        ? Boolean(order.requiresHandoverOtp)
        : order.RequiresHandoverOtp !== undefined
        ? Boolean(order.RequiresHandoverOtp)
        : false,

    preparationTimeMinutes:
      order.preparationTimeMinutes !== undefined && order.preparationTimeMinutes !== null
        ? Number(order.preparationTimeMinutes)
        : order.PreparationTimeMinutes !== undefined && order.PreparationTimeMinutes !== null
        ? Number(order.PreparationTimeMinutes)
        : undefined,

    isKitchenActive:
      order.isKitchenActive !== undefined
        ? Boolean(order.isKitchenActive)
        : order.IsKitchenActive !== undefined
        ? Boolean(order.IsKitchenActive)
        : order.isLiveKitchenStatusEnabled !== undefined
        ? Boolean(order.isLiveKitchenStatusEnabled)
        : order.IsLiveKitchenStatusEnabled !== undefined
        ? Boolean(order.IsLiveKitchenStatusEnabled)
        : true,

    isLiveKitchenStatusEnabled:
      order.isKitchenActive !== undefined
        ? Boolean(order.isKitchenActive)
        : order.IsKitchenActive !== undefined
        ? Boolean(order.IsKitchenActive)
        : order.isLiveKitchenStatusEnabled !== undefined
        ? Boolean(order.isLiveKitchenStatusEnabled)
        : order.IsLiveKitchenStatusEnabled !== undefined
        ? Boolean(order.IsLiveKitchenStatusEnabled)
        : true,

    deviceId:
      order.deviceId ||
      getDeviceId(),
  };
};

/* =========================================================
   PLACE ORDER
========================================================= */

export const placeOrder =
  async (orderPayload) => {
    const rateLimitIdentifier =
      orderPayload?.tableId ||
      orderPayload?.mobileNumber ||
      getDeviceId();
    consumeRateLimit('PLACE_ORDER', rateLimitIdentifier);

    const orders =
      getLocalOrders();

    const nextId =
      orders.length > 0
        ? Math.max(
            ...orders.map(
              (o) =>
                Number(o.id) ||
                0
            )
          ) + 1
        : 1001;

    const rawItems =
      Array.isArray(
        orderPayload.items
      )
        ? orderPayload.items
        : [];

    const normalizedItems =
      rawItems.map(
        (item) => {
          const quantity =
            Number(
              item.quantity || 1
            );

          const amount =
            Number(
              item.amount ??
                item.unitPrice ??
                item.price ??
                0
            );

          return {
            itemId:
              item.itemId,

            itemName:
              item.itemName ||
              item.name ||
              'Dish Item',

            quantity,

            amount,

            unitPrice:
              amount,

            totalAmount:
              amount *
              quantity,

            cookingInstruction:
              item.cookingInstruction ||
              null,
          };
        }
      );

    const itemsTotal =
      normalizedItems.reduce(
        (sum, item) =>
          sum +
          item.amount *
            item.quantity,
        0
      );

    const orderDiscount = Number(orderPayload.discountAmount ?? 0);
    const directGstMeta = extractOrderGstCompliance(orderPayload, itemsTotal, orderDiscount);
    const cleanDirectGst = directGstMeta.cleanGst;
    const hasDirectGst = directGstMeta.hasFoodGst;
    const directCgstRate = directGstMeta.cgstPercentage;
    const directSgstRate = directGstMeta.sgstPercentage;
    const cgst = directGstMeta.cgstAmount;
    const sgst = directGstMeta.sgstAmount;
    const orderDeliveryFee = directGstMeta.deliveryFee;
    const orderDeliveryGst = directGstMeta.deliveryGstAmount;
    const orderPlatformFee = directGstMeta.platformFee;
    const grandTotal = directGstMeta.totalAmount;

    const backendItems = normalizedItems.map((item) => {
      const price = Number(item.price ?? item.unitPrice ?? item.amount ?? 0);
      const quantity = Number(item.quantity || 1);
      const totalAmount = Number(item.totalAmount ?? (price * quantity));

      return {
        itemId: Number(item.itemId),
        itemName: item.itemName || item.name || '',
        quantity,
        unitId: Number(item.unit || item.unitId || 1),
        price,
        unitPrice: price,
        amount: price,
        totalAmount,
        cookingInstruction: item.cookingInstruction || null,
      };
    });

    const returnUrl =
      orderPayload.returnUrl ||
      (typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?order_id={order_id}&restaurantId=${
            Number(orderPayload.restaurantId) || 1
          }${orderPayload.tableId ? `&tableId=${orderPayload.tableId}` : ''}`
        : null);

    const isNumericTable = orderPayload.tableId && !isNaN(Number(orderPayload.tableId)) && Number(orderPayload.tableId) > 0;
    const rawTableIdStr = orderPayload.tableId ? String(orderPayload.tableId) : null;
    const effectiveEncTable = !isNumericTable && rawTableIdStr ? rawTableIdStr : (orderPayload.encryptedTableId || orderPayload.tableSessionToken || null);

    const resolvedRestId = Number(orderPayload.restaurantId) || 1;
    const resolvedEncRestId =
      orderPayload.encryptedRestaurantId ||
      encryptRestaurantId(resolvedRestId);

    const rawPhone = String(orderPayload.customerPhone || orderPayload.mobileNumber || '').trim();
    const cleanPhone = sanitizeIndianMobile(rawPhone);
    const validPhone = isValidIndianMobile(cleanPhone) ? cleanPhone : (cleanPhone.length >= 10 ? cleanPhone.slice(-10) : '9999999999');

    const customerName =
      orderPayload.customerName ||
      orderPayload.name ||
      `Guest ${validPhone.slice(-4)}`;

    const publicPlaceOrderPayload = {
      restaurantId: resolvedRestId,
      encryptedRestaurantId: resolvedEncRestId,
      tableId: isNumericTable ? Number(orderPayload.tableId) : null,
      encryptedTableId: effectiveEncTable,
      tableToken: effectiveEncTable,
      tableSessionToken: orderPayload.tableSessionToken || effectiveEncTable,
      tableNumber: orderPayload.tableNumber
        ? String(orderPayload.tableNumber)
        : isNumericTable
        ? String(orderPayload.tableId)
        : null,
      customerName,
      customerPhone: validPhone,
      otpCode: orderPayload.otpCode || null,
      customerUserId: orderPayload.customerUserId || null,
      deviceId: orderPayload.deviceId || getDeviceId(),
      hardwareFingerprint: getHardwareFingerprint(),
      orderTypeId: Number(orderPayload.orderTypeId || 1),
      deliveryType:
        orderPayload.deliveryType ||
        (Number(orderPayload.orderTypeId) === 3
          ? 'Delivery'
          : Number(orderPayload.orderTypeId) === 2
          ? 'Takeaway'
          : 'Dine-In'),
      paymentMode: (() => {
        const rawMode = String(orderPayload.paymentMode || '').toUpperCase();
        const rawMethod = String(orderPayload.paymentMethod || '').toUpperCase();
        if (rawMode === 'DIRECT_UPI' || rawMethod === 'DIRECT_UPI') return 'DIRECT_UPI';
        if (rawMode === 'RAZORPAY' || rawMethod === 'RAZORPAY' || orderPayload.razorpayOrderId || orderPayload.razorpayPaymentId) return 'RAZORPAY';
        if (rawMode === 'CASHFREE' || rawMethod === 'CASHFREE' || orderPayload.cashfreeOrderId) return 'CASHFREE';
        if (orderPayload.paymentStatus === 'Paid' || orderPayload.paymentOrderId) return orderPayload.paymentMode || 'ONLINE';
        return orderPayload.paymentMode || 'CASH';
      })(),
      requiresCashierConfirmation: orderPayload.requiresCashierConfirmation !== undefined ? Boolean(orderPayload.requiresCashierConfirmation) : true,
      paymentType: (() => {
        if (orderPayload.paymentType) return orderPayload.paymentType;
        const rawMode = String(orderPayload.paymentMode || '').toUpperCase();
        const rawMethod = String(orderPayload.paymentMethod || '').toUpperCase();
        if (rawMode === 'DIRECT_UPI' || rawMethod === 'DIRECT_UPI') return 'DIRECT_UPI';
        if (rawMode === 'RAZORPAY' || rawMethod === 'RAZORPAY' || orderPayload.razorpayOrderId || orderPayload.razorpayPaymentId) return 'ONLINE_RAZORPAY';
        if (rawMode === 'ONLINE' || rawMode === 'CASHFREE' || rawMethod === 'CASHFREE' || orderPayload.cashfreeOrderId) return 'ONLINE_CASHFREE';
        return 'COUNTER_CASH';
      })(),
      remarks: orderPayload.remarks || '',
      source: orderPayload.source || 'QR_DINEIN',
      paymentStatus:
        orderPayload.paymentStatus ||
        ((orderPayload.paymentMethod === 'cashfree' || orderPayload.paymentMethod === 'razorpay') ? 'Paid' : 'Pending'),
      orderStatus:
        orderPayload.orderStatus ||
        ((orderPayload.paymentMethod === 'cashfree' || orderPayload.paymentMethod === 'razorpay') ? 'Confirmed' : 'Placed'),
      paymentOrderId:
        orderPayload.paymentOrderId ||
        orderPayload.razorpayOrderId ||
        orderPayload.cashfreeOrderId ||
        orderPayload.upiUtr ||
        null,
      cashfreeOrderId:
        orderPayload.cashfreeOrderId ||
        (String(orderPayload.paymentMode || '').toUpperCase() === 'RAZORPAY' ? null : orderPayload.paymentOrderId) ||
        null,
      razorpayOrderId:
        orderPayload.razorpayOrderId ||
        (String(orderPayload.paymentMode || '').toUpperCase() === 'RAZORPAY' ? orderPayload.paymentOrderId : null) ||
        null,
      razorpayPaymentId: orderPayload.razorpayPaymentId || null,
      upiUtr: orderPayload.upiUtr || null,
      transactionId: orderPayload.razorpayPaymentId || orderPayload.upiUtr || orderPayload.transactionId || null,
      gstNumber: cleanDirectGst,
      cgstPercentage: hasDirectGst ? directCgstRate : 0,
      sgstPercentage: hasDirectGst ? directSgstRate : 0,
      foodCgstPercentage: directGstMeta.foodCgstPercentage,
      foodSgstPercentage: directGstMeta.foodSgstPercentage,
      orderAmount: orderPayload.orderAmount !== undefined ? Number(orderPayload.orderAmount) : itemsTotal,
      subTotal: orderPayload.subTotal !== undefined ? Number(orderPayload.subTotal) : itemsTotal,
      itemTotal: orderPayload.itemTotal !== undefined ? Number(orderPayload.itemTotal) : itemsTotal,
      cgstAmount: hasDirectGst ? (orderPayload.cgstAmount !== undefined ? Number(orderPayload.cgstAmount) : cgst) : 0,
      sgstAmount: hasDirectGst ? (orderPayload.sgstAmount !== undefined ? Number(orderPayload.sgstAmount) : sgst) : 0,
      taxAmount: hasDirectGst ? (orderPayload.taxAmount !== undefined ? Number(orderPayload.taxAmount) : (cgst + sgst)) : 0,
      totalAmount: orderPayload.totalAmount !== undefined ? Number(orderPayload.totalAmount) : grandTotal,
      isHomeDelivery: directGstMeta.isHomeDelivery,
      collectorType: directGstMeta.collectorType,
      isEcoSection95: directGstMeta.isEcoSection95,
      ecoGstNumber: directGstMeta.ecoGstNumber,
      placeOfSupplyStateCode: directGstMeta.placeOfSupplyStateCode,
      deliveryAddressId: orderPayload.deliveryAddressId ? Number(orderPayload.deliveryAddressId) : null,
      deliveryAddress: orderPayload.deliveryAddress || null,
      deliveryHouseFlatFloor: orderPayload.deliveryHouseFlatFloor || null,
      deliveryLandmark: orderPayload.deliveryLandmark || null,
      deliveryState: directGstMeta.deliveryState,
      deliveryStateCode: directGstMeta.deliveryStateCode,
      deliveryLatitude:
        orderPayload.deliveryLatitude !== undefined && orderPayload.deliveryLatitude !== null
          ? Number(orderPayload.deliveryLatitude)
          : null,
      deliveryLongitude:
        orderPayload.deliveryLongitude !== undefined && orderPayload.deliveryLongitude !== null
          ? Number(orderPayload.deliveryLongitude)
          : null,
      deliveryFee: orderDeliveryFee,
      deliveryGstAmount: orderDeliveryGst,
      deliveryCgstAmount: directGstMeta.deliveryCgstAmount,
      deliverySgstAmount: directGstMeta.deliverySgstAmount,
      deliveryIgstAmount: directGstMeta.deliveryIgstAmount,
      deliveryGstPercentage: directGstMeta.deliveryGstPercentage,
      platformFee: orderPlatformFee,
      platformFeeGstAmount: directGstMeta.platformFeeGstAmount,
      platformFeeCgstAmount: directGstMeta.platformFeeCgstAmount,
      platformFeeSgstAmount: directGstMeta.platformFeeSgstAmount,
      platformFeeIgstAmount: directGstMeta.platformFeeIgstAmount,
      platformFeeGstPercentage: directGstMeta.platformFeeGstPercentage,
      returnUrl,
      items: backendItems,
    };

    let serverOrderId = null;
    let paymentSessionId = null;
    let paymentLink = null;
    let serverInvoiceNumber = null;
    let serverFoodInvoiceNumber = null;
    let serverPlatformInvoiceNumber = null;
    let lastErrorMsg = null;

    try {
      // Primary: Route customer orders to PublicDineInController (/api/public/store/order/place)
      const serverRes = await api.post(
        '/api/public/store/order/place',
        publicPlaceOrderPayload
      );
      if (serverRes?.data && (serverRes.data.orderId || serverRes.data.id)) {
        serverOrderId = Number(serverRes.data.orderId || serverRes.data.id);
        paymentSessionId = serverRes.data.paymentSessionId || null;
        paymentLink = serverRes.data.paymentLink || null;
        serverInvoiceNumber = serverRes.data.invoiceNumber || serverRes.data.foodInvoiceNumber || null;
        serverFoodInvoiceNumber = serverRes.data.foodInvoiceNumber || serverRes.data.invoiceNumber || null;
        serverPlatformInvoiceNumber = serverRes.data.platformInvoiceNumber || null;
      }
    } catch (publicErr) {
      console.warn(
        'PublicDineInController /api/public/store/order/place error:',
        publicErr?.response?.data || publicErr?.message
      );
      const publicErrorMsg =
        publicErr?.response?.data?.message ||
        publicErr?.response?.data?.error ||
        publicErr?.response?.data?.title;

      if (publicErrorMsg) {
        throw new Error(publicErrorMsg);
      }
      lastErrorMsg = publicErr?.message || 'Server error';

      try {
        const fallbackRes = await api.post('/api/Order/PlaceOrder', {
          ...publicPlaceOrderPayload,
          name: publicPlaceOrderPayload.customerName,
          mobileNumber: publicPlaceOrderPayload.customerPhone,
        });
        if (fallbackRes?.data && (fallbackRes.data.orderId || fallbackRes.data.id)) {
          serverOrderId = Number(fallbackRes.data.orderId || fallbackRes.data.id);
          serverInvoiceNumber = fallbackRes.data.invoiceNumber || fallbackRes.data.foodInvoiceNumber || null;
          serverFoodInvoiceNumber = fallbackRes.data.foodInvoiceNumber || fallbackRes.data.invoiceNumber || null;
          serverPlatformInvoiceNumber = fallbackRes.data.platformInvoiceNumber || null;
        }
      } catch (fallbackErr) {
        console.warn('Fallback /api/Order/PlaceOrder error:', fallbackErr?.message);
        const fallbackErrorMsg =
          fallbackErr?.response?.data?.message ||
          fallbackErr?.response?.data?.error ||
          fallbackErr?.response?.data?.title;
        if (fallbackErrorMsg) {
          throw new Error(fallbackErrorMsg);
        }
      }
    }

    if (!serverOrderId) {
      throw new Error(lastErrorMsg || 'Failed to place order on server. Please try again.');
    }

    const assignedId = serverOrderId;

    const newOrder =
      normalizeOrder({
        id: assignedId,

        restaurantId:
          Number(
            orderPayload.restaurantId
          ) || 1,

        name:
          orderPayload.name ||
          'Guest',

        mobileNumber:
          orderPayload.mobileNumber ||
          '',

        tableId:
          orderPayload.tableId
            ? Number(
                orderPayload.tableId
              )
            : null,

        tableName:
          orderPayload.tableId
            ? `Table #${orderPayload.tableId}`
            : Number(orderPayload.orderTypeId) === 3
            ? 'Home Delivery'
            : Number(orderPayload.orderTypeId) === 2
            ? 'Self Pickup'
            : 'Dine-In',

        deliveryType:
          orderPayload.deliveryType ||
          (Number(orderPayload.orderTypeId) === 3
            ? 'Delivery'
            : Number(orderPayload.orderTypeId) === 2
            ? 'Takeaway'
            : 'Dine-In'),

        remarks:
          orderPayload.remarks ||
          '',

        orderTypeId:
          Number(
            orderPayload.orderTypeId ||
              1
          ),

        orderStatus:
          orderPayload.orderStatus ||
          'Pending',

        paymentStatus:
          orderPayload.paymentStatus ||
          'Pending',

        paymentMethod:
          orderPayload.paymentMethod ||
          orderPayload.paymentMode ||
          'COUNTER_CASH',

        paymentMode:
          orderPayload.paymentMode ||
          'COUNTER_CASH',

        upiUtr:
          orderPayload.upiUtr ||
          null,

        transactionId:
          orderPayload.upiUtr ||
          orderPayload.transactionId ||
          null,

        paymentOrderId:
          orderPayload.paymentOrderId ||
          null,

        items:
          normalizedItems,

        itemTotal:
          itemsTotal,

        subTotal:
          itemsTotal,

        cgstAmount:
          hasDirectGst ? cgst : 0,

        sgstAmount:
          hasDirectGst ? sgst : 0,

        taxAmount:
          hasDirectGst ? (cgst + sgst) : 0,

        totalAmount:
          Number(
            orderPayload.totalAmount ??
              grandTotal
          ),

        gstNumber:
          cleanDirectGst,

        cgstPercentage:
          hasDirectGst ? directCgstRate : 0,

        sgstPercentage:
          hasDirectGst ? directSgstRate : 0,

        isHomeDelivery: directGstMeta.isHomeDelivery,
        collectorType: 'RESTAURANT_DIRECT',
        isEcoSection95: false,
        ecoGstNumber: null,
        placeOfSupplyStateCode: directGstMeta.placeOfSupplyStateCode,
        invoiceNumber: serverInvoiceNumber || directGstMeta.invoiceNumber,
        foodInvoiceNumber: serverFoodInvoiceNumber || directGstMeta.foodInvoiceNumber,
        platformInvoiceNumber: null,
        deliveryState: directGstMeta.deliveryState,
        deliveryStateCode: directGstMeta.deliveryStateCode,
        deliveryFee: orderDeliveryFee,
        deliveryGstAmount: orderDeliveryGst,
        deliveryCgstAmount: directGstMeta.deliveryCgstAmount,
        deliverySgstAmount: directGstMeta.deliverySgstAmount,
        deliveryIgstAmount: directGstMeta.deliveryIgstAmount,
        deliveryGstPercentage: directGstMeta.deliveryGstPercentage,
        platformFee: orderPlatformFee,
        platformFeeGstAmount: directGstMeta.platformFeeGstAmount,
        platformFeeCgstAmount: directGstMeta.platformFeeCgstAmount,
        platformFeeSgstAmount: directGstMeta.platformFeeSgstAmount,
        platformFeeIgstAmount: directGstMeta.platformFeeIgstAmount,
        platformFeeGstPercentage: directGstMeta.platformFeeGstPercentage,
        foodCgstPercentage: directGstMeta.foodCgstPercentage,
        foodSgstPercentage: directGstMeta.foodSgstPercentage,
        deliveryAddress: orderPayload.deliveryAddress || null,
        razorpayOrderId: orderPayload.razorpayOrderId || null,
        razorpayPaymentId: orderPayload.razorpayPaymentId || null,
        cashfreeOrderId:
          orderPayload.cashfreeOrderId ||
          (String(orderPayload.paymentMode || '').toUpperCase() === 'RAZORPAY' ? null : orderPayload.paymentOrderId) ||
          null,

        paymentOrderId:
          orderPayload.paymentOrderId ||
          orderPayload.razorpayOrderId ||
          orderPayload.cashfreeOrderId ||
          null,

        createdAt:
          new Date().toISOString(),

        deviceId:
          orderPayload.deviceId ||
          getDeviceId(),
      });

    orders.unshift(
      newOrder
    );

    saveLocalOrders(
      orders
    );

    /* Mark dine-in table occupied */
    if (newOrder.tableId) {
      const tables =
        getLocalTables(
          newOrder.restaurantId
        );

      const updatedTables =
        tables.map(
          (table) =>
            table.id ===
            newOrder.tableId
              ? {
                  ...table,
                  status:
                    'Occupied',
                }
              : table
        );

      saveLocalTables(
        newOrder.restaurantId,
        updatedTables
      );
    }

    return {
      success: true,

      orderId:
        newOrder.id,

      order:
        newOrder,

      paymentSessionId,

      paymentLink,

      message:
        `Order #${newOrder.id} placed successfully!`,
    };
  };

/* =========================================================
   GET ACTIVE ORDER BY TABLE
========================================================= */

export const getActiveOrderByTable = async (tableId, restaurantId = null) => {
  if (!tableId) return null;
  try {
    const params = restaurantId ? { restaurantId } : undefined;
    const res = await api.get(`/api/Order/Table/${tableId}/Active`, { params });
    if (res?.data && (res.data.id || res.data.orderId)) {
      return normalizeOrder(res.data);
    }
  } catch (e) {
    // Fallback: check cached local orders
    try {
      const orders = getLocalOrders();
      const found = orders.find(
        (o) =>
          Number(o.tableId) === Number(tableId) &&
          !['Cancelled', 'Settled', 'Completed'].includes(o.orderStatus)
      );
      if (found) return normalizeOrder(found);
    } catch {}
  }
  return null;
};

/* =========================================================
   GET ORDER (Deduplicated with in-flight caching)
========================================================= */

const orderTrackInFlightCache = new Map();

export const getOrder = async (orderId, phone = '') => {
  if (!orderId) return null;

  const cacheKey = `${orderId}_${phone || ''}`;
  const now = Date.now();
  const cached = orderTrackInFlightCache.get(cacheKey);

  // Return existing in-flight promise if called within 2.5 seconds
  if (cached && now - cached.time < 2500) {
    return cached.promise;
  }

  const promise = (async () => {
    try {
      // Primary: Route to PublicDineInController tracking endpoint
      const res = await api.get(
        `/api/public/store/order/track/${orderId}${phone ? `?phone=${encodeURIComponent(phone)}` : ''}`
      );
      const data = res?.data?.data || res?.data;
      if (data && (data.orderId || data.id || data.OrderId || data.Id)) {
        return normalizeOrder({
          ...data,
          id: data.orderId || data.id || data.OrderId || data.Id,
        });
      }
    } catch (e) {
      try {
        const orderRes = await api.get(`/api/Order/${orderId}`);
        const data = orderRes?.data?.data || orderRes?.data;
        if (data && (data.id || data.orderId || data.Id || data.OrderId)) {
          return normalizeOrder({
            ...data,
            id: data.id || data.orderId || data.Id || data.OrderId,
          });
        }
      } catch (orderErr) {
        // Fallback to local
      }
    }

    const orders = getLocalOrders();
    const found = orders.find(
      (order) => Number(order?.id || order?.orderId || order?.Id || order?.OrderId) === Number(orderId)
    );

    return found ? normalizeOrder(found) : null;
  })();

  orderTrackInFlightCache.set(cacheKey, { promise, time: now });
  return promise;
};

export const trackOrder = getOrder;

/* =========================================================
   GET CURRENT DEVICE ORDERS
========================================================= */

export const getMyOrders =
  async () => {
    const deviceId =
      getDeviceId();

    const orders =
      getLocalOrders();

    return orders
      .filter(
        (order) =>
          order.deviceId ===
          deviceId
      )
      .map(
        normalizeOrder
      );
  };

/* =========================================================
   GET LATEST ORDER
========================================================= */

export const getLatestOrder =
  async () => {
    const orders =
      await getMyOrders();

    if (
      !orders ||
      orders.length === 0
    ) {
      return null;
    }

    return orders[0];
  };

/* =========================================================
   GET ALL ORDERS
========================================================= */

export const getAllOrders =
  async () => {
    return getLocalOrders().map(
      normalizeOrder
    );
  };

/* =========================================================
   GET RESTAURANT ORDERS (Active & Past)
========================================================= */

export const getRestaurantOrders = async (restaurantId = null, phone = '') => {
  const deviceId = getDeviceId();
  let serverOrders = [];

  try {
    if (phone) {
      const res = await api.get(
        `/api/public/store/order/customer-orders?phone=${encodeURIComponent(phone)}`
      );
      if (Array.isArray(res?.data)) {
        serverOrders = res.data;
      }
    }
  } catch (e) {}

  if (!serverOrders.length && restaurantId) {
    try {
      const res = await api.get(`/api/Order/Restaurant/${restaurantId}/active`);
      if (Array.isArray(res?.data)) {
        serverOrders = res.data;
      }
    } catch (e) {}
  }

  const localOrders = getLocalOrders();
  const all = [...serverOrders, ...localOrders];
  const uniqueMap = new Map();
  for (const o of all) {
    const id = Number(o.orderId || o.id);
    if (id && !uniqueMap.has(id)) {
      uniqueMap.set(id, normalizeOrder(o));
    }
  }

  return Array.from(uniqueMap.values()).sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
};

/* =========================================================
   KITCHEN ORDERS
========================================================= */

export const getKitchenOrders =
  async () => {
    const orders =
      getLocalOrders();

    return orders
      .filter(
        (order) =>
          [
            'Pending',
            'Confirmed',
            'Preparing',
          ].includes(
            order.orderStatus
          )
      )
      .map(
        normalizeOrder
      );
  };
  /* =========================================================
   LIVE KITCHEN ORDER API

   GET:
   /api/Order/Kitchen?restaurantId={restaurantId}

   This is the REAL backend API used for kitchen status.
========================================================= */

export const getLiveKitchenOrder = async (
  restaurantId,
  orderId = null
) => {
  const restId = Number(restaurantId);

  if (!restId || restId <= 0) {
    console.warn(
      'getLiveKitchenOrder: invalid restaurantId',
      restaurantId
    );

    return null;
  }

  try {
    console.log(
      '========================================'
    );

    console.log(
      'LIVE KITCHEN API REQUEST'
    );

    console.log(
      'Restaurant ID:',
      restId
    );

    console.log(
      'Order ID:',
      orderId
    );

    console.log(
      '========================================'
    );

    const response = await api.get(
      '/api/Order/Kitchen',
      {
        params: {
          restaurantId: restId,
        },
      }
    );

    const data = response?.data;

    console.log(
      'LIVE KITCHEN API RESPONSE:',
      data
    );

    if (!data) {
      return null;
    }

    /*
     * Backend may return:
     *
     * [
     *   { orderId: 82, status: "New" }
     * ]
     *
     * OR
     *
     * {
     *   orderId: 82,
     *   status: "New"
     * }
     *
     * OR
     *
     * {
     *   orders: [...]
     * }
     *
     * OR
     *
     * {
     *   data: [...]
     * }
     */

    let kitchenOrders = [];

    if (Array.isArray(data)) {

      kitchenOrders = data;

    } else if (
      Array.isArray(data.orders)
    ) {

      kitchenOrders = data.orders;

    } else if (
      Array.isArray(data.data)
    ) {

      kitchenOrders = data.data;

    } else {

      kitchenOrders = [data];

    }

    /*
     * If we are looking for one specific order,
     * find that order.
     */

    if (
      orderId !== null &&
      orderId !== undefined
    ) {

      const matchedOrder =
        kitchenOrders.find(
          (item) => {

            const backendOrderId =
              item?.orderId ??
              item?.id ??
              item?.orderID ??
              item?.OrderId;

            return (
              Number(backendOrderId) ===
              Number(orderId)
            );

          }
        );

      if (!matchedOrder) {

        console.log(
          'Kitchen order not found:',
          orderId
        );

        return null;
      }

      /*
       * Your Swagger API returns:
       *
       * "status": "New"
       *
       * But other endpoints may return:
       *
       * kitchenStatus
       * kitchenOrderStatus
       * orderStatus
       */

      const status =
        matchedOrder?.kitchenStatus ??
        matchedOrder?.kitchenOrderStatus ??
        matchedOrder?.orderStatus ??
        matchedOrder?.status ??
        'Pending';

      const backendId =
        matchedOrder?.orderId ??
        matchedOrder?.id ??
        matchedOrder?.orderID ??
        matchedOrder?.OrderId ??
        orderId;

      return {

        ...matchedOrder,

        id: Number(
          backendId
        ),

        orderId: Number(
          backendId
        ),

        /*
         * Normalize the backend status into
         * fields used by OrderTrackerModal.
         */

        orderStatus:
          status,

        kitchenStatus:
          status,

      };

    }

    /*
     * No orderId supplied.
     * Return all kitchen orders.
     */

    return kitchenOrders.map(
      (item) => {

        const backendId =
          item?.orderId ??
          item?.id ??
          item?.orderID ??
          item?.OrderId ??
          0;

        const status =
          item?.kitchenStatus ??
          item?.kitchenOrderStatus ??
          item?.orderStatus ??
          item?.status ??
          'Pending';

        return {

          ...item,

          id: Number(
            backendId
          ),

          orderId: Number(
            backendId
          ),

          orderStatus:
            status,

          kitchenStatus:
            status,

        };

      }
    );

  } catch (error) {

    console.warn(
      '========================================'
    );

    console.warn(
      'LIVE KITCHEN API ERROR'
    );

    console.warn(
      'Status:',
      error?.response?.status
    );

    console.warn(
      'Response:',
      error?.response?.data
    );

    console.warn(
      'Message:',
      error?.message
    );

    console.warn(
      '========================================'
    );

    /*
     * Do NOT crash the customer app if this
     * endpoint requires staff/admin authorization.
     */

    return null;
  }
};


/* =========================================================
   LIVE CUSTOMER ORDER TRACKING

   Priority:
   1. GET /api/Order/Kitchen
   2. Existing public order tracking API
========================================================= */

export const getLiveOrderTracking = async (
  orderId,
  restaurantId
) => {
  if (!orderId) {
    return null;
  }

  // 1. Primary: Use dedicated public order tracking endpoint (/api/public/store/order/track/{orderId})
  try {
    const publicOrder = await getOrder(orderId);
    if (publicOrder) {
      return publicOrder;
    }
  } catch (error) {
    console.warn('Public order tracking check failed:', error?.message);
  }

  // 2. Staff/Chef Fallback: Only hit internal /api/Order/Kitchen if staff token exists
  if (authToken && restaurantId) {
    try {
      const kitchenOrder = await getLiveKitchenOrder(restaurantId, orderId);
      if (kitchenOrder) {
        return normalizeOrder(kitchenOrder);
      }
    } catch (e) {
      // Staff endpoint unavailable or unauthorized
    }
  }

  return null;
};

/* =========================================================
   UPDATE ORDER STATUS
========================================================= */

export const updateOrderStatus =
  async (
    orderId,
    status,
    options = {}
  ) => {
    const cleanOtp =
      options && typeof options === 'object'
        ? (options.handoverOtp || options.otp || '').toString().trim()
        : '';

    if (authToken) {
      const res = await api.put(`/api/Order/${orderId}/Status`, {
        status,
        ...(cleanOtp ? { handoverOtp: cleanOtp } : {}),
      });
      const orders = getLocalOrders();
      const updated = orders.map((order) =>
        Number(order.id || order.orderId) === Number(orderId)
          ? {
              ...order,
              orderStatus: status,
              ...(cleanOtp ? { isHandoverOtpVerified: true, requiresHandoverOtp: false } : {}),
            }
          : order
      );
      saveLocalOrders(updated);
      return {
        success: true,
        orderId,
        status,
        ...(res?.data || {}),
      };
    }

    const orders =
      getLocalOrders();

    const updated =
      orders.map(
        (order) =>
          Number(order.id || order.orderId) ===
          Number(orderId)
            ? {
                ...order,
                orderStatus:
                  status,
              }
            : order
      );

    saveLocalOrders(
      updated
    );

    return {
      success: true,
      orderId,
      status,
    };
  };

export const updateKitchenOrderStatus =
  async (
    orderId,
    status,
    options = {}
  ) => {
    return updateOrderStatus(
      orderId,
      status,
      options
    );
  };

/* =========================================================
   ADD ITEM TO EXISTING ORDER
========================================================= */

export const addItemToOrder =
  async (
    orderId,
    itemId,
    quantity = 1,
    amount = 0,
    unitId = 1
  ) => {
    const orders =
      getLocalOrders();

    const index =
      orders.findIndex(
        (order) =>
          Number(order.id || order.orderId) ===
          Number(orderId)
      );

    if (index < 0) {
      return {
        success: false,
      };
    }

    const order =
      orders[index];

    const items = [
      ...(order.items || []),
    ];

    const existingIndex =
      items.findIndex(
        (item) =>
          Number(item.itemId) ===
          Number(itemId)
      );

    if (
      existingIndex >= 0
    ) {
      items[
        existingIndex
      ] = {
        ...items[
          existingIndex
        ],
        quantity:
          Number(
            items[
              existingIndex
            ].quantity || 1
          ) +
          Number(quantity),
      };
    } else {
      items.push({
        itemId:
          Number(itemId),

        itemName:
          `Dish #${itemId}`,

        quantity:
          Number(quantity),

        amount:
          Number(amount),

        unitPrice:
          Number(amount),

        totalAmount:
          Number(amount) *
          Number(quantity),
      });
    }

    const updatedOrder =
      normalizeOrder({
        ...order,
        items,
      });

    orders[index] =
      updatedOrder;

    saveLocalOrders(
      orders
    );

    return {
      success: true,
      order:
        updatedOrder,
    };
  };

/* =========================================================
   CASHFREE PAYMENT
========================================================= */

/*
   IMPORTANT:

   Payment initiation does NOT lose order information anymore.

   We create a local Pending order FIRST.
   Then Cashfree checkout starts.

   Therefore OrderTrackerModal already has:
   - Order ID
   - Items
   - Quantity
   - Price
   - Subtotal
   - CGST
   - SGST
   - Total
   - Pending status
*/

/* ---------------------------------------------------------
   Create pending payment order
--------------------------------------------------------- */

export const createPendingPaymentOrder =
  async (orderPayload) => {
    const result =
      await placeOrder({
        ...orderPayload,

        orderStatus:
          'Pending',

        paymentStatus:
          'Pending',

        paymentMethod:
          'CASHFREE_SPLIT',

        deviceId:
          getDeviceId(),
      });

    return result;
  };

/* ---------------------------------------------------------
   Initiate Cashfree Checkout
--------------------------------------------------------- */

export const initiateCashfreeCheckout =
  async (checkoutData) => {
    const restaurantId =
      Number(
        checkoutData.restaurantId
      ) || 1;

    const amount =
      Number(
        checkoutData.amount || 0
      );

    const customerName =
      checkoutData.customerName ||
      'Customer';

    const customerPhone =
      checkoutData.customerPhone ||
      '9999999999';

    const customerEmail =
      checkoutData.customerEmail ||
      'customer@menza.com';

    const tableNumber =
      checkoutData.tableNumber
        ? String(
            checkoutData.tableNumber
          )
        : '';

    const orderNotes =
      checkoutData.orderNotes ||
      '';

    const deviceId =
      getDeviceId();

    console.log(
      'Cashfree checkout request:',
      {
        restaurantId,
        amount,
        customerName,
        customerPhone,
        tableNumber,
        deviceId,
      }
    );

    const isTableOrdering = checkoutData.isTableOrderingEnabled !== false;
    const effectiveTable = isTableOrdering && tableNumber && String(tableNumber).trim() !== '' && String(tableNumber) !== '0'
      ? String(tableNumber).trim()
      : null;

    const encRestId =
      checkoutData.encryptedRestaurantId ||
      checkoutData.encRestId ||
      encryptRestaurantId(restaurantId);

    let returnUrl = checkoutData.returnUrl;
    if (!returnUrl && typeof window !== 'undefined') {
      const origin = window.location.origin;
      const pathname = window.location.pathname;
      returnUrl = `${origin}${pathname}?order_id={order_id}&r=${encodeURIComponent(encRestId)}${
        effectiveTable ? `&tableId=${encodeURIComponent(effectiveTable)}` : ''
      }`;
    } else if (returnUrl && typeof window !== 'undefined') {
      try {
        const parsed = new URL(returnUrl, window.location.origin);
        parsed.searchParams.delete('restaurantId');
        parsed.searchParams.delete('restId');
        parsed.searchParams.delete('id');
        parsed.searchParams.set('r', encRestId);
        returnUrl = parsed.toString();
      } catch (e) {}
    }

    const res =
      await api.post(
        '/api/CashFreepayment/initiate-checkout',
        {
          restaurantId,

          amount,

          customerName,

          customerPhone,

          customerEmail,

          tableNumber,

          orderNotes,

          returnUrl,

          deviceId,
        }
      );

    return res.data;
  };

/* =========================================================
   VERIFY CASHFREE PAYMENT
========================================================= */

export const verifyCashfreePayment =
  async (orderId) => {
    const res =
      await api.post(
        '/api/CashFreepayment/verify',
        {
          orderId,
        }
      );

    return res.data;
  };

/* =========================================================
   CASHFREE PAYMENT STATUS
========================================================= */

export const getCashfreePaymentStatus =
  async (orderId) => {
    const res =
      await api.get(
        `/api/CashFreepayment/status/${encodeURIComponent(
          orderId
        )}`
      );

    return res.data;
  };

/* =========================================================
   RAZORPAY PAYMENT GATEWAY
========================================================= */

let cachedGatewayConfig = null;
let cachedGatewayAt = 0;

export const getPaymentGatewayConfig = async (forceRefresh = false) => {
  if (!forceRefresh && cachedGatewayConfig && Date.now() - cachedGatewayAt < 60000) {
    return cachedGatewayConfig;
  }
  try {
    const res = await api.get('/api/payment/find-paymentgateway');
    const data = res?.data?.data || res?.data || {};
    cachedGatewayConfig = {
      paymentGateway: data.paymentGateway || data.gateway || (data.isRazorpay ? 'Razorpay' : 'Cashfree'),
      gateway: data.gateway || data.paymentGateway || (data.isRazorpay ? 'Razorpay' : 'Cashfree'),
      isRazorpay: Boolean(data.isRazorpay ?? String(data.paymentGateway || data.gateway || '').toLowerCase() === 'razorpay'),
      isCashfree: Boolean(data.isCashfree ?? String(data.paymentGateway || data.gateway || '').toLowerCase() !== 'razorpay'),
    };
    cachedGatewayAt = Date.now();
    return cachedGatewayConfig;
  } catch (e) {
    return cachedGatewayConfig || { paymentGateway: 'Cashfree', gateway: 'Cashfree', isRazorpay: false, isCashfree: true };
  }
};

export const initiateRazorpayCheckout = async (checkoutData) => {
  const restaurantId = Number(checkoutData.restaurantId) || 1;
  const foodOrderId = checkoutData.foodOrderId ? Number(checkoutData.foodOrderId) : null;
  const amount = Number(checkoutData.amount || 0);
  const customerName = checkoutData.customerName || 'Customer';
  const customerPhone = checkoutData.customerPhone || '9999999999';
  const customerEmail = checkoutData.customerEmail || `${customerPhone}@menza.customer`;
  const tableNumber = checkoutData.tableNumber ? String(checkoutData.tableNumber) : '';
  const orderNotes = checkoutData.orderNotes || '';
  const returnUrl = checkoutData.returnUrl || null;

  const res = await api.post('/api/razorpay/initiate-checkout', {
    restaurantId,
    ...(foodOrderId && foodOrderId > 0 ? { foodOrderId } : {}),
    amount,
    customerName,
    customerPhone,
    customerEmail,
    tableNumber,
    orderNotes,
    returnUrl,
  });

  return res.data;
};

export const verifyRazorpayPayment = async ({
  orderId,
  restaurantId = null,
  razorpayPaymentId = '',
  razorpaySignature = '',
}) => {
  const res = await api.post('/api/razorpay/verify', {
    orderId,
    restaurantId: restaurantId ? Number(restaurantId) : null,
    razorpayPaymentId,
    razorpaySignature,
  });
  return res.data;
};

export const getRazorpayPaymentStatus = async (orderId) => {
  const res = await api.get(`/api/razorpay/status/${encodeURIComponent(orderId)}`);
  return res.data;
};


/* =========================================================
   PUBLIC STORE CONFIRM PAYMENT (PublicDineInController)
========================================================= */

export const confirmOrderPayment = async (orderId, paymentOrderId = '') => {
  try {
    const res = await api.post(
      `/api/public/store/order/${orderId}/confirm-payment${
        paymentOrderId ? `?paymentOrderId=${encodeURIComponent(paymentOrderId)}` : ''
      }`
    );
    if (res?.data && (res.data.orderId || res.data.id)) {
      const normalized = normalizeOrder({
        ...res.data,
        id: res.data.orderId || res.data.id,
      });

      // Sync with local orders
      const orders = getLocalOrders();
      const updated = orders.map((o) =>
        Number(o.id) === Number(orderId)
          ? { ...o, paymentStatus: 'SUCCESS', orderStatus: 'Confirmed' }
          : o
      );
      saveLocalOrders(updated);

      return normalized;
    }
  } catch (err) {
    console.warn('Public confirm-payment error:', err?.message);
  }

  return updateOrderPaymentStatus(orderId, 'SUCCESS');
};

/* =========================================================
   CONFIRM DIRECT UPI ORDER (NPCI Official Flow)
========================================================= */

export const confirmDirectUpiOrder = async (orderId, upiUtr = '', paymentStatus = 'Paid') => {
  try {
    const res = await api.post(
      `/api/public/store/order/${orderId}/confirm-direct-upi?paymentOrderId=${encodeURIComponent(upiUtr)}&upiUtr=${encodeURIComponent(upiUtr)}`,
      { orderId, upiUtr, paymentStatus, paymentMode: 'DIRECT_UPI' }
    ).catch(async () => {
      return await api.post(
        `/api/public/store/order/${orderId}/confirm-payment?paymentOrderId=${encodeURIComponent(upiUtr)}`
      );
    });
    if (res?.data && (res.data.orderId || res.data.id)) {
      const normalized = normalizeOrder({
        ...res.data,
        id: res.data.orderId || res.data.id || orderId,
        paymentStatus: 'Paid',
        orderStatus: 'Confirmed',
        paymentMode: 'DIRECT_UPI',
        transactionId: upiUtr,
        upiUtr,
      });
      saveActiveOrder(normalized);
      const orders = getLocalOrders();
      const updated = orders.map((o) =>
        Number(o.id) === Number(orderId)
          ? { ...o, paymentStatus: 'Paid', orderStatus: 'Confirmed', paymentMode: 'DIRECT_UPI', transactionId: upiUtr, upiUtr }
          : o
      );
      saveLocalOrders(updated);
      return normalized;
    }
  } catch (err) {
    console.warn('Confirm direct UPI error:', err?.message);
  }

  // Guaranteed local fallback
  const orders = getLocalOrders();
  const updated = orders.map((o) =>
    Number(o.id) === Number(orderId)
      ? { ...o, paymentStatus: 'Paid', orderStatus: 'Confirmed', paymentMode: 'DIRECT_UPI', transactionId: upiUtr, upiUtr }
      : o
  );
  saveLocalOrders(updated);
  const matched = updated.find((o) => Number(o.id) === Number(orderId));
  if (matched) {
    saveActiveOrder(matched);
    return matched;
  }
  return updateOrderPaymentStatus(orderId, 'SUCCESS');
};

/* =========================================================
   PUBLIC STORE CHECKOUT INITIATION (PublicDineInController)
========================================================= */

export const initiatePublicOrderCheckout = async (orderId, returnUrl = null, notifyUrl = null) => {
  const queryParams = new URLSearchParams();
  if (returnUrl) queryParams.set('returnUrl', returnUrl);
  if (notifyUrl) queryParams.set('notifyUrl', notifyUrl);
  const qStr = queryParams.toString() ? `?${queryParams.toString()}` : '';

  const res = await api.post(`/api/public/store/order/${orderId}/checkout${qStr}`);
  return res.data;
};

/* =========================================================
   UPDATE PAYMENT STATUS
========================================================= */

export const updateOrderPaymentStatus =
  async (
    orderId,
    paymentStatus
  ) => {
    const orders =
      getLocalOrders();

    const updated =
      orders.map(
        (order) =>
          Number(order.id) ===
          Number(orderId)
            ? {
                ...order,
                paymentStatus,
                orderStatus:
                  paymentStatus ===
                  'SUCCESS'
                    ? 'Confirmed'
                    : order.orderStatus,
              }
            : order
      );

    saveLocalOrders(
      updated
    );

    return getOrder(
      orderId
    );
  };

/* =========================================================
   TABLES
========================================================= */

const inMemoryTables = {};

const getLocalTables = (
  restaurantId
) => {
  const rId =
    Number(restaurantId) || 1;

  if (
    inMemoryTables[rId]
  ) {
    return inMemoryTables[
      rId
    ];
  }

  const storageKey =
    `menza_tables_${rId}`;

  if (
    typeof localStorage !==
    'undefined'
  ) {
    const saved =
      localStorage.getItem(
        storageKey
      );

    if (saved) {
      try {
        inMemoryTables[
          rId
        ] = JSON.parse(
          saved
        );

        return inMemoryTables[
          rId
        ];
      } catch (error) {}
    }
  }

  return [];
};

const saveLocalTables = (
  restaurantId,
  tables
) => {
  const rId =
    Number(restaurantId) || 1;

  inMemoryTables[
    rId
  ] = tables;

  if (
    typeof localStorage !==
    'undefined'
  ) {
    localStorage.setItem(
      `menza_tables_${rId}`,
      JSON.stringify(
        tables
      )
    );
  }
};

export const getTables =
  async (
    restaurantId = 1
  ) => {
    return getLocalTables(
      restaurantId
    );
  };

export const updateTableStatus =
  async (
    tableId,
    status,
    restaurantId = 1
  ) => {
    const rId = Number(restaurantId) || 1;
    const tables =
      getLocalTables(rId);

    const updated =
      tables.map(
        (table) =>
          Number(table.id) ===
          Number(tableId)
            ? {
                ...table,
                status,
              }
            : table
      );

    saveLocalTables(
      rId,
      updated
    );

    return {
      success: true,
      tableId,
      status,
    };
  };

export const callWaiter =
  async (tableId, restaurantId = null, requestType = 'CALL_WAITER', message = '', customerName = '', encryptedRestaurantId = null, encryptedTableId = null) => {
    consumeRateLimit('CALL_WAITER', String(tableId || encryptedTableId || 'default'));
    const tId = Number(tableId);
    const isNumericTable = !isNaN(tId) && tId > 0;
    const rId = restaurantId && !isNaN(Number(restaurantId)) ? Number(restaurantId) : undefined;
    const effectiveEncRestId = encryptedRestaurantId || (typeof restaurantId === 'string' && isNaN(Number(restaurantId)) ? restaurantId : undefined);
    const effectiveEncTableId = encryptedTableId || (!isNumericTable && typeof tableId === 'string' ? tableId : undefined);

    try {
      const payload = {
        tableId: isNumericTable ? tId : undefined,
        encryptedTableId: effectiveEncTableId || undefined,
        tableToken: effectiveEncTableId || undefined,
        restaurantId: rId,
        encryptedRestaurantId: effectiveEncRestId || undefined,
        requestType: requestType || 'CALL_WAITER',
        message: message || undefined,
        customerName: customerName || undefined
      };
      let response = null;
      try {
        response = await api.post('/api/public/store/service-request', payload);
      } catch (storeErr) {
        response = await api.post('/api/PublicDineIn/service-request', payload);
      }
      const d = response.data || {};
      const fallback = Boolean(d.fallbackToCounter);
      const activeCount = Number(d.activeWaiterCount || 0);
      const tableName = d.tableName || tableId;

      const userMsg = fallback
        ? `Request sent to counter staff. Help is on the way to Table ${tableName}!`
        : `Staff notified (${activeCount > 1 ? `${activeCount} waiters on floor` : 'waiter assigned'}). Help is on the way to Table ${tableName}!`;

      return {
        success: true,
        data: d,
        fallbackToCounter: fallback,
        activeWaiterCount: activeCount,
        message: userMsg,
      };
    } catch (err) {
      // Fallback: try direct Order table endpoint if available
      try {
        if (tId > 0) {
          await api.post(`/api/Order/Table/${tId}/CallWaiter`);
          return {
            success: true,
            message: `Staff has been notified for Table #${tableId}.`,
          };
        }
      } catch {
        // Ignore fallback error and throw original error
      }
      throw err;
    }
  };

export const requestBill =
  async (tableId, restaurantId = null, encryptedRestaurantId = null, encryptedTableId = null) => {
    consumeRateLimit('REQUEST_BILL', String(tableId || encryptedTableId || 'default'));
    const tId = Number(tableId);
    const isNumericTable = !isNaN(tId) && tId > 0;
    const rId = restaurantId && !isNaN(Number(restaurantId)) ? Number(restaurantId) : undefined;
    const effectiveEncRestId = encryptedRestaurantId || (typeof restaurantId === 'string' && isNaN(Number(restaurantId)) ? restaurantId : undefined);
    const effectiveEncTableId = encryptedTableId || (!isNumericTable && typeof tableId === 'string' ? tableId : undefined);

    try {
      const payload = {
        tableId: isNumericTable ? tId : undefined,
        encryptedTableId: effectiveEncTableId || undefined,
        tableToken: effectiveEncTableId || undefined,
        restaurantId: rId,
        encryptedRestaurantId: effectiveEncRestId || undefined,
        requestType: 'REQUEST_BILL',
        message: 'Guest requested bill at table',
      };
      let response = null;
      try {
        response = await api.post('/api/public/store/service-request', payload);
      } catch (storeErr) {
        response = await api.post('/api/PublicDineIn/service-request', payload);
      }
      const d = response.data || {};
      const fallback = Boolean(d.fallbackToCounter);
      const tableName = d.tableName || tableId;

      const userMsg = fallback
        ? `Pre-bill request sent to counter staff for Table ${tableName}.`
        : `Bill request received for Table ${tableName}. Staff will bring your bill shortly.`;

      return {
        success: true,
        data: d,
        fallbackToCounter: fallback,
        message: userMsg,
      };
    } catch (err) {
      // Fallback: try direct Order table bill request
      try {
        if (tId > 0) {
          const fbRes = await api.post(`/api/Order/Table/${tId}/RequestBill`);
          return {
            success: true,
            message: fbRes.data?.message || `Bill request sent for Table #${tableId}.`,
          };
        }
      } catch {
        // Ignore fallback error and throw original error
      }
      throw err;
    }
  };

export const settleTable =
  async (tableId, restaurantId = 1) => {
    const rId =
      Number(restaurantId) || 1;
    const tId =
      Number(tableId);

    const tables =
      getLocalTables(rId);

    const updatedTables =
      tables.map(
        (table) =>
          Number(table.id) ===
          tId
            ? {
                ...table,
                status:
                  'Available',
              }
            : table
      );

    saveLocalTables(
      rId,
      updatedTables
    );

    const orders =
      getLocalOrders();

    const updatedOrders =
      orders.map(
        (order) =>
          Number(
            order.tableId
          ) === tId
            ? {
                ...order,
                orderStatus:
                  'Settled',
              }
            : order
      );

    saveLocalOrders(
      updatedOrders
    );

    return {
      success: true,
      message:
        `Table #${tableId} settled successfully.`,
    };
  };

/* =========================================================
   TABLE QR
========================================================= */

export const getTableQrCodes =
  async (
    restaurantId = 1,
    baseUrl =
      typeof window !==
      'undefined'
        ? window.location.origin
        : ''
  ) => {
    const rId =
      Number(restaurantId) || 1;

    const encId =
      encryptRestaurantId(
        rId
      );

    const tables =
      getLocalTables(
        rId
      );

    return tables.map(
      (table) => ({
        tableId:
          table.id,

        tableName:
          table.tableName,

        qrUrl:
          `${baseUrl}/?encRestId=${encId}&tableId=${table.id}`,
      })
    );
  };

export const getStoreOperatingStatus = async (restaurantId = 1) => {
  try {
    const rId = Number(restaurantId) || 1;
    let response = null;
    try {
      response = await api.get(`/api/RestaurantConfig/${rId}/OperatingStatus`);
    } catch (routeErr) {
      response = await api.get(`/api/RestaurantConfig/OperatingStatus?restaurantId=${rId}`);
    }
    const data = response.data?.data ?? response.data;
    if (typeof data === 'string') {
      return {
        restaurantId: rId,
        isOpen: data === 'OPEN',
        status: data,
        canPlaceOrder: data === 'OPEN',
        statusMessage: data === 'OPEN' ? 'Store is open.' : 'Store is closed.',
        isKitchenActive: data !== 'PAUSED',
        isLiveKitchenStatusEnabled: data !== 'PAUSED',
      };
    }
    return data ? {
      ...data,
      isOpen: data.isOpen ?? data.status === 'OPEN',
      canPlaceOrder: data.canPlaceOrder ?? (data.status === 'OPEN' || data.isOpen === true),
      status: data.status || (data.isOpen ? 'OPEN' : 'CLOSED'),
      isKitchenActive:
        data.isKitchenActive !== undefined
          ? Boolean(data.isKitchenActive)
          : data.IsKitchenActive !== undefined
          ? Boolean(data.IsKitchenActive)
          : data.status !== 'PAUSED',
      isLiveKitchenStatusEnabled:
        data.isKitchenActive !== undefined
          ? Boolean(data.isKitchenActive)
          : data.IsKitchenActive !== undefined
          ? Boolean(data.IsKitchenActive)
          : data.isLiveKitchenStatusEnabled !== undefined
          ? Boolean(data.isLiveKitchenStatusEnabled)
          : data.status !== 'PAUSED',
      isRazorpayEnabled: Boolean(
        data.isRazorpayEnabled ??
          data.IsRazorpayEnabled ??
          data.razorpay ??
          data.Razorpay ??
          false
      ),
      razorpay: Boolean(
        data.isRazorpayEnabled ??
          data.IsRazorpayEnabled ??
          data.razorpay ??
          data.Razorpay ??
          false
      ),
    } : null;
  } catch (e) {
    console.warn('Failed to fetch store operating status:', e?.message);
    return null;
  }
};

/* =========================================================
   ESTIMATED PREPARATION TIME & COUNTDOWN HELPERS
========================================================= */

export const getOrderPreparationTimeMinutes = (order, catalog = null) => {
  if (!order) return 15;

  // 1. Direct order-level preparation time
  if (order.preparationTimeMinutes && Number(order.preparationTimeMinutes) > 0) {
    return Number(order.preparationTimeMinutes);
  }
  if (order.PreparationTimeMinutes && Number(order.PreparationTimeMinutes) > 0) {
    return Number(order.PreparationTimeMinutes);
  }

  // 2. Derive from items
  const rawItems = Array.isArray(order.items) ? order.items : [];
  let maxMinutes = 0;

  for (const it of rawItems) {
    const itPrep = Number(it.preparationTimeMinutes || it.PreparationTimeMinutes || 0);
    if (itPrep > 0) {
      maxMinutes = Math.max(maxMinutes, itPrep);
    } else if (catalog && Array.isArray(catalog.items)) {
      const match = catalog.items.find(
        (ci) => Number(ci.itemId || ci.id) === Number(it.itemId || it.id)
      );
      if (match?.preparationTimeMinutes > 0) {
        maxMinutes = Math.max(maxMinutes, Number(match.preparationTimeMinutes));
      }
    }
  }

  return maxMinutes > 0 ? maxMinutes : 15;
};

export const getOrderTargetEndTimeMs = (order, catalog = null) => {
  if (!order) return null;

  // 1. Direct estimated pickup time from backend
  const pickupTimeStr = order.estimatedPickupTime || order.EstimatedPickupTime;
  if (pickupTimeStr) {
    const pickupMs = new Date(pickupTimeStr).getTime();
    if (!isNaN(pickupMs) && pickupMs > 0) {
      return pickupMs;
    }
  }

  // 2. Base time = creation time or client start time
  const createdStr =
    order.createdDateUtc ||
    order.CreatedDateUtc ||
    order.createdAt ||
    order.createdOn ||
    order.orderDate;

  let baseMs = createdStr ? new Date(createdStr).getTime() : NaN;
  if (isNaN(baseMs) || baseMs <= 0) {
    baseMs = order._clientStartMs || Date.now();
  }

  const prepMinutes = getOrderPreparationTimeMinutes(order, catalog);
  return baseMs + prepMinutes * 60 * 1000;
};

export const isLiveKitchenActive = (order = null, catalog = null, storeOperatingStatus = null) => {
  if (order && order.isKitchenActive !== undefined) return Boolean(order.isKitchenActive);
  if (order && order.IsKitchenActive !== undefined) return Boolean(order.IsKitchenActive);
  if (order && order.isLiveKitchenStatusEnabled !== undefined) return Boolean(order.isLiveKitchenStatusEnabled);
  if (order && order.IsLiveKitchenStatusEnabled !== undefined) return Boolean(order.IsLiveKitchenStatusEnabled);

  if (catalog && catalog.isKitchenActive !== undefined) return Boolean(catalog.isKitchenActive);
  if (catalog && catalog.IsKitchenActive !== undefined) return Boolean(catalog.IsKitchenActive);
  if (catalog && catalog.isLiveKitchenStatusEnabled !== undefined) return Boolean(catalog.isLiveKitchenStatusEnabled);
  if (catalog && catalog.IsLiveKitchenStatusEnabled !== undefined) return Boolean(catalog.IsLiveKitchenStatusEnabled);

  if (storeOperatingStatus && storeOperatingStatus.isKitchenActive !== undefined) return Boolean(storeOperatingStatus.isKitchenActive);
  if (storeOperatingStatus && storeOperatingStatus.IsKitchenActive !== undefined) return Boolean(storeOperatingStatus.IsKitchenActive);
  if (storeOperatingStatus && storeOperatingStatus.isLiveKitchenStatusEnabled !== undefined) return Boolean(storeOperatingStatus.isLiveKitchenStatusEnabled);
  if (storeOperatingStatus && storeOperatingStatus.IsLiveKitchenStatusEnabled !== undefined) return Boolean(storeOperatingStatus.IsLiveKitchenStatusEnabled);

  return true;
};

export const resolveOrderSettledState = (order = {}) => {
  const paymentLower = String(order.paymentStatus || order.PaymentStatus || '').trim().toLowerCase();
  const isPaid = paymentLower === 'paid' || paymentLower === 'success' || paymentLower === 'captured';
  const orderStatusLower = String(order.orderStatus || order.status || '').trim().toLowerCase();
  if (
    orderStatusLower === 'cancelled' ||
    orderStatusLower === 'pendingpayment' ||
    orderStatusLower === 'pending_payment' ||
    orderStatusLower === 'placed' ||
    orderStatusLower === 'pending' ||
    orderStatusLower === 'confirmed' ||
    orderStatusLower === 'preparing' ||
    orderStatusLower === 'cooking' ||
    orderStatusLower === 'ready' ||
    orderStatusLower === 'outfordelivery' ||
    orderStatusLower === 'out_for_delivery' ||
    orderStatusLower === 'dispatched'
  ) {
    return false;
  }

  const deliveryTypeLower = String(order.deliveryType || '').trim().toLowerCase();
  const orderTypeIdNum = Number(order.orderTypeId || 0);
  const isNonDineInFulfillment =
    orderTypeIdNum === 2 ||
    orderTypeIdNum === 3 ||
    order.isHomeDelivery === true ||
    deliveryTypeLower.includes('delivery') ||
    deliveryTypeLower.includes('pickup') ||
    deliveryTypeLower.includes('takeaway');

  if (isNonDineInFulfillment) {
    const isFulfilledStatus =
      orderStatusLower === 'settled' ||
      orderStatusLower === 'completed' ||
      orderStatusLower === 'delivered' ||
      orderStatusLower === 'pickedup' ||
      orderStatusLower === 'picked_up' ||
      orderStatusLower === 'picked up';
    return isFulfilledStatus && isPaid;
  }

  return (
    order.isOnline === true ||
    isPaid ||
    order.isSettled === true ||
    Boolean(order.settledDateUtc)
  );
};

export const getDecreasingPreparationCountdown = (order, catalog = null, storeOperatingStatus = null) => {
  const isKitchenActive = isLiveKitchenActive(order, catalog, storeOperatingStatus);
  const isKitchenDisabled = !isKitchenActive;

  if (!order) {
    return {
      formatted: isKitchenDisabled ? 'Order received' : '~15 mins remaining',
      shortFormatted: isKitchenDisabled ? 'Received' : '~15m left',
      diffSec: isKitchenDisabled ? 0 : 15 * 60,
      minutes: isKitchenDisabled ? 0 : 15,
      seconds: 0,
      isFinished: false,
      isOverdue: false,
      isAwaitingConfirmation: false,
      isTakeaway: false,
      isKitchenStatusDisabled: isKitchenDisabled,
      statusMessage: isKitchenDisabled ? 'Order received by restaurant.' : 'Order confirmed and queued for preparation.',
    };
  }

  const rawPaymentMode = String(order.paymentMode || order.paymentMethod || '').toUpperCase();
  const isOnline =
    rawPaymentMode.includes('ONLINE') ||
    rawPaymentMode.includes('CASHFREE') ||
    rawPaymentMode.includes('RAZORPAY') ||
    rawPaymentMode.includes('UPI') ||
    order.isOnline === true;
  const isSettled = resolveOrderSettledState({ ...order, isOnline });

  const orderStatus = String(order.orderStatus || order.status || '').toLowerCase();
  const kitchenStatus = String(order.kitchenStatus || '').toLowerCase();

  const isDineIn = String(order.deliveryType || '').toLowerCase().includes('dine');
  const isTakeaway =
    !isDineIn && (
      String(order.deliveryType || '').toLowerCase().includes('takeaway') ||
      String(order.deliveryType || '').toLowerCase().includes('counter') ||
      String(order.deliveryType || '').toLowerCase().includes('self') ||
      String(order.deliveryType || '').toLowerCase().includes('pickup') ||
      (!order.tableId && !isDineIn)
    );

  const tokenStr =
    order.pickupToken ||
    (order.tokenNumber ? `TK-${order.tokenNumber}` : `TK-${order.id || ''}`);

  const isOutForDelivery =
    orderStatus === 'outfordelivery' ||
    orderStatus === 'out_for_delivery' ||
    orderStatus === 'dispatched';

  // Phase 3: Served, Delivered, Picked Up, or Settled (excluding OutForDelivery which contains "deliver")
  const isFinished =
    !isOutForDelivery && (
      orderStatus.includes('serve') ||
      orderStatus.includes('deliver') ||
      orderStatus.includes('picked') ||
      orderStatus.includes('complete') ||
      orderStatus.includes('settled') ||
      kitchenStatus.includes('serve') ||
      kitchenStatus.includes('deliver') ||
      kitchenStatus.includes('complete') ||
      kitchenStatus.includes('settled')
    );

  // Ready state
  const isReady = isOutForDelivery || orderStatus.includes('ready') || kitchenStatus.includes('ready');

  // Phase 1: Unconfirmed Cash Orders (Timer PAUSED until cashier approval)
  const isAwaitingConfirmation =
    order.requiresCashierConfirmation === true ||
    (!isOnline &&
      !isSettled &&
      (orderStatus === 'placed' || orderStatus === 'pending') &&
      (!kitchenStatus || kitchenStatus === 'pending' || kitchenStatus === 'new'));

  // If the restaurant opted out of Live Kitchen Status / KDS or kitchen is inactive, return simplified status without ticking timer
  if (isKitchenDisabled) {
    if (isFinished) {
      return {
        formatted: isTakeaway ? 'Order picked up' : 'Order served',
        shortFormatted: isTakeaway ? 'Picked Up' : 'Served',
        diffSec: 0,
        minutes: 0,
        seconds: 0,
        isFinished: true,
        isOverdue: false,
        isAwaitingConfirmation: false,
        isTakeaway,
        isKitchenStatusDisabled: true,
        statusMessage: isTakeaway
          ? 'Order collected. Enjoy your meal!'
          : 'Delivered to your table. Enjoy your feast!',
      };
    }

    if (isReady) {
      const readyMessage = isTakeaway
        ? `Ready! Please collect at counter (Token #${tokenStr})`
        : 'Plated! Server is bringing dishes to your table.';
      return {
        formatted: isTakeaway ? 'Ready for Pickup' : 'Ready to Serve',
        shortFormatted: 'Ready',
        diffSec: 0,
        minutes: 0,
        seconds: 0,
        isFinished: true,
        isOverdue: false,
        isAwaitingConfirmation: false,
        isTakeaway,
        isKitchenStatusDisabled: true,
        statusMessage: readyMessage,
      };
    }

    if (isAwaitingConfirmation) {
      return {
        formatted: 'Awaiting confirmation',
        shortFormatted: 'Awaiting approval',
        diffSec: 0,
        minutes: 0,
        seconds: 0,
        isFinished: false,
        isOverdue: false,
        isAwaitingConfirmation: true,
        isTakeaway,
        isKitchenStatusDisabled: true,
        statusMessage: 'Order received. Awaiting cashier confirmation.',
      };
    }

    return {
      formatted: 'Order confirmed',
      shortFormatted: 'Confirmed',
      diffSec: 0,
      minutes: 0,
      seconds: 0,
      isFinished: false,
      isOverdue: false,
      isAwaitingConfirmation: false,
      isTakeaway,
      isKitchenStatusDisabled: true,
      statusMessage: 'Order confirmed and received by restaurant.',
    };
  }

  if (isFinished) {
    return {
      formatted: isTakeaway ? 'Order picked up' : 'Order served',
      shortFormatted: isTakeaway ? 'Picked Up' : 'Served',
      diffSec: 0,
      minutes: 0,
      seconds: 0,
      isFinished: true,
      isOverdue: false,
      isAwaitingConfirmation: false,
      isTakeaway,
      isKitchenStatusDisabled: false,
      statusMessage: isTakeaway
        ? 'Order collected. Enjoy your meal!'
        : 'Delivered to your table. Enjoy your feast!',
    };
  }

  if (isReady) {
    const readyMessage = isTakeaway
      ? `Ready! Please collect at counter (Token #${tokenStr})`
      : 'Plated! Server is bringing dishes to your table.';
    return {
      formatted: 'Ready to serve!',
      shortFormatted: isTakeaway ? 'Ready for Pickup' : 'Ready to Serve',
      diffSec: 0,
      minutes: 0,
      seconds: 0,
      isFinished: true,
      isOverdue: false,
      isAwaitingConfirmation: false,
      isTakeaway,
      isKitchenStatusDisabled: false,
      statusMessage: readyMessage,
    };
  }

  const prepMinutes = getOrderPreparationTimeMinutes(order, catalog);

  if (isAwaitingConfirmation) {
    return {
      formatted: `~${prepMinutes}m once approved`,
      shortFormatted: 'Awaiting approval',
      diffSec: prepMinutes * 60,
      minutes: prepMinutes,
      seconds: 0,
      isFinished: false,
      isOverdue: false,
      isAwaitingConfirmation: true,
      isTakeaway,
      statusMessage: 'Awaiting cashier confirmation before kitchen preparation begins.',
    };
  }

  // Phase 2: Active Preparation & Countdown
  const targetMs = getOrderTargetEndTimeMs(order, catalog);

  if (!targetMs) {
    return {
      formatted: `~${prepMinutes} mins remaining`,
      shortFormatted: `~${prepMinutes}m left`,
      diffSec: prepMinutes * 60,
      minutes: prepMinutes,
      seconds: 0,
      isFinished: false,
      isOverdue: false,
      isAwaitingConfirmation: false,
      isTakeaway,
      statusMessage: 'Dishes are being freshly prepared in the kitchen.',
    };
  }

  const now = Date.now();
  const diffSec = Math.floor((targetMs - now) / 1000);

  if (diffSec <= 0) {
    return {
      formatted: 'Finishing touches...',
      shortFormatted: 'Almost ready!',
      diffSec: 0,
      minutes: 0,
      seconds: 0,
      isFinished: false,
      isOverdue: true,
      isAwaitingConfirmation: false,
      isTakeaway,
      statusMessage: 'Almost ready! Finishing touches in kitchen...',
    };
  }

  const minutes = Math.floor(diffSec / 60);
  const seconds = diffSec % 60;

  const timerText =
    minutes > 0
      ? `${minutes}m ${seconds.toString().padStart(2, '0')}s`
      : `${seconds}s`;

  return {
    formatted: `${timerText} remaining`,
    shortFormatted: `${timerText} left`,
    diffSec,
    minutes,
    seconds,
    isFinished: false,
    isOverdue: false,
    isAwaitingConfirmation: false,
    isTakeaway,
    statusMessage: 'Dishes are being freshly prepared in the kitchen.',
  };
};

/* =========================================================
   DISCOVERY, LOCATION & DELIVERY APIs
========================================================= */

const RECENT_RESTAURANTS_KEY = 'menza_recent_restaurants';
const SAVED_ADDRESSES_KEY = 'menza_saved_delivery_addresses';
const LAST_LOCATION_KEY = 'menza_last_customer_location';

export const getLastCustomerLocation = () => {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LAST_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
      return parsed;
    }
  } catch {}
  return null;
};

export const saveLastCustomerLocation = (loc) => {
  if (typeof localStorage === 'undefined' || !loc) return;
  try {
    localStorage.setItem(LAST_LOCATION_KEY, JSON.stringify({
      lat: Number(loc.lat),
      lng: Number(loc.lng),
      label: loc.label || loc.city || 'Current Location',
      city: loc.city || '',
      updatedAt: Date.now(),
    }));
  } catch {}
};

export const clearLastCustomerLocation = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(LAST_LOCATION_KEY);
  } catch {}
};

export const getRecentRestaurants = () => {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_RESTAURANTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveRecentRestaurant = (catalogOrRest) => {
  if (typeof localStorage === 'undefined' || !catalogOrRest) return;
  try {
    const encId = catalogOrRest.encryptedRestaurantId || catalogOrRest.encRestId || '';
    const restId = Number(catalogOrRest.restaurantId || catalogOrRest.id || 0);
    if (!encId && !restId) return;

    const entry = {
      restaurantId: restId,
      encryptedRestaurantId: encId || encryptRestaurantId(restId),
      storeSlug: catalogOrRest.storeSlug || null,
      restaurantName: catalogOrRest.restaurantName || catalogOrRest.name || 'Restaurant',
      city: catalogOrRest.city || '',
      address: catalogOrRest.address || '',
      logoUrl: catalogOrRest.logoUrl || catalogOrRest.imageUrl || catalogOrRest.bannerImageUrl || null,
      bannerImageUrl: catalogOrRest.bannerImageUrl || catalogOrRest.imageUrl || null,
      dietaryType: catalogOrRest.dietaryType || 'VegAndNonVeg',
      isDeliveryEnabled: Boolean(catalogOrRest.isDeliveryEnabled),
      visitedAt: Date.now(),
    };

    const existing = getRecentRestaurants().filter(
      (r) =>
        (encId && r.encryptedRestaurantId !== encId) &&
        (!restId || Number(r.restaurantId) !== restId)
    );
    const updated = [entry, ...existing].slice(0, 10);
    localStorage.setItem(RECENT_RESTAURANTS_KEY, JSON.stringify(updated));
  } catch {}
};

const normalizeNearbyRestaurantCard = (rest) => {
  if (!rest || typeof rest !== 'object') return rest;
  const banner = getOriginalImageUrl(
    rest.bannerImageUrl ||
      rest.BannerImageUrl ||
      rest.imageUrl ||
      rest.ImageUrl ||
      rest.bannerUrl ||
      rest.storeImageUrl ||
      ''
  );
  const logo = getOriginalImageUrl(
    rest.logoUrl ||
      rest.LogoUrl ||
      rest.restaurantLogoUrl ||
      rest.storeLogo ||
      ''
  );
  return {
    ...rest,
    bannerImageUrl: banner || null,
    logoUrl: logo || null,
  };
};

const NEARBY_CACHE_TTL_MS = 30_000;
const nearbyDiscoveryCache = new Map();

const normalizeNearbyDishMatch = (dish) => {
  if (!dish || typeof dish !== 'object') return dish;
  return {
    ...dish,
    imageUrl: getOriginalImageUrl(dish.imageUrl || dish.ImageUrl || '') || null,
    restaurantLogoUrl:
      getOriginalImageUrl(dish.restaurantLogoUrl || dish.RestaurantLogoUrl || dish.logoUrl || '') ||
      null,
    restaurantBannerImageUrl:
      getOriginalImageUrl(
        dish.restaurantBannerImageUrl || dish.RestaurantBannerImageUrl || dish.bannerImageUrl || ''
      ) || null,
  };
};

export const getNearbyRestaurants = async ({
  lat = null,
  lng = null,
  radiusKm = 10,
  dietary = 'all',
  mode = 'all',
  q = '',
  city = '',
  minRating = null,
  freeDelivery = false,
  maxPrepMinutes = null,
  sortBy = 'recommended',
  page = 1,
  pageSize = 50,
  signal = undefined,
  forceRefresh = false,
} = {}) => {
  try {
    const params = new URLSearchParams();
    if (lat !== null && lat !== undefined && !isNaN(Number(lat))) {
      params.set('lat', String(Number(lat)));
    }
    if (lng !== null && lng !== undefined && !isNaN(Number(lng))) {
      params.set('lng', String(Number(lng)));
    }
    params.set('radiusKm', String(radiusKm || 10));
    if (dietary && dietary !== 'all') params.set('dietary', dietary);
    if (mode && mode !== 'all') params.set('mode', mode);
    if (q && q.trim()) params.set('q', q.trim());
    if (city && city.trim()) params.set('city', city.trim());
    if (minRating !== null && minRating !== undefined && Number(minRating) > 0) {
      params.set('minRating', String(Number(minRating)));
    }
    if (freeDelivery) {
      params.set('freeDelivery', 'true');
    }
    if (maxPrepMinutes !== null && maxPrepMinutes !== undefined && Number(maxPrepMinutes) > 0) {
      params.set('maxPrepMinutes', String(Number(maxPrepMinutes)));
    }
    if (sortBy && sortBy !== 'recommended') {
      params.set('sortBy', String(sortBy));
    }
    params.set('page', String(page || 1));
    params.set('pageSize', String(pageSize || 50));

    const cacheKey = params.toString();
    if (!forceRefresh) {
      const cached = nearbyDiscoveryCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < NEARBY_CACHE_TTL_MS) {
        return cached.data;
      }
    }

    const res = await api.get(`/api/public/store/nearby?${cacheKey}`, signal ? { signal } : undefined);
    const payload = res?.data?.data || res?.data;
    if (payload && Array.isArray(payload.items)) {
      const resolvedPage = Number(payload.page) > 0 ? Number(payload.page) : Number(page) || 1;
      const resolvedPageSize = Number(payload.pageSize) > 0 ? Number(payload.pageSize) : Number(pageSize) || 50;
      const resolvedTotalCount = Number.isFinite(Number(payload.totalCount))
        ? Number(payload.totalCount)
        : payload.items.length;
      const resolvedTotalPages = Number.isFinite(Number(payload.totalPages))
        ? Number(payload.totalPages)
        : resolvedPageSize > 0
        ? Math.ceil(resolvedTotalCount / resolvedPageSize)
        : 0;
      const resolvedHasMore =
        typeof payload.hasMore === 'boolean'
          ? payload.hasMore
          : resolvedPage * resolvedPageSize < resolvedTotalCount;

      const normalized = {
        ...payload,
        page: resolvedPage,
        pageSize: resolvedPageSize,
        totalCount: resolvedTotalCount,
        totalPages: resolvedTotalPages,
        hasMore: resolvedHasMore,
        items: payload.items.map(normalizeNearbyRestaurantCard),
        availableCuisines: Array.isArray(payload.availableCuisines)
          ? payload.availableCuisines.map((c) => ({
              ...c,
              imageUrl: getOriginalImageUrl(c?.imageUrl || '') || null,
            }))
          : [],
        matchedDishes: Array.isArray(payload.matchedDishes)
          ? payload.matchedDishes.map(normalizeNearbyDishMatch)
          : [],
      };
      if (nearbyDiscoveryCache.size >= 25) {
        const oldestKey = nearbyDiscoveryCache.keys().next().value;
        if (oldestKey !== undefined) nearbyDiscoveryCache.delete(oldestKey);
      }
      nearbyDiscoveryCache.set(cacheKey, { ts: Date.now(), data: normalized });
      return normalized;
    }
    if (Array.isArray(payload)) {
      return {
        page: 1,
        pageSize: payload.length,
        totalCount: payload.length,
        totalPages: payload.length > 0 ? 1 : 0,
        hasMore: false,
        items: payload.map(normalizeNearbyRestaurantCard),
        availableCuisines: [],
        matchedDishes: [],
      };
    }
  } catch (e) {
    if (axios.isCancel(e) || e?.code === 'ERR_CANCELED' || e?.name === 'CanceledError') {
      return {
        aborted: true,
        page: 1,
        pageSize: 50,
        totalCount: 0,
        totalPages: 0,
        hasMore: false,
        items: [],
        availableCuisines: [],
        matchedDishes: [],
      };
    }
    logger.warn('DISCOVERY', 'NEARBY_FETCH_FAILED', 'Failed to fetch nearby restaurants', { error: e?.message });
  }
  return {
    page: 1,
    pageSize: 50,
    totalCount: 0,
    totalPages: 0,
    hasMore: false,
    items: [],
    availableCuisines: [],
    matchedDishes: [],
  };
};

export const getCustomerDeliveryAddresses = async (mobileNumber = '') => {
  const deviceId = getDeviceId();
  const cleanMobile = sanitizeIndianMobile(mobileNumber || '');
  try {
    const params = new URLSearchParams();
    if (cleanMobile) params.set('mobile', cleanMobile);
    if (deviceId) params.set('deviceId', deviceId);

    const res = await api.get(`/api/public/store/addresses?${params.toString()}`);
    const data = res?.data?.data || res?.data;
    if (Array.isArray(data)) {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(SAVED_ADDRESSES_KEY, JSON.stringify(data));
        } catch {}
      }
      return data;
    }
  } catch (e) {
    logger.warn('DELIVERY', 'ADDRESSES_FETCH_FAILED', 'Failed to load customer addresses from API', { error: e?.message });
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const cached = JSON.parse(localStorage.getItem(SAVED_ADDRESSES_KEY) || '[]');
      if (Array.isArray(cached)) return cached;
    } catch {}
  }
  return [];
};

export const saveCustomerDeliveryAddress = async (addressPayload) => {
  const deviceId = getDeviceId();
  const body = {
    ...addressPayload,
    deviceId: addressPayload?.deviceId || deviceId,
    mobileNumber: addressPayload?.mobileNumber
      ? sanitizeIndianMobile(addressPayload.mobileNumber)
      : undefined,
    latitude: Number(addressPayload?.latitude ?? 0),
    longitude: Number(addressPayload?.longitude ?? 0),
  };

  const res = await api.post('/api/public/store/addresses', body);
  const saved = res?.data?.data || res?.data;
  if (typeof localStorage !== 'undefined' && saved) {
    try {
      const existing = JSON.parse(localStorage.getItem(SAVED_ADDRESSES_KEY) || '[]');
      const filtered = Array.isArray(existing)
        ? existing.filter((a) => Number(a.id) !== Number(saved.id))
        : [];
      localStorage.setItem(SAVED_ADDRESSES_KEY, JSON.stringify([saved, ...filtered].slice(0, 15)));
    } catch {}
  }
  return saved;
};

export const deleteCustomerDeliveryAddress = async (addressId, mobileNumber = '') => {
  const deviceId = getDeviceId();
  const cleanMobile = sanitizeIndianMobile(mobileNumber || '');
  const params = new URLSearchParams();
  if (cleanMobile) params.set('mobile', cleanMobile);
  if (deviceId) params.set('deviceId', deviceId);

  const res = await api.delete(`/api/public/store/addresses/${addressId}?${params.toString()}`);
  if (typeof localStorage !== 'undefined') {
    try {
      const existing = JSON.parse(localStorage.getItem(SAVED_ADDRESSES_KEY) || '[]');
      if (Array.isArray(existing)) {
        localStorage.setItem(
          SAVED_ADDRESSES_KEY,
          JSON.stringify(existing.filter((a) => Number(a.id) !== Number(addressId)))
        );
      }
    } catch {}
  }
  return res?.data?.data || res?.data || { success: true };
};

export const checkDeliveryServiceability = async ({
  encryptedRestaurantId = '',
  restaurantId = null,
  customerLat,
  customerLng,
  orderSubTotal = 0,
  customerState = null,
  customerStateCode = null,
}) => {
  const res = await api.post('/api/public/store/delivery/check-serviceability', {
    encryptedRestaurantId: encryptedRestaurantId || null,
    restaurantId: restaurantId ? Number(restaurantId) : null,
    customerLat: Number(customerLat),
    customerLng: Number(customerLng),
    orderSubTotal: Number(orderSubTotal || 0),
    customerState: customerState || null,
    customerStateCode: customerStateCode || null,
  });
  return res?.data?.data || res?.data;
};

/* =========================================================
   ORDER RATINGS & FEEDBACK
========================================================= */

export const getOrderReview = async (orderId) => {
  if (!orderId) return null;
  try {
    const res = await api.get(`/api/public/store/order/${orderId}/review`);
    return res?.data || null;
  } catch {
    return null;
  }
};

export const submitOrderReview = async (orderId, payload) => {
  const res = await api.post(`/api/public/store/order/${orderId}/review`, payload);
  return res?.data;
};

export const cancelPublicOrder = async (orderId, { phone = '', reason = '' } = {}) => {
  const res = await api.post(`/api/public/store/order/${orderId}/cancel`, {
    phone: phone || undefined,
    reason: reason || undefined,
  });
  return res?.data;
};

export const getRestaurantReviews = async (restaurantId, { minRating = null, page = 1, pageSize = 10 } = {}) => {
  if (!restaurantId) return null;
  const params = new URLSearchParams();
  if (minRating) params.set('minRating', String(minRating));
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  const res = await api.get(`/api/public/store/restaurant/${restaurantId}/reviews?${params.toString()}`);
  return res?.data || null;
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default api;