export const SERVICE_UUID = "0000fff0-0000-1000-8000-00805f9b34fb";
export const NOTIFY_UUID = "0000fff1-0000-1000-8000-00805f9b34fb";
export const SECONDARY_UUID = "0000fff2-0000-1000-8000-00805f9b34fb";

// 注湯中に変化した11・12バイト目は重量計算に使わない。
export const MAX_TENTHS = 10941;

export function referenceGrams(bytes) {
  // 実測で確認した10バイトの前置データに限り、後続の重量通知を読む。
  const leading = [0xa5, 0x5a, 1, 5, 0, 2, 1, 0x27, 0, 0];
  if (bytes.length === 27 && leading.every((value, i) => bytes[i] === value)) {
    bytes = bytes.slice(10);
  }
  const trailing = [0xa5, 0x5a, 1, 5, 0, 2, 1, 0x21, 0, 0];
  if (bytes.length === 27 && trailing.every((value, i) => bytes[17+i] === value)) {
    bytes = bytes.slice(0,17);
  }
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
