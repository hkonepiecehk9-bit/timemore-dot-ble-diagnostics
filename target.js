import { MAX_TENTHS } from "./ble-utils.js?v=24";

const el = id => document.getElementById(id);
const mode = el("goalMode"), dose = el("dose"), amount = el("amount");
const key = "dot:target:1";
const grams = n => (n/10).toFixed(1)+" g";
const ratio = n => "1 : "+Number(n.toFixed(2));
let goal, current=null, tare=null, base=0;

function calculate({method, beans, value}) {
  if (!["water","ratio"].includes(method) || !Number.isFinite(beans) || !Number.isFinite(value)
      || beans<0.1 || beans>MAX_TENTHS/10 || value<=0) return null;
  const d = Math.round(beans*10);
  const target = method==="water" ? Math.round(value*10) : Math.round(d*Math.round(value*100)/100);
  if (target<1 || target>MAX_TENTHS) return null;
  return {method, beans, value, d, target};
}

function configure() {
  const direct=mode.value==="water";
  el("amountTitle").textContent=direct?"目標注湯量（g）":"比率（1 : 倍率）";
  amount.min=amount.step=direct?"0.1":"0.01";
  amount.max=direct?"1094.1":"10941";
}

function preview() {
  const draft=calculate({method:mode.value,beans:dose.valueAsNumber,value:amount.valueAsNumber});
  const valid=draft && dose.validity.valid && amount.validity.valid;
  el("goalPreview").textContent=valid ?
    "目標 "+grams(draft.target)+"　"+ratio(draft.target/draft.d) :
    "豆量と倍率または注湯量を確認してください。目標は0.1〜1094.1 gです。";
  el("goalForm").querySelector("button").disabled=!valid;
  return valid ? draft : null;
}

function render() {
  const {target,d}=goal;
  const meter=el("pourProgress"), rest=el("remaining");
  const n=current==null?null:Math.max(0,current);
  const pct=n==null?0:100*n/target;
  meter.value=Math.min(100,pct);
  meter.classList.toggle("over",n>target);
  rest.classList.toggle("over",n>target);
  el("goalLabel").textContent="目標 "+grams(target);
  el("goalSummary").textContent="豆 "+grams(d)+"　"+ratio(target/d);
  el("goalPercent").textContent=n==null?"—":(Math.floor(n*1000/target)/10).toFixed(1)+"%";
  rest.textContent=n==null?(tare==null?"Tare後に表示":"重量の受信待ち"):
    n===target?"目標達成":n>target?grams(n-target)+" 超過":"残り "+grams(target-n);
  el("liveRatio").textContent=n==null?"":"現在 "+ratio(n/d);
  const warning=el("limitWarning");
  warning.hidden=tare==null || base+tare+target<=MAX_TENTHS;
  if (!warning.hidden) warning.textContent="目標が計測範囲を超えます。現在の正味上限 "+grams(Math.max(0,MAX_TENTHS-base-tare));
}

export function updateTarget(gross,offset,heldWeight,deviceBase=0) {
  const next=heldWeight!=null?Math.round(heldWeight*10):gross==null||offset==null?null:gross-offset;
  if (next===current && offset===tare && deviceBase===base) return;
  base=deviceBase;
  current=next;
  tare=offset;
  render();
}

try {
  goal=calculate(JSON.parse(localStorage.getItem(key)) ?? {});
} catch { /* 保存領域を使えない場合も初期設定で起動 */ }
goal ??= calculate({method:"water",beans:15,value:230});
function loadForm() {
  mode.value=goal.method;
  dose.value=goal.beans;
  amount.value=goal.value;
  configure();
  preview();
}
el("targetEditor").ontoggle=()=>{ if (!el("targetEditor").open) loadForm(); };
mode.onchange=()=>{
  const d=dose.valueAsNumber, a=amount.valueAsNumber;
  configure();
  if (d>0 && a>0) amount.value=mode.value==="ratio"?(a/d).toFixed(2):(a*d).toFixed(1);
  preview();
};
dose.oninput=amount.oninput=preview;
el("goalForm").onsubmit=e=>{
  e.preventDefault();
  const draft=preview();
  if (!draft) return;
  goal=draft;
  try {
    localStorage.setItem(key,JSON.stringify(goal));
    el("goalFeedback").textContent="";
  } catch {
    el("goalFeedback").textContent="端末に保存できません。今回はこの設定を使います。";
  }
  render();
  el("targetEditor").open=false;
};
loadForm();
render();
