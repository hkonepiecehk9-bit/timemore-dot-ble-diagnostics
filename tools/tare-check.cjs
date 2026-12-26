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
 const d=new EventTarget();d.name="TIMEMORE_Dot";d.gatt={connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async uuid=>uuid.startsWith("0000fff2")?{writeValueWithoutResponse:async data=>{(window.queries??=[]).push([...data])}}:c})})};
 Object.defineProperty(navigator,"bluetooth",{value:{requestDevice:async()=>d}});
 window.frame=bytes=>{c.value=new DataView(Uint8Array.from(bytes).buffer);c.dispatchEvent(new Event("characteristicvaluechanged"))};
 window.power=n=>{c.value=new DataView(Uint8Array.from([165,90,2,5,0,2,1,n,0,0]).buffer);c.dispatchEvent(new Event("characteristicvaluechanged"))};
 window.emit=n=>{c.value=new DataView(Uint8Array.from([165,90,1,1,0,9,0,0,n>>8,n&255,0,0,0,0,0,0,0]).buffer);c.dispatchEvent(new Event("characteristicvaluechanged"))};
 });
 await p.goto("https://localhost/");
 const click=id=>p.click("#"+id),read=id=>p.textContent("#"+id),emit=n=>p.evaluate(n=>window.emit(n),n);


 await p.clock.install();
 await p.reload();
 await click("connectButton");
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+500)));
 const press=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const ack=n=>p.evaluate(n=>window.frame([165,90,3,13,0,1,n,0,0]),n);
 await emit(500);
 assert.equal(await p.evaluate(()=>queries.length),2);
 await press("tare");
 assert.deepEqual(await p.evaluate(()=>queries[2]),[165,90,3,13,0,0,100,209]);
 assert.ok(await p.isDisabled("#tare"));
 await ack(0);
 assert.match(await read("tareResult"),/失敗/);
 await press("autoPour");
 for(let i=0;i<4;i++){await p.clock.runFor(900);await emit(500)}
 assert.match(await read("tareResult"),/応答がありません/);
 await press("tare");
 await ack(1);
 await emit(500);
 assert.equal(await read("weightDisplay"),"—");
 await emit(0);
 assert.equal(await read("weightDisplay"),"0.0 g");
 await p.evaluate(()=>frame([165,90,1,1,0,9,255,255,254,12,0,0,0,0,0,0,0]));
 assert.equal(await read("weightDisplay"),"-50.0 g");
 await emit(150);
 await press("autoPour");
 await emit(0);
 assert.ok(await p.isDisabled("#autoPour"));
 await ack(1);
 await emit(0);
 assert.equal(await read("clock"),"3");
 assert.ok(await p.isDisabled("#toggleClock"));
 for(const value of ["2","1","00:00.0"]){
   await p.clock.runFor(1000);await emit(0);
   assert.equal(await read("clock"),value);
 }
 assert.match(await read("pourHint"),/注湯待ち/);
 await emit(10);await p.clock.runFor(220);await emit(25);
 assert.equal(await read("toggleClock"),"一時停止");
 assert.equal(await read("weightDisplay"),"2.5 g");
 await press("toggleClock");await press("resetClock");
 await press("autoPour");
 await ack(1);await emit(0);
 await press("autoPour");
 assert.equal(await read("clock"),"00:00.0");
 await press("autoPour");await ack(1);await emit(0);
 await press("disconnectButton");
 await p.clock.runFor(3200);
 assert.equal(await read("clock"),"00:00.0");
 assert.doesNotMatch(await read("pourHint"),/注湯待ち/);
 assert.equal(await p.isDisabled("#tareMode"),false);
 assert.equal(await read("weightDisplay"),"—");
 assert.deepEqual(errors,[]);
 console.log(width,"tare OK");
 await p.close();
 }
 }finally{await b.close()}
})()
