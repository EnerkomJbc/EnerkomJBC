(function(){
 "use strict";
 function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
 function render(container,context){
  const card=make("section","members-graph-card");
  let rangeIndex=0;
  const ranges=["Aktuální období","Předchozí období","Další dostupné období"];
  const head=make("div","members-graph-head");
  const title=make("h3","members-graph-title","Denní součty člena");
  const period=make("div","members-graph-period");
  const prev=make("button","members-graph-nav","‹");prev.type="button";prev.setAttribute("aria-label","Předchozí období");
  const value=make("strong","",ranges[rangeIndex]);
  const next=make("button","members-graph-nav","›");next.type="button";next.setAttribute("aria-label","Následující období");
  period.append(prev,value,next);head.append(title,period);
  const plot=make("div","members-graph-plot");
  const y=make("div","members-graph-ylabels");["—","—","—","—","—"].forEach(x=>y.append(make("span","",x)));
  const empty=make("div","members-graph-empty","Vizuální návrh grafu. Konkrétní rozsah dnů a hodnoty určí dostupná hodinová data.");
  plot.append(y,empty);
  const labels=make("div","members-graph-xlabels");["1","5","10","15","20","25","30"].forEach(x=>labels.append(make("span","",x)));
  const note=make("p","members-graph-note",(context.eans||[]).length+" EANů v kartách tohoto člena · denní součty");
  function change(delta){rangeIndex=Math.max(0,rangeIndex+delta);value.textContent=ranges[rangeIndex]||"Další období";}
  prev.addEventListener("click",()=>change(-1));next.addEventListener("click",()=>change(1));
  card.append(head,plot,labels,note);container.replaceChildren(card);
 }
 window.EnerkomMemberPeriodGraph={render};
})();