import { updateTarget, prepareSound, resetAlert, checkAlert } from "./target.js?v=25";
import { curve } from "./curve.js?v=23";
import { precisionReading } from "./precision.js?v=24";
import { capture } from "./capture.js?v=6";
import {
  SERVICE_UUID,
  NOTIFY_UUID, SECONDARY_UUID, tareCommand, readQuery, decodeDot,
  dataViewToBytes,
  bytesToHex,
  bytesToDecimal,
  logsToCsv,
  formatElapsed,
  measuredGrams,
  createFlowMeter,
  MAX_TENTHS,
} from "./ble-utils.js?v=24";

const flow = createFlowMeter();
const rateDisplay = document.querySelector("#rateDisplay");

const rateSource = document.querySelector("#rateSource");
function displayFlow(point) {
  rateDisplay.textContent = point?.main == null ? "—" : point.main.toFixed(1)+" g/s";
  rateSource.textContent = point?.source ?? "";
  rateSource.classList.toggle("backup", point?.source==="アプリ予備");
}

const weightDisplay = document.querySelector("#weightDisplay");
const tare = document.querySelector("#tare");
const untare = document.querySelector("#untare");
let gross = null;
let offset = null;
const tareMode=document.querySelector("#tareMode");
const tareResult=document.querySelector("#tareResult");
let downlink=null, pendingTare=null, deviceBase=0, deviceTared=false;
const readyMessage="注湯待ち · 0.5 g以上の増加が続くと開始します。";
function clearTareRequest() {
  clearTimeout(pendingTare?.timeout);
  pendingTare=null;
  tareMode.disabled=false;
  toggleClock.disabled=false;
}
function failTare(reason) {
  if (!pendingTare) return;
  clearTareRequest();
  tareResult.textContent=reason+" 重量を確認し、必要ならアプリを選んでTareしてください。";
  showWeight();
}
function confirmZero() {
  if (!pendingTare?.ack || gross!==0) return;
  const wait=pendingTare.wait;
  clearTareRequest();
  offset=0;
  tareResult.textContent="本体Tare完了 · 戻すには空のDotで再度Tare";
  if (wait) setWaiting(true,readyMessage);
}
async function performTare(wait) {
  if (gross==null || held || pendingTare) return;
  if (armed) setWaiting(false,"待機を解除しました。");
  const hardware=tareMode.value==="dot";
  if (hardware && !downlink) {
    tareResult.textContent="本体への送信準備ができていません。アプリTareも選べます。";
    return;
  }
  flow(0,null);
  displayFlow(null);
  resetLift();
  curve.live(null);
  curve.breakLine();
  if (!hardware) {
    offset=gross;
    tareResult.textContent="アプリTare完了";
    showWeight();
    if (wait) setWaiting(true,readyMessage);
    return;
  }
  const request={wait,ack:false,base:deviceBase+gross};
  pendingTare=request;
  tareMode.disabled=true;
  toggleClock.disabled=started===null;
  tareResult.textContent="Dotの応答待ち · まだ注がないでください";
  showWeight();
  request.timeout=setTimeout(()=>{
    if (pendingTare!==request) return;
    offset=null;
    failTare(request.ack?"0 gを確認できません。":"Dotの応答がありません。");
  },3500);
  try {
    const send=downlink.writeValueWithoutResponse ?? downlink.writeValue;
    await send.call(downlink,tareCommand());
  } catch {
    if (pendingTare===request && !request.ack) failTare("本体への送信に失敗しました。");
  }
}
function receiveTare(success) {
  if (!pendingTare || pendingTare.ack) return;
  if (!success) return failTare("DotがTare失敗を返しました。");
  deviceBase=Math.max(0,pendingTare.base);
  deviceTared=true;
  pendingTare.ack=true;
  offset=null;
  gross=null;
  tareResult.textContent="本体の0 gを確認中";
  showWeight();
}
let held = null;
const stopOnLift = document.querySelector("#stopOnLift");
let recent = [], falling = null;
function resetLift() {
  recent = [];
  falling = null;
}
stopOnLift.onchange = resetLift;
function recordPoint(p) {
  const last=recent.at(-1);
  if (!stopOnLift.checked || offset===null || (last && p.ms-last.ms>500)) resetLift();
  if (stopOnLift.checked && offset!==null) {
    recent=recent.filter(q=>p.ms-q.ms<=2200);
    if (falling && falling.before.weight-p.weight<50) falling=null;
    if (!falling && p.ms>=10000) {
      // 取り外し前の揺れを考慮し1.5秒＋安定判定用0.7秒を保持。判定値は試験用。
      const before=recent.findLast(q=>p.ms-q.ms<=1500 && q.weight>=50 &&
        q.weight-p.weight>=50 && recent.some(r=>q.ms-r.ms>=500 && q.ms-r.ms<=700 &&
          recent.every(t=>t.ms<r.ms || t.ms>q.ms || Math.abs(t.weight-q.weight)<=1)));
      if (before) falling={before,since:p.ms};
    }
    recent.push(p);
    if (falling && p.ms-falling.since>=400) {
      held=falling.before;
      accumulated=held.ms;
      started=null;
      clearInterval(ticker);
      curve.finishAt(held);
      paintClock();
      toggleClock.textContent="再開";
      resetClock.disabled=false;
      setWaiting(false,"重量の急減で自動停止しました。取り外し前の値を保持中です。");
      showWeight();
      resetLift();
      return;
    }
  }
  curve.add(p);
}
function releaseResult() {
  resetLift();
  if (!held) return;
  held=null;
  flow(0,null);
  displayFlow(null);
  showWeight();
}
let expiry;
const autoPour = document.querySelector("#autoPour");
const pourHint = document.querySelector("#pourHint");
let armed = false;
let firstRise = null;
let rising = [];
function setWaiting(wait, message) {
  armed = wait;
  firstRise = null;
  autoPour.textContent = wait ? "自動開始を取り消す" : "Tareして注湯を待つ";
  pourHint.textContent = message;
  autoPour.disabled = !!pendingTare || gross == null || started !== null || accumulated > 0;
}
autoPour.onclick = () => {
  if (armed) return setWaiting(false, "待機を解除しました。Tareは維持します。");
  if (gross == null || started !== null || accumulated > 0) return;
  prepareSound();
  performTare(true);
};
function detectPour(now, point) {
  if (!armed) return;
  if (gross - offset < 5) { firstRise = null; return; }
  if (firstRise === null) {
    firstRise = now;
    rising = [];
  }
  if (now - firstRise >= 150) {
    startClock(firstRise);
    for (const sample of rising) curve.add(sample);
    rising = [];
  } else rising.push({...point, ms:now-firstRise});
}

function showWeight(empty = "—") {
  if (armed && gross == null) setWaiting(false, "受信値を確認できないため待機を解除しました。");
  autoPour.disabled = gross == null || started !== null || accumulated > 0;
  if (pendingTare) {
    tare.disabled=untare.disabled=autoPour.disabled=true;
    weightDisplay.textContent="—";
    precisionReading(null,null);
    updateTarget(null,null);
    return;
  }
  updateTarget(gross, offset, held?.weight,deviceBase);
  precisionReading(gross, deviceTared && !deviceBase && !offset ? null : offset);
  if (held) {
    tare.disabled=untare.disabled=autoPour.disabled=true;
    document.querySelector("#weightLabel").textContent="自動停止時の重量";
    weightDisplay.textContent=held.weight.toFixed(1)+" g";
    displayFlow(held);
    return;
  }
  tare.disabled = gross === null;
  untare.disabled = offset === null || (deviceTared && offset===0);
  document.querySelector("#weightLabel").textContent = deviceTared ? "Tare後の重量" : offset === null ? "総重量" : "Tare後の重量";
  weightDisplay.textContent = gross === null ? empty : ((gross - (offset ?? 0)) / 10).toFixed(1) + " g";
  document.querySelector("#tareStatus").textContent = !deviceTared && gross < -43 ? "負の重量です。空のDotで本体Tareを実行してください。" : deviceTared ? "本体Tare済み · 正味上限の目安 "+(Math.max(0,MAX_TENTHS-deviceBase-(offset??0))/10).toFixed(1)+" g" : offset === null ? "容器込みで" + MAX_TENTHS / 10 + " gまで" :
    "アプリTare " + (offset / 10).toFixed(1) + " g · 正味上限 " + ((MAX_TENTHS - offset) / 10).toFixed(1) + " g";
}
let lastValid = -Infinity;
let holdTimer;
function endHold() {
  clearTimeout(holdTimer);
  holdTimer = undefined;
}
function rejectWeight(message="判定範囲外") {
  failTare(message);
  resetLift();
  curve.live(null);
  curve.breakLine();
  endHold();
  lastValid = -Infinity;
  flow(0, null);
  displayFlow(null);
  showWeight(message);
}
function clearReading() {
  document.querySelector("#dotReading").textContent="本体データ待ち";
  resetLift();
  curve.live(null);
  curve.breakLine();
  endHold();
  lastValid = -Infinity;
  clearTimeout(expiry);
  gross = null;
  failTare('受信が途切れました。');
  displayFlow(null);
  flow(0, null);
  showWeight();
}
tare.onclick = () => performTare(false);
untare.onclick = () => {
  if (armed) setWaiting(false, "待機を解除しました。");
  resetLift();
  curve.live(null);
  curve.breakLine();
  offset = deviceTared?0:null;
  tareResult.textContent="アプリTareを解除しました。";
  showWeight();
};

const curveTime = document.querySelector("#curveTime");
const clock = document.querySelector("#clock");
const toggleClock = document.querySelector("#toggleClock");
const resetClock = document.querySelector("#resetClock");
let accumulated = 0;
let started = null;
let ticker;
function paintClock() {
  const elapsed = accumulated + (started === null ? 0 : performance.now() - started);
  curve.tick(elapsed);
  const ticks = Math.floor(elapsed / 100);
  const two = value => String(value).padStart(2, "0");
  curveTime.textContent = clock.textContent = two(Math.floor(ticks / 600)) + ":" + two(Math.floor(ticks / 10) % 60) + "." + ticks % 10;
}
function startClock(time) {
    releaseResult();
    started = time;
    curve.start();
    setWaiting(false, "計測中 · 注湯を止めてもタイマーは続きます。");
    paintClock();
    ticker = setInterval(paintClock, 100);
    toggleClock.textContent = "一時停止";
    resetClock.disabled = true;
}
toggleClock.onclick = () => {
  if (started === null) {
    prepareSound();
    startClock(performance.now());
  } else {
    accumulated += performance.now() - started;
    started = null;
    curve.pause(accumulated);
    setWaiting(false, "一時停止中 · 次の抽出はリセットしてください。");
    clearInterval(ticker);
    paintClock();
    toggleClock.textContent = "再開";
    resetClock.disabled = false;
  }
};
resetClock.onclick = () => {
  releaseResult();
  accumulated = 0;
  resetAlert();
  curve.reset();
  setWaiting(false, "器具と粉を載せてから、注湯待ちにできます。");
  paintClock();
  toggleClock.textContent = "開始";
  resetClock.disabled = true;
};

const elements = {
  connectButton: document.querySelector("#connectButton"),
  disconnectButton: document.querySelector("#disconnectButton"),
  connectionBadge: document.querySelector("#connectionBadge"),
  deviceName: document.querySelector("#deviceName"),
  bluetoothSupport: document.querySelector("#bluetoothSupport"),
  statusMessage: document.querySelector("#statusMessage"),
  packetCount: document.querySelector("#packetCount"),
  latestHex: document.querySelector("#latestHex"),
  latestTime: document.querySelector("#latestTime"),
  latestLength: document.querySelector("#latestLength"),
  latestDecimal: document.querySelector("#latestDecimal"),
  knownWeight: document.querySelector("#knownWeight"),
  measurementNote: document.querySelector("#measurementNote"),
  armLabelButton: document.querySelector("#armLabelButton"),
  cancelLabelButton: document.querySelector("#cancelLabelButton"),
  labelStatus: document.querySelector("#labelStatus"),
  exportButton: document.querySelector("#exportButton"),
  clearButton: document.querySelector("#clearButton"),
  logBody: document.querySelector("#logBody"),
};

let bluetoothDevice = null;
let notifyCharacteristic = null;
let captureStartedAt = null;
let pendingLabel = null;
let logs = [];
const sheetStatus = document.querySelector("#sheetStatus");
const sheetExport = document.querySelector("#sheetExport");
sheetExport.addEventListener("click", exportCsv);
const conditions = [
  ["ZERO1", "無負荷・開始"], ["A", "1円 × 1"], ["B", "10円 × 1"],
  ["C", "100円 × 1"], ["D", "10円 × 2"], ["E", "10円 × 5"],
  ["F", "10円 × 6"], ["G", "10円 × 10"], ["H", "500円 × 3"],
  ["I", "マグカップ"], ["ZERO2", "無負荷・終了"],
];
const highConditions = [
  ["J", "約200 g"], ["K", "約300 g"], ["L", "約500 g"],
  ["M", "約700 g"], ["N", "約1,000 g"], ["O", "約1,100 g"],
];
const sheetChoice = document.querySelector("#sheetChoice");
sheetChoice.onchange = refreshSheet;
let online = false;
const measurements = [...highConditions, ...conditions].map(([note, name], index) => {
  const group = index < highConditions.length ? "high" : "standard";
  const tr = document.querySelector("#measureRows").insertRow();
  const title = tr.insertCell();
  const code = document.createElement("small");
  code.textContent = note;
  title.append(code, name);
  const input = document.createElement("input");
  Object.assign(input, { type: "number", inputMode: "decimal", min: "0", max: "1200", step: "0.1", required: true });
  input.setAttribute("aria-label", name + "の実測値（g）");
  if (note.startsWith("ZERO")) {
    input.value = "0.0";
    input.readOnly = true;
  }
  tr.insertCell().append(input);
  const button = document.createElement("button");
  button.className = "button button-primary";
  tr.insertCell().append(button);
  if (group === "high") input.min = "0.1";
  const row = { tr, input, button, note, name, group, count: 0 };
  button.onclick = () => {
    if (pendingLabel?.row === row) {
      clearPendingLabel("測定を中断しました。");
      return;
    }
    if (!online || pendingLabel || !input.reportValidity()) return;
    pendingLabel = { row, note, weight: input.valueAsNumber, next: row.next ?? 0 };
    refreshSheet();
  };
  return row;
});

function refreshSheet() {
  const active = pendingLabel?.row;
  sheetChoice.disabled = Boolean(active);
  document.querySelector("#highHint").hidden = sheetChoice.value !== "high";
  for (const row of measurements) {
    row.tr.hidden = row.group !== sheetChoice.value;
    const done = row.count === 3;
    row.tr.classList.toggle("done", done);
    row.input.disabled = row.count > 0 || active === row;
    row.button.disabled = !online || done || Boolean(pendingLabel && active !== row);
    if (active === row) row.button.textContent = "中止 " + row.count + "/3";
    else if (done) row.button.textContent = "✓ 完了";
    else row.button.textContent = row.count ? "再開 " + row.count + "/3" : "記録";
  }
  const visible = measurements.filter(row => !row.tr.hidden);
  document.querySelector("#completed").textContent = visible.filter(r => r.count === 3).length + " / " + visible.length + " 完了";
  elements.armLabelButton.disabled = Boolean(active);
  if (active) sheetStatus.textContent = active.name + " 記録中 " + active.count + "/3（約1秒間隔）";
  else if (!online) sheetStatus.textContent = "接続後に記録できます。";
  else sheetStatus.textContent = pendingLabel ? "手動記録の通知待ち" : "記録できます";
}
refreshSheet();

const hasWebBluetooth = "bluetooth" in navigator;
elements.bluetoothSupport.textContent = hasWebBluetooth ? "利用可能" : "利用不可";
elements.connectButton.disabled = !hasWebBluetooth;
if (!hasWebBluetooth) {
  setStatus("このブラウザではWeb Bluetoothを利用できません。Bluefyで開いてください。", true);
}

elements.connectButton.addEventListener("click", () => connect());
const retry = document.querySelector("#retry");
let waitingForData = false;
retry.onclick = () => {
  const previous = bluetoothDevice;
  disconnect();
  connect(previous);
};
function watchNotifications() {
  clearTimeout(expiry);
  expiry = setTimeout(() => {
    if (!online) return;
    clearReading();
    retry.hidden = false;
    waitingForData = true;
    elements.connectionBadge.textContent = "通知停止";
    setStatus("1.5秒以上通知が届いていません。再接続後にゼロ点を確認してください。", true);
    if (pendingLabel) clearPendingLabel("通知停止のため記録を中断しました。");
  }, 1500);
}
elements.disconnectButton.addEventListener("click", disconnect);
elements.armLabelButton.addEventListener("click", armKnownWeight);
elements.cancelLabelButton.addEventListener("click", () => clearPendingLabel());
elements.exportButton.addEventListener("click", exportCsv);
elements.clearButton.addEventListener("click", clearLogs);

const battery = document.querySelector("#battery");
const batteryTime = document.querySelector("#batteryTime");
function showBattery(level, connected=true) {
  const low=level!=null && level<=20;
  battery.textContent="Dot 電池 "+(level==null ? (connected?"受信待ち":"—") : level+"%");
  battery.style.color=low?"var(--danger)":"var(--ink)";
  document.querySelector("#batteryLow").hidden=!low;
  batteryTime.textContent=level==null ? "電池情報なし" : "電池情報の受信 "+new Date().toLocaleTimeString("ja-JP");
}

async function requestInfo(service,source) {
  try {
    const channel=await service.getCharacteristic(SECONDARY_UUID);
    if (source!==notifyCharacteristic) return;
    const send=channel.writeValueWithoutResponse ?? channel.writeValue;
    if (send) {
      try {
        await send.call(channel,readQuery(5));
        if (source===notifyCharacteristic) await send.call(channel,readQuery(6));
      } finally { if (source===notifyCharacteristic) downlink=channel; }
    }
  } catch {
    // 問い合わせ非対応時もFFF1の自発通知を待ち、抽出は継続。
  }
}

async function connect(previous) {
  if (!hasWebBluetooth) return;

  showBattery(null);
  setConnectionState("connecting");
  setStatus("デバイス選択画面で TIMEMORE_Dot を選んでください。");

  try {
    bluetoothDevice = previous ?? await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: "TIMEMORE_Dot" }],
      optionalServices: [SERVICE_UUID],
    });
    bluetoothDevice.addEventListener("gattserverdisconnected", handleDisconnected);
    elements.deviceName.textContent = bluetoothDevice.name || "名前なし";

    setStatus("GATTサーバーへ接続しています…");
    const server = await bluetoothDevice.gatt.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    notifyCharacteristic = await service.getCharacteristic(NOTIFY_UUID);
    notifyCharacteristic.addEventListener("characteristicvaluechanged", handleNotification);
    await notifyCharacteristic.startNotifications();

    captureStartedAt = performance.now();
    setConnectionState("connected");
    setStatus("FFF1の通知待ちです。");
    watchNotifications();
    void requestInfo(service,notifyCharacteristic);
  } catch (error) {
    console.error(error);
    cleanConnectionReferences();
    setConnectionState("disconnected");
    setStatus(describeBluetoothError(error), true);
  }
}

function disconnect() {
  if (notifyCharacteristic) {
    notifyCharacteristic.removeEventListener("characteristicvaluechanged", handleNotification);
  }
  if (bluetoothDevice?.gatt?.connected) bluetoothDevice.gatt.disconnect();
  handleDisconnected();
}

function handleDisconnected() {
  cleanConnectionReferences();
  setConnectionState("disconnected");
  setStatus("切断されました。再接続するには「Dotに接続」を押してください。");
}

function cleanConnectionReferences() {
  downlink=null;
  clearTareRequest();
  deviceBase=0;
  deviceTared=false;
  tareResult.textContent="再接続後は空のDotでゼロ点を確認してください。";
  showBattery(null,false);
  unit=null; timerState=null;
  updateInfo();
  notifyCharacteristic?.removeEventListener("characteristicvaluechanged", handleNotification);
  bluetoothDevice?.removeEventListener("gattserverdisconnected", handleDisconnected);
  if (bluetoothDevice?.gatt?.connected) bluetoothDevice.gatt.disconnect();
  if (pendingLabel) clearPendingLabel("切断のため記録を中断しました。");
  notifyCharacteristic = null;
  captureStartedAt = null;
}

let unit=null, timerState=null;
function updateInfo() {
  document.querySelector("#dotInfo").textContent=(unit?"単位 "+unit:"単位未確認（g前提）")+
    (timerState?" · 本体タイマー "+timerState:"");
}
function handleNotification(event) {
  const bytes=dataViewToBytes(event.target.value);
  const timestamp=performance.now();
  const events=decodeDot(bytes);
  let sample=null;
  for (const item of events) {
    if (item.kind==="tare") receiveTare(item.success);
    if (item.kind==="battery") showBattery(item.percent);
    if (item.kind==="unit") {
      unit=item.unit;
      updateInfo();
      if (unit==="oz") {
        offset=null;
        gross=null;
        firstRise=null;
        rejectWeight("oz設定");
        document.querySelector("#dotReading").textContent="本体をgに戻してください。";
      }
    }
    if (item.kind==="timer") { timerState=item.state; updateInfo(); }
    if (item.kind==="error") document.querySelector("#lastRejected").textContent=
      item.message+" #"+(logs.length+1)+" "+bytesToHex(bytes);
    if (item.kind==="weight") sample=item;
  }
  if (events.some(item=>item.kind==="error") && !sample?.overload) {
    sample=null;
    gross=null;
    firstRise=null;
    const remaining=lastValid+300-timestamp;
    if (remaining>0) {
      tare.disabled=untare.disabled=autoPour.disabled=true;
      precisionReading(null,offset,true);
      holdTimer ??= setTimeout(()=>rejectWeight("通信異常"),remaining);
    } else rejectWeight("通信異常");
  }
  if (sample) handleWeight(sample,timestamp);
  logNotification(event,bytes,timestamp,!!sample && !pendingTare && gross!==null);
}

function handleWeight(sample,timestamp) {
  const bytes=sample.frame;
  const blocked=sample.overload?"過負荷":unit==="oz"?"oz設定":null;
  const grams=blocked ? null : measuredGrams(sample,true) // 再接続時も負値から本体Tareで復帰可能;
  const speed=sample.flow==null?"—":sample.flow.toFixed(1)+" g/s";
  document.querySelector("#dotReading").textContent=blocked ?
    (sample.overload?"本体が過負荷を検出しました。":"本体をgに戻してください。") :
    "本体流速 "+speed+" · 本体時間 "+(sample.seconds??"—")+" 秒 · CRC "+sample.crc;
  gross = grams === null ? null : Math.round(grams * 10);
  if (blocked) {
    firstRise=null;
    rejectWeight(blocked);
  } else if (gross === null) {
    document.querySelector("#lastRejected").textContent = "判定不能 #" + (logs.length + 1) + " " + bytesToHex(bytes);
    firstRise = null;
    // 最後の有効値から最大300msだけ表示を維持。無効通知では期限を延長しない。
    const remaining = lastValid + 300 - timestamp;
    if (remaining > 0) {
      tare.disabled = untare.disabled = autoPour.disabled = true;
      precisionReading(null, offset, true);
      holdTimer ??= setTimeout(rejectWeight, remaining);
    } else rejectWeight();
  } else {
    endHold();
    lastValid = timestamp;
    confirmZero();
    if (pendingTare) { watchNotifications(); return; }
    showWeight();
    const rate = flow(timestamp, grams);
    const point = {dot:sample.flow, weight:(gross - (offset ?? 0))/10, rate:rate == null ? null : Math.max(0,rate)};
    // 0 g/s is a valid device reading. Keep both original values for comparisons.
    point.main = point.dot ?? point.rate;
    point.source = point.dot != null ? "Dot 本体" : point.rate != null ? "アプリ予備" : "";
    curve.live(point);
    detectPour(timestamp, point);
    if (started !== null && offset !== null) checkAlert(gross-offset);
    if (started !== null) recordPoint({...point, ms:accumulated + timestamp - started});
    if (!held) displayFlow(point);
  }
  if (online && waitingForData) {
    waitingForData = false;
    retry.hidden = true;
    elements.connectionBadge.textContent = "接続中";
    setStatus("FFF1の通知を受信中です。");
  }
  watchNotifications();
}

function logNotification(event,bytes,timestamp,hasWeight) {
  const now = new Date();

  const label = !hasWeight || (pendingLabel?.row && timestamp < pendingLabel.next) ? null : pendingLabel;
  const entry = {
    sequence: logs.length + 1,
    receivedAtIso: now.toISOString(),
    elapsedMs: captureStartedAt == null ? 0 : Math.round(performance.now() - captureStartedAt),
    deviceName: bluetoothDevice?.name || "",
    characteristicUuid: event.target.uuid || NOTIFY_UUID,
    byteLength: bytes.length,
    hex: bytesToHex(bytes),
    decimalBytes: bytesToDecimal(bytes),
    knownWeightG: label?.weight ?? null,
    note: label?.note ?? "",
  };

  logs.push(entry);
  capture.receive(timestamp, entry.hex);
  renderLatest(entry, now);
  appendLogRow(entry);
  updateLogControls();
  if (label?.row) {
    label.next = timestamp + 1000;
    label.row.next = label.next;
    label.row.count++;
    if (label.row.count === 3) pendingLabel = null;
    refreshSheet();
    return;
  }
  if (label) clearPendingLabel(`記録 #${entry.sequence} に ${label.weight.toFixed(1)} g を紐づけました。`);
}

function renderLatest(entry, receivedAt) {
  elements.latestHex.textContent = entry.hex || "空の通知";
  elements.latestDecimal.textContent = entry.decimalBytes || "空の通知";
  elements.latestTime.textContent = receivedAt.toTimeString().slice(0, 8) + "." + String(receivedAt.getMilliseconds()).padStart(3, "0");
  elements.latestLength.textContent = `${entry.byteLength} bytes`;
  elements.packetCount.textContent = `${logs.length} packets`;
}

function appendLogRow(entry) {
  document.querySelector("#emptyRow")?.remove();
  const row = document.createElement("tr");
  const cells = [
    entry.sequence,
    formatElapsed(entry.elapsedMs),
    entry.hex,
    entry.knownWeightG == null ? "—" : `${entry.knownWeightG.toFixed(1)} g`,
    entry.note || "—",
  ];
  cells.forEach((value, index) => {
    const cell = document.createElement("td");
    if (index === 2) {
      const code = document.createElement("code");
      code.textContent = value;
      cell.append(code);
    } else {
      cell.textContent = value;
    }
    if (index === 3 && entry.knownWeightG != null) cell.className = "measured-tag";
    row.append(cell);
  });
  elements.logBody.prepend(row);
  if (elements.logBody.rows.length > 100) elements.logBody.deleteRow(-1);
}

function armKnownWeight() {
  const weight = elements.knownWeight.valueAsNumber;
  if (!Number.isFinite(weight) || !elements.knownWeight.validity.valid) {
    elements.labelStatus.textContent = "0.0〜1200.0 gの既知重量を入力してください。";
    elements.labelStatus.classList.add("error");
    elements.knownWeight.focus();
    return;
  }

  pendingLabel = { weight, note: elements.measurementNote.value.trim() };
  refreshSheet();
  elements.labelStatus.textContent = `次の通知に ${weight.toFixed(1)} g を記録します。`;
  elements.labelStatus.classList.remove("error", "muted");
  elements.cancelLabelButton.disabled = false;
  elements.armLabelButton.textContent = "予約を更新";
}

function clearPendingLabel(message = "ラベルの予約を解除しました。") {
  pendingLabel = null;
  refreshSheet();
  elements.labelStatus.textContent = message;
  elements.labelStatus.classList.remove("error");
  elements.labelStatus.classList.add("muted");
  elements.cancelLabelButton.disabled = true;
  elements.armLabelButton.textContent = "次の通知に記録";
}

const panel = document.querySelector("#csvPanel");
const scope = document.querySelector("#csvScope");
const csvText = document.querySelector("#csvText");
const message = document.querySelector("#csvMessage");
const share = document.querySelector("#shareCsv");
const anchor = document.querySelector("#downloadCsv");
const hint = message.textContent;
let snapshot = [];
let file;

function exportCsv() {
  if (!logs.length) return;
  snapshot = logs.slice();
  scope.value = "all";
  panel.showModal();
  prepareCsv();
}

function releaseCsv() {
  if (anchor.hasAttribute("href")) URL.revokeObjectURL(anchor.href);
  anchor.removeAttribute("href");
  file = null;
  csvText.value = "";
}

panel.onclose = () => {
  snapshot = [];
  releaseCsv();
};
scope.onchange = prepareCsv;

function prepareCsv() {
  releaseCsv();
  const rows = scope.value === "all" ? snapshot : snapshot.filter(entry => entry.knownWeightG != null);
  document.querySelector("#csvCount").textContent = "出力時点の " + rows.length + " 件";
  message.textContent = rows.length ? hint : "既知重量付きの記録がありません。";
  share.hidden = true;
  anchor.hidden = !rows.length;
  document.querySelector("#copyCsv").disabled = !rows.length;
  if (!rows.length) return;
  const csv = logsToCsv(rows);
  csvText.value = csv;
  const stamp = new Date().toISOString().replaceAll(":", "-").replace(/\.\d{3}Z$/, "Z");
  anchor.download = `timemore-dot-ble-${scope.value}-${stamp}.csv`;
  try {
    file = new File([csv], anchor.download, { type: "text/csv" });
    share.hidden = !(navigator.share && navigator.canShare?.({files: [file]}));
    anchor.href = URL.createObjectURL(file);
  } catch {
    anchor.hidden = true;
    message.textContent = "下のCSV本文をコピーして保存してください。";
  }
}

share.onclick = async () => {
  try {
    await navigator.share({ files: [file] });
    message.textContent = "保存先でファイルをご確認ください。";
  } catch {
    message.textContent = "共有が完了しませんでした。CSVをコピーできます。";
  }
};
document.querySelector("#copyCsv").onclick = async () => {
  try {
    await navigator.clipboard.writeText(csvText.value);
    message.textContent = "コピーしました。メモやチャットに貼り付けてください。";
  } catch {
    csvText.focus();
    csvText.select();
    message.textContent = "本文を長押しし「すべてを選択」→「コピー」を選んでください。";
  }
};

function clearLogs() {
  if (!window.confirm(`${logs.length}件の通信ログをこの画面から消去しますか？ CSV出力前のログは復元できません。`)) return;
  logs = [];
  clearReading();
  for (const row of measurements) {
    row.count = 0;
    row.next = 0;
    if (!row.input.readOnly) row.input.value = "";
  }
  clearPendingLabel();
  elements.logBody.replaceChildren();
  const row = document.createElement("tr");
  row.id = "emptyRow";
  const cell = document.createElement("td");
  cell.colSpan = 5;
  cell.className = "empty-state";
  cell.textContent = "通知データはまだありません。";
  row.append(cell);
  elements.logBody.append(row);
  elements.latestHex.textContent = "通知待ち";
  elements.latestDecimal.textContent = "—";
  elements.latestTime.textContent = "—";
  elements.latestLength.textContent = "—";
  elements.packetCount.textContent = "0 packets";
  captureStartedAt = bluetoothDevice?.gatt?.connected ? performance.now() : null;
  updateLogControls();
}

function updateLogControls() {
  const hasLogs = logs.length > 0;
  elements.exportButton.disabled = !hasLogs;
  sheetExport.disabled = !hasLogs;
  elements.clearButton.disabled = !hasLogs;
}

function setConnectionState(state) {
  retry.hidden = true;
  waitingForData = state === "connected";
  if (state !== "connected") {
    offset = null;
    clearReading();
  }
  const connected = state === "connected";
  online = connected;
  capture.connection(connected);
  refreshSheet();
  elements.connectButton.disabled = !hasWebBluetooth || state === "connecting" || connected;
  elements.disconnectButton.disabled = !connected;
  elements.connectionBadge.className = `badge badge-${state === "connected" ? "online" : state === "connecting" ? "connecting" : "offline"}`;
  elements.connectionBadge.textContent = connected ? "接続中" : state === "connecting" ? "接続処理中" : "未接続";
}

function setStatus(message, isError = false) {
  elements.statusMessage.textContent = message;
  elements.statusMessage.classList.toggle("error", isError);
}

function describeBluetoothError(error) {
  if (error?.name === "NotFoundError") return "デバイスが選択されなかったか、近くに見つかりませんでした。";
  if (error?.name === "SecurityError") return "Bluetoothの利用が許可されていません。HTTPSで開き、ブラウザ権限を確認してください。";
  if (error?.name === "NetworkError") return "GATT接続に失敗しました。公式アプリ等の接続を切り、Dotを再起動して再試行してください。";
  return `接続に失敗しました: ${error?.message || "不明なエラー"}`;
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(console.error));
}
