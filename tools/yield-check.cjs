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

 await p.evaluate(()=>document.querySelector("#serverMass").closest("details").open=true);
 await p.evaluate(()=>{serverMass.value="180";saveServer.click()});
 const sample=async n=>{
   for(let i=0;i<11;i++){
     await p.clock.runFor(100);
     await p.evaluate(n=>frame([165,90,1,1,0,9,n>>24,n>>16,n>>8,n,0,0,0,0,0,0,0]),n);
   }
 };
 await emit(4000);await press("tare");await ack(1);await emit(0);
 await p.evaluate(()=>document.getElementById("stopOnLift").checked=true);
 await press("toggleClock");
 for(let j=0;j<10;j++)await sample(1600);
 await sample(-800);await sample(-800);
 assert.equal(await read("curveState"),"自動停止");
 await press("recordYield");
 await sample(-4000);await press("recordYield");
 assert.equal(await read("yieldLabel"),"140.0 g");
 assert.equal(await read("weightDisplay"),"160.0 g");
 assert.deepEqual(errors,[]);console.log(width,"yield OK");await p.close();
 }
 }finally{await b.close()}
})();
