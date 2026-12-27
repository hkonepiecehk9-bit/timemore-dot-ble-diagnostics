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
