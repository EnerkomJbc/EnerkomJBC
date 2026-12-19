/* ENERKOM – společný přepínač grafových pohledů V82 */
(function(){
'use strict';
const qs=new URLSearchParams(location.search);
const embed=qs.get('graphView');
const isAllocation=/\/alokace\.html$/i.test(location.pathname);
const localType=isAllocation?'hourly':'monthly';
const selectors={monthly:'#all-history-graph-section',hourly:'#hourlyYearGraph'};
function isolateGraph(){
 const root=document.querySelector(selectors[embed]);
 if(!root)return;
 document.documentElement.classList.add('graph-embed');
 root.classList.add('graph-embed-root');
 let node=root.parentElement;
 while(node&&node!==document.body){
  node.classList.add('graph-embed-keep');
  node=node.parentElement;
 }
 root.style.width='100%';
 root.style.maxWidth='none';
 const send=()=>{
  const height=Math.ceil(Math.max(root.scrollHeight,root.getBoundingClientRect().height,document.documentElement.scrollHeight,document.body.scrollHeight)+24);
  if(window.parent!==window)window.parent.postMessage({type:'enerkom-graph-height',view:embed,height},location.origin);
 };
 window.addEventListener('load',send);
 window.addEventListener('resize',send);
 if('ResizeObserver'in window){const ro=new ResizeObserver(send);ro.observe(root);}
 new MutationObserver(send).observe(root,{childList:true,subtree:true,attributes:true});
 requestAnimationFrame(()=>requestAnimationFrame(send));
 setTimeout(send,700);
}
function initSwitcher(){
 if(embed==='monthly'||embed==='hourly'){isolateGraph();return;}
 const local=document.querySelector(selectors[localType]);
 if(!local)return;
 const shell=document.createElement('section');
 shell.className='shared-graph-switcher';
 shell.setAttribute('aria-label','Přepínání grafů');
 const tabs=document.createElement('div');
 tabs.className='shared-graph-tabs';
 tabs.setAttribute('role','tablist');
 tabs.setAttribute('aria-label','Datový pohled grafu');
 const panelLocal=document.createElement('div');
 panelLocal.className='shared-graph-panel';
 panelLocal.id='sharedGraphPanelLocal';
 panelLocal.setAttribute('role','tabpanel');
 const panelRemote=document.createElement('div');
 panelRemote.className='shared-graph-panel';
 panelRemote.id='sharedGraphPanelRemote';
 panelRemote.setAttribute('role','tabpanel');
 panelRemote.hidden=true;
 const remoteType=localType==='monthly'?'hourly':'monthly';
 const remoteUrl=remoteType==='hourly'?'hourly-graph.html?v=82-module-2':'index.html?graphView=monthly';
 const frame=document.createElement('iframe');
 frame.className='shared-graph-frame';
 frame.title=remoteType==='hourly'?'Hodinová data z EDC':'Měsíční data z ECM marfy';
 frame.loading='lazy';
 frame.referrerPolicy='same-origin';
 frame.addEventListener('load',()=>{try{frame.contentWindow.dispatchEvent(new Event('resize'));}catch(e){}});
 panelRemote.appendChild(frame);
 const definitions=[
  {type:'monthly',label:'Měsíční data z',brand:'ecm',panel:localType==='monthly'?'local':'remote'},
  {type:'hourly',label:'Hodinová data z',brand:'edc',panel:localType==='hourly'?'local':'remote'}
 ];
 const buttons={};
 definitions.forEach(def=>{
  const button=document.createElement('button');
  button.type='button';
  button.className='shared-graph-tab';
  button.id='sharedGraphTab-'+def.type;
  button.setAttribute('role','tab');
  button.setAttribute('aria-controls',def.panel==='local'?panelLocal.id:panelRemote.id);
  button.setAttribute('aria-selected',String(def.type===localType));
  button.tabIndex=def.type===localType?0:-1;
  const label=document.createElement('span');label.textContent=def.label;
  const brand=document.createElement('span');brand.className='shared-graph-brand '+(def.brand==='ecm'?'shared-graph-brand-ecm':'shared-graph-brand-edc');
  const logo=document.createElement('img');
  logo.className='shared-graph-brand-logo';
  logo.alt=def.brand==='ecm'?'ECM System Solutions':'EDC – Elektroenergetické datové centrum';
  logo.src=def.brand==='ecm'
   ?'https://www.ecmsystem.cz/assets/front/images/logos/ecm_logo.svg'
   :'edc-logo.svg?v=82-vector-logo-2';
  brand.appendChild(logo);
  button.append(label,brand);
  button.addEventListener('click',()=>select(def.type));
  button.addEventListener('keydown',event=>{
   if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();select(def.type==='monthly'?'hourly':'monthly');buttons[def.type==='monthly'?'hourly':'monthly'].focus();}
  });
  buttons[def.type]=button;
  tabs.appendChild(button);
 });
 function select(type){
  const localActive=type===localType;
  buttons.monthly.setAttribute('aria-selected',String(type==='monthly'));
  buttons.hourly.setAttribute('aria-selected',String(type==='hourly'));
  buttons.monthly.tabIndex=type==='monthly'?0:-1;
  buttons.hourly.tabIndex=type==='hourly'?0:-1;
  panelLocal.hidden=!localActive;
  panelRemote.hidden=localActive;
  if(!localActive&&!frame.src)frame.src=remoteUrl;
  if(localActive){window.dispatchEvent(new Event('resize'));}
  else{try{frame.contentWindow.dispatchEvent(new Event('resize'));}catch(e){}}
 }
 shell.append(tabs,panelLocal,panelRemote);
 local.parentNode.insertBefore(shell,local);
 panelLocal.appendChild(local);
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||!event.data||event.data.type!=='enerkom-graph-height')return;
  if(event.source!==frame.contentWindow||!Number.isFinite(event.data.height))return;
  frame.style.height=Math.max(520,Math.ceil(event.data.height)+24)+'px';
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initSwitcher,{once:true});
else initSwitcher();
})();