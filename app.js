import {mountYield} from "./yield.js?v=32";
import { updateGuide, initRecipes, updateTarget, prepareSound, resetAlert, checkAlert } from "./target.js?v=32";
import { curve } from "./curve.js?v=32";
import {
  SERVICE_UUID,
  NOTIFY_UUID, SECONDARY_UUID, tareCommand, readQuery, decodeDot,
  dataViewToBytes,
  bytesToHex,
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
  rateSource.classList.toggle("backup", point?.source==="アプリ算出値");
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
  if (wait) beginCountdown();
}
async function performTare(wait) {
  if (gross==null || held || pendingTare) return;
  if (armed) setWaiting(false,"待機を解除しました。");
  yieldPanel.reset();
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
    if (wait) beginCountdown();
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
const countdownEnabled = document.querySelector("#countdownEnabled");
let countdown = null;
try { countdownEnabled.checked = localStorage.getItem("dot:countdown") !== "off"; } catch {}
countdownEnabled.onchange = () => {
  try { localStorage.setItem("dot:countdown", countdownEnabled.checked ? "on" : "off"); } catch {}
};
function beginCountdown() {
  if (!countdownEnabled.checked) return setWaiting(true,readyMessage);
  const deadline = performance.now() + 3000;
  countdownEnabled.disabled = toggleClock.disabled = tareMode.disabled = true;
  pourHint.textContent = "準備中 · まだ注がないでください。";
  function tick() {
    const remaining = deadline - performance.now();
    if (remaining <= 0) {
      setWaiting(gross !== null, gross === null ? "受信を確認してやり直してください。" : readyMessage);
      return;
    }
    const seconds = Math.ceil(remaining / 1000);
    clock.textContent = String(seconds);
    autoPour.textContent = "あと " + seconds + " 秒 · 取り消す";
    countdown = setTimeout(tick, Math.max(1, Math.ceil(remaining-(seconds-1)*1000)));
  }
  tick();
  showWeight();
}
function setWaiting(wait, message) {
  if (countdown !== null) {
    clearTimeout(countdown);
    countdown = null;
    countdownEnabled.disabled = toggleClock.disabled = tareMode.disabled = false;
    paintClock();
    tare.disabled = gross === null;
    untare.disabled = offset === null || (deviceTared && offset===0);
  }
  if (wait) {
    resetAlert();
    checkAlert(0,0);
  }
  armed = wait;
  firstRise = null;
  autoPour.textContent = wait ? "自動開始を取り消す" : "Tareして注湯を待つ";
  pourHint.textContent = message;
  autoPour.disabled = !!pendingTare || gross == null || started !== null || accumulated > 0;
}
autoPour.onclick = () => {
  if (armed || countdown !== null) return setWaiting(false, "待機を解除しました。Tareは維持します。");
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
  if ((armed || countdown !== null) && gross == null) setWaiting(false, "受信値を確認できないため待機を解除しました。");
  autoPour.disabled = gross == null || started !== null || accumulated > 0;
  if (pendingTare) {
    tare.disabled=untare.disabled=autoPour.disabled=true;
    weightDisplay.textContent="—";
    updateTarget(null,null);
    return;
  }
  updateTarget(gross, offset, held?.weight,deviceBase);
  if (held) {
    tare.disabled=untare.disabled=autoPour.disabled=true;
    document.querySelector("#weightLabel").textContent="自動停止時の総注湯量";
    weightDisplay.textContent=held.weight.toFixed(1)+" g";
    displayFlow(held);
    return;
  }
  tare.disabled = countdown !== null || gross === null;
  untare.disabled = countdown !== null || offset === null || (deviceTared && offset===0);
  document.querySelector("#weightLabel").textContent = deviceTared ? "正味重量（Tare後）" : offset === null ? "総重量" : "正味重量（Tare後）";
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
  yieldPanel.interrupt();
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
  updateGuide(elapsed);
  if (started !== null && offset !== null && gross !== null && !pendingTare)
    checkAlert(gross-offset,elapsed);
  const ticks = Math.floor(elapsed / 100);
  const two = value => String(value).padStart(2, "0");
  curveTime.textContent = clock.textContent = two(Math.floor(ticks / 600)) + ":" + two(Math.floor(ticks / 10) % 60) + "." + ticks % 10;
}
function startClock(time) {
    yieldPanel.reset();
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
};

let bluetoothDevice = null;
let notifyCharacteristic = null;
let online = false;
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
  }, 1500);
}
elements.disconnectButton.addEventListener("click", disconnect);
const battery = document.querySelector("#battery");
const batteryTime = document.querySelector("#batteryTime");
function showBattery(level, connected=true) {
  const low=level!=null && level<=20;
  battery.textContent="電池残量 "+(level==null ? (connected?"受信待ち":"—") : level+"%");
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
  notifyCharacteristic = null;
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
      item.message+" "+bytesToHex(bytes);
    if (item.kind==="weight") sample=item;
  }
  if (events.some(item=>item.kind==="error") && !sample?.overload) {
    sample=null;
    gross=null;
    firstRise=null;
    const remaining=lastValid+300-timestamp;
    if (remaining>0) {
      tare.disabled=untare.disabled=autoPour.disabled=true;
      holdTimer ??= setTimeout(()=>rejectWeight("通信異常"),remaining);
    } else rejectWeight("通信異常");
  }
  if (sample) handleWeight(sample,timestamp);
  if (sample || gross===null) yieldPanel.update(gross,timestamp);
}

function handleWeight(sample,timestamp) {
  const bytes=sample.frame;
  const blocked=sample.overload?"過負荷":unit==="oz"?"oz設定":null;
  const grams=blocked ? null : measuredGrams(sample,true) // 再接続時も負値から本体Tareで復帰可能;
  const speed=sample.flow==null?"—":sample.flow.toFixed(1)+" g/s";
  document.querySelector("#dotReading").textContent=blocked ?
    (sample.overload?"本体が過負荷を検出しました。":"本体をgに戻してください。") :
    "本体の注湯流量 "+speed+" · 本体時間 "+(sample.seconds??"—")+" 秒 · CRC "+sample.crc;
  gross = grams === null ? null : Math.round(grams * 10);
  if (blocked) {
    firstRise=null;
    rejectWeight(blocked);
  } else if (gross === null) {
    document.querySelector("#lastRejected").textContent = "判定不能 " + bytesToHex(bytes);
    firstRise = null;
    // 最後の有効値から最大300msだけ表示を維持。無効通知では期限を延長しない。
    const remaining = lastValid + 300 - timestamp;
    if (remaining > 0) {
      tare.disabled = untare.disabled = autoPour.disabled = true;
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
    point.source = point.dot != null ? "Dot 本体" : point.rate != null ? "アプリ算出値" : "";
    curve.live(point);
    detectPour(timestamp, point);
    if (started !== null && offset !== null) checkAlert(gross-offset,accumulated + timestamp - started);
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

function setConnectionState(state) {
  retry.hidden = true;
  waitingForData = state === "connected";
  if (state !== "connected") {
    offset = null;
    clearReading();
  }
  const connected = state === "connected";
  online = connected;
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

initRecipes(() => !pendingTare && countdown === null && !armed && started === null && !accumulated && !held);

const yieldPanel=mountYield(()=>started===null && !armed && countdown===null && !pendingTare);
