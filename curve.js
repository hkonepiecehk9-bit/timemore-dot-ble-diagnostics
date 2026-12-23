const canvas = document.getElementById("curve");
const ctx = canvas.getContext("2d");
const state = document.getElementById("curveState");
const note = document.getElementById("curveNote");
const initial = note.textContent;
const points = [];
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
    ["rate","流速（上限30 g/s）","g/s","#ae5117",middle+28,h-26,0,peak]
  ];
  for (const [key,label,unit,color,top,bottom,min,max] of rows) {
    const y = v => bottom-(bottom-top)*(v-min)/(max-min);
    const val = focus?.[key];
    text(label,2,top-14,"left",color,true);
    text((val == null ? "—" : val.toFixed(1))+" "+unit,w-2,top-14,"right",color,true);
    for (let i=0;i<=3;i++) {
      const a=x(step*i);
      rule(a,top,a,bottom,"#efeae2");
      if (key==="rate") text(time(step*i),a,h-6,"center");
    }
    for (const v of [min,min<0?0:max/2,max]) {
      rule(left,y(v),end,y(v));
      text(String(v),left-6,y(v)+4,"right");
    }
    ctx.beginPath();
    let pen=false;
    for (const p of points) {
      if (p[key]==null || p[key]>max) { pen=false; continue; }
      if (!pen || p.gap) ctx.moveTo(x(p.ms),y(p[key]));
      else ctx.lineTo(x(p.ms),y(p[key]));
      pen=true;
    }
    ctx.strokeStyle=color; ctx.lineWidth=2.3; ctx.lineJoin="round"; ctx.stroke();
    if (selected) rule(x(selected.ms),top,x(selected.ms),bottom,color);
    if (val!=null && val<=max) {
      ctx.beginPath(); ctx.arc(x(focus.ms),y(val),3.5,0,2*Math.PI);
      ctx.fillStyle=color; ctx.fill();
    }
  }
  if (focus) {
    const desc = time(focus.ms)+"."+Math.floor(focus.ms%1000/100)+"　"+focus.weight.toFixed(1)+" g　"+(focus.rate?.toFixed(1) ?? "—")+" g/s";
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
  start() {
    running=true; selected=null; gap=true;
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
    if (p.rate<=30) peak=Math.max(peak,Math.ceil((p.rate ?? 0)/5)*5);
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
    state.textContent="一時停止";
    draw();
  },
  reset() {
    running=false; selected=null; points.length=0;
    elapsed=0; high=50; low=0; peak=10;
    state.textContent="開始待ち";
    draw();
  }
};
draw();
