(function(){
 "use strict";
 function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
 const series=[{key:"generation",label:"Výroba",color:"#269b62"},{key:"consumption",label:"Odběr",color:"#e58b32"},{key:"sharedIn",label:"Přijaté sdílení",color:"#2878c8"},{key:"sharedOut",label:"Předané sdílení",color:"#8b62b5"}];
 function eanLabel(e){const source=e.sourceData||{};const base=e.direction==="výroba"?(source["Označení FVE"]||e.ean):(source["Místo odběru"]||e.ean);return String(base||e.ean).replace(/^odběr\s*/i,"").trim()+" · "+(e.direction==="výroba"?"EANd ":"EANo ")+String(e.ean||"").slice(-6);}
 function draw(container,items,xLabels,emptyText,eans){
  const plot=make("div","members-graph-plot");
  if(!items||!items.some(Boolean)){plot.append(make("div","members-graph-empty",emptyText||"Pro toto období zatím nejsou v hodinových datech EDC dostupné hodnoty."));container.replaceChildren(plot);return;}
  const width=1000,height=270,left=62,right=18,top=16,bottom=34,innerW=width-left-right,innerH=height-top-bottom,n=items.length;
  const visible=new Set(series.map(s=>s.key)),visibleEans=new Set((eans||[]).map(e=>e.ean));
  function valueFor(day,key){let total=0;for(const e of eans||[]){if(!visibleEans.has(e.ean))continue;const values=day&&day.eanValues&&day.eanValues[e.ean];if(values)total+=Number(values[key])||0;}return total;}
  function paint(){
   const active=series.filter(s=>visible.has(s.key));
   const values=active.flatMap(s=>items.filter(Boolean).map(d=>valueFor(d,s.key)));
   const max=Math.max(0.01,...values)*1.12;
   const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
   svg.setAttribute("viewBox","0 0 "+width+" "+height);svg.setAttribute("role","img");svg.setAttribute("aria-label","Graf hodinových hodnot EDC se součty vybraných EANů v kWh");
   function node(tag,attrs,text){const el=document.createElementNS("http://www.w3.org/2000/svg",tag);Object.entries(attrs||{}).forEach(([k,v])=>el.setAttribute(k,String(v)));if(text!==undefined)el.textContent=text;svg.append(el);return el;}
   for(let i=0;i<=4;i++){const y=top+innerH*i/4;node("line",{x1:left,y1:y,x2:width-right,y2:y,stroke:"#e5ece5","stroke-width":1});node("text",{x:left-10,y:y+4,"text-anchor":"end",fill:"#718071","font-size":13},(max*(1-i/4)).toLocaleString("cs-CZ",{maximumFractionDigits:2}));}
   active.forEach(s=>{let segment=[];const flush=()=>{if(segment.length)node("polyline",{points:segment.join(" "),fill:"none",stroke:s.color,"stroke-width":3,"stroke-linecap":"round","stroke-linejoin":"round"});segment=[];};items.forEach((d,i)=>{if(!d){flush();return;}const x=left+(n<=1?innerW/2:i*innerW/(n-1)),y=top+innerH-(Math.max(0,valueFor(d,s.key))/max)*innerH;segment.push(x.toFixed(1)+","+y.toFixed(1));});flush();items.forEach((d,i)=>{if(!d)return;const x=left+(n<=1?innerW/2:i*innerW/(n-1)),y=top+innerH-(Math.max(0,valueFor(d,s.key))/max)*innerH;node("circle",{cx:x,cy:y,r:3.5,fill:s.color,stroke:"#fff","stroke-width":1.5});});});
   const step=Math.max(1,Math.ceil(xLabels.length/12));xLabels.forEach((label,i)=>{if(i%step!==0&&i!==xLabels.length-1)return;const x=left+(n<=1?innerW/2:i*innerW/(n-1));node("text",{x,y:height-9,"text-anchor":"middle",fill:"#718071","font-size":12},label);});
   plot.replaceChildren(svg);
   const legend=make("div","members-graph-legend");
   series.forEach(s=>{const item=make("span","members-graph-legend-item"),swatch=make("i","");item.setAttribute("role","button");item.setAttribute("tabindex","0");item.setAttribute("aria-pressed",visible.has(s.key)?"true":"false");item.title=(visible.has(s.key)?"Skrýt řadu: ":"Zobrazit řadu: ")+s.label;item.style.cursor="pointer";item.style.userSelect="none";item.style.outline="none";swatch.style.background=visible.has(s.key)?s.color:"#aeb5ae";item.style.color=visible.has(s.key)?"":"#929a92";item.append(swatch,document.createTextNode(s.label));const toggle=()=>{if(visible.has(s.key))visible.delete(s.key);else visible.add(s.key);paint();};item.addEventListener("click",toggle);item.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();toggle();}});legend.append(item);});
   const lists=make("div","members-graph-ean-lists");
   [["výroba","Výrobní zdroje","#269b62"],["spotřeba","Odběrná místa","#e58b32"]].forEach(([direction,label,color])=>{
    const group=make("div","members-graph-ean-group"),heading=make("strong","members-graph-ean-heading",label),list=make("div","members-graph-ean-items");
    (eans||[]).filter(e=>e.direction===direction).forEach(e=>{
     const on=visibleEans.has(e.ean),item=make("span","members-graph-ean-item"),swatch=make("i","");item.setAttribute("role","button");item.setAttribute("tabindex","0");item.setAttribute("aria-pressed",on?"true":"false");item.title=(on?"Skrýt EAN: ":"Zobrazit EAN: ")+e.ean;item.style.cursor="pointer";item.style.userSelect="none";item.style.color=on?"":"#929a92";swatch.style.background=on?color:"#aeb5ae";item.append(swatch,document.createTextNode(eanLabel(e)));const toggle=()=>{if(visibleEans.has(e.ean))visibleEans.delete(e.ean);else visibleEans.add(e.ean);paint();};item.addEventListener("click",toggle);item.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();toggle();}});list.append(item);
    });
    if(!list.childElementCount)list.append(make("span","members-graph-ean-empty","Žádné EANy"));group.append(heading,list);lists.append(group);
   });
   container.replaceChildren(plot,legend,lists);
  }
  paint();
 }
 function noteText(eans,kind){return (eans||[]).length+" související EANy · "+kind+" · hodnoty v kWh";}
 function render(container,context){
  const card=make("section","members-graph-card");let year=new Date().getFullYear();
  const head=make("div","members-graph-head"),title=make("h3","members-graph-title",context.groupLabel?"Měsíční součty skupiny sdílení":"Měsíční součty člena"),periodNode=make("div","members-graph-period"),expand=make("button","members-graph-expand");expand.innerHTML="<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 16v5\"/><path d=\"M16 14v7\"/><path d=\"M20 10v11\"/><path d=\"m22 3-8.5 8.5-5-5L2 13\"/></svg>";expand.type="button";expand.title="Otevřít rozšířenou analýzu";expand.setAttribute("aria-label","Otevřít rozšířenou analýzu");expand.addEventListener("click",()=>{if(typeof context.onExpand==="function")context.onExpand();});
  const prev=make("button","members-graph-nav","‹");prev.type="button";prev.setAttribute("aria-label","Předchozí rok");
  const value=make("strong","",String(year));const next=make("button","members-graph-nav","›");next.type="button";next.setAttribute("aria-label","Následující rok");
  periodNode.append(prev,value,next);head.append(title,periodNode,expand);
  const chart=make("div",""),note=make("p","members-graph-note",noteText(context.eans,"měsíční součty"));
  card.append(head,chart,note);container.replaceChildren(card);let request=0;
  async function load(){const current=++request;chart.replaceChildren(make("div","members-graph-empty","Načítám hodinová data EDC…"));try{
   const now=new Date(),currentYear=now.getFullYear(),anchorYear=year===currentYear?currentYear:year,anchorMonth=year===currentYear?now.getMonth():11;
   const periods=Array.from({length:12},(_,i)=>{const date=new Date(anchorYear,anchorMonth-11+i,1);return {year:date.getFullYear(),month:date.getMonth()+1};});
   const months=await Promise.all(periods.map(p=>context.dataApi.loadMonth(context.eans,p.year,p.month)));if(current!==request)return;
   const data=months.map((m,i)=>{
    if(!m)return null;
    const eanValues={};
    for(const day of m.days||[])for(const [ean,values] of Object.entries(day.eanValues||{})){const total=eanValues[ean]||(eanValues[ean]={generation:0,consumption:0,consumptionDuringFve:0,sharedIn:0,sharedOut:0});for(const key of Object.keys(total))total[key]+=Number(values[key])||0;}
    const availableByEan=m.availableByEan||{};
    const available=(context.eans||[]).some(e=>{const a=availableByEan[e.ean];return !!(a&&(e.direction==="výroba"?(a.generation||a.sharedOut):(a.consumption||a.sharedIn)));});
    return {month:periods[i].month,year:periods[i].year,eanValues,availableByEan,available};
   });
   const labels=periods.map(p=>context.dataApi.monthNames[p.month-1].slice(0,3)+" "+String(p.year).slice(-2));
   const hasMemberData=m=>!!(m&&m.available&&Object.keys(m.eanValues||{}).some(ean=>(context.eans||[]).some(e=>e.ean===ean)));
   if(!data.some(hasMemberData)){draw(chart,[],[],"Za posledních 12 měsíců nejsou dostupná hodinová data EDC pro EANy tohoto člena.",context.eans);return;}
   draw(chart,data.map(d=>d&&hasMemberData(d)?d:null),labels,"Pro toto období nejsou dostupná hodinová data EDC.",context.eans);
  }catch(e){if(current===request)chart.replaceChildren(make("div","members-error","Data grafu se nepodařilo načíst: "+String(e.message||e)));}}
  prev.addEventListener("click",()=>{year--;value.textContent=String(year);load();});next.addEventListener("click",()=>{year++;value.textContent=String(year);load();});
  load();
 }
 window.EnerkomMemberYearGraph={render};
})();