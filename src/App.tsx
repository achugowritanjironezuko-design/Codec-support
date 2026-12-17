import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Cpu,
  Download,
  Lock,
  Moon,
  Pin,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  Terminal,
  Unlock,
  Zap,
} from 'lucide-react';
import {
  AndroidDevicePreview,
  SimAuditLog,
  SimPrivilegeMode,
} from './components/AndroidDevicePreview';
import { FrequencySpectrumCanvas } from './components/FrequencySpectrumCanvas';
import { PWAInstallButton } from './components/PWAInstallButton';
import { UsbInstallPanel } from './components/UsbInstallPanel';
import { ANDROID_PROJECT_FILES, AndroidSourceFile } from './data/androidProject';
import {
  CodecCapabilitySpec,
  formatHexMask,
  formatSampleRate,
  HARDWARE_PROFILES,
  HardwareProfile,
  intersectCapabilities,
  IntersectedCodec,
  sampleRateToBitmask,
} from './data/hardwareProfiles';
import { buildZipBlob } from './utils/zipBuilder';

function nowTimestamp(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(HARDWARE_PROFILES[0].id);
  const [customCodecs, setCustomCodecs] = useState<CodecCapabilitySpec[]>(
    HARDWARE_PROFILES[0].codecs
  );

  const [privilegeMode, setPrivilegeMode] = useState<SimPrivilegeMode>('SHIZUKU_READY');
  const [strictLockEnabled, setStrictLockEnabled] = useState<boolean>(true);
  const [pinnedCodecType, setPinnedCodecType] = useState<number | null>(null);

  const [activeCodecType, setActiveCodecType] = useState<number>(
    HARDWARE_PROFILES[0].defaultNegotiatedCodecType
  );
  const [activeRateHz, setActiveRateHz] = useState<number>(96000);
  const [activeBits, setActiveBits] = useState<number>(24);
  const [activeBitrateKbps, setActiveBitrateKbps] = useState<number>(990);
  const [watchdogInterventions, setWatchdogInterventions] = useState<number>(0);
  const [reassertPulseKey, setReassertPulseKey] = useState<number>(0);
  const [isReassertingPulse, setIsReassertingPulse] = useState<boolean>(false);
  const pulseTimeoutRef = useRef<number | null>(null);

  const [auditLogs, setAuditLogs] = useState<SimAuditLog[]>([
    {
      id: 'init-1',
      time: nowTimestamp(),
      event: 'FIDELITY_LOCKED',
      detail:
        'Sony LDAC · 96 kHz · 24-bit · Stereo · 990 kbps (Shizuku IPC Active)',
      ok: true,
    },
  ]);

  const [matrixFilter, setMatrixFilter] = useState<'all' | 'both' | 'oem'>('all');
  const [selectedSourceId, setSelectedSourceId] = useState<string>(ANDROID_PROJECT_FILES[0].id);
  const [sourceSearch, setSourceSearch] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      window.setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (pulseTimeoutRef.current !== null) {
        window.clearTimeout(pulseTimeoutRef.current);
      }
    };
  }, []);

  const triggerWatchdogPulse = () => {
    if (pulseTimeoutRef.current !== null) {
      window.clearTimeout(pulseTimeoutRef.current);
    }
    setReassertPulseKey((k) => k + 1);
    setIsReassertingPulse(true);
    pulseTimeoutRef.current = window.setTimeout(() => {
      setIsReassertingPulse(false);
    }, 1900);
  };

  const currentProfile: HardwareProfile = useMemo(
    () =>
      HARDWARE_PROFILES.find((p) => p.id === selectedProfileId) ?? HARDWARE_PROFILES[0],
    [selectedProfileId]
  );

  const discoveredCodecs = useMemo(
    () => intersectCapabilities(customCodecs),
    [customCodecs]
  );

  const bestAvailableTarget: IntersectedCodec | null = useMemo(() => {
    if (pinnedCodecType !== null) {
      const pinned = discoveredCodecs.find(
        (c) => c.rawCodecType === pinnedCodecType && c.isSelectableBothSides
      );
      if (pinned) return pinned;
    }
    return discoveredCodecs.find((c) => c.isSelectableBothSides) ?? null;
  }, [discoveredCodecs, pinnedCodecType]);

  const activeCodec: IntersectedCodec | null = useMemo(
    () =>
      discoveredCodecs.find((c) => c.rawCodecType === activeCodecType) ??
      bestAvailableTarget,
    [discoveredCodecs, activeCodecType, bestAvailableTarget]
  );

  const isMaxFidelity = useMemo(() => {
    if (!activeCodec || !bestAvailableTarget) return false;
    return (
      activeCodec.rawCodecType === bestAvailableTarget.rawCodecType &&
      activeRateHz >= bestAvailableTarget.maxSampleRateHz &&
      activeBits >= bestAvailableTarget.maxBitsPerSample &&
      activeBitrateKbps >= bestAvailableTarget.maxBitrateKbps
    );
  }, [activeCodec, bestAvailableTarget, activeRateHz, activeBits, activeBitrateKbps]);

  const appendLog = (event: string, detail: string, ok: boolean) => {
    setAuditLogs((prev) =>
      [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: nowTimestamp(),
          event,
          detail,
          ok,
        },
        ...prev,
      ].slice(0, 12)
    );
  };

  const applyTargetToActiveStream = (
    target: IntersectedCodec,
    priv: SimPrivilegeMode,
    reason: string
  ) => {
    if (priv === 'UNPRIVILEGED') {
      appendLog(
        'LOCK_DENIED',
        `Privilege required to override ${currentProfile.headsetModel} codec config`,
        false
      );
      return;
    }

    setActiveCodecType(target.rawCodecType);
    setActiveRateHz(target.maxSampleRateHz);
    setActiveBits(target.maxBitsPerSample);
    setActiveBitrateKbps(target.maxBitrateKbps);
    const modeName =
      priv === 'SHIZUKU_READY' ? 'Shizuku IPC Active' : 'ADB Secure Settings';
    appendLog(
      reason,
      `${target.systemName} · ${formatSampleRate(target.maxSampleRateHz)} · ${target.maxBitsPerSample}-bit · Stereo · ${target.maxBitrateKbps} kbps (${modeName})`,
      true
    );
  };

  const handleSelectProfile = (profileId: string) => {
    const profile =
      HARDWARE_PROFILES.find((p) => p.id === profileId) ?? HARDWARE_PROFILES[0];
    setSelectedProfileId(profile.id);
    setCustomCodecs(profile.codecs);
    setPinnedCodecType(null);

    const intersected = intersectCapabilities(profile.codecs);
    const best = intersected.find((c) => c.isSelectableBothSides) ?? null;

    if (strictLockEnabled && privilegeMode !== 'UNPRIVILEGED' && best) {
      setActiveCodecType(best.rawCodecType);
      setActiveRateHz(best.maxSampleRateHz);
      setActiveBits(best.maxBitsPerSample);
      setActiveBitrateKbps(best.maxBitrateKbps);
      appendLog(
        'DEVICE_SCANNED_LOCKED',
        `${profile.phoneModel} -> ${profile.headsetModel} locked at ${best.systemName} (${formatSampleRate(best.maxSampleRateHz)} / ${best.maxBitsPerSample}-bit)`,
        true
      );
    } else {
      setActiveCodecType(profile.defaultNegotiatedCodecType);
      setActiveRateHz(profile.defaultNegotiatedRateHz);
      setActiveBits(profile.defaultNegotiatedBits);
      setActiveBitrateKbps(profile.defaultNegotiatedBitrateKbps);
      appendLog(
        'DEVICE_SCANNED',
        `${profile.phoneModel} -> ${profile.headsetModel} negotiated default stack config`,
        true
      );
    }
  };

  const handleToggleStrictLock = (next: boolean) => {
    setStrictLockEnabled(next);
    if (next) {
      if (bestAvailableTarget) {
        applyTargetToActiveStream(
          bestAvailableTarget,
          privilegeMode,
          'STRICT_LOCK_ARMED'
        );
      }
    } else {
      appendLog(
        'STRICT_LOCK_DISARMED',
        'CodecWatchdogService paused; OS may apply adaptive bitrate throttling',
        true
      );
    }
  };

  const handlePinCodec = (rawType: number | null) => {
    setPinnedCodecType(rawType);
    if (rawType === null) {
      const autoBest =
        discoveredCodecs.find((c) => c.isSelectableBothSides) ?? null;
      if (strictLockEnabled && autoBest) {
        applyTargetToActiveStream(autoBest, privilegeMode, 'PIN_CLEARED_AUTO_LOCK');
      }
      return;
    }

    const chosen = discoveredCodecs.find(
      (c) => c.rawCodecType === rawType && c.isSelectableBothSides
    );
    if (chosen && strictLockEnabled) {
      applyTargetToActiveStream(chosen, privilegeMode, 'PINNED_CODEC_LOCKED');
    } else if (chosen) {
      appendLog(
        'CODEC_PINNED',
        `Pinned ${chosen.systemName}; enable Strictly Lock Highest Fidelity to enforce`,
        true
      );
    }
  };

  const handleSimulateDownsample = () => {
    const fallback =
      discoveredCodecs.find((c) => c.rawCodecType === 1 && c.isSelectableBothSides) ??
      discoveredCodecs.find((c) => c.rawCodecType === 0 && c.isSelectableBothSides);

    if (strictLockEnabled && privilegeMode !== 'UNPRIVILEGED' && bestAvailableTarget) {
      setActiveRateHz(44100);
      setActiveBits(16);
      setActiveBitrateKbps(330);
      appendLog(
        'DRIFT_DETECTED',
        'Stack attempted ABR downsample (44.1 kHz · 16-bit · 330 kbps) via ACTION_CODEC_CONFIG_CHANGED',
        false
      );

      window.setTimeout(() => {
        setWatchdogInterventions((n) => n + 1);
        applyTargetToActiveStream(
          bestAvailableTarget,
          privilegeMode,
          'WATCHDOG_REASSERTED'
        );
        triggerWatchdogPulse();
      }, 420);
    } else if (fallback) {
      setActiveCodecType(fallback.rawCodecType);
      setActiveRateHz(44100);
      setActiveBits(16);
      setActiveBitrateKbps(256);
      appendLog(
        'DOWNSAMPLED',
        `Bluetooth stack fell back to ${fallback.systemName} (44.1 kHz · 16-bit · 256 kbps)`,
        false
      );
    }
  };

  const handleRescan = () => {
    const count = discoveredCodecs.length;
    const selectable = discoveredCodecs.filter((c) => c.isSelectableBothSides).length;
    appendLog(
      'CAPABILITY_RESCAN',
      `Inspected ${count} codec entries (${selectable} mutually supported by phone & headset)`,
      true
    );
  };

  const handleToggleCodecSide = (rawCodecType: number, side: 'phone' | 'headset') => {
    setCustomCodecs((prev) =>
      prev.map((c) => {
        if (c.rawCodecType !== rawCodecType) return c;
        if (side === 'phone') {
          const nextRates =
            c.phoneRatesHz.length > 0 ? [] : [96000, 48000, 44100];
          const nextBits = c.phoneBits.length > 0 ? [] : [24, 16];
          return { ...c, phoneRatesHz: nextRates, phoneBits: nextBits };
        } else {
          const nextRates =
            c.headsetRatesHz.length > 0 ? [] : [96000, 48000, 44100];
          const nextBits = c.headsetBits.length > 0 ? [] : [24, 16];
          return { ...c, headsetRatesHz: nextRates, headsetBits: nextBits };
        }
      })
    );
  };

  const handleExportProject = () => {
    const blob = buildZipBlob(
      ANDROID_PROJECT_FILES.map((f) => ({
        path: f.zipPath,
        content: f.content,
      }))
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CodecLockPro-Android.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setExportSuccess(true);
    window.setTimeout(() => setExportSuccess(false), 2400);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const filteredMatrixCodecs = useMemo(() => {
    if (matrixFilter === 'both') {
      return discoveredCodecs.filter((c) => c.isSelectableBothSides);
    }
    if (matrixFilter === 'oem') {
      return discoveredCodecs.filter((c) => c.isProprietaryOem);
    }
    return discoveredCodecs;
  }, [discoveredCodecs, matrixFilter]);

  const filteredSourceFiles = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    if (!q) return ANDROID_PROJECT_FILES;
    return ANDROID_PROJECT_FILES.filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.layer.toLowerCase().includes(q)
    );
  }, [sourceSearch]);

  const activeSourceFile: AndroidSourceFile = useMemo(
    () =>
      ANDROID_PROJECT_FILES.find((f) => f.id === selectedSourceId) ??
      ANDROID_PROJECT_FILES[0],
    [selectedSourceId]
  );

  const adbGrantCommand =
    'adb shell pm grant com.codeclock.pro android.permission.WRITE_SECURE_SETTINGS';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#0A0D12] dark:text-slate-100">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0A0D12]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#simulator"
            className="whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-slate-900 dark:text-white"
          >
            CodecLock Pro
          </a>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#simulator"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Monitor
            </a>
            <a
              href="#matrix"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Capabilities
            </a>
            <a
              href="#source"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              APK &amp; Source
            </a>
            <a
              href="#shizuku"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Shizuku &amp; ADB
            </a>
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <PWAInstallButton
              onFallbackAction={() => {
                document.getElementById('usb-install')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-5 pb-24 sm:px-6 sm:py-7 md:pb-8">
        {/* Compact Hardware Control Strip */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#121720]">
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:items-end">
            <div className="space-y-1.5 lg:col-span-5">
              <label
                htmlFor="hardware-profile"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Connected Device &amp; Headset Profile
              </label>
              <select
                id="hardware-profile"
                value={selectedProfileId}
                onChange={(e) => handleSelectProfile(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-[#19202B] dark:text-slate-100"
              >
                {HARDWARE_PROFILES.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.phoneModel} + {profile.headsetModel}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 lg:col-span-4">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                StrictCodecLocker Privilege Backend
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0A0D12]">
                {(
                  [
                    { id: 'SHIZUKU_READY', label: 'Shizuku' },
                    { id: 'SECURE_SETTINGS', label: 'ADB' },
                    { id: 'UNPRIVILEGED', label: 'None' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPrivilegeMode(item.id);
                      if (
                        item.id !== 'UNPRIVILEGED' &&
                        strictLockEnabled &&
                        bestAvailableTarget
                      ) {
                        applyTargetToActiveStream(
                          bestAvailableTarget,
                          item.id,
                          'PRIVILEGE_VERIFIED'
                        );
                      }
                    }}
                    className={`h-8 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      privilegeMode === item.id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-[#19202B] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2 lg:col-span-3">
              <button
                type="button"
                onClick={handleSimulateDownsample}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400 whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Test Drift Lock</span>
              </button>
              <button
                type="button"
                onClick={handleRescan}
                aria-label="Rescan capabilities"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#19202B] dark:text-slate-200 dark:hover:bg-[#222B3A]"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label="Toggle color theme"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#19202B] dark:text-slate-200 dark:hover:bg-[#222B3A]"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </section>

        {/* Section 1: Simulator Split Workbench */}
        <section id="simulator" className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left: Live Telemetry, Strict Lock Controls & Watchdog Audit Stream */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121720]">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Active BluetoothCodecStatus Telemetry
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                    {currentProfile.phoneModel} · {currentProfile.androidVersion} ·{' '}
                    <span className="font-mono">{currentProfile.btAddress}</span>
                  </p>
                </div>
                <div className="relative shrink-0">
                  {isMaxFidelity && isReassertingPulse && (
                    <span
                      key={reassertPulseKey}
                      aria-hidden="true"
                      className="watchdog-glow-pulse pointer-events-none absolute -inset-1.5 rounded-lg bg-emerald-400/35 blur-md"
                    />
                  )}
                  <span
                    className={`relative inline-flex items-center rounded-lg border px-3 py-1 font-mono text-xs font-semibold transition-all duration-200 ${
                      isMaxFidelity
                        ? isReassertingPulse
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-700 shadow-[0_0_22px_rgba(16,185,129,0.55)] dark:text-emerald-300'
                          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {isMaxFidelity ? 'Locked at Max Fidelity' : 'Sub-Optimal / Throttled'}
                  </span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Active Codec</div>
                  <div className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                    {activeCodec?.systemName ?? 'None'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Sample Rate</div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatSampleRate(activeRateHz)}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      ({formatHexMask(sampleRateToBitmask(activeRateHz))})
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Bit Depth</div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                    {activeBits}-bit Stereo
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Link Bitrate</div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                    {activeBitrateKbps} kbps
                  </div>
                </div>
              </div>

              <FrequencySpectrumCanvas
                codecName={activeCodec?.systemName ?? 'No Active Codec'}
                sampleRateHz={activeRateHz}
                bitsPerSample={activeBits}
                bitrateKbps={activeBitrateKbps}
                isMaxFidelity={isMaxFidelity}
                isReassertingPulse={isReassertingPulse}
              />

              <div className="mt-6 flex flex-col justify-between gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    {strictLockEnabled ? (
                      <Lock className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Unlock className="h-4 w-4 text-slate-400" />
                    )}
                    <span>Strictly Lock Highest Fidelity</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Backs <code className="text-xs">CodecWatchdogService</code> to block ABR
                    downsampling ({watchdogInterventions} drift re-locks this session).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleStrictLock(!strictLockEnabled)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap ${
                    strictLockEnabled
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500'
                  }`}
                >
                  {strictLockEnabled ? 'Strict Lock Active' : 'Enable Strict Lock'}
                </button>
              </div>
            </div>

            {/* Watchdog Audit Stream */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121720]">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-blue-500" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    StrictCodecLocker &amp; Watchdog Event Stream
                  </h3>
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {auditLogs.length} events
                </span>
              </div>

              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                {auditLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {entry.time}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          entry.ok
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {entry.event}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 sm:text-right">
                      {entry.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Interactive Jetpack Compose Android Preview (Desktop) */}
          <div className="hidden flex-col items-center lg:col-span-5 lg:flex">
            <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Smartphone className="h-4 w-4" />
              <span>Android Compose Layout (CodecLockScreen.kt)</span>
            </div>
            <AndroidDevicePreview
              headsetModel={currentProfile.headsetModel}
              activeCodec={activeCodec}
              activeRateHz={activeRateHz}
              activeBits={activeBits}
              activeBitrateKbps={activeBitrateKbps}
              isMaxFidelity={isMaxFidelity}
              strictLockEnabled={strictLockEnabled}
              pinnedCodecType={pinnedCodecType}
              privilegeMode={privilegeMode}
              codecs={discoveredCodecs}
              bestTarget={bestAvailableTarget}
              auditLogs={auditLogs}
              reassertPulseKey={reassertPulseKey}
              isReassertingPulse={isReassertingPulse}
              onToggleStrictLock={handleToggleStrictLock}
              onPinCodec={handlePinCodec}
              onRescan={handleRescan}
              onAuthorizeShizuku={() => {
                setPrivilegeMode('SHIZUKU_READY');
                if (strictLockEnabled && bestAvailableTarget) {
                  applyTargetToActiveStream(
                    bestAvailableTarget,
                    'SHIZUKU_READY',
                    'SHIZUKU_GRANTED'
                  );
                }
              }}
            />
          </div>
        </section>

        {/* Section 2: Dynamic Capability Intersection Matrix */}
        <section
          id="matrix"
          className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121720]"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center dark:border-slate-800">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Dynamic Capability Matrix (Local ∩ Selectable)
              </h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Toggle Phone or Headset support to watch{' '}
                <code className="text-xs">BluetoothCodecInspector</code> re-compute mutual
                capabilities and fidelity rankings in real time.
              </p>
            </div>

            <div className="flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1 dark:bg-[#0A0D12]">
              {(
                [
                  { id: 'all', label: 'All Discovered' },
                  { id: 'both', label: 'Mutual Support' },
                  { id: 'oem', label: 'Proprietary OEM' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMatrixFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    matrixFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#19202B] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-4">Codec Name</th>
                  <th className="px-3 py-3 text-right">Raw ID</th>
                  <th className="px-3 py-3">Phone Local</th>
                  <th className="px-3 py-3">Headset Selectable</th>
                  <th className="px-3 py-3">Max Sample Rate</th>
                  <th className="px-3 py-3">Bit Depth</th>
                  <th className="px-3 py-3 text-right">Max Bitrate</th>
                  <th className="px-3 py-3 text-right">Fidelity Score</th>
                  <th className="pl-3 py-3 text-right">Lock Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredMatrixCodecs.map((codec) => {
                  const isTarget =
                    bestAvailableTarget?.rawCodecType === codec.rawCodecType;
                  return (
                    <tr
                      key={codec.rawCodecType}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-[#19202B]/60"
                    >
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {codec.systemName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {codec.isProprietaryOem ? 'OEM / Vendor Stack' : 'Standard AOSP'}
                          {isTarget ? ' · Selected Lock Target' : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {codec.rawCodecType}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleCodecSide(codec.rawCodecType, 'phone')
                          }
                          className={`font-mono text-xs font-medium underline decoration-dotted underline-offset-4 ${
                            codec.supportedByPhone
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {codec.supportedByPhone ? 'Supported' : 'Absent'}
                        </button>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleCodecSide(codec.rawCodecType, 'headset')
                          }
                          className={`font-mono text-xs font-medium underline decoration-dotted underline-offset-4 ${
                            codec.supportedByHeadset
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {codec.supportedByHeadset ? 'Supported' : 'Absent'}
                        </button>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {codec.intersectedRatesHz.length > 0
                          ? `${formatSampleRate(codec.maxSampleRateHz)} (${codec.maxSampleRateBitmaskHex})`
                          : '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {codec.intersectedBits.length > 0
                          ? `${codec.maxBitsPerSample}-bit`
                          : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {codec.maxBitrateKbps} kbps
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                        {codec.fidelityScore}
                      </td>
                      <td className="pl-3 py-3 text-right">
                        {codec.isSelectableBothSides ? (
                          <button
                            type="button"
                            onClick={() =>
                              handlePinCodec(
                                pinnedCodecType === codec.rawCodecType
                                  ? null
                                  : codec.rawCodecType
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              pinnedCodecType === codec.rawCodecType
                                ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                : isTarget
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#19202B]'
                            }`}
                          >
                            <Pin className="h-3 w-3" />
                            <span>
                              {pinnedCodecType === codec.rawCodecType
                                ? 'Pinned'
                                : isTarget
                                  ? 'Auto Best'
                                  : 'Pin'}
                            </span>
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Native Kotlin Project & APK Build */}
        <section
          id="source"
          className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#121720]"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-6 lg:flex-row lg:items-center dark:border-slate-800">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Native Android APK Build &amp; Kotlin Source ({ANDROID_PROJECT_FILES.length} Files)
              </h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Compile <code>app-debug.apk</code> in Android Studio or via the included GitHub Actions
                workflow (<code>.github/workflows/build-debug-apk.yml</code>) for system-level
                Bluetooth A2DP locking.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={sourceSearch}
                  onChange={(e) => setSourceSearch(e.target.value)}
                  placeholder="Filter Kotlin / Gradle..."
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-[#0A0D12] dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                onClick={handleExportProject}
                className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-500"
              >
                {exportSuccess ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                <span>{exportSuccess ? 'Downloaded Source ZIP' : 'Download Android Studio Source (.zip)'}</span>
              </button>
            </div>
          </div>

          <UsbInstallPanel
            onDownloadZip={handleExportProject}
            exportSuccess={exportSuccess}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto border-b border-slate-200 lg:col-span-4 lg:border-b-0 lg:border-r dark:divide-slate-800/80 dark:border-slate-800">
              {filteredSourceFiles.map((file) => {
                const selected = file.id === activeSourceFile.id;
                const fileName = file.path.split('/').pop() ?? file.path;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedSourceId(file.id)}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      selected
                        ? 'bg-blue-50/80 dark:bg-[#19202B]'
                        : 'hover:bg-slate-50 dark:hover:bg-[#19202B]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate font-mono text-xs font-semibold ${
                          selected
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {fileName}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {file.layer}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {file.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-[#0F141C]">
                <span className="truncate font-mono text-xs text-slate-600 dark:text-slate-300">
                  android/{activeSourceFile.path}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(activeSourceFile.id, activeSourceFile.content)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#19202B] dark:text-slate-200 dark:hover:bg-[#222B3A]"
                >
                  {copiedId === activeSourceFile.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedId === activeSourceFile.id ? 'Copied' : 'Copy File'}
                  </span>
                </button>
              </div>
              <pre className="max-h-[486px] overflow-auto bg-[#0A0D12] p-5 font-mono text-xs leading-relaxed text-slate-200">
                <code>{activeSourceFile.content}</code>
              </pre>
            </div>
          </div>
        </section>

        {/* Section 4: Shizuku & ADB Deployment Guide */}
        <section
          id="shizuku"
          className="grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121720]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                01. Shizuku Wireless Debugging (No PC Required)
              </h2>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Android restricts <code className="text-xs">BluetoothA2dp.setCodecConfigPreference</code>{' '}
              with <code className="text-xs">BLUETOOTH_PRIVILEGED</code>. CodecLock Pro wraps the
              system <code className="text-xs">IBluetoothA2dp</code> binder using{' '}
              <code className="text-xs">ShizukuBinderWrapper</code> (UID 2000 shell privileges),
              allowing immediate codec locking across Pixel, Samsung, OnePlus, Xiaomi, and Sony
              without root.
            </p>
            <ol className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li>1. Install and start Shizuku via Android Wireless Debugging.</li>
              <li>2. Open CodecLock Pro and tap Authorize Shizuku on the privilege card.</li>
              <li>3. Toggle Strictly Lock Highest Fidelity to start CodecWatchdogService.</li>
            </ol>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121720]">
            <div className="flex items-center gap-2.5">
              <Terminal className="h-5 w-5 text-blue-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                02. ADB Secure Settings Fallback
              </h2>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Prefer not to run Shizuku? Grant{' '}
              <code className="text-xs">WRITE_SECURE_SETTINGS</code> once over USB or wireless ADB
              so <code className="text-xs">StrictCodecLocker</code> can write A2DP codec preference
              keys and invoke <code className="text-xs">enableOptionalCodecs</code> directly.
            </p>
            <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-[#0A0D12]">
              <code className="truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                {adbGrantCommand}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('adb-cmd', adbGrantCommand)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#19202B] dark:text-slate-200"
              >
                {copiedId === 'adb-cmd' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'adb-cmd' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Mobile App Bottom Navigation Bar */}
      <nav
        aria-label="Mobile sections"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-[#0A0D12]/95"
      >
        <div className="grid grid-cols-4">
          <a
            href="#simulator"
            className="flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400"
          >
            <Activity className="h-4 w-4" />
            <span>Monitor</span>
          </a>
          <a
            href="#matrix"
            className="flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400"
          >
            <Cpu className="h-4 w-4" />
            <span>Codecs</span>
          </a>
          <a
            href="#source"
            className="flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400"
          >
            <Download className="h-4 w-4" />
            <span>APK Build</span>
          </a>
          <a
            href="#shizuku"
            className="flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Setup</span>
          </a>
        </div>
      </nav>
    </div>
  );
}
