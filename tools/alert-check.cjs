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
 window.tones=[];
 const start=OscillatorNode.prototype.start;
 OscillatorNode.prototype.start=function(...args){ start.apply(this,args);window.tones.push(this.frequency.value); };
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


 await p.evaluate(()=>{localStorage.setItem("dot:goalSound:1","off");localStorage.setItem("dot:countdown","off")});
 await p.evaluate(()=>localStorage.setItem("dot:target:1",JSON.stringify({method:"water",beans:11,value:160,pours:[{at:0,tenths:400},{at:5,tenths:1200}]})));
 await p.clock.install();
 await p.reload();await p.selectOption("#tareMode","app");
 await click("connectButton");
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+500)));
 const press=id=>p.evaluate(id=>document.getElementById(id).click(),id);
 const sounds=()=>p.evaluate(()=>window.tones);
 await emit(1000);await press("autoPour");
 assert.equal(await read("clock"),"3");
 for(let i=0;i<3;i++){await p.clock.runFor(1000);await emit(1000)}
 assert.deepEqual(await sounds(),[587]);
 await emit(1010);await p.clock.runFor(200);await emit(1030);
 await emit(1400);await emit(1399);await emit(1420);
 assert.deepEqual(await sounds(),[587,880]);
 await press("toggleClock");
 for(let i=0;i<6;i++){await p.clock.runFor(1000);await emit(1420)}
 assert.deepEqual(await sounds(),[587,880]);
 await press("toggleClock");
 for(let i=0;i<5;i++){await p.clock.runFor(1000);await emit(1420)}
 assert.match(await read("pourGuide"),/118.0 g/);
 assert.deepEqual(await sounds(),[587,880,587]);
 await emit(2601);await emit(2600);
 assert.deepEqual(await sounds(),[587,880,587,880]);
 assert.equal(await read("toggleClock"),"一時停止");
 assert.deepEqual(errors,[]);
 console.log(width,"alerts OK");
 await p.close();
 }
 }finally{await b.close()}
})();
