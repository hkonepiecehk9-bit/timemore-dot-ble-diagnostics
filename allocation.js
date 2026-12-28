// Round cumulative boundaries so that the final total is always exact.
export function allocate(weights,total) {
  const sum=weights.reduce((a,b)=>a+b,0);
  let running=0,previous=0;
  return weights.map(weight=>{
    running+=weight;
    const end=Math.round(running*total/sum);
    const part=end-previous;
    previous=end;
    return part;
  });
}
export function scaledRecipe(item,beans,calculate) {
  const original=calculate(item);
  const dose=Math.round(beans*10);
  if (!original || !Number.isFinite(beans) || beans<=0 || Math.abs(dose-beans*10)>1e-7) return null;
  const value=item.method==="water"?Math.round(original.target*dose/original.d)/10:item.value;
  const next=calculate({method:item.method,value,beans});
  if (!next) return null;
  const rows=item.pours??[];
  const weights=rows.map(r=>r.share??r.tenths);
  const amounts=allocate(weights,next.target);
  if (amounts.some(n=>!Number.isSafeInteger(n)||n<=0)) return null;
  return {...next,recipeId:item.id,pours:rows.map((r,i)=>({...r,tenths:amounts[i]}))};
}

export function amountsFor(values,mode,target) {
  if(mode==="total") return values.map((v,i)=>v-(values[i-1]??0));
  if(mode==="percent"){
    let total=0,prev=0;
    return values.map(v=>{
      total+=v;
      const end=Math.round(total*target/10000);
      const n=end-prev;
      prev=end;
      return n;
    });
  }
  return values;
}
