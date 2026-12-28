import test from "node:test";
import assert from "node:assert/strict";
import {guideText,validatePours,describePours} from "../pours.js";
const rows=[{at:0,tenths:541},{at:65,tenths:1329}];
test("注湯予定の時刻境界と累計",()=>{
  assert.equal(validatePours(rows,1870),"");
  assert.match(guideText(rows,64),/54.1 g.*1:05/);
  assert.match(guideText(rows,65),/2\/2投.*187.0 g/);
  assert.match(describePours(rows),/132.9 g.*187.0 g/);
  assert.equal(guideText(undefined,0),"");
  assert.equal(validatePours([],100),"");
});
test("不足、超過、時刻重複、逆順、ゼロ量",()=>{
  assert.match(validatePours(rows,1871),/残り 0.1 g/);
  assert.match(validatePours(rows,1869),/0.1 g 超過/);
  assert.match(validatePours([rows[0],rows[0]],1082),/昇順/);
  assert.match(validatePours([...rows].reverse(),1870),/昇順/);
  assert.match(validatePours([{at:0,tenths:0}],1),/湯量/);
});

import {pourState,createPourAlerts} from "../pours.js";
test("2投、累計補正、時刻・重量の重複抑制",()=>{
 const cue=createPourAlerts();
 const tick=(t,w)=>cue(pourState(rows,t,w),w,1870);
 assert.equal(tick(0,0),"start");
 assert.equal(tick(0,7),undefined);
 assert.equal(tick(10,560),"goal");
 assert.equal(tick(11,539),undefined);
 assert.equal(tick(12,541),undefined);
 assert.equal(tick(65,560),"start");
 assert.equal(pourState(rows,65,560).remaining,1310);
 assert.equal(tick(74,1872),"goal");
 assert.equal(tick(75,1870),undefined);
});
test("早期の最終到達と、各投未設定のレシピ",()=>{
 for(const plan of [rows,undefined]){
 const cue=createPourAlerts();
 assert.equal(cue(pourState(plan,0,1870),1870,1870),"goal");
 assert.equal(cue(pourState(plan,65,1850),1850,1870),undefined);
 }
});
