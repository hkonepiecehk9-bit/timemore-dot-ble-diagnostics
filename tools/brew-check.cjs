const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:"msedge",headless:true});
 try{
 for(const width of [390,744]){
 const p=await b.newPage({viewport:{width,height:850},serviceWorkers:"block"});
 p.setDefaultTimeout(3000);
 p.on("pageerror",e=>console.error(e));
 await p.route("https://localhost/**",r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||"index.html"}));
 await p.addInitScript(()=>{
 const c=new EventTarget(); c.startNotifications=async()=>{};
 const d=new EventTarget();d.name="TIMEMORE_Dot";d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>c})})};
 Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async()=>d}});
 window.emit=n=>{c.value=new DataView(Uint8Array.from([165,90,1,1,0,9,0,0,n>>8,n&255,0,0,0,0,0,0,0]).buffer);c.dispatchEvent(new Event("characteristicvaluechanged"))};
 });
 await p.goto("https://localhost/");
 const click=id=>p.click("#"+id),read=id=>p.textContent("#"+id),emit=n=>p.evaluate(n=>window.emit(n),n);
 await click("connectButton");await emit(1022);assert.equal(await read("weightDisplay"),"102.2 g");
 await click("autoPour");await emit(1023);await p.waitForTimeout(220);await emit(1022);assert.equal(await read("clock"),"00:00.0");
 await emit(1031);await p.waitForTimeout(210);await emit(1042);assert.equal(await read("toggleClock"),"一時停止");
 await emit(1224);const before=await read("clock");await p.waitForTimeout(320);await emit(1224);assert.notEqual(await read("clock"),before);
 assert.equal(await read("weightDisplay"),"20.2 g");
 console.log(width,await p.evaluate(()=>[document.body.scrollWidth,clock.getBoundingClientRect().top,weightDisplay.getBoundingClientRect().bottom,autoPour.getBoundingClientRect().bottom]));
 await click("toggleClock");await click("resetClock");await click("toggleClock");await p.waitForTimeout(250);assert.notEqual(await read("clock"),"00:00.0");
 await click("toggleClock");await click("resetClock");await emit(1224);await click("autoPour");await p.waitForTimeout(1650);assert.equal(await read("weightDisplay"),"—");await emit(1333);await p.waitForTimeout(220);await emit(1444);assert.equal(await read("clock"),"00:00.0");await p.close();
 }
 }finally{await b.close()}
})()
