const get = id => document.getElementById(id + "PV");
const selector = get("condition");
const key = "dot:precision:1";
const targets = [1, 10, 15, 20, 50, 100, 200];
const names = [..."PQRSTUV"];
const records = {};
let latest = null;
let baseline = null;
let received = 0;
let controls = [];

try {
  Object.assign(records, JSON.parse(localStorage.getItem(key)));
} catch {
  get("storage").textContent = "保存記録を読み込めません。";
}

function update() {
  let total = 0;
  names.forEach((name, i) => {
    const count = [1,2,3].filter(n => records[name+n]?.dot != null).length;
    total += count;
    selector.options[i].textContent = name + "　約" + targets[i] + " g　" + count + "/3";
  });
  get("progress").textContent = total + " / 21 完了";
  get("copy").disabled = !total;
  get("next").disabled = selector.selectedIndex === names.length - 1;
}

function save() {
  get("csv").hidden = true;
  get("feedback").textContent = "";
  try {
    localStorage.setItem(key, JSON.stringify(records));
    get("storage").textContent = "このブラウザに保存済み";
  } catch {
    get("storage").textContent = "自動保存できません。閉じる前にCSVをコピーしてください。";
  }
  update();
}

function differences(row) {
  const ref = Number(row.ref);
  return [row.dot, Number(row.pin)].flatMap(value => [
    (value - ref).toFixed(4), ((value - ref) * 100 / ref).toFixed(2)
  ]);
}

function render() {
  const box = get("trials");
  box.replaceChildren();
  controls = [];
  for (const n of [1,2,3]) {
    const id = selector.value + n;
    const row = records[id] ??= {};
    const done = row.dot != null;
    const block = document.createElement("div");
    block.style.cssText = "border-top:1px solid #ded4ca;margin-top:12px;padding-top:10px";
    block.innerHTML = `<b>${n}回目</b>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0">
        <label>ITX-220<input required type="number" inputmode="decimal" min="0.0001" max="220" step="0.0001" placeholder="0.0000" style="font-size:16px"></label>
        <label>Pinotobo<input required type="number" inputmode="decimal" min="0.1" max="1200" step="0.1" placeholder="0.0" style="font-size:16px"></label>
      </div><p></p><button class="button button-secondary"></button>`;
    const inputs = [...block.querySelectorAll("input")];
    inputs.forEach((input, i) => {
      const field = i ? "pin" : "ref";
      input.value = row[field] ?? "";
      input.disabled = done;
      input.oninput = () => { row[field] = input.value; save(); };
    });
    const button = block.querySelector("button");
    if (done) {
      const [d,dp,p,pp] = differences(row);
      block.querySelector("p").textContent = "✓ Dot " + row.dot.toFixed(1) + " g（差 " + d + " g / " + dp + "%）　Pinotobo差 " + p + " g / " + pp + "%";
      button.textContent = "この回をやり直す";
      button.onclick = () => {
        if (!confirm(id + " の記録を消してやり直しますか？")) return;
        delete records[id];
        save();
        render();
      };
    } else {
      button.textContent = "Dotを記録";
      controls.push(button);
      button.onclick = () => {
        if (!inputs.every(input => input.reportValidity())) return;
        if (baseline == null || latest == null || latest <= baseline || performance.now() - received > 1500) return;
        row.empty = baseline / 10;
        row.loaded = latest / 10;
        row.dot = (latest - baseline) / 10;
        baseline = null;
        save();
        render();
      };
    }
    box.append(block);
  }
  update();
  showLive();
}

const zero = get("zero");
zero.onclick = () => {
  if (latest == null || performance.now() - received > 1500) return;
  baseline = latest;
  showLive();
};

function showLive() {
  zero.disabled = latest == null;
  get("live").textContent = latest == null ? "アプリTareを解除し、Dotの受信を確認してください。" :
    baseline == null ? "Dot " + (latest / 10).toFixed(1) + " g · 空の状態を記録してください。" :
    "空 " + (baseline / 10).toFixed(1) + " g · 差 " + ((latest - baseline) / 10).toFixed(1) + " g · 載せて安定後に記録";
  for (const button of controls) button.disabled = baseline == null || latest == null || latest <= baseline;
}

export function precisionReading(gross, offset, temporary = false) {
  received = performance.now();
  latest = offset == null ? gross : null;
  if (latest == null && !temporary) baseline = null;
  showLive();
}

for (const name of names) selector.add(new Option(name, name));
selector.onchange = render;
get("next").onclick = () => { selector.selectedIndex++; render(); };
get("copy").onclick = async () => {
  const lines = ["condition,trial,itx_g,pinotobo_g,dot_g,dot_diff_g,dot_pct,pin_diff_g,pin_pct,dot_empty_g,dot_loaded_g"];
  for (const name of names) for (const n of [1,2,3]) {
    const row = records[name+n];
    if (row?.dot != null) lines.push([name,n,Number(row.ref).toFixed(4),Number(row.pin).toFixed(1),row.dot.toFixed(1),...differences(row),row.empty?.toFixed(1),row.loaded?.toFixed(1)].join(","));
  }
  const text = get("csv");
  text.value = lines.join("\n");
  try {
    await navigator.clipboard.writeText(text.value);
    get("feedback").textContent = (lines.length-1) + "件をコピーしました。";
  } catch {
    text.hidden = false;
    text.focus();
    text.select();
    get("feedback").textContent = "本文を選択してコピーしてください。";
  }
};
render();
