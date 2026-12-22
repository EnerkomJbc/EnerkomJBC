(function(){
 "use strict";
 function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
 function render(container,context){
  const card=make("section","members-graph-card");
  let year=new Date().getFullYear();
  const head=make("div","members-graph-head");
  const title=make("h3","members-graph-title","Měsíční součty člena");
  const period=make("div","members-graph-period");
  const prev=make("button","members-graph-nav","‹");prev.type="button";prev.setAttribute("aria-label","Předchozí rok");
  const value=make("strong","",String(year));
  const next=make("button","members-graph-nav","›");next.type="button";next.setAttribute("aria-label","Následující rok");
  period.append(prev,value,next);head.append(title,period);
  const plot=make("div","members-graph-plot");
  const y=make("div","members-graph-ylabels");["—","—","—","—","—"].forEach(x=>y.append(make("span","",x)));
  const empty=make("div","members-graph-empty","Vizuální návrh grafu. Hodnoty se zobrazí po ověření a napojení hodinových dat pro EANy tohoto člena.");
  plot.append(y,empty);
  const labels=make("div","members-graph-xlabels");["Led","Úno","Bře","Dub","Kvě","Čvn","Čvc","Srp","Zář","Říj","Lis","Pro"].forEach(x=>labels.append(make("span","",x)));
  const note=make("p","members-graph-note",(context.eans||[]).length+" EANů v kartách tohoto člena · měsíční součty");
  prev.addEventListener("click",()=>{year--;value.textContent=String(year);});
  next.addEventListener("click",()=>{year++;value.textContent=String(year);});
  card.append(head,plot,labels,note);container.replaceChildren(card);
 }
 window.EnerkomMemberYearGraph={render};
})();