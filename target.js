import {guideText,validatePours,pourState,createPourAlerts} from "./pours.js?v=32";
import { mountRecipes } from "./recipes.js?v=32";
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
  title.textContent=direct?"目標総注湯量（g）":"抽出比率（粉量1に対する湯量）";
  amount.min=amount.step=direct?"0.1":"0.01";
  amount.max=direct?"1094.1":"10941";
}

function preview() {
  const draft=calculate({method:mode.value,beans:dose.valueAsNumber,value:amount.valueAsNumber});
  const valid=draft && dose.validity.valid && amount.validity.valid;
  el("goalPreview").textContent=valid ?
    "目標総注湯量 "+grams(draft.target)+"　"+ratio(draft.target/draft.d) :
    "粉量と抽出比率または総注湯量を確認してください。目標は0.1〜1094.1 gです。";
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
  el("goalLabel").textContent="目標総注湯量 "+grams(target);
  el("goalSummary").textContent="粉量 "+grams(d)+"　"+ratio(target/d);
  el("goalPercent").textContent=n==null?"—":(Math.floor(n*1000/target)/10).toFixed(1)+"%";
  rest.textContent=n==null?(tare==null?"Tare後に表示":"重量の受信待ち"):
    n===target?"目標達成":n>target?grams(n-target)+" 超過":"残り "+grams(target-n);
  el("liveRatio").textContent=n==null?"":"現在の比率 "+ratio(n/d);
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
  renderGuide();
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
function renderGuide() {
  const rows=goal.pours;
  guide.hidden=!rows?.length;
  if (guide.hidden) {guide.textContent="";return;}
  const {remaining,until}=pourState(rows,lastSecond,current);
  const amount=remaining==null?"":remaining>0?"この投の残り "+grams(remaining):
    remaining===0?"この投の目標達成":grams(-remaining)+" 超過";
  const countdown=until==null || current>=goal.target?"":"次の注湯まで "+until+" 秒";
  guide.textContent=[guideText(rows,lastSecond,current),amount,countdown].filter(Boolean).join("　");
}
export function updateGuide(ms) {
  const seconds=Math.floor(ms/1000);
  if (lastSecond===seconds) return;
  lastSecond=seconds;
  renderGuide();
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
let audio, alertFor=createPourAlerts();
sound.parentElement.lastChild.textContent="注湯開始音・目標到達音";
el("previewSound").textContent="目標到達音を試聴";
const previewStart=el("previewSound").cloneNode(false);
previewStart.id="previewStart";
previewStart.textContent="注湯開始音を試聴";
previewStart.onclick=()=>prepareSound("start");
el("previewSound").before(previewStart);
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
    if (preview) chime(preview);
  } catch { soundError(); }
}

function chime(kind) {
  if (audio?.state !== "running") return soundError();
  try {
    const tone = audio.createOscillator(), gain = audio.createGain();
    const now = audio.currentTime;
    const start=kind==="start";
    tone.frequency.value = start ? 587 : 880;
    if (start) tone.frequency.exponentialRampToValueAtTime(1174,now+0.18);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(0.23,now+0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+(start?0.27:0.65));
    tone.connect(gain);
    gain.connect(audio.destination);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
    tone.start(now);
    tone.stop(now+(start?0.28:0.66));
  } catch { soundError(); }
}

el("previewSound").onclick = () => prepareSound(true);
sound.onchange = () => {
  status.textContent = "";
  if (sound.checked) prepareSound();
  try { localStorage.setItem(soundKey,sound.checked ? "on" : "off"); }
  catch { status.textContent = "音の設定は今回のみ有効です。"; }
};

export function resetAlert() { alertFor=createPourAlerts(); }
export function checkAlert(netTenths,ms) {
  const state=pourState(goal.pours,Math.floor(ms/1000),netTenths);
  const cue=alertFor(state,netTenths,goal.target);
  if (cue && sound.checked) chime(cue);
}
