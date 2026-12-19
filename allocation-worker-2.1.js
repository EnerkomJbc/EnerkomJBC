/* ENERKOM ALOKACE – OPT-2.0 – hodinový model */
"use strict";
function norm(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"")}
function num(v){const n=Number(String(v??"").trim().replace(/\s/g,"").replace(",",".").replace(/[^0-9+\-.]/g,""));return Number.isFinite(n)?n:0}
function csv(text){
 text=String(text||"").replace(/^\uFEFF/,"");const lines=text.split(/\r?\n/);let first=0;while(first<lines.length&&!lines[first].trim())first++;if(first===lines.length)return[];
 const delim=lines[first].includes(";")?";":",";
 const split=line=>{const a=[];let v="",q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++}else if(c==='"')q=!q;else if(c===delim&&!q){a.push(v);v=""}else v+=c}a.push(v);return a};
 const raw=split(lines[first]).map(x=>x.trim()),seen={};const hs=raw.map(x=>{const n=seen[x]||0;seen[x]=n+1;return n?x+"."+n:x});
 const out=[];for(let row=first+1;row<lines.length;row++){const line=lines[row];if(!line.trim())continue;const a=split(line),o={};for(let i=0;i<hs.length;i++)o[hs[i]]=a[i]??"";out.push(o)}return out;
}
function header(rows,pred){return rows.length?Object.keys(rows[0]).find(pred)||null:null}
function columnMap(rows){const out=new Map();for(const key of Object.keys(rows[0]||{})){const upper=key.toUpperCase();if(!out.has(upper))out.set(upper,key)}return out}
function canonical(v){const m=String(v||"").match(/\d{18}/);return m?m[0]:String(v||"").replace(/\D/g,"")}
function periodDays(p){const [y,m]=p.split("-").map(Number);return new Date(y,m,0).getDate()}
function parseProfile(item,model,adjustments){
 const rows=csv(item.production),shares=csv(item.sharing);if(!rows.length||!shares.length)throw Error("Hodinová data "+item.period+" jsou prázdná.");
 const dateKey=header(rows,x=>norm(x)==="datum"),hourKey=header(rows,x=>norm(x)==="hodina"),orderKey=header(rows,x=>norm(x)==="poradi");
 const shareDateKey=header(shares,x=>norm(x)==="datum"),shareHourKey=header(shares,x=>norm(x)==="hodina"),shareOrderKey=header(shares,x=>norm(x)==="poradi");
 if(!dateKey||!hourKey||!orderKey||!shareDateKey||!shareHourKey||!shareOrderKey)throw Error("Hodinová data "+item.period+" neobsahují povinné sloupce Datum, Hodina a Pořadí ve výrobě i sdílení.");
 if(rows.length!==shares.length)throw Error("Výroba a sdílení nemají shodné hodinové klíče v období "+item.period+".");
 for(let t=0;t<rows.length;t++)if([rows[t][dateKey],rows[t][hourKey],rows[t][orderKey]].join("|")!==[shares[t][shareDateKey],shares[t][shareHourKey],shares[t][shareOrderKey]].join("|"))throw Error("Výroba a sdílení nemají shodné hodinové klíče v období "+item.period+".");
 const productionHeaders=columnMap(rows),sharingHeaders=columnMap(shares);
 const prodCols=model.sources.map(e=>productionHeaders.get("IN-"+e+"-D")||null),consCols=model.consumers.map(e=>productionHeaders.get("IN-"+e+"-O")||null);
 const shareCols=model.links.map(l=>sharingHeaders.get(l.source+"-"+l.consumer)||null);
 const P=new Float64Array(rows.length*model.sources.length),C=new Float64Array(rows.length*model.links.length),actualPairs=new Float64Array(model.links.length);
 const scale=model.links.map(l=>{const key=l.source+"|"+l.consumer;return adjustments[key]===undefined?1:Math.max(0,Number(adjustments[key])||0)}),linkConsumers=model.links.map(l=>l.ci),sourceCount=model.sources.length,linkCount=model.links.length;
 for(let t=0;t<rows.length;t++){
  const sourceOffset=t*sourceCount,linkOffset=t*linkCount;
  for(let si=0;si<sourceCount;si++)P[sourceOffset+si]=prodCols[si]?Math.max(0,num(rows[t][prodCols[si]])):0;
  for(let i=0;i<linkCount;i++){const ci=linkConsumers[i];C[linkOffset+i]=consCols[ci]?Math.max(0,-num(rows[t][consCols[ci]]))*scale[i]:0}
  for(let i=0;i<linkCount;i++)if(shareCols[i])actualPairs[i]+=Math.max(0,num(shares[t][shareCols[i]]));
 }
 const days=new Set();for(let t=0;t<rows.length;t++)days.add(rows[t][dateKey]);
 let missingSources=0,missingConsumers=0;for(let i=0;i<prodCols.length;i++)if(!prodCols[i])missingSources++;for(let i=0;i<consCols.length;i++)if(!consCols[i])missingConsumers++;
 const shareAvailable=new Array(shareCols.length);for(let i=0;i<shareCols.length;i++)shareAvailable[i]=!!shareCols[i];
 return {period:item.period,rows:rows.length,days:days.size,monthDays:periodDays(item.period),P,C,actualPairs,shareAvailable,missingSources,missingConsumers};
}
function buildModel(config){
 const links=config.map(x=>({source:canonical(x.source),consumer:canonical(x.consumer),priority:Math.max(1,Math.min(5,Math.round(num(x.priority)))),percent:Math.max(0,num(x.percent)),originalPercent:Math.max(0,num(x.originalPercent??x.percent)),name:x.name||"",sourceName:x.sourceName||""})).filter(x=>x.source.length===18&&x.consumer.length===18);
 const sources=[...new Set(links.map(x=>x.source))].sort(),consumers=[...new Set(links.map(x=>x.consumer))].sort(),si=new Map(sources.map((x,i)=>[x,i])),ci=new Map(consumers.map((x,i)=>[x,i]));
 links.forEach(l=>{l.si=si.get(l.source);l.ci=ci.get(l.consumer)});
 const bySource=sources.map(()=>[]),byConsumer=consumers.map(()=>[]);links.forEach((l,i)=>{bySource[l.si].push(i);byConsumer[l.ci].push(i)});
 byConsumer.forEach(a=>a.sort((i,j)=>links[i].priority-links[j].priority||links[i].si-links[j].si));
 return prepareSimulationIndex({links,sources,consumers,bySource,byConsumer});
}
function prepareSimulationIndex(model){
 const L=model.links.length,C=model.consumers.length;
 model.linkSource=new Int32Array(L);model.consumerOffsets=new Int32Array(C+1);model.consumerLinks=new Int32Array(L);
 let cursor=0;
 for(let c=0;c<C;c++){model.consumerOffsets[c]=cursor;for(const li of model.byConsumer[c]){model.consumerLinks[cursor++]=li;model.linkSource[li]=model.links[li].si}}
 model.consumerOffsets[C]=cursor;return model;
}
const MIN_LINK_PERCENT=1.9;
function prepareInitialPercents(model){
 const p=model.links.map(l=>Math.max(MIN_LINK_PERCENT,l.percent));
 for(const ids of model.bySource){
  let guard=0;
  while(guard++<ids.length+2){
   let sum=0,minima=0;const donors=[];
   for(let n=0;n<ids.length;n++){const i=ids[n],value=p[i];sum+=value;if(Math.abs(value-MIN_LINK_PERCENT)<1e-6)minima++;if(value>MIN_LINK_PERCENT+1e-8)donors.push(i)}
   const excess=sum-(100-0.1*minima);
   if(excess<=1e-8)break;
   donors.sort((a,b)=>p[b]-p[a]);
   if(!donors.length)throw Error("U zdroje "+model.links[ids[0]].source.slice(-4)+" nelze dodržet minimum 1,9 % a limit součtu.");
   const i=donors[0],take=Math.min(excess,p[i]-MIN_LINK_PERCENT);p[i]-=take;
  }
  if(!validSourceAllocation(ids,p))throw Error("Výchozí aproximace zdroje "+model.links[ids[0]].source.slice(-4)+" nesplňuje minimum 1,9 % nebo limit součtu.");
 }
 return p;
}
function fitSourceLimit(ids,pct,preferredIndex=-1){
 let guard=0;
 while(guard++<ids.length+2){
  let sum=0,minima=0;const order=[];
  for(let n=0;n<ids.length;n++){
   const i=ids[n],value=pct[i];sum+=value;
   if(Math.abs(value-MIN_LINK_PERCENT)<1e-6)minima++;
   if(value>MIN_LINK_PERCENT+1e-8)order.push(i);
  }
  const excess=sum-(100-0.1*minima);
  if(excess<=1e-8)return true;
  order.sort((a,b)=>(pct[b]-MIN_LINK_PERCENT)-(pct[a]-MIN_LINK_PERCENT));
  if(preferredIndex>=0&&pct[preferredIndex]>MIN_LINK_PERCENT+1e-8){const at=order.indexOf(preferredIndex);if(at>=0)order.splice(at,1);order.unshift(preferredIndex)}
  if(!order.length)return false;
  const i=order[0],take=Math.min(excess,pct[i]-MIN_LINK_PERCENT);pct[i]-=take;
 }
 let sum=0,minima=0;
 for(let n=0;n<ids.length;n++){const value=pct[ids[n]];sum+=value;if(Math.abs(value-MIN_LINK_PERCENT)<1e-6)minima++}
 return sum<=100-0.1*minima+1e-7;
}
function validSourceAllocation(ids,pct){
 let sum=0,minima=0;
 for(let n=0;n<ids.length;n++){
  const value=pct[ids[n]];
  if(value<MIN_LINK_PERCENT-1e-8)return false;
  sum+=value;
  if(Math.abs(value-MIN_LINK_PERCENT)<1e-6)minima++;
 }
 return sum<=100-0.1*minima+1e-7;
}
function roundFinalPercents(model,continuous){
 const out=continuous.slice();
 for(const ids of model.bySource){
  const minimaSet=new Set(),others=[];
  for(let n=0;n<ids.length;n++){const i=ids[n];if(continuous[i]<=MIN_LINK_PERCENT+1e-6){minimaSet.add(i);out[i]=MIN_LINK_PERCENT}else others.push(i)}
  const exactOther=others.reduce((a,i)=>a+continuous[i],0);
  const maxOther=100-2*minimaSet.size;
  const targetOther=Math.min(Math.round(exactOther),maxOther);
  others.forEach(i=>out[i]=Math.max(2,Math.round(continuous[i])));
  let delta=targetOther-others.reduce((a,i)=>a+out[i],0);
  if(delta>0){
   const order=others.slice().sort((a,b)=>(continuous[a]-MIN_LINK_PERCENT)-(continuous[b]-MIN_LINK_PERCENT)||a-b);
   for(let n=0;delta>0&&order.length;n++,delta--){out[order[n%order.length]]+=1}
  }else if(delta<0){
   const order=others.slice().sort((a,b)=>continuous[b]-continuous[a]||b-a);
   for(let n=0;delta<0&&order.length;n++){const i=order[n%order.length];if(out[i]>2){out[i]-=1;delta++}if(n>order.length*101)break}
  }
  if(delta!==0)throw Error("Finální zaokrouhlení procent zdroje "+model.links[ids[0]].source.slice(-4)+" nelze vyrovnat bez porušení minima.");
  if(!validSourceAllocation(ids,out))throw Error("Finální alokace zdroje "+model.links[ids[0]].source.slice(-4)+" porušuje minimum nebo limit součtu.");
 }
 return out;
}
function simulate(model,profile,pct,collect,windowed=false,scratch=null){
 const L=model.links.length,S=model.sources.length,pt=collect?new Float64Array(L):null;
 const rp=scratch?scratch.rp:new Float64Array(S),rc=scratch?scratch.rc:new Float64Array(L),used=scratch?scratch.used:new Float64Array(S);
 let activeSources=null;
 if(windowed){
  activeSources=profile.windowActiveSources;
  if(!activeSources){
   activeSources=new Uint8Array(profile.rows*S);
   for(let t=0;t<profile.rows;t++)for(let si=0;si<S;si++)activeSources[t*S+si]=profile.P[t*S+si]>=0.08?1:0;
   profile.windowActiveSources=activeSources;
  }
 }
 const consumers=model.consumers.length,consumerOffsets=model.consumerOffsets,consumerLinks=model.consumerLinks,linkSource=model.linkSource;
 let total=0;
 for(let t=0;t<profile.rows;t++){
  rp.set(profile.P.subarray(t*S,(t+1)*S));
  rc.set(profile.C.subarray(t*L,(t+1)*L));
  for(let round=0;round<5;round++){
   used.fill(0);let shared=0;
   for(let c=0;c<consumers;c++){
    const start=consumerOffsets[c],end=consumerOffsets[c+1];
    for(let pos=start;pos<end;pos++){
     const li=consumerLinks[pos],si=linkSource[li];if(windowed&&!activeSources[t*S+si])continue;const raw=Math.min(rc[li],rp[si]*pct[li]/100),v=Math.floor((raw+1e-9)*100)/100;
     if(v>0){rc[li]-=v;used[si]+=v;shared+=v;if(pt)pt[li]+=v}
    }
   }
   for(let s=0;s<S;s++)rp[s]=Math.max(0,rp[s]-used[s]);
   total+=shared;if(shared<0.005)break;
  }
 }
 return {total,pairTotals:pt};
}

function weights(profiles,target){
 const [ty,tm]=target.split("-").map(Number),targetIndex=ty*12+tm;
 let sum=0;for(const p of profiles){const [y,m]=p.period.split("-").map(Number),d=Math.abs((y*12+m)-targetIndex);p.raw=(1/(1+d))*Math.pow(Math.min(1,p.days/p.monthDays),2);sum+=p.raw}
 if(!sum)throw Error("Nelze stanovit váhy historických hodinových období.");
 profiles.forEach(p=>p.weight=p.raw/sum);
}
function evaluate(model,profiles,pct,targetDays,collect,windowed=false,sourceProductionBase=null){
 let score=0,all=collect?new Float64Array(model.links.length):null,production=collect?(sourceProductionBase?sourceProductionBase.slice():new Float64Array(model.sources.length)):null;
 const scratch={rp:new Float64Array(model.sources.length),rc:new Float64Array(model.links.length),used:new Float64Array(model.sources.length)};
 for(const p of profiles){
  const factor=targetDays/Math.max(1,p.days),r=simulate(model,p,pct,collect,windowed,scratch);score+=p.weight*r.total*factor;
  if(collect){for(let i=0;i<all.length;i++)all[i]+=p.weight*r.pairTotals[i]*factor;
  }
 }
 return {score,pairTotals:all,sourceProduction:production};
}
async function runSingle(payload,windowed=false){
 const model=buildModel((windowed&&payload.windowedConfig)||payload.currentConfig||[]);if(!model.links.length)throw Error("Aktuální sestava neobsahuje platné vazby.");
 const adjustments=(windowed?payload.windowedAdjustments:payload.consumerAdjustments)||{};
 const profiles=(payload.history||[]).map(x=>parseProfile(x,model,adjustments));if(profiles.length!==6)throw Error("OPT-2.06 vyžaduje přesně šest dostupných hodinových období; načteno "+profiles.length+".");
 weights(profiles,payload.targetMonth);
 const targetDays=periodDays(payload.targetMonth),sourceCount=model.sources.length,linkCount=model.links.length,linkSource=model.linkSource;
 const sourceProductionBase=new Float64Array(sourceCount);
 for(const p of profiles){const factor=targetDays/Math.max(1,p.days);for(let t=0;t<p.rows;t++){const offset=t*sourceCount;for(let si=0;si<sourceCount;si++)sourceProductionBase[si]+=p.weight*p.P[offset+si]*factor}}
 const pct=prepareInitialPercents(model),initial=evaluate(model,profiles,pct,targetDays,true,windowed,sourceProductionBase);
 const coefficient=new Float64Array(model.links.length),coefficientWeight=new Float64Array(model.links.length),linkConsumerSize=new Float64Array(model.links.length);
 profiles.forEach(p=>{
  const sourceTotals=new Float64Array(sourceCount),profileDays=Math.max(1,p.days);
  for(let t=0;t<p.rows;t++){
   const sourceOffset=t*sourceCount,linkOffset=t*linkCount;
   for(let si=0;si<sourceCount;si++){const production=p.P[sourceOffset+si];if(!windowed||production>=0.08)sourceTotals[si]+=production}
   for(let i=0;i<linkCount;i++){const si=linkSource[i];if(!windowed||p.P[sourceOffset+si]>=0.08)linkConsumerSize[i]+=p.weight*p.C[linkOffset+i]/profileDays*targetDays}
  }
  for(let i=0;i<linkCount;i++)if(p.shareAvailable[i]){const production=sourceTotals[linkSource[i]];if(production>0){coefficient[i]+=p.weight*(p.actualPairs[i]/production);coefficientWeight[i]+=p.weight}}
 });
 const coefficientEstimated=new Array(model.links.length).fill(false);
 const known=[];for(let i=0;i<coefficient.length;i++)if(coefficientWeight[i]>0)known.push(coefficient[i]);
 known.sort((a,b)=>a-b);
 const globalMedian=known.length?known[Math.floor(known.length/2)]:0;
 for(let i=0;i<model.links.length;i++){
  if(coefficientWeight[i]>0)coefficient[i]/=coefficientWeight[i];
 }
 const sourceKnownValues=model.bySource.map(()=>[]);
 for(let i=0;i<model.links.length;i++)if(coefficientWeight[i]>0)sourceKnownValues[model.links[i].si].push(coefficient[i]);
 sourceKnownValues.forEach(values=>values.sort((a,b)=>a-b));
 for(let i=0;i<model.links.length;i++)if(coefficientWeight[i]===0){const values=sourceKnownValues[model.links[i].si];coefficient[i]=values.length?values[Math.floor(values.length/2)]:globalMedian;coefficientEstimated[i]=true}
 const sizeBase=linkConsumerSize,sortedSizes=[];for(let i=0;i<sizeBase.length;i++)if(sizeBase[i]>0)sortedSizes.push(sizeBase[i]);sortedSizes.sort((a,b)=>a-b);const medianSize=sortedSizes.length?sortedSizes[Math.floor(sortedSizes.length/2)]:1;
 const sizeFactor=sizeBase.map(x=>x>0?Math.pow(medianSize/x,0.02):1);
 let current=pct.slice(),currentEval=initial,moves=0,evaluations=0,rounds=0;
 const EPS=0.000001,stepSizes=[5,2,1],maxRounds=Math.max(1,Math.min(3,Math.round(Number(payload.optimizationRounds)||3))),maxMovesPerSource=3;
 const moveHistory=[],roundHistory=[],candidatePercents=new Array(current.length);
 const tryBestMoveForSource=async(sourceIndex,step)=>{
  const ids=model.bySource[sourceIndex];if(ids.length<2)return false;
  const donors=[],recipients=[];
  for(const i of ids){const e=(currentEval.pairTotals[i]/Math.max(1,current[i]))*sizeFactor[i],h=coefficient[i];if(current[i]-step>=MIN_LINK_PERCENT-1e-8)donors.push({i,e,h});if(current[i]+step<=100)recipients.push({i,e,h})}
  const candidates=[];
  for(const d of donors)for(const r of recipients)if(d.i!==r.i)candidates.push({from:d.i,to:r.i,gap:r.e-d.e,hGap:r.h-d.h});
  candidates.sort((x,y)=>y.gap-x.gap||y.hGap-x.hGap||x.from-y.from||x.to-y.to);
  for(const candidate of candidates){
   for(let i=0;i<current.length;i++)candidatePercents[i]=current[i];
   candidatePercents[candidate.from]-=step;candidatePercents[candidate.to]+=step;
   if(!fitSourceLimit(ids,candidatePercents,candidate.to)||!validSourceAllocation(ids,candidatePercents))continue;
   const test=evaluate(model,profiles,candidatePercents,targetDays,false,windowed);evaluations++;
   if(test.score>currentEval.score+EPS){
    const before=currentEval.score,from=model.links[candidate.from],to=model.links[candidate.to],fromBefore=current[candidate.from],toBefore=current[candidate.to];
    current=candidatePercents.slice();currentEval=evaluate(model,profiles,current,targetDays,true,windowed,sourceProductionBase);moves++;
    moveHistory.push({round:rounds,move:moves,source:from.source,sourceName:from.sourceName,fromConsumer:from.consumer,toConsumer:to.consumer,fromName:from.name||"",toName:to.name||"",step,fromBefore,fromAfter:current[candidate.from],toBefore,toAfter:current[candidate.to],beforeKwh:before,afterKwh:currentEval.score,gainKwh:currentEval.score-before});
    return true;
   }
   if(evaluations%20===0){
    postMessage({type:"progress",percent:windowed?82+Math.round(8*(rounds/maxRounds)):35+Math.round(45*(rounds/maxRounds)),status:"Optimalizuji celé propojení ENERKOM",detail:"Kolo "+rounds+"/"+maxRounds+" · zdroj "+(sourceIndex+1)+"/"+model.sources.length+" · prověřeno "+evaluations+" variant · přijato "+moves+" přesunů."});
    await new Promise(resolve=>setTimeout(resolve,0));
   }
  }
  return false;
 };
 for(let round=1;round<=maxRounds;round++){
  rounds=round;const roundStart=currentEval.score,roundMovesStart=moves;
  for(let sourceIndex=0;sourceIndex<model.sources.length;sourceIndex++){
   let acceptedForSource=0;
   while(acceptedForSource<maxMovesPerSource){
    let accepted=false;
    for(const step of stepSizes){if(await tryBestMoveForSource(sourceIndex,step)){accepted=true;acceptedForSource++;break}}
    if(!accepted)break;
   }
   postMessage({type:"progress",percent:windowed?82+Math.round(8*((round-1)+(sourceIndex+1)/Math.max(1,model.sources.length))/maxRounds):35+Math.round(45*((round-1)+(sourceIndex+1)/Math.max(1,model.sources.length))/maxRounds),status:"Optimalizuji celé propojení ENERKOM",detail:"Kolo "+round+"/"+maxRounds+" · dokončen zdroj "+(sourceIndex+1)+"/"+model.sources.length+" · přesunů v tomto kole "+(moves-roundMovesStart)+" · celkem "+moves+"."});
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  roundHistory.push({round,beforeKwh:roundStart,afterKwh:currentEval.score,gainKwh:currentEval.score-roundStart,moves:moves-roundMovesStart,totalMoves:moves,evaluations});
 }
 const finalPercents=roundFinalPercents(model,current),final=evaluate(model,profiles,finalPercents,targetDays,true,windowed,sourceProductionBase),windowConsumption=new Float64Array(linkCount);if(windowed){for(const p of profiles){const factor=p.weight*targetDays/Math.max(1,p.days);for(let t=0;t<p.rows;t++){const sourceOffset=t*sourceCount,linkOffset=t*linkCount;for(let i=0;i<linkCount;i++){if(p.P[sourceOffset+linkSource[i]]>=0.08)windowConsumption[i]+=p.C[linkOffset+i]*factor}}}}if(roundHistory.length){const last=roundHistory[roundHistory.length-1];last.continuousAfterKwh=last.afterKwh;last.roundingDeltaKwh=final.score-currentEval.score;last.afterKwh=final.score;last.gainKwh=final.score-last.beforeKwh;}
 const values=model.links.map((l,i)=>({
  source:l.source,sourceName:l.sourceName,ean:l.consumer,name:l.name,priority:l.priority,currentPercent:pct[i],initialPercent:l.percent,originalPercent:l.originalPercent,continuousPercent:current[i],percent:finalPercents[i],
  simulatedKwh:final.pairTotals[i],windowConsumptionKwh:windowed?windowConsumption[i]:null,baselineSimulatedKwh:initial.pairTotals[i],deltaKwh:final.pairTotals[i]-initial.pairTotals[i],
  allocatedKwh:final.sourceProduction[l.si]*finalPercents[i]/100,historicalCoefficient:coefficient[i],historicalCoefficientEstimated:coefficientEstimated[i]
 }));
 const sourceProduction={};model.sources.forEach((s,i)=>sourceProduction[s]=final.sourceProduction[i]);
 return {targetMonth:payload.targetMonth,optimizationRounds:maxRounds,algorithmVersion:"EDC-HOURLY-OPT-2.06",windowedMode:windowed,windowThresholdKwhPerHour:windowed?0.08:null,baselineKwh:initial.score,optimizedKwh:final.score,gainKwh:final.score-initial.score,gainPercent:initial.score?100*(final.score-initial.score)/initial.score:0,moves,evaluations,rounds,search:{method:maxRounds+" optimalizační kola celé struktury; nejvýše tři přijaté přesuny na zdroj v každém kole; každý přesun se ověřuje proti celkovému sdílení celé skupiny",stepSizes:[5,2,1],maxRounds,maxMovesPerSource:3,moveLimit:"3 × "+maxRounds+" × počet zdrojů",sizeBias:"plynulá mocninná preference podle velikosti odběru, exponent 0,02",pairCoefficient:"vážený historický podíl skutečného sdílení dvojice na výrobě jejího zdroje"},sources:model.sources.length,rows:model.links.length,values,sourceProduction,moveHistory,roundHistory,historical:profiles.map(p=>({period:p.period,days:p.days,rows:p.rows,weight:p.weight,missingSources:p.missingSources,missingConsumers:p.missingConsumers})),warnings:[...(windowed?["Modrá varianta: spotřeba konkrétní vazby EANd→EANo je dostupná pouze v hodinách, kdy výroba dané FVE dosáhne alespoň 0,08 kWh/h. Každá vazba EANd→EANo má vlastní vstupní spotřebu."]:[]),"Individuální historický koeficient vazby je vážený podíl skutečného sdílení této dvojice na výrobě jejího zdroje; vazby bez historického sloupce dostávají označený odhad z ostatních vazeb stejného zdroje.","Historicky chybějící výrobní nebo odběrové sloupce se považují za nedostupná data daného období, nikoli za důkaz trvalé nulové výroby či spotřeby.","Výsledek je lokální optimum dosažené přesuny po 1 procentním bodu, nikoli matematický důkaz globálního optima."]};
}
async function run(payload){const standard=await runSingle(payload,false);postMessage({type:"progress",percent:82,status:"Dopočítávám modrou variantu",detail:"Samostatná aproximace a "+Math.max(1,Math.min(3,Math.round(Number(payload.optimizationRounds)||3)))+" optimalizační kola; spotřeba se omezuje podle výroby konkrétního zdroje ≥ 0,08 kWh/h."});const windowed=await runSingle(payload,true);return {...standard,comparison:{windowed}};}
self.onmessage=async e=>{if(!e.data||e.data.type!=="run")return;try{postMessage({type:"progress",percent:8,status:"Načítám hodinový model OPT-2.06",detail:"Zpracovávám šest období, aktuální sestavu a ručně upravené spotřeby."});const r=await run(e.data.payload);postMessage({type:"progress",percent:92,status:"Kontroluji výsledné alokace",detail:"Ověřuji součty procent na všech zdrojích."});const checkSums=(values,label)=>{const groups={};values.forEach(v=>(groups[v.source]||(groups[v.source]=[])).push(v.percent));for(const source in groups){const p=groups[source],minima=p.filter(x=>Math.abs(x-1.9)<1e-6).length,limit=100-0.1*minima;if(p.some(x=>x<1.9-1e-7||(Math.abs(x-1.9)>1e-7&&Math.abs(x-Math.round(x))>1e-7))||p.reduce((a,b)=>a+b,0)>limit+1e-7)throw Error(label+" – zdroj "+source.slice(-4)+" porušuje minimum 1,9 %, celé finální hodnoty nebo limit součtu "+limit.toFixed(1)+" %.")}};checkSums(r.values,"Černá varianta");checkSums(r.comparison.windowed.values,"Modrá varianta");postMessage({type:"done",result:r})}catch(err){postMessage({type:"error",message:err&&err.message||String(err)})}};
