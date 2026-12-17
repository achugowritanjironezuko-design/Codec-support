import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onFallbackAction: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onFallbackAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [isEmbeddedFrame, setIsEmbeddedFrame] = useState(false);
  const [standaloneUrl, setStandaloneUrl] = useState('');

  useEffect(() => {
    try {
      setIsEmbeddedFrame(window.self !== window.top);
    } catch {
      setIsEmbeddedFrame(true);
    }
    setStandaloneUrl(window.location.origin);
  }, []);

  if (isInstalled) {
    return (
      <button
        type="button"
        onClick={onFallbackAction}
        className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
      >
        <Download className="h-4 w-4" />
        <span>Get Android APK</span>
      </button>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
      >
        <Smartphone className="h-4 w-4" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#121720]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Install CodecLock Pro
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#19202B] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                1. Tap the <strong>Share</strong> icon in Safari.
                <br />
                2. Select <strong>Add to Home Screen</strong> to launch CodecLock Pro full-screen.
              </p>
            ) : (
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <p>
                  <strong>1. Install as Desktop / Mobile App (PWA):</strong> Embedded preview frames
                  hide Chrome&apos;s install prompt. Open the standalone tab below and click{' '}
                  <strong>Install App</strong>.
                </p>
                <p>
                  <strong>2. Install Native Android App via USB:</strong> System-level Bluetooth
                  codec locking requires the native Android APK. Connect your phone via USB cable
                  and follow the <strong>Install via USB</strong> steps (Android Studio Run or{' '}
                  <code>adb install -r app-debug.apk</code>).
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              {isEmbeddedFrame && standaloneUrl && (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-500/20 dark:text-blue-300"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Standalone Tab</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowGuide(false);
                  onFallbackAction();
                }}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#19202B]"
              >
                Install via USB / APK
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
