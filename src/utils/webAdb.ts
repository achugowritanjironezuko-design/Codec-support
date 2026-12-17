const ADB_CLASS = 0xff;
const ADB_SUBCLASS = 0x42;
const ADB_PROTOCOL = 0x01;

const CMD_AUTH = 0x48545541;
const CMD_CNXN = 0x4e584e43;
const CMD_OPEN = 0x4e45504f;
const CMD_OKAY = 0x59414b4f;
const CMD_CLSE = 0x45534c43;
const CMD_WRTE = 0x45545257;

const ADB_VERSION = 0x01000001;
const ADB_MAX_DATA = 256 * 1024;
const AUTH_TOKEN = 1;
const AUTH_SIGNATURE = 2;
const AUTH_RSAPUBLICKEY = 3;

const JWK_STORAGE_KEY = 'codeclock_webadb_rsa_v1';

export interface WebUSBEndpointLike {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  packetSize: number;
}

export interface WebUSBAlternateLike {
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: WebUSBEndpointLike[];
}

export interface WebUSBInterfaceLike {
  interfaceNumber: number;
  alternates: WebUSBAlternateLike[];
}

export interface WebUSBConfigurationLike {
  configurationValue: number;
  interfaces: WebUSBInterfaceLike[];
}

export interface WebUSBTransferResultLike {
  status: 'ok' | 'stall' | 'babble';
  data?: DataView;
  bytesWritten?: number;
}

export interface WebUSBDeviceLike {
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  vendorId: number;
  productId: number;
  opened: boolean;
  configuration?: WebUSBConfigurationLike | null;
  configurations: WebUSBConfigurationLike[];
  open: () => Promise<void>;
  close: () => Promise<void>;
  selectConfiguration: (configurationValue: number) => Promise<void>;
  claimInterface: (interfaceNumber: number) => Promise<void>;
  releaseInterface: (interfaceNumber: number) => Promise<void>;
  transferIn: (endpointNumber: number, length: number) => Promise<WebUSBTransferResultLike>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<WebUSBTransferResultLike>;
}

export interface WebUSBLike {
  requestDevice: (options: {
    filters: Array<{
      classCode?: number;
      subclassCode?: number;
      protocolCode?: number;
    }>;
  }) => Promise<WebUSBDeviceLike>;
}

interface StoredRsaJwk {
  n: string;
  e: string;
  d: string;
}

interface AdbPacket {
  command: number;
  arg0: number;
  arg1: number;
  data: Uint8Array;
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let acc = 0n;
  for (let i = 0; i < bytes.length; i += 1) {
    acc = (acc << 8n) | BigInt(bytes[i]);
  }
  return acc;
}

function bigIntToBytesBE(value: bigint, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let v = value;
  for (let i = length - 1; i >= 0; i -= 1) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if ((e & 1n) === 1n) {
      result = (result * b) % mod;
    }
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

function modInverse(a: bigint, m: bigint): bigint {
  let m0 = m;
  let x0 = 0n;
  let x1 = 1n;
  let val = a % m;
  if (m === 1n) return 0n;
  while (val > 1n) {
    const q = val / m;
    let t = m;
    m = val % m;
    val = t;
    t = x0;
    x0 = x1 - q * x0;
    x1 = t;
  }
  if (x1 < 0n) x1 += m0;
  return x1;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

async function getOrCreateRsaJwk(): Promise<StoredRsaJwk> {
  try {
    const saved = localStorage.getItem(JWK_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<StoredRsaJwk>;
      if (parsed.n && parsed.e && parsed.d) {
        return { n: parsed.n, e: parsed.e, d: parsed.d };
      }
    }
  } catch {
    // Storage restricted; generate ephemeral keypair
  }

  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-1',
    },
    true,
    ['sign', 'verify']
  );

  const jwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  if (!jwk.n || !jwk.e || !jwk.d) {
    throw new Error('Failed to export WebCrypto RSA key for ADB authentication.');
  }

  const stored: StoredRsaJwk = { n: jwk.n, e: jwk.e, d: jwk.d };
  try {
    localStorage.setItem(JWK_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Ignore storage quota / private mode failures
  }
  return stored;
}

function encodeAdbPublicKey(jwk: StoredRsaJwk): Uint8Array {
  const n = bytesToBigInt(base64UrlToBytes(jwk.n));
  const e = bytesToBigInt(base64UrlToBytes(jwk.e));
  const words = 64; // 2048-bit / 32-bit
  const base32 = 1n << 32n;
  const n0 = n & 0xffffffffn;
  const n0inv = (base32 - modInverse(n0, base32)) & 0xffffffffn;
  const rSquaredModN = modPow(1n << 2048n, 2n, n);

  const raw = new Uint8Array(524);
  const view = new DataView(raw.buffer);
  view.setUint32(0, words, true);
  view.setUint32(4, Number(n0inv), true);

  let tempN = n;
  let tempRR = rSquaredModN;
  for (let i = 0; i < words; i += 1) {
    view.setUint32(8 + i * 4, Number(tempN & 0xffffffffn), true);
    view.setUint32(8 + words * 4 + i * 4, Number(tempRR & 0xffffffffn), true);
    tempN >>= 32n;
    tempRR >>= 32n;
  }
  view.setUint32(8 + words * 8, Number(e), true);

  const label = ' CodecLockPro-WebUSB\0';
  const encoded = `${bytesToBase64(raw)}${label}`;
  return new TextEncoder().encode(encoded);
}

function signAdbToken(jwk: StoredRsaJwk, token: Uint8Array): Uint8Array {
  if (token.length !== 20) {
    throw new Error(`Unexpected ADB auth token length: ${token.length}`);
  }
  const n = bytesToBigInt(base64UrlToBytes(jwk.n));
  const d = bytesToBigInt(base64UrlToBytes(jwk.d));

  // Android adbd verifies the 20-byte token directly as an ASN.1 SHA-1 DigestInfo
  const sha1DerPrefix = new Uint8Array([
    0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e,
    0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14,
  ]);
  const em = new Uint8Array(256);
  const psLen = 256 - 3 - sha1DerPrefix.length - token.length; // 218 bytes of 0xff
  em[0] = 0x00;
  em[1] = 0x01;
  em.fill(0xff, 2, 2 + psLen);
  em[2 + psLen] = 0x00;
  em.set(sha1DerPrefix, 3 + psLen);
  em.set(token, 3 + psLen + sha1DerPrefix.length);

  const sigInt = modPow(bytesToBigInt(em), d, n);
  return bigIntToBytesBE(sigInt, 256);
}

function sumBytes(data: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) {
    sum = (sum + data[i]) >>> 0;
  }
  return sum;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const ab = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(ab).set(bytes);
  return ab;
}

function encodeSyncFrame(tag: string, length: number): Uint8Array {
  const out = new Uint8Array(8);
  for (let i = 0; i < 4; i += 1) {
    out[i] = tag.charCodeAt(i);
  }
  new DataView(out.buffer).setUint32(4, length, true);
  return out;
}

export interface UsbDeviceSummary {
  name: string;
  vidPid: string;
  serial: string;
}

export function findAdbEndpointConfig(device: WebUSBDeviceLike): {
  configValue: number;
  interfaceNumber: number;
  inEndpoint: number;
  outEndpoint: number;
  inPacketSize: number;
} | null {
  const configs = [
    ...(device.configuration ? [device.configuration] : []),
    ...device.configurations,
  ];

  for (const cfg of configs) {
    for (const iface of cfg.interfaces) {
      for (const alt of iface.alternates) {
        if (
          alt.interfaceClass === ADB_CLASS &&
          alt.interfaceSubclass === ADB_SUBCLASS &&
          alt.interfaceProtocol === ADB_PROTOCOL
        ) {
          const inEp = alt.endpoints.find(
            (e) => e.direction === 'in' && e.type === 'bulk'
          );
          const outEp = alt.endpoints.find(
            (e) => e.direction === 'out' && e.type === 'bulk'
          );
          if (inEp && outEp) {
            return {
              configValue: cfg.configurationValue,
              interfaceNumber: iface.interfaceNumber,
              inEndpoint: inEp.endpointNumber,
              outEndpoint: outEp.endpointNumber,
              inPacketSize: inEp.packetSize || 512,
            };
          }
        }
      }
    }
  }
  return null;
}

export async function requestAdbUsbDevice(): Promise<WebUSBDeviceLike> {
  const nav = navigator as Navigator & { usb?: WebUSBLike };
  if (!nav.usb) {
    throw new Error(
      'WebUSB is unavailable in this browser context. Open this standalone URL in Chrome or Edge on desktop/Android.'
    );
  }

  return nav.usb.requestDevice({
    filters: [
      {
        classCode: ADB_CLASS,
        subclassCode: ADB_SUBCLASS,
        protocolCode: ADB_PROTOCOL,
      },
    ],
  });
}

export class WebAdbSession {
  private readonly device: WebUSBDeviceLike;
  private readonly interfaceNumber: number;
  private readonly inEndpoint: number;
  private readonly outEndpoint: number;
  private readonly inPacketSize: number;
  private peerMaxData = 4096;
  private nextLocalId = 1;
  private readBuffer = new Uint8Array(0);
  public deviceBanner = '';

  private constructor(
    device: WebUSBDeviceLike,
    interfaceNumber: number,
    inEndpoint: number,
    outEndpoint: number,
    inPacketSize: number
  ) {
    this.device = device;
    this.interfaceNumber = interfaceNumber;
    this.inEndpoint = inEndpoint;
    this.outEndpoint = outEndpoint;
    this.inPacketSize = inPacketSize;
  }

  static async connect(
    device: WebUSBDeviceLike,
    onStatus: (msg: string) => void
  ): Promise<WebAdbSession> {
    if (!device.opened) {
      await device.open();
    }

    const found = findAdbEndpointConfig(device);
    if (!found) {
      throw new Error(
        'Selected USB device does not expose an ADB bulk interface. Ensure USB Debugging is turned on.'
      );
    }

    if (device.configuration?.configurationValue !== found.configValue) {
      await device.selectConfiguration(found.configValue);
    }

    try {
      await device.claimInterface(found.interfaceNumber);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.toLowerCase().includes('claim') ||
        msg.toLowerCase().includes('access') ||
        msg.toLowerCase().includes('busy')
      ) {
        throw new Error(
          'Windows or local adb.exe is already holding the USB ADB interface. Run "adb kill-server" in Terminal (or install WinUSB driver via Zadig) and try again.'
        );
      }
      throw err;
    }

    const session = new WebAdbSession(
      device,
      found.interfaceNumber,
      found.inEndpoint,
      found.outEndpoint,
      found.inPacketSize
    );

    await session.authenticate(onStatus);
    return session;
  }

  async close(): Promise<void> {
    try {
      await this.device.releaseInterface(this.interfaceNumber);
    } catch {
      // Ignore if already released
    }
    try {
      await this.device.close();
    } catch {
      // Ignore if already closed
    }
  }

  private async readExact(length: number): Promise<Uint8Array> {
    while (this.readBuffer.length < length) {
      const chunkLen = Math.max(this.inPacketSize, length - this.readBuffer.length, 4096);
      const res = await this.device.transferIn(this.inEndpoint, chunkLen);
      if (res.status !== 'ok' || !res.data) {
        throw new Error(`USB transferIn failed with status: ${res.status}`);
      }
      const incoming = new Uint8Array(
        res.data.buffer,
        res.data.byteOffset,
        res.data.byteLength
      );
      if (incoming.length > 0) {
        this.readBuffer = concatBytes([this.readBuffer, incoming]);
      }
    }
    const out = this.readBuffer.slice(0, length);
    this.readBuffer = this.readBuffer.slice(length);
    return out;
  }

  private async readPacket(): Promise<AdbPacket> {
    const headerBytes = await this.readExact(24);
    const view = new DataView(headerBytes.buffer, headerBytes.byteOffset, 24);
    const command = view.getUint32(0, true);
    const arg0 = view.getUint32(4, true);
    const arg1 = view.getUint32(8, true);
    const dataLength = view.getUint32(12, true);
    const magic = view.getUint32(20, true);

    if (((command ^ 0xffffffff) >>> 0) !== magic) {
      throw new Error('Corrupted ADB packet header received over USB.');
    }

    const data = dataLength > 0 ? await this.readExact(dataLength) : new Uint8Array(0);
    return { command, arg0, arg1, data };
  }

  private async writePacket(
    command: number,
    arg0: number,
    arg1: number,
    data: Uint8Array = new Uint8Array(0)
  ): Promise<void> {
    const header = new Uint8Array(24);
    const view = new DataView(header.buffer);
    view.setUint32(0, command, true);
    view.setUint32(4, arg0, true);
    view.setUint32(8, arg1, true);
    view.setUint32(12, data.length, true);
    view.setUint32(16, sumBytes(data), true);
    view.setUint32(20, (command ^ 0xffffffff) >>> 0, true);

    const outHdr = await this.device.transferOut(this.outEndpoint, toArrayBuffer(header));
    if (outHdr.status !== 'ok') {
      throw new Error(`USB transferOut header failed: ${outHdr.status}`);
    }

    if (data.length > 0) {
      const outBody = await this.device.transferOut(this.outEndpoint, toArrayBuffer(data));
      if (outBody.status !== 'ok') {
        throw new Error(`USB transferOut payload failed: ${outBody.status}`);
      }
    }
  }

  private async authenticate(onStatus: (msg: string) => void): Promise<void> {
    onStatus('Handshaking with Android ADB daemon...');
    const bannerBytes = new TextEncoder().encode('host::features=shell_v2,cmd,stat_v2\0');
    await this.writePacket(CMD_CNXN, ADB_VERSION, ADB_MAX_DATA, bannerBytes);

    const jwk = await getOrCreateRsaJwk();
    let triedSignature = false;
    let sentPublicKey = false;

    while (true) {
      const pkt = await this.readPacket();
      if (pkt.command === CMD_CNXN) {
        this.peerMaxData = Math.max(4096, Math.min(pkt.arg1 || 4096, ADB_MAX_DATA));
        this.deviceBanner = new TextDecoder().decode(pkt.data).replace(/\0+$/, '');
        onStatus('USB ADB session authenticated.');
        return;
      }

      if (pkt.command === CMD_AUTH && pkt.arg0 === AUTH_TOKEN) {
        if (!triedSignature) {
          triedSignature = true;
          onStatus('Signing ADB challenge with RSA key...');
          const sig = signAdbToken(jwk, pkt.data);
          await this.writePacket(CMD_AUTH, AUTH_SIGNATURE, 0, sig);
        } else if (!sentPublicKey) {
          sentPublicKey = true;
          onStatus('Check your Android phone screen and tap "Allow USB debugging"...');
          const pub = encodeAdbPublicKey(jwk);
          await this.writePacket(CMD_AUTH, AUTH_RSAPUBLICKEY, 0, pub);
        } else {
          throw new Error('Phone declined or timed out USB debugging RSA authorization.');
        }
      }
    }
  }

  private async openStream(destination: string): Promise<{ localId: number; remoteId: number }> {
    const localId = this.nextLocalId++;
    const destBytes = new TextEncoder().encode(`${destination}\0`);
    await this.writePacket(CMD_OPEN, localId, 0, destBytes);

    while (true) {
      const pkt = await this.readPacket();
      if (pkt.command === CMD_OKAY && pkt.arg1 === localId) {
        return { localId, remoteId: pkt.arg0 };
      }
      if (pkt.command === CMD_CLSE && pkt.arg1 === localId) {
        throw new Error(`ADB refused stream "${destination}".`);
      }
    }
  }

  private async writeStreamBytes(
    localId: number,
    remoteId: number,
    payload: Uint8Array
  ): Promise<void> {
    let offset = 0;
    const chunkCap = Math.max(4096, this.peerMaxData);
    while (offset < payload.length) {
      const slice = payload.subarray(offset, Math.min(offset + chunkCap, payload.length));
      await this.writePacket(CMD_WRTE, localId, remoteId, slice);

      while (true) {
        const pkt = await this.readPacket();
        if (pkt.command === CMD_OKAY && pkt.arg0 === remoteId && pkt.arg1 === localId) {
          break;
        }
        if (pkt.command === CMD_CLSE && pkt.arg1 === localId) {
          throw new Error('ADB stream closed unexpectedly during transfer.');
        }
      }
      offset += slice.length;
    }
  }

  async pushFile(
    remotePath: string,
    bytes: Uint8Array,
    onProgress: (percent: number, transferredBytes: number) => void
  ): Promise<void> {
    const { localId, remoteId } = await this.openStream('sync:');
    const specBytes = new TextEncoder().encode(`${remotePath},33188`);
    await this.writeStreamBytes(
      localId,
      remoteId,
      concatBytes([encodeSyncFrame('SEND', specBytes.length), specBytes])
    );

    const maxSyncChunk = 64 * 1024;
    let offset = 0;
    while (offset < bytes.length) {
      const end = Math.min(offset + maxSyncChunk, bytes.length);
      const chunk = bytes.subarray(offset, end);
      await this.writeStreamBytes(
        localId,
        remoteId,
        concatBytes([encodeSyncFrame('DATA', chunk.length), chunk])
      );
      offset = end;
      onProgress(Math.round((offset / bytes.length) * 100), offset);
    }

    const mtimeSeconds = Math.floor(Date.now() / 1000);
    await this.writeStreamBytes(localId, remoteId, encodeSyncFrame('DONE', mtimeSeconds));

    let syncStatusChunks: Uint8Array[] = [];
    while (true) {
      const pkt = await this.readPacket();
      if (pkt.command === CMD_WRTE && pkt.arg0 === remoteId && pkt.arg1 === localId) {
        await this.writePacket(CMD_OKAY, localId, remoteId);
        syncStatusChunks.push(pkt.data);
        const combined = concatBytes(syncStatusChunks);
        if (combined.length >= 8) {
          const tag = String.fromCharCode(combined[0], combined[1], combined[2], combined[3]);
          const msgLen = new DataView(combined.buffer, combined.byteOffset, combined.byteLength).getUint32(4, true);
          if (tag === 'OKAY') {
            break;
          }
          if (tag === 'FAIL' && combined.length >= 8 + msgLen) {
            const reason = new TextDecoder().decode(combined.subarray(8, 8 + msgLen));
            throw new Error(`ADB file push failed: ${reason}`);
          }
        }
      } else if (pkt.command === CMD_CLSE && pkt.arg1 === localId) {
        break;
      }
    }

    await this.writeStreamBytes(localId, remoteId, encodeSyncFrame('QUIT', 0));
    await this.writePacket(CMD_CLSE, localId, remoteId);
  }

  async runShell(command: string): Promise<string> {
    const { localId, remoteId } = await this.openStream(`shell:${command}`);
    const outputChunks: Uint8Array[] = [];

    while (true) {
      const pkt = await this.readPacket();
      if (pkt.command === CMD_WRTE && pkt.arg0 === remoteId && pkt.arg1 === localId) {
        if (pkt.data.length > 0) {
          outputChunks.push(pkt.data);
        }
        await this.writePacket(CMD_OKAY, localId, remoteId);
      } else if (pkt.command === CMD_CLSE && pkt.arg1 === localId) {
        await this.writePacket(CMD_CLSE, localId, remoteId);
        break;
      }
    }

    return new TextDecoder().decode(concatBytes(outputChunks)).trim();
  }
}

export async function installApkOverWebUsb(
  device: WebUSBDeviceLike,
  apkBytes: Uint8Array,
  onProgress: (stage: string, percent: number) => void
): Promise<{ installOutput: string; grantOutput: string; deviceBanner: string }> {
  const session = await WebAdbSession.connect(device, (msg) => onProgress(msg, 5));
  const remoteTmpPath = '/data/local/tmp/codeclock-pro.apk';

  try {
    onProgress('Pushing APK over USB to /data/local/tmp/...', 10);
    await session.pushFile(remoteTmpPath, apkBytes, (pct) => {
      const mapped = 10 + Math.round(pct * 0.7);
      onProgress(`Transferring APK via USB (${pct}%)...`, mapped);
    });

    onProgress('Running Android Package Manager (pm install)...', 85);
    const installOutput = await session.runShell(`pm install -r -t ${remoteTmpPath}`);
    if (!installOutput.toLowerCase().includes('success')) {
      await session.runShell(`rm -f ${remoteTmpPath}`).catch(() => '');
      throw new Error(installOutput || 'Package manager did not report Success.');
    }

    onProgress('Granting WRITE_SECURE_SETTINGS for codec locking...', 94);
    const grantOutput = await session
      .runShell(
        'pm grant com.codeclock.pro android.permission.WRITE_SECURE_SETTINGS && rm -f /data/local/tmp/codeclock-pro.apk'
      )
      .catch(() => '');

    onProgress('CodecLock Pro installed on phone!', 100);
    return {
      installOutput,
      grantOutput,
      deviceBanner: session.deviceBanner,
    };
  } finally {
    await session.close();
  }
}
