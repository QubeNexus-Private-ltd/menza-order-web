/**
 * Application Configuration & Environment Variable Manager
 * 
 * Centralizes all environment configuration values loaded from .env via Vite / dotenv.
 * Eliminates hardcoded URLs, sensitive seeds, and credentials from source code for security.
 */

// Helper to safely read string environment variables
const readEnv = (key: string, defaultValue = ''): string => {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key] !== undefined) {
    const val = String(import.meta.env[key]).trim();
    if (val.length > 0) return val;
  }
  return defaultValue;
};

// Helper to safely read number environment variables
const readEnvNumber = (key: string, defaultValue: number): number => {
  const val = readEnv(key);
  if (!val) return defaultValue;
  const num = Number(val);
  return isNaN(num) ? defaultValue : num;
};

// Raw base values
const rawApiBase = readEnv(
  'VITE_API_BASE_URL',
  'https://menzaposapi20260927220419-efbdafa3buaccge8.centralindia-01.azurewebsites.net'
);
const cleanApiBase = rawApiBase.replace(/\/+$/, '').replace(/\/api$/, '');

const rawBlobBase = readEnv(
  'VITE_AZURE_BLOB_BASE_URL',
  'https://screstdev.blob.core.windows.net/sarest/'
);
const cleanBlobBase = rawBlobBase.replace(/\/+$/, '') + '/';

const rawSignalRUrl = readEnv('VITE_SIGNALR_HUB_URL', '');
const cleanSignalRUrl = rawSignalRUrl
  ? rawSignalRUrl.replace(/\/+$/, '')
  : `${cleanApiBase}/hubs/order`;

export const ENV = {
  /**
   * Backend REST API Base URL
   */
  API_BASE_URL: cleanApiBase,

  /**
   * SignalR Real-Time WebSocket Hub URL
   */
  SIGNALR_HUB_URL: cleanSignalRUrl,

  /**
   * Azure Blob Storage Base CDN URL for images
   */
  AZURE_BLOB_BASE_URL: cleanBlobBase,

  /**
   * Encryption salt seed used for hashing/obfuscating IDs
   */
  ENCRYPTION_SALT: readEnv('VITE_ENCRYPTION_SALT', 'MenzaSalt2026'),

  /**
   * Cashfree Gateway Environment: 'production' | 'sandbox'
   */
  CASHFREE_MODE: (readEnv('VITE_CASHFREE_MODE', 'sandbox').toLowerCase() === 'production'
    ? 'production'
    : 'sandbox') as 'production' | 'sandbox',

  /**
   * Axios Request Timeout in ms (default: 7000ms)
   */
  API_TIMEOUT_MS: readEnvNumber('VITE_API_TIMEOUT_MS', 7000),

  /**
   * Public Web Application Origin (for generating QR codes and share links)
   */
  APP_URL: readEnv('VITE_APP_URL', 'https://menza-order-web.vercel.app'),

  /**
   * Default Veg Fallback Image CDN
   */
  DEFAULT_VEG_IMAGE: readEnv(
    'VITE_DEFAULT_VEG_IMAGE',
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600'
  ),

  /**
   * Default Non-Veg Fallback Image CDN
   */
  DEFAULT_NON_VEG_IMAGE: readEnv(
    'VITE_DEFAULT_NON_VEG_IMAGE',
    'https://images.unsplash.com/photo-1544025162-d76694265947?w=600'
  ),

  /**
   * Application Display Name
   */
  APP_NAME: readEnv('VITE_APP_NAME', 'MenzaOrder'),

  /**
   * Toggle central marketplace discovery landing page (/ and /search).
   * Keep false in B2B SaaS mode so LandingPage code remains intact without exposing central discovery.
   */
  ENABLE_MARKETPLACE_LANDING:
    readEnv('VITE_ENABLE_MARKETPLACE_LANDING', 'false').toLowerCase() === 'true',

  /**
   * Toggle B2B SaaS Direct Storefront Billing Mode (Restaurant bills directly; Platform Fee = 0).
   */
  DIRECT_SAAS_MODE:
    readEnv('VITE_DIRECT_SAAS_MODE', 'true').toLowerCase() !== 'false',

  /**
   * Google Maps JavaScript API Key (v=weekly / Places New / Advanced Markers)
   */
  GOOGLE_MAPS_API_KEY: readEnv('VITE_GOOGLE_MAPS_API_KEY', ''),

  /**
   * Google Maps Cloud Map ID (required for AdvancedMarkerElement; defaults to DEMO_MAP_ID)
   */
  GOOGLE_MAPS_MAP_ID: readEnv('VITE_GOOGLE_MAPS_MAP_ID', 'DEMO_MAP_ID'),

  /**
   * Configurable GST / ECO Section 9(5) & Qubenexus Technologies Pvt. Ltd. Billing Fallbacks
   * (Overridden dynamically at runtime whenever the backend API returns store/serviceability GST config)
   */
  CHARGE_ECO_FOOD_GST_UNREGISTERED:
    readEnv('VITE_CHARGE_ECO_FOOD_GST_UNREGISTERED', 'false').toLowerCase() === 'true',
  ECO_FOOD_CGST_PCT: readEnvNumber('VITE_ECO_FOOD_CGST_PCT', 0),
  ECO_FOOD_SGST_PCT: readEnvNumber('VITE_ECO_FOOD_SGST_PCT', 0),
  DELIVERY_FEE_GST_PCT: readEnvNumber('VITE_DELIVERY_FEE_GST_PCT', 18),
  PLATFORM_FEE_AMOUNT: readEnvNumber('VITE_PLATFORM_FEE_AMOUNT', 0),
  PLATFORM_FEE_GST_PCT: readEnvNumber('VITE_PLATFORM_FEE_GST_PCT', 0),
  PLATFORM_LEGAL_NAME: readEnv(
    'VITE_PLATFORM_LEGAL_NAME',
    'Qubenexus Technologies Private Limited'
  ),
  PLATFORM_GSTIN: readEnv('VITE_PLATFORM_GSTIN', '23AABCQ2654A1Z1'),
  PLATFORM_STATE_CODE: readEnv('VITE_PLATFORM_STATE_CODE', '23'),
  PLATFORM_STATE_NAME: readEnv('VITE_PLATFORM_STATE_NAME', 'Madhya Pradesh'),
  PLATFORM_ADDRESS: readEnv(
    'VITE_PLATFORM_ADDRESS',
    'Plot No 31 Sage Sun City Phase-2, Katara Extension, Bhopal, Madhya Pradesh'
  ),

  /**
   * Vite Runtime Mode ('development' | 'production')
   */
  MODE: typeof import.meta !== 'undefined' && import.meta.env?.MODE ? import.meta.env.MODE : 'production',
  IS_PROD: Boolean(typeof import.meta !== 'undefined' && import.meta.env?.PROD),
  IS_DEV: Boolean(typeof import.meta !== 'undefined' && import.meta.env?.DEV),
} as const;

export default ENV;
