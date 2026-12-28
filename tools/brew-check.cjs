const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:"msedge",headless:true});
 try{
 for(const width of [390,744]){
 const p=await b.newPage({viewport:{width,height:850},serviceWorkers:"block"});
 p.setDefaultTimeout(3000);
 const errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.route("https://localhost/**",r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||"index.html"}));
 await p.addInitScript(()=>{
 const c=new EventTarget(); c.startNotifications=async()=>{};
 const d=new EventTarget();d.name="TIMEMORE_Dot";d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>c})})};
 Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async()=>d}});
 window.emit=(n,rate=0)=>{c.value=new DataView(Uint8Array.from([165,90,1,1,0,9,0,0,n>>8,n&255,rate>>8,rate&255,0,0,0,0,0]).buffer);c.dispatchEvent(new Event("characteristicvaluechanged"))};
 });
 await p.goto("https://localhost/");
 await p.selectOption("#tareMode","app");
 const click=id=>p.click("#"+id),read=id=>p.textContent("#"+id),emit=n=>p.evaluate(n=>window.emit(n),n);
 await click("connectButton");await emit(1022);assert.equal(await read("weightDisplay"),"102.2 g");
 await click("autoPour");for(let i=0;i<4;i++){await p.waitForTimeout(800);await emit(1022)}await emit(1023);await p.waitForTimeout(220);await emit(1022);assert.equal(await read("clock"),"00:00.0");
 await emit(1031);await p.waitForTimeout(210);await emit(1042);assert.equal(await read("toggleClock"),"一時停止");
 await emit(1224);const before=await read("clock");await p.waitForTimeout(320);await emit(1224);assert.notEqual(await read("clock"),before);
 assert.equal(await read("weightDisplay"),"20.2 g");
 console.log(width,await p.evaluate(()=>[document.body.scrollWidth,clock.getBoundingClientRect().top,weightDisplay.getBoundingClientRect().bottom,autoPour.getBoundingClientRect().bottom]));
 await click("toggleClock");await click("resetClock");await click("toggleClock");await p.waitForTimeout(250);assert.notEqual(await read("clock"),"00:00.0");
 await click("toggleClock");await click("resetClock");await emit(1224);await click("autoPour");await p.waitForTimeout(1650);assert.equal(await read("weightDisplay"),"—");await emit(1333);await p.waitForTimeout(220);await emit(1444);assert.equal(await read("clock"),"00:00.0");

 // 合成通知を仮想時間で再生。器具と粉650 g、1投目50 g、2投目250 g。
 await p.clock.install();
 await p.reload();
 await p.selectOption("#tareMode","app");
 await click("connectButton");
 await emit(6500);
 await click("autoPour");
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+500)));
 for(let i=0;i<30;i++){await p.clock.runFor(100);await emit(6500)}
 await emit(6500);
 await p.clock.runFor(100);
 await emit(11000);
 assert.equal(await read("weightDisplay"),"0.0 g");
 assert.equal(await p.isDisabled("#tare"),true);
 assert.match(await read("lastRejected"),/2A F8/);
 await p.clock.runFor(100);
 await emit(6500);
 await p.clock.runFor(150);
 assert.equal(await read("weightDisplay"),"0.0 g");
 assert.equal(await read("autoPour"),"自動開始を取り消す");
 await p.evaluate(()=>{
   let i=0;
   window.pours=setInterval(()=>{
     i++;
     const water=Math.min(500,i*10)+Math.min(2500,Math.max(0,i-350)*10);
     window.emit(6500+water,(i<=50 || (i>350 && i<=600))?100:0);
   },100);
 });
 for(const [delta,weight,time] of [[5000,"50.0","00:04.9"],[30000,"50.0","00:34.9"],[12500,"175.0","00:47.4"],[12500,"300.0","00:59.9"],[120000,"300.0","02:59.9"]]){
   await p.clock.runFor(delta);
   assert.equal(await read("weightDisplay"),weight+" g");
   assert.equal(await read("clock"),time);
   assert.equal(await read("curveState"),"記録中");
   const summary=await p.getAttribute("#curve","aria-label");
   if(time==="00:34.9") assert.ok(summary.includes("50.0 g　0.0 g/s"),summary);
   if(time==="00:47.4") assert.ok(summary.includes("10.0 g/s"),summary);
   if(time==="02:59.9") assert.ok(summary.includes("300.0 g"),summary);
 }
 await p.evaluate(()=>clearInterval(window.pours));
 if(process.env.CURVE_PREVIEW) require("node:fs").writeFileSync("curve-"+width+".png",Buffer.from(await p.evaluate(()=>document.querySelector("#curve").toDataURL().split(",")[1]),"base64"));
 await p.clock.runFor(1600);
 assert.equal(await read("weightDisplay"),"—");
 assert.equal(await read("clock"),"03:01.5");
 await emit(9500);
 assert.equal(await read("weightDisplay"),"300.0 g");
 await p.evaluate(()=>document.querySelector("#toggleClock").click());
 await p.clock.runFor(400);
 assert.equal(await read("clock"),"03:01.5");
 await emit(9500);
 for(let j=0;j<2;j++){
   await p.clock.runFor(100);
   await emit(11000);
   assert.equal(await read("weightDisplay"),"300.0 g");
 }
 await p.clock.runFor(101);
 assert.equal(await read("weightDisplay"),"判定範囲外");
 await emit(9501);
 assert.equal(await read("weightDisplay"),"300.1 g");
 assert.equal(await read("curveState"),"一時停止");
 assert.ok((await p.getAttribute("#curve","aria-label")).includes("300.0 g"));
 await p.evaluate(()=>{
   const c=document.querySelector("#curve");
   c.dispatchEvent(new MouseEvent("click",{clientX:c.getBoundingClientRect().left+40+(c.clientWidth-58)/12}));
 });
 assert.ok((await read("curveNote")).includes("50.0 g"));
 await p.evaluate(()=>document.querySelector("#resetClock").click());
 assert.equal(await read("curveState"),"開始待ち");
 assert.ok(!(await p.getAttribute("#curve","aria-label")).includes("50.0 g"));
 // 合成データ。5投後に短い落ち込み、取り外し、載せ直しを再現。
 await emit(4292);
 await p.evaluate(()=>{
   document.querySelector("#autoPour").click();
 });
 for(let j=0;j<30;j++){await p.clock.runFor(100);await emit(4292)}
 await p.evaluate(()=>{
   let i=0;
   window.five=setInterval(()=>{
     const grams=Math.floor(i/30)*64+Math.min(i%30,16)*4;
     window.emit(4292+Math.min(320,grams)*10);
     if(++i===150) clearInterval(window.five);
   },100);
 });
 await p.clock.runFor(15000);
 const sample=async n=>{await p.clock.runFor(100);await emit(n)};
 await sample(4364);
 await sample(7492);
 assert.equal(await read("curveState"),"記録中");
 for(let i=0;i<15;i++) await sample(7492);
 const stopTime=await read("clock");
 for(let i=0;i<6;i++) await sample(4364);
 assert.equal(await read("curveState"),"自動停止");
 assert.equal(await read("clock"),stopTime);
 for(const n of [7492,7492,4364]) await sample(n);
 assert.equal(await read("weightDisplay"),"320.0 g");
 assert.ok((await p.getAttribute("#curve","aria-label")).includes("320.0 g"));
 await p.evaluate(()=>document.querySelector("#toggleClock").click());
 await sample(7492);
 assert.equal(await read("curveState"),"記録中");
 // 画面録画の表示値を使用した合成通知。時刻と中間値は試験用。
 await p.evaluate(()=>{
   document.querySelector("#toggleClock").click();
   document.querySelector("#resetClock").click();
 });
 await sample(3195);
 await p.evaluate(()=>document.querySelector("#autoPour").click());
 for(let i=0;i<30;i++){await p.clock.runFor(100);await emit(3195)}
 for(let i=0;i<115;i++) await sample(5504);
 const stableTime=await read("clock");
 for(const net of [2336,2336,2216,2216,2185,2185,1874,843,0,-650,-650,-650,-650,-650]) await sample(3195+net);
 assert.equal(await read("curveState"),"自動停止");
 assert.equal(await read("clock"),stableTime);
 assert.equal(await read("weightDisplay"),"230.9 g");
 assert.ok((await p.getAttribute("#curve","aria-label")).includes("230.9 g"));
 assert.deepEqual(errors,[]);
 console.log(width,"1800 synthetic notifications, 2 pours, timeout and recovery OK");
 await p.close();
 }
 }finally{await b.close()}
})()
