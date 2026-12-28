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
  await show();await click("newRecipe");
  await fill("titleText","テスト A");await fill("beans","13");await fill("value","187");
  await fill("temp","93.5");await fill("grind","18");await fill("dripper","テスト器具");
  await fill("memo","<b>確認</b>");await click("saveRecipe");
  assert.match(await read("recipeInfo"),/187.0 g.*\nテスト器具\n93.5 ℃\n挽き目 18\n<b>確認/);
  assert.equal(await read("goalLabel"),"目標総注湯量 230.0 g");
  await click("newRecipe");await fill("titleText","テスト A");await click("saveRecipe");
  assert.match(await read("recipeStatus"),/同じ名前/);
  await fill("titleText","テスト B");await p.selectOption("#recipeForm [name=method]","ratio");
  await fill("beans","15");await fill("value","16");await click("saveRecipe");
  await click("useRecipe");await p.reload();
  assert.equal(await read("goalLabel"),"目標総注湯量 240.0 g");
  assert.equal(await read("recipeActive"),"テスト B");
  await show();await click("editRecipe");await fill("beans","20");
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
  await click("saveRecipe");
  assert.equal(await read("goalLabel"),"目標総注湯量 240.0 g");
  await click("useRecipe");assert.equal(await read("goalLabel"),"目標総注湯量 320.0 g");
  await click("toggleClock");await show();await p.selectOption("#recipeList",{index:0});
  await click("useRecipe");assert.match(await read("recipeStatus"),/リセット/);
  await click("toggleClock");await click("resetClock");await click("useRecipe");
  assert.equal(await read("goalLabel"),"目標総注湯量 187.0 g");
  await show();p.once("dialog",d=>d.dismiss());await click("deleteRecipe");
  assert.equal(await p.locator("#recipeList option").count(),2);
  p.once("dialog",d=>d.accept());await click("deleteRecipe");await p.reload();await show();
  assert.equal(await p.locator("#recipeList option").count(),1);
  assert.equal(await read("goalLabel"),"目標総注湯量 187.0 g");
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error("quota")}});
  await click("newRecipe");await fill("titleText","容量不足");await click("saveRecipe");
  assert.match(await read("recipeStatus"),/保存できません/);
  assert.deepEqual(errors,[]);
  console.log(width,"recipes OK");await p.close();
 }
 }finally{await browser.close()}
})();
