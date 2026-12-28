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

  await show();await click("newRecipe");await fill("titleText","試験");await fill("beans","10");await fill("value","160");
  await p.selectOption("#pourMode","percent");
  const nums=p.locator("#pourRows input");
  await click("addPour");await nums.nth(2).fill("25");await click("addPour");
  await nums.nth(3).fill("1");await nums.nth(4).fill("0");await nums.nth(5).fill("74");
  await click("saveRecipe");assert.match(await read("pourTotal"),/99%/);
  await nums.nth(5).fill("75");
  await p.selectOption("#pourMode","total");
  assert.equal(await nums.nth(5).inputValue(),"160");
  await p.selectOption("#pourMode","each");
  assert.equal(await nums.nth(5).inputValue(),"120");
  await p.selectOption("#pourMode","percent");
  await click("saveRecipe");await click("useRecipe");
  await p.click("#dailyRecipe summary");await p.fill("#dailyDose","15");
  assert.match(await read("dailyPlan"),/60.0 g.*\n.*180.0 g/);
  await click("applyDose");await p.reload();
  assert.equal(await read("goalLabel"),"目標総注湯量 240.0 g");
  assert.match(await read("pourGuide"),/60.0 g/);
  await show();await click("editRecipe");
  assert.equal(await p.inputValue("#recipeForm [name=beans]"),"10");
  assert.equal(await nums.nth(2).inputValue(),"25");
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
  assert.deepEqual(errors,[]);console.log(width,"dose OK");await p.close();
 }
 }finally{await browser.close()}
})();
