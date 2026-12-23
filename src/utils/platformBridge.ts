/**
 * Cross-platform browser & Android WebView compatibility helpers.
 * Coordinates gracefully with an optional native Android host bridge without assuming
 * JavaScript can grant OS-level camera or location permissions directly.
 */

declare global {
  interface Window {
    MenzaAndroidBridge?: {
      requestCameraPermission?: () => void;
      requestLocationPermission?: () => void;
      readClipboardText?: () => string;
      copyText?: (text: string) => boolean;
      notifyReady?: () => void;
      onBackAtRoot?: () => void;
    };
    AndroidBridge?: {
      requestCameraPermission?: () => void;
      requestLocationPermission?: () => void;
      readClipboardText?: () => string;
      copyText?: (text: string) => boolean;
    };
    handleMenzaAndroidBack?: () => boolean;
  }
}

export function isAndroidWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const hasBridge = Boolean(
    typeof window !== 'undefined' && (window.MenzaAndroidBridge || window.AndroidBridge)
  );
  return hasBridge || (/Android/i.test(ua) && /;\s*wv\)|Version\/\d+\.\d+/i.test(ua));
}

export function requestHostCameraPermission(): void {
  if (typeof window === 'undefined') return;
  try {
    window.MenzaAndroidBridge?.requestCameraPermission?.();
    window.AndroidBridge?.requestCameraPermission?.();
  } catch {
    // Host bridge optional
  }
}

export function requestHostLocationPermission(): void {
  if (typeof window === 'undefined') return;
  try {
    window.MenzaAndroidBridge?.requestLocationPermission?.();
    window.AndroidBridge?.requestLocationPermission?.();
  } catch {
    // Host bridge optional
  }
}

/**
 * Reads clipboard text safely across modern browsers and Android WebView hosts.
 */
export async function readClipboardTextSafe(): Promise<{ text: string; blocked: boolean }> {
  if (typeof window !== 'undefined') {
    try {
      const bridgeText =
        window.MenzaAndroidBridge?.readClipboardText?.() ??
        window.AndroidBridge?.readClipboardText?.();
      if (typeof bridgeText === 'string' && bridgeText.trim()) {
        return { text: bridgeText.trim(), blocked: false };
      }
    } catch {
      // Fall back to Web Clipboard API
    }
  }

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.readText === 'function'
  ) {
    try {
      const clip = await navigator.clipboard.readText();
      return { text: (clip || '').trim(), blocked: false };
    } catch {
      return { text: '', blocked: true };
    }
  }

  return { text: '', blocked: true };
}

/**
 * Writes text to clipboard with execCommand fallback for older Android WebViews.
 */
export async function copyTextSafe(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof window !== 'undefined') {
    try {
      const bridgeOk =
        window.MenzaAndroidBridge?.copyText?.(text) ??
        window.AndroidBridge?.copyText?.(text);
      if (bridgeOk) return true;
    } catch {
      // Fallback below
    }
  }

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Validates callback parameters before triggering UPI or gateway verification.
 */
export function isValidPaymentCallbackParams(search: string): boolean {
  const sp = new URLSearchParams(search || '');
  const hasCashfree = Boolean(sp.get('cf_order_id') || sp.get('order_id') || sp.get('cf_id'));
  const hasUpi = Boolean(
    sp.get('Status') ||
      sp.get('status') ||
      sp.get('responseCode') ||
      sp.get('ApprovalRefNo') ||
      sp.get('approvalRefNo') ||
      sp.get('upi_return') === 'true'
  );
  return hasCashfree || hasUpi;
}
