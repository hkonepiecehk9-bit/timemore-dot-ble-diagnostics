import {allocate,amountsFor} from "./allocation.js?v=32";
const grams = n => (n/10).toFixed(1)+" g";
const time = s => Math.floor(s/60)+":"+String(s%60).padStart(2,"0");

export function validatePours(rows,target) {
  if (!Array.isArray(rows)) return "注湯設定を確認してください。";
  let total=0, last=-1;
  for (const [i,row] of rows.entries()) {
    if (!Number.isSafeInteger(row?.at) || row.at<0 || row.at<=last)
      return (i+1)+"投目の開始時刻を確認してください。時刻は昇順にします。";
    if (!Number.isSafeInteger(row.tenths) || row.tenths<=0)
      return (i+1)+"投目の湯量を0.1 g単位で入力してください。";
    last=row.at;
    total+=row.tenths;
  }
  if (rows.length && total!==target)
    return "合計 "+grams(total)+"　"+(total<target?"残り "+grams(target-total):grams(total-target)+" 超過");
  return "";
}

export function describePours(rows) {
  let total=0;
  return rows.map(({at,tenths},i)=>{
    total+=tenths;
    return (i+1)+"投目　"+time(at)+"　+"+grams(tenths)+"　累計 "+grams(total);
  }).join("\n");
}

export function guideText(rows,seconds,weight=null) {
  if (!rows?.length) return "";
  let n=0,total=0;
  while(n<rows.length && rows[n].at<=seconds) total+=rows[n++].tenths;
  const now=n ? "予定 "+n+"/"+rows.length+"投　累計 "+grams(total)+" まで" : "";
  return now+(rows[n] ? (n?"　次 ":"1投目 ")+time(rows[n].at)+"（+"+grams(weight==null ? rows[n].tenths : Math.max(0,total+rows[n].tenths-Math.max(total,weight)))+"）" : "");
}

export function mountPours(form,preview) {
  const block=document.createElement("div");
  block.className="recipeGrid";
  block.innerHTML=`
    <b>各投の設定（任意）</b>
    <small>抽出開始からの分・秒と湯量を入力します。割合は合計100%にします。蒸らしも1投目に含めます。</small>
    <label>注湯量の指定方法<select id="pourMode"><option value="each">各投の注湯量（g）</option><option value="total">累計注湯量（g）</option><option value="percent">総注湯量に対する割合（%）</option></select></label>
    <div id="pourRows" class="recipeGrid"></div>
    <strong id="pourTotal" aria-live="polite"></strong>
    <button class="button button-secondary" type="button" id="addPour">＋ 1投目を追加</button>`;
  form.querySelector("#recipePreview").after(block);
  const container=block.querySelector("#pourRows"), add=block.querySelector("#addPour");
  const rows=()=>Array.from(container.children);
  function append(pour) {
    const row=document.createElement("div");
    row.dataset.pour="";
    row.style.cssText="display:grid;gap:6px;padding:10px 0;border-top:1px solid var(--line,#ccc)";
    row.innerHTML=`<div class="targetLine" style="align-items:center"><b></b><button type="button" class="button button-secondary">削除</button></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1.5fr;gap:6px">
      <label>開始（分）<input type="number" inputmode="numeric" min="0" step="1" required></label>
      <label>開始（秒）<input type="number" inputmode="numeric" min="0" max="59" step="1" required></label>
      <label>注湯量（g）<input type="number" inputmode="decimal" min="0.1" step="0.1" required></label>
    </div><small></small>`;
    const [m,s,w]=row.querySelectorAll("input");
    m.value=Math.floor((pour?.at??0)/60);
    s.value=pour ? pour.at%60 : container.children.length ? "" : 0;
    if (pour) w.value=pour.tenths/10;
    row.querySelector("button").onclick=()=>{originalShares=null;row.remove();preview();};
    container.append(row);
    return row;
  }
  add.onclick=()=>{
    originalShares=null;
    const row=append();
    format(row);
    preview();
    row.querySelectorAll("input")[rows().length===1?2:1].focus();
  };
  const mode=block.querySelector("#pourMode");
  const labels={each:"注湯量（g）",total:"累計注湯量（g）",percent:"割合（%）"};
  let previousMode=mode.value,lastTarget,originalShares=null;
  function inputOf(row){return row.querySelectorAll("input")[2];}
  function format(row) {
    const input=inputOf(row);
    input.previousSibling.textContent=labels[mode.value];
    input.min=input.step=mode.value==="percent"?"0.01":"0.1";
  }
  function values() {
    return rows().map(row=>{
      const w=inputOf(row);
      return w.validity.valid ? Math.round(w.valueAsNumber*(previousMode==="percent"?100:10)) : NaN;
    });
  }
  function populate(amounts,shares) {
    let total=0;
    rows().forEach((row,i)=>{
      format(row);
      total+=amounts[i];
      inputOf(row).value=mode.value==="percent"?shares[i]/100:(mode.value==="total"?total:amounts[i])/10;
    });
    previousMode=mode.value;
  }
  mode.onchange=()=>{
    const inputs=values();
    const amounts=amountsFor(inputs,previousMode,lastTarget);
    if (inputs.every(Number.isNaN)) {previousMode=mode.value;rows().forEach(format);preview();return;}
    if (inputs.length && (!lastTarget || amounts.some(n=>!Number.isFinite(n)||n<=0) ||
        amounts.reduce((s,n)=>s+n,0)!==lastTarget ||
        (previousMode==="percent" && inputs.reduce((s,n)=>s+n,0)!==10000))) {
      mode.value=previousMode;
      block.querySelector("#pourTotal").textContent="入力途中です。合計を目標に合わせるか、各投を削除して切り替えてください。";
      return;
    }
    const shares=previousMode==="percent"?inputs:originalShares??allocate(amounts,10000);
    originalShares=previousMode==="percent"?shares:originalShares;
    populate(amounts,shares);
    preview();
  };
  container.oninput=e=>{if(e.target===inputOf(e.target.closest("[data-pour]"))) originalShares=null;};
  function read(target) {
    lastTarget=target;
    let total=0;
    const inputs=values();
    const amounts=amountsFor(inputs,previousMode,target);
    const pct=inputs.reduce((s,v)=>s+v,0);
    const pours=rows().map((row,i)=>{
      const [m,s]=row.querySelectorAll("input");
      const at=m.validity.valid && s.validity.valid ? m.valueAsNumber*60+s.valueAsNumber : NaN;
      const tenths=amounts[i];
      total+=tenths;
      row.querySelector("b").textContent=(i+1)+"投目";
      row.querySelector("button").setAttribute("aria-label",(i+1)+"投目を削除");
      const share=previousMode==="percent"?inputs[i]:originalShares?.[i];
      const percent=share==null?tenths*100/target:share/100;
      row.querySelector("small").textContent=Number.isFinite(total)&&target?
        "注湯量 "+grams(tenths)+"　累計 "+grams(total)+"　"+Number(percent.toFixed(2))+"%":"累計 —";
      return share==null?{at,tenths}:{at,tenths,share};
    });
    add.textContent="＋ "+(pours.length+1)+"投目を追加";
    let error=target ? validatePours(pours,target) : "";
    if (previousMode==="total" && amounts.some(n=>n<=0)) error="累計は前の投より大きくしてください。";
    if (pours.length && previousMode==="percent" && Number.isFinite(pct) && pct!==10000)
      error="割合の合計 "+Number((pct/100).toFixed(2))+"% · 100%に合わせてください。";
    block.querySelector("#pourTotal").textContent=pours.length && target ? error || "合計 "+grams(total)+" · 目標と一致" : "";
    return {pours,error};
  }
  return {read,load(pours,preferred){
    container.replaceChildren();
    originalShares=pours.length && pours.every(r=>r.share>0)?pours.map(r=>r.share):null;
    mode.value=preferred==="total"?"total":originalShares&&preferred==="percent"?"percent":"each";
    pours.forEach(append);
    populate(pours.map(r=>r.tenths),originalShares);
  }};
}

// Times are measured from brew start. All weights are integer tenths of a gram.
export function pourState(rows,seconds,weight) {
  let index=-1, target=0;
  while (rows?.[index+1]?.at<=seconds) target+=rows[++index].tenths;
  const next=rows?.[index+1];
  return {index,target,remaining:index<0 || weight==null ? null : target-weight,
    until:next ? next.at-seconds : null};
}

export function createPourAlerts() {
  let started=-1, hit=-1, finished=false;
  return (state,weight,finalTarget)=>{
    if (finished) return;
    if (weight!=null && weight>=finalTarget) {
      finished=true;
      return "goal";
    }
    if (state.index<0) return;
    const changed=state.index>started;
    started=state.index;
    if (weight!=null && weight>=state.target) {
      if (hit>=state.index) return;
      hit=state.index;
      return "goal";
    }
    if (changed) return "start";
  };
}
