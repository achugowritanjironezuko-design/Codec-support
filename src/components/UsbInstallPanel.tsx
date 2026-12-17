import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileUp,
  Loader2,
  Terminal,
  Usb,
} from 'lucide-react';
import {
  findAdbEndpointConfig,
  installApkOverWebUsb,
  requestAdbUsbDevice,
  WebUSBDeviceLike,
} from '../utils/webAdb';

interface UsbInstallPanelProps {
  onDownloadZip: () => void;
  exportSuccess: boolean;
}

export const UsbInstallPanel: React.FC<UsbInstallPanelProps> = ({
  onDownloadZip,
  exportSuccess,
}) => {
  const [osTab, setOsTab] = useState<'windows' | 'maclinux'>('windows');
  const [isEmbeddedFrame, setIsEmbeddedFrame] = useState(false);
  const [standaloneUrl, setStandaloneUrl] = useState('');
  const [selectedDevice, setSelectedDevice] = useState<WebUSBDeviceLike | null>(null);
  const [selectedApk, setSelectedApk] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [installProgress, setInstallProgress] = useState<{
    active: boolean;
    stage: string;
    percent: number;
  }>({ active: false, stage: '', percent: 0 });
  const [usbStatus, setUsbStatus] = useState<
    | { state: 'idle' }
    | { state: 'ready'; title: string; detail: string }
    | { state: 'installed'; title: string; detail: string }
    | { state: 'error'; message: string; needsStandaloneTab?: boolean }
  >({ state: 'idle' });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      setIsEmbeddedFrame(window.self !== window.top);
    } catch {
      setIsEmbeddedFrame(true);
    }
    setStandaloneUrl(`${window.location.origin}/#usb-install`);
  }, []);

  const installCommand =
    osTab === 'windows'
      ? 'adb devices; gradle installDebug; adb shell pm grant com.codeclock.pro android.permission.WRITE_SECURE_SETTINGS'
      : 'adb devices && gradle installDebug && adb shell pm grant com.codeclock.pro android.permission.WRITE_SECURE_SETTINGS';

  const apkOnlyCommand =
    osTab === 'windows'
      ? 'adb install -r app-debug.apk; adb shell pm grant com.codeclock.pro android.permission.WRITE_SECURE_SETTINGS'
      : 'adb install -r app-debug.apk && adb shell pm grant com.codeclock.pro android.permission.WRITE_SECURE_SETTINGS';

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleSelectApkFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setUsbStatus({
        state: 'error',
        message:
          'Please select a compiled .apk binary (for example app-debug.apk). Do not select the .zip source archive directly.',
      });
      return;
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      setUsbStatus({
        state: 'error',
        message: 'The selected file is not a valid Android APK package.',
      });
      return;
    }

    setSelectedApk({ name: file.name, bytes });
    setUsbStatus({
      state: 'ready',
      title: `APK Loaded: ${file.name} (${(bytes.length / (1024 * 1024)).toFixed(2)} MB)`,
      detail: selectedDevice
        ? 'USB phone and APK are both ready. Click "Install APK Directly via USB" to flash.'
        : 'Now connect your phone via USB and click "Install APK Directly via USB".',
    });
  };

  const handleConnectUsbPhone = async (): Promise<WebUSBDeviceLike | null> => {
    try {
      const device = await requestAdbUsbDevice();
      const ep = findAdbEndpointConfig(device);
      const name =
        [device.manufacturerName, device.productName].filter(Boolean).join(' ') ||
        'Android USB Device';
      const vidPid = `${device.vendorId.toString(16).padStart(4, '0')}:${device.productId
        .toString(16)
        .padStart(4, '0')}`;

      setSelectedDevice(device);
      setUsbStatus({
        state: 'ready',
        title: `USB Phone Connected: ${name} (${vidPid})`,
        detail: ep
          ? 'ADB bulk USB interface detected. Select app-debug.apk and click "Install APK Directly via USB".'
          : 'USB device selected, but ADB bulk endpoints were not exposed. Enable USB Debugging on your phone.',
      });
      return device;
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toLowerCase().includes('no device selected')) {
        setUsbStatus({
          state: 'error',
          message:
            'No ADB USB device selected. Enable USB Debugging in Developer Options and use a data-capable USB cable.',
        });
      } else if (
        raw.toLowerCase().includes('permissions policy') ||
        raw.toLowerCase().includes('disallowed') ||
        raw.toLowerCase().includes('access denied')
      ) {
        setUsbStatus({
          state: 'error',
          message:
            'This embedded preview frame blocks direct WebUSB access. Open the standalone tab to unlock direct USB installation.',
          needsStandaloneTab: true,
        });
      } else {
        setUsbStatus({
          state: 'error',
          message: raw,
        });
      }
      return null;
    }
  };

  const handleDirectUsbInstall = async () => {
    if (!selectedApk) {
      fileInputRef.current?.click();
      return;
    }

    const device = selectedDevice ?? (await handleConnectUsbPhone());
    if (!device) return;

    setInstallProgress({
      active: true,
      stage: 'Opening USB ADB connection...',
      percent: 2,
    });
    setUsbStatus({ state: 'idle' });

    try {
      const result = await installApkOverWebUsb(device, selectedApk.bytes, (stage, percent) => {
        setInstallProgress({ active: true, stage, percent });
      });

      setInstallProgress({ active: false, stage: '', percent: 100 });
      setUsbStatus({
        state: 'installed',
        title: `Installed ${selectedApk.name} directly onto your phone via USB!`,
        detail: `${result.deviceBanner || 'Android device'} · pm install: ${result.installOutput}${
          result.grantOutput ? ` · ${result.grantOutput}` : ' · WRITE_SECURE_SETTINGS granted'
        }`,
      });
    } catch (err) {
      setInstallProgress({ active: false, stage: '', percent: 0 });
      const msg = err instanceof Error ? err.message : String(err);
      setUsbStatus({
        state: 'error',
        message: msg,
        needsStandaloneTab: isEmbeddedFrame && msg.toLowerCase().includes('policy'),
      });
    }
  };

  return (
    <div
      id="usb-install"
      className="border-b border-slate-200 bg-slate-50/70 p-6 dark:border-slate-800 dark:bg-[#0F141C]"
    >
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Usb className="h-4 w-4 text-blue-500" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Direct Install to Android Phone via USB (WebUSB ADB)
            </h3>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Select your compiled <code>app-debug.apk</code> (built via the included GitHub Actions
            cloud workflow or Android Studio) and install it directly over USB from Chrome/Edge
            without installing ADB on your PC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isEmbeddedFrame && standaloneUrl && (
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-500/20 dark:text-blue-300"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open Standalone Tab</span>
            </a>
          )}
          <button
            type="button"
            onClick={handleConnectUsbPhone}
            disabled={installProgress.active}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#19202B] dark:text-slate-200 dark:hover:bg-[#222B3A]"
          >
            <Usb className="h-3.5 w-3.5 text-blue-500" />
            <span>{selectedDevice ? 'Switch USB Phone' : '1. Connect USB Phone'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            className="hidden"
            onChange={(e) => {
              void handleSelectApkFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={installProgress.active}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#19202B] dark:text-slate-200 dark:hover:bg-[#222B3A]"
          >
            <FileUp className="h-3.5 w-3.5 text-emerald-500" />
            <span>{selectedApk ? selectedApk.name : '2. Select app-debug.apk'}</span>
          </button>

          <button
            type="button"
            onClick={handleDirectUsbInstall}
            disabled={installProgress.active}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
          >
            {installProgress.active ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Usb className="h-3.5 w-3.5" />
            )}
            <span>
              {installProgress.active ? 'Installing via USB...' : '3. Install APK Directly via USB'}
            </span>
          </button>
        </div>
      </div>

      {installProgress.active && (
        <div className="mt-4 space-y-2 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-blue-700 dark:text-blue-300">
            <span>{installProgress.stage}</span>
            <span className="font-mono tabular-nums">{installProgress.percent}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-blue-950/20 dark:bg-blue-950">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-200"
              style={{ width: `${installProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {(usbStatus.state === 'ready' || usbStatus.state === 'installed') && (
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">{usbStatus.title}</div>
            <div className="mt-0.5 opacity-90">{usbStatus.detail}</div>
          </div>
        </div>
      )}

      {usbStatus.state === 'error' && (
        <div className="mt-4 flex flex-col justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 sm:flex-row sm:items-center dark:text-amber-300">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{usbStatus.message}</span>
          </div>
          {usbStatus.needsStandaloneTab && standaloneUrl && (
            <div className="flex shrink-0 items-center gap-2">
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1.5 font-medium text-white transition-colors hover:bg-amber-500 whitespace-nowrap"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Open Standalone Tab</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopy('app-url', standaloneUrl)}
                className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-white/80 px-2.5 py-1.5 font-medium text-amber-900 transition-colors hover:bg-white dark:bg-[#121720] dark:text-amber-200 whitespace-nowrap"
              >
                {copiedKey === 'app-url' ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedKey === 'app-url' ? 'Copied URL' : 'Copy URL'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#121720]">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Step 1 · Enable USB Debugging on Phone
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Open <strong>Settings &gt; About phone</strong>, tap <strong>Build number</strong> 7
            times, enable <strong>USB debugging</strong> in Developer options, connect USB cable to
            your PC, and close any local <code>adb.exe</code> (run <code>adb kill-server</code> if
            Windows reports the USB port is busy).
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#121720]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Step 2 · Get app-debug.apk (Cloud or PC)
            </div>
            <button
              type="button"
              onClick={onDownloadZip}
              className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {exportSuccess ? 'Downloaded ZIP' : 'Download ZIP'}
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            No Android Studio installed? Upload the ZIP to a GitHub repo and GitHub Actions (
            <code>build-debug-apk.yml</code>) compiles <code>app-debug.apk</code> for you in ~2
            min—then select it above to install directly over USB.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#121720]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Terminal className="h-3.5 w-3.5 text-blue-500" />
              <span>Step 3 · PC Terminal / Android Studio</span>
            </div>
            <div className="flex items-center rounded bg-slate-100 p-0.5 text-[11px] dark:bg-[#0A0D12]">
              <button
                type="button"
                onClick={() => setOsTab('windows')}
                className={`rounded px-2 py-0.5 font-medium ${
                  osTab === 'windows'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#19202B] dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Windows
              </button>
              <button
                type="button"
                onClick={() => setOsTab('maclinux')}
                className={`rounded px-2 py-0.5 font-medium ${
                  osTab === 'maclinux'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#19202B] dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Mac/Linux
              </button>
            </div>
          </div>

          <div className="mt-2 space-y-2">
            <div className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-[#0A0D12]">
              <code className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-200">
                {installCommand}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('usb-cli', installCommand)}
                aria-label="Copy USB build and install command"
                className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
              >
                {copiedKey === 'usb-cli' ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedKey === 'usb-cli' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-[#0A0D12]">
              <code className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-200">
                {apkOnlyCommand}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('apk-only', apkOnlyCommand)}
                aria-label="Copy APK-only USB install command"
                className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
              >
                {copiedKey === 'apk-only' ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedKey === 'apk-only' ? 'Copied' : 'APK'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
