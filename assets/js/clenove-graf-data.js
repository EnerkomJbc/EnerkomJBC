(function(){
 "use strict";
 const cache=new Map();
 const monthNames=["leden","únor","březen","duben","květen","červen","červenec","srpen","září","říjen","listopad","prosinec"];
 function number(value){if(value==null||value==="")return 0;const n=Number(String(value).trim().replace(/\s/g,"").replace(",", "."));return Number.isFinite(n)?n:0;}
 function dateParts(value){const m=String(value||"").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);return m?{year:Number(m[3]),month:Number(m[2]),day:Number(m[1]),key:m[3]+"-"+String(m[2]).padStart(2,"0")+"-"+String(m[1]).padStart(2,"0")}:null;}
 function active(e,date){return (!e.validFrom||e.validFrom<=date)&&(!e.validTo||e.validTo>=date);}
 async function csv(path){try{if(window.ENERKOM_DATA_CORE?.csv)return await window.ENERKOM_DATA_CORE.csv(path,{force:true});const r=await fetch(path,{cache:"no-cache"});if(!r.ok)return null;return await r.text();}catch(_){return null;}}
 function rows(text){if(!text)return null;const lines=text.replace(/^\uFEFF/,"").trim().split(/\r?\n/);if(lines.length<2)return null;return {header:lines[0].split(";"),lines:lines.slice(1)};}
 async function loadMonth(eans,year,month){
  const signature=(eans||[]).map(e=>[e.ean,e.direction,e.validFrom||"",e.validTo||""].join(":")).sort().join("|");
  const key=year+"-"+String(month).padStart(2,"0")+"|"+signature;
  if(cache.has(key))return cache.get(key);
  const task=(async()=>{
   const mm=String(month).padStart(2,"0"),base="DATA_WEB/HOURLY/"+year+"/";
   const [productionText,sharingText]=await Promise.all([csv(base+"edc_vyroba_"+year+"-"+mm+".csv"),csv(base+"edc_sdileni_"+year+"-"+mm+".csv")]);
   const monitorMonthStarted=performance.now();
   const production=rows(productionText),sharing=rows(sharingText);
   if(!production&&!sharing)return null;
   const producers=(eans||[]).filter(e=>e.direction==="výroba"),consumers=(eans||[]).filter(e=>e.direction==="spotřeba"),connectedSourcesByConsumer={};if(sharing){const consumerSet=new Set(consumers.map(e=>e.ean));sharing.header.forEach((name,i)=>{if(i<4)return;const pair=name.split("-");if(pair.length!==2||!consumerSet.has(pair[1]))return;(connectedSourcesByConsumer[pair[1]]||(connectedSourcesByConsumer[pair[1]]=[])).push(pair[0]);});}
   const monthStart=year+"-"+String(month).padStart(2,"0")+"-01",monthEnd=year+"-"+String(month).padStart(2,"0")+"-"+String(new Date(year,month,0).getDate()).padStart(2,"0");
   const overlaps=e=>(!e.validFrom||e.validFrom<=monthEnd)&&(!e.validTo||e.validTo>=monthStart);
   const availableByEan={};(eans||[]).forEach(e=>availableByEan[e.ean]={generation:false,consumption:false,sharedIn:false,sharedOut:false});
   const dayMap=new Map();
   function getDay(date){let d=dayMap.get(date.key);if(!d){d={date:date.key,day:date.day,generation:0,consumption:0,sharedIn:0,sharedOut:0,eanValues:{}};dayMap.set(date.key,d);}return d;}
   function getEanDay(day,ean){if(!day.eanValues[ean])day.eanValues[ean]={generation:0,consumption:0,consumptionDuringFve:0,sharedIn:0,sharedOut:0};return day.eanValues[ean];}
   if(production){
    const genCols=producers.map(e=>({e,i:production.header.indexOf("IN-"+e.ean+"-D")})).filter(x=>x.i>3);
    const conCols=consumers.map(e=>({e,i:production.header.indexOf("IN-"+e.ean+"-O")})).filter(x=>x.i>3);
    genCols.forEach(x=>{if(overlaps(x.e))availableByEan[x.e.ean].generation=true;});
    conCols.forEach(x=>{if(overlaps(x.e))availableByEan[x.e.ean].consumption=true;});
    for(const line of production.lines){const a=line.split(";"),date=dateParts(a[0]);if(!date)continue;const d=getDay(date),generationByEan={};for(const x of genCols)if(active(x.e,date.key)){const v=Math.max(0,number(a[x.i]));generationByEan[x.e.ean]=v;getEanDay(d,x.e.ean).generation+=v;d.generation+=v;}for(const x of conCols)if(active(x.e,date.key)){const v=Math.abs(number(a[x.i])),entry=getEanDay(d,x.e.ean);entry.consumption+=v;d.consumption+=v;if((connectedSourcesByConsumer[x.e.ean]||[]).some(source=>(generationByEan[source]||0)>=0.08))entry.consumptionDuringFve+=v;}}
   }
   if(sharing){
    const genByEan=new Map(producers.map(e=>[e.ean,e])),conByEan=new Map(consumers.map(e=>[e.ean,e])),inCols=[],outCols=[];
    sharing.header.forEach((name,i)=>{if(i<4)return;const pair=name.split("-");if(pair.length!==2)return;const target=conByEan.get(pair[1]),source=genByEan.get(pair[0]);if(target){inCols.push({i,e:target,source:pair[0]});if(overlaps(target))availableByEan[target.ean].sharedIn=true;}if(source){outCols.push({i,e:source,target:pair[1]});if(overlaps(source))availableByEan[source.ean].sharedOut=true;}});
    for(const line of sharing.lines){const a=line.split(";"),date=dateParts(a[0]);if(!date)continue;const d=getDay(date);for(const x of inCols)if(active(x.e,date.key)){const v=Math.max(0,number(a[x.i]));getEanDay(d,x.e.ean).sharedIn+=v;d.sharedIn+=v;}for(const x of outCols)if(active(x.e,date.key)){const v=Math.max(0,number(a[x.i]));getEanDay(d,x.e.ean).sharedOut+=v;d.sharedOut+=v;}}
   }
   const result={year,month,days:Array.from(dayMap.values()).sort((a,b)=>a.day-b.day),hasProduction:!!production,hasSharing:!!sharing,availableByEan,dataRowCount:(production?.lines.length||0)+(sharing?.lines.length||0),estimatedBytes:((productionText||'').length+(sharingText||'').length)*2};
   window.ENERKOM_SYSTEM_MONITOR?.registerData('Členové · hodinová data',result.dataRowCount,result.estimatedBytes,year+'-'+mm);
   window.ENERKOM_SYSTEM_MONITOR?.recordWork('Členové · měsíční agregace',performance.now()-monitorMonthStarted);
   return result;
  })();
  cache.set(key,task);
  try{return await task;}catch(error){cache.delete(key);throw error;}
 }
 async function loadYear(eans,year){
  const result=await Promise.all(Array.from({length:12},(_,i)=>loadMonth(eans,year,i+1)));
  const monitorYearStarted=performance.now();
  const output=result.map((m,i)=>{
   if(!m)return null;
   const eanValues={};
   for(const day of m.days)for(const [ean,values] of Object.entries(day.eanValues||{})){const total=eanValues[ean]||(eanValues[ean]={generation:0,consumption:0,consumptionDuringFve:0,sharedIn:0,sharedOut:0});for(const key of Object.keys(total))total[key]+=Number(values[key])||0;}
   return {month:i+1,generation:m.days.reduce((s,d)=>s+d.generation,0),consumption:m.days.reduce((s,d)=>s+d.consumption,0),sharedIn:m.days.reduce((s,d)=>s+d.sharedIn,0),sharedOut:m.days.reduce((s,d)=>s+d.sharedOut,0),eanValues,availableByEan:m.availableByEan||{},available:true};
  });
  const yearRows=result.reduce((n,m)=>n+(m?.dataRowCount||0),0),yearBytes=result.reduce((n,m)=>n+(m?.estimatedBytes||0),0);
  window.ENERKOM_SYSTEM_MONITOR?.registerData('Členové · hodinová data',yearRows,yearBytes,'Roční souhrn '+year);
  window.ENERKOM_SYSTEM_MONITOR?.recordWork('Členové · roční agregace',performance.now()-monitorYearStarted);
  return output;
 }
 window.EnerkomMemberGraphData={loadMonth,loadYear,monthNames};
})();