import React, { useEffect, useRef, useState } from 'react';
import { X, Camera, AlertCircle, RefreshCw, Keyboard, ClipboardPaste } from 'lucide-react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';
import { parseMenzaQrText } from '@shared/qrUtils';
import { readClipboardTextSafe, requestHostCameraPermission } from '../utils/platformBridge';

export interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectScanResult: (encId: string, tableId: string | number | null) => void;
}

export function parseQrText(decodedText: string): { encId: string; tableId: string | number | null } {
  const parsed = parseMenzaQrText(decodedText);
  return { encId: parsed.encId, tableId: parsed.tableId };
}

export default function QrScannerModal({
  visible,
  onClose,
  onSelectScanResult,
}: QrScannerModalProps) {
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [manualInput, setManualInput] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const hasScannedRef = useRef(false);

  const stopScanner = async (scanner: Html5Qrcode | null) => {
    if (!scanner) return;
    try {
      if (scanner.getState() === Html5QrcodeScannerState.SCANNING) {
        await scanner.stop();
      }
      scanner.clear();
    } catch {}
  };

  const handleParsedSubmit = async (rawText: string) => {
    const parsed = parseMenzaQrText(rawText);
    if (!parsed.valid) {
      setScanError(parsed.reason || 'Unrecognized QR code. Please scan a valid Menza QR.');
      hasScannedRef.current = false;
      return;
    }

    if (scannerRef.current) {
      await stopScanner(scannerRef.current);
    }
    onClose();
    setTimeout(() => {
      onSelectScanResult(parsed.encId, parsed.tableId);
    }, 40);
  };

  const startCamera = async () => {
    setIsLoading(true);
    setCameraError(null);
    setScanError(null);
    hasScannedRef.current = false;
    requestHostCameraPermission();

    try {
      const readerEl = document.getElementById('qr-reader');
      if (!readerEl) return;

      if (scannerRef.current) {
        await stopScanner(scannerRef.current);
      }

      const html5QrCode = new Html5Qrcode('qr-reader');
      scannerRef.current = html5QrCode;

      const onScanSuccess = async (decodedText: string) => {
        if (hasScannedRef.current || !decodedText) return;
        hasScannedRef.current = true;
        const parsed = parseMenzaQrText(decodedText);
        if (!parsed.valid) {
          setScanError(parsed.reason || 'Not a Menza restaurant QR code. Try again.');
          // Allow scanning again after brief cooldown
          setTimeout(() => {
            hasScannedRef.current = false;
          }, 1200);
          return;
        }
        await stopScanner(html5QrCode);
        onClose();
        setTimeout(() => {
          onSelectScanResult(parsed.encId, parsed.tableId);
        }, 40);
      };

      const qrConfig = {
        fps: 15,
        qrbox: { width: 240, height: 240 },
        aspectRatio: 1.0,
      };

      try {
        await html5QrCode.start({ facingMode: 'environment' }, qrConfig, onScanSuccess, () => {});
      } catch {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras && cameras.length > 0) {
          await html5QrCode.start(cameras[0].id, qrConfig, onScanSuccess, () => {});
        } else {
          throw new Error('No camera found on this device.');
        }
      }

      setIsLoading(false);
    } catch (err: any) {
      setIsLoading(false);
      setCameraError(
        err?.message?.includes('Permission') || err?.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access or paste a menu link below.'
          : 'Unable to open camera. Paste your table link or store code below.'
      );
    }
  };

  useEffect(() => {
    if (!visible) {
      if (scannerRef.current) {
        stopScanner(scannerRef.current);
      }
      setCameraError(null);
      setScanError(null);
      setManualInput('');
      setIsLoading(true);
      return;
    }

    hasScannedRef.current = false;
    const timer = setTimeout(() => {
      startCamera();
    }, 100);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      if (scannerRef.current) {
        stopScanner(scannerRef.current);
      }
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Scan restaurant QR code"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#18181B] border border-white/10 shadow-2xl overflow-hidden text-white">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E85D04]/20 flex items-center justify-center">
              <Camera className="w-4.5 h-4.5 text-[#FF6B3D]" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">Scan Restaurant or Table QR</h3>
              <p className="text-[11px] text-zinc-400">Instant contactless menu & table ordering</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="p-2 rounded-full text-zinc-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {scanError && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-500/15 border border-amber-400/30 px-3 py-2.5 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
              <span className="flex-1 font-medium">{scanError}</span>
              <button
                type="button"
                onClick={() => setScanError(null)}
                aria-label="Dismiss error"
                className="text-amber-300 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="relative rounded-2xl overflow-hidden bg-black min-h-[260px]">
            {isLoading && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#18181B] z-10 p-4">
                <div className="w-8 h-8 border-2 border-[#E85D04] border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-semibold text-zinc-300 mt-3">Opening camera...</span>
              </div>
            )}

            {cameraError ? (
              <div className="p-6 flex flex-col items-center justify-center text-center min-h-[260px]">
                <AlertCircle className="w-9 h-9 text-red-400 mb-3" />
                <p className="text-xs text-red-200 mb-4 max-w-xs leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="px-4 py-2 bg-[#E85D04] hover:bg-[#D94E04] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Camera</span>
                </button>
              </div>
            ) : (
              <div id="qr-reader" className="w-full min-h-[260px]" />
            )}
          </div>

          {/* Direct link/store code fallback */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleParsedSubmit(manualInput);
            }}
            className="pt-1"
          >
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 mb-1.5">
              <Keyboard className="w-3.5 h-3.5" />
              <span>Or paste a Menza menu link / store code</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => {
                  setManualInput(e.target.value);
                  if (scanError) setScanError(null);
                }}
                placeholder="Paste link or store ID..."
                className="flex-1 min-w-0 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-base sm:text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E85D04]"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await readClipboardTextSafe();
                  if (res.text) {
                    setManualInput(res.text);
                    setScanError(null);
                  } else {
                    setScanError(
                      res.blocked
                        ? 'Clipboard access blocked. Paste directly into the box.'
                        : 'Clipboard is empty.'
                    );
                  }
                }}
                aria-label="Paste from clipboard"
                className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white transition-colors shrink-0 inline-flex items-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Paste</span>
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#E85D04] hover:bg-[#D94E04] text-xs font-extrabold text-white transition-colors shrink-0 cursor-pointer"
              >
                Open
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
