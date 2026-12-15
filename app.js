import {
  SERVICE_UUID,
  NOTIFY_UUID,
  dataViewToBytes,
  bytesToHex,
  bytesToDecimal,
  logsToCsv,
  formatElapsed,
} from "./ble-utils.js";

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

const hasWebBluetooth = "bluetooth" in navigator;
elements.bluetoothSupport.textContent = hasWebBluetooth ? "利用可能" : "利用不可";
elements.connectButton.disabled = !hasWebBluetooth;
if (!hasWebBluetooth) {
  setStatus("このブラウザではWeb Bluetoothを利用できません。Bluefyで開いてください。", true);
}

elements.connectButton.addEventListener("click", connect);
elements.disconnectButton.addEventListener("click", disconnect);
elements.armLabelButton.addEventListener("click", armKnownWeight);
elements.cancelLabelButton.addEventListener("click", clearPendingLabel);
elements.exportButton.addEventListener("click", exportCsv);
elements.clearButton.addEventListener("click", clearLogs);

async function connect() {
  if (!hasWebBluetooth) return;

  setConnectionState("connecting");
  setStatus("デバイス選択画面で TIMEMORE_Dot を選んでください。");

  try {
    bluetoothDevice = await navigator.bluetooth.requestDevice({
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
    setStatus("FFF1の通知を受信中です。スケールに物を載せてください。");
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
  notifyCharacteristic = null;
  captureStartedAt = null;
}

function handleNotification(event) {
  const dataView = event.target.value;
  const bytes = dataViewToBytes(dataView);
  const now = new Date();
  const label = pendingLabel;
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
  renderLatest(entry, now);
  appendLogRow(entry);
  updateLogControls();
  if (label) clearPendingLabel(`記録 #${entry.sequence} に ${label.weight.toFixed(1)} g を紐づけました。`);
}

function renderLatest(entry, receivedAt) {
  elements.latestHex.textContent = entry.hex || "空の通知";
  elements.latestDecimal.textContent = entry.decimalBytes || "空の通知";
  elements.latestTime.textContent = receivedAt.toLocaleTimeString("ja-JP", { hour12: false, fractionalSecondDigits: 3 });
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
  elements.labelStatus.textContent = `次の通知に ${weight.toFixed(1)} g を記録します。`;
  elements.labelStatus.classList.remove("error", "muted");
  elements.cancelLabelButton.disabled = false;
  elements.armLabelButton.textContent = "予約を更新";
}

function clearPendingLabel(message = "ラベルの予約を解除しました。") {
  pendingLabel = null;
  elements.labelStatus.textContent = message;
  elements.labelStatus.classList.remove("error");
  elements.labelStatus.classList.add("muted");
  elements.cancelLabelButton.disabled = true;
  elements.armLabelButton.textContent = "次の通知に記録";
}

function exportCsv() {
  if (logs.length === 0) return;
  const blob = new Blob([logsToCsv(logs)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const stamp = new Date().toISOString().replaceAll(":", "-").replace(/\.\d{3}Z$/, "Z");
  anchor.href = url;
  anchor.download = `timemore-dot-ble-${stamp}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function clearLogs() {
  if (!window.confirm(`${logs.length}件の通信ログをこの画面から消去しますか？ CSV出力前のログは復元できません。`)) return;
  logs = [];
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
  elements.clearButton.disabled = !hasLogs;
}

function setConnectionState(state) {
  const connected = state === "connected";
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
