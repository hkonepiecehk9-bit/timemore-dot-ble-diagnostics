export const SERVICE_UUID = "0000fff0-0000-1000-8000-00805f9b34fb";
export const NOTIFY_UUID = "0000fff1-0000-1000-8000-00805f9b34fb";
export const SECONDARY_UUID = "0000fff2-0000-1000-8000-00805f9b34fb";

// 注湯中に変化した11・12バイト目は重量計算に使わない。
export const MAX_TENTHS = 10941;

// TIMEMORE BLE Protocol v1.0.3 §3, §5.3. 00 00 is the reserved CRC seen on Dot.
function crc16(bytes) {
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b;
    for (let bit=0; bit<8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xa001 : 0);
  }
  return crc;
}

export function batteryQuery() {
  const frame = [0xa5,0x5a,2,5,0,0];
  const crc = crc16(frame);
  return Uint8Array.from([...frame,crc >>> 8,crc & 255]);
}

export function splitDot(bytes) {
  let battery=null, weight=null;
  const unknown={battery:null, weight:bytes};
  for (let i=0; i<bytes.length;) {
    if (bytes[i]!==165 || bytes[i+1]!==90 || i+8>bytes.length) return unknown;
    const len=bytes[i+4]*256+bytes[i+5]+8;
    if (i+len>bytes.length) return unknown;
    const frame=bytes.slice(i,i+len);
    if (frame[3]===5 && len===10 && (frame[2]===1 || frame[2]===2)) {
      const crc=frame[8]*256+frame[9];
      if (frame[7]<=100 && (!crc || crc===crc16(frame.slice(0,8)))) battery=frame[7];
    } else if (frame[2]===1 && frame[3]===1 && len===17) {
      weight=frame;
    } else return unknown;
    i+=len;
  }
  return {battery,weight};
}

export function referenceGrams(packet) {
  const bytes=packet.length===17 ? packet : splitDot(packet).weight;
  if (!bytes) return null;
  const prefix = [0xa5, 0x5a, 1, 1, 0, 9];
  if (bytes.length !== 17 || prefix.some((value, i) => bytes[i] !== value)) return null;
  if (bytes.slice(12).some(value => value !== 0)) return null;
  const tenths = new DataView(Uint8Array.from(bytes).buffer).getInt32(6, false);
  // 負側は今回の通知で観測した範囲のみ診断用に表示。
  if (tenths < -43) return null;
  return tenths <= MAX_TENTHS ? tenths / 10 : null;
}

export function createFlowMeter() {
  const history = [];
  return (ms, grams) => {
    if (grams == null || (history.length && ms - history.at(-1).ms > 500)) history.length = 0;
    if (grams == null) return null;
    history.push({ms, grams});
    while (history.length > 1 && history[1].ms <= ms - 1000) history.shift();
    const first = history[0];
    const duration = ms - first.ms;
    if (duration < 1000) return null;
    return (grams - first.grams) * 1000 / duration;
  };
}

export function dataViewToBytes(dataView) {
  return Array.from(new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength));
}

export function bytesToHex(bytes) {
  return bytes.map((byte) => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

export function bytesToDecimal(bytes) {
  return bytes.join(" ");
}

export function escapeCsv(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function logsToCsv(logs) {
  const headers = [
    "sequence",
    "received_at_iso",
    "elapsed_ms",
    "device_name",
    "characteristic_uuid",
    "byte_length",
    "hex",
    "decimal_bytes",
    "known_weight_g",
    "data_kind",
    "note",
  ];
  const rows = logs.map((entry) => [
    entry.sequence,
    entry.receivedAtIso,
    entry.elapsedMs,
    entry.deviceName,
    entry.characteristicUuid,
    entry.byteLength,
    entry.hex,
    entry.decimalBytes,
    entry.knownWeightG ?? "",
    entry.knownWeightG == null ? "raw_observation" : "measured_with_known_weight",
    entry.note ?? "",
  ]);
  return `\uFEFF${[headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n")}\r\n`;
}

export function formatElapsed(milliseconds) {
  return `${(milliseconds / 1000).toFixed(3)} s`;
}
