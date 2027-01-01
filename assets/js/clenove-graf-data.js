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
   const mm=String(month).padStart(2,"0"),period=year+"-"+mm,base="DATA_WEB/HOURLY/"+year+"/";
   const [sdsText,productionText]=await Promise.all([csv("DATA_WEB/SDS/"+year+"/"+period+".json"),csv(base+"edc_vyroba_"+period+".csv")]);
   if(!sdsText)return null;
   const sds=JSON.parse(sdsText);
   if(sds.period!==period||!Array.isArray(sds.edc?.daily)||!Array.isArray(sds.monthly?.relations)||!Array.isArray(sds.edc?.monthly?.eans))throw Error("SDS nemá platnou strukturu za "+period+".");
   const monitorMonthStarted=performance.now(),production=rows(productionText);
   const producers=(eans||[]).filter(e=>e.direction==="výroba"),consumers=(eans||[]).filter(e=>e.direction==="spotřeba"),connectedSourcesByConsumer={};
   sds.monthly.relations.forEach(r=>{if(r.active===false)return;(connectedSourcesByConsumer[r.eanO]||(connectedSourcesByConsumer[r.eanO]=[])).push(r.eanD);});
   const monthStart=period+"-01",monthEnd=period+"-"+String(new Date(year,month,0).getDate()).padStart(2,"0");
   const overlaps=e=>(!e.validFrom||e.validFrom<=monthEnd)&&(!e.validTo||e.validTo>=monthStart);
   const availableByEan={};
   (eans||[]).forEach(e=>{
    const item=sds.edc.monthly.eans.find(x=>x.ean===e.ean);
    const relations=sds.monthly.relations.filter(r=>r.active!==false&&(r.eanD===e.ean||r.eanO===e.ean));
    availableByEan[e.ean]={
     generation:e.direction==="výroba"&&!!item?.production?.available&&overlaps(e),
     consumption:e.direction==="spotřeba"&&!!item?.consumption?.available&&overlaps(e),
     sharedIn:e.direction==="spotřeba"&&relations.some(r=>r.eanO===e.ean)&&overlaps(e),
     sharedOut:e.direction==="výroba"&&relations.some(r=>r.eanD===e.ean)&&overlaps(e)
    };
   });
   const dayMap=new Map();
   for(const sourceDay of sds.edc.daily){
    const dayNumber=Number(sourceDay.date.slice(8,10)),day={date:sourceDay.date,day:dayNumber,generation:0,consumption:0,sharedIn:0,sharedOut:0,eanValues:{}};
    const valuesByEan=new Map(sourceDay.eans.map(x=>[x.ean,x]));
    for(const e of eans||[]){
     const metric=valuesByEan.get(e.ean),entry={generation:0,consumption:0,consumptionDuringFve:0,sharedIn:0,sharedOut:0};
     if(metric?.direction==="výroba"&&metric.production?.kwh!==null)entry.generation=Number(metric.production.kwh)||0;
     if(metric?.direction==="spotřeba"&&metric.consumption?.kwh!==null)entry.consumption=Number(metric.consumption.kwh)||0;
     day.eanValues[e.ean]=entry;day.generation+=entry.generation;day.consumption+=entry.consumption;
    }
    for(const relation of (sds.daily.find(x=>x.date===sourceDay.date)?.relations||[])){
     if(relation.active===false||relation.kwh===null)continue;
     const value=Number(relation.kwh)||0,source=day.eanValues[relation.eanD],consumer=day.eanValues[relation.eanO];
     if(source){source.sharedOut+=value;day.sharedOut+=value;}
     if(consumer){consumer.sharedIn+=value;day.sharedIn+=value;}
    }
    dayMap.set(day.date,day);
   }
   // Hodinový EDC doplněk slouží pouze pro metriku spotřeby v době výroby FVE.
   // Výroba, spotřeba a sdílení po dnech i měsících se přebírají z SDS.
   if(production){
    const genCols=producers.map(e=>({e,i:production.header.indexOf("IN-"+e.ean+"-D")})).filter(x=>x.i>3);
    const conCols=consumers.map(e=>({e,i:production.header.indexOf("IN-"+e.ean+"-O")})).filter(x=>x.i>3);
    for(const line of production.lines){
     const a=line.split(";"),date=dateParts(a[0]);if(!date)continue;
     const day=dayMap.get(date.key);if(!day)continue;
     const generationByEan={};
     for(const x of genCols)if(active(x.e,date.key))generationByEan[x.e.ean]=Math.max(0,number(a[x.i]));
     for(const x of conCols)if(active(x.e,date.key)){
      const entry=day.eanValues[x.e.ean];if(!entry)continue;
      const value=Math.abs(number(a[x.i]));
      if((connectedSourcesByConsumer[x.e.ean]||[]).some(source=>(generationByEan[source]||0)>=0.08))entry.consumptionDuringFve+=value;
     }
    }
   }
   const days=Array.from(dayMap.values()).sort((a,b)=>a.day-b.day);
   const sdsBytes=JSON.stringify(sds).length*2,result={year,month,days,hasProduction:!!sds.edc.sources?.production?.available,hasSharing:!!sds.edc.sources?.sharing?.available,availableByEan,dataRowCount:(production?.lines.length||0)+sds.monthly.relations.length,estimatedBytes:(productionText||"").length*2+sdsBytes};
   window.ENERKOM_SYSTEM_MONITOR?.registerData("Členové · SDS + hodinový doplněk",result.dataRowCount,result.estimatedBytes,period);
   window.ENERKOM_SYSTEM_MONITOR?.recordWork("Členové · denní agregace SDS",performance.now()-monitorMonthStarted);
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
  window.ENERKOM_SYSTEM_MONITOR?.registerData('Členové · SDS + hodinový doplněk',yearRows,yearBytes,'Roční souhrn '+year);
  window.ENERKOM_SYSTEM_MONITOR?.recordWork('Členové · roční agregace',performance.now()-monitorYearStarted);
  return output;
 }
 window.EnerkomMemberGraphData={loadMonth,loadYear,monthNames};
})();