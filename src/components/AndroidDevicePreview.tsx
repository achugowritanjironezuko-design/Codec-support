import React, { useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  formatHexMask,
  formatSampleRate,
  IntersectedCodec,
  sampleRateToBitmask,
} from '../data/hardwareProfiles';

export type SimPrivilegeMode = 'SHIZUKU_READY' | 'SECURE_SETTINGS' | 'UNPRIVILEGED';

export interface SimAuditLog {
  id: string;
  time: string;
  event: string;
  detail: string;
  ok: boolean;
}

interface AndroidDevicePreviewProps {
  headsetModel: string;
  activeCodec: IntersectedCodec | null;
  activeRateHz: number;
  activeBits: number;
  activeBitrateKbps: number;
  isMaxFidelity: boolean;
  strictLockEnabled: boolean;
  pinnedCodecType: number | null;
  privilegeMode: SimPrivilegeMode;
  codecs: IntersectedCodec[];
  bestTarget: IntersectedCodec | null;
  auditLogs: SimAuditLog[];
  reassertPulseKey?: number;
  isReassertingPulse?: boolean;
  onToggleStrictLock: (next: boolean) => void;
  onPinCodec: (rawType: number | null) => void;
  onRescan: () => void;
  onAuthorizeShizuku: () => void;
}

export const AndroidDevicePreview: React.FC<AndroidDevicePreviewProps> = ({
  headsetModel,
  activeCodec,
  activeRateHz,
  activeBits,
  activeBitrateKbps,
  isMaxFidelity,
  strictLockEnabled,
  pinnedCodecType,
  privilegeMode,
  codecs,
  bestTarget,
  auditLogs,
  reassertPulseKey = 0,
  isReassertingPulse = false,
  onToggleStrictLock,
  onPinCodec,
  onRescan,
  onAuthorizeShizuku,
}) => {
  const [expandedCodec, setExpandedCodec] = useState<number | null>(null);

  const lockStateText = !strictLockEnabled
    ? 'Watchdog Off'
    : privilegeMode === 'UNPRIVILEGED'
      ? 'Blocked · Grant Shizuku/ADB'
      : isMaxFidelity
        ? 'Locked · Highest Fidelity'
        : 'Drift Detected · Re-locking';

  return (
    <div className="mx-auto w-full max-w-[380px] rounded-[28px] border border-slate-300 bg-[#0A0D12] p-3 text-slate-100 shadow-lg dark:border-slate-700">
      <div className="flex items-center justify-between px-3 pb-2 pt-1 text-[11px] font-mono tabular-nums text-slate-400">
        <span>06:42</span>
        <span>5G · BT A2DP</span>
      </div>

      <div className="flex items-center justify-between px-2 py-2">
        <span className="text-[17px] font-semibold tracking-tight text-slate-100">
          CodecLock Pro
        </span>
        <button
          type="button"
          onClick={onRescan}
          aria-label="Rescan Bluetooth capabilities"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-[#19202B] hover:text-white"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[580px] space-y-3 overflow-y-auto px-1 pb-2 pr-1.5">
        <div className="rounded-2xl border border-[#252E3D] bg-[#121720] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Bluetooth className="h-4 w-4 shrink-0 text-blue-400" />
              <span className="truncate text-sm font-semibold text-slate-100">
                {headsetModel}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-emerald-400">
              Streaming
            </span>
          </div>

          {activeCodec && (
            <div className="mt-2.5 border-t border-[#252E3D] pt-2.5">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-white">
                    {activeCodec.systemName}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                    {formatSampleRate(activeRateHz)} ({formatHexMask(sampleRateToBitmask(activeRateHz))}) ·{' '}
                    {activeBits}-bit · Stereo · {activeBitrateKbps} kbps
                  </div>
                </div>
                <div className="relative shrink-0">
                  {isMaxFidelity && isReassertingPulse && (
                    <span
                      key={reassertPulseKey}
                      aria-hidden="true"
                      className="watchdog-glow-pulse pointer-events-none absolute -inset-1 rounded-md bg-emerald-400/35 blur-[5px]"
                    />
                  )}
                  <span
                    className={`relative inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                      isMaxFidelity
                        ? isReassertingPulse
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.5)]'
                          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-400'
                    }`}
                  >
                    {isMaxFidelity ? 'Locked at Max Fidelity' : 'Sub-Optimal'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div
          className={`rounded-2xl border p-3.5 transition-colors ${
            strictLockEnabled
              ? privilegeMode === 'UNPRIVILEGED'
                ? 'border-red-500/60 bg-[#19202B]'
                : isMaxFidelity
                  ? 'border-emerald-500/60 bg-[#19202B]'
                  : 'border-amber-500/60 bg-[#19202B]'
              : 'border-[#252E3D] bg-[#19202B]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Lock
                className={`h-4 w-4 shrink-0 ${
                  strictLockEnabled
                    ? isMaxFidelity
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                    : 'text-blue-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100">
                  Strictly Lock Highest Fidelity
                </div>
                <div
                  className={`font-mono text-[11px] ${
                    strictLockEnabled
                      ? privilegeMode === 'UNPRIVILEGED'
                        ? 'text-red-400'
                        : isMaxFidelity
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      : 'text-blue-400'
                  }`}
                >
                  {lockStateText}
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={strictLockEnabled}
              aria-label="Strictly Lock Highest Fidelity"
              onClick={() => onToggleStrictLock(!strictLockEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                strictLockEnabled ? 'bg-emerald-500' : 'bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  strictLockEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {bestTarget && (
            <div className="mt-2 font-mono text-[11px] tabular-nums text-slate-400">
              Target: {bestTarget.systemName} · {formatSampleRate(bestTarget.maxSampleRateHz)} ·{' '}
              {bestTarget.maxBitsPerSample}-bit · {bestTarget.bitrateModeLabel}
            </div>
          )}

          {pinnedCodecType !== null && (
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="font-mono text-amber-400">Manual codec pin active</span>
              <button
                type="button"
                onClick={() => onPinCodec(null)}
                className="font-medium text-blue-400 hover:text-blue-300"
              >
                Use Auto Highest
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#252E3D] bg-[#121720] p-3.5">
          <div className="flex items-center gap-2">
            {privilegeMode === 'UNPRIVILEGED' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            ) : (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span className="text-xs font-semibold text-slate-100">
              StrictCodecLocker ·{' '}
              {privilegeMode === 'SHIZUKU_READY'
                ? 'Shizuku IPC Active'
                : privilegeMode === 'SECURE_SETTINGS'
                  ? 'ADB Secure Settings'
                  : 'Shizuku or ADB Required'}
            </span>
          </div>
          {privilegeMode === 'UNPRIVILEGED' ? (
            <div className="mt-2 space-y-2">
              <p className="text-[11px] leading-relaxed text-slate-400">
                Android requires privileged binder access to lock A2DP codecs.
              </p>
              <button
                type="button"
                onClick={onAuthorizeShizuku}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500"
              >
                Authorize Shizuku
              </button>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              IBluetoothA2dp binder verified. Watchdog re-asserts max fidelity on any stack drift.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-semibold text-slate-200">
            Discovered Device &amp; Headset Codecs
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            {codecs.length} detected
          </span>
        </div>

        <div className="space-y-2">
          {codecs.map((codec) => {
            const isActive = activeCodec?.rawCodecType === codec.rawCodecType;
            const isPinned = pinnedCodecType === codec.rawCodecType;
            const isExpanded = expandedCodec === codec.rawCodecType;

            return (
              <div
                key={codec.rawCodecType}
                className={`rounded-xl border bg-[#121720] p-3 transition-colors ${
                  isActive
                    ? 'border-emerald-500/70'
                    : isPinned
                      ? 'border-blue-500/70'
                      : 'border-[#252E3D]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedCodec(isExpanded ? null : codec.rawCodecType)
                  }
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-100">
                      {codec.systemName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                      {codec.isSelectableBothSides
                        ? 'Phone + Headset'
                        : codec.supportedByPhone
                          ? 'Phone Only'
                          : 'Headset Only'}{' '}
                      · {formatSampleRate(codec.maxSampleRateHz)} ·{' '}
                      {codec.maxBitsPerSample}-bit · {codec.maxBitrateKbps} kbps
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isActive && (
                      <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Active
                      </span>
                    )}
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="mt-2.5 space-y-1.5 border-t border-[#252E3D] pt-2 text-[11px] font-mono text-slate-400">
                    <div>
                      Raw ID: {codec.rawCodecType} · Mask: {codec.combinedSampleRateBitmaskHex} · OEM:{' '}
                      {codec.isProprietaryOem ? 'Yes' : 'Standard'}
                    </div>
                    <div>
                      Rates:{' '}
                      {codec.intersectedRatesHz.map(formatSampleRate).join(', ')}
                    </div>
                    <div>
                      Depths: {codec.intersectedBits.map((b) => `${b}-bit`).join(', ')}
                    </div>
                    {codec.isSelectableBothSides && (
                      <button
                        type="button"
                        onClick={() =>
                          onPinCodec(isPinned ? null : codec.rawCodecType)
                        }
                        className="mt-1 rounded-md border border-[#252E3D] bg-[#19202B] px-2.5 py-1 font-sans text-[11px] font-medium text-slate-200 hover:border-blue-500"
                      >
                        {isPinned ? 'Unpin (Use Auto Highest)' : 'Pin & Lock This Codec'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {auditLogs.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-xs font-semibold text-slate-200">Watchdog Audit Log</div>
            {auditLogs.slice(0, 4).map((log) => (
              <div key={log.id} className="text-[11px]">
                <div
                  className={`font-mono ${
                    log.ok ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {log.time} · {log.event}
                </div>
                <div className="text-slate-400">{log.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
