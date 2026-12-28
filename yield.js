export function coffeeMass(loaded,empty,server) {
  const result=loaded-empty-server;
  return [loaded,empty,server].every(Number.isSafeInteger) && server>0 && result>=0 ? result : null;
}

export function mountYield(canMeasure) {
  const box=document.createElement("details");
  box.style.cssText="grid-column:1/-1;font-size:.95rem";
  box.innerHTML=`<summary style="padding:12px 0;font-weight:700;cursor:pointer">抽出液重量（g）　<span id="yieldLabel"></span></summary>
    <label>空のコーヒーサーバーの重量（g）<input id="serverMass" type="number" inputmode="decimal" min="0.1" step="0.1" max="1094.1" required style="width:100%;min-height:48px;font-size:16px"></label>
    <button type="button" class="button button-secondary" id="saveServer">サーバー重量を登録</button>
    <p id="serverStatus" role="status"></p>
    <p>抽出停止後、ドリッパーを外し、サーバーだけを載せてください。途中でTareしないでください。</p>
    <p id="yieldReading"></p>
    <div class="button-row"><button type="button" class="button button-primary" id="recordYield">① サーバーと抽出液を計量</button>
    <button type="button" class="button button-secondary" id="cancelYield" hidden>取り消す</button></div>
    <p role="status" id="yieldMessage"></p>`;
  document.querySelector("#retry").after(box);
  const el=id=>box.querySelector("#"+id);
  const input=el("serverMass"), record=el("recordYield"),cancel=el("cancelYield");
  const key="dot:server:1";
  let loaded=null,stable=null,samples=[],server=null;
  const grams=n=>(n/10).toFixed(1)+" g";
  function reset(message="") {
    loaded=null;
    input.disabled=el("saveServer").disabled=false;
    cancel.hidden=true;
    record.textContent="① サーバーと抽出液を計量";
    el("yieldMessage").textContent=message;
    el("yieldLabel").textContent="";
    update(null);
  }
  function showServer(){
    el("serverStatus").textContent=server?"登録済み "+grams(server):"空のサーバー重量を登録してください。";
  }
  try {
    const n=Number(localStorage.getItem(key));
    if(Number.isInteger(n) && n>0 && n<=10941){server=n;input.value=n/10;}
  } catch {}
  showServer();
  input.oninput=()=>reset("変更したサーバー重量を登録してください。");
  el("saveServer").onclick=()=>{
    if(!input.reportValidity())return;
    server=Math.round(input.valueAsNumber*10);
    reset();
    showServer();
    try{localStorage.setItem(key,String(server));}
    catch{el("serverStatus").textContent="端末に保存できないため今回は "+grams(server)+" で計算します。";}
  };
  function update(value,now=performance.now()) {
    if(value===null || !canMeasure() || !box.open) samples=[];
    else {
      samples=samples.filter(s=>now-s.time<=1000);
      samples.push({value,time:now});
    }
    const data=samples.map(s=>s.value);
    stable=samples.length>=4 && now-samples[0].time>=600 && Math.max(...data)-Math.min(...data)<=2
      ? Math.round(data.reduce((a,b)=>a+b,0)/data.length):null;
    record.disabled=stable===null || !server || input.valueAsNumber!==server/10;
    const text=!canMeasure()?"抽出を停止してから計測できます。":value===null?"接続・重量を確認してください。":stable===null?"安定待ち…":"安定しました";
    if(box.open && el("yieldReading").textContent!==text) el("yieldReading").textContent=text;
  }
  box.ontoggle=()=>update(null);
  cancel.onclick=()=>reset();
  record.onclick=()=>{
    if(record.disabled || !canMeasure() || stable===null || performance.now()-samples.at(-1).time>500)return;
    if(loaded===null){
      loaded=stable;
      input.disabled=el("saveServer").disabled=true;
      cancel.hidden=false;
      record.textContent="② 空のスケールで確定";
      el("yieldLabel").textContent="";
      el("yieldMessage").textContent="サーバーを持ち上げ、Dotを空にしてから②を押してください。";
      update(null);
    }else{
      const mass=coffeeMass(loaded,stable,server);
      if(mass===null){el("yieldMessage").textContent="サーバーを外したか、登録重量が正しいか確認してください。";return;}
      reset("サーバーと抽出液の合計 "+grams(mass+server)+" − 空のサーバー重量 "+grams(server));
      el("yieldLabel").textContent=grams(mass);
    }
  };
  reset();
  return {update,reset,interrupt(){if(loaded!==null)reset("計測を中断しました。①からやり直してください。");else update(null);}};
}
