/* ENERKOM ALOKACE – ověřený model EDC + lokální optimalizace */
"use strict";
function normHeader(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"")}
function numVal(v){let s=String(v??"").trim().replace(/[\s\u00a0]/g,"").replace(",",".").replace(/[^0-9+\-.]/g,"");let n=Number(s);return Number.isFinite(n)?n:0}
function parseCSV(text){
 text=String(text||"").replace(/^\uFEFF/,"");
 let lines=text.split(/\r?\n/).filter(x=>x.trim());
 if(!lines.length)return[];
 let delim=lines[0].includes(";")?";":",";
 function split(line){let a=[],v="",q=false;for(let i=0;i<line.length;i++){let c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++}else if(c==='"')q=!q;else if(c===delim&&!q){a.push(v);v=""}else v+=c}a.push(v);return a}
 let raw=split(lines.shift()).map(x=>x.trim().replace(/^\uFEFF/,"")),seen={};
 let headers=raw.map(k=>{let n=seen[k]||0;seen[k]=n+1;return n?k+"."+n:k});
 return lines.map(line=>{let a=split(line),o={};headers.forEach((k,i)=>o[k]=a[i]??"");return o});
}
function findHeader(headers,predicate){return headers.find(predicate)||null}
function parseConfigRows(rows){
 if(!rows.length)throw Error("Sestava MARFY neobsahuje žádná data.");
 const h=Object.keys(rows[0]);
 const consumer=findHeader(h,x=>normHeader(x)==="ean");
 const source=findHeader(h,x=>normHeader(x)==="ean1");
 const priority=findHeader(h,x=>normHeader(x)==="priorita");
 const percent=findHeader(h,x=>normHeader(x).includes("procentosdileni"));
 if(!consumer||!source||!priority||!percent)throw Error("V sestavě MARFY chybí EAN odběru, EAN zdroje, priorita nebo Procento sdílení.");
 const links=rows.map(r=>({consumer:String(r[consumer]||"").replace(/\D/g,""),source:String(r[source]||"").replace(/\D/g,""),priority:Math.max(1,Math.min(5,Math.round(numVal(r[priority])))),percent:Math.max(0,numVal(r[percent])),name:String(r[findHeader(h,x=>normHeader(x)==="alias")]||"")}))
  .filter(x=>x.consumer.length===18&&x.source.length===18);
 if(!links.length)throw Error("V sestavě MARFY nebyly nalezeny platné dvojice EANd–EANo.");
 return buildModel(links);
}
function buildModel(inputLinks){
 const sources=[...new Set(inputLinks.map(x=>x.source))].sort();
 const consumers=[...new Set(inputLinks.map(x=>x.consumer))].sort();
 const sourceIndex=new Map(sources.map((x,i)=>[x,i]));
 const consumerIndex=new Map(consumers.map((x,i)=>[x,i]));
 const links=inputLinks.map(x=>({source:x.source,consumer:x.consumer,priority:x.priority,percent:x.percent,si:sourceIndex.get(x.source),ci:consumerIndex.get(x.consumer),name:x.name||""}));
 const byConsumer=consumers.map(()=>[]);
 const bySource=sources.map(()=>[]);
 links.forEach((l,i)=>{byConsumer[l.ci].push(i);bySource[l.si].push(i)});
 byConsumer.forEach(a=>a.sort((i,j)=>links[i].priority-links[j].priority));
 return {sources,consumers,links,byConsumer,bySource};
}
function getIntervalInfo(rows){
 if(!rows.length)return {keys:[],days:0};
 const h=Object.keys(rows[0]),date=findHeader(h,x=>normHeader(x)==="datum"),from=findHeader(h,x=>normHeader(x)==="casod"),to=findHeader(h,x=>normHeader(x)==="casdo");
 if(!date||!from||!to)throw Error("EDC CSV nemá sloupce Datum, Čas od a Čas do.");
 const days=new Set(),keys=[];
 rows.forEach(r=>{days.add(String(r[date]||""));keys.push(String(r[date]||"")+"|"+String(r[from]||"")+"|"+String(r[to]||""))});
 return {keys,days:days.size};
}
function assertSameIntervals(a,b,label){
 const ia=getIntervalInfo(a),ib=getIntervalInfo(b);
 if(a.length!==b.length)throw Error(label+": počet čtvrthodin EDC výroby a sdílení se liší ("+a.length+" / "+b.length+").");
 for(let i=0;i<ia.keys.length;i++)if(ia.keys[i]!==ib.keys[i])throw Error(label+": EDC výroba a sdílení nemají shodné časové intervaly (řádek "+(i+2)+").");
 return ia;
}
function buildProfile(text,model,period,shareText){
 const rows=parseCSV(text);
 if(!rows.length)throw Error("EDC výroba "+period+" neobsahuje data.");
 const h=Object.keys(rows[0]),prodCols=[],consCols=[],missingSources=[],missingConsumers=[];
 model.sources.forEach(e=>{const col=findHeader(h,x=>x.toUpperCase()==="IN-"+e+"-D");prodCols.push(col);if(!col)missingSources.push(e)});
 model.consumers.forEach(e=>{const col=findHeader(h,x=>x.toUpperCase()==="IN-"+e+"-O");consCols.push(col);if(!col)missingConsumers.push(e)});
 if(missingSources.length)throw Error("V EDC výrobě "+period+" chybí výrobní EANd: "+missingSources.map(x=>x.slice(-4)).join(", "));
 const production=new Float64Array(rows.length*model.sources.length);
 const consumption=new Float64Array(rows.length*model.consumers.length);
 for(let t=0;t<rows.length;t++){
  const r=rows[t],po=t*model.sources.length,co=t*model.consumers.length;
  for(let s=0;s<model.sources.length;s++)production[po+s]=Math.max(0,numVal(r[prodCols[s]]));
  for(let c=0;c<model.consumers.length;c++)consumption[co+c]=consCols[c]?Math.max(0,-numVal(r[consCols[c]])):0;
 }
 const info=getIntervalInfo(rows);
 const [year,month]=period.split("-").map(Number);
 return {period,rows:rows.length,days:info.days,monthDays:new Date(year,month,0).getDate(),production,consumption,missingConsumers,keys:info.keys};
}
function simulate(model,profile,percentages,collectPairs){
 const L=model.links.length,S=model.sources.length,C=model.consumers.length;
 const pairTotals=collectPairs?new Float64Array(L):null;
 const remainingProduction=new Float64Array(S),remainingConsumption=new Float64Array(C),usedBySource=new Float64Array(S);
 let total=0;
 for(let t=0;t<profile.rows;t++){
  const po=t*S,co=t*C;
  for(let s=0;s<S;s++)remainingProduction[s]=profile.production[po+s];
  for(let c=0;c<C;c++)remainingConsumption[c]=profile.consumption[co+c];
  for(let iteration=0;iteration<5;iteration++){
   usedBySource.fill(0);
   let intervalShared=0;
   for(let c=0;c<C;c++){
    const indices=model.byConsumer[c];
    for(let k=0;k<indices.length;k++){
     const li=indices[k],link=model.links[li];
     const raw=Math.min(remainingConsumption[c],remainingProduction[link.si]*(percentages[li]/100));
     const share=Math.floor((raw+1e-9)*100)/100;
     if(share>0){
      remainingConsumption[c]-=share;
      usedBySource[link.si]+=share;
      intervalShared+=share;
      if(pairTotals)pairTotals[li]+=share;
     }
    }
   }
   for(let s=0;s<S;s++)remainingProduction[s]=Math.max(0,remainingProduction[s]-usedBySource[s]);
   total+=intervalShared;
   if(intervalShared<0.005)break;
  }
 }
 return {total,pairTotals};
}
function validateModel(configText,productionText,sharingText,period){
 const config=parseConfigRows(parseCSV(configText)),productionRows=parseCSV(productionText),sharingRows=parseCSV(sharingText);
 assertSameIntervals(productionRows,sharingRows,"Ověření "+period);
 const profile=buildProfile(productionText,config,period,sharingText);
 const percentages=config.links.map(x=>x.percent);
 const sim=simulate(config,profile,percentages,true);
 const shareHeaders=Object.keys(sharingRows[0]),actualByHeader=new Map();
 shareHeaders.forEach(h=>actualByHeader.set(h.toUpperCase(),h));
 let totalActual=0,totalSim=0,sumAbs=0,maxAbs=0,compared=0,missing=0;
 for(let i=0;i<config.links.length;i++){
  const l=config.links[i],key=(l.source+"-"+l.consumer).toUpperCase(),col=actualByHeader.get(key);
  if(!col){missing++;continue}
  let actual=0;for(let r=0;r<sharingRows.length;r++)actual+=numVal(sharingRows[r][col]);
  const predicted=sim.pairTotals[i],diff=Math.abs(predicted-actual);
  totalActual+=actual;totalSim+=predicted;sumAbs+=diff;maxAbs=Math.max(maxAbs,diff);compared++;
 }
 const totalDiff=Math.abs(totalActual-totalSim);
 if(missing||compared!==config.links.length||maxAbs>0.010001||sumAbs>0.010001||totalDiff>0.010001){
  throw Error("Ověření modelu EDC neprošlo pro "+period+". Porovnáno "+compared+"/"+config.links.length+" vazeb; rozdíl celkem "+totalDiff.toFixed(2)+" kWh, součet absolutních rozdílů vazeb "+sumAbs.toFixed(2)+" kWh, největší rozdíl "+maxAbs.toFixed(2)+" kWh. Návrh nebyl uložen.");
 }
 return {period,pairs:compared,totalActual,totalSim,totalDiff,maxAbs};
}
function monthDistance(a,b){const x=Number(a.slice(5,7)),y=Number(b.slice(5,7));const d=Math.abs(x-y);return Math.min(d,12-d)}
function makeWeights(profiles,targetMonth){
 let sum=0;
 profiles.forEach(p=>{const coverage=Math.min(1,p.days/p.monthDays);const d=monthDistance(p.period,targetMonth);p.rawWeight=(1/(1+d))*coverage*coverage;sum+=p.rawWeight});
 if(sum<=0)throw Error("Nelze stanovit sezónní váhy historických období.");
 profiles.forEach(p=>p.weight=p.rawWeight/sum);
}
function evaluate(model,profiles,percentages,targetDays,collectPairs){
 let score=0;
 const pairTotals=collectPairs?new Float64Array(model.links.length):null;
 const sourceProduction=collectPairs?new Float64Array(model.sources.length):null;
 const consumerConsumption=collectPairs?new Float64Array(model.consumers.length):null;
 for(const profile of profiles){
  const factor=targetDays/Math.max(1,profile.days);
  const sim=simulate(model,profile,percentages,collectPairs);
  score+=profile.weight*sim.total*factor;
  if(collectPairs){
   for(let i=0;i<pairTotals.length;i++)pairTotals[i]+=profile.weight*sim.pairTotals[i]*factor;
   const S=model.sources.length,C=model.consumers.length;
   for(let t=0;t<profile.rows;t++){
    const po=t*S,co=t*C;
    for(let s=0;s<S;s++)sourceProduction[s]+=profile.weight*profile.production[po+s]*factor;
    for(let c=0;c<C;c++)consumerConsumption[c]+=profile.weight*profile.consumption[co+c]*factor;
   }
  }
 }
 return {score,pairTotals,sourceProduction,consumerConsumption};
}
async function runOptimization(payload){
 const currentLinks=payload.currentConfig||[];
 if(!currentLinks.length)throw Error("Aktuální sestava MARFY neobsahuje žádné vazby.");
 const model=buildModel(currentLinks.map(x=>({source:x.source,consumer:x.consumer,priority:x.priority,percent:x.percent,name:x.name})));
 if(model.links.length!==currentLinks.length)throw Error("Počet platných vazeb aktuální sestavy se změnil.");
 const validationInputs=(payload.validations&&payload.validations.length)?payload.validations:[payload.validation];
 const validationResults=[];
 for(let vi=0;vi<validationInputs.length;vi++){
  const v=validationInputs[vi];
  const checked=validateModel(v.config,v.production,v.sharing,v.period);
  validationResults.push(checked);
  postMessage({type:"progress",percent:18+Math.round((vi+1)/validationInputs.length*12),status:"Ověřuji výpočetní model EDC",detail:checked.period+": "+checked.pairs+" vazeb · "+checked.totalActual.toFixed(2)+" kWh · rozdíl "+checked.totalDiff.toFixed(2)+" kWh."});
 }
 const validation=validationResults[validationResults.length-1];
 const profiles=[];
 for(let i=0;i<payload.history.length;i++){
  const item=payload.history[i];
  const pRows=parseCSV(item.production),sRows=parseCSV(item.sharing);
  assertSameIntervals(pRows,sRows,"Historické období "+item.period);
  profiles.push(buildProfile(item.production,model,item.period,item.sharing));
  postMessage({type:"progress",percent:32+Math.round((i+1)/payload.history.length*10),status:"Načítám historické profily",detail:"Zpracováno období "+item.period+" · "+pRows.length+" čtvrthodin."});
 }
 if(profiles.length<2)throw Error("Pro optimalizaci jsou potřeba alespoň dvě historická období EDC.");
 const targetMonth=payload.targetMonth;
 const [ty,tm]=targetMonth.split("-").map(Number),targetDays=new Date(ty,tm,0).getDate();
 makeWeights(profiles,targetMonth);
 const current=model.links.map(x=>Math.round(x.percent*10)/10);
 const sourceTotals=new Float64Array(model.sources.length),consumerBase=new Float64Array(model.consumers.length);
 for(let i=0;i<model.links.length;i++){sourceTotals[model.links[i].si]+=current[i];consumerBase[model.links[i].ci]+=current[i]}
 for(let s=0;s<sourceTotals.length;s++)if(sourceTotals[s]>100.0001)throw Error("Součet alokací zdroje "+model.sources[s].slice(-4)+" překračuje 100 %.");
 const initial=evaluate(model,profiles,current,targetDays,true);
 const consumerBounds=[];
 for(let c=0;c<model.consumers.length;c++){
  const baseline=consumerBase[c],cons=initial.consumerConsumption[c];
  let min=0,max=baseline,kind="nad 1 000 kWh";
  if(cons<=0.01){min=baseline;max=baseline;kind="bez historických dat – beze změny"}
  else if(cons<=300){min=baseline*0.8;max=Infinity;kind="do 300 kWh"}
  else if(cons<=1000){min=baseline*0.5;max=baseline;kind="300–1 000 kWh"}
  consumerBounds.push({min,max,kind,consumption:cons,baseline});
 }
 let percentages=current.slice(),consumerTotals=consumerBase.slice(),currentEval=initial,moves=0,evaluations=0;
 const steps=[2.0,1.0];
 const candidatesPerSource=4;
 let totalCandidates=0;
 for(let pass=0;pass<steps.length;pass++)totalCandidates+=model.sources.length*candidatesPerSource;
 let done=0;
 for(let pass=0;pass<steps.length;pass++){
  const step=steps[pass],eff=currentEval.pairTotals.map((v,i)=>v/Math.max(percentages[i],0.1));
  let best=null,bestScore=currentEval.score;
  for(let si=0;si<model.sources.length;si++){
   const indices=model.bySource[si].slice();
   const donors=indices.filter(i=>percentages[i]>=step+0.009&&consumerTotals[model.links[i].ci]-step>=consumerBounds[model.links[i].ci].min-1e-7).sort((a,b)=>eff[a]-eff[b]);
   const recipients=indices.filter(i=>consumerTotals[model.links[i].ci]+step<=consumerBounds[model.links[i].ci].max+1e-7&&percentages[i]+step<=100.0001).sort((a,b)=>eff[b]-eff[a]);
   const pairs=[];
   if(donors.length&&recipients.length){
    pairs.push([donors[0],recipients[0]]);
    if(donors[1])pairs.push([donors[1],recipients[0]]);
    if(recipients[1])pairs.push([donors[0],recipients[1]]);
    if(donors[1]&&recipients[1])pairs.push([donors[1],recipients[1]]);
   }
   for(const pair of pairs){
    const from=pair[0],to=pair[1],lf=model.links[from],lt=model.links[to];
    done++;
    if(from===to){postMessage({type:"progress",percent:42+Math.round(done/totalCandidates*40),status:"Testuji varianty procent",detail:"Varianta "+done+" / "+totalCandidates});continue}
    const next=percentages.slice();next[from]=Math.round((next[from]-step)*10)/10;next[to]=Math.round((next[to]+step)*10)/10;
    if(next[from]<0.009||next[to]>100.0001){postMessage({type:"progress",percent:42+Math.round(done/totalCandidates*40),status:"Testuji varianty procent",detail:"Varianta "+done+" / "+totalCandidates});continue}
    const nextTotals=consumerTotals.slice();
    if(lf.ci!==lt.ci){nextTotals[lf.ci]-=step;nextTotals[lt.ci]+=step}
    if(nextTotals[lf.ci]<consumerBounds[lf.ci].min-1e-7||nextTotals[lt.ci]>consumerBounds[lt.ci].max+1e-7){postMessage({type:"progress",percent:42+Math.round(done/totalCandidates*40),status:"Testuji varianty procent",detail:"Varianta "+done+" / "+totalCandidates});continue}
    const result=evaluate(model,profiles,next,targetDays,false);evaluations++;
    if(result.score>bestScore+0.0001){best={percentages:next,consumerTotals:nextTotals,from,to,score:result.score};bestScore=result.score}
    postMessage({type:"progress",percent:42+Math.round(done/totalCandidates*40),status:"Testuji varianty procent",detail:"Varianta "+done+" / "+totalCandidates+" · nejlepší zatím "+bestScore.toFixed(2)+" kWh"});
    await new Promise(resolve=>setTimeout(resolve,0));
   }
  }
  if(best){percentages=best.percentages;consumerTotals=best.consumerTotals;currentEval=evaluate(model,profiles,percentages,targetDays,true);moves++}
 }
 const finalEval=evaluate(model,profiles,percentages,targetDays,true);
 const finalConsumerTotals=new Float64Array(model.consumers.length);for(let i=0;i<model.links.length;i++)finalConsumerTotals[model.links[i].ci]+=percentages[i];
 for(let s=0;s<model.sources.length;s++){let sum=0;for(const i of model.bySource[s])sum+=percentages[i];if(Math.abs(sum-sourceTotals[s])>0.0001)throw Error("Optimalizace změnila součet alokací zdroje "+model.sources[s].slice(-4)+".");}
 for(let c=0;c<model.consumers.length;c++){if(finalConsumerTotals[c]<consumerBounds[c].min-0.0001||finalConsumerTotals[c]>consumerBounds[c].max+0.0001)throw Error("Optimalizace porušila ochranný limit odběru "+model.consumers[c].slice(-4)+".");}
 const weightSummary=profiles.map(p=>({period:p.period,days:p.days,rows:p.rows,weight:p.weight,coverage:p.days/p.monthDays}));
 const values=model.links.map((l,i)=>({
  source:l.source,ean:l.consumer,name:l.name,priority:l.priority,
  currentPercent:current[i],percent:Math.round(percentages[i]*10)/10,
  simulatedKwh:finalEval.pairTotals[i],
  baselineSimulatedKwh:initial.pairTotals[i],
  deltaKwh:finalEval.pairTotals[i]-initial.pairTotals[i],
  allocatedKwh:finalEval.sourceProduction[l.si]*percentages[i]/100,
  coefficient:finalEval.pairTotals[i]/Math.max(percentages[i],0.1),
  consumerConsumption:consumerBounds[l.ci].consumption,
  consumerLimit:consumerBounds[l.ci].kind
 }));
 const sourceProduction={};model.sources.forEach((s,i)=>sourceProduction[s]=finalEval.sourceProduction[i]);
 const consumerFlags={};model.consumers.forEach((c,i)=>consumerFlags[c]=consumerBounds[i].kind);
 return {
  targetMonth,algorithmVersion:"EDC-ITERACE-OPT-1.2",validation,validations:validationResults,
  historical:weightSummary,baselineKwh:initial.score,optimizedKwh:finalEval.score,
  gainKwh:finalEval.score-initial.score,gainPercent:initial.score?((finalEval.score-initial.score)/initial.score*100):0,
  moves,evaluations,sources:model.sources.length,rows:model.links.length,values,sourceProduction,consumerFlags,
  warnings:(function(){const w=["Sezónní odhad vychází z dostupných období "+profiles.map(p=>p.period).join(", ")+". Přímý historický analog cílového měsíce není k dispozici; prosincová MTD data mají kvůli neúplnosti pouze doplňkovou váhu."];const n=consumerBounds.filter(x=>x.kind.indexOf("bez historických dat")===0).length;if(n)w.push(n+" odběrů bez historických dat bylo ponecháno na současné alokaci.");return w})()
 };
}
self.onmessage=async function(event){
 const msg=event.data||{};
 if(msg.type!=="run")return;
 try{
  postMessage({type:"progress",percent:8,status:"Kontrola vstupních dat",detail:"Kontroluji sestavu MARFY a dostupné exporty EDC."});
  const result=await runOptimization(msg.payload);
  postMessage({type:"progress",percent:91,status:"Závěrečná kontrola výsledků",detail:"Ověřuji součty procent, ochranné limity a simulované kWh."});
  const sourceSums={};result.values.forEach(v=>sourceSums[v.source]=(sourceSums[v.source]||0)+v.percent);
  for(const s of Object.keys(sourceSums))if(sourceSums[s]>100.0001)throw Error("Výsledný součet zdroje "+s.slice(-4)+" překračuje 100 %.");
  postMessage({type:"done",result});
 }catch(error){postMessage({type:"error",message:error&&error.message?error.message:String(error)})}
};
