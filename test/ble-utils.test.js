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
  assert.equal(read("A55A01010009FFFFFFD600000000000000A55A0105000201220000"), -4.2);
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

import { splitDot } from "../ble-utils.js";
test("実測の電池通知を重量の前後から分離",()=>{
  const parse=hex=>splitDot([...Buffer.from(hex,"hex")]);
  const a=parse("A55A0105000201270000A55A010100090000062800000000000000");
  assert.equal(a.battery,39);
  assert.equal(referenceGrams(a.weight),157.6);
  const b=parse("A55A01010009FFFFFFD600000000000000A55A0105000201210000");
  assert.equal(b.battery,33);
  assert.equal(referenceGrams(b.weight),-4.2);
});
test("合成の電池通知、読取応答、範囲外と破損",()=>{
  for(const op of [1,2]) for(const level of [0,1,20,34,100,101,255]){
    const bytes=[165,90,op,5,0,2,1,level,0,0];
    assert.deepEqual(splitDot(bytes),{battery:level<=100?level:null,weight:null});
    assert.equal(splitDot(bytes.slice(0,9)).battery,null);
    bytes[9]=1;
    assert.equal(splitDot(bytes).battery,null);
  }
});

import { decodeDot, readQuery } from "../ble-utils.js";
test("提供ログ 169.4 g、流速11.1 g/s、CRC予約値",()=>{
  const [v]=decodeDot(Buffer.from("A55A010100090000069E006F0000000000","hex"));
  assert.deepEqual([v.tenths,v.flow,v.seconds,v.overload,v.crc],[1694,11.1,0,false,"未検証（00 00）"]);
});
test("合成通知で非ゼロのタイマーとCRC、改変、過負荷を検証",()=>{
  const b=[165,90,1,1,0,9,0,0,6,158,0,111,0,123,0,105,21];
  assert.equal(referenceGrams(b),169.4);
  assert.equal(decodeDot(b)[0].seconds,123);
  b[9]++;
  assert.equal(referenceGrams(b),null);
  b.splice(14,3,1,0,0);
  assert.equal(decodeDot(b)[0].overload,true);
  assert.equal(referenceGrams(b),null);
  b[14]=2;
  assert.equal(decodeDot(b)[0].kind,"error");
});
test("合成通知の単位、タイマー状態、重量、末尾の電池を分離",()=>{
  const b=[165,90,1,6,0,1,1,0,0,165,90,2,2,0,1,1,0,0,165,90,1,1,0,9,0,0,0,10,3,231,14,15,0,0,0,165,90,1,5,0,2,1,37,0,0];
  const [u,t,w,p]=decodeDot(b);
  assert.deepEqual([u.unit,t.state,w.flow,w.seconds,p.percent],["oz","計時中",99.9,3599,37]);
  assert.equal(referenceGrams(b),null);
  assert.throws(()=>readQuery(0x19));
  assert.deepEqual([...readQuery(6)].slice(0,6),[165,90,2,6,0,0]);
});

import { tareCommand, measuredGrams } from "../ble-utils.js";
test("本体Tareの送信と合成応答",()=>{
  assert.equal(Buffer.from(tareCommand()).toString("hex"),"a55a030d000064d1");
  const reply=n=>decodeDot([165,90,3,13,0,1,n,0,0])[0];
  assert.equal(reply(1).success,true);
  assert.equal(reply(0).success,false);
  assert.equal(reply(2).kind,"error");
  assert.equal(measuredGrams({tenths:-500}),null);
  assert.equal(measuredGrams({tenths:-500},true),-50);
  assert.equal(measuredGrams({tenths:-500,overload:true},true),null);
});
