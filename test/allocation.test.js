import test from "node:test";
import assert from "node:assert/strict";
import {allocate,scaledRecipe,amountsFor} from "../allocation.js";
import {coffeeMass} from "../yield.js";
const calculate=g=>({...g,d:Math.round(g.beans*10),target:Math.round(g.value*10*(g.method==="ratio"?g.beans:1))});
test("累計・個別・割合で同じ配分",()=>{
  for (const [mode,values] of [["total",[400,1000,1600]],["each",[400,600,600]],["percent",[2500,3750,3750]]])
    assert.deepEqual(amountsFor(values,mode,1600),[400,600,600]);
});
test("直接指定の元比率を維持し端数を累計で処理",()=>{
  const item={method:"water",value:187,beans:13,pours:[{at:0,tenths:540},{at:55,tenths:1330}]};
  assert.equal(scaledRecipe(item,26,calculate).target,3740);
  for(let n=100;n<500;n++){
    const dose=scaledRecipe(item,n/10,calculate);
    assert.equal(dose.pours[0].at,0);
    assert.equal(dose.pours[1].at,55);
    assert.equal(dose.pours[0].tenths+dose.pours[1].tenths,dose.target);
  }
  assert.equal(item.beans,13);
  assert.deepEqual(allocate([2500,7500],2400),[600,1800]);
});
test("本体TareとアプリTareの出来上がり量、負の結果を拒否",()=>{
 assert.equal(coffeeMass(-800,-4000,1800),1400);
 assert.equal(coffeeMass(3200,0,1800),1400);
 assert.equal(coffeeMass(900,0,1800),null);
});
