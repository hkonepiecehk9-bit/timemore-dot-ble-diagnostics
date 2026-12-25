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
 const d=new EventTarget();d.name="TIMEMORE_Dot";d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async uuid=>uuid.startsWith("0000fff2")?{writeValueWithoutResponse:async data=>{window.query=[...data]}}:c})})};
 Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async()=>d}});
 window.power=n=>{c.value=new DataView(Uint8Array.from([165,90,2,5,0,2,1,n,0,0]).buffer);c.dispatchEvent(new Event("characteristicvaluechanged"))};
 window.emit=n=>{c.value=new DataView(Uint8Array.from([165,90,1,1,0,9,0,0,n>>8,n&255,0,0,0,0,0,0,0]).buffer);c.dispatchEvent(new Event("characteristicvaluechanged"))};
 });
 await p.goto("https://localhost/");
 const click=id=>p.click("#"+id),read=id=>p.textContent("#"+id),emit=n=>p.evaluate(n=>window.emit(n),n);

 const save=()=>p.click("#goalForm button");
 assert.equal(await read("goalLabel"),"目標 230.0 g");
 await click("goalSummary");
 await p.selectOption("#goalMode","ratio");
 await p.fill("#dose","20");
 await p.fill("#amount","16");
 assert.match(await read("goalPreview"),/320.0 g/);
 await save();
 await p.reload();
 assert.equal(await read("goalLabel"),"目標 320.0 g");
 await click("connectButton");
 await emit(4292);
 assert.equal(await read("goalPercent"),"—");
 await click("autoPour");
 assert.deepEqual(await p.evaluate(()=>window.query),[165,90,2,5,0,0,90,81]);
 await p.evaluate(()=>window.power(20));
 assert.equal(await read("battery"),"Dot 電池 20%");
 assert.ok(await p.isVisible("#batteryLow"));
 assert.equal(await read("weightDisplay"),"0.0 g");
 assert.equal(await read("autoPour"),"自動開始を取り消す");
 await p.evaluate(()=>window.power(80));
 assert.ok(await p.isHidden("#batteryLow"));
 await emit(5892);
 assert.equal(await read("goalPercent"),"50.0%");
 assert.equal(await read("remaining"),"残り 160.0 g");
 await p.waitForTimeout(220);
 await emit(7492);
 assert.equal(await read("remaining"),"目標達成");
 assert.equal(await read("toggleClock"),"一時停止");
 await emit(7501);
 assert.equal(await read("remaining"),"0.9 g 超過");
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
 await click("goalSummary");
 await p.selectOption("#goalMode","water");
 await p.fill("#dose","15");
 await p.fill("#amount","0");
 assert.ok(await p.isDisabled("#goalForm button"));
 await p.fill("#amount","230");
 await save();
 await emit(6592);
 assert.equal(await read("goalPercent"),"100.0%");
 assert.equal(await read("liveRatio"),"現在 1 : 15.33");
 await click("untare");
 assert.equal(await read("goalPercent"),"—");
 await emit(9000);await click("tare");
 assert.ok(await p.isVisible("#limitWarning"));
 await click("disconnectButton");
 assert.equal(await read("battery"),"Dot 電池 —");
 await p.reload();
 assert.equal(await read("goalLabel"),"目標 230.0 g");
 assert.deepEqual(errors,[]);
 console.log(width,"target tests OK");
 await p.close();
 }
 }finally{await b.close()}
})()
