/* Runs only in the simulator and emulator checks (SHI_SELFTEST=1). Prints "SELFTEST {...}" lines, and "SHOT name" when a page is
   ready for its screenshot. tools: .github/workflows/ios.yml and android.yml read both from the app's console. On Android
   it also prints "ADB back", "ADB link" and "ADB tap x y scale": android.sh then presses Back, opens the sign-in return
   address, or taps the page there; and "ADB widget-add", "ADB home name", "ADB home-record name seconds", "ADB widget-scratch" and "ADB widget-tap" (with a widget's name,
   for one that is not Word of the day) for the home-screen widgets. */
(async () => {
  const wait = ms => new Promise(ok => setTimeout(ok, ms)), res = {}, AND = window.SHI_NATIVE?.os === 'android';
  // the test build sells anyway (build.gradle), so it sells Plus
  const within = (p, ms, why) => Promise.race([p, wait(ms).then(() => { throw new Error(why); })]);
  const check = async (k, f) => { try { res[k] = await f(); } catch (e) { res[k] = 'FAILED ' + (e?.message || e); } console.log('SELFTEST ' + JSON.stringify({ [k]: res[k] })); };
  const shot = async (name, go) => { try { await go?.(); } catch (e) { console.log('SELFTEST ' + JSON.stringify({ ['page ' + name]: 'FAILED ' + (e?.message || e) })); } await wait(3500); console.log('SHOT ' + name); await wait(AND ? 6000 : 25000); };   // a screenshot can take 15 seconds on GitHub's Macs
  const must = (ok, why) => { if (!ok) throw new Error(why); return true; };
  addEventListener('error', e => console.log('SELFTEST ' + JSON.stringify({ error: 'FAILED ' + e.message + ' line ' + e.lineno })));
  addEventListener('unhandledrejection', e => console.log('SELFTEST ' + JSON.stringify({ promise: 'FAILED ' + (e.reason?.message || e.reason) })));
  if (AND) { const me = Math.random().toString(36).slice(2, 8); setInterval(() => console.log('ALIVE ' + me), 2000); }   // android.sh counts the pages that are alive
  await wait(2500);

  await check('native', () => must(NAT && isInstalled(), 'no native part'));
  await check('signInPlugin', () => must(Capacitor.isPluginAvailable('SignIn'), 'not registered'));
  await check('systemPlugin', () => must(Capacitor.isPluginAvailable('System'), 'not registered'));
  if (AND) await check('sells', () => must(!!NAT.buy, 'Plus is not sold in this copy'));
  if (NAT.products) await check('store', async () => {   // StoreKit answers; only once Plus is sold on iPhone (native.js, PLUS)
    if (AND) {   // the emulator has no Google Play: it must say so, not hang and not answer "owns nothing"
      const r = await within(NAT.owned().then(() => 'answered', e => 'refused ' + e.code), 40000, 'no answer');
      return must(r.startsWith('refused'), r) && r;
    }
    const list = await within(NAT.products(PLUS_IDS), 40000, 'no answer').catch(() => within(NAT.products(PLUS_IDS), 40000, 'no answer twice')),   // the simulator's store is slow to wake on GitHub's Macs
      ids = await within(NAT.owned(), 40000, 'no answer');
    return must(Array.isArray(list) && Array.isArray(ids), 'not lists') && { products: list.map(p => `${p.id} ${p.price} trial ${p.trial}`), owned: ids };
  });
  await check('safeContext', () => must(isSecureContext && crypto.subtle, 'no crypto: Google sign-in would be weaker'));
  await check('fonts', async () => { for (const f of ['500 20px Satoshi', '600 20px Chillax', '800 20px "Baloo 2"', '400 20px "Noto Sans JP"'])
      must((await document.fonts.load(f, f.includes('Noto') ? '食' : 'a')).length, f + ' missing'); return true; });
  // ShiKanji's own stroke files (strokes/<code>.json, from animCJK), inside the app
  await check('strokes', async () => { const n = (await (await fetch('strokes/' + '食'.codePointAt(0).toString(16) + '.json')).json()).strokes.length; return must(n === 9, 'got ' + n); });
  await check('strokesRare', async () => { const n = (await (await fetch('strokes/' + '鬱'.codePointAt(0).toString(16) + '.json')).json()).strokes.length; return must(n === 29, 'got ' + n); });
  await check('dictionary', async () => must((await (await fetch('dict/ja-en.tsv')).text()).length > 1e6, 'too short'));
  await check('accountsLibrary', async () => must(typeof (await import('./vendor/supabase.js')).createClient === 'function', 'no createClient'));
  await check('accountsReachable', async () => must((await fetch(SB_URL + '/auth/v1/settings', { headers: { apikey: SB_KEY } })).ok, 'no answer'));
  await check('handwritingReader', async () => { const s = 200, c = await recognize([[20, 60, 100, 140, 180].map((x, i) => ({ x, y: 100, t: i * 40 }))], s); return must(c?.some?.(x => /[一ー－]/.test(x)) || /[一ー－]/.test(String(c)), JSON.stringify(c)); });
  await check('vibrate', () => must(typeof navigator.vibrate === 'function' && (AND || Capacitor.isPluginAvailable('Haptics')), 'no'));   // only a button tap buzzes, so the test can't ask for one
  if (AND) await check('voice', async () => {   // native.js's stand-in for speechSynthesis; whether the emulator has a Chinese voice is only reported
    must(Capacitor.isPluginAvailable('Speech') && 'speechSynthesis' in window && window.SpeechSynthesisUtterance, 'no voice part');
    for (let i = 0; i < 16 && !speechSynthesis.getVoices().length; i++) await wait(500);
    const langs = speechSynthesis.getVoices().map(v => v.lang), u = new SpeechSynthesisUtterance('hello'); u.lang = 'en-US';
    const said = await new Promise(ok => { u.onstart = () => ok('started'); u.onerror = e => ok('error ' + e.error); speechSynthesis.speak(u); setTimeout(() => ok('silent'), 6000); });
    speechSynthesis.cancel();
    return { languages: langs.length, japanese: langs.filter(l => /^ja/i.test(l)), english: said };
  });
  await check('info', () => ({ voices: speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang)).map(v => v.lang + ' ' + v.name), share: !!navigator.share, canShare: !!navigator.canShare?.({ text: 'a' }), browser: (navigator.userAgent.match(/(?:Chrome|Version)\/[\d.]+/) || [''])[0], screen: `${innerWidth}x${innerHeight} @${devicePixelRatio}`, top: getComputedStyle(document.documentElement).getPropertyValue('--sat') || '' }));
  await check('loadedFromInternet', () => [...new Set(performance.getEntriesByType('resource').map(e => new URL(e.name)).filter(u => u.protocol.startsWith('http')).map(u => u.host))]);

  await shot('1-first-run');
  // the welcome pages' widget page: Android's button asks the home screen to add the widget; an iPhone app can't, so its
  // button says how to add one. The streak widget is drawn as a square on both
  await shot('1b-widget-page', async () => { obGo('widget'); await wait(5500); await check('widgetPage', async () => { const q = s => document.querySelector(s);
    for (let i = 0; i < 80 && !q('#wgSs img')?.naturalWidth; i++) await wait(500);   // drawn with the app's fonts: a slow simulator needs a while, and the page may be drawn again meanwhile
    const b = q('#ob .ob-dock .btn-seal'), s = q('#wgSs'), im = s?.querySelector('img');
    return must(OB_STEPS[S.ob.i] === 'widget' && b?.dataset.ob === (AND ? 'widget-add' : 'widget-how') && im?.naturalWidth > 0 && im.naturalWidth === im.naturalHeight,
      'the widget page is wrong: button ' + b?.dataset.ob + ', streak picture ' + im?.naturalWidth + 'x' + im?.naturalHeight); }); });
  // 3.45.254: three pages with a free week to give (the offer, the reminder, the plans); the plans alone without one
  if (NAT.buy && !AND) await shot('2-plus', async () => { obGo('pay'); await wait(900); await check('plusPage', () => must(OB_STEPS[S.ob.i] === 'pay' && document.querySelector('#ob [data-ob="restore"]') && (document.querySelectorAll('.pf-chip').length === 3 && document.querySelector('#ob [data-ob="pf-next"]') || document.querySelectorAll('.pf-tiles [data-plan]').length === 2), 'the offer (word cards, Try, Restore) or the plans are missing')); });
  if (NAT.buy && !AND && document.querySelector('.pf-chip')) {
    await shot('2a-plus-reminder', async () => { document.querySelector('#ob [data-ob="pf-next"]').click(); await wait(1500); await check('plusReminder', () => { const im = document.querySelector('.pf-note img'); return must(im && im.complete && im.naturalWidth > 0 && /2 days/.test(document.querySelector('.pf-note').textContent), 'the notification or its app icon is missing'); }); });
    await shot('2a-plus-plans', async () => { document.querySelector('#ob [data-ob="pf-next"]').click(); await wait(1500); });
  }
  if (NAT.buy && !AND) await check('plusPlans', () => must(document.querySelectorAll('.pf-tiles [data-plan]').length === 2 && document.querySelector('#ob .pf-cta[data-ob="buy"]') && document.querySelector('#ob [data-ob="restore"]') && document.querySelector('#ob .pf-fine .on [data-pw="terms"]') && document.querySelector('#ob .pf-fine .on [data-pw="privacy"]'), 'plans, the buy button, Restore, Terms or Privacy missing'));
  if (NAT.buy && !AND) for (const pp of [0, 2]) { S.ob.pp = pp; obShow(); await wait(500); await check('hardPaywall' + pp, () => must(!document.querySelector('#ob .ob-link[data-ob="done"],#ob [data-ob="quit"],#ob [data-act="mo-close"]'), 'there is a way past the Plus page')); }
  await shot('2-sign-in-page', async () => { obGo('save'); await wait(900); await check('signInPage', () => must(OB_STEPS[S.ob.i] === 'save', 'the welcome pages do not end on the sign-in page')); });
  await check('accountNeeded', () => must(S.ob?.gate && !document.querySelector('[data-ob="nosave"]') && [...$('#frame').children].some(e => e.inert), 'the sign-in page can be skipped'));
  await check('gateLinks', () => must(document.querySelectorAll('#ob .ob-legal button').length === 3, 'Support, Privacy or Report is missing'));
  // the app needs an account (3.45.152): look as if signed in, without making one
  await shot('3-home', async () => {
    Object.defineProperty(CLOUD, 'user', { get: () => ({ id: 'test', email: 'test@example.com', name: 'Test' }), configurable: true });
    acctGate(); await wait(800);
    if (NAT.buy) {   // signed up without Plus: the paywall covers the app; with Plus (pretended here) it goes
      plusGate(); await wait(800);
      await check('plusWall', () => must(S.ob?.wall && OB_STEPS[S.ob.i] === 'pay' && !document.querySelector('#ob .ob-link[data-ob="done"]'), 'no paywall over the app without Plus'));
      plusSet([PLUS_ID.year]); await wait(800);
    }
    await check('gateGone', () => must(!document.querySelector('#ob') && !document.querySelector('#app').inert, 'still there'));
  });
  // the phone's own question about notifications waits for the short tour, then comes by itself; Back closes it
  await check('askedAfterTour', async () => {
    for (let i = 0; i < 20 && !document.querySelector('#tour'); i++) await wait(500);
    must(document.querySelector('#tour'), 'no tour'); await wait(2500); must(!NAT.rem.asked, 'asked during the tour');
    for (let i = 0; i < 6 && document.querySelector('#tour'); i++) { document.querySelector('#tour .tour-skip, #tour .tour-next').click(); await wait(1200); }   // Skip, or the last card's Start learning
    await wait(2000); return must(NAT.rem.asked, 'never asked after the tour');
  });
  await shot('3b-after-tour');   // Apple's or Android's own pop-up, over the home page with the tour gone
  if (AND) { console.log('ADB back'); await wait(3000); }
  await shot('4-menu', async () => { settingsSheet(); await wait(600); await check('menu', () => must(!document.querySelector('#sDev,#sLog,#sUpd,#sInst') && !!document.getElementById('sRest') === !!NAT.restore && ['sHelp', 'sRep', 'sPriv', 'sDel'].every(id => document.getElementById(id)), 'wrong rows')); });
  await shot('4f-language', async () => { closeSheet(); await wait(700); langSheet(); await wait(600);   // Menu > Language: six to pick, and every language's words are inside the app
    await check('language', async () => {
      must(document.querySelectorAll('[data-lang]').length === 6 && document.querySelector('[data-lang][aria-checked="true"]')?.dataset.lang === SHI_LANG.now, 'wrong list');
      for (const [c] of SHI_LANG.list.slice(1)) { const r = await fetch(`lang/${c}.json`); must(r.ok && (await r.json()).Language, c + ' is not in the app'); }
      return SHI_LANG.now; }); });
  await shot('4b-delete', async () => { closeSheet(); await wait(700); deleteSheet(); });
  await shot('4c-report', async () => { closeSheet(); await wait(700); reportSheet(); });
  await shot('4d-story', async () => { closeSheet(); await wait(700); nav('#/read'); await wait(1500); document.querySelector('[data-act="read-start"]')?.click(); });
  await shot('4e-write', async () => { nav('#/'); await wait(800); nav(`#/deck/${db.decks[0].id}/write`); });
  await check('fitsWidth', () => must(document.documentElement.scrollWidth <= innerWidth, `${document.documentElement.scrollWidth} > ${innerWidth}`));
  nav('#/'); await wait(1000);
  await shot('5-sign-in', async () => { window.acctGate = () => {}; Object.defineProperty(CLOUD, 'user', { get: () => null, configurable: true }); acctSheet(); await wait(600); await check('appleButton', () => must(!!document.querySelector('#acA') === !!NAT.apple && document.querySelector('#acG'), 'the Apple button is wrong (native.js, APPLE), or no Google button')); });
  if (AND) {
    // 2026-12-24: a button's buzz must come with the phone on silent, and not with the app's Vibration switch off
    await check('silentBuzz', async () => {
      const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'buzz test';
      b.style.cssText = 'position:fixed;left:20%;top:40%;width:60%;height:20%;z-index:99999';
      document.body.append(b);
      const tap = () => new Promise((ok, no) => {
        b.addEventListener('click', () => setTimeout(ok, 1500), { once: true });
        const r = b.getBoundingClientRect(); console.log(`ADB tap ${Math.round(r.x + r.width / 2)} ${Math.round(r.y + r.height / 2)} ${devicePixelRatio}`);
        setTimeout(() => no(new Error('the tap never came')), 20000);
      });
      try {
        console.log('ADB silent'); await wait(5000);
        console.log('ADB buzz-count before'); await wait(4000);
        await tap(); console.log('ADB buzz-count tapped'); await wait(4000);
        db.prefs.noBuzz = true; await tap(); console.log('ADB buzz-count switched-off'); await wait(4000);
        db.prefs.noBuzz = false;
        Navigator.prototype.vibrate.call(navigator, 300); await wait(1500);   // the web view's own buzz, for comparison
        console.log('ADB buzz-count web-view'); await wait(4000);
      } finally { db.prefs.noBuzz = false; b.remove(); console.log('ADB loud'); }
      return true;   // android.sh judges the counts (buzzOnSilent)
    });
    // typing: the keyboard must push the page up, not cover the field
    await shot('5b-keyboard', async () => {
      const tall = visualViewport.height, em = document.querySelector('#acEm');
      document.querySelector('#acMail').click(); await wait(900); em.blur(); await wait(600);
      const r = em.getBoundingClientRect(); console.log(`ADB tap ${Math.round(r.x + r.width / 2)} ${Math.round(r.y + r.height / 2)} ${devicePixelRatio}`);
      for (let i = 0; i < 30 && visualViewport.height > tall - 150; i++) await wait(500);   // the tap arrives a few seconds late
      await wait(1500);
      await check('keyboard', () => { const b = em.getBoundingClientRect().bottom, v = visualViewport.height; return must(document.activeElement === em && v < tall - 150 && b <= v, `page ${tall} -> ${v}, field ends at ${Math.round(b)}`); });
    });
    await shot('6-reminder', async () => { document.activeElement?.blur(); closeSheet(); await wait(1200); remindSheet(); });
    await shot('8-notification-question', () => { remindSet(true, 19); });   // the phone's own question comes up
    console.log('ADB back'); await wait(2500); closeSheet(); await wait(700);   // "don't allow" by Back
    // notifications allowed: planning a note must stay in the app, never open the phone's "Alarms and reminders" settings
    if (AND) await check('noAlarmSettings', async () => {
      console.log('ADB allow-notes'); await wait(5000);
      let left = false; const away = () => { if (document.hidden) left = true; };
      document.addEventListener('visibilitychange', away);
      try {
        NAT.setRem(true, 19);
        const n = await within(NAT.planReminders([{ id: 77, at: Date.now() + 36e5, title: 'Test', body: 'Test', go: 'home', kind: 'nudge' }]), 20000, 'no answer');
        await wait(3000);
        return must(n === 1 && !left, `planned ${n}, left the app: ${left}`);
      } finally { document.removeEventListener('visibilitychange', away); await NAT.planReminders(); NAT.setRem(false, 19); }
    });
    await check('backButton', async () => { nav('#/read'); await wait(1200); console.log('ADB back'); await wait(3000); return must(location.hash === '#/', 'still on ' + location.hash); });
    const page = 'https://ilkegits.github.io/shikanji/credits.html';   // stands in for Google's sign-in page
    await check('signInReturn', async () => { const p = NAT.web(page); await wait(6000); console.log('ADB link'); const u = await within(p, 20000, 'no answer'); return must(/^com\.shikanji\.app:\/\/auth\?code=selftest/.test(u || ''), String(u)); });
    await wait(2500);
    await check('signInClosed', async () => { const p = NAT.web(page); await wait(6000); console.log('ADB back'); return must(await within(p, 20000, 'no answer') === null, 'not null'); });
    await wait(2500);
    // the home-screen widget: gold foil with a shine while today's word is under it (the app hands over today's and the
    // days ahead); a tap on the gold opens the scratch card right over the widget, and rubbing it uncovers the word,
    // which the app then has uncovered too; a tap on the word opens it in the app
    const word = { day: dayKey(Date.now()), h: '水', p: 'みず・スイ', e: 'water', lv: 1, py: 'みず・スイ', en: ['water'] };
    const ahead = { day: dayKey(dayStart(Date.now(), 1)), h: '火', p: 'ひ・カ', e: 'fire', lv: 1, py: 'ひ・カ', en: ['fire'] };
    await check('widget', async () => {
      must(Capacitor.isPluginAvailable('Widget') && NAT.widget && NAT.pinWidget, 'no widget part');
      nav('#/read'); await wait(1200);   // away from Decks, which would hand over the app's own word of the day
      const before = await NAT.widget([{ ...word, rev: false }]);
      must(await NAT.pinWidget(), 'this home screen cannot add a widget');
      await wait(4000); console.log('ADB widget-add'); await wait(9000);
      const n = await NAT.widget([{ ...word, rev: false }, { ...ahead }]);
      must(n === before + 1, `${before} widgets before, ${n} after adding one`);
      console.log('ADB home widget-1-gold'); await wait(12000);
      console.log('ADB home-record widget-shine 8'); await wait(22000);
      return true;
    });
    await check('widgetScratch', async () => {
      console.log('ADB widget-scratch');   // android.sh: the home screen, a tap on the gold, then rubbing until the phone says it is off
      for (let i = 0; i < 150 && NAT.widgetSeen?.h !== word.h; i++) await wait(500);
      must(NAT.widgetSeen?.h === word.h && NAT.widgetSeen.day === word.day, 'the phone did not say it was scratched off: ' + JSON.stringify(NAT.widgetSeen));
      // since 3.45.217 a brand-new learner's Decks shows only the Start card, no Word of the day: a little XP on a day long
      // ago makes this one a learner past the start, without touching the streak the checks below count
      db.days['2020-0-1'] = { decks: {}, xp: 5 }; save();
      nav('#/'); await wait(1500);
      const H = db.hotd;
      must(H?.h === word.h && H.rev && H.day === word.day, 'today’s word in the app: ' + JSON.stringify(H && { h: H.h, rev: H.rev }));
      must(document.querySelector('#hotd.rev'), 'Decks still shows the gold');
      return true;
    });
    await shot('widget-2b-decks-after-scratch');
    await check('widgetTap', async () => {
      Object.defineProperty(CLOUD, 'user', { get: () => ({ id: 'test', email: 'test@example.com', name: 'Test' }), configurable: true });
      nav('#/read'); await wait(1200);
      console.log('ADB widget-tap Kanji of the day');
      for (let i = 0; i < 50 && !document.querySelector('.hdx'); i++) await wait(500);
      return must(document.querySelector('.hdx') && location.hash === '#/', 'today’s word did not open, on ' + location.hash);
    });
    await shot('widget-3-tapped');
    hdxClose(true); await wait(700);
    // the streak widgets: the app hands over a week of pictures and the phone shows today's; a tap opens the Streak page
    const t = dayStart(), week = () => [0, 1, 2, 3, 4, 5, 6].map(add => streakLook(streakAhead(add)));
    await check('streakWidget', async () => {
      must(NAT.streakWidget, 'no streak widget part');
      for (const which of ['streakSmall', 'streakWide']) { must(await NAT.pinWidget(which), 'this home screen cannot add ' + which); await wait(4000); console.log('ADB widget-add'); await wait(9000); }
      console.log('ADB home streak-1-start'); await wait(12000);   // what the app sent by itself (no streak yet), or the empty picture
      db.roundFrom = 1; for (const back of [0, 1, 2]) db.days[dayKey(dayStart(t, -back))] = { decks: {}, round: 1 };   // practised today and the two days before
      let days = week();
      must(days[0].n === 3 && days[0].mode === 'done' && days[1].n === 3 && days[1].mode === 'wait' && days.length === 7, 'the week ahead is wrong: ' + days.map(d => d.n + d.mode));
      const n = await NAT.streakWidget(days);
      must(n === 2, n + ' streak widgets on the home screen, not 2');
      console.log('ADB home streak-2-done'); await wait(12000);
      delete db.days[dayKey(t)]; days = week();   // the same streak on a day not practised yet
      must(days[0].n === 2 && days[0].mode === 'wait', 'not waiting: ' + days[0].n + days[0].mode);
      await NAT.streakWidget(days);
      console.log('ADB home streak-3-wait'); await wait(12000);
      return true;
    });
    await check('streakTap', async () => {
      nav('#/read'); await wait(1200);
      console.log('ADB widget-tap Streak');
      for (let i = 0; i < 50 && location.hash !== '#/streak'; i++) await wait(500);
      return must(location.hash === '#/streak' && document.querySelector('.st-page'), 'the Streak page did not open, on ' + location.hash);
    });
    await shot('streak-4-tapped');
    nav('#/'); await wait(700);
    // left on the phone for android.sh, which puts the clock just before midnight once this test is over and waits for the
    // widgets' own midnight alarm: practised today, so tomorrow the streak must wait; today's word uncovered, so tomorrow it is gold
    await check('streakTomorrow', async () => {
      db.days[dayKey(t)] = { decks: {}, round: 1 }; const days = week(); await NAT.streakWidget(days);
      await NAT.widget([{ ...word, rev: true }, { ...ahead }]);   // tomorrow: gold again, with the shine, and 茶 under it
      return must(days[0].mode === 'done' && days[1].mode === 'wait' && days[1].n === 3, 'the week ahead is wrong: ' + days.map(d => d.n + d.mode));
    });
    await shot('7-web-page', async () => { await check('safari', () => { webPage('privacy.html'); return true; }); });   // last: it covers the app
  } else {
    // the home-screen widgets on iPhone (ios/App/ShiWidgets). The simulator's home screen can't be given a widget by a
    // script, so the widgets' own views draw what the home screen would show, from what the app handed over
    // (WidgetPlugin.render, in test builds only), for today and for tomorrow; simulator.sh checks the system knows them
    closeSheet(); await wait(700);
    Object.defineProperty(CLOUD, 'user', { get: () => ({ id: 'test', email: 'test@example.com', name: 'Test' }), configurable: true });
    const W = Capacitor.Plugins.Widget, tomorrow = dayStart(Date.now(), 1) + 3600e3;
    const word = { day: dayKey(Date.now()), h: '水', p: 'みず・スイ', e: 'water', lv: 1, py: 'みず・スイ', en: ['water'] };
    const ahead = { day: dayKey(dayStart(Date.now(), 1)), h: '火', p: 'ひ・カ', e: 'fire', lv: 1, py: 'ひ・カ', en: ['fire'] };
    const drawn = [], draw = async (label, which, at) => { const r = await W.render({ which, at: at || Date.now() }); drawn.push([label, r.png]); return r; };
    const board = name => shot(name, async () => {   // the pictures drawn so far, side by side, for the screenshot
      document.getElementById('wTest')?.remove();
      const b = document.createElement('div'); b.id = 'wTest';
      b.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#7d8b99;display:flex;flex-wrap:wrap;align-content:flex-start;gap:14px;padding:70px 14px;overflow:auto';
      b.innerHTML = drawn.map(([l, png]) => `<figure style="margin:0;color:#fff;font:600 12px system-ui"><img src="data:image/png;base64,${png}" style="display:block;height:110px">${l}</figure>`).join('');
      document.body.append(b); drawn.length = 0;
    });
    await check('widget', async () => {
      must(Capacitor.isPluginAvailable('Widget') && NAT.widget && NAT.streakWidget && NAT.streakArt && !NAT.pinWidget, 'no widget part, or an Add-widget question that iPhone has not got');
      nav('#/read'); await wait(1200);   // away from Decks, which would hand over the app's own word of the day
      const n = await NAT.widget([{ ...word, rev: false }, { ...ahead }]);
      must(n === 0, n + ' widgets on a new simulator’s home screen');
      const a = await draw('gold, 水 under it', 'word');
      must(a.day === word.day && a.have && !a.open, 'today: ' + JSON.stringify({ day: a.day, have: a.have, open: a.open }));
      return true;
    });
    await check('widgetReveal', async () => {   // a tap on the gold (RevealWord): uncovered on the widget, and the app hears it
      await W.reveal();
      const s = await W.seen(); must(s.h === word.h && s.day === word.day, 'not uncovered: ' + JSON.stringify(s));
      document.dispatchEvent(new Event('visibilitychange')); for (let i = 0; i < 20 && NAT.widgetSeen?.h !== word.h; i++) await wait(250);
      must(NAT.widgetSeen?.h === word.h, 'the app did not hear it: ' + JSON.stringify(NAT.widgetSeen));
      const a = await draw('tapped: 水', 'word'); must(a.open, 'still gold');
      return true;
    });
    await check('widgetTomorrow', async () => {   // after midnight the next day's word is under gold again
      const a = await draw('tomorrow: gold, 火 under it', 'word', tomorrow);
      return must(a.day === ahead.day && a.have && !a.open, 'tomorrow: ' + JSON.stringify({ day: a.day, have: a.have, open: a.open }));
    });
    const t = dayStart(), week = () => [0, 1, 2, 3, 4, 5, 6].map(add => streakLook(streakAhead(add)));
    const daysWas = JSON.stringify(db.days), fromWas = db.roundFrom;
    await check('streakWidget', async () => {
      await wait(1500); await NAT.streakWidget([]);   // the app sent its own week when it opened (streakWidgetSync): none, as after signing out
      let a = await draw('streak, nothing sent', 'streakSmall'); must(!a.own, 'a picture is left after none were sent');
      db.roundFrom = 1; for (const back of [0, 1, 2]) db.days[dayKey(dayStart(t, -back))] = { decks: {}, round: 1 };   // practised today and the two days before
      const days = week();
      must(days[0].n === 3 && days[0].mode === 'done' && days[1].mode === 'wait' && days.length === 7, 'the week ahead is wrong: ' + days.map(d => d.n + d.mode));
      const n = await NAT.streakWidget(days);
      must(n === 0, n + ' streak widgets on a new simulator’s home screen');
      a = await draw('3 days, practised', 'streakSmall'); must(a.own, 'today’s small picture missing');
      a = await draw('3 days, practised', 'streakMedium'); must(a.own, 'today’s medium picture missing');
      a = await draw('tomorrow: waiting', 'streakMedium', tomorrow); must(a.own && a.day === ahead.day, 'tomorrow’s picture missing');
      return true;
    });
    await board('widget-1-drawn');
    document.getElementById('wTest')?.remove();
    await check('widgetTap', async () => {   // what a tap on the word widget does: the app opens on today's word
      nav('#/read'); await wait(1200);
      must((await W.tap({ url: 'shikanji-widget://word' })).heard, 'the app does not know the widget’s link');   // WidgetPlugin.tap: as App.swift hears a tap
      for (let i = 0; i < 50 && !document.querySelector('.hdx'); i++) await wait(500);
      return must(document.querySelector('.hdx') && location.hash === '#/', 'today’s word did not open, on ' + location.hash);
    });
    await shot('widget-2-tapped');
    hdxClose(true); await wait(700);
    await check('streakTap', async () => {
      nav('#/read'); await wait(1200);
      must((await W.tap({ url: 'shikanji-widget://streak' })).heard, 'the app does not know the widget’s link');   // WidgetPlugin.tap: as App.swift hears a tap
      for (let i = 0; i < 50 && location.hash !== '#/streak'; i++) await wait(500);
      return must(location.hash === '#/streak' && document.querySelector('.st-page'), 'the Streak page did not open, on ' + location.hash);
    });
    db.days = JSON.parse(daysWas); db.roundFrom = fromWas;   // the pretended streak goes again, and its "3 day streak!" page with it
    document.querySelector('[data-act="mo-close"]')?.click(); await wait(700);
    nav('#/'); await wait(700);
    window.acctGate = () => {}; Object.defineProperty(CLOUD, 'user', { get: () => null, configurable: true });
    await shot('6-reminder', async () => { closeSheet(); await wait(700); remindSheet(); });
    await shot('7-safari', async () => { closeSheet(); await wait(700); await check('safari', () => { webPage('privacy.html'); return true; }); });   // last but one: it covers the app
    await shot('8-notification-question', () => { remindSet(true, 19); });   // the phone's own question comes up
  }
  console.log('SELFTEST ' + JSON.stringify({ done: true }));
})();
