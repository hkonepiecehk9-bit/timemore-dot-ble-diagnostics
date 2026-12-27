const {chromium}=require("playwright"), assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"msedge",headless:true});
 try {
 for(const width of [390,744]){
  const p=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block"});
  p.setDefaultTimeout(2400);
  const errors=[];
  p.on("pageerror",e=>{errors.push(e.message);console.log(e.message)});
  await p.route("https://localhost/**",r=>r.fulfill({path:new URL(r.request().url()).pathname.slice(1)||"index.html"}));
  await p.goto("https://localhost/");
  const click=id=>p.click("#"+id), read=id=>p.textContent("#"+id);
  const fill=(key,v)=>p.fill('#recipeForm [name="'+key+'"]',v);
  const show=()=>p.click("#recipes summary");

  await p.evaluate(()=>localStorage.setItem("dot:recipes:1",JSON.stringify([{id:"legacy",name:"旧版",method:"water",beans:13,value:187}])));
  await p.reload();await show();await click("editRecipe");
  await click("addPour");
  const fields=p.locator("#pourRows input");
  await fields.nth(2).fill("54.1");await click("addPour");
  await fields.nth(4).fill("0");await fields.nth(5).fill("132.8");
  await click("saveRecipe");assert.match(await read("pourTotal"),/昇順/);
  await fields.nth(4).fill("60");assert.ok(await fields.nth(4).evaluate(e=>!e.validity.valid));
  await fields.nth(4).fill("2");await click("saveRecipe");
  assert.match(await read("pourTotal"),/残り 0.1 g/);
  await fields.nth(5).fill("132.9");
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
  await click("saveRecipe");await click("useRecipe");await p.reload();
  assert.match(await read("pourGuide"),/54.1 g.*0:02/);
  await click("toggleClock");await p.waitForTimeout(2200);
  assert.match(await read("pourGuide"),/187.0 g/);
  await click("toggleClock");await click("resetClock");
  assert.match(await read("pourGuide"),/54.1 g/);
  await show();await click("editRecipe");
  assert.equal(await fields.nth(5).inputValue(),"132.9");
  await p.locator("#pourRows button").last().click();
  await p.locator("#pourRows button").first().click();
  await click("saveRecipe");await click("useRecipe");
  assert.ok(await p.isHidden("#pourGuide"));
  assert.deepEqual(errors,[]);console.log(width,"pour plan OK");await p.close();
 }
 }finally{await browser.close()}
})();
