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

// v1.0.3 §5.7. Only this dedicated command can write to the scale.
export function tareCommand() {
  const frame=[0xa5,0x5a,3,0x0d,0,0];
  const crc=crc16(frame);
  return Uint8Array.from([...frame,crc >>> 8,crc & 255]);
}

export function readQuery(cmd) {
  if (![5,6].includes(cmd)) throw new RangeError("未対応の照会");
  const frame = [0xa5,0x5a,2,cmd,0,0];
  const crc = crc16(frame);
  return Uint8Array.from([...frame,crc >>> 8,crc & 255]);
}

export function decodeDot(bytes) {
  const events=[];
  for (let i=0;i<bytes.length;) {
    if (i+8>bytes.length || bytes[i]!==165 || bytes[i+1]!==90) {
      events.push({kind:"error",message:"ヘッダーまたは長さ異常"});
      break;
    }
    const op=bytes[i+2], cmd=bytes[i+3], size=bytes[i+4]*256+bytes[i+5];
    const end=i+8+size;
    if (end>bytes.length) {
      events.push({kind:"error",message:"データ不足"});
      break;
    }
    const frame=Uint8Array.from(bytes.slice(i,end));
    i=end;
    const view=new DataView(frame.buffer);
    const crc=view.getUint16(size+6);
    if (crc && crc!==crc16(frame.subarray(0,size+6))) {
      events.push({kind:"error",message:"CRC不一致"});
      continue;
    }
    const info={op,cmd,crc:crc?"照合済み":"未検証（00 00）"};
    if (cmd===0x0d && op===3) {
      events.push(size===1 && frame[6]<=1 ? {...info,kind:"tare",success:frame[6]===1} :
        {kind:"error",message:"Tare応答異常"});
    } else if (cmd===1 && op===1 && size===9) {
      const tenths=view.getInt32(6), rate=view.getInt16(10), seconds=view.getUint16(12);
      const flag=frame[14];
      if(flag>1) {
        events.push({kind:"error",message:"過負荷フラグ異常"});
        continue;
      }
      events.push({...info,kind:"weight",frame:Array.from(frame),tenths,
        flow:rate>=0 && rate<=999 ? rate/10 : null,
        seconds:seconds<=3599 ? seconds : null, overload:flag===1});
    } else if ((op===1 || op===2) && cmd===5 && size===2 && frame[7]<=100) {
      events.push({...info,kind:"battery",percent:frame[7],bars:frame[6]});
    } else if ((op===1 || op===2) && cmd===6 && size===1 && frame[6]<=1) {
      events.push({...info,kind:"unit",unit:frame[6]?"oz":"g"});
    } else if ((op===1 || op===2) && cmd===2 && size===1 && [1,2,3].includes(frame[6])) {
      events.push({...info,kind:"timer",state:["","計時中","一時停止","リセット"][frame[6]]});
    } else if ((op===1 || op===2) && [1,2,5,6].includes(cmd)) {
      events.push({kind:"error",message:"データ形式異常"});
    } else {
      events.push({...info,kind:"other"});
    }
  }
  return events;
}

export function splitDot(bytes) {
  let battery=null, weight=null;
  for (const event of decodeDot(bytes)) {
    if (event.kind==="battery") battery=event.percent;
    if (event.kind==="weight") weight=event.frame;
  }
  return {battery,weight};
}

export function measuredGrams(sample, allowNegativeRange=false) {
  if (!sample || sample.overload || sample.tenths < (allowNegativeRange ? -MAX_TENTHS : -43) || sample.tenths>MAX_TENTHS) return null;
  return sample.tenths/10;
}

export function referenceGrams(packet) {
  const events=decodeDot(packet);
  if (events.some(e=>e.kind==="error" || e.unit==="oz")) return null;
  return measuredGrams(events.filter(e=>e.kind==="weight").at(-1));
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
