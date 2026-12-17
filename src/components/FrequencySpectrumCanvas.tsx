import React, { useEffect, useMemo, useRef } from 'react';
import { formatSampleRate } from '../data/hardwareProfiles';

interface FrequencySpectrumCanvasProps {
  codecName: string;
  sampleRateHz: number;
  bitsPerSample: number;
  bitrateKbps: number;
  isMaxFidelity: boolean;
  isReassertingPulse: boolean;
}

export const FrequencySpectrumCanvas: React.FC<FrequencySpectrumCanvasProps> = ({
  codecName,
  sampleRateHz,
  bitsPerSample,
  bitrateKbps,
  isMaxFidelity,
  isReassertingPulse,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    sampleRateHz,
    bitsPerSample,
    bitrateKbps,
    isMaxFidelity,
    isReassertingPulse,
  });

  stateRef.current = {
    sampleRateHz,
    bitsPerSample,
    bitrateKbps,
    isMaxFidelity,
    isReassertingPulse,
  };

  const nyquistKhz = useMemo(() => sampleRateHz / 2000, [sampleRateHz]);
  const dynamicRangeDb = useMemo(
    () => (6.02 * bitsPerSample + 1.76).toFixed(1),
    [bitsPerSample]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const barCount = 56;
    const smoothedLevels = new Float32Array(barCount);
    const peakHolds = new Float32Array(barCount);
    let animId = 0;
    let startTime = performance.now();

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = parent.clientWidth;
      const height = 168;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
    };

    const drawFrame = (now: number) => {
      resizeCanvas();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;
      if (width <= 0 || height <= 0) {
        if (!prefersReducedMotion) {
          animId = requestAnimationFrame(drawFrame);
        }
        return;
      }

      const {
        sampleRateHz: rateHz,
        bitsPerSample: bits,
        bitrateKbps: kbps,
        isMaxFidelity: maxFid,
        isReassertingPulse: pulsing,
      } = stateRef.current;

      const elapsed = prefersReducedMotion ? 1.2 : (now - startTime) / 1000;
      const isDark = document.documentElement.classList.contains('dark');

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const padLeft = 42;
      const padRight = 14;
      const padTop = 14;
      const padBottom = 24;
      const plotW = Math.max(10, width - padLeft - padRight);
      const plotH = Math.max(10, height - padTop - padBottom);

      // Chart plot background
      ctx.fillStyle = isDark ? '#0A0D12' : '#F8FAFC';
      ctx.fillRect(padLeft, padTop, plotW, plotH);

      // Log frequency axis bounds: 20 Hz -> max display frequency (at least 96 kHz, or Nyquist * 1.15)
      const nyquistHz = rateHz / 2;
      const maxAxisHz = Math.max(96_000, Math.round(nyquistHz * 1.15));
      const minLog = Math.log10(20);
      const maxLog = Math.log10(maxAxisHz);
      const freqToX = (hz: number) => {
        const clamped = Math.max(20, Math.min(maxAxisHz, hz));
        return padLeft + ((Math.log10(clamped) - minLog) / (maxLog - minLog)) * plotW;
      };

      // Dynamic range scale: 0 dBFS down to -196 dBFS
      const minDb = -196;
      const dbToY = (db: number) => {
        const clamped = Math.max(minDb, Math.min(0, db));
        return padTop + ((0 - clamped) / (0 - minDb)) * plotH;
      };

      // Horizontal dBFS gridlines
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = isDark ? '#64748B' : '#64748B';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      [-24, -72, -120, -168].forEach((db) => {
        const y = Math.round(dbToY(db)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();
        ctx.fillText(`${db}`, padLeft - 6, y);
      });

      // Vertical frequency ticks
      const candidateTicks = [100, 1000, 10000, 20000, 48000, 96000, 192000, 384000];
      const ticks = candidateTicks.filter((hz) => hz <= maxAxisHz * 0.96);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ticks.forEach((hz) => {
        const x = Math.round(freqToX(hz)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, padTop + plotH);
        ctx.stroke();
        const label = hz >= 1000 ? `${hz / 1000}k` : `${hz}`;
        ctx.fillText(label, x, padTop + plotH + 6);
      });

      // Bit-depth quantization noise floor line
      const theoreticalFloorDb = -(6.02 * bits + 1.76);
      const floorY = Math.round(dbToY(theoreticalFloorDb)) + 0.5;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = maxFid ? 'rgba(16, 185, 129, 0.7)' : 'rgba(245, 158, 11, 0.75)';
      ctx.beginPath();
      ctx.moveTo(padLeft, floorY);
      ctx.lineTo(padLeft + plotW, floorY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = maxFid ? '#10B981' : '#F59E0B';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${bits}-bit floor (${Math.round(theoreticalFloorDb)} dBFS)`, padLeft + 6, floorY - 3);

      // Nyquist cutoff line (sampleRateHz / 2)
      const nyqX = Math.round(freqToX(nyquistHz)) + 0.5;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = isDark ? 'rgba(59, 130, 246, 0.8)' : 'rgba(37, 99, 235, 0.8)';
      ctx.beginPath();
      ctx.moveTo(nyqX, padTop);
      ctx.lineTo(nyqX, padTop + plotH);
      ctx.stroke();
      ctx.restore();

      // Shaded brick-wall attenuation region beyond Nyquist
      if (nyqX < padLeft + plotW) {
        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(226, 232, 240, 0.55)';
        ctx.fillRect(nyqX, padTop, padLeft + plotW - nyqX, plotH);
      }

      ctx.fillStyle = isDark ? '#60A5FA' : '#2563EB';
      ctx.textAlign = nyqX > padLeft + plotW - 95 ? 'right' : 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(
        `Nyquist ${nyquistHz >= 1000 ? `${(nyquistHz / 1000).toFixed(nyquistHz % 1000 === 0 ? 0 : 1)} kHz` : `${nyquistHz} Hz`}`,
        nyqX > padLeft + plotW - 95 ? nyqX - 6 : nyqX + 6,
        padTop + 5
      );

      // Real-time spectrum bars shaped by codec bitrate, bit depth, and Nyquist ceiling
      const stepW = plotW / barCount;
      const barW = Math.max(2, stepW - 2);
      const bitrateFactor = Math.min(1, kbps / 990);

      for (let i = 0; i < barCount; i++) {
        const t = (i + 0.5) / barCount;
        const binHz = Math.pow(10, minLog + t * (maxLog - minLog));

        // Base musical spectral slope (-3 dB/oct above 250 Hz) + animated harmonic peaks
        const harmonic =
          0.5 +
          0.26 * Math.sin(elapsed * 3.1 + i * 0.42) +
          0.16 * Math.cos(elapsed * 5.3 - i * 0.71) +
          0.08 * Math.sin(elapsed * 8.7 + i * 1.15);

        const slopeDb = binHz < 160 ? -8 : -8 - Math.log2(binHz / 160) * 4.5;
        let targetDb = slopeDb - (1 - harmonic) * 28 - (1 - bitrateFactor) * 14;

        // Steep psychoacoustic/Nyquist roll-off near and above sampleRate/2
        if (binHz > nyquistHz * 0.92) {
          const ratio = binHz / Math.max(1, nyquistHz);
          targetDb -= Math.min(165, Math.pow(Math.max(0, ratio - 0.92) * 18, 1.8) * 18);
        }

        // Clamp against active bit-depth floor
        targetDb = Math.max(theoreticalFloorDb, Math.min(-3, targetDb));
        const norm = (targetDb - minDb) / (0 - minDb);

        const prev = smoothedLevels[i] || norm;
        smoothedLevels[i] = prev + (norm - prev) * (prefersReducedMotion ? 1 : 0.24);
        if (smoothedLevels[i] >= peakHolds[i]) {
          peakHolds[i] = smoothedLevels[i];
        } else {
          peakHolds[i] = Math.max(smoothedLevels[i], peakHolds[i] - 0.005);
        }

        const x = padLeft + i * stepW + 1;
        const barTop = padTop + (1 - smoothedLevels[i]) * plotH;
        const barH = Math.max(1, padTop + plotH - barTop);

        const inUltrasonic = binHz > 20_000 && binHz <= nyquistHz;
        if (binHz > nyquistHz) {
          ctx.fillStyle = isDark ? 'rgba(100, 116, 139, 0.25)' : 'rgba(148, 163, 184, 0.3)';
        } else if (pulsing && maxFid) {
          ctx.fillStyle = inUltrasonic ? '#34D399' : '#10B981';
        } else if (!maxFid) {
          ctx.fillStyle = inUltrasonic ? '#FBBF24' : '#F59E0B';
        } else {
          ctx.fillStyle = inUltrasonic ? '#10B981' : '#3B82F6';
        }

        ctx.fillRect(x, barTop, barW, barH);

        // Peak hold cap
        const peakY = padTop + (1 - peakHolds[i]) * plotH;
        ctx.fillStyle = isDark ? 'rgba(241, 245, 249, 0.7)' : 'rgba(15, 23, 42, 0.55)';
        ctx.fillRect(x, Math.max(padTop, peakY - 1), barW, 1.5);
      }

      // Outer plot frame
      ctx.strokeStyle = isDark ? '#252E3D' : '#CBD5E1';
      ctx.strokeRect(padLeft + 0.5, padTop + 0.5, plotW - 1, plotH - 1);

      ctx.restore();

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    animId = requestAnimationFrame(drawFrame);
    window.addEventListener('resize', resizeCanvas);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, []);

  return (
    <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Frequency Spectrum &amp; Bit-Depth Floor ({codecName})
        </div>
        <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {formatSampleRate(sampleRateHz)} · Nyquist {nyquistKhz % 1 === 0 ? nyquistKhz : nyquistKhz.toFixed(1)} kHz · {bitsPerSample}-bit ({dynamicRangeDb} dB range)
        </div>
      </div>
      <div className="w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
        <canvas
          ref={canvasRef}
          aria-label={`Audio frequency spectrum analyzer for ${codecName} at ${formatSampleRate(sampleRateHz)} and ${bitsPerSample}-bit depth`}
          className="block w-full"
        />
      </div>
    </div>
  );
};
