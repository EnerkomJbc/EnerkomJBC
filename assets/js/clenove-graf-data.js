(function(){
 "use strict";
 const cache=new Map();
 const monthNames=["leden","únor","březen","duben","květen","červen","červenec","srpen","září","říjen","listopad","prosinec"];
 function number(value){if(value==null||value==="")return 0;const n=Number(String(value).trim().replace(/\s/g,"").replace(",", "."));return Number.isFinite(n)?n:0;}
 function dateParts(value){const m=String(value||"").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);return m?{year:Number(m[3]),month:Number(m[2]),day:Number(m[1]),key:m[3]+"-"+String(m[2]).padStart(2,"0")+"-"+String(m[1]).padStart(2,"0")}:null;}
 async function csv(path){try{const r=await fetch(path,{cache:"no-cache"});if(!r.ok)return null;return await r.text();}catch(_){return null;}}
 function rows(text){if(!text)return null;const lines=text.replace(/^\uFEFF/,"").trim().split(/\r?\n/);if(lines.length<2)return null;return {header:lines[0].split(";"),lines:lines.slice(1)};}
 async function loadMonth(eans,year,month){
  const key=year+"-"+String(month).padStart(2,"0");
  if(cache.has(key))return cache.get(key);
  const task=(async()=>{
   const mm=String(month).padStart(2,"0"),base="DATA_WEB/HOURLY/"+year+"/";
   const [productionText,sharingText]=await Promise.all([
    csv(base+"edc_vyroba_"+year+"-"+mm+".csv"),
    csv(base+"edc_sdileni_"+year+"-"+mm+".csv")
   ]);
   const production=rows(productionText),sharing=rows(sharingText);
   if(!production&&!sharing)return null;
   const producers=(eans||[]).filter(e=>e.direction==="výroba").map(e=>String(e.ean));
   const consumers=(eans||[]).filter(e=>e.direction==="spotřeba").map(e=>String(e.ean));
   const dayMap=new Map();
   function getDay(date){let d=dayMap.get(date.key);if(!d){d={date:date.key,day:date.day,generation:0,consumption:0,sharedIn:0,sharedOut:0};dayMap.set(date.key,d);}return d;}
   if(production){
    const genCols=producers.map(e=>production.header.indexOf("IN-"+e+"-D")).filter(i=>i>3);
    const conCols=consumers.map(e=>production.header.indexOf("IN-"+e+"-O")).filter(i=>i>3);
    for(const line of production.lines){const a=line.split(";"),date=dateParts(a[0]);if(!date)continue;const d=getDay(date);for(const i of genCols)d.generation+=Math.max(0,number(a[i]));for(const i of conCols)d.consumption+=Math.abs(number(a[i]));}
   }
   if(sharing){
    const genSet=new Set(producers),conSet=new Set(consumers);
    const inCols=[],outCols=[];
    sharing.header.forEach((name,i)=>{if(i<4)return;const pair=name.split("-");if(pair.length!==2)return;if(conSet.has(pair[1]))inCols.push(i);if(genSet.has(pair[0]))outCols.push(i);});
    for(const line of sharing.lines){const a=line.split(";"),date=dateParts(a[0]);if(!date)continue;const d=getDay(date);for(const i of inCols)d.sharedIn+=Math.max(0,number(a[i]));for(const i of outCols)d.sharedOut+=Math.max(0,number(a[i]));}
   }
   return {year,month,days:Array.from(dayMap.values()).sort((a,b)=>a.day-b.day),hasProduction:!!production,hasSharing:!!sharing};
  })();
  cache.set(key,task);
  try{return await task;}catch(error){cache.delete(key);throw error;}
 }
 async function loadYear(eans,year){const result=await Promise.all(Array.from({length:12},(_,i)=>loadMonth(eans,year,i+1)));return result.map((m,i)=>m?{month:i+1,generation:m.days.reduce((s,d)=>s+d.generation,0),consumption:m.days.reduce((s,d)=>s+d.consumption,0),sharedIn:m.days.reduce((s,d)=>s+d.sharedIn,0),sharedOut:m.days.reduce((s,d)=>s+d.sharedOut,0),available:true}:null);}
 window.EnerkomMemberGraphData={loadMonth,loadYear,monthNames};
})();