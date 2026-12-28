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
 await p.selectOption("#tareMode","app");
 const click=id=>p.click("#"+id),read=id=>p.textContent("#"+id),emit=n=>p.evaluate(n=>window.emit(n),n);


 await p.clock.install();
 await p.reload();
 await p.selectOption("#tareMode","app");
 await click("connectButton");
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+500)));
 const sample=async(n,r)=>{
   await p.clock.runFor(100);
   await p.evaluate(([n,r])=>window.frame([165,90,1,1,0,9,0,0,n>>8,n&255,r>>8,r&255,0,0,0,0,0]),[n,r]);
 };
 await sample(1000,0);
 await p.evaluate(()=>document.querySelector("#autoPour").click());
 for(let i=0;i<30;i++){await p.clock.runFor(100);await emit(1000)}
 for(let i=1;i<=21;i++) await sample(1000+i*5,62);
 assert.equal(await read("flowDot"),"6.2");
 assert.equal(await read("flowApp"),"5.0");
 assert.equal(await read("flowDiff"),"+1.2");
 assert.equal(await read("rateDisplay"),"6.2 g/s");
 assert.equal(await read("rateSource"),"Dot 本体");
 await sample(1110,1000);
 assert.equal(await read("rateDisplay"),"5.0 g/s");
 assert.equal(await read("rateSource"),"アプリ算出値");
 assert.equal(await read("flowDiff"),"—");
 await sample(1115,41);
 assert.equal(await read("rateDisplay"),"4.1 g/s");
 assert.equal(await read("rateSource"),"Dot 本体");
 assert.equal(await read("flowDiff"),"-0.9");
 await sample(1120,310);
 await sample(1125,62);
 await p.evaluate(()=>document.querySelector("#toggleClock").click());
 assert.match(await read("flowStats"),/比較 23 点/);
 await sample(1130,0);
 assert.equal(await read("rateDisplay"),"0.0 g/s");
 assert.equal(await read("rateSource"),"Dot 本体");
 assert.equal(await read("flowDot"),"6.2");
 await p.evaluate(()=>{
   const c=document.querySelector("#curve");
   c.dispatchEvent(new MouseEvent("click",{clientX:c.getBoundingClientRect().left+40}));
   document.querySelector("#compareDetails").open=true;
   document.querySelector("#copyFlows").click();
 });
 assert.equal(await read("flowApp"),"0.5");
 const lines=(await p.inputValue("#flowText")).split("\n");
 assert.equal(lines.length,26);
 assert.equal(lines[1],"0,0.5,6.2,0.500,5.700,1");
 assert.equal(lines[11],"1000,5.5,6.2,5.000,1.200,1");
 assert.equal(lines[24],"2300,12.0,31.0,5.000,26.000,0");
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
 await p.evaluate(()=>document.querySelector("#resetClock").click());
 assert.ok(await p.isDisabled("#copyFlows"));
 assert.deepEqual(errors,[]);
 console.log(width,"flow comparison OK");
 await p.close();
 }
 }finally{await b.close()}
})()
