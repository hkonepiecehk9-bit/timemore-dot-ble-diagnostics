import test from "node:test";
import assert from "node:assert/strict";
import { bytesToHex, bytesToDecimal, dataViewToBytes, escapeCsv, logsToCsv, formatElapsed } from "../ble-utils.js";

import { referenceGrams } from "../ble-utils.js";

test("実測通知の負値を暫定換算し、後置データも処理する", () => {
  const read = hex => referenceGrams([...Buffer.from(hex, "hex")]);
  const empty = read("A55A01010009FFFFFFD600000000000000");
  assert.equal(empty, -4.2);
  assert.equal(read("A55A01010009FFFFFFEA00000000000000") - empty, 2);
  assert.equal(read("A55A01010009FFFFFFD500000000000000"), -4.3);
  assert.equal(read("A55A01010009FFFFFFD600000000000000A55A0105000201210000"), empty);
  // 合成した範囲外・未知形式
  assert.equal(read("A55A01010009FFFFFFD400000000000000"), null);
  assert.equal(read("A55A01010009FFFFFFD600000000000000A55A0105000201220000"), null);
});

test("注湯中の補助バイトが変化しても重量を表示し、未対応形式を除外する", () => {
  // 合成テストデータ
  const frame = [165,90,1,1,0,9,0,0,5,220,0,0,0,0,0,0,0];
  assert.equal(referenceGrams(frame), 150);
  frame[10] = 1;
  frame[11] = 25;
  assert.equal(referenceGrams(frame), 150);
  assert.equal(referenceGrams(frame.slice(1)), null);
  frame[8] = 8;
  assert.equal(referenceGrams(frame), 226.8);
  frame[8] = 42;
  frame[9] = 189;
  assert.equal(referenceGrams(frame), 1094.1);
  frame[9]++;
  assert.equal(referenceGrams(frame), null);
});

test("既知の前置データ付きでも重量を読み、未知の形式は除外する", () => {
  const bytes = [165,90,1,5,0,2,1,39,0,0,165,90,1,1,0,9,0,0,4,0,0,0,0,0,0,0,0];
  assert.equal(referenceGrams(bytes), 102.4);
  assert.equal(bytes.length, 27);
  assert.equal(referenceGrams(bytes.slice(0,26)), null);
  bytes[3] = 6;
  assert.equal(referenceGrams(bytes), null);
});

test("DataViewの範囲だけをバイト配列へ変換する", () => {
  const buffer = Uint8Array.from([99, 2, 1, 255, 88]).buffer;
  assert.deepEqual(dataViewToBytes(new DataView(buffer, 1, 3)), [2, 1, 255]);
});

test("バイト配列を大文字2桁のHEXへ変換する", () => {
  assert.equal(bytesToHex([2, 1, 15, 255]), "02 01 0F FF");
  assert.equal(bytesToDecimal([2, 1, 15, 255]), "2 1 15 255");
});

test("CSVで必要な値だけを引用符でエスケープする", () => {
  assert.equal(escapeCsv("plain"), "plain");
  assert.equal(escapeCsv('100g, "stable"'), '"100g, ""stable"""');
});

test("CSVにデータ種別と既知重量を明示する", () => {
  const csv = logsToCsv([
    {
      sequence: 1,
      receivedAtIso: "2026-12-15T00:00:00.000Z",
      elapsedMs: 125,
      deviceName: "TIMEMORE_Dot",
      characteristicUuid: "fff1",
      byteLength: 2,
      hex: "02 01",
      decimalBytes: "2 1",
      knownWeightG: 100,
      note: "既知重量",
    },
  ]);
  assert.match(csv, /known_weight_g,data_kind,note/);
  assert.match(csv, /100,measured_with_known_weight/);
  assert.ok(csv.startsWith("\uFEFF"));
});

test("経過時間を秒で表示する", () => {
  assert.equal(formatElapsed(1234), "1.234 s");
});
