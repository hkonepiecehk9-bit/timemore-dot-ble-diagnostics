const canvas = document.getElementById("curve");
const ctx = canvas.getContext("2d");
const state = document.getElementById("curveState");
const note = document.getElementById("curveNote");
const initial = note.textContent;
const points = [];
let livePoint=null;
const field=id=>document.getElementById(id);
const copy=field("copyFlows");
const details=field("compareDetails");
details.addEventListener("toggle",draw);
const fmt=n=>n==null?"—":n.toFixed(1);
const diff=p=>p?.dot==null || p.rate==null ? null : p.dot-p.rate;
const usable=p=>diff(p)!=null && Math.max(p.dot,p.rate)>0 && Math.max(p.dot,p.rate)<=30;
function compare(p,context) {
  field("flowDot").textContent=fmt(p?.dot);
  field("flowApp").textContent=fmt(p?.rate);
  const d=diff(p);
  field("flowDiff").textContent=d==null?"—":(d>=0.05?"+":"")+fmt(Math.round(d*10)/10);
  field("flowStatus").textContent=context+" · g/s";
}
function summarize() {
  copy.disabled=running || !points.length;
  field("flowText").hidden=true;
  field("flowText").value="";
  field("flowFeedback").textContent="";
  const valid=points.filter(usable);
  const mean=fn=>valid.reduce((sum,p)=>sum+fn(p),0)/valid.length;
  field("flowStats").textContent=running?"停止後に集計とコピーができます。":valid.length?
    "比較 "+valid.length+" 点 · 平均絶対差 "+mean(p=>Math.abs(diff(p))).toFixed(2)+" g/s · 平均差 "+mean(diff).toFixed(2)+" g/s":"比較できる注湯データがありません。";
}
copy.onclick=async()=>{
  const text=field("flowText");
  const body=["elapsed_ms,weight_g,dot_g_s,app_g_s,dot_minus_app_g_s,in_summary",
    ...points.map(p=>[Math.round(p.ms),fmt(p.weight),p.dot?.toFixed(1),p.rate?.toFixed(3),diff(p)?.toFixed(3),Number(usable(p))].join(","))].join("\n");
  text.value=body;
  try {
    await navigator.clipboard.writeText(body);
    field("flowFeedback").textContent="比較CSVをコピーしました。";
  } catch {
    text.hidden=false; text.focus(); text.select();
    field("flowFeedback").textContent="本文を長押ししてコピーしてください。";
  }
};
let running = false, gap = true, selected = null;
let elapsed = 0, painted = -Infinity, span = 30000;
let high = 50, low = 0, peak = 10;
const left = 40, right = 18;
function time(ms) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2,"0");
}
function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const scale = Math.min(3, window.devicePixelRatio || 1);
  if (canvas.width !== w*scale || canvas.height !== h*scale) {
    canvas.width = w*scale;
    canvas.height = h*scale;
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);
  painted = elapsed;
  const end = w-right;
  const last = points.at(-1);
  const focus = selected ?? last;
  if (!running && focus) compare(focus,selected?"選択 "+time(focus.ms):"停止時");
  else if (!running) compare(livePoint,"現在");
  else if (last && elapsed-last.ms>500) compare(null,"受信待ち");
  const duration = Math.max(elapsed,last?.ms ?? 0);
  let step = 10000;
  while (duration > step*3) step *= 2;
  span = step*3;
  const x = ms => left + (end-left)*ms/span;
  function rule(a,b,c,d,color="#e7e0d6") {
    ctx.beginPath(); ctx.moveTo(a,b); ctx.lineTo(c,d);
    ctx.strokeStyle=color; ctx.lineWidth=1; ctx.stroke();
  }
  function text(str,a,b,align="left",color="#716257",bold=false) {
    ctx.fillStyle=color; ctx.textAlign=align;
    ctx.font=bold ? "bold 14px system-ui" : "11px system-ui";
    ctx.fillText(str,a,b);
  }
  const middle = Math.round(h*.53);
  const rows = [
    ["weight","重量","g","#186857",32,middle-10,low,high],
    ["main","流速（上限30）","g/s","#245da5",middle+28,h-26,0,peak]
  ];
  for (const [key,label,unit,color,top,bottom,min,max] of rows) {
    const y = v => bottom-(bottom-top)*(v-min)/(max-min);
    const val = focus?.[key];
    text(label,2,top-14,"left",color,true);
    text((key==="main" && focus?.source ? (focus.dot==null?"予備 ":"Dot "):"")+fmt(val)+" "+unit,w-2,top-14,"right",color,true);
    for (let i=0;i<=3;i++) {
      const a=x(step*i);
      rule(a,top,a,bottom,"#efeae2");
      if (key==="main") text(time(step*i),a,h-6,"center");
    }
    for (const v of [min,min<0?0:max/2,max]) {
      rule(left,y(v),end,y(v));
      text(String(v),left-6,y(v)+4,"right");
    }
    function series(name,ink,dashed) {
      ctx.beginPath();
      ctx.setLineDash(dashed?[5,4]:[]);
      let pen=false;
      for (const p of points) {
        if (p[name]==null || p[name]>max) { pen=false; continue; }
        if (!pen || p.gap) ctx.moveTo(x(p.ms),y(p[name]));
        else ctx.lineTo(x(p.ms),y(p[name]));
        pen=true;
      }
      ctx.strokeStyle=ink; ctx.lineWidth=2.3; ctx.lineJoin="round"; ctx.stroke();
      ctx.setLineDash([]);
    }
    if (key==="weight") series(key,color,false);
    else {
      series("dot","#245da5",false);
      if (details.open) series("rate","#ae5117",true);
      else {
        // Connect fallback points to adjacent samples without bridging missing measurements.
        ctx.beginPath();
        ctx.setLineDash([5,4]);
        for (let i=1;i<points.length;i++) {
          const a=points[i-1], b=points[i];
          if (b.gap || (a.dot!=null && b.dot!=null) || a.main==null || b.main==null || a.main>max || b.main>max) continue;
          ctx.moveTo(x(a.ms),y(a.main)); ctx.lineTo(x(b.ms),y(b.main));
        }
        ctx.strokeStyle="#ae5117"; ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (selected) rule(x(selected.ms),top,x(selected.ms),bottom,color);
    if (val!=null && val<=max) {
      ctx.beginPath(); ctx.arc(x(focus.ms),y(val),3.5,0,2*Math.PI);
      ctx.fillStyle=key==="main" && focus.dot==null ? "#ae5117" : color; ctx.fill();
    }
  }
  if (focus) {
    const desc = time(focus.ms)+"."+Math.floor(focus.ms%1000/100)+"　"+focus.weight.toFixed(1)+" g　"+(focus.main?.toFixed(1) ?? "—")+" g/s "+focus.source;
    canvas.setAttribute("aria-label",desc);
    note.textContent = selected ? desc : running ?
      (duration-last.ms>500 ? "受信待ち · 最終記録 "+desc : "タイマーに連動して記録中。欠測区間は空白になります。") :
      "曲線をタップして値を確認できます。リセットで曲線を消去します。";
  } else {
    canvas.setAttribute("aria-label","抽出時間に対する重量と流速");
    note.textContent = running ? "重量データを待っています。" : initial;
  }
}
function inspect(e) {
  if (running || !points.length) return;
  const a=e.clientX-canvas.getBoundingClientRect().left;
  const ms=(a-left)*span/(canvas.clientWidth-left-right);
  selected=points.reduce((best,p)=>Math.abs(p.ms-ms)<Math.abs(best.ms-ms)?p:best);
  draw();
}
canvas.addEventListener("click",inspect);
window.addEventListener("resize",draw);
export const curve = {
  live(p) {
    livePoint=p;
    if(running || !points.length) compare(p,"現在");
  },
  start() {
    running=true; selected=null; gap=true;
    compare(livePoint,"現在");
    summarize();
    state.textContent="記録中";
    draw();
  },
  add(p) {
    const prev=points.at(-1);
    p.gap=gap || !prev || p.ms-prev.ms>500;
    gap=false;
    points.push(p);
    high=Math.max(high,Math.ceil(p.weight/50)*50);
    low=Math.min(low,Math.floor(p.weight/50)*50);
    for (const rate of [p.rate,p.dot]) if (rate!=null && rate<=30) peak=Math.max(peak,Math.ceil(rate/5)*5);
    if (!prev) draw();
  },
  finishAt(p) {
    while (points.length && points.at(-1)!==p) points.pop();
    high=50; low=0; peak=10;
    const kept=points.splice(0);
    for (const q of kept) {
      gap=q.gap;
      this.add(q);
    }
    this.pause(p.ms);
    state.textContent="自動停止";
  },
  breakLine() { gap=true; },
  tick(ms) {
    elapsed=ms;
    if (running && elapsed-painted>=190) draw();
  },
  pause(ms) {
    running=false; elapsed=ms;
    summarize();
    state.textContent="一時停止";
    draw();
  },
  reset() {
    running=false; selected=null; points.length=0;
    elapsed=0; high=50; low=0; peak=10;
    summarize();
    state.textContent="開始待ち";
    draw();
  }
};
summarize();
draw();
