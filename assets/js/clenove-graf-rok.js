(function(){
 "use strict";
 function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
 const series=[
  {key:"generation",label:"Výroba",color:"#269b62"},
  {key:"consumption",label:"Odběr",color:"#e58b32"},
  {key:"sharedIn",label:"Přijaté sdílení",color:"#2878c8"},
  {key:"sharedOut",label:"Předané sdílení",color:"#8b62b5"}
 ];
 function draw(container,items,xLabels,emptyText){
  const plot=make("div","members-graph-plot");
  if(!items||!items.some(Boolean)){plot.append(make("div","members-graph-empty",emptyText||"Pro toto období zatím nejsou v hodinových datech EDC dostupné hodnoty."));container.replaceChildren(plot);return;}
  const width=1000,height=270,left=62,right=18,top=16,bottom=34,innerW=width-left-right,innerH=height-top-bottom,n=items.length;
  const visible=new Set(series.map(s=>s.key));
  function paint(){
   const active=series.filter(s=>visible.has(s.key));
   const values=active.flatMap(s=>items.filter(Boolean).map(d=>Number(d[s.key])||0));
   const max=Math.max(0.01,...values)*1.12;
   const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
   svg.setAttribute("viewBox","0 0 "+width+" "+height);svg.setAttribute("role","img");svg.setAttribute("aria-label","Graf hodinových hodnot EDC se součty v kWh");
   function node(tag,attrs,text){const el=document.createElementNS("http://www.w3.org/2000/svg",tag);Object.entries(attrs||{}).forEach(([k,v])=>el.setAttribute(k,String(v)));if(text!==undefined)el.textContent=text;svg.append(el);return el;}
   for(let i=0;i<=4;i++){const y=top+innerH*i/4;node("line",{x1:left,y1:y,x2:width-right,y2:y,stroke:"#e5ece5","stroke-width":1});node("text",{x:left-10,y:y+4,"text-anchor":"end",fill:"#718071","font-size":13},(max*(1-i/4)).toLocaleString("cs-CZ",{maximumFractionDigits:2}));}
   active.forEach(s=>{const points=[];items.forEach((d,i)=>{if(!d)return;const x=left+(n<=1?innerW/2:i*innerW/(n-1)),y=top+innerH-(Math.max(0,Number(d[s.key])||0)/max)*innerH;points.push(x.toFixed(1)+","+y.toFixed(1));});if(points.length)node("polyline",{points:points.join(" "),fill:"none",stroke:s.color,"stroke-width":3,"stroke-linecap":"round","stroke-linejoin":"round"});items.forEach((d,i)=>{if(!d)return;const x=left+(n<=1?innerW/2:i*innerW/(n-1)),y=top+innerH-(Math.max(0,Number(d[s.key])||0)/max)*innerH;node("circle",{cx:x,cy:y,r:3.5,fill:s.color,stroke:"#fff","stroke-width":1.5});});});
   const step=Math.max(1,Math.ceil(xLabels.length/12));xLabels.forEach((label,i)=>{if(i%step!==0&&i!==xLabels.length-1)return;const x=left+(n<=1?innerW/2:i*innerW/(n-1));node("text",{x,y:height-9,"text-anchor":"middle",fill:"#718071","font-size":12},label);});
   plot.replaceChildren(svg);
   const legend=make("div","members-graph-legend");
   series.forEach(s=>{const item=make("span","members-graph-legend-item"),swatch=make("i","");item.setAttribute("role","button");item.setAttribute("tabindex","0");item.setAttribute("aria-pressed",visible.has(s.key)?"true":"false");item.title=(visible.has(s.key)?"Skrýt řadu: ":"Zobrazit řadu: ")+s.label;item.style.cursor="pointer";item.style.userSelect="none";item.style.outline="none";swatch.style.background=visible.has(s.key)?s.color:"#aeb5ae";item.style.color=visible.has(s.key)?"":"#929a92";item.append(swatch,document.createTextNode(s.label));const toggle=()=>{if(visible.has(s.key))visible.delete(s.key);else visible.add(s.key);paint();};item.addEventListener("click",toggle);item.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();toggle();}});legend.append(item);});
   container.replaceChildren(plot,legend);
  }
  paint();
 }
 function noteText(eans,kind){return (eans||[]).length+" související EANy · "+kind+" · hodnoty v kWh";}

 function render(container,context){
  const card=make("section","members-graph-card");let year=new Date().getFullYear();
  const head=make("div","members-graph-head"),title=make("h3","members-graph-title","Měsíční součty člena"),period=make("div","members-graph-period");
  const prev=make("button","members-graph-nav","‹");prev.type="button";prev.setAttribute("aria-label","Předchozí rok");
  const value=make("strong","",String(year));
  const next=make("button","members-graph-nav","›");next.type="button";next.setAttribute("aria-label","Následující rok");
  period.append(prev,value,next);head.append(title,period);
  const chart=make("div","");const note=make("p","members-graph-note",noteText(context.eans,"měsíční součty"));
  card.append(head,chart,note);container.replaceChildren(card);
  let request=0;
  async function load(){const current=++request;chart.replaceChildren(make("div","members-graph-empty","Načítám hodinová data EDC…"));try{
   const data=await context.dataApi.loadYear(context.eans,year);if(current!==request)return;
   const labels=context.dataApi.monthNames.map(x=>x.slice(0,3));
   draw(chart,data.map(d=>d&&d.available?d:null),labels,"Pro tento rok zatím nejsou dostupná hodinová data EDC.");
  }catch(e){if(current===request)chart.replaceChildren(make("div","members-error","Data grafu se nepodařilo načíst: "+String(e.message||e)));}}
  prev.addEventListener("click",()=>{year--;value.textContent=String(year);load();});
  next.addEventListener("click",()=>{year++;value.textContent=String(year);load();});
  load();
 }
 window.EnerkomMemberYearGraph={render};
})();