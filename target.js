import {guideText,validatePours} from "./pours.js?v=29";
import { mountRecipes } from "./recipes.js?v=29";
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

function configure(mode=el('goalMode'),amount=el('amount'),title=el('amountTitle')) {
  const direct=mode.value==="water";
  title.textContent=direct?"目標注湯量（g）":"比率（1 : 倍率）";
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
  const saved=JSON.parse(localStorage.getItem(key)) ?? {};
  goal=calculate(saved);
  if (goal && saved.pours && !validatePours(saved.pours,goal.target)) goal.pours=saved.pours;
  if (goal && typeof saved.recipeId==="string") goal.recipeId=saved.recipeId;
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
  applyGoal(draft);
};
let refreshRecipes;
const guide=document.createElement("div");
guide.id="pourGuide";
guide.style.cssText="font-size:1rem;font-weight:650;line-height:1.6;padding:6px 0";
el("pourProgress").after(guide);
let lastSecond=-1;
export function updateGuide(ms) {
  const seconds=Math.floor(ms/1000);
  if (lastSecond===seconds) return;
  lastSecond=seconds;
  guide.textContent=guideText(goal.pours,seconds);
  guide.hidden=!guide.textContent;
}
updateGuide(0);
export function initRecipes(canApply) {
  refreshRecipes=mountRecipes({calculate,currentGoal:()=>goal,applyGoal,configureFields:configure,canApply});
}
function applyGoal(draft) {
  goal=draft;
  lastSecond=-1;
  updateGuide(0);
  try {
    localStorage.setItem(key,JSON.stringify(goal));
    el("goalFeedback").textContent="";
  } catch {
    el("goalFeedback").textContent="端末に保存できません。今回はこの設定を使います。";
  }
  render();
  el("targetEditor").open=false;
  loadForm();
  refreshRecipes?.();
}
loadForm();
render();

// 音声の準備はユーザーの操作中に行う。描画や設定の保存では発音しない。
const sound = el("goalSound"), status = el("soundStatus");
const soundKey = "dot:goalSound:1";
let audio, reached = false;
try { sound.checked = localStorage.getItem(soundKey) !== "off"; } catch {}

function soundError() {
  status.textContent = "音を再生できません。試聴を押して確認してください。";
}

export async function prepareSound(preview = false) {
  if (!preview && !sound.checked) return;
  try {
    if (!audio || audio.state === "closed") {
      const Context = window.AudioContext || window.webkitAudioContext;
      audio = new Context();
    }
    if (audio.state !== "running") await audio.resume();
    status.textContent = "";
    if (preview) chime();
  } catch { soundError(); }
}

function chime() {
  if (audio?.state !== "running") return soundError();
  try {
    const tone = audio.createOscillator(), gain = audio.createGain();
    const now = audio.currentTime;
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(0.23,now+0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+0.65);
    tone.connect(gain);
    gain.connect(audio.destination);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
    tone.start(now);
    tone.stop(now+0.66);
  } catch { soundError(); }
}

el("previewSound").onclick = () => prepareSound(true);
sound.onchange = () => {
  status.textContent = "";
  if (sound.checked) prepareSound();
  try { localStorage.setItem(soundKey,sound.checked ? "on" : "off"); }
  catch { status.textContent = "音の設定は今回のみ有効です。"; }
};

export function resetAlert() { reached = false; }
export function checkAlert(netTenths) {
  if (reached || netTenths < goal.target) return;
  reached = true;
  if (sound.checked) chime();
}
