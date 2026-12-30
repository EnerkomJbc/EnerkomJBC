const hourlyGraphMount=document.getElementById('hourlyGraphMount');
if(!hourlyGraphMount)throw new Error('Chybí kontejner společného hodinového grafu.');
const hourlyGraphContext=hourlyGraphMount.dataset.context||'edc';
const hourlyGraphTemplate="<div class=\"hourly-year-graph\" id=\"hourlyYearGraph\">\n <div class=\"hourly-year-head\">\n  <div class=\"hourly-year-title\"><div class=\"hourly-year-title-line\"><h2>Spotřeba, výroba a sdílení v čase</h2></div></div>\n\n <div class=\"hourly-metric-toolbar\">\n <div class=\"hourly-year-legend hourly-metric-section\" id=\"hourlyMetricLegend\" aria-label=\"Veličiny grafu\">\n <button type=\"button\" class=\"hourly-metric-toggle active\" data-metric=\"production\" aria-pressed=\"true\"><i class=\"hourly-legend-production\"><svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><path d=\"M20.5 3.5C11 3.5 4.2 7.1 3.3 14.2c-.4 3.2 1.7 5.4 4.7 5.2 7.2-.5 11.8-7.4 12.5-15.9Z\"/></svg></i>Výroba</button>\n <button type=\"button\" class=\"hourly-metric-toggle active\" data-metric=\"consumption\" aria-pressed=\"true\"><i class=\"hourly-legend-consumption\"><svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><path d=\"M13.5 1 4 13h6l-.8 10L20 9h-6.2L13.5 1Z\"/></svg></i>Spotřeba</button>\n <button type=\"button\" class=\"hourly-metric-toggle active\" data-metric=\"sharing\" aria-pressed=\"true\"><i class=\"hourly-legend-sharing\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\"><circle cx=\"18\" cy=\"5\" r=\"3\" fill=\"currentColor\"/><circle cx=\"6\" cy=\"12\" r=\"3\" fill=\"currentColor\"/><circle cx=\"18\" cy=\"19\" r=\"3\" fill=\"currentColor\"/><path d=\"m8.7 10.7 6.5-4.1M8.7 13.3l6.5 4.1\"/></svg></i>Sdílení</button>\n <div class=\"spot-toolbar-controls\" id=\"spotToolbarControls\"><button type=\"button\" id=\"hourlySpotToggle\" class=\"hourly-spot-toggle\" aria-pressed=\"false\" title=\"Načíst spotové ceny elektřiny\">SPOT</button><div class=\"spot-menu-settings\" id=\"spotMenuSettings\"><label class=\"spot-setting-toggle\"><input type=\"checkbox\" id=\"hourlySpotVat\" checked> DPH</label><label class=\"spot-setting-fee\">Paušál <input type=\"number\" id=\"hourlySpotFee\" value=\"0\" min=\"-100000\" max=\"100000\" step=\"1\" aria-label=\"Paušál dodavatele v Kč za MWh\"> Kč/MWh</label></div></div>\n </div>\n <div class=\"hourly-chart-tools\" role=\"group\" aria-label=\"Typ grafu a barvy\">\n <button type=\"button\" class=\"hourly-chart-icon hourly-fullscreen-toggle\" id=\"hourlyGraphFullscreen\" aria-pressed=\"false\" aria-label=\"Zobrazit graf přes celou obrazovku\" title=\"Zobrazit graf přes celou obrazovku\">\n  <svg viewBox=\"0 0 28 28\" aria-hidden=\"true\"><path d=\"M4 10V4h6M18 4h6v6M24 18v6h-6M10 24H4v-6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M4 4l7 7M24 4l-7 7M24 24l-7-7M4 24l7-7\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"/></svg>\n </button>\n <button type=\"button\" class=\"hourly-chart-icon active\" data-hourly-view=\"line\" aria-pressed=\"true\" aria-label=\"Spojnicový graf\" title=\"Spojnicový graf\">\n  <svg viewBox=\"0 0 28 28\" aria-hidden=\"true\"><path d=\"M4 3v21h21\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\"/><path d=\"m7 18 5-6 5 3 7-9\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"7\" cy=\"18\" r=\"1.8\" fill=\"currentColor\"/><circle cx=\"12\" cy=\"12\" r=\"1.8\" fill=\"currentColor\"/><circle cx=\"17\" cy=\"15\" r=\"1.8\" fill=\"currentColor\"/><circle cx=\"24\" cy=\"6\" r=\"1.8\" fill=\"currentColor\"/></svg>\n </button>\n <button type=\"button\" class=\"hourly-chart-icon active\" data-hourly-view=\"bars\" aria-pressed=\"true\" aria-label=\"Sloupcový graf\" title=\"Sloupcový graf\">\n  <svg viewBox=\"0 0 28 28\" aria-hidden=\"true\"><path d=\"M4 3v21h21\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\"/><path d=\"M8 20v-7h4v7M15 20V7h4v13M22 20v-10h3v10\" fill=\"currentColor\" opacity=\".85\"/></svg>\n </button>\n <button type=\"button\" class=\"hourly-chart-icon hourly-color-open\" id=\"hourlyColorOpen\" title=\"Nastavení barev grafu\" aria-label=\"Nastavení barev grafu\">\n  <svg viewBox=\"0 0 28 28\" aria-hidden=\"true\"><path d=\"M14 3a11 11 0 1 0 0 22h1.5a2.5 2.5 0 0 0 1.7-4.3 1.8 1.8 0 0 1 1.3-3.1H21a4 4 0 0 0 4-4c0-5.9-4.9-10.6-11-10.6Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"/><circle cx=\"8.5\" cy=\"11\" r=\"1.6\" fill=\"#25834b\"/><circle cx=\"13.5\" cy=\"7.5\" r=\"1.6\" fill=\"#e9a018\"/><circle cx=\"19\" cy=\"10\" r=\"1.6\" fill=\"#287fc2\"/><circle cx=\"9.5\" cy=\"17\" r=\"1.6\" fill=\"#df8420\"/></svg>\n </button>\n <button type=\"button\" class=\"hourly-graph-help\" id=\"hourlyGraphHelp\" aria-label=\"Nápověda grafu\" title=\"Nápověda grafu\">?</button>\n <button type=\"button\" class=\"hourly-graph-help hourly-period-table-toggle\" id=\"hourlyPeriodTableToggle\" aria-label=\"Zobrazit tabulku dat\" title=\"Zobrazit tabulku dat\" aria-expanded=\"false\"><span aria-hidden=\"true\">▾</span></button>\n</div>\n</div>\n <div class=\"hourly-data-controls-row\"><div class=\"hourly-filter-section\" role=\"group\" aria-label=\"Výběr výrobních zdrojů a odběrných míst\"><div class=\"hourly-filter-bar\" id=\"hourlyFilterBar\">\n  <details class=\"hourly-filter\" id=\"hourlySourceFilterPanel\">\n   <summary><span class=\"filter-leading-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><circle cx=\"18\" cy=\"5\" r=\"2.5\" fill=\"#f7bd36\" stroke=\"#d28b13\"/><path d=\"m3 8 15-2-2 12H5L3 8Z\" fill=\"#25834b\" stroke=\"#176c3a\"/><path d=\"m8 9-1 7m6-8-1 8m-6-4h11\" stroke=\"#e8f4eb\" stroke-width=\"1.2\"/></svg></span><span>Výrobní zdroje</span><span class=\"hourly-filter-summary\" id=\"hourlySourceFilterSummary\">Všechny</span></summary>\n   <div class=\"hourly-filter-popover\"><div class=\"hourly-filter-actions\"><button type=\"button\" data-hourly-clear=\"source\">Vybrat všechny</button></div><div class=\"hourly-filter-options\" id=\"hourlySourceFilterOptions\"></div></div>\n  </details>\n  <details class=\"hourly-filter\" id=\"hourlyConsumerFilterPanel\">\n   <summary><span class=\"filter-leading-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 10.5 12 3l9 7.5V21H3V10.5Z\" fill=\"#fff0dc\" stroke=\"#df8420\"/><path d=\"M10 21v-6h4v6M15.5 8.5h2v3h-2zM16.5 11.5v2\" stroke=\"#a65d0c\"/></svg></span><span>Odběrná místa</span><span class=\"hourly-filter-summary\" id=\"hourlyConsumerFilterSummary\">Všechna</span></summary>\n   <div class=\"hourly-filter-popover\"><div class=\"hourly-filter-actions\"><button type=\"button\" data-hourly-clear=\"consumer\">Vybrat všechna</button></div><div class=\"hourly-filter-options\" id=\"hourlyConsumerFilterOptions\"></div></div>\n  </details>\n\n</div></div><div class=\"hourly-window-section hourly-window-inline\" role=\"group\" aria-label=\"Časové režimy\">\n   <button type=\"button\" class=\"hourly-mode active\" data-hourly-mode=\"all\" aria-pressed=\"true\"><span class=\"mode-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"currentColor\"><rect x=\"3\" y=\"3\" width=\"8\" height=\"8\" rx=\"1.5\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"8\" rx=\"1.5\"/><rect x=\"3\" y=\"13\" width=\"8\" height=\"8\" rx=\"1.5\"/><rect x=\"13\" y=\"13\" width=\"8\" height=\"8\" rx=\"1.5\"/></svg></span> Vše</button>\n   <button type=\"button\" class=\"hourly-mode active\" data-hourly-mode=\"fve\" aria-pressed=\"true\"><span class=\"mode-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"#1682c5\" stroke=\"#fff\" stroke-width=\"1\"><path d=\"M4 3h16l2 12H2L4 3Z\"/><path d=\"m8 4-2 10m7-10-1 10m5-10 2 10M3 9h18\" fill=\"none\"/><path d=\"M12 15v4m-4 2h8\" fill=\"none\" stroke=\"#1682c5\" stroke-width=\"2\"/></svg></span> Provoz FVE</button>\n   <button type=\"button\" class=\"hourly-mode active\" data-hourly-mode=\"sun\" aria-pressed=\"true\"><span class=\"mode-icon\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#e9a018\" stroke-width=\"2.2\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"4.2\" fill=\"#e9a018\" stroke=\"none\"/><path d=\"M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M19.2 4.8l-2.1 2.1M6.9 17.1l-2.1 2.1\"/></svg></span> Solární okno</button>\n   <div class=\"hourly-sun-setting\" id=\"hourlySunSetting\"><label for=\"hourlySunVariation\">±</label><input id=\"hourlySunVariation\" type=\"number\" min=\"0\" step=\"0.5\" value=\"0.5\" aria-label=\"Rozšíření solárního okna v hodinách\"><span>h</span></div>\n  </div>\n</div>\n<div class=\"hourly-range-controls\" id=\"hourlyRangeControls\" role=\"group\" aria-label=\"Agregace a časové období\">\n <select id=\"hourlyAggregation\" class=\"hourly-aggregation-select\" aria-label=\"Agregace\"><option value=\"month\">Měsíc</option><option value=\"day\">Den</option><option value=\"hour\">Hodina</option></select>\n <select id=\"hourlyTimelinePreset\" aria-label=\"Časové období\">\n  <option value=\"today\">Dnes</option><option value=\"yesterday\">Včera</option><option value=\"last7\">Posledních 7 dní</option><option value=\"thisMonth\">Tento měsíc</option><option value=\"lastMonth\">Minulý měsíc</option><option value=\"thisYear\" selected>Tento rok</option><option value=\"lastYear\">Minulý rok</option><option value=\"custom\">Vlastní</option>\n </select>\n <div class=\"hourly-custom-range\" id=\"hourlyCustomRange\" hidden><input type=\"date\" id=\"hourlyTimelineFrom\" aria-label=\"Datum od\"><input type=\"date\" id=\"hourlyTimelineTo\" aria-label=\"Datum do\"></div>\n</div>\n<div class=\"hourly-plot-area\">\n<div class=\"hourly-period-panel\"><div class=\"hourly-drill-head\"><button type=\"button\" id=\"hourlyDrillBack\" hidden>← Zpět</button><button type=\"button\" class=\"hourly-period-nav\" id=\"hourlyPeriodPrev\" aria-label=\"Předchozí období\" hidden>←</button><strong id=\"hourlyDrillTitle\" class=\"hourly-drill-title\">Roční přehled</strong><div class=\"hourly-period-range\" id=\"hourlyPeriodRange\" aria-live=\"polite\"></div><button type=\"button\" class=\"hourly-period-nav\" id=\"hourlyPeriodNext\" aria-label=\"Následující období\" hidden>→</button></div></div>\n <div class=\"hourly-year-chart\" id=\"hourlyYearChart\"><div class=\"hourly-year-loading\">Načítám hodinová data EDC…</div></div>\n</div>\n <div class=\"hourly-period-table-wrap\" id=\"hourlyPeriodTableWrap\" hidden></div>\n\n <div class=\"hourly-layer-note\" id=\"hourlyLayerNote\" hidden></div>\n <div class=\"hourly-year-status\" id=\"hourlyYearStatus\" aria-live=\"polite\">Načítám hodinové soubory za rok 2026.</div>\n</div>\n<div class=\"hourly-help-modal\" id=\"hourlyHelpModal\" role=\"presentation\" aria-hidden=\"true\">\n <section class=\"hourly-help-dialog\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"hourlyHelpTitle\">\n  <div class=\"hourly-help-head\"><h3 id=\"hourlyHelpTitle\">Analytické okno</h3><button type=\"button\" class=\"hourly-help-close\" id=\"hourlyHelpClose\" aria-label=\"Zavřít\">×</button></div>\n  <div id=\"hourlyHelpContent\"></div>\n </section>\n</div>\n\n\n<div class=\"hourly-color-modal\" id=\"hourlyColorModal\" role=\"presentation\" aria-hidden=\"true\"><section class=\"hourly-color-dialog\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"hourlyColorTitle\"><div class=\"hourly-color-head\"><h3 id=\"hourlyColorTitle\">🎨 Nastavení barev grafu – EDC</h3><button type=\"button\" id=\"hourlyColorX\" aria-label=\"Zavřít\">×</button></div><div class=\"hourly-color-body\"><div class=\"hourly-color-preview\"><h4 id=\"hourlyColorPreviewTitle\">Náhled – jeden měsíc</h4><div id=\"hourlyColorPreview\"></div></div><div class=\"hourly-color-groups\" id=\"hourlyColorGroups\"></div><div class=\"hourly-color-note\">U každé z 9 variant lze samostatně vybrat barvu výplně, barvu obrysu a typ čáry: plná, čárkovaná nebo tečkovaná. Tloušťka obrysu je pevná.</div><div class=\"hourly-color-actions\"><button type=\"button\" class=\"reset\" id=\"hourlyColorReset\">↺ Obnovit výchozí</button><button type=\"button\" id=\"hourlyColorCancel\">Zavřít</button><button type=\"button\" class=\"save\" id=\"hourlyColorSave\">✓ Uložit nastavení</button></div></div></section></div>";
hourlyGraphMount.innerHTML=hourlyGraphTemplate.replace('Nastavení barev grafu – EDC','Nastavení barev grafu – '+(hourlyGraphContext==='allocation'?'ALOKACE':'EDC'));
function hourlyGetElement(id){return document.getElementById(id)}
function hourlyParseCSV(text){text=String(text??'').replace(/^\uFEFF/,'');let lines=text.split(/\r?\n/).filter(x=>x.trim());if(!lines.length)return[];let delim=lines[0].includes(';')?';':',';function split(line){let a=[],v='',q=false;for(let i=0;i<line.length;i++){let c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++}else if(c==='"')q=!q;else if(c===delim&&!q){a.push(v);v=''}else v+=c}a.push(v);return a}let h=split(lines.shift()).map(x=>x.trim().replace(/^\uFEFF/,''));let seen={};h=h.map(k=>{let n=seen[k]||0;seen[k]=n+1;return n?k+'.'+n:k});return lines.map(line=>{let row=split(line),o={};h.forEach((k,i)=>o[k]=row[i]??'');return o})}

(function(){
 const init=()=>{
  const root=document.getElementById('hourlyYearGraph');
  if(!root)return;
  const panel=root.querySelector('.hourly-period-panel');
  const controls=root.querySelector('#hourlyRangeControls');
  const chart=root.querySelector('.hourly-year-chart');
  const head=root.querySelector('.hourly-year-head');
  const plot=root.querySelector('.hourly-plot-area');
  if(!panel||!chart)return;
  const place=()=>{
   const rr=root.getBoundingClientRect(),cr=chart.getBoundingClientRect();
   const left=window.matchMedia('(max-width:600px)').matches?58:82;
   const top=Math.max(0,cr.top-rr.top+5);
   panel.style.setProperty('top',top+'px','important');
   panel.style.setProperty('left',Math.max(0,cr.left-rr.left+left)+'px','important');
   if(controls){
    const legend=root.querySelector('.hourly-floating-legend');
    const panelRight=left+panel.offsetWidth+12;
    const legendLeft=legend?legend.getBoundingClientRect().left-rr.left-12:root.clientWidth-300;
    const available=Math.max(0,legendLeft-panelRight);
    controls.style.setProperty('top',top+'px','important');
    controls.style.setProperty('left',(panelRight+available/2)+'px','important');
    controls.style.setProperty('transform','translateX(-50%)','important');
   }
  };
  const schedule=()=>requestAnimationFrame(place);
  schedule();
  window.addEventListener('load',schedule,{once:true});
  window.addEventListener('resize',schedule);
  window.addEventListener('scroll',schedule,{passive:true});
  const observer=new MutationObserver(schedule);
  observer.observe(chart,{childList:true,subtree:true});
  if('ResizeObserver' in window){
   const ro=new ResizeObserver(schedule);
   [root,chart,head,plot,controls].filter(Boolean).forEach(el=>ro.observe(el));
  }
  const help=document.getElementById('hourlyGraphHelp');
  if(help)help.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M9.6 9a2.5 2.5 0 1 1 4.4 1.6c-1.1 1.1-2 1.4-2 3"/><path d="M12 17.2h.01"/></svg>';
  const table=document.getElementById('hourlyPeriodTableToggle');
  if(table)table.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
 else init();
})();

const HOURLY_DATA_BASE_URL='https://enerkomjbc.github.io/EnerkomJBC/';
function hourlyGetElement(id){return document.getElementById(id)}
function hourlyParseCSV(text){text=String(text??'').replace(/^\uFEFF/,'');let lines=text.split(/\r?\n/).filter(x=>x.trim());if(!lines.length)return[];let delim=lines[0].includes(';')?';':',';function split(line){let a=[],v='',q=false;for(let i=0;i<line.length;i++){let c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++}else if(c==='"')q=!q;else if(c===delim&&!q){a.push(v);v=''}else v+=c}a.push(v);return a}let h=split(lines.shift()).map(x=>x.trim().replace(/^\uFEFF/,''));let seen={};h=h.map(k=>{let n=seen[k]||0;seen[k]=n+1;return n?k+'.'+n:k});return lines.map(line=>{let row=split(line),o={};h.forEach((k,i)=>o[k]=row[i]??'');return o})}

/* Verze 68 – graf výroby a sdílení z hodinových CSV */

const HOURLY_COLOR_DEFAULTS={"production_all":{"fill":"#25834b","stroke":"#145f38","style":"solid"},"production_sun":{"fill":"#70bf83","stroke":"#176c3a","style":"dashed"},"production_fve":{"fill":"#dff2e4","stroke":"#25834b","style":"dotted"},"consumption_all":{"fill":"#df8420","stroke":"#9b4d08","style":"solid"},"consumption_sun":{"fill":"#f2ad54","stroke":"#b86612","style":"dashed"},"consumption_fve":{"fill":"#ffdfb8","stroke":"#df8420","style":"dotted"},"sharing_all":{"fill":"#126bb7","stroke":"#084c89","style":"solid"},"sharing_sun":{"fill":"#62a8e4","stroke":"#176fae","style":"dashed"},"sharing_fve":{"fill":"#c9e2f8","stroke":"#287fc2","style":"dotted"}};
let hourlyColorSettings=JSON.parse(JSON.stringify(HOURLY_COLOR_DEFAULTS)),hourlyColorDraft=null,hourlyColorPreviewBin=null;
function hourlyColorKey(metric,mode){return metric+'_'+mode}
function hourlyColorDash(style){return style==='dashed'?'6 3':style==='dotted'?'1 3':''}
function hourlyLoadColors(){try{const saved=JSON.parse(localStorage.getItem('enerkom-hourly-chart-colors-v76')||'null');if(saved&&typeof saved==='object'){Object.keys(HOURLY_COLOR_DEFAULTS).forEach(key=>{const x=saved[key];if(x&&/^#[0-9a-f]{6}$/i.test(x.fill||'')&&/^#[0-9a-f]{6}$/i.test(x.stroke||'')&&['solid','dashed','dotted'].includes(x.style))hourlyColorSettings[key]={fill:x.fill,stroke:x.stroke,style:x.style}})}}catch(e){hourlyColorSettings=JSON.parse(JSON.stringify(HOURLY_COLOR_DEFAULTS))}}
function hourlyColorSvgPreview(){const host=hourlyGetElement('hourlyColorPreview'),title=hourlyGetElement('hourlyColorPreviewTitle');if(!host||!hourlyColorDraft)return;const modes=['all','sun','fve'],metrics=['production','consumption','sharing'],labels={production:'Výroba',consumption:'Spotřeba',sharing:'Sdílení'},monthNames=['','leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'],bin=hourlyColorPreviewBin,month=bin&&bin.key?+bin.key:null,values=metrics.flatMap(k=>modes.map(m=>bin?.sets?.[m]?.[k]||0)),max=Math.max(1,...values),W=1050,H=205,L=48,R=22,T=18,B=38,base=H-B,plot=H-T-B,groupW=(W-L-R)/3,barW=44,gap=9;if(title)title.textContent='Náhled – jeden měsíc'+(month?' ('+monthNames[month]+' 2026)':' (ukázkový měsíc)');let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Náhled barev grafu jednoho měsíce">';for(let t=0;t<=3;t++){const y=T+plot-t/3*plot;svg+='<line x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" stroke="#e4e9ee"/>'}metrics.forEach((k,ki)=>{const cx=L+ki*groupW+groupW/2;modes.forEach((m,mi)=>{const cfg=hourlyColorDraft[hourlyColorKey(k,m)],actual=bin?.sets?.[m]?.[k],hasActual=!!bin&&Number.isFinite(actual),v=hasActual?actual:[.78,.57,.39][mi]*(max*.82),h=Math.max(2,v/max*plot),x=cx-1.5*barW-gap+mi*(barW+gap),y=base-h,dash=hourlyColorDash(cfg.style);svg+='<rect x="'+x+'" y="'+y+'" width="'+barW+'" height="'+h+'" rx="2" fill="'+cfg.fill+'" stroke="'+cfg.stroke+'" stroke-width="2"'+(dash?' stroke-dasharray="'+dash+'"':'')+'><title>'+labels[k]+' – '+({all:'Celkem',sun:'Solární okno',fve:'Provoz FVE'}[m])+': '+Number(v).toLocaleString('cs-CZ',{maximumFractionDigits:1})+' kWh</title></rect>'});svg+='<text x="'+cx+'" y="'+(H-10)+'" text-anchor="middle" fill="#263442" font-size="16" font-weight="600">'+labels[k]+'</text>'});host.innerHTML=svg+'</svg>'}
function hourlyRenderColorRows(){const host=hourlyGetElement('hourlyColorGroups');if(!host||!hourlyColorDraft)return;const groups=[['production','Výroba','<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5C11 3.5 4.2 7.1 3.3 14.2c-.4 3.2 1.7 5.4 4.7 5.2 7.2-.5 11.8-7.4 12.5-15.9Z"/></svg>'],['consumption','Spotřeba','<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 1 4 13h6l-.8 10L20 9h-6.2L13.5 1Z"/></svg>'],['sharing','Sdílení','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="18" cy="5" r="3" fill="currentColor"/><circle cx="6" cy="12" r="3" fill="currentColor"/><circle cx="18" cy="19" r="3" fill="currentColor"/><path d="m8.5 10.5 7-4m-7 7 7 4"/></svg>']],modes=[['all','Celkem'],['sun','Solární okno'],['fve','Provoz FVE']];host.innerHTML=groups.map(([key,name,icon])=>'<section class="hourly-color-group" data-group="'+key+'"><div class="hourly-color-group-head">'+icon+name+'</div>'+modes.map(([mode,label])=>{const cfg=hourlyColorDraft[hourlyColorKey(key,mode)];return '<div class="hourly-color-row"><label>'+label+'</label><div><span class="hourly-color-field-caption">Výplň</span><input type="color" data-color-key="'+key+'_'+mode+'" data-color-field="fill" aria-label="Výplň '+name+' – '+label+'" value="'+cfg.fill+'"></div><div><span class="hourly-color-field-caption">Obrys</span><input type="color" data-color-key="'+key+'_'+mode+'" data-color-field="stroke" aria-label="Obrys '+name+' – '+label+'" value="'+cfg.stroke+'"></div><div><span class="hourly-color-field-caption">Typ čáry</span><select data-color-key="'+key+'_'+mode+'" data-color-field="style" aria-label="Typ obrysu '+name+' – '+label+'"><option value="solid" '+(cfg.style==='solid'?'selected':'')+'>Plná</option><option value="dashed" '+(cfg.style==='dashed'?'selected':'')+'>Čárkovaná</option><option value="dotted" '+(cfg.style==='dotted'?'selected':'')+'>Tečkovaná</option></select></div></div>'}).join('')+'</section>').join('')}
function hourlyOpenColorDialog(){hourlyColorDraft=JSON.parse(JSON.stringify(hourlyColorSettings));hourlyRenderColorRows();hourlyColorSvgPreview();hourlyGetElement('hourlyColorModal')?.classList.add('open');hourlyGetElement('hourlyColorModal')?.setAttribute('aria-hidden','false')}
function hourlyCloseColorDialog(){hourlyGetElement('hourlyColorModal')?.classList.remove('open');hourlyGetElement('hourlyColorModal')?.setAttribute('aria-hidden','true');hourlyColorDraft=null}
function hourlyBindColorDialog(){hourlyGetElement('hourlyColorOpen')?.addEventListener('click',hourlyOpenColorDialog);hourlyGetElement('hourlyColorX')?.addEventListener('click',hourlyCloseColorDialog);hourlyGetElement('hourlyColorCancel')?.addEventListener('click',hourlyCloseColorDialog);hourlyGetElement('hourlyColorModal')?.addEventListener('click',e=>{if(e.target===hourlyGetElement('hourlyColorModal'))hourlyCloseColorDialog()});hourlyGetElement('hourlyColorGroups')?.addEventListener('input',e=>{const x=e.target.closest('[data-color-key]');if(!x||!hourlyColorDraft)return;hourlyColorDraft[x.dataset.colorKey][x.dataset.colorField]=x.value;hourlyColorSvgPreview()});hourlyGetElement('hourlyColorGroups')?.addEventListener('change',e=>{const x=e.target.closest('[data-color-key]');if(!x||!hourlyColorDraft)return;hourlyColorDraft[x.dataset.colorKey][x.dataset.colorField]=x.value;hourlyColorSvgPreview()});hourlyGetElement('hourlyColorReset')?.addEventListener('click',()=>{hourlyColorDraft=JSON.parse(JSON.stringify(HOURLY_COLOR_DEFAULTS));hourlyRenderColorRows();hourlyColorSvgPreview()});hourlyGetElement('hourlyColorSave')?.addEventListener('click',()=>{if(!hourlyColorDraft)return;hourlyColorSettings=JSON.parse(JSON.stringify(hourlyColorDraft));try{localStorage.setItem('enerkom-hourly-chart-colors-v76',JSON.stringify(hourlyColorSettings))}catch(e){}hourlyCloseColorDialog();if(hourlyLoaded)renderHourlyYearGraph()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&hourlyGetElement('hourlyColorModal')?.classList.contains('open'))hourlyCloseColorDialog()})}
hourlyLoadColors();

const HOURLY_YEAR=2026,HOURLY_MONTHS=Array.from({length:12},(_,i)=>i+1);
const HOURLY_BASE=HOURLY_DATA_BASE_URL+'DATA_WEB/HOURLY/2026/';
const HOURLY_LAT=50.72,HOURLY_LON=15.17;
let hourlyLayersVisible={all:true,sun:true,fve:true},hourlyChartStyle='bars',hourlyBarsVisible=true,hourlyLineVisible=true,hourlyRows=[],hourlyBaseRows=[],hourlyLoaded=false,hourlyLoadPromise=null,hourlyAllocationConsumptionCache=null;
let hourlyTimeline={preset:'thisYear',from:null,to:null};
function hourlyNum(v){const n=Number(String(v??'').trim().replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:0}
function hourlyDateParts(s){const m=String(s||'').match(/^(\d{2})\.(\d{2})\.(\d{4})$/);return m?{d:+m[1],m:+m[2],y:+m[3]}:null}
function hourlyUtcSun(dateParts,isSunrise){
 const {d,m,y}=dateParts,day=Math.floor((Date.UTC(y,m-1,d)-Date.UTC(y,0,0))/86400000),lngHour=HOURLY_LON/15;
 const t=day+((isSunrise?6:18)-lngHour)/24,M=.9856*t-3.289;
 let L=(M+1.916*Math.sin(M*Math.PI/180)+.020*Math.sin(2*M*Math.PI/180)+282.634)%360;if(L<0)L+=360;
 let RA=Math.atan(.91764*Math.tan(L*Math.PI/180))*180/Math.PI;RA=(RA+360)%360;
 RA+=(Math.floor(L/90)*90-Math.floor(RA/90)*90);RA/=15;
 const sinDec=.39782*Math.sin(L*Math.PI/180),cosDec=Math.cos(Math.asin(sinDec));
 const cosH=(Math.cos(90.833*Math.PI/180)-sinDec*Math.sin(HOURLY_LAT*Math.PI/180))/(cosDec*Math.cos(HOURLY_LAT*Math.PI/180));
 if(cosH>1||cosH< -1)return null;
 let H=(isSunrise?360-Math.acos(cosH)*180/Math.PI:Math.acos(cosH)*180/Math.PI)/15;
 const T=H+RA-.06571*t-6.622,UT=((T-lngHour)%24+24)%24;
 return new Date(Date.UTC(y,m-1,d)+UT*3600000);
}
function hourlySolarWindow(parts,variation){
 const rise=hourlyUtcSun(parts,true),set=hourlyUtcSun(parts,false);
 return rise&&set?{start:rise.getTime()-variation*3600000,end:set.getTime()+variation*3600000}:null;
}
function hourlyParseFile(text){
 const rows=hourlyParseCSV(text);if(!rows.length)throw Error('Hodinový CSV soubor neobsahuje záznamy.');
 return rows;
}
async function loadHourlyYearData(){
 if(hourlyLoadPromise)return hourlyLoadPromise;
 const hourlyRawCsvCache=window.__ENERKOM_HOURLY_CSV_CACHE||(window.__ENERKOM_HOURLY_CSV_CACHE=new Map());
 hourlyLoadPromise=(async()=>{
  const [nameMapRes,...results]=await Promise.all([fetch(HOURLY_DATA_BASE_URL+'DATA_WEB/2026/data_marfy/sestava_skupiny_sdileni_sk-EnerkomJBC_01_2026-12.csv?v='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('mapování názvů HTTP '+r.status);return r.text()}),...HOURLY_MONTHS.map(async month=>{
   const mm=String(month).padStart(2,'0'),base=HOURLY_BASE;
   const [prodRes,shareRes]=await Promise.all([
    fetch(base+'edc_vyroba_2026-'+mm+'.csv?v='+Date.now(),{cache:'no-store'}),
    fetch(base+'edc_sdileni_2026-'+mm+'.csv?v='+Date.now(),{cache:'no-store'}).catch(()=>null)
   ]);
   if(!prodRes.ok)throw Error('výroba '+mm+'/2026 HTTP '+prodRes.status);
   const prodText=await prodRes.text();hourlyRawCsvCache.set('2026-'+mm+':vyroba',prodText);
   const prod=hourlyParseFile(prodText);
   let share=[];
   if(shareRes&&shareRes.ok){const shareText=await shareRes.text();hourlyRawCsvCache.set('2026-'+mm+':sdileni',shareText);share=hourlyParseFile(shareText);}
   const pHeaders=Object.keys(prod[0]),sHeaders=share.length?Object.keys(share[0]):[];
   const sourceOut=pHeaders.filter(h=>/^OUT-\d{18}-D$/i.test(h));
   const sourceAllocationIn=pHeaders.filter(h=>/^IN-\d{18}-D$/i.test(h));
   const consumerIn=pHeaders.filter(h=>/^IN-\d{18}-O$/i.test(h));
   sourceOut.forEach(h=>{const id=h.match(/^OUT-(\d{18})-D$/i)[1];if(!hourlySourceIds.includes(id))hourlySourceIds.push(id)});
   consumerIn.forEach(h=>{const id=h.match(/^IN-(\d{18})-O$/i)[1];if(!hourlyConsumerIds.includes(id))hourlyConsumerIds.push(id)});
   const pairs=sHeaders.filter(h=>/^\d{18}-\d{18}$/i.test(h));
   pairs.forEach(col=>{const [sourceId,consumerId]=col.split('-');if(!hourlyConsumerSourceMap[consumerId])hourlyConsumerSourceMap[consumerId]=[];if(!hourlyConsumerSourceMap[consumerId].includes(sourceId))hourlyConsumerSourceMap[consumerId].push(sourceId)});
   if(!sourceOut.length)throw Error('V souboru výroby '+mm+'/2026 chybí výrobní sloupce.');
   const shareMap=new Map();
   share.forEach(r=>{const key=String(r.Datum||'')+'|'+String(r.Hodina??'');const byPair={};pairs.forEach(col=>byPair[col]=hourlyNum(r[col]));shareMap.set(key,byPair)});
   return prod.map(r=>{
    const parts=hourlyDateParts(r.Datum);if(!parts)return null;
    const productionBySource={},productionForAllocation={},consumptionByConsumer={},allocationConsumptionByConsumer={};sourceAllocationIn.forEach(col=>{const id=col.match(/^IN-(\d{18})-D$/i)[1],value=Math.max(0,hourlyNum(r[col]));productionBySource[id]=value;productionForAllocation[id]=value});consumerIn.forEach(col=>{const id=col.match(/^IN-(\d{18})-O$/i)[1],value=hourlyNum(r[col]);consumptionByConsumer[id]=Math.abs(value);allocationConsumptionByConsumer[id]=Math.max(0,-value)});
    const sourceValues=Object.values(productionBySource),production=sourceValues.reduce((a,b)=>a+b,0),consumption=Object.values(consumptionByConsumer).reduce((a,b)=>a+b,0),anyFve=sourceValues.some(v=>v>0.05);
    const key=String(r.Datum||'')+'|'+String(r.Hodina??'');const sharingByPair=shareMap.get(key)||{};
    return{month,parts,hour:Math.max(0,Math.min(23,Math.floor(hourlyNum(r.Hodina)))),production,consumption,sharing:Object.values(sharingByPair).reduce((a,b)=>a+b,0),productionBySource,productionForAllocation,consumptionByConsumer,allocationConsumptionByConsumer,sharingByPair,anyFve};
   }).filter(Boolean);
  })]);
  const lines=nameMapRes.replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean);
  const splitLine=line=>{const out=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++}else if(c==='"')q=!q;else if(c===';'&&!q){out.push(v);v=''}else v+=c}out.push(v);return out};
  lines.slice(1).forEach(line=>{const c=splitLine(line);if(c[0]&&c[3])hourlyConsumerNames[c[0]]=c[3];if(c[4]&&c[7])hourlySourceNames[c[4]]=c[7]});
  hourlyRows=results.flat();hourlyBaseRows=hourlyRows.slice();hourlyAllocationConsumptionCache=null;hourlyLoaded=true;return hourlyRows;
 })();
 return hourlyLoadPromise;
}
function hourlyFormat(v){return v.toLocaleString('cs-CZ',{minimumFractionDigits:0,maximumFractionDigits:1})}let hourlyDrill={level:'month',month:null,day:null};
let hourlyAggregation='month';
let hourlySourceFilter=[],hourlyConsumerFilter=[],hourlySourceIds=[],hourlyConsumerIds=[],hourlySourceNames={},hourlyConsumerNames={},hourlyConsumerSourceMap={};
let hourlyMetricVisible={production:true,sharing:true,consumption:true};
// V77: filtrování výroby a sdílení je volitelné; výchozí stav je vypnuto.
let hourlyFilterMetrics={production:false,sharing:false};
try{const saved=JSON.parse(localStorage.getItem('enerkom-hourly-filter-metrics-v77')||'null');if(saved&&typeof saved==='object'){hourlyFilterMetrics.production=saved.production===true;hourlyFilterMetrics.sharing=saved.sharing===true}}catch(e){}
// Jednotný analytický režim ovládá současně oba typy grafu.
function hourlyEsc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function hourlyEligibleConsumerIds(){
 if(!hourlySourceFilter.length)return hourlyConsumerIds.slice();
 return hourlyConsumerIds.filter(id=>(hourlyConsumerSourceMap[id]||[]).some(sourceId=>hourlySourceFilter.includes(sourceId)));
}
function hourlyUpdateFilterUI(){
 const sourceOptions=hourlyGetElement('hourlySourceFilterOptions'),consumerOptions=hourlyGetElement('hourlyConsumerFilterOptions');
 if(!sourceOptions||!consumerOptions)return;
 const sourceIds=hourlySourceIds.slice().sort((x,y)=>(hourlySourceNames[x]||x).localeCompare(hourlySourceNames[y]||y,'cs'));
 const consumerIds=hourlyEligibleConsumerIds().sort((x,y)=>(hourlyConsumerNames[x]||x).localeCompare(hourlyConsumerNames[y]||y,'cs'));
 const validConsumers=new Set(consumerIds);
 hourlyConsumerFilter=hourlyConsumerFilter.filter(id=>validConsumers.has(id));
 sourceOptions.innerHTML=sourceIds.map(id=>'<label><input type="checkbox" data-hourly-filter="source" value="'+hourlyEsc(id)+'" '+(hourlySourceFilter.includes(id)?'checked':'')+'><span>'+hourlyEsc(hourlySourceNames[id]||'Neznámý zdroj')+'</span></label>').join('');
 consumerOptions.innerHTML=consumerIds.length?consumerIds.map(id=>'<label><input type="checkbox" data-hourly-filter="consumer" value="'+hourlyEsc(id)+'" '+(hourlyConsumerFilter.includes(id)?'checked':'')+'><span>'+hourlyEsc(hourlyConsumerNames[id]||'Neznámé odběrné místo')+'</span></label>').join(''):'<div class="hourly-filter-empty">Pro vybrané výrobní zdroje nejsou v EDC evidována propojená odběrná místa.</div>';
 const sourceSummary=hourlyGetElement('hourlySourceFilterSummary'),consumerSummary=hourlyGetElement('hourlyConsumerFilterSummary');
 if(sourceSummary)sourceSummary.textContent=hourlySourceFilter.length?hourlySourceFilter.length+' vybráno':'Všechny';
 if(consumerSummary)consumerSummary.textContent=hourlyConsumerFilter.length?hourlyConsumerFilter.length+' vybráno':'Všechna';
}
function hourlyActiveSourceIds(row,sourceIds){
 return sourceIds.filter(id=>(row.productionBySource[id]||0)>=0.08);
}
function hourlyInclude(row,mode,variation,solarWindowCache){
 if(mode==='fve')return hourlyActiveSourceIds(row,hourlySourceFilter.length?hourlySourceFilter:hourlySourceIds).length>0;
 if(mode==='sun'){
  const dayKey=row.parts.y+'-'+row.parts.m+'-'+row.parts.d;
  if(!solarWindowCache.has(dayKey))solarWindowCache.set(dayKey,hourlySolarWindow(row.parts,variation));
  const win=solarWindowCache.get(dayKey);if(!win)return false;
  const t=new Date(row.parts.y,row.parts.m-1,row.parts.d,row.hour).getTime();
  return t+3600000>win.start&&t<win.end;
 }
 return true;
}function updateHourlyPeriodPanel(){
 const panel=hourlyGetElement('hourlyPeriodRange'),title=hourlyGetElement('hourlyDrillTitle');if(!panel||!hourlyRows?.length)return;
 let rows=hourlyRows;
 if(hourlyDrill.level==='day')rows=hourlyRows.filter(r=>r.month===hourlyDrill.month);
 if(hourlyDrill.level==='hour')rows=hourlyRows.filter(r=>r.month===hourlyDrill.month&&r.parts.d===hourlyDrill.day);
 const dates=rows.map(r=>new Date(r.parts.y,r.parts.m-1,r.parts.d)).filter(d=>Number.isFinite(d.getTime())).sort((a,b)=>a-b);
 if(!dates.length){panel.textContent='Rozsah není dostupný';panel.className='hourly-period-range partial';return;}
 const fmt=d=>d.getDate()+'. '+(d.getMonth()+1)+'. '+d.getFullYear();
 const sameYear=dates[0].getFullYear()===dates[dates.length-1].getFullYear();
 const singleDate=dates[0].getTime()===dates[dates.length-1].getTime();
 const rangeText=singleDate?fmt(dates[0]):sameYear
  ?dates[0].getDate()+'. '+(dates[0].getMonth()+1)+'. – '+dates[dates.length-1].getDate()+'. '+(dates[dates.length-1].getMonth()+1)+'. '+dates[0].getFullYear()
  :fmt(dates[0])+' – '+fmt(dates[dates.length-1]);
 let complete=false;
 if(hourlyDrill.level==='month'){
  const y=dates[0].getFullYear(),expected=new Date(y,11,31).getDate()===31?((new Date(y,1,29).getMonth()===1)?366:365):365;
  const present=new Set(rows.map(r=>[r.parts.y,r.parts.m,r.parts.d].join('-')));
  complete=present.size===expected;
  if(complete){for(let d=new Date(y,0,1);d.getFullYear()===y;d.setDate(d.getDate()+1)){if(!present.has([d.getFullYear(),d.getMonth()+1,d.getDate()].join('-'))){complete=false;break;}}}
 }else if(hourlyDrill.level==='day'){
  const y=dates[0].getFullYear(),m=hourlyDrill.month,daysInMonth=new Date(y,m,0).getDate();
  const present=new Set(rows.map(r=>r.parts.d));
  complete=present.size===daysInMonth;
  if(complete){for(let d=1;d<=daysInMonth;d++)if(!present.has(d)){complete=false;break;}}
 }else{
  const present=new Set(rows.filter(r=>r.parts.d===hourlyDrill.day).map(r=>Number(r.hour)));
  complete=present.size===24;
  if(complete){for(let h=0;h<24;h++)if(!present.has(h)){complete=false;break;}}
 }
 panel.className='hourly-period-range '+(complete?'complete':'partial');
 panel.textContent=rangeText;
 if(title){
  if(hourlyDrill.level==='month'){title.hidden=false;title.textContent='Roční přehled';}
  else title.hidden=true;
 }
 const aggregation=hourlyGetElement('hourlyAggregation');
 if(aggregation){if(hourlyDrill.level==='hour'){aggregation.hidden=true;}else{aggregation.hidden=false;const options=hourlyDrill.level==='month'?[['month','Měsíc'],['day','Den'],['hour','Hodina']]:[['day','Den'],['hour','Hodina']];const html=options.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('');if(aggregation.innerHTML!==html)aggregation.innerHTML=html;aggregation.value=hourlyDrill.level==='month'?hourlyAggregation:(hourlyAggregation==='hour'?'hour':'day');}}
}
function renderHourlyPeriodTable(bins){
 const wrap=hourlyGetElement('hourlyPeriodTableWrap');if(!wrap)return;
 const data=bins||[];
 window.__hourlyPeriodBins=data;
 const fmt=v=>Number(v||0).toLocaleString('cs-CZ',{minimumFractionDigits:2,maximumFractionDigits:2});
 const monthNames=['','leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'];
 const periodLabel=bin=>hourlyDrill.level==='hour'?String(bin.key).padStart(2,'0')+':00':
  hourlyDrill.level==='month'?(hourlyAggregation==='month'?monthNames[Number(bin.key)]:hourlyAggregation==='day'?String(bin.day)+'. '+monthNames[bin.month]:String(bin.day)+'. '+monthNames[bin.month]+' '+String(bin.hour).padStart(2,'0')+':00'):
  hourlyAggregation==='hour'?String(bin.day)+'. '+monthNames[bin.month]+' '+String(bin.hour).padStart(2,'0')+':00':String(bin.key)+'. '+monthNames[hourlyDrill.month];
 const metrics=[['production','Výroba'],['consumption','Spotřeba'],['sharing','Sdílení']];
 const modes=[['all','Celkem'],['sun','Solární okno'],['fve','Provoz FVE']];
 const columns=[{key:'period',label:'Období',value:bin=>periodLabel(bin)}];
 metrics.forEach(([metric,label])=>{
  if(!hourlyMetricVisible[metric])return;
  modes.forEach(([mode,modeLabel])=>{
   if(!hourlyLayersVisible[mode])return;
   if(mode!=='all'&&(metric==='production'||metric==='sharing')&&!hourlyFilterMetrics[metric])return;
   columns.push({key:metric+'_'+mode,label:label+' – '+modeLabel,value:bin=>fmt((bin.sets[mode]||{})[metric])});
  });
 });
 if(hourlyMetricVisible.production&&hourlyMetricVisible.consumption&&hourlyLayersVisible.all)
  columns.push({key:'balance',label:'Bilance výroba − spotřeba (kWh)',value:bin=>fmt(Number((bin.sets.all||{}).production||0)-Number((bin.sets.all||{}).consumption||0))});
 if(hourlyMetricVisible.sharing&&hourlyMetricVisible.consumption&&hourlyLayersVisible.all)
  columns.push({key:'ratio',label:'Podíl sdílení na spotřebě',value:bin=>{const a=bin.sets.all||{},c=Number(a.consumption||0);return fmt(c>0?100*Number(a.sharing||0)/c:0)+' %';}});
 const spotButton=hourlyGetElement('hourlySpotToggle'),spotOn=spotButton?.getAttribute('aria-pressed')==='true';
 let spotValues=[];
 if(spotOn){
  const stack=hourlyGetElement('hourlyYearChart')?.querySelector('.hourly-chart-stack');
  spotValues=[...(stack?.querySelectorAll('.hourly-spot-layer .spot-price-point')||[])].map(point=>Number(point.getAttribute('data-spot-value'))).filter(Number.isFinite);
  columns.push({key:'spot',label:'SPOT ('+((document.getElementById('hourlySpotVat')?.checked)?'Kč/MWh s DPH':'Kč/MWh bez DPH')+')',value:(bin,index)=>spotValues.length===data.length&&Number.isFinite(spotValues[index])?fmt(spotValues[index]):'—'});
 }
 const head=columns.map(col=>'<th>'+col.label+'</th>').join('');
 const rows=data.map((bin,index)=>'<tr>'+columns.map(col=>'<td>'+col.value(bin,index)+'</td>').join('')+'</tr>').join('');
 wrap.innerHTML='<div class="hourly-period-table-heading">Podrobná data zobrazeného období</div><table class="hourly-period-table"><thead><tr>'+head+'</tr></thead><tbody>'+rows+'</tbody></table>';
}
let hourlyLegendExpanded=false;
function renderHourlyFloatingLegend(){
 const host=hourlyGetElement('hourlyYearChart');if(!host)return;
 host.querySelector('.hourly-floating-legend')?.remove();
 const spotOn=hourlyGetElement('hourlySpotToggle')?.getAttribute('aria-pressed')==='true';
 const metricInfo=[['production','Výroba'],['consumption','Spotřeba'],['sharing','Sdílení']];
 const modes=[['all','Celkem'],['sun','Solární okno'],['fve','Provoz FVE']];
 const mini=[];
 metricInfo.filter(([key])=>hourlyMetricVisible[key]).forEach(([metric,label])=>{
  modes.forEach(([mode,modeLabel])=>{
   const color=hourlyColorSettings?.[metric+'_'+mode]?.fill||({production:'#25834b',consumption:'#df8420',sharing:'#287fc2'}[metric]||'#64748b');
   mini.push('<i style="background:'+color+';color:'+color+'" title="'+label+' – '+modeLabel+'" aria-label="'+label+' – '+modeLabel+'" class="mode-'+mode+'"></i>');
  });
 });
 if(spotOn)mini.push('<i class="spot" title="SPOT – cena" aria-label="SPOT – cena"></i>');
 const legend=document.createElement('div');legend.className='hourly-floating-legend'+(hourlyLegendExpanded?' is-expanded':'')+(spotOn?' spot-active':'');
 legend.innerHTML='<button type="button" class="hourly-floating-legend-toggle" aria-expanded="'+String(hourlyLegendExpanded)+'" aria-controls="hourlyFloatingLegendContent" aria-label="'+(hourlyLegendExpanded?'Sbalit legendu grafu':'Rozbalit legendu grafu')+'" title="Legenda grafu"><span class="hourly-legend-mini-samples" aria-hidden="true">'+(mini.join('')||'<span style="font-size:10px;color:#64748b">Bez aktivních veličin</span>')+'</span><span class="hourly-floating-legend-chevron" aria-hidden="true">'+(hourlyLegendExpanded?'▴':'▾')+'</span></button><div class="hourly-floating-legend-content" id="hourlyFloatingLegendContent"><section class="hourly-floating-legend-section"><h4 class="hourly-floating-legend-heading">PLOCHY / SLOUPCE</h4><div class="hourly-floating-legend-row"><i class="hourly-legend-area-sample all"></i>Celkem – plná vrstva</div><div class="hourly-floating-legend-row"><i class="hourly-legend-area-sample sun"></i>Solární okno – čárkovaná vrstva</div><div class="hourly-floating-legend-row"><i class="hourly-legend-area-sample fve"></i>Provoz FVE – tečkovaná vrstva</div></section><section class="hourly-floating-legend-section"><h4 class="hourly-floating-legend-heading">ČÁRY</h4><div class="hourly-floating-legend-row"><i class="hourly-legend-line-sample"></i>Celkem – plná čára</div><div class="hourly-floating-legend-row"><i class="hourly-legend-line-sample sun"></i>Solární okno – čárkovaná čára</div><div class="hourly-floating-legend-row"><i class="hourly-legend-line-sample fve"></i>Provoz FVE – tečkovaná čára</div></section><section class="hourly-floating-legend-section"><h4 class="hourly-floating-legend-heading">VELIČINY A CENY</h4><div class="hourly-floating-legend-row"><i class="hourly-legend-color" style="background:'+(hourlyColorSettings.production_all.fill||'#25834b')+'"></i>Výroba</div><div class="hourly-floating-legend-row"><i class="hourly-legend-color" style="background:'+(hourlyColorSettings.consumption_all.fill||'#df8420')+'"></i>Spotřeba</div><div class="hourly-floating-legend-row"><i class="hourly-legend-color" style="background:'+(hourlyColorSettings.sharing_all.fill||'#287fc2')+'"></i>Sdílení</div><div class="hourly-floating-legend-row"><i class="hourly-legend-color spot'+(spotOn?'':' spot-off')+'"></i>SPOT – tečkovaná cena'+(spotOn?'':' (vypnuto)')+'; záporná cena červeně</div></section></div>';
 legend.querySelector('button')?.addEventListener('click',()=>{hourlyLegendExpanded=!hourlyLegendExpanded;renderHourlyFloatingLegend();});
 host.appendChild(legend);
}
function hourlyTimelineBounds(){
 const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()),end=new Date(start);
 const fmt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 let from,to;
 switch(hourlyTimeline.preset){
  case 'today':from=start;to=new Date(start);break;
  case 'yesterday':from=new Date(start);from.setDate(from.getDate()-1);to=new Date(from);break;
  case 'last7':from=new Date(start);from.setDate(from.getDate()-6);to=new Date(start);break;
  case 'thisMonth':from=new Date(now.getFullYear(),now.getMonth(),1);to=new Date(now.getFullYear(),now.getMonth()+1,0);break;
  case 'lastMonth':from=new Date(now.getFullYear(),now.getMonth()-1,1);to=new Date(now.getFullYear(),now.getMonth(),0);break;
  case 'lastYear':from=new Date(now.getFullYear()-1,0,1);to=new Date(now.getFullYear()-1,11,31);break;
  case 'custom':from=hourlyTimeline.from?new Date(hourlyTimeline.from+'T00:00:00'):null;to=hourlyTimeline.to?new Date(hourlyTimeline.to+'T00:00:00'):null;break;
  default:from=new Date(now.getFullYear(),0,1);to=new Date(now.getFullYear(),11,31);
 }
 return {from:from&&fmt(from),to:to&&fmt(to)};
}
function hourlyFormatDateKey(key){
 if(!key)return '';
 const [y,m,d]=key.split('-');return Number(d)+'.'+Number(m)+'.'+y;
}
function hourlyShiftedBounds(direction){
 const bounds=hourlyTimelineBounds();if(!bounds.from||!bounds.to)return null;
 const from=new Date(bounds.from+'T00:00:00'),to=new Date(bounds.to+'T00:00:00'),preset=hourlyTimeline.preset;
 if(preset==='today'||preset==='yesterday'||preset==='last7'){
  const days=preset==='last7'?7:1;from.setDate(from.getDate()+direction*days);to.setDate(to.getDate()+direction*days);
 }else if(preset==='thisMonth'||preset==='lastMonth'){
  from.setDate(1);to.setDate(1);from.setMonth(from.getMonth()+direction);to.setMonth(to.getMonth()+direction+1);to.setDate(0);
 }else if(preset==='thisYear'||preset==='lastYear'){
  from.setFullYear(from.getFullYear()+direction);to.setFullYear(to.getFullYear()+direction);
 }else{
  const days=Math.max(1,Math.round((to-from)/86400000)+1);from.setDate(from.getDate()+direction*days);to.setDate(to.getDate()+direction*days);
 }
 const fmt=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 return {from:fmt(from),to:fmt(to)};
}
function hourlyCanShift(direction){
 const next=hourlyShiftedBounds(direction);if(!next||!hourlyBaseRows.length)return false;
 const keys=hourlyBaseRows.map(r=>String(r.parts.y)+'-'+String(r.parts.m).padStart(2,'0')+'-'+String(r.parts.d).padStart(2,'0')).sort();
 return next.to>=keys[0]&&next.from<=keys[keys.length-1];
}
function hourlyTimelineShift(direction){
 const next=hourlyShiftedBounds(direction);if(!next||!hourlyCanShift(direction))return;
 hourlyTimeline.preset='custom';hourlyTimeline.from=next.from;hourlyTimeline.to=next.to;
 const presetSelect=hourlyGetElement('hourlyTimelinePreset');if(presetSelect)presetSelect.value='custom';
 const custom=hourlyGetElement('hourlyCustomRange');if(custom)custom.hidden=false;
 if(hourlyGetElement('hourlyTimelineFrom'))hourlyGetElement('hourlyTimelineFrom').value=hourlyTimeline.from;
 if(hourlyGetElement('hourlyTimelineTo'))hourlyGetElement('hourlyTimelineTo').value=hourlyTimeline.to;
 renderHourlyYearGraph();
}
function hourlyTimelineIsComplete(bounds){
 if(!bounds.from||!bounds.to)return false;
 const today=new Date(),todayKey=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
 if(bounds.to>=todayKey)return false;
 const byDate=new Map();
 hourlyBaseRows.forEach(row=>{
  const key=String(row.parts.y)+'-'+String(row.parts.m).padStart(2,'0')+'-'+String(row.parts.d).padStart(2,'0');
  if(key<bounds.from||key>bounds.to)return;
  if(!byDate.has(key))byDate.set(key,new Set());
  byDate.get(key).add(Number(row.hour));
 });
 const start=new Date(bounds.from+'T00:00:00'),end=new Date(bounds.to+'T00:00:00');
 for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1)){
  const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const expected=(new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/3600000;
  const hours=byDate.get(key);if(!hours||hours.size!==expected)return false;
  for(let h=0;h<expected;h++)if(!hours.has(h))return false;
 }
 return true;
}
function hourlyApplyTimeline(){
 const bounds=hourlyTimelineBounds();
 hourlyRows=hourlyBaseRows.filter(row=>{
  const key=String(row.parts.y)+'-'+String(row.parts.m).padStart(2,'0')+'-'+String(row.parts.d).padStart(2,'0');
  return (!bounds.from||key>=bounds.from)&&(!bounds.to||key<=bounds.to);
 });
 return bounds;
}
const hourlyRevealMode=new URLSearchParams(location.search).get('graphReveal')==='1';
const hourlyEmbedMode=new URLSearchParams(location.search).get('graphView')==='hourly';
let hourlyInitialGrowthDone=false;
function animateHourlyGraphGrowth(host,onComplete){
 if(!host||window.matchMedia('(prefers-reduced-motion: reduce)').matches){onComplete?.();return;}
 const bars=host.querySelectorAll('.hourly-bars-layer rect');
 const lines=host.querySelectorAll('.hourly-lines-layer path');
 const dots=host.querySelectorAll('.hourly-lines-layer circle');
 bars.forEach(el=>{
  el.style.transformBox='fill-box';el.style.transformOrigin='center bottom';
  el.style.transition='none';el.style.transform='scaleY(0)';
 });
 lines.forEach(el=>{
  try{const length=el.getTotalLength();el.style.strokeDasharray=length+' '+length;el.style.strokeDashoffset=String(length);el.style.transition='none';}catch(e){}
 });
 dots.forEach(el=>{el.style.opacity='0';el.style.transform='scale(.55)';el.style.transformOrigin='center';el.style.transition='none';});
 requestAnimationFrame(()=>{
  bars.forEach(el=>{el.style.transition='transform 1250ms cubic-bezier(.22,.72,.24,1)';el.style.transform='scaleY(1)';});
  lines.forEach(el=>{el.style.transition='stroke-dashoffset 1450ms cubic-bezier(.22,.72,.24,1)';el.style.strokeDashoffset='0';});
  dots.forEach(el=>{el.style.transition='opacity 450ms ease 650ms, transform 450ms ease 650ms';el.style.opacity='1';el.style.transform='scale(1)';});
  const animated=[...bars,...lines,...dots];
  if(!animated.length){onComplete?.();return;}
  let remaining=animated.length,completed=false;
  animated.forEach(el=>{
   const finishOne=()=>{el.removeEventListener('transitionend',finishOne);el.removeEventListener('transitioncancel',finishOne);if(completed)return;if(--remaining<=0){completed=true;onComplete?.();}};
   el.addEventListener('transitionend',finishOne);
   el.addEventListener('transitioncancel',finishOne);
  });
 });
}
function renderHourlyYearGraph(){
 const host=hourlyGetElement('hourlyYearChart');if(!host||!hourlyLoaded)return;
 const bounds=hourlyApplyTimeline();
 if(!hourlyRows.length){
  host.innerHTML='<div class="hourly-year-loading">Pro zvolené období nejsou v aktuálně načtených hodinových datech žádné záznamy.</div>';
  renderHourlyPeriodTable([]);
  const range=hourlyGetElement('hourlyPeriodRange');if(range){range.textContent=hourlyFormatDateKey(bounds.from)+' – '+hourlyFormatDateKey(bounds.to);range.className='hourly-period-range partial'}
  const prev=hourlyGetElement('hourlyPeriodPrev'),next=hourlyGetElement('hourlyPeriodNext');if(prev){prev.hidden=false;prev.disabled=!hourlyCanShift(-1)}if(next){next.hidden=false;next.disabled=!hourlyCanShift(1)}
  const status=hourlyGetElement('hourlyYearStatus');if(status)status.textContent='Bez dat pro vybranou časovou osu.';
  return;
 }
 const variation=Math.max(0,Number(hourlyGetElement('hourlySunVariation')?.value)||0);
 const names={all:'Celkem',sun:'Solární okno',fve:'Provoz FVE'},monthNames=['','leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'];
 const keys=['production','consumption','sharing'].filter(k=>hourlyMetricVisible[k]),labels={production:'Výroba zdrojů',consumption:'Evidovaná spotřeba',sharing:'Sdílení'};
 const colors={production:hourlyColorSettings.production_all.fill,consumption:hourlyColorSettings.consumption_all.fill,sharing:hourlyColorSettings.sharing_all.fill};
 if(!keys.length){host.innerHTML='<div class="hourly-year-loading">Zapni alespoň jednu veličinu v legendě.</div>';return}
 const binsMap=new Map(),selectedSources=hourlySourceFilter.length?hourlySourceFilter:hourlySourceIds,selectedConsumers=hourlyConsumerFilter.length?hourlyConsumerFilter:hourlyEligibleConsumerIds();
 const solarWindowCache=new Map();
 const selectedSourceSet=new Set(selectedSources),selectedConsumerSet=new Set(selectedConsumers);
 const scope=hourlyDrill.level,aggregation=scope==='hour'?'hour':(scope==='month'?hourlyAggregation:(hourlyAggregation==='hour'?'hour':'day'));
 hourlyRows.forEach(row=>{
  if(scope!=='month'&&row.month!==hourlyDrill.month)return;
  if(scope==='hour'&&row.parts.d!==hourlyDrill.day)return;
  const dateKey=String(row.parts.y)+'-'+String(row.parts.m).padStart(2,'0')+'-'+String(row.parts.d).padStart(2,'0');
  const key=aggregation==='month'?String(row.month):aggregation==='day'?(scope==='day'?String(row.parts.d):dateKey):(scope==='hour'?String(row.hour):dateKey+'-'+String(row.hour).padStart(2,'0'));
  if(!binsMap.has(key))binsMap.set(key,{key,year:row.parts.y,month:row.month,day:row.parts.d,hour:row.hour,sets:{all:{production:0,sharing:0,consumption:0},sun:{production:0,sharing:0,consumption:0},fve:{production:0,sharing:0,consumption:0}}});
  const bin=binsMap.get(key),production=selectedSources.reduce((sum,id)=>sum+(row.productionBySource[id]||0),0),consumption=selectedConsumers.reduce((sum,id)=>sum+(row.consumptionByConsumer[id]||0),0);
  const activeSources=hourlyActiveSourceIds(row,selectedSources),activeSourceSet=new Set(activeSources);
  let sharing=0;const sharingByActiveSource=new Map();
  Object.entries(row.sharingByPair||{}).forEach(([pair,val])=>{const split=pair.indexOf('-');if(split<0)return;const sourceId=pair.slice(0,split),consumerId=pair.slice(split+1);if(!selectedConsumerSet.has(consumerId))return;if(selectedSourceSet.has(sourceId))sharing+=val;if(activeSourceSet.has(sourceId))sharingByActiveSource.set(sourceId,(sharingByActiveSource.get(sourceId)||0)+val)});
  ['all','sun'].forEach(mode=>{if(hourlyInclude(row,mode,variation,solarWindowCache)){if(mode==='all'||hourlyFilterMetrics.production)bin.sets[mode].production+=production;if(mode==='all'||hourlyFilterMetrics.sharing)bin.sets[mode].sharing+=sharing;bin.sets[mode].consumption+=consumption}});
  if(activeSources.length)bin.sets.fve.consumption+=consumption;
  if(hourlyFilterMetrics.production)activeSources.forEach(id=>{bin.sets.fve.production+=(row.productionBySource[id]||0)});
  if(hourlyFilterMetrics.sharing)activeSources.forEach(id=>{bin.sets.fve.sharing+=(sharingByActiveSource.get(id)||0)});
 });
 let bins=[...binsMap.values()].sort((x,y)=>aggregation==='month'||(aggregation==='day'&&scope==='day')||(aggregation==='hour'&&scope==='hour')?Number(x.key)-Number(y.key):String(x.key).localeCompare(String(y.key),'cs'));
 const visibleModes=['all','sun','fve'].filter(mode=>hourlyLayersVisible[mode]),visibleModesFor=k=>k==='consumption'?visibleModes:(hourlyFilterMetrics[k]?visibleModes:['all']),values=bins.flatMap(x=>keys.flatMap(k=>visibleModesFor(k).map(m=>x.sets[m][k]))),max=Math.max(1,...values),w=1400,h=500,left=78,right=28,top=30,bottom=58,ph=h-top-bottom,pw=w-left-right,yAt=v=>top+ph-Math.max(0,v)/max*ph;
 const label=x=>aggregation==='month'?monthNames[+x.key]:aggregation==='day'?(scope==='day'?x.key+'.':String(x.day)+'. '+String(x.month)+'.'):(scope==='hour'?String(x.key).padStart(2,'0')+':00':String(x.day)+'. '+String(x.month)+'. '+String(x.hour).padStart(2,'0')+':00');
 hourlyColorPreviewBin=bins[0]||null;
 const showTick=i=>bins.length<=36||i%Math.ceil(bins.length/24)===0;
 const drill=x=>aggregation==='month'&&scope==='month'?'data-drill="month" data-month="'+x.key+'"':aggregation==='day'?'data-drill="day" data-month="'+x.month+'" data-day="'+x.day+'"':'';
 const gap=bins.length>120?0:bins.length>1?Math.min(16,pw/(bins.length*4)):0,gw=(pw-gap*Math.max(0,bins.length-1))/Math.max(1,bins.length),cw=gw/Math.max(1,keys.length);
 const makeSvg=()=>{
  let z='<svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" role="img" aria-label="Vnořené sloupce časových režimů Vše, Solární okno a Provoz FVE"><defs><filter id="hourlyProductionBarShadow" x="-35%" y="-35%" width="180%" height="180%" color-interpolation-filters="sRGB"><feDropShadow dx="4" dy="4" stdDeviation="1.15" flood-color="#555b60" flood-opacity=".38"/></filter></defs>';
  for(let t=0;t<=4;t++){const val=max*t/4,y=yAt(val);z+='<line x1="'+left+'" y1="'+y+'" x2="'+(w-right)+'" y2="'+y+'" stroke="#e7ece7"/><text x="'+(left-10)+'" y="'+(y+4)+'" text-anchor="end" fill="#718071" font-size="14">'+hourlyFormat(val)+'</text>'}
  bins.forEach((bin,i)=>{const gx=left+i*(gw+gap),base=top+ph;
   keys.forEach((k,ki)=>{
    const cx=gx+gw/2+(ki-(keys.length-1)/2)*cw,outer=bins.length>120?Math.max(.005,cw-.01):Math.max(3,cw-3);
    ['all','sun','fve'].forEach(m=>{if(!visibleModesFor(k).includes(m))return;const val=bin.sets[m][k]||0;if(val<=0)return;
     const widths={all:1,sun:.80,fve:.60},barWidth=Math.max(bins.length>120?.005:2,outer*widths[m]),x=cx-barWidth/2,y=yAt(val),barHeight=base-y;
     const cfg=hourlyColorSettings[hourlyColorKey(k,m)],fill=cfg.fill,fillOpacity=1,strokeColor=cfg.stroke,strokeWidth=1.6,dash=hourlyColorDash(cfg.style)?' stroke-dasharray="'+hourlyColorDash(cfg.style)+'"':'';
     z+='<rect x="'+x.toFixed(2)+'" y="'+y.toFixed(2)+'" width="'+barWidth.toFixed(2)+'" height="'+barHeight.toFixed(2)+'" rx="3.5" fill="'+fill+'" fill-opacity="'+fillOpacity+'" stroke="'+strokeColor+'" stroke-width="'+strokeWidth+'"'+(k==='production'?' filter="url(#hourlyProductionBarShadow)"':'')+dash+' vector-effect="non-scaling-stroke"><title>'+labels[k]+' · '+names[m]+': '+hourlyFormat(val)+' kWh</title></rect>';
    });
   });
   const attrs=drill(bin);if(attrs)z+='<rect '+attrs+' x="'+gx+'" y="'+top+'" width="'+gw+'" height="'+ph+'" fill="transparent" style="cursor:pointer"><title>'+label(bin)+' – otevřít detail</title></rect>';
   if(showTick(i))z+='<text x="'+(gx+gw/2)+'" y="'+(h-19)+'" text-anchor="middle" fill="#526052" font-size="14">'+label(bin)+'</text>';
  });
  return z+'<text x="15" y="'+(top+ph/2)+'" transform="rotate(-90 15 '+(top+ph/2)+')" text-anchor="middle" fill="#718071" font-size="14">kWh</text></svg>';
 };
 const barSvg=makeSvg();
  const xAt=i=>left+i*(gw+gap)+gw/2;
  let lineSvg='<svg class="hourly-line-overlay" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" role="img" aria-label="Spojnicový průběh výroby, spotřeby a sdílení"><defs><filter id="hourlySeriesShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#334155" flood-opacity=".22"/></filter></defs>';
  keys.forEach(k=>visibleModesFor(k).forEach(m=>{
   const pts=bins.map((x,i)=>[xAt(i),yAt(x.sets[m][k]),x.sets[m][k]]);if(!pts.length)return;
   const d=pts.map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(' '),dash=m==='sun'?' stroke-dasharray="10 6"':m==='fve'?' stroke-dasharray="3 5"':'';
   lineSvg+='<path d="'+d+'" fill="none" stroke="'+colors[k]+'" stroke-width="'+(m==='all'?3.5:2.5)+'" stroke-linecap="round"'+dash+' opacity="'+(m==='all'?'.98':m==='sun'?'.88':'.78')+'" filter="url(#hourlySeriesShadow)"><title>'+labels[k]+' · '+names[m]+'</title></path>';
   if(m==='all'&&bins.length<=120)pts.forEach((p,i)=>{const attrs=drill(bins[i]);lineSvg+='<circle '+attrs+' cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="'+colors[k]+'" stroke="#fff" stroke-width="1.8"><title>'+label(bins[i])+' · '+labels[k]+': '+hourlyFormat(p[2])+' kWh</title></circle>'});
  }));
  if(!hourlyBarsVisible){
   for(let t=0;t<=4;t++){const val=max*t/4,y=yAt(val);lineSvg+='<line x1="'+left+'" y1="'+y+'" x2="'+(w-right)+'" y2="'+y+'" stroke="#e7ece7"/><text x="'+(left-10)+'" y="'+(y+4)+'" text-anchor="end" fill="#718071" font-size="14">'+hourlyFormat(val)+'</text>'}
   bins.forEach((x,i)=>{if(showTick(i))lineSvg+='<text x="'+xAt(i)+'" y="'+(h-19)+'" text-anchor="middle" fill="#526052" font-size="14">'+label(x)+'</text>'});
  }
  lineSvg+='</svg>';
  host.innerHTML='<div class="hourly-chart-stack" style="position:relative">'+
   '<div class="hourly-bars-layer" style="visibility:'+(hourlyBarsVisible?'visible':'hidden')+'">'+barSvg+'</div>'+
   '<div class="hourly-lines-layer" style="position:absolute;inset:0;display:'+(hourlyLineVisible?'block':'none')+';pointer-events:none">'+lineSvg+'</div></div>';
  const reportReady=()=>{
   if(hourlyEmbedMode&&window.parent!==window&&!window.__enerkomGraphReadySent){
    window.__enerkomGraphReadySent=true;
    requestAnimationFrame(()=>requestAnimationFrame(()=>window.parent.postMessage({type:'enerkom-graph-ready',view:'hourly'},location.origin)));
   }
  };
  if(hourlyRevealMode)reportReady();
  else if(hourlyEmbedMode&&!hourlyInitialGrowthDone){
   hourlyInitialGrowthDone=true;
   animateHourlyGraphGrowth(host,reportReady);
  }
  renderHourlyFloatingLegend();
  renderHourlyPeriodTable(bins);
  const rangeLabel=hourlyGetElement('hourlyPeriodRange');
 if(rangeLabel){
  rangeLabel.textContent=hourlyFormatDateKey(bounds.from)+' – '+hourlyFormatDateKey(bounds.to);
  rangeLabel.className='hourly-period-range '+(hourlyTimelineIsComplete(bounds)?'complete':'partial');
 }
 const title=hourlyGetElement('hourlyDrillTitle'),back=hourlyGetElement('hourlyDrillBack'),prev=hourlyGetElement('hourlyPeriodPrev'),next=hourlyGetElement('hourlyPeriodNext');
 if(prev){prev.hidden=false;prev.disabled=!hourlyCanShift(-1);prev.setAttribute('aria-label','Posunout časovou osu zpět');}
 if(next){next.hidden=false;next.disabled=!hourlyCanShift(1);next.setAttribute('aria-label','Posunout časovou osu dopředu');}
 if(hourlyDrill.level==='month'){
  title.textContent='Roční přehled';
  // Rozsah a úplnost se vykreslují ve společném panelu nad grafem, nikoli uvnitř plochy grafu.
  back.hidden=true;prev.hidden=false;next.hidden=false
 }
 else if(hourlyDrill.level==='day'){title.textContent=monthNames[hourlyDrill.month]+' '+(hourlyRows[0]?.parts.y||HOURLY_YEAR)+' – denní průběh';back.hidden=false;prev.hidden=false;next.hidden=false;const ms=[...new Set(hourlyRows.map(r=>r.month))].sort((a,b)=>a-b),ix=ms.indexOf(hourlyDrill.month);prev.disabled=false;next.disabled=false}
 else{title.textContent=String(hourlyDrill.day)+'. '+monthNames[hourlyDrill.month]+' '+(hourlyRows[0]?.parts.y||HOURLY_YEAR)+' – hodinový průběh';back.hidden=false;prev.hidden=false;next.hidden=false;const ds=[...new Set(hourlyRows.filter(r=>r.month===hourlyDrill.month).map(r=>r.parts.d))].sort((a,b)=>a-b),di=ds.indexOf(hourlyDrill.day),ms=[...new Set(hourlyRows.map(r=>r.month))].sort((a,b)=>a-b),mi=ms.indexOf(hourlyDrill.month);prev.disabled=false;next.disabled=false}
 const titleOnGraph=hourlyGetElement('hourlyDrillTitle');if(titleOnGraph)titleOnGraph.hidden=hourlyDrill.level!=='month';updateHourlyPeriodPanel();
 const panel=host.closest('.hourly-year-graph');if(panel)panel.classList.toggle('is-bar-view',hourlyBarsVisible);hourlyGetElement('hourlySunSetting')?.classList.toggle('visible',hourlyBarsVisible||hourlyLayersVisible.sun);const note=hourlyGetElement('hourlyLayerNote');if(note)note.hidden=hourlyChartStyle!=='bars';hourlyColorSvgPreview();
 hourlyGetElement('hourlyYearStatus').textContent='';
}
function showHourlyHelp(mode){
 const modal=hourlyGetElement('hourlyHelpModal'),title=hourlyGetElement('hourlyHelpTitle'),content=hourlyGetElement('hourlyHelpContent');if(!modal||!title||!content)return;
 const escHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 if(mode==='graph'){
  title.textContent='Nápověda ke grafu';
  content.innerHTML='<section class="hourly-help-section"><h4>Co graf zobrazuje</h4><p>Měsíční součty z hodinových CSV EDC. Provoz FVE se vyhodnocuje pro každý výrobní EANd zvlášť a následně se sčítají jeho individuální výrobní okna. Graf porovnává evidovanou výrobu, spotřebu a sdílení ve stejném vybraném období.</p></section><section class="hourly-help-section"><h4>Časové režimy</h4><ul><li><strong>Vše</strong> – všechna dostupná hodinová data bez časového omezení.</li><li><strong>Provoz FVE</strong> – pouze hodinové intervaly, ve kterých konkrétní výrobní zdroj dosáhl výroby alespoň 0,08 kWh. Každý zdroj má vlastní provozní hodiny.</li><li><strong>Solární okno</strong> – astronomické denní okno podle východu a západu Slunce pro Jablonec nad Nisou; stejné časové pravidlo pro všechny výrobny, nezávislé na jejich naměřené výrobě.</li></ul><p>Rozšíření solárního okna nastavuje počet hodin přidaných před východ a po západ Slunce. Výchozí hodnota je 0,5 hodiny na každou stranu; nastavení se mění po 0,5 hodině. Do výpočtu vstupují hodinové intervaly, které se s rozšířeným oknem překrývají.</p><div class="hourly-help-season"><strong>Ukázka rozdílu ročních období</strong><p>V létě je astronomický den delší, v zimě kratší. Solární okno proto mění délku automaticky podle data.</p></div></section><section class="hourly-help-section"><h4>Veličiny a výběr míst</h4><p>Tlačítka <strong>Výroba</strong>, <strong>Spotřeba</strong> a <strong>Sdílení</strong> zapínají nebo vypínají jednotlivé veličiny. Filtry <strong>Výrobní zdroje</strong> a <strong>Odběrná místa</strong> omezují zobrazení na vybraná místa.</p></section><section class="hourly-help-section"><h4>Typ grafu a barvy</h4><p>Spojnicový a sloupcový způsob zobrazení lze zapínat samostatně i současně. Nastavení barev umožňuje upravit výplň, obrys a typ čáry pro každou kombinaci veličiny a časového režimu.</p></section><section class="hourly-help-section"><h4>Jak číst vrstvy ve sloupcovém grafu</h4><p>Časové režimy se kreslí jako vnořené sloupce na stejné časové ose: <strong>Vše</strong> je nejširší vzadu, <strong>Solární okno</strong> užší uprostřed a <strong>Provoz FVE</strong> nejužší vpředu. Výšky odpovídají naměřeným hodnotám. Mezi sousedními časovými skupinami zůstává malá mezera a rohy sloupců jsou mírně zaoblené.</p></section><section class="hourly-help-section"><h4>Plovoucí legenda grafu</h4><p>Legenda je umístěna v pravém horním rohu grafu. Ve výchozím stavu je širší a ukazuje barevné vzorky právě zapnutých veličin pro jednotlivé vrstvy (Celkem, Solární okno, Provoz FVE) a také SPOT, pokud je aktivní. Kliknutím na legendu se rozbalí popis ploch a sloupců, typů čar, barev veličin a spotové ceny SPOT; dalším kliknutím se opět sbalí. Legenda překrývá graf a nezabírá místo v řádku ovládání.</p></section>';
 }else if(mode==='fve'){
  title.textContent='Provoz FVE – šest návrhů zobrazení výrobních oken';
  const monthNames=['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'];
  const months=[...new Set(hourlyRows.map(r=>r.month))].sort((a,b)=>a-b);
  const stats=hourlySourceIds.map(id=>{
   const monthly=months.map(month=>{const rows=hourlyRows.filter(r=>r.month===month);return{month,total:rows.reduce((sum,r)=>sum+(r.productionBySource[id]||0),0),active:rows.filter(r=>(r.productionBySource[id]||0)>=0.08).length}});
   const total=monthly.reduce((sum,m)=>sum+m.total,0),activeHours=monthly.reduce((sum,m)=>sum+m.active,0);
   const activeMonths=monthly.filter(m=>m.total>0.01);
   return{id,name:hourlySourceNames[id]||id,total,activeHours,monthly,from:activeMonths.length?activeMonths[0].month:null,to:activeMonths.length?activeMonths[activeMonths.length-1].month:null,activeMonthCount:activeMonths.length};
  }).sort((a,b)=>b.total-a.total);
  const fmt=v=>Number(v||0).toLocaleString('cs-CZ',{maximumFractionDigits:1});
  const monthLabel=m=>monthNames[m-1]||'';
  const palette=['#315f3b','#648c55','#91a96a','#c09a4d','#bd7950','#8c718f','#628e9b','#9b765b','#59758c','#a0a06a'];
  const chart=(design)=>{
   const W=1180,L=190,R=24,T=35,rowH=34,H=T+stats.length*rowH+42,PW=W-L-R,barMax=Math.max(1,...stats.flatMap(x=>x.monthly.map(m=>m.total))),activeMax=Math.max(1,...stats.flatMap(x=>x.monthly.map(m=>m.active)));
   const xMonth=m=>L+(m-months[0])/(Math.max(1,months[months.length-1]-months[0]+1))*PW;
   let svg='<svg class="fve-season-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Srovnání sezónního průběhu výroby jednotlivých FVE">';
   if(design===1){
    months.forEach(m=>{const x=xMonth(m),w=PW/months.length;svg+='<text x="'+(x+w/2)+'" y="20" text-anchor="middle" fill="#526052" font-size="13">'+monthLabel(m).slice(0,3)+'</text>'});
    stats.slice().reverse().forEach((x,i)=>{const y=T+i*rowH,first=x.monthly.find(m=>m.total>0.01),last=[...x.monthly].reverse().find(m=>m.total>0.01),color=palette[stats.indexOf(x)%palette.length];svg+='<text x="'+(L-12)+'" y="'+(y+20)+'" text-anchor="end" fill="#405344" font-size="12">'+escHtml(x.name.slice(0,25))+'</text>';months.forEach(m=>{const xx=xMonth(m),ww=PW/months.length;if(x.monthly.find(z=>z.month===m)?.total>0.01)svg+='<rect x="'+(xx+2)+'" y="'+(y+5)+'" width="'+(ww-4)+'" height="22" rx="4" fill="'+color+'" opacity=".22"><title>'+escHtml(x.name)+' · '+monthLabel(m)+': '+fmt(x.monthly.find(z=>z.month===m).total)+' kWh</title></rect>'});if(first&&last){const xx=xMonth(first.month)+3,ww=xMonth(last.month+1)-xMonth(first.month)-6;svg+='<rect x="'+xx+'" y="'+(y+9)+'" width="'+Math.max(8,ww)+'" height="14" rx="7" fill="'+color+'" opacity=".9"><title>'+escHtml(x.name)+': '+monthLabel(first.month)+' až '+monthLabel(last.month)+' (měsíce s naměřenou výrobou)</title></rect>'}}); 
   }else if(design===2){
    const groupW=PW/months.length,barW=Math.min(18,groupW/(stats.length+1));months.forEach((m,mi)=>{const gx=L+mi*groupW;svg+='<text x="'+(gx+groupW/2)+'" y="20" text-anchor="middle" fill="#526052" font-size="13">'+monthLabel(m).slice(0,3)+'</text>';stats.forEach((x,i)=>{const v=x.monthly[mi].total,h=(H-T-42)*v/barMax;svg+='<rect x="'+(gx+groupW/2+(i-(stats.length-1)/2)*barW-barW/2)+'" y="'+(H-42-h)+'" width="'+Math.max(2,barW-1)+'" height="'+h+'" rx="2" fill="'+palette[i%palette.length]+'"><title>'+escHtml(x.name)+' · '+monthLabel(m)+': '+fmt(v)+' kWh</title></rect>'})});
   }else if(design===3){
    months.forEach((m,mi)=>{const x=L+mi*PW/months.length;svg+='<text x="'+(x+PW/months.length/2)+'" y="20" text-anchor="middle" fill="#526052" font-size="13">'+monthLabel(m).slice(0,3)+'</text>'});
    stats.slice().reverse().forEach((x,i)=>{const y=T+i*rowH;svg+='<text x="'+(L-12)+'" y="'+(y+20)+'" text-anchor="end" fill="#405344" font-size="12">'+escHtml(x.name.slice(0,25))+'</text>';x.monthly.forEach((m,mi)=>{const opacity=m.total>0?0.18+0.82*m.total/barMax:0.035;svg+='<rect x="'+(L+mi*PW/months.length+2)+'" y="'+(y+3)+'" width="'+(PW/months.length-4)+'" height="27" rx="3" fill="#477b4c" opacity="'+opacity+'"><title>'+escHtml(x.name)+' · '+monthLabel(m.month)+': '+fmt(m.total)+' kWh</title></rect>'})});
   }else if(design===4){
    months.forEach(m=>{const x=xMonth(m),w=PW/months.length;svg+='<text x="'+(x+w/2)+'" y="20" text-anchor="middle" fill="#526052" font-size="13">'+monthLabel(m).slice(0,3)+'</text>'});
    stats.slice().reverse().forEach((x,i)=>{const y=T+i*rowH,color=palette[stats.indexOf(x)%palette.length];svg+='<text x="'+(L-12)+'" y="'+(y+20)+'" text-anchor="end" fill="#405344" font-size="12">'+escHtml(x.name.slice(0,25))+'</text>';x.monthly.forEach(m=>{const xx=xMonth(m.month),ww=PW/months.length,h=22*m.active/activeMax;if(m.active>0)svg+='<rect x="'+(xx+3)+'" y="'+(y+27-h)+'" width="'+(ww-6)+'" height="'+Math.max(3,h)+'" rx="3" fill="'+color+'"><title>'+escHtml(x.name)+' · '+monthLabel(m.month)+': '+m.active+' aktivních hodin</title></rect>'})});
   }else if(design===5){
    const maxW=PW;stats.forEach((x,i)=>{const y=T+i*rowH,color=palette[stats.indexOf(x)%palette.length];svg+='<text x="'+(L-12)+'" y="'+(y+20)+'" text-anchor="end" fill="#405344" font-size="12">'+escHtml(x.name.slice(0,25))+'</text>';let offset=0;x.monthly.forEach(m=>{const ww=maxW*m.total/barMax;if(ww>0.5){svg+='<rect x="'+(L+offset)+'" y="'+(y+5)+'" width="'+ww+'" height="22" fill="'+color+'" opacity="'+(0.35+0.65*m.total/barMax)+'"><title>'+monthLabel(m.month)+': '+fmt(m.total)+' kWh</title></rect>';offset+=ww}})});
   }else{
    months.forEach(m=>{const x=xMonth(m),w=PW/months.length;svg+='<text x="'+(x+w/2)+'" y="20" text-anchor="middle" fill="#526052" font-size="13">'+monthLabel(m).slice(0,3)+'</text>'});
    stats.slice().reverse().forEach((x,i)=>{const y=T+i*rowH;svg+='<text x="'+(L-12)+'" y="'+(y+20)+'" text-anchor="end" fill="#405344" font-size="12">'+escHtml(x.name.slice(0,25))+'</text>';x.monthly.forEach(m=>{const xx=xMonth(m.month),ww=PW/months.length,active=m.active>0;svg+='<rect x="'+(xx+ww*.22)+'" y="'+(y+6)+'" width="'+(ww*.56)+'" height="20" rx="10" fill="'+(active?'#56875b':'#edf1ed')+'" opacity="'+(active?Math.min(1,.35+m.active/activeMax*.65):1)+'"><title>'+escHtml(x.name)+' · '+monthLabel(m.month)+': '+m.active+' aktivních hodin</title></rect>'})});
   }
   svg+='</svg>';return svg;
  };
  const labels=['Sezónní pruhy','Měsíční sloupce','Mapa intenzity','Aktivní hodiny','Složené měsíční díly','Výskyt výroby'];
  const descriptions=['Pruh ukazuje rozsah měsíců, ve kterých byla u výrobny naměřena výroba. Překryvy jsou záměrné.','Sloupce porovnávají měsíční vyrobenou energii jednotlivých výroben.','Tmavší pole znamená vyšší měsíční výrobu v rámci všech zobrazených zdrojů.','Výška značky odpovídá počtu hodin s výrobou alespoň 0,08 kWh.','Měsíční díly skládají celkovou výrobu zdroje do jednoho pásu.','Značka ukazuje, ve kterých měsících byla zaznamenána aktivní výroba alespoň v jedné hodině.'];
  const tableRows=stats.map((x,i)=>'<tr data-fve-row="'+escHtml(x.id)+'" tabindex="0"><td>'+(i+1)+'.</td><td>'+escHtml(x.name)+'</td><td>'+fmt(x.total)+' kWh</td><td>'+x.activeHours+'</td><td>'+(x.from?monthLabel(x.from)+' – '+monthLabel(x.to):'bez výroby')+'</td></tr>').join('');
  content.innerHTML='<p class="fve-help-lead">Každá výrobna má vlastní sezónní průběh. Pruh nebo značka vychází pouze z měsíců, pro které jsou načtená hodinová data EDC a ve kterých byla skutečně zaznamenána výroba. <strong>Nejde o předpověď ani o doplnění chybějících měsíců.</strong></p><div class="fve-design-switch" role="group" aria-label="Šest návrhů grafu">'+labels.map((v,i)=>'<button type="button" data-fve-design="'+(i+1)+'" class="'+(i===0?'active':'')+'">'+(i+1)+'</button>').join('')+'</div><div class="fve-design-caption" id="fveDesignCaption"></div><div class="fve-profile-chart" id="fveDesignChart"></div><h4>Výrobny – od největší celkové výroby</h4><div class="fve-table-wrap"><table class="fve-source-table"><thead><tr><th>Pořadí</th><th>Výrobna</th><th>Výroba celkem</th><th>Aktivní hodiny</th><th>Naměřené období</th></tr></thead><tbody>'+tableRows+'</tbody></table></div><div class="hourly-help-note">Data: hodinové CSV EDC za dostupná období červenec až prosinec 2026. Seřazení tabulky je podle celkové výroby sestupně. V grafu se vrstvy kreslí od nejlepších k nejslabším, takže slabší zdroje jsou vizuálně vpředu. Měsíce mimo dostupná data se neodhadují. Analýza nemění vstupy optimalizátoru OPT-2.06.</div>';
  const chartHost=hourlyGetElement('fveDesignChart'),caption=hourlyGetElement('fveDesignCaption');
  const selectDesign=n=>{const i=Math.max(1,Math.min(6,Number(n)||1))-1;chartHost.innerHTML=chart(i+1);caption.textContent=labels[i]+' – '+descriptions[i];content.querySelectorAll('[data-fve-design]').forEach(btn=>{const active=Number(btn.dataset.fveDesign)===i+1;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active))})};
  content.querySelectorAll('[data-fve-design]').forEach(btn=>btn.addEventListener('click',()=>selectDesign(btn.dataset.fveDesign)));
  const highlight=(id,on)=>content.querySelectorAll('[data-fve-row]').forEach(row=>row.classList.toggle('is-highlighted',on&&row.dataset.fveRow===id));
  content.querySelectorAll('[data-fve-row]').forEach(row=>{row.addEventListener('mouseenter',()=>highlight(row.dataset.fveRow,true));row.addEventListener('mouseleave',()=>highlight(row.dataset.fveRow,false));row.addEventListener('focus',()=>highlight(row.dataset.fveRow,true));row.addEventListener('blur',()=>highlight(row.dataset.fveRow,false))});
  selectDesign(1);
 }else if(mode==='sun'){
  title.textContent='Solární okno – názorné srovnání léta a zimy';
  const solarTimeline=(date,label)=>{const w=hourlySolarWindow(date,0.5);if(!w)return '<p>Pro tento den nelze solární okno určit.</p>';const start=new Date(w.start),end=new Date(w.end),riseDate=new Date(w.start+1800000),setDate=new Date(w.end-1800000),rise=riseDate.getHours()+riseDate.getMinutes()/60,set=setDate.getHours()+setDate.getMinutes()/60,startHour=start.getHours()+start.getMinutes()/60,endHour=end.getHours()+end.getMinutes()/60,x=v=>Math.max(0,Math.min(100,v/24*100));return '<div class="hourly-help-season"><strong>'+label+'</strong><div class="hourly-help-track"><i class="solar-daylight" style="left:'+x(rise)+'%;width:'+(x(set)-x(rise))+'%"></i><i class="solar-extension" style="left:'+x(startHour)+'%;width:'+(x(rise)-x(startHour))+'%"></i><i class="solar-extension" style="left:'+x(set)+'%;width:'+(x(endHour)-x(set))+'%"></i></div><div class="hourly-help-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div><p>Východ '+String(riseDate.getHours()).padStart(2,'0')+':'+String(riseDate.getMinutes()).padStart(2,'0')+' · západ '+String(setDate.getHours()).padStart(2,'0')+':'+String(setDate.getMinutes()).padStart(2,'0')+' (rozšíření ±0,5 h).</p></div>'};
  content.innerHTML='<p>Solární okno se každý den určuje astronomicky podle východu a západu Slunce pro Jablonec nad Nisou. Je stejné časové pravidlo pro všechny výrobny a není odvozené z jejich naměřené výroby.</p>'+solarTimeline({d:21,m:6,y:2026},'Léto · 21. června')+solarTimeline({d:21,m:12,y:2026},'Zima · 21. prosince')+'<ul><li>Výchozí rozšíření: +0,5 hodiny před východem a +0,5 hodiny po západu.</li><li>Nastavení v grafu lze měnit po 0,5 hodině na obě strany.</li><li>Do grafu se zahrnou hodinové intervaly, které se s rozšířeným oknem překrývají.</li></ul>';
 }else{
  title.textContent='Celá spotřeba – základní srovnávací režim';
  content.innerHTML='<p>Režim Celá spotřeba zahrnuje všechna dostupná hodinová data vybraného období bez omezení na denní světlo nebo skutečnou výrobu jednotlivých FVE. Slouží jako základní referenční hodnota pro porovnání se Solárním oknem a Provozem FVE.</p>';
 }
 modal.classList.add('open');modal.setAttribute('aria-hidden','false');
}
function closeHourlyHelp(){const modal=hourlyGetElement('hourlyHelpModal');if(modal){modal.classList.remove('open');modal.setAttribute('aria-hidden','true')}}
function getHourlyAllocationConsumptionCache(){
 if(hourlyAllocationConsumptionCache)return hourlyAllocationConsumptionCache;
 const cache=new Map();
 for(const hour of hourlyRows){
  let bySource=cache.get(hour.month);
  if(!bySource){bySource=new Map();cache.set(hour.month,bySource)}
  const sourceIds=new Set([...Object.keys(hour.productionBySource||{}),...Object.keys(hour.productionForAllocation||{})]);
  const consumerIds=new Set([...Object.keys(hour.consumptionByConsumer||{}),...Object.keys(hour.allocationConsumptionByConsumer||{})]);
  for(const source of sourceIds){
   const production=hour.productionForAllocation?.[source]??hour.productionBySource?.[source]??0;
   if(!(production>=0.08))continue;
   let byConsumer=bySource.get(source);
   if(!byConsumer){byConsumer=new Map();bySource.set(source,byConsumer)}
   for(const consumer of consumerIds){
    const consumption=hour.allocationConsumptionByConsumer?.[consumer]??hour.consumptionByConsumer?.[consumer]??0;
    if(consumption!==0)byConsumer.set(consumer,(byConsumer.get(consumer)||0)+consumption);
   }
  }
 }
 hourlyAllocationConsumptionCache=cache;
 return cache;
}
function updateAllocationWindowPreview(){
 if(!hourlyLoaded||!hourlyRows.length)return;
 const fmtPreview=v=>Number(v||0).toLocaleString('cs-CZ',{minimumFractionDigits:2,maximumFractionDigits:2});
 const target=typeof getAllocationTargetMonth==='function'?getAllocationTargetMonth():'2027-01';
 const [ty,tm]=String(target).split('-').map(Number),targetDays=new Date(ty,tm,0).getDate();
 const allocationConsumptionByMonth=getHourlyAllocationConsumptionCache();
 const byMonth=new Map();
 hourlyRows.forEach(row=>{if(!byMonth.has(row.month))byMonth.set(row.month,[]);byMonth.get(row.month).push(row)});
 const monthWeights=[];
 for(const [month,rows] of byMonth){
  const days=new Set(rows.map(r=>r.parts.y+'-'+r.parts.m+'-'+r.parts.d)).size;
  const monthDays=new Date(HOURLY_YEAR,month,0).getDate();
  const distance=Math.abs((HOURLY_YEAR*12+month)-(ty*12+tm));
  const raw=(1/(1+distance))*Math.pow(Math.min(1,days/monthDays),2);
  monthWeights.push({month,rows,days,raw});
 }
 const weightTotal=monthWeights.reduce((a,x)=>a+x.raw,0);if(!weightTotal)return;
 monthWeights.forEach(x=>x.weight=x.raw/weightTotal);
 document.querySelectorAll('[data-allocation-group]').forEach(group=>{
  const source=canonicalEAN(group.dataset.sourceEan||''),rows=[...group.querySelectorAll('[data-allocation-row]')],adjustedValues=[];
  rows.forEach(row=>{delete row.dataset.windowApproxPercent});
  rows.forEach(row=>{
   const ean=canonicalEAN(row.dataset.ean||''),prioritySelect=row.querySelector('[data-priority-override]'),priority=String(prioritySelect?.value||'').toUpperCase()==='X'?0:Math.max(1,Math.min(5,Math.round(Number(prioritySelect?.value)||1))),rate=Math.min(50,Math.max(0,Number(document.getElementById('allocationPriorityRate')?.value??10)))/100,factor=Math.pow(1-rate,priority-1);
   let raw=0;
   monthWeights.forEach(period=>{
    const total=allocationConsumptionByMonth.get(period.month)?.get(source)?.get(ean)||0;
    raw+=period.weight*targetDays/Math.max(1,period.days)*total;
   });
   const adjusted=raw*factor,blueField=row.querySelector('[data-window-adjusted]'),manualBlue=blueField?.dataset.manualEdited==='1',effectiveAdjusted=priority===0?0:(manualBlue?Math.max(0,Number(blueField.value)||0):adjusted);row.dataset.windowConsumptionRaw=String(priority===0?0:raw);adjustedValues.push(effectiveAdjusted);if(priority===0){if(blueField)blueField.disabled=true;const ap=row.querySelector('[data-window-approx]');if(ap){ap.textContent='X – vyřazeno';ap.hidden=false}}else if(blueField)blueField.disabled=false;
   const put=(selector,value,show=true)=>{const el=row.querySelector(selector);if(el){if(el.tagName==='INPUT'){el.value=String(value).replace(/\s*(?:kWh|%)$/,'').replace(',','.');el.disabled=!show}else el.textContent=value;el.hidden=!show}};
   const base=Number(row.dataset.baseConsumption);
   put('[data-window-consumption]',fmtPreview(raw),true);
   if(!manualBlue)put('[data-window-adjusted]',fmtPreview(adjusted)+' kWh',true);
  });
  const total=adjustedValues.reduce((a,b)=>a+b,0);
  if(total<=0){rows.forEach(row=>{row.dataset.windowApproxPercent='0';const el=row.querySelector('[data-window-approx]');if(el){el.textContent='0,00 %';el.hidden=false}});return}
  const shares=adjustedValues.map(v=>v/total),mean=1/shares.length,high=shares.map((v,i)=>v>mean?i:-1).filter(i=>i>=0),low=shares.map((v,i)=>v<=mean?i:-1).filter(i=>i>=0),highSum=high.reduce((a,i)=>a+shares[i],0),lowSum=low.reduce((a,i)=>a+shares[i],0),take=highSum?high.reduce((a,i)=>a+shares[i]*shares[i]/highSum,0):0,approx=shares.slice();
  if(low.length>1&&lowSum>0){high.forEach(i=>approx[i]=shares[i]-shares[i]*shares[i]/highSum);low.forEach(i=>approx[i]=shares[i]+(1-shares[i]/lowSum)*take/(low.length-1))}
  rows.forEach((row,i)=>{row.dataset.windowApproxPercent=String(approx[i]*100);const el=row.querySelector('[data-window-approx]');if(el){el.textContent=fmtPreview(approx[i]*100)+' %';el.hidden=false}});
  const syncField=rows[0]?.querySelector('[data-window-adjusted]');if(syncField){syncField.dataset.previewSync='1';syncField.dispatchEvent(new Event('input',{bubbles:true}));delete syncField.dataset.previewSync}
 });
}
function initHourlyYearGraph(){
 document.addEventListener('click',e=>{const b=e.target.closest('[data-allocation-help]');if(b)showHourlyHelp(b.dataset.allocationHelp)});
 hourlyGetElement('hourlyMetricLegend')?.addEventListener('click',e=>{const b=e.target.closest('[data-metric]');if(!b)return;const k=b.dataset.metric;hourlyMetricVisible[k]=!hourlyMetricVisible[k];b.classList.toggle('active',hourlyMetricVisible[k]);b.setAttribute('aria-pressed',String(hourlyMetricVisible[k]));if(hourlyLoaded)renderHourlyYearGraph()});
 hourlyGetElement('hourlyYearChart')?.addEventListener('click',e=>{const mark=e.target.closest('[data-drill]');if(!mark)return;if(mark.dataset.drill==='month'){hourlyDrill={level:'day',month:+mark.dataset.month,day:null};hourlyAggregation='day'}else if(mark.dataset.drill==='day'){hourlyDrill={level:'hour',month:+mark.dataset.month,day:+mark.dataset.day};hourlyAggregation='hour'}renderHourlyYearGraph()});
 hourlyGetElement('hourlyDrillBack')?.addEventListener('click',()=>{if(hourlyDrill.level==='hour'){hourlyDrill={level:'day',month:hourlyDrill.month,day:null};hourlyAggregation='day'}else{hourlyDrill={level:'month',month:null,day:null};hourlyAggregation='month'}renderHourlyYearGraph()});
 hourlyGetElement('hourlyAggregation')?.addEventListener('change',e=>{hourlyAggregation=e.target.value;renderHourlyYearGraph()});
 hourlyGetElement('hourlyGraphFullscreen')?.addEventListener('click',async()=>{
  const target=hourlyGetElement('hourlyYearGraph');if(!target)return;
  try{if(document.fullscreenElement)await document.exitFullscreen();else await target.requestFullscreen();}
  catch(error){console.warn('Fullscreen grafu není dostupný:',error)}
 });
 document.addEventListener('fullscreenchange',()=>{
  const button=hourlyGetElement('hourlyGraphFullscreen'),active=document.fullscreenElement===hourlyGetElement('hourlyYearGraph');
  if(button){button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.title=active?'Zavřít zobrazení přes celou obrazovku':'Zobrazit graf přes celou obrazovku';button.setAttribute('aria-label',button.title)}
 });
 hourlyGetElement('hourlyTimelinePreset')?.addEventListener('change',e=>{
  hourlyTimeline.preset=e.target.value;
  const custom=hourlyGetElement('hourlyCustomRange');if(custom)custom.hidden=hourlyTimeline.preset!=='custom';
  hourlyDrill={level:'month',month:null,day:null};
  if(hourlyTimeline.preset==='last7')hourlyAggregation='day';
  const bounds=hourlyTimelineBounds();
  if(hourlyTimeline.preset==='custom'){
   const from=hourlyGetElement('hourlyTimelineFrom'),to=hourlyGetElement('hourlyTimelineTo');
   if(from&&!from.value&&bounds.from)from.value=bounds.from;
   if(to&&!to.value&&bounds.to)to.value=bounds.to;
   hourlyTimeline.from=from?.value||null;hourlyTimeline.to=to?.value||null;
  }
  renderHourlyYearGraph();
 });
 ['hourlyTimelineFrom','hourlyTimelineTo'].forEach(id=>hourlyGetElement(id)?.addEventListener('change',()=>{
  hourlyTimeline.from=hourlyGetElement('hourlyTimelineFrom')?.value||null;
  hourlyTimeline.to=hourlyGetElement('hourlyTimelineTo')?.value||null;
  if(hourlyTimeline.from&&hourlyTimeline.to&&hourlyTimeline.from>hourlyTimeline.to){
   const from=hourlyGetElement('hourlyTimelineFrom'),to=hourlyGetElement('hourlyTimelineTo'),swap=from.value;from.value=to.value;to.value=swap;
   hourlyTimeline.from=from.value;hourlyTimeline.to=to.value;
  }
  renderHourlyYearGraph();
 }));
 hourlyGetElement('hourlyPeriodPrev')?.addEventListener('click',()=>hourlyTimelineShift(-1));
 hourlyGetElement('hourlyPeriodNext')?.addEventListener('click',()=>hourlyTimelineShift(1));
 hourlyGetElement('hourlyHelpClose')?.addEventListener('click',closeHourlyHelp);
 hourlyGetElement('hourlyGraphHelp')?.addEventListener('click',()=>showHourlyHelp('graph'));
 hourlyGetElement('hourlyPeriodTableToggle')?.addEventListener('click',()=>{
  const button=hourlyGetElement('hourlyPeriodTableToggle'),wrap=hourlyGetElement('hourlyPeriodTableWrap');if(!button||!wrap)return;
  const open=button.getAttribute('aria-expanded')!=='true';
  button.setAttribute('aria-expanded',String(open));button.textContent=open?'▴':'▾';
  button.setAttribute('aria-label',open?'Skrýt tabulku dat':'Zobrazit tabulku dat');
  button.title=open?'Skrýt tabulku dat':'Zobrazit tabulku dat';wrap.hidden=!open;
 });
 hourlyBindColorDialog();
 hourlyGetElement('hourlyHelpModal')?.addEventListener('click',e=>{if(e.target===hourlyGetElement('hourlyHelpModal'))closeHourlyHelp()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeHourlyHelp()});
 document.querySelectorAll('[data-hourly-mode]').forEach(button=>button.addEventListener('click',()=>{const mode=button.dataset.hourlyMode;hourlyLayersVisible[mode]=!hourlyLayersVisible[mode];if(!Object.values(hourlyLayersVisible).some(Boolean)){const fallback=['all','sun','fve'].find(candidate=>candidate!==mode);hourlyLayersVisible[fallback]=true;}document.querySelectorAll('[data-hourly-mode]').forEach(b=>{const active=!!hourlyLayersVisible[b.dataset.hourlyMode];b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});hourlyGetElement('hourlySunSetting').classList.toggle('visible',hourlyChartStyle==='bars'||hourlyLayersVisible.sun);if(hourlyLoaded)renderHourlyYearGraph();}));
 document.querySelectorAll('[data-hourly-view]').forEach(button=>button.addEventListener('click',()=>{
   const view=button.dataset.hourlyView;
   if(view==='bars')hourlyBarsVisible=!hourlyBarsVisible;else hourlyLineVisible=!hourlyLineVisible;
   if(!hourlyBarsVisible&&!hourlyLineVisible){if(view==='bars')hourlyLineVisible=true;else hourlyBarsVisible=true}
   hourlyChartStyle=hourlyBarsVisible?'bars':'line';
   document.querySelectorAll('[data-hourly-view]').forEach(b=>{const active=b.dataset.hourlyView==='bars'?hourlyBarsVisible:hourlyLineVisible;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
   if(hourlyLoaded)renderHourlyYearGraph();
  }));
 hourlyGetElement('hourlyFilterBar')?.addEventListener('change',e=>{
  const input=e.target.closest('input[data-hourly-filter]');if(!input)return;
  const type=input.dataset.hourlyFilter,id=input.value;
  const selected=type==='source'?hourlySourceFilter:hourlyConsumerFilter;
  if(input.checked){if(!selected.includes(id))selected.push(id)}else{const i=selected.indexOf(id);if(i>=0)selected.splice(i,1)}
  if(type==='source')hourlyUpdateFilterUI();
  if(hourlyLoaded)renderHourlyYearGraph();
 });
 hourlyGetElement('hourlyFilterBar')?.addEventListener('click',e=>{
  const clear=e.target.closest('button[data-hourly-clear]');if(!clear)return;
  e.preventDefault();const type=clear.dataset.hourlyClear;
  if(type==='source')hourlySourceFilter=[];
  else hourlyConsumerFilter=[];
  hourlyUpdateFilterUI();if(hourlyLoaded)renderHourlyYearGraph();
 });
 hourlyGetElement('hourlySunVariation')?.addEventListener('change',()=>{const input=hourlyGetElement('hourlySunVariation');let v=Number(input.value);if(!Number.isFinite(v)||v<0)v=0;v=Math.round(v*2)/2;input.value=String(v);if(hourlyLoaded&&(hourlyChartStyle==='bars'||hourlyLayersVisible.sun))renderHourlyYearGraph()});
 loadHourlyYearData().then(()=>{
  hourlyUpdateFilterUI();
  renderHourlyYearGraph();
  if(hourlyGraphContext==='allocation'){updateAllocationWindowPreview();window.ENERKOM_WORKSTATE_TRY_INIT?.();}
 }).catch(error=>{
  hourlyGetElement('hourlyYearChart').innerHTML='<div class="hourly-year-loading">Hodinová data se nepodařilo načíst.</div>';
  hourlyGetElement('hourlyYearStatus').textContent='Chyba: '+error.message;
  if(hourlyGraphContext==='allocation')window.ENERKOM_WORKSTATE_FAIL?.(error.message);
 });
}

initHourlyYearGraph();


(()=>{
const style=document.createElement('style');style.textContent='.spot-toolbar-controls{display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap;border:1px solid transparent;border-radius:8px;padding:0;transition:background .15s,border-color .15s,padding .15s}.spot-toolbar-controls.is-active{padding:8px 10px;border-color:#d9c9f5;background:#faf7ff}.spot-menu-settings{display:none!important;align-items:center;gap:8px;flex-wrap:wrap}.spot-menu-settings.is-visible{display:inline-flex!important}.spot-help-controls{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:12px 0;padding:12px 14px;border:1px solid #d9c9f5;border-radius:8px;background:#faf7ff}.spot-help-controls label{display:inline-flex;align-items:center;gap:6px;color:#5b467c;font-weight:600}.spot-help-controls input[type=number]{width:100px;min-height:32px;padding:4px 7px;border:1px solid #c4b5fd;border-radius:6px;background:#fff;color:#4c1d95;font:inherit;box-sizing:border-box}.spot-help-controls input[type=checkbox]{accent-color:#6d28d9}.spot-setting-toggle,.spot-setting-fee{display:inline-flex;align-items:center;gap:5px;color:#5b467c;font-size:12px;font-weight:600;white-space:nowrap}.spot-setting-toggle input{accent-color:#6d28d9;width:14px;height:14px;margin:0}.spot-setting-fee input{width:76px;min-height:29px;padding:3px 5px;border:1px solid #c4b5fd;border-radius:6px;background:#fff;color:#4c1d95;font:inherit;font-weight:500;box-sizing:border-box}.hourly-spot-layer{z-index:0!important}.hourly-bars-layer{position:relative;z-index:1}.hourly-lines-layer{z-index:2}'+'.hourly-spot-toggle{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:0;padding:7px 11px;border:1px solid #c4b5fd;border-radius:9999px;background:#f3eefe;color:#6d28d9;font:inherit;font-size:12px;font-weight:600;letter-spacing:0;cursor:pointer;opacity:1;min-height:35px;box-sizing:border-box}.hourly-spot-toggle:hover{background:#e9ddff;border-color:#a78bfa;cursor:pointer}.hourly-spot-toggle.active{background:#6d28d9;border-color:#6d28d9;color:#fff;opacity:1}.hourly-spot-toggle:disabled{opacity:1;cursor:wait}.hourly-spot-toggle .spot-check{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;margin:0 2px 0 0;font-size:17px;line-height:1;font-weight:900;color:#d69a27}.hourly-spot-toggle.spot-loading .spot-check{animation:spot-check-pulse .9s ease-in-out infinite alternate}.hourly-spot-toggle.spot-ready .spot-check{color:#35b85a;animation:none}.hourly-spot-toggle.spot-error .spot-check{color:#f06b62;animation:none}.hourly-spot-toggle.spot-off .spot-check{color:#555;animation:none}@keyframes spot-check-pulse{from{opacity:.45;transform:scale(.88)}to{opacity:1;transform:scale(1.12)}}';document.head.appendChild(style);
let enabled=false,loaded=false,loading=null,missing=0,firstError='';const dayData=new Map(),dailyData=new Map();const vatControl=document.getElementById('hourlySpotVat'),feeControl=document.getElementById('hourlySpotFee');const feeValue=()=>Number.isFinite(Number(feeControl?.value))?Number(feeControl.value):0;const vatFactor=()=>vatControl?.checked?1.21:1;const rawSpotPrice=czk=>Number(czk)*1000*vatFactor();const spotPrice=czk=>rawSpotPrice(czk)+feeValue()*vatFactor();const priceUnit=()=>vatControl?.checked?'Kč/MWh s DPH':'Kč/MWh bez DPH';
const dateKey=p=>String(p.y)+'-'+String(p.m).padStart(2,'0')+'-'+String(p.d).padStart(2,'0');const monthlyData=new Map();
const button=document.getElementById('hourlySpotToggle');if(!button)throw Error('Tlačítko SPOT nebylo nalezeno v legendě grafu');button.style.borderRadius='9999px';button.style.cursor='pointer';button.title='Načíst spotové ceny elektřiny z archivu ENERKOM';const setButtonState=state=>{button.classList.remove('spot-loading','spot-ready','spot-error','spot-off');button.replaceChildren();const check=document.createElement('span');check.className='spot-check';check.setAttribute('aria-hidden','true');check.textContent='✓';button.appendChild(check);button.dataset.spotState=state;button.classList.add('spot-'+state);button.appendChild(document.createTextNode('SPOT'));button.title=state==='loading'?'Načítání spotových cen probíhá':state==='ready'?'Spotové ceny jsou načtené a vykreslené':state==='error'?'Načtení nebo vykreslení cen selhalo – kliknutím lze zkusit znovu':'Načíst spotové ceny elektřiny z archivu ENERKOM';button.setAttribute('aria-label',state==='loading'?'SPOT – načítání':state==='ready'?'SPOT – načteno':state==='error'?'SPOT – chyba, opakovat načtení':'SPOT – vypnuto');};setButtonState('off');
async function load(force=false){
 if(loading&&!force)return loading;
 if(force)loading=null;
 loading=(async()=>{
  const sourceRows=Array.isArray(hourlyBaseRows)&&hourlyBaseRows.length?hourlyBaseRows:hourlyRows;
  const months=[...new Set(sourceRows.map(r=>dateKey(r.parts).slice(0,7)))].sort();
  let done=0;firstError='';dayData.clear();dailyData.clear();monthlyData.clear();missing=0;
  const results=await Promise.all(months.map(async month=>{
   const [year]=month.split('-');
   try{
    let csv='',lastError='';
    const csvUrls=[HOURLY_BASE+'spot_'+month+'.csv','https://raw.githubusercontent.com/EnerkomJbc/EnerkomJBC/main/DATA_WEB/HOURLY/'+year+'/spot_'+month+'.csv'];
    for(const url of csvUrls){try{const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);csv=await response.text();if(!csv.trim())throw Error('prázdný soubor');break;}catch(e){lastError=String(e?.message||e);}}
    if(!csv.trim())throw Error('Hodinový soubor '+month+' nelze načíst: '+lastError);
    const lines=csv.replace(/^\uFEFF/,'').trim().split(/\r?\n/),header=(lines[0]||'').replace(/\r/g,'').trim();
    if(header!=='"datetime","price_1h","price_1d"')throw Error('Neplatná hlavička hodinového SPOT CSV ('+header+')');
    for(let i=1;i<lines.length;i++){
     const cols=lines[i].replace(/\r/g,'').replace(/^"|"$/g,'').split('","');
     if(cols.length!==3)continue;
     const stamp=cols[0],hour=Number(cols[1]);
     if(cols[1]!==''&&Number.isFinite(hour)){const date=stamp.slice(0,10);if(!dayData.has(date))dayData.set(date,[]);dayData.get(date).push({start:stamp,czk:hour});}
    }
    let summaryText='',summaryError='';
    const summaryUrls=[HOURLY_DATA_BASE_URL+'DATA_WEB/SPOT/'+year+'/'+month+'.json','https://raw.githubusercontent.com/EnerkomJbc/EnerkomJBC/main/DATA_WEB/SPOT/'+year+'/'+month+'.json'];
    for(const url of summaryUrls){try{const response=await fetch(url,{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);summaryText=await response.text();if(!summaryText.trim())throw Error('prázdný soubor');break;}catch(e){summaryError=String(e?.message||e);}}
    if(!summaryText)throw Error('Souhrnný SPOT JSON '+month+' nelze načíst: '+summaryError);
    const summary=JSON.parse(summaryText);
    if(summary.schemaVersion!==1||summary.period!==month||!Array.isArray(summary.daily)||!summary.monthly||!Number.isFinite(Number(summary.monthly.average)))throw Error('Neplatná struktura SPOT JSON '+month);
    summary.daily.forEach(item=>{if(typeof item.date==='string'&&item.date.slice(0,7)===month&&Number.isFinite(Number(item.average)))dailyData.set(item.date,Number(item.average));});
    monthlyData.set(month,Number(summary.monthly.average));
    return {month,error:''};
   }catch(e){return {month,error:String(e?.message||e)};}
   finally{done++;const status=document.getElementById('hourlyYearStatus');if(status)status.textContent='Načítám archiv SPOT: '+done+' / '+months.length+' měsíců…';}
  }));
  const failed=results.filter(x=>x.error);missing=failed.length;firstError=failed.length?failed[0].month+': '+failed[0].error:'';
  for(const slots of dayData.values())slots.sort((a,b)=>a.start.localeCompare(b.start));
  if(!dayData.size)throw Error('V archivu ENERKOM nejsou dostupné žádné hodinové spotové ceny. '+(firstError||''));
  loaded=true;if(missing>0)loading=null;
 })();
 try{return await loading;}catch(e){loading=null;loaded=false;throw e;}
}
function render(){const host=document.getElementById('hourlyYearChart'),stack=host?.querySelector('.hourly-chart-stack');if(!enabled||!loaded||!stack)return false;stack.style.paddingRight='';stack.querySelectorAll('.hourly-bars-layer svg,.hourly-lines-layer svg').forEach(svg=>svg.setAttribute('viewBox','0 0 1470 500'));stack.querySelector('.hourly-spot-layer')?.remove();stack.querySelector('.hourly-spot-original-layer')?.remove();
const base=stack.querySelector('.hourly-bars-layer svg')||stack.querySelector('.hourly-lines-layer svg');if(!base)return false;const monthNames=['','leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec'],bins=window.__hourlyPeriodBins||[],scope=hourlyDrill.level,aggregation=scope==='hour'?'hour':(scope==='month'?hourlyAggregation:(hourlyAggregation==='hour'?'hour':'day')),points=[],archiveYear=hourlyRows[0]?.parts?.y||new Date().getFullYear(),left=78,right=28,pw=1400-left-right,gap=bins.length>120?0:bins.length>1?Math.min(16,pw/(bins.length*4)):0,gw=(pw-gap*Math.max(0,bins.length-1))/Math.max(1,bins.length);
if(!bins.length){const status=document.getElementById('hourlyYearStatus');if(status)status.textContent='SPOT: časová data grafu nejsou dostupná.';return false;}

bins.forEach((bin,index)=>{const x=left+index*(gw+gap)+gw/2;let value=null,rawValue=null,title='';
 if(aggregation==='month'){const monthKey=String(archiveYear)+'-'+String(bin.month||bin.key).padStart(2,'0'),monthly=monthlyData.get(monthKey);if(Number.isFinite(monthly)){value=spotPrice(monthly);rawValue=rawSpotPrice(monthly);}title=monthNames[Number(bin.key)]||String(bin.key);}
 else{const dateKey=String(bin.year||archiveYear)+'-'+String(bin.month||hourlyDrill.month).padStart(2,'0')+'-'+String(bin.day||hourlyDrill.day).padStart(2,'0');
  if(aggregation==='day'){const daily=dailyData.get(dateKey);if(Number.isFinite(daily)){value=spotPrice(daily);rawValue=rawSpotPrice(daily);}title=dateKey;}
  else{const slots=dayData.get(dateKey)||[],hour=scope==='hour'?Number(bin.key):Number(bin.hour),slot=slots.find(item=>{const d=new Date(item.start);return Number.isFinite(d.getTime())&&d.getHours()===hour})||slots[hour];if(slot&&Number.isFinite(Number(slot.czk))){value=spotPrice(Number(slot.czk));rawValue=rawSpotPrice(Number(slot.czk));}title=dateKey+' '+String(hour).padStart(2,'0')+':00';}
 }
 points.push({x,v:value,rawV:rawValue,title:title+' · '+(value===null?'cena není dostupná':Math.round(value).toLocaleString('cs-CZ')+' '+priceUnit())});
});
const valid=points.filter(p=>Number.isFinite(p.v));if(!valid.length){let empty='<svg viewBox="0 0 1470 500" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:500px;overflow:visible" aria-label="Pravá osa spotových cen">';for(let i=0;i<=4;i++){const yy=30+412*i/4;empty+='<line x1="1400" y1="'+yy+'" x2="1406" y2="'+yy+'" stroke="#8b5cf6"/><text x="1410" y="'+(yy+4)+'" fill="#6d28d9" font-size="13">—</text>';}empty+='<text x="740" y="185" text-anchor="middle" fill="#6d28d9" font-size="17" font-weight="700">Spotové ceny pro toto období nejsou dostupné</text><text x="1458" y="236" transform="rotate(90 1458 236)" text-anchor="middle" fill="#6d28d9" font-size="13" font-weight="700">'+priceUnit()+'</text></svg>';const layer=document.createElement('div');layer.className='hourly-spot-layer';layer.style.cssText='position:absolute;inset:0;z-index:0;pointer-events:none';layer.innerHTML=empty;stack.insertBefore(layer,stack.firstChild);const status=document.getElementById('hourlyYearStatus');if(status)status.textContent='SPOT: pro zobrazené období nejsou dostupná žádná data.'+(missing?' Neúspěšně načteno '+missing+' dnů.':'')+(firstError?' První chyba API: '+firstError:'');return false;}const axisValues=feeValue()!==0?valid.flatMap(p=>[p.v,p.rawV].filter(Number.isFinite)):valid.map(p=>p.v);let rawMin=Math.min(0,...axisValues),rawMax=Math.max(0,...axisValues),span=rawMax-rawMin;if(span<1){rawMin-=500;rawMax+=500;span=rawMax-rawMin;}const targetStep=span/4,magnitude=Math.pow(10,Math.floor(Math.log10(Math.max(100,targetStep)))),scaled=targetStep/magnitude,tickFactor=scaled>=5?5:scaled>=2?2:scaled>=1?1:.5,tickStep=Math.max(100,tickFactor*magnitude);let min=Math.floor(rawMin/tickStep)*tickStep,max=Math.ceil(rawMax/tickStep)*tickStep;while(max-min<4*tickStep){min-=tickStep;max+=tickStep;}const y=v=>30+412-(v-min)/(max-min)*412;
let svg='<svg viewBox="0 0 1470 500" preserveAspectRatio="none" style="position:absolute;left:0;top:0;width:100%;height:500px;overflow:visible" aria-label="Spotové ceny, pravá osa Kč/MWh s DPH">';
for(let val=max;val>=min-tickStep*.001;val-=tickStep){const yy=y(val),tickColor=val<0?'#dc2626':'#6d28d9';svg+='<line x1="1400" y1="'+yy+'" x2="1406" y2="'+yy+'" stroke="#8b5cf6"/><text x="1410" y="'+(yy+4)+'" fill="'+tickColor+'" font-size="13">'+Math.round(val).toLocaleString('cs-CZ')+'</text>';}
const zeroY=y(0);svg+='<line x1="78" y1="'+zeroY+'" x2="1400" y2="'+zeroY+'" stroke="#8b5cf6" stroke-width="1.7" stroke-dasharray="1 5" stroke-linecap="round" opacity=".8"/>';
const drawSpotCurve=(key,original)=>{let segments=[],seg=[];const flush=()=>{if(seg.length>1)segments.push(seg);seg=[];};for(let i=0;i<points.length;i++){const source=points[i],p={x:source.x,v:source[key]};if(!Number.isFinite(p.v)){flush();continue;}if(!seg.length){seg=[p];continue;}const prev=seg[seg.length-1];if((prev.v<0&&p.v>0)||(prev.v>0&&p.v<0)){const cross={x:prev.x+(p.x-prev.x)*(0-prev.v)/(p.v-prev.v),v:0};seg.push(cross);flush();seg=[cross,p];}else seg.push(p);}flush();return segments.map(g=>{const d=g.map((p,i)=>(i?'L':'M')+p.x+' '+y(p.v)).join(' '),negative=g.some(p=>p.v<0),color=negative?'#dc2626':'#7c3aed',width=original?'1.5':'3.2',dash=original?'1 6':'2 9';return '<path class=\"'+(original?'spot-price-curve-original':'spot-price-curve')+'\" d=\"'+d+'\" fill=\"none\" stroke=\"'+color+'\" stroke-width=\"'+width+'\" opacity=\"'+(original?'.78':'1')+'\" stroke-dasharray=\"'+dash+'\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>';}).join('');};if(feeValue()!==0)svg+=drawSpotCurve('rawV',true);svg+=drawSpotCurve('v',false);points.forEach(p=>{if(Number.isFinite(p.v))svg+='<circle class="spot-price-point" data-spot-value="'+p.v+'" data-spot-title="'+String(p.title).replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'" cx="'+p.x+'" cy="'+y(p.v)+'" r="'+(scope==='hour'?2.8:4)+'" fill="'+(p.v<0?'#dc2626':'#7c3aed')+'" stroke="#fff" stroke-width="1.4"/>';});svg+='<text x="1458" y="236" transform="rotate(90 1458 236)" text-anchor="middle" fill="#6d28d9" font-size="13" font-weight="700">'+priceUnit()+'</text></svg>';
const layer=document.createElement('div');layer.className='hourly-spot-layer';layer.style.cssText='position:absolute;inset:0;z-index:0;pointer-events:none';layer.innerHTML=svg;stack.insertBefore(layer,stack.firstChild);
const status=document.getElementById('hourlyYearStatus');if(status)status.textContent=status.textContent.replace(/ SPOT:.*$/,'')+' SPOT: '+(scope==='hour'?'čtvrthodinové ceny':'průměr spotových cen')+' v '+priceUnit()+' (paušál '+feeValue().toLocaleString('cs-CZ')+' Kč/MWh)'+(missing?' · '+missing+' měsíců bez archivních dat':'')+'.';
return true;
}
const refreshSpot=()=>{if(enabled&&loaded&&hourlyLoaded)renderHourlyYearGraph();};vatControl?.addEventListener('change',refreshSpot);feeControl?.addEventListener('input',refreshSpot);const original=renderHourlyYearGraph;renderHourlyYearGraph=function(){try{original();if(!enabled){document.querySelectorAll('#hourlyYearChart .hourly-bars-layer svg,#hourlyYearChart .hourly-lines-layer svg').forEach(svg=>svg.setAttribute('viewBox','0 0 1400 500'));}else setButtonState(render()?'ready':'error');if(typeof renderHourlyPeriodTable==='function'&&window.__hourlyPeriodBins)renderHourlyPeriodTable(window.__hourlyPeriodBins);}catch(e){if(enabled)setButtonState('error');const status=document.getElementById('hourlyYearStatus');if(status)status.textContent='SPOT: chyba při vykreslení grafu: '+String(e?.message||e);throw e;}};
const SPOT_REFRESH_URL='https://script.google.com/macros/s/AKfycbwQxr3DOpsta_w1MZCM-4wkQ_F1REsqPXWymT6LqSeHzJIYlCXCBmOydt2oYvTnAznn/exec';let refreshPromise=null;
async function refreshSpotArchiveInBackground(){if(refreshPromise)return refreshPromise;refreshPromise=(async()=>{const status=document.getElementById('hourlyYearStatus');try{if(status)status.textContent='SPOT: archivní ceny jsou zobrazené; na pozadí ověřuji a doplňuji aktuální ceny…';await fetch(SPOT_REFRESH_URL,{method:'GET',mode:'no-cors',cache:'no-store',redirect:'follow'});loading=null;await load(true);if(enabled&&hourlyLoaded)renderHourlyYearGraph();if(status)status.textContent=(status.textContent||'').replace(/ SPOT:.*$/,'')+' SPOT: archiv byl obnoven z aktuálního zdroje.';}catch(e){if(status)status.textContent=(status.textContent||'').replace(/ SPOT:.*$/,'')+' SPOT: archivní data zůstávají zobrazená; aktualizace na pozadí se nezdařila ('+String(e?.message||e)+').';}finally{refreshPromise=null;}})();return refreshPromise;}
const toolbar=document.getElementById('spotToolbarControls'),settingsMenu=document.getElementById('spotMenuSettings');button.addEventListener('click',async()=>{if(button.disabled)return;enabled=!enabled;button.classList.toggle('active',enabled);button.setAttribute('aria-pressed',String(enabled));toolbar?.classList.toggle('is-active',enabled);settingsMenu?.classList.toggle('is-visible',enabled);if(!enabled){setButtonState('off');const stack=document.querySelector('#hourlyYearChart .hourly-chart-stack');if(stack)stack.querySelector('.hourly-spot-layer')?.remove();stack.querySelector('.hourly-spot-original-layer')?.remove();if(hourlyLoaded)renderHourlyYearGraph();return;}setButtonState('loading');button.disabled=true;const status=document.getElementById('hourlyYearStatus');try{if(!hourlyLoaded)await loadHourlyYearData();if(!loaded||missing>0)await load();if(hourlyLoaded){renderHourlyYearGraph();if(!loaded||button.dataset.spotState==='error'){throw Error(status?.textContent||'Archiv byl načten, ale spotové ceny se nepodařilo vykreslit.');}setButtonState('ready');void refreshSpotArchiveInBackground();}else setButtonState('error');}catch(e){if(!hourlyLoaded)hourlyLoadPromise=null;if(status)status.textContent='Spotové ceny se nepodařilo načíst z archivu: '+String(e?.message||e)+' Kliknutím na SPOT lze načítání opakovat.';setButtonState('error');}finally{button.disabled=false;}});
const baseHelp=showHourlyHelp;showHourlyHelp=function(mode){baseHelp(mode);if(mode==='graph'){const c=document.getElementById('hourlyHelpContent');if(c&&!c.querySelector('[data-spot-help]')){const p=document.createElement('section');p.className='hourly-help-section';p.dataset.spotHelp='1';p.innerHTML='<h4>Spotové ceny SPOT</h4><p>Tlačítko SPOT načítá hodinové ceny z DATA_WEB/HOURLY/{rok}/spot_{rok}-{měsíc}.csv a předpočítané denní a měsíční průměry z DATA_WEB/SPOT/{rok}/{rok}-{měsíc}.json. Hodinové hodnoty zůstávají v CSV; denní a měsíční souhrny se již v prohlížeči nepřepočítávají. Po zobrazení archivních hodnot probíhá kontrola a doplnění aktuálních cen na pozadí přes samostatnou službu. Při běžném vykreslení graf nevolá externí cenové API. Pravá osa zobrazuje cenu v Kč/MWh, levá osa energetické hodnoty v kWh. DPH je ve výchozím stavu zapnutá a uplatňuje se na součet spotové ceny a paušálu; paušál lze změnit v Kč/MWh a výchozí hodnota je 0. Při vypnuté DPH se zobrazí cena bez navýšení o DPH. Kladné ceny jsou fialové, záporné červené a tečkovaná vodorovná čára označuje nulu. Spotová křivka je pod energetickými průběhy. Nastavení DPH a paušálu lze zobrazit v menu přes volbu v této nápovědě. Neaktivní tlačítko SPOT zůstává označeno tmavě šedou fajfkou; při načítání se fajfka zvýrazňuje žlutě, po úspěšném načtení zeleně a při chybě červeně. Chybějící archivní data se neodhadují; jejich dostupnost je uvedena ve stavovém řádku. Spotová cena není koncovou cenou elektřiny a nezahrnuje distribuci ani další regulované poplatky. Zdroj: archiv ENERKOM, aktualizovaný ze zdroje Spotovky.cz.</p>';c.appendChild(p);const controls=document.createElement('div');controls.className='spot-help-controls';controls.innerHTML='<label><input type="checkbox" id="spotHelpShowMenu"> Zobrazit nastavení SPOT v menu</label><label><input type="checkbox" id="spotHelpVat" checked> DPH</label><label>Paušál <input type="number" id="spotHelpFee" value="0" min="-100000" max="100000" step="1"> Kč/MWh</label>';c.appendChild(controls);const show=document.getElementById('spotHelpShowMenu'),menu=document.getElementById('spotMenuSettings'),vat=document.getElementById('hourlySpotVat'),fee=document.getElementById('hourlySpotFee'),helpVat=document.getElementById('spotHelpVat'),helpFee=document.getElementById('spotHelpFee');const syncFromMenu=()=>{helpVat.checked=vat.checked;helpFee.value=fee.value;};syncFromMenu();show.checked=!!menu?.classList.contains('is-visible');show.addEventListener('change',()=>menu?.classList.toggle('is-visible',show.checked));vat.addEventListener('change',syncFromMenu);fee.addEventListener('input',syncFromMenu);helpVat.addEventListener('change',()=>{vat.checked=helpVat.checked;vat.dispatchEvent(new Event('change',{bubbles:true}));});helpFee.addEventListener('input',()=>{fee.value=helpFee.value;fee.dispatchEvent(new Event('input',{bubbles:true}));});}}};
})();


(function(){
 'use strict';
 const original=window.showHourlyHelp;
 if(typeof original!=='function'||window.__v77MetricHelpBound)return;
 window.__v77MetricHelpBound=true;
 window.showHourlyHelp=function(mode){
  original(mode);
  if(mode!=='graph')return;
  const host=document.getElementById('hourlyHelpContent');
  if(!host||host.querySelector('[data-hourly-metric-filter-help]'))return;
  const section=document.createElement('section');
  section.className='hourly-help-section';
  section.dataset.hourlyMetricFilterHelp='1';
  section.innerHTML='<h4>Rozšířené filtrování výroby a sdílení</h4><p>Časové režimy Vše, Solární okno a Provoz FVE standardně filtrují pouze spotřebu. Výroba a sdílení se zobrazují v plné naměřené hodnotě. Pokud chcete zobrazit také jejich filtrované průběhy, zapněte příslušnou volbu níže.</p><div class="hourly-metric-filter-options" style="display:flex;flex-wrap:wrap;gap:12px;padding:12px;background:#f2f7f2;border:1px solid #dce8dc;border-radius:8px"><label style="display:flex;align-items:center;gap:8px;font-weight:600;cursor:pointer"><input type="checkbox" data-hourly-metric-filter="production"> Filtrovat také Výrobu</label><label style="display:flex;align-items:center;gap:8px;font-weight:600;cursor:pointer"><input type="checkbox" data-hourly-metric-filter="sharing"> Filtrovat také Sdílení</label></div><p style="font-size:13px;color:#718071;margin-top:8px">Obě volby jsou ve výchozím stavu vypnuté. Změna se projeví ihned v grafu a nastavení se uloží v tomto prohlížeči.</p>';
  host.appendChild(section);
  section.querySelectorAll('[data-hourly-metric-filter]').forEach(input=>{
   const key=input.dataset.hourlyMetricFilter;
   input.checked=hourlyFilterMetrics[key]===true;
   input.addEventListener('change',()=>{
    hourlyFilterMetrics[key]=input.checked;
    try{localStorage.setItem('enerkom-hourly-filter-metrics-v77',JSON.stringify(hourlyFilterMetrics))}catch(e){}
    if(hourlyLoaded)renderHourlyYearGraph();
   });
  });
 };
})();

