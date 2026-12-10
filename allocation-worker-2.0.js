/* ENERKOM ALOKACE – OPT-2.0 – hodinový model */
"use strict";
function norm(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"")}
function num(v){const n=Number(String(v??"").trim().replace(/\s/g,"").replace(",",".").replace(/[^0-9+\-.]/g,""));return Number.isFinite(n)?n:0}
function csv(text){
 text=String(text||"").replace(/^\uFEFF/,"");const lines=text.split(/\r?\n/).filter(x=>x.trim());if(!lines.length)return[];
 const delim=lines[0].includes(";")?";":",";
 const split=line=>{const a=[];let v="",q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++}else if(c==='"')q=!q;else if(c===delim&&!q){a.push(v);v=""}else v+=c}a.push(v);return a};
 const raw=split(lines.shift()).map(x=>x.trim()),seen={};const hs=raw.map(x=>{const n=seen[x]||0;seen[x]=n+1;return n?x+"."+n:x});
 return lines.map(line=>{const a=split(line),o={};hs.forEach((h,i)=>o[h]=a[i]??"");return o});
}
function header(rows,pred){return rows.length?Object.keys(rows[0]).find(pred)||null:null}
function canonical(v){const m=String(v||"").match(/\d{18}/);return m?m[0]:String(v||"").replace(/\D/g,"")}
function periodDays(p){const [y,m]=p.split("-").map(Number);return new Date(y,m,0).getDate()}
function parseProfile(item,model,adjustments){
 const rows=csv(item.production),shares=csv(item.sharing);if(!rows.length||!shares.length)throw Error("Hodinová data "+item.period+" jsou prázdná.");
 const keys=rows.map(r=>[r[header(rows,x=>norm(x)==="datum")],r[header(rows,x=>norm(x)==="hodina")],r[header(rows,x=>norm(x)==="poradi")]].join("|"));
 const skeys=shares.map(r=>[r[header(shares,x=>norm(x)==="datum")],r[header(shares,x=>norm(x)==="hodina")],r[header(shares,x=>norm(x)==="poradi")]].join("|"));
 if(keys.length!==skeys.length||keys.some((k,i)=>k!==skeys[i]))throw Error("Výroba a sdílení nemají shodné hodinové klíče v období "+item.period+".");
 const ph=Object.keys(rows[0]),prodCols=model.sources.map(e=>ph.find(h=>h.toUpperCase()==="IN-"+e+"-D")||null),consCols=model.consumers.map(e=>ph.find(h=>h.toUpperCase()==="IN-"+e+"-O")||null);
 const sh=Object.keys(shares[0]),shareCols=model.links.map(l=>sh.find(h=>h.toUpperCase()===l.source+"-"+l.consumer)||null);
 const P=new Float64Array(rows.length*model.sources.length),C=new Float64Array(rows.length*model.consumers.length),actualPairs=new Float64Array(model.links.length),actualConsumer=new Float64Array(model.consumers.length);
 const scale=model.consumers.map(e=>adjustments[e]===undefined?1:Math.max(0,Number(adjustments[e])||0));
 for(let t=0;t<rows.length;t++){
  for(let s=0;s<model.sources.length;s++)P[t*model.sources.length+s]=prodCols[s]?Math.max(0,num(rows[t][prodCols[s]])):0;
  for(let c=0;c<model.consumers.length;c++)C[t*model.consumers.length+c]=consCols[c]?Math.max(0,-num(rows[t][consCols[c]]))*scale[c]:0;
  for(let l=0;l<model.links.length;l++)if(shareCols[l])actualPairs[l]+=Math.max(0,num(shares[t][shareCols[l]]));
  for(let c=0;c<model.consumers.length;c++)actualConsumer[c]+=C[t*model.consumers.length+c];
 }
 const dateCol=header(rows,x=>norm(x)==="datum"),days=new Set(rows.map(r=>r[dateCol])).size;
 return {period:item.period,rows:rows.length,days,monthDays:periodDays(item.period),P,C,actualPairs,actualConsumer,shareAvailable:shareCols.map(Boolean),missingSources:prodCols.filter(x=>!x).length,missingConsumers:consCols.filter(x=>!x).length,keys};
}
function buildModel(config){
 const links=config.map(x=>({source:canonical(x.source),consumer:canonical(x.consumer),priority:Math.max(1,Math.min(5,Math.round(num(x.priority)))),percent:Math.max(0,num(x.percent)),name:x.name||""})).filter(x=>x.source.length===18&&x.consumer.length===18);
 const sources=[...new Set(links.map(x=>x.source))].sort(),consumers=[...new Set(links.map(x=>x.consumer))].sort(),si=new Map(sources.map((x,i)=>[x,i])),ci=new Map(consumers.map((x,i)=>[x,i]));
 links.forEach(l=>{l.si=si.get(l.source);l.ci=ci.get(l.consumer)});
 const bySource=sources.map(()=>[]),byConsumer=consumers.map(()=>[]);links.forEach((l,i)=>{bySource[l.si].push(i);byConsumer[l.ci].push(i)});
 byConsumer.forEach(a=>a.sort((i,j)=>links[i].priority-links[j].priority||links[i].si-links[j].si));
 return prepareSimulationIndex({links,sources,consumers,bySource,byConsumer});
}
function prepareSimulationIndex(model){
 const L=model.links.length,C=model.consumers.length;
 model.linkSource=new Int32Array(L);
 model.consumerOffsets=new Int32Array(C+1);
 model.consumerLinks=new Int32Array(L);
 let cursor=0;
 for(let c=0;c<C;c++){
  model.consumerOffsets[c]=cursor;
  for(const li of model.byConsumer[c]){model.consumerLinks[cursor++]=li;model.linkSource[li]=model.links[li].si}
 }
 model.consumerOffsets[C]=cursor;
 return model;
}
function roundSourcePercents(model){
 const p=new Array(model.links.length).fill(0);
 for(const ids of model.bySource){
  const total=ids.reduce((a,i)=>a+model.links[i].percent,0),target=Math.round(total);
  if(target>100)throw Error("Součet procent zdroje "+model.links[ids[0]].source.slice(-4)+" přesahuje 100 %.");
  const exact=ids.map(i=>({i,v:total>0?model.links[i].percent*target/total:0}));let used=0;
  exact.forEach(x=>{p[x.i]=Math.floor(x.v);used+=p[x.i]});
  exact.sort((a,b)=>(b.v-Math.floor(b.v))-(a.v-Math.floor(a.v))||a.i-b.i);
  for(let k=0;k<target-used;k++)p[exact[k%exact.length].i]++;
 }
 return p;
}
function simulate(model,profile,pct,collect){
 const L=model.links.length,S=model.sources.length,C=model.consumers.length,pt=collect?new Float64Array(L):null;
 const rp=new Float64Array(S),rc=new Float64Array(C),used=new Float64Array(S);let total=0;
 for(let t=0;t<profile.rows;t++){
  for(let s=0;s<S;s++)rp[s]=profile.P[t*S+s];
  for(let c=0;c<C;c++)rc[c]=profile.C[t*C+c];
  for(let round=0;round<5;round++){
   used.fill(0);let shared=0;
   for(let c=0;c<C;c++){
    const start=model.consumerOffsets[c],end=model.consumerOffsets[c+1];
    for(let pos=start;pos<end;pos++){
     const li=model.consumerLinks[pos],si=model.linkSource[li],raw=Math.min(rc[c],rp[si]*pct[li]/100),v=Math.floor((raw+1e-9)*100)/100;
     if(v>0){rc[c]-=v;used[si]+=v;shared+=v;if(pt)pt[li]+=v}
    }
   }
   for(let s=0;s<S;s++)rp[s]=Math.max(0,rp[s]-used[s]);
   total+=shared;if(shared<0.005)break;
  }
 }
 return {total,pairTotals:pt};
}

function buildIndependentComponents(model,profiles){
 const S=model.sources.length,Cn=model.consumers.length,parent=Array.from({length:S+Cn},(_,i)=>i);
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x]}return x};
 const union=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a};
 model.links.forEach(l=>union(l.si,S+l.ci));
 const groups=new Map();
 model.links.forEach((l,i)=>{const root=find(l.si);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(i)});
 const components=[],linkComponent=new Int32Array(model.links.length);
 for(const globalLinks of groups.values()){
  const sourceIds=[...new Set(globalLinks.map(i=>model.links[i].si))],consumerIds=[...new Set(globalLinks.map(i=>model.links[i].ci))];
  const sm=new Map(sourceIds.map((x,i)=>[x,i])),cm=new Map(consumerIds.map((x,i)=>[x,i]));
  const links=globalLinks.map(i=>({...model.links[i],si:sm.get(model.links[i].si),ci:cm.get(model.links[i].ci)}));
  const bySource=sourceIds.map(()=>[]),byConsumer=consumerIds.map(()=>[]);
  links.forEach((l,i)=>{bySource[l.si].push(i);byConsumer[l.ci].push(i)});
  byConsumer.forEach(a=>a.sort((i,j)=>links[i].priority-links[j].priority||links[i].si-links[j].si));
  const subModel=prepareSimulationIndex({links,sources:sourceIds.map(i=>model.sources[i]),consumers:consumerIds.map(i=>model.consumers[i]),bySource,byConsumer});
  const subProfiles=profiles.map(p=>{
   const P=new Float64Array(p.rows*sourceIds.length),CC=new Float64Array(p.rows*consumerIds.length);
   for(let t=0;t<p.rows;t++){sourceIds.forEach((g,j)=>P[t*sourceIds.length+j]=p.P[t*S+g]);consumerIds.forEach((g,j)=>CC[t*consumerIds.length+j]=p.C[t*Cn+g])}
   return {...p,P,C:CC};
  });
  const ci=components.length;globalLinks.forEach(i=>linkComponent[i]=ci);
  components.push({globalLinks,model:subModel,profiles:subProfiles,eval:null});
 }
 return {components,linkComponent};
}
function weights(profiles,target){
 let sum=0;for(const p of profiles){const [y,m]=p.period.split("-").map(Number),[ty,tm]=target.split("-").map(Number),d=Math.abs((y*12+m)-(ty*12+tm));p.raw=(1/(1+d))*Math.pow(Math.min(1,p.days/p.monthDays),2);sum+=p.raw}
 if(!sum)throw Error("Nelze stanovit váhy historických hodinových období.");
 profiles.forEach(p=>p.weight=p.raw/sum);
}
function evaluate(model,profiles,pct,targetDays,collect){
 let score=0,all=collect?new Float64Array(model.links.length):null,production=collect?new Float64Array(model.sources.length):null;
 for(const p of profiles){
  const factor=targetDays/Math.max(1,p.days),r=simulate(model,p,pct,collect);score+=p.weight*r.total*factor;
  if(collect){for(let i=0;i<all.length;i++)all[i]+=p.weight*r.pairTotals[i]*factor;
   for(let t=0;t<p.rows;t++)for(let s=0;s<model.sources.length;s++)production[s]+=p.weight*p.P[t*model.sources.length+s]*factor}
 }
 return {score,pairTotals:all,sourceProduction:production};
}
async function run(payload){
 const model=buildModel(payload.currentConfig||[]);if(!model.links.length)throw Error("Aktuální sestava neobsahuje platné vazby.");
 const adjustments=payload.consumerAdjustments||{};
 const profiles=(payload.history||[]).map(x=>parseProfile(x,model,adjustments));if(profiles.length!==6)throw Error("OPT-2.0 vyžaduje přesně šest dostupných hodinových období; načteno "+profiles.length+".");
 weights(profiles,payload.targetMonth);
 const pct=roundSourcePercents(model),initial=evaluate(model,profiles,pct,periodDays(payload.targetMonth),true);
 const coefficient=new Float64Array(model.links.length),coefficientWeight=new Float64Array(model.links.length),consumerSize=new Float64Array(model.consumers.length);
 profiles.forEach(p=>{
  const sourceTotals=new Float64Array(model.sources.length),consumerTotals=new Float64Array(model.consumers.length);
  for(let t=0;t<p.rows;t++){for(let s=0;s<model.sources.length;s++)sourceTotals[s]+=p.P[t*model.sources.length+s];for(let c=0;c<model.consumers.length;c++)consumerTotals[c]+=p.C[t*model.consumers.length+c]}
  for(let i=0;i<model.links.length;i++)if(p.shareAvailable[i]){const l=model.links[i],production=sourceTotals[l.si];if(production>0){coefficient[i]+=p.weight*(p.actualPairs[i]/production);coefficientWeight[i]+=p.weight}}
  for(let c=0;c<model.consumers.length;c++)consumerSize[c]+=p.weight*consumerTotals[c]/Math.max(1,p.days)*periodDays(payload.targetMonth);
 });
 const coefficientEstimated=new Array(model.links.length).fill(false);
 const known=Array.from(coefficient).filter((v,i)=>coefficientWeight[i]>0).sort((a,b)=>a-b),globalMedian=known.length?known[Math.floor(known.length/2)]:0;
 for(let i=0;i<model.links.length;i++){
  if(coefficientWeight[i]>0)coefficient[i]/=coefficientWeight[i];
  else{const sameSource=model.bySource[model.links[i].si].filter(j=>coefficientWeight[j]>0).map(j=>coefficient[j]).sort((a,b)=>a-b);coefficient[i]=sameSource.length?sameSource[Math.floor(sameSource.length/2)]:globalMedian;coefficientEstimated[i]=true}
 }
 const sortedSizes=Array.from(consumerSize).filter(x=>x>0).sort((a,b)=>a-b),medianSize=sortedSizes.length?sortedSizes[Math.floor(sortedSizes.length/2)]:1;
 const sizeFactor=consumerSize.map(x=>x>0?Math.pow(medianSize/x,0.02):1);
 let current=pct.slice(),currentEval=initial,moves=0,evaluations=0,rounds=0;
 const EPS=0.000001,stepSizes=[5,2,1];
 const decomposition=buildIndependentComponents(model,profiles);
 decomposition.components.forEach(comp=>{comp.eval=evaluate(comp.model,comp.profiles,comp.globalLinks.map(i=>current[i]),periodDays(payload.targetMonth),true)});
 let sweepImproved=true;
 while(sweepImproved){
  sweepImproved=false;
  for(const step of stepSizes){
   while(true){
    const candidates=[];
    for(let s=0;s<model.sources.length;s++){
     const ids=model.bySource[s];
     if(ids.length<2)continue;
     const efficiency=ids.map(i=>({i,e:(currentEval.pairTotals[i]/Math.max(1,current[i]))*sizeFactor[model.links[i].ci],h:coefficient[i]}));
     const donors=efficiency.filter(x=>current[x.i]>=step);
     const recipients=efficiency.filter(x=>current[x.i]+step<=100);
     for(const d of donors)for(const r of recipients){
      if(d.i===r.i)continue;
      candidates.push({from:d.i,to:r.i,gap:r.e-d.e,hGap:r.h-d.h});
     }
    }
    candidates.sort((a,b)=>b.gap-a.gap||b.hGap-a.hGap||a.from-b.from||a.to-b.to);
    let accepted=null;
    for(const candidate of candidates){
     const next=current.slice();
     next[candidate.from]-=step;next[candidate.to]+=step;
     const compIndex=decomposition.linkComponent[candidate.from],comp=decomposition.components[compIndex];
     const test=evaluate(comp.model,comp.profiles,comp.globalLinks.map(i=>next[i]),periodDays(payload.targetMonth),false);evaluations++;
     if(test.score>comp.eval.score+EPS){accepted={percent:next,compIndex};break}
     if(evaluations%10===0){
      postMessage({type:"progress",percent:72,status:"Prověřuji další možnosti optimalizace",detail:"Krok "+step+" procentních bodů · prověřeno "+evaluations+" variant · přijato "+moves+" zlepšujících přesunů."});
      await new Promise(resolve=>setTimeout(resolve,0));
     }
    }
    if(!accepted)break;
    current=accepted.percent;
    const changedComp=decomposition.components[accepted.compIndex],previousCompEval=changedComp.eval;
    changedComp.eval=evaluate(changedComp.model,changedComp.profiles,changedComp.globalLinks.map(i=>current[i]),periodDays(payload.targetMonth),true);
    currentEval.score+=changedComp.eval.score-previousCompEval.score;
    changedComp.globalLinks.forEach((globalIndex,localIndex)=>{currentEval.pairTotals[globalIndex]=changedComp.eval.pairTotals[localIndex]});
    moves++;rounds++;sweepImproved=true;
    postMessage({type:"progress",percent:Math.min(88,45+Math.round(40*(1-Math.exp(-evaluations/120)))),status:"Optimalizuji celé propojení ENERKOM",detail:"Přijat zlepšující přesun č. "+moves+" · krok "+step+" procentních bodů · prověřeno "+evaluations+" variant."});
    await new Promise(resolve=>setTimeout(resolve,0));
   }
  }
 }
 const final=evaluate(model,profiles,current,periodDays(payload.targetMonth),true),values=model.links.map((l,i)=>({
  source:l.source,ean:l.consumer,name:l.name,priority:l.priority,currentPercent:pct[i],percent:current[i],
  simulatedKwh:final.pairTotals[i],baselineSimulatedKwh:initial.pairTotals[i],deltaKwh:final.pairTotals[i]-initial.pairTotals[i],
  allocatedKwh:final.sourceProduction[l.si]*current[i]/100,historicalCoefficient:coefficient[i],historicalCoefficientEstimated:coefficientEstimated[i]
 }));
 const sourceProduction={};model.sources.forEach((s,i)=>sourceProduction[s]=final.sourceProduction[i]);
 return {targetMonth:payload.targetMonth,algorithmVersion:"EDC-HOURLY-OPT-2.0",baselineKwh:initial.score,optimizedKwh:final.score,gainKwh:final.score-initial.score,gainPercent:initial.score?100*(final.score-initial.score)/initial.score:0,moves,evaluations,rounds,search:{method:"globální greedy přesuny po přesně oddělených nezávislých komponentách; pokračuje do vyčerpání zlepšujících tahů",stepSizes:[5,2,1],moveLimit:null,sizeBias:"plynulá mocninná preference podle velikosti odběru, exponent 0,02",pairCoefficient:"vážený historický podíl skutečného sdílení dvojice na výrobě jejího zdroje"},sources:model.sources.length,rows:model.links.length,values,sourceProduction,historical:profiles.map(p=>({period:p.period,days:p.days,rows:p.rows,weight:p.weight,missingSources:p.missingSources,missingConsumers:p.missingConsumers})),warnings:["Individuální historický koeficient vazby je vážený podíl skutečného sdílení této dvojice na výrobě jejího zdroje; vazby bez historického sloupce dostávají označený odhad z ostatních vazeb stejného zdroje.","Historicky chybějící výrobní nebo odběrové sloupce se považují za nedostupná data daného období, nikoli za důkaz trvalé nulové výroby či spotřeby.","Výsledek je lokální optimum dosažené přesuny po 1 procentním bodu, nikoli matematický důkaz globálního optima."]};
}
self.onmessage=async e=>{if(!e.data||e.data.type!=="run")return;try{postMessage({type:"progress",percent:8,status:"Načítám hodinový model OPT-2.0",detail:"Zpracovávám šest období, aktuální sestavu a ručně upravené spotřeby."});const r=await run(e.data.payload);postMessage({type:"progress",percent:92,status:"Kontroluji výsledné alokace",detail:"Ověřuji součty procent na všech zdrojích."});const sums={};r.values.forEach(v=>sums[v.source]=(sums[v.source]||0)+v.percent);for(const s in sums)if(sums[s]>100)throw Error("Součet alokací zdroje "+s.slice(-4)+" překročil 100 %.");postMessage({type:"done",result:r})}catch(err){postMessage({type:"error",message:err&&err.message||String(err)})}};
