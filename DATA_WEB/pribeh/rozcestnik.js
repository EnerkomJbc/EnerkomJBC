(() => {
  const params = new URLSearchParams(window.location.search);
  if (params.get('graphView') === 'monthly' || params.get('graphView') === 'hourly' || params.get('graphReveal') === '1') return;
  if (window.__enerkomGuideLoaded) return;
  window.__enerkomGuideLoaded = true;
  const script = document.currentScript;
  const asset = name => new URL('assets/' + name, script.src).href;
  const logo = new URL('assets/logo-enerkom.png', script.src).href;
  const key = 'enerkom-guide-suppress-auto';
  const green = '#103b22';
  const fontLink = document.createElement('link');
  fontLink.rel = 'stylesheet';
  fontLink.href = 'https://fonts.googleapis.com/css2?family=Audiowide&display=swap';
  document.head.appendChild(fontLink);
  const style = document.createElement('style');
  style.textContent = [
    '.ek-guide-fab{position:fixed;right:20px;bottom:20px;z-index:9990;display:flex;align-items:center;justify-content:center;width:58px;height:58px;padding:5px;border:2px solid #fff;border-radius:50%;background:'+green+';box-shadow:0 3px 14px #17251b45;cursor:pointer}',
    '.ek-guide-fab img{display:block;width:50px;height:50px;object-fit:contain;border-radius:50%;background:#fff}',
    '.ek-guide-backdrop{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;background:#17231db3}',
    '.ek-guide-backdrop[hidden]{display:none}',
    '.ek-guide-dialog{position:relative;display:grid;grid-template-columns:190px minmax(0,1fr);width:min(520px,100%);max-height:min(680px,90vh);overflow:auto;border:1px solid #d5e0d6;border-radius:12px;background:#fff;box-shadow:0 18px 55px #0005;color:#253229;font-family:Arial,sans-serif}',
    '.ek-guide-mascot{display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:12px;padding:14px 10px 16px;background:'+green+'}.ek-guide-mascot img{display:block;width:calc(100% + 20px);max-width:210px;height:auto;margin: auto -10px 0;object-fit:contain}.ek-guide-suppress-label{display:flex;align-items:center;gap:7px;align-self:flex-start;margin-top:auto;color:#fff;font-size:11px;line-height:1.35;cursor:pointer}.ek-guide-suppress-label input{width:15px;height:15px;flex:0 0 auto;accent-color:#fff}',
    '.ek-guide-content{position:relative;padding:38px 20px 16px;min-width:0}.ek-guide-tools{position:absolute;top:8px;right:9px;display:flex;gap:6px}.ek-guide-back-top[hidden]{display:none}',
    '.ek-guide-tool{display:flex;align-items:center;justify-content:center;width:31px;height:31px;padding:0;border:1px solid #cbd8cd;border-radius:50%;background:#fff;color:'+green+';font-size:17px;line-height:1;cursor:pointer}',
    '.ek-guide-tool:hover{background:#edf3ed;border-color:'+green+'}',
    '.ek-guide-heading{display:flex;align-items:center;justify-content:center;gap:8px;margin:0 0 8px}.ek-guide-heading span{font-family:Audiowide,Arial,sans-serif;font-size:18px;font-weight:400;color:'+green+'}.ek-guide-heading img{width:auto;height:34px;max-width:130px;object-fit:contain}',
    '.ek-guide-subtitle{max-width:340px;margin:0 auto 14px;text-align:center;color:#59685d;font-size:12px;line-height:1.45}.ek-guide-subtitle span{display:block;white-space:nowrap}.ek-guide-menu{display:grid;gap:8px}',
    '.ek-guide-menu button,.ek-guide-back{width:100%;padding:11px 12px;border:1px solid '+green+';border-radius:7px;background:'+green+';color:#fff;font-size:14px;font-weight:700;text-align:center;cursor:pointer}',
    '.ek-guide-menu button:hover,.ek-guide-back:hover{background:#1b5531}',
    '.ek-guide-view[hidden]{display:none}.ek-guide-view h3{margin:0 38px 11px 0;color:'+green+';font-size:16px;line-height:1.35}',
    '.ek-guide-info{padding:12px 13px;border:1px solid #d7e2d8;border-left:4px solid '+green+';border-radius:7px;background:#f5f8f5;font-size:13px;line-height:1.55}.ek-guide-info p+p{margin-top:8px}',
    '.ek-guide-chatlog{height:190px;overflow:auto;padding:9px;border:1px solid #d7e2d8;border-radius:7px;background:#f8faf8;font-size:12px;line-height:1.45}.ek-guide-chatmsg{margin:0 0 8px;padding:8px 9px;border-radius:7px;background:#e8f0e8}.ek-guide-chatmsg.user{margin-left:18%;background:#eaf0f8}',
    '.ek-guide-chatform{display:flex;gap:6px;margin-top:8px}.ek-guide-chatform input{flex:1;min-width:0;padding:9px;border:1px solid #cbd8cc;border-radius:6px;font:13px Arial,sans-serif}.ek-guide-chatform button{padding:8px 11px;border:0;border-radius:6px;background:'+green+';color:#fff;font-weight:700;cursor:pointer}',
    '.ek-guide-mail{color:'+green+';font-weight:700}',
    '@media(max-width:560px){.ek-guide-dialog{grid-template-columns:1fr;max-width:390px}.ek-guide-mascot{padding:9px 12px;gap:8px}.ek-guide-mascot img{width:210px;max-width:calc(100% + 20px);max-height:210px;margin:0 -10px}.ek-guide-suppress-label{align-self:center}.ek-guide-content{padding:38px 15px 14px}.ek-guide-heading span{font-size:17px}.ek-guide-subtitle span{white-space:normal}}'
  ].join('');
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.innerHTML =
    '<button class="ek-guide-fab" type="button" aria-label="Otevřít rozcestník" title="Rozcestník"><img src="' + asset('plugboy.png') + '" alt="Rozcestník"></button>' +
    '<div class="ek-guide-backdrop" hidden><section class="ek-guide-dialog" role="dialog" aria-modal="true" aria-label="Rozcestník ENERKOM">' +
    '<div class="ek-guide-mascot"><img src="' + asset('plugboy.png') + '" alt="Průvodce ENERKOM"><label class="ek-guide-suppress-label"><input class="ek-guide-suppress" type="checkbox"> Příště nezobrazovat</label></div><div class="ek-guide-content">' +
    '<div class="ek-guide-tools"><button class="ek-guide-tool ek-guide-chat-open" type="button" aria-label="Otevřít chatbota" title="Chatbot">💬</button><button class="ek-guide-tool ek-guide-back-top" type="button" aria-label="Zpět na rozcestník" title="Zpět na rozcestník" hidden>↶</button><button class="ek-guide-tool ek-guide-close" type="button" aria-label="Zavřít" title="Zavřít">×</button></div>' +
    '<div class="ek-guide-view" data-view="menu"><div class="ek-guide-heading"><span>Vítejte v</span><img src="' + logo + '" alt="ENERKOM Jablonecko"></div>' +
    '<p class="ek-guide-subtitle"><span>Propojujeme ty, kteří elektřinu vyrábějí,</span><span>s těmi, kteří ji právě potřebují.</span></p>' +
    '<nav class="ek-guide-menu"><button type="button" data-view-open="sharing">Jak funguje sdílení elektřiny</button><button type="button" data-view-open="enerkom">Jak funguje ENERKOM</button><button type="button" data-view-open="contact">Zanechte vzkaz / kontakt</button></nav></div>' +
    '<div class="ek-guide-view" data-view="sharing" hidden><h3>Jak funguje sdílení elektřiny</h3><div class="ek-guide-info"><p>Sdílení propojuje místní fotovoltaické elektrárny s okolními domácnostmi a firmami. Nemusíte měnit dodavatele ani svou stávající sazbu.</p><p>Když elektrárna vyrobí přebytek a vy ve stejnou chvíli elektřinu odebíráte, část vaší spotřeby pokryje sdílená elektřina. Výrobce lépe využije své přetoky a odběratel může ušetřit za silovou složku elektřiny.</p></div></div>' +
    '<div class="ek-guide-view" data-view="enerkom" hidden><h3>Jak funguje ENERKOM</h3><div class="ek-guide-info"><p><strong>ENERKOM Jablonecko, z.s.</strong> propojuje výrobu elektřiny z fotovoltaik s okolními domácnostmi a firmami. Pomáháme s administrativou, nastavením sdílení a jeho průběžnou kontrolou. Výsledky sdílení jsou přehledně dostupné na našem webovém portálu.</p></div></div>' +
    '<div class="ek-guide-view" data-view="contact" hidden><h3>Zanechte vzkaz / kontakt</h3><div class="ek-guide-info"><p>Máte dotaz ke sdílení elektřiny nebo se k nám chcete přidat?</p><p><a class="ek-guide-mail" href="mailto:info@enerkom-jablonecko.org">Napsat na info@enerkom-jablonecko.org</a></p></div></div>' +
    '<div class="ek-guide-view" data-view="chat" hidden><h3>Chatbot ENERKOM</h3><div class="ek-guide-chatlog" aria-live="polite"><p class="ek-guide-chatmsg">Dobrý den! Jsem informační chatbot ENERKOM. Zeptejte se na sdílení, fungování ENERKOMu nebo kontakt.</p></div><form class="ek-guide-chatform"><input type="text" aria-label="Vaše otázka" placeholder="Napište svůj dotaz…" required><button type="submit">Odeslat</button></form></div>' +
    '' +
    '</div></section></div>';
  document.body.appendChild(root);
  const backdrop = root.querySelector('.ek-guide-backdrop');
  const fab = root.querySelector('.ek-guide-fab');
  const close = root.querySelector('.ek-guide-close');
  const chatOpen = root.querySelector('.ek-guide-chat-open');
  const back = root.querySelector('.ek-guide-back-top');
  const checkbox = root.querySelector('.ek-guide-suppress');
  const views = [...root.querySelectorAll('.ek-guide-view')];
  let storedChoice = null;
  try { storedChoice = localStorage.getItem(key); } catch (_) {}
  checkbox.checked = storedChoice === null ? true : storedChoice === '1';
  function saveChoice() {
    try { localStorage.setItem(key, checkbox.checked ? '1' : '0'); } catch (_) {}
  }
  function showView(name) {
    views.forEach(v => v.hidden = v.dataset.view !== name);
    back.hidden = name === 'menu';
  }
  function open() { showView('menu'); backdrop.hidden = false; }
  function dismiss() { saveChoice(); backdrop.hidden = true; }
  checkbox.addEventListener('change', saveChoice);
  fab.addEventListener('click', open);
  close.addEventListener('click', dismiss);
  chatOpen.addEventListener('click', () => showView('chat'));
  back.addEventListener('click', () => showView('menu'));
  backdrop.addEventListener('click', e => { if (e.target === backdrop) dismiss(); });
  root.querySelectorAll('[data-view-open]').forEach(b => b.addEventListener('click', () => showView(b.dataset.viewOpen)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !backdrop.hidden) dismiss(); });
  root.querySelector('.ek-guide-chatform').addEventListener('submit', e => {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.querySelector('input');
    const question = input.value.trim();
    if (!question) return;
    const log = root.querySelector('.ek-guide-chatlog');
    const user = document.createElement('p'); user.className = 'ek-guide-chatmsg user'; user.textContent = question; log.appendChild(user);
    const q = question.toLocaleLowerCase('cs');
    let answer = 'K této otázce nemám v informační nápovědě dost podkladů. Napište nám prosím na info@enerkom-jablonecko.org a rádi vám odpovíme.';
    if (/co je|jak funguje.*sd[ií]len|sd[ií]len[ií].*(elektř|energ)/.test(q)) answer = 'Sdílení umožňuje využít elektřinu vyrobenou například místní fotovoltaikou v jiném odběrném místě ve stejnou dobu. Podrobnosti najdete v části „Jak funguje sdílení elektřiny“.';
    else if (/enerkom|komunit|organiz|administrativ/.test(q)) answer = 'ENERKOM Jablonecko propojuje výrobce a odběratele, pomáhá s administrativou a nastavením sdílení a průběžně kontroluje jeho výsledky.';
    else if (/kontakt|email|e-mail|telefon|přidat|pripojit|připojit/.test(q)) answer = 'Kontaktujte nás na info@enerkom-jablonecko.org.';
    else if (/dodavatel|sazb|smlouv/.test(q)) answer = 'Kvůli samotnému sdílení nemusíte měnit svého dodavatele elektřiny ani stávající sazbu.';
    const bot = document.createElement('p'); bot.className = 'ek-guide-chatmsg'; bot.textContent = answer; log.appendChild(bot);
    log.scrollTop = log.scrollHeight; input.value = '';
  });
  if (storedChoice !== '1') open();
})();