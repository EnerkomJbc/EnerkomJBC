(() => {
  if (window.__enerkomGuideLoaded) return;
  window.__enerkomGuideLoaded = true;
  const script = document.currentScript;
  const asset = name => new URL('assets/' + name, script.src).href;
  const logo = new URL('assets/logo-enerkom.png', script.src).href;
  const key = 'enerkom-guide-suppress-auto';
  const style = document.createElement('style');
  style.textContent = [
    '.ek-guide-fab{position:fixed;left:18px;bottom:18px;z-index:9990;display:flex;align-items:center;gap:9px;padding:8px 15px 8px 8px;border:1px solid #78977b;border-radius:999px;background:#fff;color:#26372a;box-shadow:0 4px 16px #17251b26;font:600 14px/1.2 Arial,sans-serif;cursor:pointer}',
    '.ek-guide-fab img{width:34px;height:34px;object-fit:contain;border-radius:50%;background:#eef4ef}',
    '.ek-guide-backdrop{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;background:#17231db3}',
    '.ek-guide-backdrop[hidden]{display:none}',
    '.ek-guide-dialog{position:relative;display:grid;grid-template-columns:175px minmax(0,1fr);width:min(650px,100%);max-height:min(760px,92vh);overflow:auto;border-radius:16px;background:#fff;box-shadow:0 18px 55px #0005;color:#253229;font-family:Arial,sans-serif}',
    '.ek-guide-mascot{display:flex;align-items:center;justify-content:center;padding:16px;background:#e8f0e8}.ek-guide-mascot img{display:block;width:100%;max-width:160px;height:auto;object-fit:contain}',
    '.ek-guide-content{position:relative;padding:38px 24px 20px;min-width:0}.ek-guide-close{position:absolute;top:10px;right:12px;width:32px;height:32px;border:1px solid #d5dfd6;border-radius:50%;background:#fff;color:#435447;font-size:18px;cursor:pointer}',
    '.ek-guide-heading{display:flex;align-items:center;justify-content:center;gap:10px;margin:0 0 8px}.ek-guide-heading span{font-size:20px;font-weight:700}.ek-guide-heading img{width:auto;height:38px;max-width:145px;object-fit:contain}',
    '.ek-guide-subtitle{margin:0 auto 16px;text-align:center;color:#59685d;font-size:13px;line-height:1.45}.ek-guide-menu{display:grid;gap:9px}',
    '.ek-guide-menu button,.ek-guide-back{width:100%;padding:12px 13px;border:1px solid #8eaa91;border-radius:9px;background:#eef5ee;color:#294a30;font-size:15px;font-weight:700;text-align:center;cursor:pointer}',
    '.ek-guide-menu button:hover,.ek-guide-back:hover{background:#e1eee2}.ek-guide-view[hidden]{display:none}.ek-guide-view h3{margin:0 42px 12px 0;color:#294a30;font-size:17px;line-height:1.35}',
    '.ek-guide-info{padding:14px 15px;border:1px solid #d7e2d8;border-left:4px solid #78977b;border-radius:9px;background:#f4f8f4;font-size:14px;line-height:1.58}.ek-guide-info p+p{margin-top:9px}',
    '.ek-guide-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding-top:12px;border-top:1px solid #e2e8e2;font-size:12px;color:#5d6a60}.ek-guide-footer label{display:flex;align-items:center;gap:7px;cursor:pointer}.ek-guide-footer input{width:16px;height:16px;accent-color:#527b57}',
    '.ek-guide-chatlog{height:210px;overflow:auto;padding:10px;border:1px solid #d7e2d8;border-radius:9px;background:#f8faf8;font-size:13px;line-height:1.45}.ek-guide-chatmsg{margin:0 0 9px;padding:8px 10px;border-radius:8px;background:#e8f0e8}.ek-guide-chatmsg.user{margin-left:18%;background:#eaf0f8}',
    '.ek-guide-chatform{display:flex;gap:7px;margin-top:9px}.ek-guide-chatform input{flex:1;min-width:0;padding:10px;border:1px solid #cbd8cc;border-radius:7px;font:14px Arial,sans-serif}.ek-guide-chatform button{padding:9px 13px;border:0;border-radius:7px;background:#527b57;color:#fff;font-weight:700;cursor:pointer}',
    '.ek-guide-mail{color:#315d37;font-weight:700}',
    '@media(max-width:560px){.ek-guide-dialog{grid-template-columns:1fr;max-width:390px}.ek-guide-mascot{padding:8px}.ek-guide-mascot img{width:92px;max-height:105px}.ek-guide-content{padding:34px 16px 15px}.ek-guide-heading span{font-size:18px}.ek-guide-footer{align-items:flex-start;flex-direction:column}}'
  ].join('');
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.innerHTML =
    '<button class="ek-guide-fab" type="button" aria-label="Otevřít rozcestník"><img src="' + asset('plugboy.png') + '" alt=""><span>Rozcestník</span></button>' +
    '<div class="ek-guide-backdrop" hidden><section class="ek-guide-dialog" role="dialog" aria-modal="true" aria-label="Rozcestník ENERKOM">' +
    '<div class="ek-guide-mascot"><img src="' + asset('plugboy.png') + '" alt="Průvodce ENERKOM"></div><div class="ek-guide-content">' +
    '<button class="ek-guide-close" type="button" aria-label="Zavřít">×</button>' +
    '<div class="ek-guide-view" data-view="menu"><div class="ek-guide-heading"><span>Vítejte v</span><img src="' + logo + '" alt="ENERKOM Jablonecko"></div>' +
    '<p class="ek-guide-subtitle">Propojujeme ty, kteří elektřinu vyrábějí, s těmi, kteří ji právě potřebují.</p>' +
    '<nav class="ek-guide-menu"><button type="button" data-view-open="sharing">Co je sdílení elektřiny</button><button type="button" data-view-open="enerkom">Jak funguje ENERKOM</button><button type="button" data-view-open="contact">Kontakt na nás</button><button type="button" data-view-open="chat">Zeptat se chatbota</button></nav></div>' +
    '<div class="ek-guide-view" data-view="sharing" hidden><h3>Co je sdílení elektřiny?</h3><div class="ek-guide-info"><p>Sdílení propojuje místní fotovoltaické elektrárny s okolními domácnostmi a firmami. Nemusíte měnit dodavatele ani svou stávající sazbu.</p><p>Když elektrárna vyrobí přebytek a vy ve stejnou chvíli elektřinu odebíráte, část vaší spotřeby pokryje sdílená elektřina. Výrobce lépe využije své přetoky a odběratel může ušetřit za silovou složku elektřiny.</p></div></div>' +
    '<div class="ek-guide-view" data-view="enerkom" hidden><h3>Jak funguje ENERKOM Jablonecko?</h3><div class="ek-guide-info"><p><strong>ENERKOM Jablonecko, z.s.</strong> propojuje výrobu elektřiny z fotovoltaik s okolními domácnostmi a firmami. Pomáháme s administrativou, nastavením sdílení a jeho průběžnou kontrolou. Výsledky sdílení jsou přehledně dostupné na našem webovém portálu.</p></div></div>' +
    '<div class="ek-guide-view" data-view="contact" hidden><h3>Kontakt na nás</h3><div class="ek-guide-info"><p>Máte dotaz ke sdílení elektřiny nebo se k nám chcete přidat?</p><p><a class="ek-guide-mail" href="mailto:info@enerkom-jablonecko.org">info@enerkom-jablonecko.org</a></p></div></div>' +
    '<div class="ek-guide-view" data-view="chat" hidden><h3>Chatbot ENERKOM</h3><div class="ek-guide-chatlog" aria-live="polite"><p class="ek-guide-chatmsg">Dobrý den! Jsem informační chatbot ENERKOM. Zeptejte se na sdílení, fungování ENERKOMu nebo kontakt.</p></div><form class="ek-guide-chatform"><input type="text" aria-label="Vaše otázka" placeholder="Napište svůj dotaz…" required><button type="submit">Odeslat</button></form></div>' +
    '<div class="ek-guide-footer"><button class="ek-guide-back" type="button" hidden>← Zpět na rozcestník</button><label><input class="ek-guide-suppress" type="checkbox"> Příště nezobrazovat</label></div>' +
    '</div></section></div>';
  document.body.appendChild(root);
  const backdrop = root.querySelector('.ek-guide-backdrop');
  const fab = root.querySelector('.ek-guide-fab');
  const close = root.querySelector('.ek-guide-close');
  const back = root.querySelector('.ek-guide-back');
  const checkbox = root.querySelector('.ek-guide-suppress');
  const views = [...root.querySelectorAll('.ek-guide-view')];
  let optedOut = false;
  try { optedOut = localStorage.getItem(key) === '1'; } catch (_) {}
  checkbox.checked = optedOut;
  function showView(name) {
    views.forEach(v => v.hidden = v.dataset.view !== name);
    back.hidden = name === 'menu';
  }
  function open() { showView('menu'); backdrop.hidden = false; }
  function dismiss() { backdrop.hidden = true; }
  checkbox.addEventListener('change', () => {
    try { if (checkbox.checked) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch (_) {}
  });
  fab.addEventListener('click', open);
  close.addEventListener('click', dismiss);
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
    if (/co je|jak funguje.*sd[ií]len|sd[ií]len[ií].*(elektř|energ)/.test(q)) answer = 'Sdílení umožňuje využít elektřinu vyrobenou například místní fotovoltaikou v jiném odběrném místě ve stejnou dobu. Podrobnosti najdete v části „Co je sdílení elektřiny“.';
    else if (/enerkom|komunit|organiz|administrativ/.test(q)) answer = 'ENERKOM Jablonecko propojuje výrobce a odběratele, pomáhá s administrativou a nastavením sdílení a průběžně kontroluje jeho výsledky.';
    else if (/kontakt|email|e-mail|telefon|přidat|pripojit|připojit/.test(q)) answer = 'Kontaktujte nás na info@enerkom-jablonecko.org.';
    else if (/dodavatel|sazb|smlouv/.test(q)) answer = 'Kvůli samotnému sdílení nemusíte měnit svého dodavatele elektřiny ani stávající sazbu.';
    const bot = document.createElement('p'); bot.className = 'ek-guide-chatmsg'; bot.textContent = answer; log.appendChild(bot);
    log.scrollTop = log.scrollHeight; input.value = '';
  });
  if (!optedOut) open();
})();