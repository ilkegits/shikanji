/* Runs only in the simulator check (SHI_SELFTEST=1). Prints "SELFTEST {...}" lines, and "SHOT name" when a page is
   ready for its screenshot. tools: .github/workflows/ios.yml and android.yml read both from the app's console. On Android
   it also prints "ADB back", "ADB link" and "ADB tap x y scale": android.sh then presses Back, opens the sign-in return
   address, or taps the page there; and "ADB widget-add", "ADB home name", "ADB home-record name seconds", "ADB widget-scratch" and "ADB widget-tap" (with a widget's name,
   for one that is not Word of the day) for the home-screen widgets. */
(async () => {
  const wait = ms => new Promise(ok => setTimeout(ok, ms)), res = {}, AND = window.SHI_NATIVE?.os === 'android';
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
  if (!AND) await check('store', async () => {   // StoreKit answers (an empty list until Plus is on sale in App Store Connect)
    const list = await within(NAT.products(PLUS_IDS), 40000, 'no answer'), ids = await within(NAT.owned(), 40000, 'no answer');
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
  await check('vibrate', () => AND ? must(typeof navigator.vibrate === 'function', 'no') : must(navigator.vibrate([10, 20, 10]) === true, 'no'));   // Android's own: it only buzzes after a first tap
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
  await shot('2-sign-in-page', async () => { obGo('save'); await wait(900); await check('signInPage', () => must(OB_STEPS[S.ob.i] === 'save', 'the welcome pages do not end on the sign-in page')); });
  await check('accountNeeded', () => must(S.ob?.gate && !document.querySelector('[data-ob="nosave"]') && [...$('#frame').children].some(e => e.inert), 'the sign-in page can be skipped'));
  await check('gateLinks', () => must(document.querySelectorAll('#ob .ob-legal button').length === 3, 'Support, Privacy or Report is missing'));
  // the app needs an account (3.45.152): look as if signed in, without making one
  await shot('3-home', async () => {
    Object.defineProperty(CLOUD, 'user', { get: () => ({ id: 'test', email: 'test@example.com', name: 'Test' }), configurable: true });
    acctGate(); await wait(800);
    await check('gateGone', () => must(!document.querySelector('#ob') && !document.querySelector('#app').inert, 'still there'));
  });
  await shot('4-menu', async () => { settingsSheet(); await wait(600); await check('menu', () => must(!document.querySelector('#sDev,#sLog,#sUpd,#sInst') && !!document.getElementById('sRest') === !AND && ['sHelp', 'sRep', 'sPriv', 'sDel'].every(id => document.getElementById(id)), 'wrong rows')); });
  await shot('4b-delete', async () => { closeSheet(); await wait(700); deleteSheet(); });
  await shot('4c-report', async () => { closeSheet(); await wait(700); reportSheet(); });
  await shot('4d-story', async () => { closeSheet(); await wait(700); nav('#/read'); await wait(1500); document.querySelector('[data-act="read-start"]')?.click(); });
  await shot('4e-write', async () => { nav('#/'); await wait(800); nav(`#/deck/${db.decks[0].id}/write`); });
  await check('fitsWidth', () => must(document.documentElement.scrollWidth <= innerWidth, `${document.documentElement.scrollWidth} > ${innerWidth}`));
  nav('#/'); await wait(1000);
  await shot('5-sign-in', async () => { window.acctGate = () => {}; Object.defineProperty(CLOUD, 'user', { get: () => null, configurable: true }); acctSheet(); await wait(600); await check('appleButton', () => must(!!document.querySelector('#acA') === !AND && document.querySelector('#acG'), AND ? 'Apple button shows, or no Google button' : 'missing')); });
  if (AND) {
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
    await shot('6-reminder', async () => { closeSheet(); await wait(700); remindSheet(); });
    await shot('7-safari', async () => { closeSheet(); await wait(700); await check('safari', () => { webPage('privacy.html'); return true; }); });   // last but one: it covers the app
    await shot('8-notification-question', () => { remindSet(true, 19); });   // the phone's own question comes up
  }
  console.log('SELFTEST ' + JSON.stringify({ done: true }));
})();
