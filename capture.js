const key = "dot-ble-diagnostics:last-run";
const begin = document.querySelector("#beginRun");
const end = document.querySelector("#endRun");
const copy = document.querySelector("#copyRun");
const forget = document.querySelector("#forgetRun");
const status = document.querySelector("#runStatus");
const feedback = document.querySelector("#copyStatus");
const text = document.querySelector("#runText");
const pageSize = 180;
let rows = [];
let start = null;
let connected = false;
let saved = false;
let page = 0;

function render() {
  const running = start !== null;
  begin.disabled = !connected || running;
  end.disabled = !running;
  copy.disabled = running || !rows.length;
  forget.hidden = copy.disabled;
  const pages = Math.ceil(rows.length / pageSize);
  copy.textContent = pages > 1 ? "解析用コピー " + (page + 1) + "/" + pages : "解析用コピー";
  if (!rows.length) {
    status.textContent = running ? "計測中・通知待ち" : connected ? "計測できます" : "Dotに接続してください";
    return;
  }
  const duration = (rows.at(-1)[0] / 1000).toFixed(1);
  status.textContent = [running ? "計測中" : "計測記録", duration + "秒", rows.length + "件",
    saved ? (running ? "自動保存中" : "端末内に保存済み") : "保存不可・閉じる前にコピー"].join(" · ");
}

function save() {
  if (!rows.length) return;
  try {
    localStorage.setItem(key, JSON.stringify(rows));
    saved = true;
  } catch {
    saved = false;
  }
}

function resetOutput() {
  text.hidden = true;
  text.value = "";
  feedback.textContent = "";
  page = 0;
}

begin.onclick = () => {
  if (rows.length && !confirm("前回の計測記録を新しい計測で置き換えますか？")) return;
  rows = [];
  resetOutput();
  start = performance.now();
  render();
};

function finish() {
  if (start === null) return;
  start = null;
  save();
  render();
  if (!rows.length) feedback.textContent = "通知がありませんでした。";
}
end.onclick = finish;
forget.onclick = () => {
  if (!confirm("注湯の計測記録を端末から削除しますか？")) return;
  try {
    localStorage.removeItem(key);
  } catch {
    feedback.textContent = "端末内の削除を確認できません。";
    return;
  }
  rows = [];
  resetOutput();
  render();
};

copy.onclick = async () => {
  const part = page + 1;
  const pages = Math.ceil(rows.length / pageSize);
  const chunk = rows.slice(page * pageSize, part * pageSize);
  text.value = ["TIMEMORE_Dot FFF1 " + part + "/" + pages + " elapsed_ms,hex",
    ...chunk.map(row => row.join(","))].join("\n");
  text.hidden = false;
  try {
    await navigator.clipboard.writeText(text.value);
    feedback.textContent = part + "/" + pages + " をコピーしました。チャットに貼り付けてください。";
  } catch {
    text.focus();
    text.select();
    feedback.textContent = part + "/" + pages + " の本文を長押しして全選択・コピーしてください。";
  }
  page = part % pages;
  render();
};

try {
  const previous = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(previous) && previous.every(row => Array.isArray(row) && Number.isFinite(row[0]) && typeof row[1] === "string")) {
    rows = previous;
    saved = true;
  }
} catch {
  feedback.textContent = "前回の記録を読み込めませんでした。";
}
render();
window.addEventListener("pagehide", finish);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && start !== null) save();
});

export const capture = {
  connection(value) {
    connected = value;
    if (!connected) finish();
    render();
  },
  receive(timestamp, hex) {
    if (start === null) return;
    rows.push([Math.round(timestamp - start), hex.replaceAll(" ", "")]);
    if (rows.length === 1 || rows.length % 10 === 0) save();
    render();
  },
};
