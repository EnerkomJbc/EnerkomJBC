(function(){
'use strict';
const KEY='enerkomMembersUnlockedV83';
const isUnlocked=()=>{try{return sessionStorage.getItem(KEY)==='1'}catch(_){return false}};
const setUnlocked=value=>{try{if(value)sessionStorage.setItem(KEY,'1');else sessionStorage.removeItem(KEY)}catch(_){}};
function init(){
 const login=document.getElementById('headerMemberLogin'),members=document.getElementById('headerMembersLink');
 if(!login||!members)return;
 let backdrop=document.getElementById('memberAccessDialog');
 if(!backdrop){
  backdrop=document.createElement('div');backdrop.id='memberAccessDialog';backdrop.className='member-access-dialog-backdrop';
  backdrop.innerHTML='<section class="member-access-dialog" role="dialog" aria-modal="true" aria-labelledby="memberAccessTitle"><h2 id="memberAccessTitle">Přihlášení do kartotéky</h2><p>Kartotéka členů je součástí pilotního modulu ENERKOM.</p><form id="memberAccessForm"><label for="memberAccessPassword">Přístupové heslo</label><input id="memberAccessPassword" name="password" type="password" autocomplete="current-password" required><div class="member-access-error" id="memberAccessError" role="alert"></div><div class="member-access-actions"><button type="button" id="memberAccessCancel">Zrušit</button><button type="submit">Přihlásit</button></div></form></section>';
  document.body.appendChild(backdrop);
 }
 const input=backdrop.querySelector('#memberAccessPassword'),error=backdrop.querySelector('#memberAccessError');
 const refresh=()=>{const active=isUnlocked();members.setAttribute('aria-disabled',String(!active));members.tabIndex=active?0:-1;members.title=active?'Otevřít kartotéku členů':'Kartotéka členů – nejprve se přihlaste';login.querySelector('span').textContent=active?'Odhlásit':'Přihlášení';login.title=active?'Odhlásit z kartotéky':'Přihlášení do kartotéky';login.setAttribute('aria-label',login.title)};
 const open=()=>{error.textContent='';input.value='';backdrop.classList.add('open');input.focus()},close=()=>backdrop.classList.remove('open');
 login.addEventListener('click',()=>{if(isUnlocked()){setUnlocked(false);refresh();if(location.pathname.toLowerCase().endsWith('/clenove.html'))location.href='index.html'}else open()});
 members.addEventListener('click',event=>{if(!isUnlocked()){event.preventDefault();open()}});
 backdrop.querySelector('#memberAccessCancel').addEventListener('click',close);
 backdrop.addEventListener('click',event=>{if(event.target===backdrop)close()});
 backdrop.querySelector('#memberAccessForm').addEventListener('submit',event=>{event.preventDefault();if(input.value.trim().toLocaleUpperCase('cs-CZ')==='ENERKOM'){setUnlocked(true);refresh();close();if(location.pathname.toLowerCase().endsWith('/clenove.html'))document.dispatchEvent(new CustomEvent('enerkom-members-unlocked'))}else{error.textContent='Nesprávné heslo. Zkuste to znovu.';input.select()}});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&backdrop.classList.contains('open'))close()});
 refresh();if(location.pathname.toLowerCase().endsWith('/clenove.html')&&!isUnlocked())open();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();