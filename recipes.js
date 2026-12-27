import {mountPours,validatePours,describePours} from "./pours.js?v=29";
export function mountRecipes({calculate, currentGoal, applyGoal, configureFields, canApply}) {
  const panel = document.createElement("details");
  panel.id = "recipes";
  panel.innerHTML = `
    <summary style="padding:12px 0;font-size:1rem;font-weight:700;cursor:pointer;overflow-wrap:anywhere">レシピ　<span id="recipeActive"></span></summary>
    <div class="recipeGrid">
      <label>保存済みレシピ<select id="recipeList"></select></label>
      <div id="recipeInfo" style="white-space:pre-line;overflow-wrap:anywhere"></div>
      <div class="button-row" id="recipeActions">
        <button class="button button-primary" id="useRecipe">このレシピを使う</button>
        <button class="button button-secondary" id="editRecipe">編集</button>
        <button class="button button-secondary" id="deleteRecipe">削除</button>
      </div>
      <button class="button button-secondary" id="newRecipe">＋ 現在の目標から新規登録</button>
      <form id="recipeForm" hidden>
        <div class="recipeGrid">
          <label>レシピ名<input name="titleText" required maxlength="60" placeholder="例　ムゲッチ 2投"></label>
          <label>指定方法<select name="method"><option value="water">注湯量を直接指定</option><option value="ratio">比率から計算</option></select></label>
          <div class="targetFields">
            <label>豆量（g）<input name="beans" type="number" inputmode="decimal" min="0.1" max="1094.1" step="0.1" required></label>
            <label><span id="recipeUnit"></span><input name="value" type="number" inputmode="decimal" required></label>
          </div>
          <strong id="recipePreview" aria-live="polite"></strong>
          <label>ドリッパー（任意）<input name="dripper" maxlength="50"></label>
          <label>湯温（℃・任意）<input name="temp" type="number" inputmode="decimal" min="0" max="100" step="0.1"></label>
          <label>挽き目（任意）<input name="grind" maxlength="60"></label>
          <label>メモ（任意）<textarea name="memo" maxlength="1000" rows="3" placeholder="蒸らし時間や注ぎ方など"></textarea></label>
          <div class="button-row"><button class="button button-primary" id="saveRecipe" type="submit">保存</button>
          <button class="button button-secondary" id="cancelRecipe" type="button">キャンセル</button></div>
        </div>
      </form>
      <strong role="status" id="recipeStatus"></strong>
      <small>この端末のブラウザに保存します。端末間の同期はありません。</small>
    </div>`;
  const style = document.createElement("style");
  style.textContent = `
    #recipes .recipeGrid {display:grid;gap:12px;grid-template-columns:minmax(0,1fr);font-size:.92rem}
    #recipes :is(input,select,textarea) {box-sizing:border-box;width:100%;min-width:0;font:inherit;font-size:16px;padding:10px;min-height:48px;border:1px solid var(--border,var(--line));border-radius:10px;color:inherit;background:var(--paper,white)}
    #recipes [hidden]{display:none}
    #recipes label {display:grid;gap:4px;min-width:0;font-size:.9rem}
    #recipes .targetFields {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    #recipes #recipeStatus:empty {display:none}
    #recipes button {overflow-wrap:anywhere}
  `;
  panel.append(style);
  document.getElementById("targetEditor").before(panel);
  const el = id => document.getElementById(id);
  const list = el("recipeList"), form = el("recipeForm"), fields = form.elements;
  const status = el("recipeStatus"), key = "dot:recipes:1";
  let recipes = [], editing = null, raw;
  const plan=mountPours(form,preview);
  const optional = ["dripper","temp","grind","memo"];
  const selected = () => recipes.find(r=>r.id===list.value);
  const describe = g => "豆 "+g.beans+" g　／　目標 "+(g.target/10).toFixed(1)+" g　／　1 : "+
    (g.method==="ratio" ? g.value : Number((g.target/g.d).toFixed(2)));
  function render() {
    const item = selected(), goal = currentGoal();
    const active = recipes.find(r=>r.id===goal.recipeId);
    el("recipeActive").textContent = active ? active.name + (["beans","method","value"].some(k=>active[k]!==goal[k]) || JSON.stringify(active.pours??[])!==JSON.stringify(goal.pours??[]) ? "（変更前の設定）" : "") : recipes.length+" 件";
    el("recipeInfo").textContent = item ? [describe(calculate(item)),describePours(item.pours??[]),item.dripper,
      item.temp && item.temp+" ℃",item.grind && "挽き目 "+item.grind,item.memo].filter(Boolean).join("\n") : "現在の豆量と目標から登録できます。";
    el("recipeActions").hidden = !item || !form.hidden;
    el("newRecipe").hidden = !form.hidden;
    list.disabled = !form.hidden || !recipes.length;
  }
  function refresh(id) {
    list.replaceChildren(...recipes.map(r=>new Option(r.name,r.id)));
    if (!recipes.length) list.add(new Option("未登録",""));
    if (recipes.some(r=>r.id===id)) list.value=id;
    form.hidden=true;
    render();
  }
  function store(next) {
    try {
      if (localStorage.getItem(key)!==raw) {
        status.textContent="別の画面で変更されました。再読み込みしてください。";
        return false;
      }
      const json=JSON.stringify(next);
      localStorage.setItem(key,json);
      raw=json;
      recipes=next;
      return true;
    } catch {
      status.textContent="端末に保存できません。ブラウザの保存設定や空き容量を確認してください。";
      return false;
    }
  }
  try {
    raw=localStorage.getItem(key);
    const data=raw===null ? [] : JSON.parse(raw);
    if (!Array.isArray(data) || data.some(r=>!r || typeof r.name!=="string" || typeof r.id!=="string" || !calculate(r) || validatePours(r.pours??[],calculate(r).target))) throw Error();
    recipes=data;
  } catch {
    status.textContent="保存データを読めません。上書き防止のため登録を停止しています。";
    el("newRecipe").disabled=true;
  }
  function preview() {
    const goal=calculate({method:fields.method.value,beans:fields.beans.valueAsNumber,value:fields.value.valueAsNumber});
    el("recipePreview").textContent=goal ? describe(goal) : "豆量と目標を確認してください。";
    plan.read(goal?.target);
    return goal;
  }
  function open(item) {
    editing=item?.id ?? null;
    const g=item ?? currentGoal();
    fields.titleText.value=item?.name ?? "";
    fields.method.value=g.method;
    configureFields(fields.method,fields.value,el("recipeUnit"));
    fields.beans.value=g.beans;
    fields.value.value=g.value;
    for(const k of optional) fields[k].value=item?.[k] ?? "";
    plan.load(g.pours??[]);
    form.hidden=false;
    status.textContent="";
    el("saveRecipe").textContent=item?"変更を保存":"登録する";
    render();
    preview();
    fields.titleText.focus();
  }
  fields.method.onchange=()=>{
    const n=fields.value.valueAsNumber, d=fields.beans.valueAsNumber;
    configureFields(fields.method,fields.value,el("recipeUnit"));
    if (n>0 && d>0) fields.value.value=fields.method.value==="ratio"?(n/d).toFixed(2):(n*d).toFixed(1);
    preview();
  };
  form.oninput=()=>{status.textContent="";preview();};
  el("newRecipe").onclick=()=>open(null);
  el("editRecipe").onclick=()=>open(selected());
  el("cancelRecipe").onclick=()=>{status.textContent="";refresh(list.value);};
  list.onchange=()=>{status.textContent="";render();};
  form.onsubmit=e=>{
    e.preventDefault();
    const name=fields.titleText.value.trim(), g=preview();
    if (!name || !g) {status.textContent="レシピ名と目標を確認してください。";return;}
    if(recipes.some(r=>r.id!==editing && r.name===name)) {status.textContent="同じ名前が登録されています。別の名前を入力してください。";return;}
    const item={id:editing ?? (crypto.randomUUID?.() ?? Date.now().toString(36)),name,method:g.method,beans:g.beans,value:g.value};
    const {pours,error}=plan.read(g.target);
    if (error) {status.textContent=error;el("pourTotal").scrollIntoView({block:"center"});return;}
    item.pours=pours;
    for(const k of optional) item[k]=fields[k].value.trim();
    if (!store(editing ? recipes.map(r=>r.id===editing?item:r) : [...recipes,item])) return;
    refresh(item.id);
    status.textContent="保存しました。「このレシピを使う」で抽出目標に反映します。";
  };
  el("deleteRecipe").onclick=()=>{
    const item=selected();
    if (!item || !confirm("「"+item.name+"」を削除しますか？ 現在の抽出目標は維持されます。")) return;
    if (store(recipes.filter(r=>r.id!==item.id))) {refresh();status.textContent="削除しました。";}
  };
  el("useRecipe").onclick=()=>{
    if (!canApply()) {
      status.textContent="待機を取り消すか、抽出後にリセットしてから選択してください。";
      return;
    }
    const item=selected();
    if (!item) return;
    applyGoal({...calculate(item),recipeId:item.id,pours:item.pours??[]});
    status.textContent="";
    panel.open=false;
  };
  refresh(currentGoal().recipeId);
  return () => { if (form.hidden) refresh(currentGoal().recipeId); else render(); };
}
