(function(){
"use strict";
const NS="http://www.w3.org/2000/svg";
const METRICS=[{key:"generation",label:"Výroba",color:"#269b62"},{key:"consumption",label:"Spotřeba",color:"#e58b32"},{key:"sharedIn",label:"Přijaté sdílení",color:"#2878c8"},{key:"sharedOut",label:"Předané sdílení",color:"#8b62b5"}];
const PALETTE=["#269b62","#e58b32","#2878c8","#8b62b5","#c44f70","#2b9caa","#a18431","#6477bd","#78934b","#a05b35","#567f91","#9b6b9b"];
const MONTHS=["leden","únor","březen","duben","květen","červen","červenec","srpen","září","říjen","listopad","prosinec"];
const fmt=n=>Number(n||0).toLocaleString("cs-CZ",{maximumFractionDigits:2}),money=n=>Number(n||0).toLocaleString("cs-CZ",{maximumFractionDigits:0});
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const btn=(label,cls)=>{const e=make("button",cls,label);e.type="button";return e;};
function dateKey(s){const m=String(s||"").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);return m?m[3]+"-"+String(m[2]).padStart(2,"0")+"-"+String(m[1]).padStart(2,"0"):String(s||"").slice(0,10);}
function num(v){if(v==null||v==="")return 0;const n=Number(String(v).trim().replace(/\s/g,"").replace(",","."));return Number.isFinite(n)?n:0;}
function active(e,d){return (!e.validFrom||e.validFrom<=d)&&(!e.validTo||e.validTo>=d);}
function parseSemi(t){return String(t||"").replace(/^\uFEFF/,"").trim().split(/\r?\n/).map(x=>x.split(";"));}
function eanName(e){const s=e.sourceData||{},v=e.direction==="výroba"?(s["Označení FVE"]||s["Místo výroby"]||e.ean):(s["Místo odběru"]||e.ean);return String(v||e.ean).replace(/^odběr\s*/i,"").trim()+" · "+String(e.ean||"").slice(-6);}
async function getText(url){const r=await fetch(url,{cache:"no-cache"});if(!r.ok)throw Error("HTTP "+r.status+" – "+url);return r.text();}
async function loadHourlyMonth(year,month,eans){
 const mm=String(month).padStart(2,"0"),base="DATA_WEB/HOURLY/"+year+"/";
 const [pt,st]=await Promise.all([getText(base+"edc_vyroba_"+year+"-"+mm+".csv").catch(()=>null),getText(base+"edc_sdileni_"+year+"-"+mm+".csv").catch(()=>null)]);
 if(!pt&&!st)throw Error("Pro "+MONTHS[month-1]+" "+year+" nejsou dostupné hodinové soubory EDC.");
 const map=new Map();
 function point(date,hour){const k=date+"T"+String(hour).padStart(2,"0")+":00";let p=map.get(k);if(!p){p={date,hour,label:String(hour).padStart(2,"0")+":00",eanValues:{}};map.set(k,p);}return p;}
 function ev(p,ean){return p.eanValues[ean]||(p.eanValues[ean]={generation:0,consumption:0,sharedIn:0,sharedOut:0});}
 const producers=(eans||[]).filter(e=>e.direction==="výroba"),consumers=(eans||[]).filter(e=>e.direction==="spotřeba");
 if(pt){const rows=parseSemi(pt),header=rows.shift()||[],cols=[];for(const e of producers){const i=header.indexOf("IN-"+e.ean+"-D");if(i>3)cols.push({e,i,k:"generation"});}for(const e of consumers){const i=header.indexOf("IN-"+e.ean+"-O");if(i>3)cols.push({e,i,k:"consumption"});}for(const a of rows){if(a.length<5)continue;const d=dateKey(a[0]),h=Number(a[1]);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(h))continue;const p=point(d,h);for(const c of cols){if(!active(c.e,d))continue;const v=num(a[c.i]);ev(p,c.e.ean)[c.k]+=c.k==="consumption"?Math.abs(v):Math.max(0,v);}}}
 if(st){const rows=parseSemi(st),header=rows.shift()||[],inCols=[],outCols=[],byC=new Map(consumers.map(e=>[e.ean,e])),byP=new Map(producers.map(e=>[e.ean,e]));header.forEach((name,i)=>{if(i<4)return;const pair=name.split("-");if(pair.length!==2)return;const target=byC.get(pair[1]),source=byP.get(pair[0]);if(target)inCols.push({i,e:target});if(source)outCols.push({i,e:source});});for(const a of rows){if(a.length<5)continue;const d=dateKey(a[0]),h=Number(a[1]);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(h))continue;const p=point(d,h);for(const c of inCols)if(active(c.e,d))ev(p,c.e.ean).sharedIn+=Math.max(0,num(a[c.i]));for(const c of outCols)if(active(c.e,d))ev(p,c.e.ean).sharedOut+=Math.max(0,num(a[c.i]));}}
 return Array.from(map.values()).sort((a,b)=>a.date.localeCompare(b.date)||a.hour-b.hour);
}
async function loadSpot(year,months,mode,vat,fee,status){
 const out=new Map(),base=new Map(),errors=[];
 await Promise.all(months.map(async item=>{const yy=typeof item==="number"?year:item.year,month=typeof item==="number"?item:item.month,mm=String(month).padStart(2,"0"),url="DATA_WEB/HOURLY/"+yy+"/spot_"+yy+"-"+mm+".csv";try{const csv=await getText(url),lines=csv.replace(/^\uFEFF/,"").trim().split(/\r?\n/);if((lines[0]||"").replace(/\r/g,"").trim()!=='"datetime","price_1h","price_1d"')throw Error("Neplatná hlavička SPOT CSV");for(let i=1;i<lines.length;i++){const c=lines[i].replace(/\r/g,"").replace(/^"|"$/g,"").split('","');if(c.length!==3)continue;const stamp=c[0],date=stamp.slice(0,10),rawText=mode==="hour"?c[1]:c[2],raw=Number(rawText);if(rawText===""||!Number.isFinite(raw))continue;const multiplier=vat?1.21:1,key=mode==="hour"?stamp.slice(0,13):date;out.set(key,(raw*1000+fee)*multiplier);base.set(key,raw*1000*multiplier);}}catch(e){errors.push(MONTHS[month-1]+" "+yy+": "+String(e.message||e));}}));
 if(status)status.textContent=errors.length?"SPOT: chybí archiv "+errors.length+" měsíčních souborů.":"SPOT: archivní ceny načteny.";
 return {values:out,baseValues:base,errors};
}
function createModal(ctx){
 const member=ctx.member,eans=ctx.eans||[],api=ctx.dataApi,initialMode=ctx.initialMode==="period"?"month":"year",initialYear=ctx.year||new Date().getFullYear();
 const overlay=make("div","members-analysis-overlay"),dialog=make("section","members-analysis-window");dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-label","Analýza sdílení");
 const header=make("header","members-analysis-header"),heading=make("div","members-analysis-heading");
 const title=make("h2","","Analýza sdílení –");
 const producers=new Set(eans.filter(e=>e.direction==="výroba").map(e=>e.energySiteId||e.ean)).size;
 const consumers=new Set(eans.filter(e=>e.direction==="spotřeba").map(e=>e.energySiteId||e.ean)).size;
 const memberIcon=document.createElementNS(NS,"svg");memberIcon.setAttribute("class","members-analysis-member-icon");memberIcon.setAttribute("viewBox","0 0 40 30");memberIcon.setAttribute("width","27");memberIcon.setAttribute("height","23");memberIcon.setAttribute("aria-hidden","true");
 const people=[];
 if(consumers>0&&producers>0)people.push({x:11,color:"#ed963b"},{x:29,color:"#269b72"});
 else{const color=consumers>0?"#ed963b":"#269b72";if(Math.max(consumers,producers)>1)people.push({x:11,color},{x:29,color});else people.push({x:20,color});}
 if(member&&member.active===false)people.forEach(person=>person.color="#9ca3af");
 people.forEach(person=>{const head=document.createElementNS(NS,"circle");head.setAttribute("cx",String(person.x));head.setAttribute("cy","7");head.setAttribute("r","5.5");head.setAttribute("fill","none");head.setAttribute("stroke",person.color);head.setAttribute("stroke-width","2");const body=document.createElementNS(NS,"path");body.setAttribute("d",person.x===20?"M7 28c.5-8 4.5-12 13-12s12.5 4 13 12Z":(person.x===11?"M1 28c.4-7.5 3.5-11.5 10-11.5S20.6 20.5 21 28Z":"M19 28c.4-7.5 3.5-11.5 10-11.5S39.6 20.5 40 28Z"));body.setAttribute("fill","none");body.setAttribute("stroke",person.color);body.setAttribute("stroke-width","2");body.setAttribute("stroke-linecap","round");body.setAttribute("stroke-linejoin","round");memberIcon.append(head,body);});
 const memberName=make("strong","members-analysis-member-name",member&& (member.aliasName||member.name)||"Člen");
 title.append(memberIcon,memberName);heading.append(title);
 const actions=make("div","members-analysis-actions"),max=btn("⛶","members-analysis-icon"),close=btn("×","members-analysis-icon");max.title="Maximalizovat / obnovit velikost";max.setAttribute("aria-label",max.title);close.title="Zavřít";close.setAttribute("aria-label","Zavřít analýzu");actions.append(max,close);header.append(heading,actions);
 const toolbar=make("div","members-analysis-toolbar"),chartArea=make("div","members-analysis-chart-area"),status=make("div","members-analysis-status","Připraveno.");
 const control=(label,node)=>{const w=make("label","members-analysis-control");w.append(make("span","",label),node);return w;};
 const mode=make("select","");[["year","Ročně · měsíční součty"],["month","Měsíčně · denní součty"],["hour","Hodinově · hodinové hodnoty"]].forEach(([v,l])=>{const o=make("option","",l);o.value=v;mode.append(o);});mode.value=initialMode;
 const year=make("input","");year.type="number";year.min="2020";year.max="2100";year.value=String(initialYear);
 const month=make("select","");MONTHS.forEach((m,i)=>{const o=make("option","",m);o.value=String(i+1);month.append(o);});month.value=String(new Date().getMonth()+1);
 const from=make("input","");from.type="date";const currentMonth=String(new Date().getMonth()+1).padStart(2,"0"),lastDay=new Date(initialYear,new Date().getMonth()+1,0).getDate();from.value=initialYear+"-"+currentMonth+"-01";const to=make("input","");to.type="date";to.value=initialYear+"-"+currentMonth+"-"+String(lastDay).padStart(2,"0");
 const apply=btn("Použít rozsah","members-analysis-apply");toolbar.append(control("Zobrazení",mode),control("Rok",year),control("Měsíc",month),control("Od",from),control("Do",to),apply);
 const options=make("div","members-analysis-options"),metricButtons=make("div","members-analysis-metric-buttons");
 const svgIcon=(kind)=>{const s=document.createElementNS(NS,"svg");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("aria-hidden","true");s.setAttribute("focusable","false");s.setAttribute("fill","none");s.setAttribute("stroke","currentColor");s.setAttribute("stroke-width","2");s.setAttribute("stroke-linecap","round");s.setAttribute("stroke-linejoin","round");const paths={generation:'<path d="M20.5 3.5C11 3.5 4.2 7.1 3.3 14.2c-.4 3.2 1.7 5.4 4.7 5.2 7.2-.5 11.8-7.4 12.5-15.9Z" fill="currentColor" stroke="none"/>',consumption:'<path d="M13.5 1 4 13h6l-.8 10L20 9h-6.2L13.5 1Z" fill="currentColor" stroke="none"/>',sharedIn:'<circle cx="6" cy="12" r="3" fill="currentColor"/><circle cx="18" cy="5" r="3" fill="currentColor"/><circle cx="18" cy="19" r="3" fill="currentColor"/><path d="m8.7 10.7 6.5-4.1M8.7 13.3l6.5 4.1"/>',sharedOut:'<circle cx="18" cy="12" r="3" fill="currentColor"/><circle cx="6" cy="5" r="3" fill="currentColor"/><circle cx="6" cy="19" r="3" fill="currentColor"/><path d="m8.7 6.7 6.5 4.1m-6.5 6.5 6.5-4.1"/>',sum:'<path d="M19 4H6l8 8-8 8h13"/>',each:'<path d="M4 5h16M4 12h16M4 19h16"/>',line:'<path d="M3 18 9 11l4 4 8-10"/><path d="M15 5h6v6"/>',bar:'<path d="M4 20V10h4v10zM10 20V4h4v16zM16 20v-7h4v7z"/>',spot:'<path d="M12 2v20M2 12h20"/><path d="m7 7 10 10m0-10L7 17"/>',vat:'<circle cx="7" cy="7" r="2"/><circle cx="17" cy="17" r="2"/><path d="m5 19 14-14"/>',fee:'<path d="M4 7h16M4 12h16M4 17h16"/>',};s.innerHTML=paths[kind]||paths.each;return s;};
 METRICS.forEach(m=>{const b=btn(m.label,"members-analysis-metric-toggle is-active");b.dataset.metric=m.key;b.style.setProperty("--metric-color",m.color);b.prepend(svgIcon(m.key));metricButtons.append(b);});
 const aggregationGroup=make("div","members-analysis-aggregation"),sumMode=btn("Součtově","members-analysis-mode-toggle is-active"),eachMode=btn("Samostatně","members-analysis-mode-toggle");sumMode.prepend(svgIcon("sum"));eachMode.prepend(svgIcon("each"));sumMode.dataset.value="sum";eachMode.dataset.value="each";aggregationGroup.append(sumMode,eachMode);
 const spotWrap=make("label","members-analysis-spot-toggle"),spot=make("input","");spot.type="checkbox";spotWrap.append(spot,svgIcon("spot"),make("strong","","SPOT"));
 const vatWrap=make("label","members-analysis-check"),vat=make("input","");vat.type="checkbox";vat.checked=true;vatWrap.append(vat,make("span","","DPH 21 %"));
 const fee=make("input","");fee.type="number";fee.step="1";fee.value="0";fee.className="members-analysis-fee";
 const feeControl=control("Paušál Kč/MWh",fee);
 const typeGroup=make("div","members-analysis-segment members-analysis-chart-types"),line=btn("Čárově","is-active"),bar=btn("Sloupcově","");line.dataset.value="line";bar.dataset.value="bar";line.prepend(svgIcon("line"));bar.prepend(svgIcon("bar"));typeGroup.append(line,bar);
 options.append(metricButtons,aggregationGroup,spotWrap,vatWrap,feeControl,typeGroup);
 const metrics=make("div","members-analysis-metrics"),metricChecks=new Map();METRICS.forEach(m=>{const l=make("label","members-analysis-check"),c=make("input","");c.type="checkbox";c.value=m.key;c.checked=true;l.append(c,make("span","",m.label));metrics.append(l);metricChecks.set(m.key,c);});
 vatWrap.hidden=true;feeControl.hidden=true;
 const eanPanel=make("div","members-analysis-eans"),eanHead=make("div","members-analysis-eans-head");eanHead.append(make("strong","","Datové vstupy"),make("span","",eans.length+" EAN"));const eanList=make("div","members-analysis-ean-list"),checks=new Map();
 eans.forEach((e,i)=>{const l=make("label","members-analysis-ean"),c=make("input","");c.type="checkbox";c.checked=true;c.value=e.ean;const sw=make("i","");sw.style.background=PALETTE[i%PALETTE.length];l.append(c,sw,make("span","",eanName(e)));eanList.append(l);checks.set(e.ean,c);});eanPanel.append(eanHead,eanList);
 const stats=make("div","members-analysis-stats"),plot=make("div","members-analysis-plot");chartArea.append(stats,plot,metrics,eanPanel);
 const footer=make("div","members-analysis-footer");footer.append(status,make("span","","Zdroj: hodinové soubory EDC a archiv SPOT ENERKOM."));dialog.append(header,toolbar,options,chartArea,footer);overlay.append(dialog);document.body.append(overlay);
 let lineOn=true,barOn=false,aggregation="sum",data=[],spotData=new Map(),spotBaseData=new Map(),request=0,maximized=false;const focus=document.activeElement;
 function closeModal(){overlay.remove();document.body.classList.remove("members-analysis-open");document.removeEventListener("keydown",keyHandler);if(focus&&focus.focus)focus.focus();}
 function keyHandler(ev){if(ev.key==="Escape")closeModal();}
 function setMax(){maximized=!maximized;dialog.classList.toggle("is-maximized",maximized);overlay.classList.toggle("is-maximized",maximized);max.textContent=maximized?"❐":"⛶";}
 close.addEventListener("click",closeModal);max.addEventListener("click",setMax);overlay.addEventListener("mousedown",ev=>{if(ev.target===overlay)closeModal();});document.addEventListener("keydown",keyHandler);document.body.classList.add("members-analysis-open");
 function selectedEans(){return eans.filter(e=>checks.get(e.ean)&&checks.get(e.ean).checked);}
 function selectedMetrics(){return [...metrics.querySelectorAll("input:checked")].map(x=>x.value);}
 function syncMetricButtons(){metricButtons.querySelectorAll("button").forEach(b=>{const on=!!(metricChecks.get(b.dataset.metric)&&metricChecks.get(b.dataset.metric).checked);b.classList.toggle("is-active",on);b.setAttribute("aria-pressed",String(on));});}
 function syncStyleButtons(){line.classList.toggle("is-active",lineOn);bar.classList.toggle("is-active",barOn);line.setAttribute("aria-pressed",String(lineOn));bar.setAttribute("aria-pressed",String(barOn));}
 function syncAggregationButtons(){sumMode.classList.toggle("is-active",aggregation==="sum");eachMode.classList.toggle("is-active",aggregation==="each");sumMode.setAttribute("aria-pressed",String(aggregation==="sum"));eachMode.setAttribute("aria-pressed",String(aggregation==="each"));}
 function setVisibility(){const m=mode.value;month.parentElement.hidden=m==="year";from.parentElement.hidden=m!=="hour";to.parentElement.hidden=m!=="hour";apply.hidden=m!=="hour";vatWrap.hidden=!spot.checked;feeControl.hidden=!spot.checked;}
 function draw(){
  if(!data.length){plot.replaceChildren(make("div","members-analysis-empty","Pro zvolené období nejsou dostupná data EDC."));stats.replaceChildren();return;}
  const selected=selectedEans(),series=[];
  if(!selected.length){plot.replaceChildren(make("div","members-analysis-empty","Vyberte alespoň jeden EAN v části Datové vstupy."));stats.replaceChildren();return;}
  if(aggregation==="sum"){selectedMetrics().forEach(k=>{const m=METRICS.find(x=>x.key===k);if(m)series.push({key:k,label:m.label,color:m.color,values:data.map(p=>selected.reduce((sum,e)=>sum+(Number(p.eanValues&&p.eanValues[e.ean]&&p.eanValues[e.ean][k])||0),0))});});}
  else selected.forEach(e=>selectedMetrics().forEach(k=>{const m=METRICS.find(x=>x.key===k);if(m)series.push({key:k+"-"+e.ean,label:eanName(e)+" · "+m.label,color:PALETTE[eans.indexOf(e)%PALETTE.length],values:data.map(p=>Number(p.eanValues&&p.eanValues[e.ean]&&p.eanValues[e.ean][k])||0)});}));
  if(!series.length){plot.replaceChildren(make("div","members-analysis-empty","Pro vybraný ukazatel nejsou zvolené žádné odpovídající EANy."));stats.replaceChildren();return;}
  const maxEnergy=Math.max(.01,...series.flatMap(s=>s.values))*1.12,spotOn=spot.checked&&spotData.size>0,feeActive=spotOn&&num(fee.value)!==0;
  const spotKey=p=>mode.value==="hour"?p.date+"T"+String(p.hour).padStart(2,"0"):p.date;
  const spots=data.map(p=>spotData.get(spotKey(p))??null),baseSpots=data.map(p=>spotBaseData.get(spotKey(p))??null),valid=[...spots,...(feeActive?baseSpots:[])].filter(v=>v!==null);
  const rawMin=valid.length?Math.min(0,...valid):0,rawMax=valid.length?Math.max(0,...valid):1,spotStep=Math.max(1,Math.ceil((rawMax-rawMin)/5)),minSpot=Math.floor(rawMin/spotStep)*spotStep,maxSpot=Math.max(minSpot+spotStep,Math.ceil(rawMax/spotStep)*spotStep);
  const W=1200,H=440,L=82,R=spotOn?90:28,T=26,B=64,IW=W-L-R,IH=H-T-B,n=data.length,svg=document.createElementNS(NS,"svg");svg.setAttribute("viewBox","0 0 "+W+" "+H);svg.setAttribute("role","img");svg.setAttribute("aria-label","Analytický graf výroby, spotřeby a sdílení");
  const add=(tag,attrs,text)=>{const el=document.createElementNS(NS,tag);Object.entries(attrs||{}).forEach(([k,v])=>el.setAttribute(k,String(v)));if(text!==undefined)el.textContent=text;svg.append(el);return el;};
  for(let i=0;i<=5;i++){const y=T+IH*i/5;add("line",{x1:L,y1:y,x2:W-R,y2:y,stroke:"#e5ece5","stroke-width":1});add("text",{x:L-12,y:y+4,"text-anchor":"end",fill:"#64748b","font-size":13},fmt(maxEnergy*(1-i/5)));}
  if(spotOn)for(let i=0;i<=5;i++){const v=maxSpot-spotStep*i,y=T+IH*i/5;add("text",{x:W-R+12,y:y+4,fill:v<0?"#c0392b":"#7751a6","font-size":13},money(v));}
  const xAt=i=>L+(n<=1?IW/2:i*IW/(n-1)),yAt=v=>T+IH-(Math.max(0,v)/maxEnergy)*IH;
  if(barOn&&series.length){const step=IW/n,bw=Math.max(1,Math.min(22,step*.72/series.length));series.forEach((s,si)=>s.values.forEach((v,i)=>{if(!v)return;const x=L+i*step+step/2-(bw*series.length)/2+si*bw,y=yAt(v),r=add("rect",{x,y,width:bw*.9,height:Math.max(0,T+IH-y),rx:2,fill:s.color,opacity:.48});const t=document.createElementNS(NS,"title");t.textContent=s.label+": "+fmt(v)+" kWh";r.append(t);}));}
  if(lineOn)series.forEach(s=>{const pts=s.values.map((v,i)=>xAt(i)+","+yAt(v)).join(" ");if(pts)add("polyline",{points:pts,fill:"none",stroke:s.color,"stroke-width":2.8,"stroke-linecap":"round","stroke-linejoin":"round"});s.values.forEach((v,i)=>{if(!v)return;const c=add("circle",{cx:xAt(i),cy:yAt(v),r:3,fill:s.color,stroke:"#fff","stroke-width":1});const t=document.createElementNS(NS,"title");t.textContent=s.label+": "+fmt(v)+" kWh";c.append(t);});});
  if(spotOn){
   const spotY=v=>T+IH-((v-minSpot)/(maxSpot-minSpot||1))*IH,zeroY=spotY(0);
   add("line",{x1:L,y1:zeroY,x2:W-R,y2:zeroY,stroke:"#8052a5","stroke-width":1.2,"stroke-dasharray":"2 5",opacity:.75});
   const drawSpotSeries=(values,auxiliary)=>{for(let i=1;i<values.length;i++){const a=values[i-1],b=values[i];if(a===null||b===null)continue;const style=auxiliary?{"stroke-width":1.35,"stroke-dasharray":"1 4",opacity:.78}:{"stroke-width":2.8};const segment=(v1,v2,color)=>add("line",{x1:xAt(i-1),y1:spotY(v1),x2:xAt(i),y2:spotY(v2),stroke:color,"stroke-linecap":"round",...style});if(a<0&&b<0)segment(a,b,"#d33d3d");else if(a>=0&&b>=0)segment(a,b,"#8052a5");else{const ratio=Math.abs(a)/(Math.abs(a)+Math.abs(b)),midX=xAt(i-1)+(xAt(i)-xAt(i-1))*ratio;if(a<0){add("line",{x1:xAt(i-1),y1:spotY(a),x2:midX,y2:spotY(0),stroke:"#d33d3d","stroke-linecap":"round",...style});add("line",{x1:midX,y1:spotY(0),x2:xAt(i),y2:spotY(b),stroke:"#8052a5","stroke-linecap":"round",...style});}else{add("line",{x1:xAt(i-1),y1:spotY(a),x2:midX,y2:spotY(0),stroke:"#8052a5","stroke-linecap":"round",...style});add("line",{x1:midX,y1:spotY(0),x2:xAt(i),y2:spotY(b),stroke:"#d33d3d","stroke-linecap":"round",...style});}}}};
   if(feeActive)drawSpotSeries(baseSpots,true);
   drawSpotSeries(spots,false);
  }
  const stride=Math.max(1,Math.ceil(n/14));data.forEach((p,i)=>{if(i%stride&&i!==n-1)return;add("text",{x:xAt(i),y:H-25,"text-anchor":"middle",fill:"#64748b","font-size":12},p.label||p.date);});
  if(mode.value!=="hour"){data.forEach((p,i)=>{const hit=add("rect",{x:xAt(i)-IW/Math.max(1,n)/2,y:T,width:IW/Math.max(1,n),height:IH,fill:"transparent",stroke:"none",cursor:"pointer",tabindex:0,"aria-label":mode.value==="year"?"Otevřít měsíc "+(p.date||""):"Otevřít den "+(p.date||"")});const title=document.createElementNS(NS,"title");title.textContent=mode.value==="year"?"Kliknutím otevřete měsíc":"Kliknutím otevřete denní data";hit.append(title);const drill=()=>{const parts=String(p.date||"").split("-");if(parts.length!==3)return;year.value=parts[0];month.value=String(Number(parts[1]));if(mode.value==="year"){mode.value="month";}else{mode.value="hour";from.value=p.date;to.value=p.date;}setVisibility();load();};hit.addEventListener("click",drill);hit.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();drill();}});});}
  const legend=make("div","members-analysis-legend");
  METRICS.forEach(m=>{const l=btn(m.label,"members-analysis-legend-toggle"+(metricChecks.get(m.key).checked?" is-active":"")),sw=make("i","");sw.style.background=m.color;l.prepend(sw);l.setAttribute("aria-pressed",String(metricChecks.get(m.key).checked));l.addEventListener("click",()=>{const c=metricChecks.get(m.key);c.checked=!c.checked;syncMetricButtons();draw();});legend.append(l);});
  if(spotOn){const l=make("span",""),sw=make("i","");sw.style.background="#8052a5";l.append(sw,document.createTextNode("SPOT"+(vat.checked?" · Kč/MWh s DPH":" · Kč/MWh bez DPH")));legend.append(l);if(feeActive){const b=make("span",""),bs=make("i","");bs.style.background="transparent";bs.style.height="0";bs.style.borderTop="2px dotted #8052a5";bs.style.borderRadius="0";bs.style.opacity=".8";b.append(bs,document.createTextNode("SPOT základ bez paušálu"));legend.append(b);}}plot.replaceChildren(svg,legend);
  stats.replaceChildren();METRICS.forEach(m=>{const v=data.reduce((sum,p)=>sum+selected.reduce((s,e)=>s+(Number(p.eanValues&&p.eanValues[e.ean]&&p.eanValues[e.ean][m.key])||0),0),0),c=make("div","members-analysis-stat");c.style.borderTopColor=m.color;c.append(make("span","",m.label),make("strong","",fmt(v)+" kWh"));stats.append(c);});if(spotOn){const c=make("div","members-analysis-stat members-analysis-stat-spot");c.append(make("span","","Průměr SPOT"),make("strong","",fmt(valid.reduce((a,b)=>a+b,0)/valid.length)+" Kč/MWh"));stats.append(c);}
 }
 async function load(){
  const id=++request,yr=Number(year.value)||initialYear,m=Number(month.value)||1,view=mode.value;status.textContent="Načítám hodinová data EDC…";plot.replaceChildren(make("div","members-analysis-empty","Načítám data…"));data=[];spotData.clear();spotBaseData.clear();
  try{
   if(view==="year"){const a=await api.loadYear(eans,yr);if(id!==request)return;data=a.filter(Boolean).map(x=>({date:yr+"-"+String(x.month).padStart(2,"0")+"-01",label:MONTHS[x.month-1].slice(0,3),eanValues:x.eanValues||{}}));}
   else if(view==="month"){const a=await api.loadMonth(eans,yr,m);if(id!==request)return;data=(a&&a.days||[]).map(d=>({date:yr+"-"+String(m).padStart(2,"0")+"-"+String(d.day).padStart(2,"0"),label:String(d.day),eanValues:d.eanValues||{}}));}
   else{const start=from.value||yr+"-01-01",end=to.value||yr+"-12-31";if(start>end)throw Error("Datum Od musí být před datem Do.");const months=[];let d=new Date(start+"T12:00:00"),last=new Date(end+"T12:00:00");while(d<=last&&months.length<24){months.push({year:d.getFullYear(),month:d.getMonth()+1});d.setMonth(d.getMonth()+1);}const a=await Promise.all(months.map(x=>loadHourlyMonth(x.year,x.month,eans)));if(id!==request)return;data=a.flat().filter(p=>p.date>=start&&p.date<=end).map(p=>({...p,label:p.date.slice(8,10)+" "+p.label}));}
   if(id!==request)return;
   if(spot.checked){status.textContent="Načítám archivní SPOT…";const ms=view==="year"?Array.from({length:12},(_,i)=>i+1):view==="month"?[m]:Array.from(new Map(data.map(p=>[p.date.slice(0,7),{year:Number(p.date.slice(0,4)),month:Number(p.date.slice(5,7))}])).values());const sp=await loadSpot(yr,ms,view==="hour"?"hour":"day",vat.checked,num(fee.value),status);if(id!==request)return;spotData=sp.values;spotBaseData=sp.baseValues;if(view==="year"){const averageByMonth=source=>{const sums=new Map();for(const [k,v] of source){const mk=k.slice(0,7),a=sums.get(mk)||{sum:0,count:0};a.sum+=v;a.count++;sums.set(mk,a);}const monthly=new Map();for(const [k,a] of sums)monthly.set(k+"-01",a.sum/a.count);return monthly;};spotData=averageByMonth(spotData);spotBaseData=averageByMonth(spotBaseData);}}
   if(!data.length)status.textContent="Pro zvolené období nejsou v EDC dostupná data.";else if(!spot.checked)status.textContent="Načteno "+data.length+" časových bodů · "+selectedEans().length+" vybraných EAN.";
   draw();
  }catch(e){if(id===request){status.textContent="Chyba načítání: "+String(e.message||e);plot.replaceChildren(make("div","members-analysis-empty",String(e.message||e)));}}
 }
 [mode,year,month,from,to].forEach(el=>el.addEventListener("change",()=>{setVisibility();load();}));apply.addEventListener("click",load);
 line.addEventListener("click",()=>{if(lineOn&&!barOn)return;lineOn=!lineOn;syncStyleButtons();draw();});
 bar.addEventListener("click",()=>{if(barOn&&!lineOn)return;barOn=!barOn;syncStyleButtons();draw();});
 metricButtons.addEventListener("click",ev=>{const b=ev.target.closest("button[data-metric]");if(!b)return;const c=metricChecks.get(b.dataset.metric);c.checked=!c.checked;syncMetricButtons();draw();});
 metrics.addEventListener("change",()=>{syncMetricButtons();draw();});eanList.addEventListener("change",draw);
 aggregationGroup.addEventListener("click",ev=>{const b=ev.target.closest("button[data-value]");if(!b)return;aggregation=b.dataset.value;syncAggregationButtons();draw();});
 spot.addEventListener("change",()=>{setVisibility();if(spot.checked)load();else{spotData.clear();spotBaseData.clear();draw();}});vat.addEventListener("change",()=>{if(spot.checked)load();});fee.addEventListener("change",()=>{if(spot.checked)load();});
syncMetricButtons();syncStyleButtons();syncAggregationButtons();setVisibility();load();return {close:closeModal};
}
window.EnerkomMemberAnalytics={open:createModal};
})();