(function(){
'use strict';
const KEY='enerkomMembersUnlockedV83';
const isUnlocked=()=>{try{return localStorage.getItem(KEY)==='1'}catch(_){return false}};
const setUnlocked=value=>{try{if(value)localStorage.setItem(KEY,'1');else localStorage.removeItem(KEY)}catch(_){}};
function init(){
 const login=document.getElementById('headerMemberLogin'),members=document.getElementById('headerMembersLink'),catalogs=[...document.querySelectorAll('[data-member-route="catalog"]')];
 if(!login||!members)return;
 try{if(sessionStorage.getItem(KEY)==='1'&&!localStorage.getItem(KEY))localStorage.setItem(KEY,'1');sessionStorage.removeItem(KEY)}catch(_){}
 let backdrop=document.getElementById('memberAccessDialog');
 if(!backdrop){backdrop=document.createElement('div');backdrop.id='memberAccessDialog';backdrop.className='member-access-dialog-backdrop';document.body.appendChild(backdrop);}
 const close=()=>backdrop.classList.remove('open');
 const refresh=()=>{const active=isUnlocked();members.setAttribute('aria-disabled',String(!active));members.tabIndex=active?0:-1;members.title=active?'Otevřít kartotéku členů':'ČLENOVÉ - aktivní až po přihlášení';login.dataset.state=active?'logged-in':'logged-out';login.title=active?'Přihlášeno – správa přístupu':'Odhlášeno – přihlášení do kartotéky';login.setAttribute('aria-label',login.title);catalogs.forEach(catalog=>{catalog.setAttribute('aria-disabled',String(!active));catalog.tabIndex=active?0:-1;catalog.title=active?'Otevřít sekci Členové':'Sekce Členové – aktivní až po přihlášení';});};
 members.addEventListener('click',event=>{if(!isUnlocked())event.preventDefault();});
 catalogs.forEach(catalog=>catalog.addEventListener('click',event=>{if(!isUnlocked()){event.preventDefault();showLogin();}}));
 const showLogin=()=>{backdrop.innerHTML='<section class="member-access-dialog" role="dialog" aria-modal="true" aria-labelledby="memberAccessTitle"><h2 id="memberAccessTitle">Přihlášení do kartotéky</h2><p>Kartotéka členů je součástí pilotního modulu ENERKOM.</p><form id="memberAccessForm"><label for="memberAccessPassword">Přístupové heslo</label><input id="memberAccessPassword" name="password" type="password" autocomplete="current-password" required><div class="member-access-error" id="memberAccessError" role="alert"></div><div class="member-access-actions"><button type="button" id="memberAccessCancel">Zrušit</button><button type="submit">Přihlásit</button></div></form></section>';backdrop.classList.add('open');const input=backdrop.querySelector('#memberAccessPassword');input.focus();backdrop.querySelector('#memberAccessCancel').addEventListener('click',close);backdrop.querySelector('#memberAccessForm').addEventListener('submit',event=>{event.preventDefault();if(input.value.trim().toLocaleUpperCase('cs-CZ')==='ENERKOM'){setUnlocked(true);refresh();close();if(location.pathname.toLowerCase().endsWith('/clenove.html'))document.dispatchEvent(new CustomEvent('enerkom-members-unlocked'));}else{backdrop.querySelector('#memberAccessError').textContent='Nesprávné heslo. Zkuste to znovu.';input.select();}});};
 const showOptions=()=>{backdrop.innerHTML='<section class="member-access-dialog" role="dialog" aria-modal="true" aria-labelledby="memberAccessTitle"><h2 id="memberAccessTitle">Přístup do kartotéky</h2><p>Na tomto počítači jste přihlášen. Přístup zůstane uložen i po zavření prohlížeče.</p><div class="member-access-actions"><button type="button" id="memberAccessCancel">Zavřít</button><button type="button" class="primary" id="memberAccessLogout">Odhlásit</button></div></section>';backdrop.classList.add('open');backdrop.querySelector('#memberAccessCancel').addEventListener('click',close);backdrop.querySelector('#memberAccessLogout').addEventListener('click',()=>{setUnlocked(false);refresh();close();if(location.pathname.toLowerCase().endsWith('/clenove.html'))location.href='index.html';});};
 login.addEventListener('click',()=>isUnlocked()?showOptions():showLogin());
 members.addEventListener('click',event=>{if(!isUnlocked()){event.preventDefault();showLogin();}});
 backdrop.addEventListener('click',event=>{if(event.target===backdrop)close();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&backdrop.classList.contains('open'))close();});
 refresh();if(/\/(clenove|cenove-skupiny|ekonomika-sdileni)\.html$/i.test(location.pathname)&&!isUnlocked())showLogin();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();