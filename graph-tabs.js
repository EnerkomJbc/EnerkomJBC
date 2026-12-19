/* ENERKOM – společný přepínač grafových pohledů V82 */
(function(){
'use strict';
const qs=new URLSearchParams(location.search);
const embed=qs.get('graphView');
const isAllocation=location.pathname.endsWith('/alokace.html');
const localType=isAllocation?'hourly':'monthly';
const selectors={monthly:'#all-history-graph-section',hourly:'#hourlyYearGraph'};
let cancelReveal=()=>{};
let animationToggle=null,animationEnabled=true;
function isolateGraph(){
 const root=document.querySelector(selectors[embed]);
 if(!root)return;
 document.documentElement.classList.add('graph-embed');
 root.classList.add('graph-embed-root');
 let node=root.parentElement;
 while(node&&node!==document.body){node.classList.add('graph-embed-keep');node=node.parentElement;}
 root.style.width='100%';root.style.maxWidth='none';
 const table=document.querySelector('#hourlyPeriodTableWrap');
 document.documentElement.style.height='auto';document.body.style.height='auto';document.body.style.overflowY='visible';
 let lastSentHeight=0;
 const send=()=>{
  const rootRect=root.getBoundingClientRect();
  const tableBottom=table&&!table.hidden?table.getBoundingClientRect().bottom-rootRect.top:0;
  const height=Math.ceil(Math.max(root.scrollHeight,tableBottom)+32);
  if(!Number.isFinite(height)||height<1||height>20000)return;
  if(Math.abs(height-lastSentHeight)<2)return;
  lastSentHeight=height;
  if(window.parent!==window)window.parent.postMessage({type:'enerkom-graph-height',view:embed,height},location.origin);
 };
 window.addEventListener('load',send);window.addEventListener('resize',send);
 if('ResizeObserver'in window){const ro=new ResizeObserver(send);[root,table].filter(Boolean).forEach(el=>ro.observe(el));}
 new MutationObserver(send).observe(root,{childList:true,subtree:true});
 document.getElementById('hourlyPeriodTableToggle')?.addEventListener('click',()=>requestAnimationFrame(()=>requestAnimationFrame(send)));
 requestAnimationFrame(()=>requestAnimationFrame(send));setTimeout(send,700);
}
function initSwitcher(){
 if(embed==='monthly'||embed==='hourly'){isolateGraph();return;}
 const local=document.querySelector(selectors[localType]);if(!local)return;
 const shell=document.createElement('section');shell.className='shared-graph-switcher';shell.setAttribute('aria-label','Přepínání grafů');
 const tabs=document.createElement('div');tabs.className='shared-graph-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Datový pohled grafu');
 const tabbar=document.createElement('div');tabbar.className='shared-graph-tabbar';tabbar.appendChild(tabs);
 const panelLocal=document.createElement('div');panelLocal.className='shared-graph-panel';panelLocal.id='sharedGraphPanelLocal';panelLocal.setAttribute('role','tabpanel');
 const panelRemote=document.createElement('div');panelRemote.className='shared-graph-panel';panelRemote.id='sharedGraphPanelRemote';panelRemote.setAttribute('role','tabpanel');panelRemote.hidden=true;
 const panelSpot=document.createElement('div');panelSpot.className='shared-graph-panel shared-spot-panel';panelSpot.id='sharedGraphPanelSpot';panelSpot.setAttribute('role','tabpanel');panelSpot.hidden=true;
 const remoteType=localType==='monthly'?'hourly':'monthly';
 const remoteUrl=remoteType==='hourly'?'hourly-graph.html?v=82-module-4':'index.html?graphView=monthly';
 const frame=document.createElement('iframe');frame.className='shared-graph-frame';frame.title=remoteType==='hourly'?'Hodinová data z EDC':'Měsíční data z ECM';frame.loading='lazy';frame.referrerPolicy='same-origin';
 frame.addEventListener('load',()=>{try{frame.contentWindow.dispatchEvent(new Event('resize'));}catch(e){}});
 panelRemote.appendChild(frame);
 const spotIntro=document.createElement('div');spotIntro.className='spot-preview-intro';
 spotIntro.innerHTML='<div class="spot-preview-copy"><h2>Spotové ceny elektřiny</h2><p>Spotové ceny jsou plně zaimplementované do hodinového grafu v záložce <strong>Hodinová data z EDC</strong>. V grafu je lze zapnout tlačítkem <strong>✓ SPOT</strong> v legendě.</p><p>V nastavení grafu lze zapnout nebo vypnout <strong>DPH</strong> a nastavit obchodní <strong>paušál v Kč/MWh</strong>. Tyto volby se promítnou do zobrazené ceny SPOT. Ukázkový graf níže zobrazuje archivní denní průměry přímo z hodinového skladu ENERKOM, bez DPH a bez paušálu.</p></div><div class="spot-preview-toggle-wrap"><div class="spot-preview-toggle-label">Ukázka tlačítka v hodinovém grafu</div><button type="button" class="spot-preview-toggle spot-preview-ready" id="spotPreviewToggle" aria-pressed="true"><span class="spot-preview-check" aria-hidden="true">✓</span> SPOT</button><div class="spot-preview-status" id="spotPreviewToggleStatus">Zelená fajfka – ceny jsou načtené a SPOT je aktivní.</div><div class="spot-preview-check-help"><span><i class="off">✓</i> šedá – vypnuto</span><span><i class="loading">✓</i> žlutá – načítání</span><span><i class="ready">✓</i> zelená – načteno, aktivní</span></div></div>';
 const chartCard=document.createElement('section');chartCard.className='spot-preview-chart-card';
 chartCard.innerHTML='<div class="spot-preview-chart-head"><div><h3>SPOT ceny – posledních 30 dní</h3><p id="spotPreviewRange">Načítám období…</p></div><span class="spot-preview-unit">Kč/MWh</span></div><div id="spotPreviewChart" class="spot-preview-chart" role="img" aria-label="Graf denních průměrů spotových cen za posledních 30 dní"><div class="spot-preview-loading">Načítám ceny z hodinového skladu ENERKOM…</div></div><div class="spot-preview-source">Zdroj: vlastní archiv ENERKOM · hodinové a denní hodnoty uložené v DATA_WEB/HOURLY. Zobrazená křivka je denní průměr.</div>';
 panelSpot.append(spotIntro,chartCard);
 let spotLoaded=false,spotLoading=false;
 async function loadSpotPreview(){
  if(spotLoaded||spotLoading)return;spotLoading=true;
  const host=panelSpot.querySelector('#spotPreviewChart'),range=panelSpot.querySelector('#spotPreviewRange');
  try{
   const end=new Date();end.setHours(0,0,0,0);const start=new Date(end);start.setDate(start.getDate()-29);
   const months=new Set();for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1))months.add(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'));
   const dayValues=new Map();
   const results=await Promise.all([...months].map(async ym=>{
    const [year]=ym.split('-');const url=new URL('DATA_WEB/HOURLY/'+year+'/spot_'+ym+'.csv',document.baseURI);
    const response=await fetch(url.href,{cache:'no-store'});if(!response.ok)throw Error('Archiv '+ym+' není dostupný (HTTP '+response.status+').');
    const csvRaw=await response.text();const csv=csvRaw.charCodeAt(0)===65279?csvRaw.slice(1):csvRaw;const lines=csv.split(String.fromCharCode(10));
    const header=(lines[0]||'').replace(String.fromCharCode(13),'').trim();if(header!=='\"datetime\",\"price_1h\",\"price_1d\"')throw Error('Neplatný formát souboru '+ym+'.');
    for(let i=1;i<lines.length;i++){const raw=lines[i],clean=raw.endsWith(String.fromCharCode(13))?raw.slice(0,-1):raw;if(!clean)continue;const cols=clean.startsWith('\"')?clean.slice(1,-1).split('\",\"'):clean.split(',');if(cols.length!==3)continue;const date=cols[0].slice(0,10),value=Number(cols[2]);if(cols[2]!==''&&Number.isFinite(value))dayValues.set(date,value*1000);}
   }));
   const points=[];for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1)){const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');if(dayValues.has(key))points.push({date:new Date(d),value:dayValues.get(key)});}
   if(!points.length)throw Error('V hodinovém skladu nejsou pro posledních 30 dní dostupné denní ceny.');
   range.textContent=start.toLocaleDateString('cs-CZ')+' – '+end.toLocaleDateString('cs-CZ')+' · '+points.length+' denních hodnot';
   renderSpotPreview(host,points);spotLoaded=true;
  }catch(e){host.innerHTML='<div class="spot-preview-error">Graf se nepodařilo načíst z hodinového skladu: '+escapeHtml(String(e&&e.message||e))+'</div>';range.textContent='Archivní data se nepodařilo načíst.';}
  finally{spotLoading=false;}
 }
 function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function renderSpotPreview(host,points){
  const W=1100,H=390,L=78,R=24,T=22,B=62,pw=W-L-R,ph=H-T-B;
  const values=points.map(p=>p.value),min=Math.min(0,...values),max=Math.max(...values),pad=Math.max(100,(max-min)*.12),lo=min-pad,hi=max+pad;
  const x=i=>L+(points.length===1?pw/2:i*pw/(points.length-1)),y=v=>T+(hi-v)*ph/(hi-lo);
  const ticks=5,grid=Array.from({length:ticks},(_,i)=>{const v=hi-(hi-lo)*i/(ticks-1),yy=y(v);return '<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#e4e9e4"/><text x="'+(L-12)+'" y="'+(yy+4)+'" text-anchor="end" fill="#66736a" font-size="12">'+Math.round(v).toLocaleString('cs-CZ')+'</text>';}).join('');
  const path=points.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p.value).toFixed(1)).join(' ');
  const area=path+' L '+x(points.length-1)+' '+y(lo)+' L '+x(0)+' '+y(lo)+' Z';
  const step=Math.max(1,Math.ceil(points.length/7));
  const labels=points.map((p,i)=>i%step===0||i===points.length-1?'<text x="'+x(i)+'" y="'+(H-25)+'" text-anchor="middle" fill="#66736a" font-size="12">'+p.date.toLocaleDateString('cs-CZ',{day:'numeric',month:'numeric'})+'</text>':'').join('');
  const dots=points.map((p,i)=>'<circle cx="'+x(i)+'" cy="'+y(p.value)+'" r="3.5" fill="#7651a8"><title>'+p.date.toLocaleDateString('cs-CZ')+' · '+Math.round(p.value).toLocaleString('cs-CZ')+' Kč/MWh</title></circle>').join('');
  host.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Denní průměr spotových cen v Kč za MWh">'+grid+'<path d="'+area+'" fill="#7651a8" opacity=".10"/><path d="'+path+'" fill="none" stroke="#7651a8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+dots+labels+'</svg>';
 }
 const definitions=[
  {type:'monthly',label:'a měsíční data z',brand:'ecm',panel:localType==='monthly'?'local':'remote'},
  {type:'hourly',label:'a hodinová data z',brand:'edc',panel:localType==='hourly'?'local':'remote'},
  {type:'spot',label:'SPOT ceny',brand:'ote',panel:'spot'}
 ];
 const buttons={};
 definitions.forEach(def=>{
  const button=document.createElement('button');button.type='button';button.className='shared-graph-tab';button.id='sharedGraphTab-'+def.type;button.setAttribute('role','tab');button.setAttribute('aria-controls',def.panel==='local'?panelLocal.id:def.panel==='spot'?panelSpot.id:panelRemote.id);
  button.setAttribute('aria-selected',String(def.type===localType));button.tabIndex=def.type===localType?0:-1;
  if(def.brand==='ecm'||def.brand==='edc'){const own=document.createElement('span');own.className='shared-graph-brand shared-graph-brand-enerkom';const ownLogo=document.createElement('img');ownLogo.className='shared-graph-brand-logo';ownLogo.src='DATA_WEB/pribeh/assets/ikona-budik.png';ownLogo.alt='Logo ENERKOM';own.appendChild(ownLogo);button.appendChild(own);}
  const label=document.createElement('span');label.textContent=def.label;
  const brand=document.createElement('span');brand.className='shared-graph-brand shared-graph-brand-'+def.brand;
  const logo=document.createElement('img');logo.className='shared-graph-brand-logo';logo.alt=def.brand==='ecm'?'ECM System Solutions':def.brand==='edc'?'EDC – Elektroenergetické datové centrum':'OTE – Operátor trhu s elektřinou';
  logo.src=def.brand==='ecm'?'assets/logo-marfy.svg?v=82-local-logos-1':def.brand==='edc'?'assets/logo-edc.svg?v=82-local-logos-1':'assets/logo-ote.svg?v=82-local-logos-4';
  brand.appendChild(logo);button.append(label,brand);
  button.addEventListener('click',()=>select(def.type));
  button.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();const order=['monthly','hourly','spot'],next=order[(order.indexOf(def.type)+(event.key==='ArrowRight'?1:2))%3];select(next);buttons[next].focus();}});
  buttons[def.type]=button;tabs.appendChild(button);
 });
 function select(type){
  cancelReveal();
  if(animationToggle){animationEnabled=false;animationToggle.setAttribute('aria-pressed','false');animationToggle.setAttribute('aria-checked','false');animationToggle.classList.remove('is-on');animationToggle.querySelector('.graph-reveal-switch-icon').textContent='Ⅱ';animationToggle.querySelector('.graph-reveal-switch-state').textContent='vypnuto';}
  if(revealStage&&frame.parentElement===revealStage){panelRemote.appendChild(frame);revealStage.remove();revealStage=null;}
  const localActive=type===localType,spotActive=type==='spot';
  for(const name of ['monthly','hourly','spot']){buttons[name].setAttribute('aria-selected',String(name===type));buttons[name].tabIndex=name===type?0:-1;}
  panelLocal.hidden=!localActive;panelRemote.hidden=localActive||spotActive;panelSpot.hidden=!spotActive;
  if(!localActive&&!spotActive&&!frame.src)frame.src=remoteUrl;
  if(localActive)window.dispatchEvent(new Event('resize'));
  else if(!spotActive){try{frame.contentWindow.dispatchEvent(new Event('resize'));}catch(e){}}
  if(spotActive){loadSpotPreview();const demo=panelSpot.querySelector('#spotPreviewToggle');if(demo&&!demo.dataset.bound){demo.dataset.bound='1';demo.addEventListener('click',()=>{const active=demo.getAttribute('aria-pressed')!=='true';demo.setAttribute('aria-pressed',String(active));demo.classList.toggle('spot-preview-ready',active);demo.classList.toggle('spot-preview-off',!active);panelSpot.querySelector('#spotPreviewToggleStatus').textContent=active?'Zelená fajfka – ceny jsou načtené a SPOT je aktivní.':'Šedá fajfka – SPOT je vypnutý.';});}}
 }
 if(!isAllocation){
  const preview=document.createElement('div');preview.className='graph-reveal-preview';preview.setAttribute('aria-label','Ovládání animace odhalení grafu');
  const caption=document.createElement('span');caption.className='graph-reveal-caption';caption.textContent='Animace';preview.appendChild(caption);
  let activeAnimation=0,frameId=0,timerId=0;
  const cancelCurrentReveal=()=>{activeAnimation++;if(frameId)cancelAnimationFrame(frameId);if(timerId)clearTimeout(timerId);frameId=0;timerId=0;if(revealStage){revealStage.style.clipPath='inset(0 0 100% 0)';revealStage.classList.remove('is-running');revealStage.dataset.reveal='0';if(revealStage._roller){revealStage._roller.classList.remove('is-horizontal','is-sheet','is-curled');revealStage._roller.style.cssText='';}}};
  cancelReveal=cancelCurrentReveal;
  const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  let revealStage=null;
  const setPaperPosition=(stage,value)=>{
   const visible=Math.max(0,Math.min(stage.offsetHeight,value+22));
   stage.dataset.reveal=String(value);
   stage.style.clipPath='inset(0 0 '+Math.max(0,stage.offsetHeight-visible)+'px 0)';
   if(stage._roller)stage._roller.style.transform='translateY('+Math.max(0,value-13)+'px)';
  };
  function ensureRevealStage(){
   if(revealStage)return revealStage;
   revealStage=document.createElement('div');revealStage.className='graph-reveal-stage';revealStage.setAttribute('aria-hidden','true');
   const roller=document.createElement('div');roller.className='graph-paper-roller';roller.setAttribute('aria-hidden','true');
   revealStage.appendChild(frame);revealStage.appendChild(roller);revealStage._roller=roller;shell.appendChild(revealStage);
   if(!frame.src)frame.src=remoteUrl;
   return revealStage;
  }
  function playReveal(index){
   if(!animationEnabled)return;
   cancelReveal();
   const runId=activeAnimation,stage=ensureRevealStage();
   const revealHeight=Math.min(Math.max(260,window.innerHeight*.55),Math.max(300,window.innerHeight-180));
   const place=()=>{
    if(runId!==activeAnimation)return;
    const rect=tabbar.getBoundingClientRect(),shellRect=shell.getBoundingClientRect();
    stage.style.top=(rect.bottom-shellRect.top)+'px';
    stage.style.left='0px';stage.style.right='0px';stage.style.height=Math.max(520,frame.offsetHeight||820)+'px';
    stage.classList.add('is-running');
    if(index===0){
     const width=stage.clientWidth,roller=stage._roller;
     stage.style.clipPath='inset(0 0 0 100%)';
     if(roller){roller.classList.add('is-horizontal');roller.style.top='12px';roller.style.bottom='12px';roller.style.width='26px';roller.style.height='auto';roller.style.right='auto';roller.style.left=(width-13)+'px';roller.style.transform='translateX(0)';}
     const animate=(from,to,duration,done)=>{const started=performance.now();const tick=now=>{if(runId!==activeAnimation)return;const p=Math.min(1,(now-started)/duration),v=from+(to-from)*ease(p);stage.style.clipPath='inset(0 0 0 '+Math.max(0,width-v)+'px)';if(roller)roller.style.left=(width-v-13)+'px';if(p<1)frameId=requestAnimationFrame(tick);else{frameId=0;done&&done();}};frameId=requestAnimationFrame(tick);};
     animate(0,width,750,()=>animate(width,0,750,()=>{stage.classList.remove('is-running');stage.style.clipPath='inset(0 0 0 100%)';if(roller){roller.classList.remove('is-horizontal');roller.style.cssText='';}}));
     return;
    }
    if(index===0){
     const width=stage.clientWidth,roller=stage._roller,half=50;
     stage.style.clipPath='inset(0 0 0 100%)';
     if(roller){roller.classList.add('is-curled');roller.style.top='12px';roller.style.bottom='12px';roller.style.width=(half*2)+'px';roller.style.height='auto';roller.style.right='auto';roller.style.left=(width-half)+'px';roller.style.transform='perspective(58px) rotateY(-68deg)';}
     const animate=(from,to,duration,done)=>{const started=performance.now();const tick=now=>{if(runId!==activeAnimation)return;const p=Math.min(1,(now-started)/duration),v=from+(to-from)*ease(p);stage.style.clipPath='inset(0 0 0 '+Math.max(0,width-v)+'px)';if(roller)roller.style.left=(width-v-half)+'px';if(p<1)frameId=requestAnimationFrame(tick);else{frameId=0;done&&done();}};frameId=requestAnimationFrame(tick);};
     animate(0,width,3200,()=>animate(width,0,3200,()=>{stage.classList.remove('is-running');stage.style.clipPath='inset(0 0 0 100%)';if(roller){roller.classList.remove('is-curled');roller.style.cssText='';}timerId=setTimeout(()=>{timerId=0;if(runId===activeAnimation&&animationEnabled)playReveal(0);},1400);}));
     return;
    }
    stage.style.clipPath='inset(0 0 100% 0)';
    setPaperPosition(stage,0);
    let current=0;
    const next=()=>{
     if(runId!==activeAnimation)return;
     if(current>=runs[index].steps.length){
      const start=parseFloat(stage.dataset.reveal||'0'),started=performance.now(),duration=750;
      const back=now=>{
       if(runId!==activeAnimation)return;
       const p=Math.min(1,(now-started)/duration),v=start*(1-ease(p));
       setPaperPosition(stage,v);
       if(p<1)frameId=requestAnimationFrame(back);else{frameId=0;stage.classList.remove('is-running');stage.style.clipPath='inset(0 0 100% 0)';if(stage._roller)stage._roller.style.transform='translateY(0)';}
      };
      frameId=requestAnimationFrame(back);return;
     }
     const step=runs[index].steps[current++],from=Number(stage.dataset.reveal||0),to=Math.min(revealHeight,step.to),started=performance.now();
     const tick=now=>{
      if(runId!==activeAnimation)return;
      const p=Math.min(1,(now-started)/step.duration),v=from+(to-from)*ease(p);
      setPaperPosition(stage,v);
      if(p<1){frameId=requestAnimationFrame(tick);return;}
      frameId=0;
      if(step.hold)timerId=setTimeout(()=>{timerId=0;next();},step.hold);else next();
     };
     frameId=requestAnimationFrame(tick);
    };
    next();
   };
   const waitForFrame=()=>{
    if(runId!==activeAnimation)return;
    if(frame.contentDocument&&frame.contentDocument.readyState==='complete'){place();return;}
    frame.addEventListener('load',place,{once:true});
    if(!frame.src)frame.src=remoteUrl;
    timerId=setTimeout(()=>{timerId=0;if(runId===activeAnimation)place();},6000);
   };
   stage.dataset.reveal='0';
   waitForFrame();
  }
  animationToggle=document.createElement('button');animationToggle.type='button';animationToggle.className='graph-reveal-switch is-on';animationToggle.setAttribute('role','switch');animationToggle.setAttribute('aria-checked','true');animationToggle.setAttribute('aria-pressed','true');animationToggle.setAttribute('aria-label','Animace je zapnutá');
  const switchIcon=document.createElement('span');switchIcon.className='graph-reveal-switch-icon';switchIcon.setAttribute('aria-hidden','true');switchIcon.textContent='▶';
  const switchLabel=document.createElement('span');switchLabel.className='graph-reveal-switch-label';switchLabel.textContent='Animace';
  const switchState=document.createElement('span');switchState.className='graph-reveal-switch-state';switchState.textContent='zapnuto';
  animationToggle.append(switchIcon,switchLabel,switchState);
  animationToggle.addEventListener('click',()=>{animationEnabled=!animationEnabled;animationToggle.setAttribute('aria-pressed',String(animationEnabled));animationToggle.setAttribute('aria-checked',String(animationEnabled));animationToggle.setAttribute('aria-label','Animace je '+(animationEnabled?'zapnutá':'vypnutá'));animationToggle.classList.toggle('is-on',animationEnabled);switchIcon.textContent=animationEnabled?'▶':'Ⅱ';switchState.textContent=animationEnabled?'zapnuto':'vypnuto';if(animationEnabled)playReveal(0);else cancelReveal();});
  preview.appendChild(animationToggle);
  const stopOnUserAction=event=>{
   if(event.type==='keydown'&&!['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(event.key))return;
   if(event.type==='keydown'&&event.target.closest('.graph-reveal-preview'))return;
   if(event.type==='pointerdown'&&event.target.closest('.graph-reveal-preview'))return;
   if(event.type==='click'&&event.target.closest('.graph-reveal-preview'))return;
   cancelReveal();
   if(animationToggle){animationEnabled=false;animationToggle.setAttribute('aria-pressed','false');animationToggle.setAttribute('aria-checked','false');animationToggle.setAttribute('aria-label','Animace je vypnutá');animationToggle.classList.remove('is-on');animationToggle.querySelector('.graph-reveal-switch-icon').textContent='Ⅱ';animationToggle.querySelector('.graph-reveal-switch-state').textContent='vypnuto';}
  };
  ['wheel','touchstart','pointerdown','click','keydown'].forEach(type=>window.addEventListener(type,stopOnUserAction,{passive:true,capture:true}));
  tabbar.appendChild(preview);
  window.addEventListener('load',()=>{setTimeout(()=>{if(animationEnabled)playReveal(0);},1100);},{once:true});
  if(document.readyState==='complete')setTimeout(()=>{if(animationEnabled)playReveal(0);},1100);
 }
 shell.append(tabbar,panelLocal,panelRemote,panelSpot);local.parentNode.insertBefore(shell,local);panelLocal.appendChild(local);
 window.addEventListener('message',event=>{if(event.origin!==location.origin||!event.data||event.data.type!=='enerkom-graph-height')return;if(event.source!==frame.contentWindow||!Number.isFinite(event.data.height))return;frame.style.height=Math.max(520,Math.ceil(event.data.height)+24)+'px';});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initSwitcher,{once:true});else initSwitcher();
})();