export interface CodecCapabilitySpec {
  rawCodecType: number;
  systemName: string;
  familyKey: string;
  priorityRank: number;
  isProprietaryOem: boolean;
  phoneRatesHz: number[];
  headsetRatesHz: number[];
  phoneBits: number[];
  headsetBits: number[];
  phoneStereo: boolean;
  headsetStereo: boolean;
  maxBitrateKbps: number;
  bitrateModeLabel: string;
  codecSpecific1: number;
}

export interface HardwareProfile {
  id: string;
  phoneModel: string;
  phoneBrand: string;
  androidVersion: string;
  headsetModel: string;
  btAddress: string;
  defaultNegotiatedCodecType: number;
  defaultNegotiatedRateHz: number;
  defaultNegotiatedBits: number;
  defaultNegotiatedBitrateKbps: number;
  codecs: CodecCapabilitySpec[];
}

export interface IntersectedCodec {
  rawCodecType: number;
  systemName: string;
  familyKey: string;
  isProprietaryOem: boolean;
  supportedByPhone: boolean;
  supportedByHeadset: boolean;
  isSelectableBothSides: boolean;
  intersectedRatesHz: number[];
  intersectedBits: number[];
  supportsStereo: boolean;
  maxSampleRateHz: number;
  maxSampleRateBitmaskHex: string;
  combinedSampleRateBitmaskHex: string;
  maxBitsPerSample: number;
  maxBitrateKbps: number;
  bitrateModeLabel: string;
  codecSpecific1: number;
  fidelityScore: number;
}

export const SAMPLE_RATE_BITMASK_MAP: Record<number, number> = {
  44100: 0x0001,
  48000: 0x0002,
  88200: 0x0004,
  96000: 0x0008,
  176400: 0x0010,
  192000: 0x0020,
  352800: 0x0040,
  384000: 0x0080,
  705600: 0x0100,
  768000: 0x0200,
  1411200: 0x0400,
  1536000: 0x0800,
};

export function sampleRateToBitmask(hz: number): number {
  return SAMPLE_RATE_BITMASK_MAP[hz] ?? 0x0200;
}

export function formatHexMask(mask: number): string {
  return `0x${(mask >>> 0).toString(16).toUpperCase().padStart(4, '0')}`;
}

export const HARDWARE_PROFILES: HardwareProfile[] = [
  {
    id: 'sony-ldac',
    phoneModel: 'Sony Xperia 1 VI',
    phoneBrand: 'Sony',
    androidVersion: 'Android 15',
    headsetModel: 'Sony WH-1000XM5',
    btAddress: 'AC:80:0A:4F:19:C2',
    defaultNegotiatedCodecType: 4,
    defaultNegotiatedRateHz: 48000,
    defaultNegotiatedBits: 24,
    defaultNegotiatedBitrateKbps: 660,
    codecs: [
      {
        rawCodecType: 4,
        systemName: 'Sony LDAC',
        familyKey: 'LDAC',
        priorityRank: 92,
        isProprietaryOem: false,
        phoneRatesHz: [96000, 88200, 48000, 44100],
        headsetRatesHz: [96000, 88200, 48000, 44100],
        phoneBits: [32, 24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 990,
        bitrateModeLabel: 'Fixed High Quality (990 kbps)',
        codecSpecific1: 1000,
      },
      {
        rawCodecType: 8,
        systemName: 'Qualcomm aptX Lossless',
        familyKey: 'APTX_LOSSLESS',
        priorityRank: 100,
        isProprietaryOem: true,
        phoneRatesHz: [44100],
        headsetRatesHz: [],
        phoneBits: [16],
        headsetBits: [],
        phoneStereo: true,
        headsetStereo: false,
        maxBitrateKbps: 1200,
        bitrateModeLabel: 'CD Lossless 44.1kHz',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 5,
        systemName: 'Bluetooth LE Audio LC3',
        familyKey: 'LC3',
        priorityRank: 68,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 32000],
        headsetRatesHz: [48000],
        phoneBits: [24, 16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 345,
        bitrateModeLabel: 'High Quality LC3',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 1,
        systemName: 'AAC (Advanced Audio Coding)',
        familyKey: 'AAC',
        priorityRank: 45,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 320,
        bitrateModeLabel: 'VBR 320 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 0,
        systemName: 'SBC (Subband Coding)',
        familyKey: 'SBC',
        priorityRank: 20,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 328,
        bitrateModeLabel: 'Joint Stereo 328 kbps',
        codecSpecific1: 0,
      },
    ],
  },
  {
    id: 'samsung-ssc',
    phoneModel: 'Samsung Galaxy S24 Ultra',
    phoneBrand: 'Samsung OneUI 6.1',
    androidVersion: 'Android 14',
    headsetModel: 'Galaxy Buds3 Pro',
    btAddress: 'DC:EF:CA:92:11:08',
    defaultNegotiatedCodecType: 14,
    defaultNegotiatedRateHz: 48000,
    defaultNegotiatedBits: 24,
    defaultNegotiatedBitrateKbps: 512,
    codecs: [
      {
        rawCodecType: 14,
        systemName: 'Samsung Seamless Codec UHQ',
        familyKey: 'SSC_UHQ',
        priorityRank: 90,
        isProprietaryOem: true,
        phoneRatesHz: [96000, 48000, 44100],
        headsetRatesHz: [96000, 48000, 44100],
        phoneBits: [24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 2304,
        bitrateModeLabel: 'UHQ 24-bit / 96 kHz Locked',
        codecSpecific1: 1,
      },
      {
        rawCodecType: 9,
        systemName: 'Samsung Seamless Codec (SSC)',
        familyKey: 'SSC',
        priorityRank: 86,
        isProprietaryOem: true,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 512,
        bitrateModeLabel: 'Fixed High Fidelity',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 4,
        systemName: 'Sony LDAC',
        familyKey: 'LDAC',
        priorityRank: 92,
        isProprietaryOem: false,
        phoneRatesHz: [96000, 48000, 44100],
        headsetRatesHz: [],
        phoneBits: [32, 24, 16],
        headsetBits: [],
        phoneStereo: true,
        headsetStereo: false,
        maxBitrateKbps: 990,
        bitrateModeLabel: 'Fixed High Quality (990 kbps)',
        codecSpecific1: 1000,
      },
      {
        rawCodecType: 1,
        systemName: 'AAC (Advanced Audio Coding)',
        familyKey: 'AAC',
        priorityRank: 45,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 256,
        bitrateModeLabel: 'AAC 256 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 0,
        systemName: 'SBC (Subband Coding)',
        familyKey: 'SBC',
        priorityRank: 20,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 328,
        bitrateModeLabel: 'Joint Stereo 328 kbps',
        codecSpecific1: 0,
      },
    ],
  },
  {
    id: 'oneplus-lhdc',
    phoneModel: 'OnePlus 12 (Snapdragon 8 Gen 3)',
    phoneBrand: 'OnePlus OxygenOS 15',
    androidVersion: 'Android 15',
    headsetModel: 'OnePlus Buds Pro 3',
    btAddress: '74:5C:4B:88:30:E1',
    defaultNegotiatedCodecType: 12,
    defaultNegotiatedRateHz: 48000,
    defaultNegotiatedBits: 24,
    defaultNegotiatedBitrateKbps: 400,
    codecs: [
      {
        rawCodecType: 12,
        systemName: 'Savitech LHDC V5',
        familyKey: 'LHDC_V5',
        priorityRank: 95,
        isProprietaryOem: true,
        phoneRatesHz: [192000, 96000, 48000, 44100],
        headsetRatesHz: [192000, 96000, 48000],
        phoneBits: [24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 1000,
        bitrateModeLabel: 'Max Bitrate 1000 kbps',
        codecSpecific1: 5,
      },
      {
        rawCodecType: 4,
        systemName: 'Sony LDAC',
        familyKey: 'LDAC',
        priorityRank: 92,
        isProprietaryOem: false,
        phoneRatesHz: [96000, 48000, 44100],
        headsetRatesHz: [],
        phoneBits: [32, 24, 16],
        headsetBits: [],
        phoneStereo: true,
        headsetStereo: false,
        maxBitrateKbps: 990,
        bitrateModeLabel: '990 kbps',
        codecSpecific1: 1000,
      },
      {
        rawCodecType: 10,
        systemName: 'Qualcomm aptX Adaptive',
        familyKey: 'APTX_ADAPTIVE',
        priorityRank: 84,
        isProprietaryOem: true,
        phoneRatesHz: [96000, 48000, 44100],
        headsetRatesHz: [],
        phoneBits: [24, 16],
        headsetBits: [],
        phoneStereo: true,
        headsetStereo: false,
        maxBitrateKbps: 860,
        bitrateModeLabel: 'HQ Mode',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 1,
        systemName: 'AAC (Advanced Audio Coding)',
        familyKey: 'AAC',
        priorityRank: 45,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 256,
        bitrateModeLabel: 'AAC 256 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 0,
        systemName: 'SBC (Subband Coding)',
        familyKey: 'SBC',
        priorityRank: 20,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 328,
        bitrateModeLabel: 'Joint Stereo 328 kbps',
        codecSpecific1: 0,
      },
    ],
  },
  {
    id: 'qualcomm-lossless',
    phoneModel: 'ASUS ROG Phone 9 Pro',
    phoneBrand: 'Qualcomm Snapdragon Sound',
    androidVersion: 'Android 15',
    headsetModel: 'Denon PerL Pro',
    btAddress: '00:1B:66:D4:77:9A',
    defaultNegotiatedCodecType: 7,
    defaultNegotiatedRateHz: 48000,
    defaultNegotiatedBits: 24,
    defaultNegotiatedBitrateKbps: 420,
    codecs: [
      {
        rawCodecType: 8,
        systemName: 'Qualcomm aptX Lossless',
        familyKey: 'APTX_LOSSLESS',
        priorityRank: 100,
        isProprietaryOem: true,
        phoneRatesHz: [44100],
        headsetRatesHz: [44100],
        phoneBits: [24, 16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 1200,
        bitrateModeLabel: 'CD Lossless 44.1 kHz / 16-bit',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 7,
        systemName: 'Qualcomm aptX Adaptive',
        familyKey: 'APTX_ADAPTIVE',
        priorityRank: 84,
        isProprietaryOem: true,
        phoneRatesHz: [96000, 48000, 44100],
        headsetRatesHz: [96000, 48000, 44100],
        phoneBits: [24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 860,
        bitrateModeLabel: 'HQ Mode (Max Bitrate)',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 3,
        systemName: 'Qualcomm aptX HD',
        familyKey: 'APTX_HD',
        priorityRank: 75,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [24],
        headsetBits: [24],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 576,
        bitrateModeLabel: 'Constant 576 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 2,
        systemName: 'Qualcomm aptX',
        familyKey: 'APTX',
        priorityRank: 60,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 384,
        bitrateModeLabel: '384 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 1,
        systemName: 'AAC (Advanced Audio Coding)',
        familyKey: 'AAC',
        priorityRank: 45,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 320,
        bitrateModeLabel: 'AAC 320 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 0,
        systemName: 'SBC (Subband Coding)',
        familyKey: 'SBC',
        priorityRank: 20,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 328,
        bitrateModeLabel: 'Joint Stereo 328 kbps',
        codecSpecific1: 0,
      },
    ],
  },
  {
    id: 'pixel-sennheiser',
    phoneModel: 'Google Pixel 9 Pro',
    phoneBrand: 'Google AOSP',
    androidVersion: 'Android 15',
    headsetModel: 'Sennheiser Momentum 4',
    btAddress: '88:C9:E8:51:20:F4',
    defaultNegotiatedCodecType: 1,
    defaultNegotiatedRateHz: 44100,
    defaultNegotiatedBits: 16,
    defaultNegotiatedBitrateKbps: 256,
    codecs: [
      {
        rawCodecType: 3,
        systemName: 'Qualcomm aptX HD',
        familyKey: 'APTX_HD',
        priorityRank: 75,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [24],
        headsetBits: [24],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 576,
        bitrateModeLabel: 'Constant 576 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 7,
        systemName: 'Qualcomm aptX Adaptive',
        familyKey: 'APTX_ADAPTIVE',
        priorityRank: 84,
        isProprietaryOem: true,
        phoneRatesHz: [],
        headsetRatesHz: [96000, 48000, 44100],
        phoneBits: [],
        headsetBits: [24, 16],
        phoneStereo: false,
        headsetStereo: true,
        maxBitrateKbps: 860,
        bitrateModeLabel: 'HQ Mode',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 2,
        systemName: 'Qualcomm aptX',
        familyKey: 'APTX',
        priorityRank: 60,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 384,
        bitrateModeLabel: '384 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 6,
        systemName: 'Opus A2DP',
        familyKey: 'OPUS',
        priorityRank: 65,
        isProprietaryOem: false,
        phoneRatesHz: [48000],
        headsetRatesHz: [],
        phoneBits: [24, 16],
        headsetBits: [],
        phoneStereo: true,
        headsetStereo: false,
        maxBitrateKbps: 510,
        bitrateModeLabel: '510 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 1,
        systemName: 'AAC (Advanced Audio Coding)',
        familyKey: 'AAC',
        priorityRank: 45,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 256,
        bitrateModeLabel: 'AAC 256 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 0,
        systemName: 'SBC (Subband Coding)',
        familyKey: 'SBC',
        priorityRank: 20,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 328,
        bitrateModeLabel: 'Joint Stereo 328 kbps',
        codecSpecific1: 0,
      },
    ],
  },
  {
    id: 'xiaomi-mihc',
    phoneModel: 'Xiaomi 14 Ultra',
    phoneBrand: 'Xiaomi HyperOS 2',
    androidVersion: 'Android 15',
    headsetModel: 'Xiaomi Buds 5 Pro',
    btAddress: '50:4B:F1:02:6D:B3',
    defaultNegotiatedCodecType: 12,
    defaultNegotiatedRateHz: 48000,
    defaultNegotiatedBits: 24,
    defaultNegotiatedBitrateKbps: 450,
    codecs: [
      {
        rawCodecType: 18,
        systemName: 'Xiaomi MIHC (OEM Proprietary)',
        familyKey: 'MIHC',
        priorityRank: 72,
        isProprietaryOem: true,
        phoneRatesHz: [96000, 48000],
        headsetRatesHz: [96000, 48000],
        phoneBits: [24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 900,
        bitrateModeLabel: 'MIHC Lossless Mode',
        codecSpecific1: 2,
      },
      {
        rawCodecType: 12,
        systemName: 'Savitech LHDC V5',
        familyKey: 'LHDC_V5',
        priorityRank: 95,
        isProprietaryOem: true,
        phoneRatesHz: [192000, 96000, 48000],
        headsetRatesHz: [96000, 48000],
        phoneBits: [24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 1000,
        bitrateModeLabel: 'Max Bitrate 1000 kbps',
        codecSpecific1: 5,
      },
      {
        rawCodecType: 4,
        systemName: 'Sony LDAC',
        familyKey: 'LDAC',
        priorityRank: 92,
        isProprietaryOem: false,
        phoneRatesHz: [96000, 48000, 44100],
        headsetRatesHz: [96000, 48000, 44100],
        phoneBits: [32, 24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 990,
        bitrateModeLabel: 'Fixed High Quality (990 kbps)',
        codecSpecific1: 1000,
      },
      {
        rawCodecType: 1,
        systemName: 'AAC (Advanced Audio Coding)',
        familyKey: 'AAC',
        priorityRank: 45,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 256,
        bitrateModeLabel: 'AAC 256 kbps',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 0,
        systemName: 'SBC (Subband Coding)',
        familyKey: 'SBC',
        priorityRank: 20,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 328,
        bitrateModeLabel: 'Joint Stereo 328 kbps',
        codecSpecific1: 0,
      },
    ],
  },
  {
    id: 'oem-768khz-uhq',
    phoneModel: 'Custom Hi-Res OEM Stack (Snapdragon / DAC)',
    phoneBrand: 'Extended OEM Bitmask',
    androidVersion: 'Android 15',
    headsetModel: 'Reference 768 kHz+ Wireless IEM',
    btAddress: '3C:A6:2F:90:4E:11',
    defaultNegotiatedCodecType: 4,
    defaultNegotiatedRateHz: 48000,
    defaultNegotiatedBits: 24,
    defaultNegotiatedBitrateKbps: 660,
    codecs: [
      {
        rawCodecType: 21,
        systemName: 'OEM Ultra-Lossless PCM Link',
        familyKey: 'OEM_UNKNOWN',
        priorityRank: 105,
        isProprietaryOem: true,
        phoneRatesHz: [768000, 705600, 384000, 352800, 192000, 96000, 48000, 44100],
        headsetRatesHz: [768000, 384000, 192000, 96000, 48000, 44100],
        phoneBits: [32, 24, 16],
        headsetBits: [32, 24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 3200,
        bitrateModeLabel: 'Extended 768 kHz Bitmask (0x0200)',
        codecSpecific1: 0,
      },
      {
        rawCodecType: 12,
        systemName: 'Savitech LHDC V5',
        familyKey: 'LHDC_V5',
        priorityRank: 95,
        isProprietaryOem: true,
        phoneRatesHz: [192000, 96000, 48000, 44100],
        headsetRatesHz: [192000, 96000, 48000],
        phoneBits: [24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 1000,
        bitrateModeLabel: 'Max Bitrate 1000 kbps',
        codecSpecific1: 5,
      },
      {
        rawCodecType: 4,
        systemName: 'Sony LDAC',
        familyKey: 'LDAC',
        priorityRank: 92,
        isProprietaryOem: false,
        phoneRatesHz: [96000, 88200, 48000, 44100],
        headsetRatesHz: [96000, 48000, 44100],
        phoneBits: [32, 24, 16],
        headsetBits: [24, 16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 990,
        bitrateModeLabel: 'Fixed High Quality (990 kbps)',
        codecSpecific1: 1000,
      },
      {
        rawCodecType: 0,
        systemName: 'SBC (Subband Coding)',
        familyKey: 'SBC',
        priorityRank: 20,
        isProprietaryOem: false,
        phoneRatesHz: [48000, 44100],
        headsetRatesHz: [48000, 44100],
        phoneBits: [16],
        headsetBits: [16],
        phoneStereo: true,
        headsetStereo: true,
        maxBitrateKbps: 328,
        bitrateModeLabel: 'Joint Stereo 328 kbps',
        codecSpecific1: 0,
      },
    ],
  },
];

export function intersectCapabilities(codecs: CodecCapabilitySpec[]): IntersectedCodec[] {
  return codecs
    .map((c) => {
      const supportedByPhone = c.phoneRatesHz.length > 0 && c.phoneBits.length > 0;
      const supportedByHeadset = c.headsetRatesHz.length > 0 && c.headsetBits.length > 0;
      const isSelectableBothSides = supportedByPhone && supportedByHeadset;

      const intersectedRatesHz = isSelectableBothSides
        ? c.phoneRatesHz.filter((r) => c.headsetRatesHz.includes(r)).sort((a, b) => b - a)
        : (supportedByHeadset ? c.headsetRatesHz : c.phoneRatesHz).slice().sort((a, b) => b - a);

      const intersectedBits = isSelectableBothSides
        ? c.phoneBits.filter((b) => c.headsetBits.includes(b)).sort((a, b) => b - a)
        : (supportedByHeadset ? c.headsetBits : c.phoneBits).slice().sort((a, b) => b - a);

      const supportsStereo = isSelectableBothSides
        ? c.phoneStereo && c.headsetStereo
        : c.phoneStereo || c.headsetStereo;

      const maxSampleRateHz = intersectedRatesHz[0] ?? 48000;
      const combinedMask = intersectedRatesHz.reduce(
        (acc, hz) => acc | sampleRateToBitmask(hz),
        0
      );
      const maxBitsPerSample = intersectedBits[0] ?? 16;

      const rateBonus = Math.round(maxSampleRateHz / 1000);
      const bitsBonus = maxBitsPerSample * 4;
      const stereoBonus = supportsStereo ? 50 : 0;
      const fidelityScore = isSelectableBothSides
        ? c.priorityRank * 10 + rateBonus + bitsBonus + stereoBonus
        : c.priorityRank;

      return {
        rawCodecType: c.rawCodecType,
        systemName: c.systemName,
        familyKey: c.familyKey,
        isProprietaryOem: c.isProprietaryOem,
        supportedByPhone,
        supportedByHeadset,
        isSelectableBothSides,
        intersectedRatesHz,
        intersectedBits,
        supportsStereo,
        maxSampleRateHz,
        maxSampleRateBitmaskHex: formatHexMask(sampleRateToBitmask(maxSampleRateHz)),
        combinedSampleRateBitmaskHex: formatHexMask(combinedMask),
        maxBitsPerSample,
        maxBitrateKbps: c.maxBitrateKbps,
        bitrateModeLabel: c.bitrateModeLabel,
        codecSpecific1: c.codecSpecific1,
        fidelityScore,
      };
    })
    .sort((a, b) => {
      if (a.isSelectableBothSides !== b.isSelectableBothSides) {
        return a.isSelectableBothSides ? -1 : 1;
      }
      return b.fidelityScore - a.fidelityScore;
    });
}

export function formatSampleRate(hz: number): string {
  if (hz === 1411200) return '1411.2 kHz';
  if (hz === 705600) return '705.6 kHz';
  if (hz === 352800) return '352.8 kHz';
  if (hz === 176400) return '176.4 kHz';
  if (hz === 88200) return '88.2 kHz';
  if (hz === 44100) return '44.1 kHz';
  return `${hz / 1000} kHz`;
}
