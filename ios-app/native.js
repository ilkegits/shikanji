/* ShiKanji on iPhone and Android: what the website can't do by itself. Bundled into www/native.js by build.mjs and loaded before
   the app, which sees it as window.SHI_NATIVE (and as nothing at all on the web). Vibration, saving a file,
   sharing and the voice replace browser features under the same names, so the app's own code stays the same everywhere.
   The home-screen widget (Android) is the one thing the app has to know about: NAT.widget and NAT.onWidget. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { widgetAfter, streakArt } from './widget-art.js';

const SignIn = registerPlugin('SignIn'), System = registerPlugin('System');
const ANDROID = Capacitor.getPlatform() === 'android';
const SCHEME = 'com.shikanji.app';
/* iPhone, until they are set up: PLUS: ShiKanji Plus is sold (its two subscriptions exist in App Store Connect); APPLE: Sign in
   with Apple is switched on for app.shikanji.ios in Supabase. While off, the app has no Plus pages, Restore row or Apple button,
   as on Android, and everything in it is open */
const PLUS = true, APPLE = true;   // on since 0.4.78: ShiKanji Plus is set up in App Store Connect (app 6849715044)
// Is Plus sold in this copy? iPhone: PLUS. Android: whenever Google Play installed it (a test copy put on a phone by hand
// can't buy, so it stays open). The answer comes from SystemPlugin.java before the page loads
const SELLS = ANDROID ? !!window.ShiPlay?.sells() : PLUS;
const cancelled = e => { if (e?.code === 'CANCELLED') return null; throw e; };   // closed by the person: not an error

/* ---------- vibration: iPhone web pages have none, so navigator.vibrate plays the phone's own taps. Android's web view
   has one, but like Chrome it says nothing while the phone is on silent, so there the app asks the phone itself
   (SystemPlugin.java). The app's own Vibration switch is what turns buzzes off ---------- */
let buzz = [];
if (ANDROID) navigator.vibrate = pat => {   // the app only ever asks for one pulse, or 0 to stop
  System.buzz({ ms: Math.max(0, ...[].concat(pat).filter((_, i) => !(i % 2))) }).catch(() => {});
  return true;
};
else navigator.vibrate = pat => {
  buzz.forEach(clearTimeout); buzz = [];
  let at = 0;
  [].concat(pat).forEach((ms, i) => {
    if (i % 2 === 0 && ms > 0) {
      const style = ms <= 20 ? ImpactStyle.Light : ms <= 45 ? ImpactStyle.Medium : ImpactStyle.Heavy;
      buzz.push(setTimeout(() => Haptics.impact({ style }).catch(() => {}), at));
    }
    at += ms;
  });
  return true;
};

/* ---------- saving a file: downloads do nothing inside an app, so a download link opens the share pop-up (Save to Files…) ---------- */
const toCache = async (blob, name) => {   // a file in the app's own cache, the only place the share pop-up may read from
  const data = await new Promise((ok, no) => {
    const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  return (await Filesystem.writeFile({ path: name.replace(/[\\/:]/g, '-'), data, directory: Directory.Cache })).uri;
};
const click = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  if (!this.download) return click.call(this);
  (async () => {
    const uri = await toCache(await (await fetch(this.href)).blob(), this.download);
    await Share.share({ files: [uri] });
  })().catch(e => { if (!/cancel/i.test(e?.message || '')) console.error('save file', e); });
};

/* ---------- sharing: Android's web view has no navigator.share (iPhone's has), so the phone's share pop-up stands in for it ---------- */
if (ANDROID && !navigator.share) {
  navigator.canShare = d => !!(d && (d.files?.length || d.text || d.url || d.title));
  navigator.share = async (d = {}) => {
    const files = d.files?.length ? await Promise.all([...d.files].map(f => toCache(f, f.name || 'shikanji'))) : undefined;
    const o = files ? { files } : {}; for (const k of ['title', 'text', 'url']) if (d[k]) o[k] = d[k];
    try { await Share.share(o); }
    catch (e) { if (/cancel/i.test(e?.message || '')) throw new DOMException('Share cancelled', 'AbortError'); throw e; }
  };
}

/* ---------- web pages: any link out of the app opens in the phone's browser as a page over it, with Done (iPhone, Safari) or
   a close button (Android) to come back. Capacitor would leave the app for the browser app. Email links still go to the email app ---------- */
const isWeb = url => /^https?:$/.test(url.protocol) && url.origin !== location.origin;
const openOut = window.open.bind(window);
const safari = url => System.safari({ url }).catch(() => { openOut(url, '_blank'); });
window.open = (to, ...rest) => {
  let url; try { url = new URL(to, location.href); } catch (_) { return openOut(to, ...rest); }
  if (!isWeb(url)) return openOut(to, ...rest);
  safari(url.href); return null;
};
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href]');
  if (!a || a.download || !isWeb(a)) return;
  e.preventDefault(); safari(a.href);
}, true);

/* ---------- the voice: Android's web view has no speechSynthesis (iPhone's has), so this one talks to the phone's voice
   engine (SpeechPlugin.java). It lists one voice for each language the phone can speak: the one chosen in the phone's
   settings. One sentence at a time, the rest wait their turn, as in a browser ---------- */
if (ANDROID && !('speechSynthesis' in window)) {
  const Speech = registerPlugin('Speech'), waiting = [];
  let voices = [], live = null, seq = 0;
  const fire = (u, type, more) => { try { u['on' + type]?.({ type, utterance: u, charIndex: 0, ...more }); } catch (e) { console.error(e); } };
  const next = () => {
    if (live || !waiting.length) return;
    const u = waiting.shift(), id = String(++seq); live = { id, u }; synth.pending = !!waiting.length;
    Speech.speak({ id, text: String(u.text), lang: u.voice?.lang || u.lang || '', rate: u.rate || 1 }).catch(e => {
      if (live?.id !== id) return;
      live = null; synth.speaking = false; fire(u, 'error', { error: e?.code === 'NO_VOICE' ? 'language-unavailable' : 'synthesis-failed' }); next();
    });
  };
  const synth = {
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
    getVoices: () => voices,
    speak(u) { waiting.push(u); next(); },
    cancel() {
      const was = live; waiting.length = 0; live = null; synth.speaking = synth.pending = false;
      if (was) { Speech.cancel().catch(() => {}); fire(was.u, 'error', { error: 'interrupted' }); }
    },
    pause() {}, resume() {},
  };
  Speech.addListener('tts', e => {
    if (!live || e.id !== live.id) return;   // an older sentence that was cut off
    const u = live.u;
    if (e.type === 'start') { synth.speaking = true; fire(u, 'start'); }
    else if (e.type === 'boundary') fire(u, 'boundary', { name: 'word', charIndex: e.charIndex, charLength: e.charLength });
    else { live = null; synth.speaking = false; fire(u, e.type, e.error ? { error: e.error } : {}); next(); }
  });
  window.SpeechSynthesisUtterance = class {
    constructor(text = '') { Object.assign(this, { text, lang: '', voice: null, rate: 1, pitch: 1, volume: 1, onstart: null, onend: null, onerror: null, onboundary: null }); }
  };
  window.speechSynthesis = synth;
  Speech.voices().then(r => {
    voices = [...new Set(r.voices.map(v => v.lang))].sort().map(lang => ({ name: 'Android ' + lang, lang, voiceURI: lang, localService: r.voices.some(v => v.lang === lang && v.local), default: false }));
    try { synth.onvoiceschanged?.(new Event('voiceschanged')); } catch (_) {}
  }).catch(() => {});   // no voice engine: the app falls back to its recordings, as on a phone with no Chinese voice
}

/* ---------- notifications: kept by this phone, no server. The app works out the coming month's notes (index.html, notifPlan:
   the daily nudge, Word of the day, a streak's last call, Sunday's week, the comeback notes) each time it is opened or left,
   and this puts them in the phone's own calendar, so they come on time with the app closed. rem: { on, hour, asked, and
   word / last / week: false when that kind is switched off } ---------- */
const KEY = 'shikanji.natRemind';
let rem = {};
try { rem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) {}
const allowed = async () => (await LocalNotifications.checkPermissions()).display === 'granted';

async function plan(list) {   // list: [{ id, at (ms), title, body, go, kind }]; none: every note is taken back
  const old = (await LocalNotifications.getPending()).notifications;   // all of them, also the old daily reminder's ids 1 to 14
  if (old.length) await LocalNotifications.cancel({ notifications: old.map(n => ({ id: n.id })) });
  if (!rem.on || !await allowed()) return 0;
  const soon = Date.now() + 5000;
  // isExactNotification off (Android 12+): the plugin's default is to-the-minute, and as the app may not have that (see
  // AndroidManifest.xml) it opened the phone's "Alarms and reminders" settings at every plan, again on each way back
  // allowWhileIdle (Android): a phone that has been lying still for hours shows it too. 60 at most: an iPhone keeps 64
  const notifications = (list || []).filter(n => n.at > soon).slice(0, 60).map(n => ({ id: n.id, title: n.title, body: n.body,
    extra: { go: n.go, kind: n.kind }, isExactNotification: false, schedule: { at: new Date(n.at), allowWhileIdle: true } }));
  if (notifications.length) await LocalNotifications.schedule({ notifications });
  return notifications.length;
}
let queue = Promise.resolve();   // one at a time: two plans at once could bring back a note the other one cancelled
// a tap on a note: where it leads ({ go, kind }), heard also for the tap that started the app, before the app was ready
let nTapped = null, nOpen = null;
LocalNotifications.addListener('localNotificationActionPerformed', e => {
  const x = e?.notification?.extra || {}; if (nOpen) nOpen(x); else nTapped = x;
}).catch?.(() => {});

/* ---------- the home-screen widget, Word of the day (Android; WordWidget.java). Gold foil with a shine until the day's word
   is uncovered, in the app or by scratching the widget itself (ScratchActivity.java); then the word as a flashcard: drawn
   here, with the app's fonts, and handed over as a picture (widget-art.js). The app hands over today's word and the next
   six days' (3.45.206), so the gold can be scratched before the app is opened that day; the same news twice is sent once ---------- */
const Widget = registerPlugin('Widget');   // Android: WidgetPlugin.java; iPhone: ios/App/App/WidgetPlugin.swift
let wShown = null, wCount = 0, wTapped = false, wOpen = null;
const wPics = new Map();   // word: its picture, so a new day ahead draws only its own
/* the reading under the word, in Latin letters (2026-12-12, ilkem: "instead of the katakana pls put romaji"): the app's own
   romaji() (index.html), so たべる・ショク shows as taberu · shoku and がっこう as gakkō, spelled as the app spells it everywhere */
const wReading = d => { const k = d.py || (/^[\u3040-\u30FF\s]+$/.test(d.h || '') ? d.h : '');   // a word in kana alone: its romaji (コーヒー koohii)
  return typeof romaji === 'function' && k ? romaji(k, d.h).replace(/\s*[・･]\s*/g, ' · ') : d.py || ''; };
async function widget(days) {   // days: [{ day, rev, h, p, e, lv, py, en: [meanings] }], today first; none when there is no word
  days = (Array.isArray(days) ? days : [days]).filter(d => d?.h && d.day);
  const key = JSON.stringify([document.documentElement.lang, days.map(d => [d.day, d.rev ? 1 : 0, d.h, d.en?.[0]])]);
  if (key === wShown) return wCount;
  wShown = key;
  try {
    const out = [];
    for (const day of days) {
      const d = { ...day, py: wReading(day) };
      const pk = d.h + '|' + d.py + '|' + (d.en || []).join(';');
      if (!wPics.has(pk)) wPics.set(pk, (await widgetAfter(d, 480, ANDROID)).toDataURL('image/png').split(',')[1]);
      out.push({ day: d.day, h: d.h, p: d.p || '', e: d.e || '', lv: d.lv || 0, rev: !!d.rev, png: wPics.get(pk) });
    }
    if (wPics.size > 30) [...wPics.keys()].slice(0, wPics.size - 30).forEach(k => wPics.delete(k));
    if (key !== wShown) return wCount;   // newer news came while the fonts loaded
    wCount = (await Widget.set({ days: out })).widgets;
  } catch (e) { wShown = null; console.error('widget', e); }
  return wCount;   // how many widgets are on the home screen
}
/* today's word scratched off on the home screen ({ day, h, p, e, lv }, or null): read when the app starts and each time it
   comes back to the front; onWidgetSeen hears when it is new */
let wSeen = null, wSeenKey = '', wSeenHook = null;
const readSeen = () => Widget?.seen().then(r => {
  wSeen = r?.h ? r : null; const k = wSeen ? wSeen.day + wSeen.h : '';
  if (k !== wSeenKey) { wSeenKey = k; if (wSeen) try { wSeenHook?.(); } catch (e) { console.error('widget seen', e); } }
}).catch(() => {});
const seenFirst = readSeen() || Promise.resolve();
document.addEventListener('visibilitychange', () => { if (!document.hidden) readSeen(); });
// a tap on a widget: 'word' or 'streak'. Heard once the scratched word is known, so the app opens on it uncovered
Widget?.addListener('open', e => { const what = e?.what || 'word'; seenFirst.then(() => { if (wOpen) wOpen(what); else wTapped = what; }); });

/* The streak widgets (Android; StreakWidget.java), small and wide. They have to be right on days the app is not opened, so
   the app hands over a week of pictures at once: today's, and each of the next six days as it will look if nothing more is
   practised (index.html, streakAhead). The phone shows the one for the day it is. Lossy WebP keeps the fourteen pictures small */
const S_KEY = 'shikanji.streakWidget', S_LOOK = 5;   // S_LOOK: raise it when the pictures are drawn differently, so every phone gets new ones
let sShown = null;
try { sShown = localStorage.getItem(S_KEY); } catch (_) {}   // what the phone already has, so opening the app doesn't draw the same week again
async function streakWidget(days) {   // days: [{ day, n, mode, wk, face, flame }], today first; none: back to the empty picture
  const key = JSON.stringify([S_LOOK, document.documentElement.lang, ...days.map(d => [d.day, d.n, d.mode, d.wk.join()])]);
  if (key === sShown) return;
  sShown = key;
  try {
    // iPhone: its own square and medium shapes, as JPEG (its web view can't make WebP; with square corners nothing has to be see-through)
    const pic = async (d, wide) => (ANDROID ? (await streakArt(d, wide, wide ? 4 : 3)).toDataURL('image/webp', .92)
      : (await streakArt(d, wide ? 'medium' : 'square', 3)).toDataURL('image/jpeg', .9)).split(',')[1], out = [];
    for (const d of days) out.push({ day: d.day, small: await pic(d, false), wide: await pic(d, true) });
    if (key !== sShown) return;   // newer news came while these were drawn
    const n = (await Widget.setStreak({ days: out })).widgets;   // how many streak widgets are on the home screen
    try { localStorage.setItem(S_KEY, key); } catch (_) {}
    return n;
  } catch (e) { sShown = null; console.error('streak widget', e); }
}

window.SHI_NATIVE = {
  os: ANDROID ? 'android' : 'ios',
  get rem() { return rem; },
  setRem(on, hour, more) { rem = { ...rem, on, hour, ...more }; localStorage.setItem(KEY, JSON.stringify(rem)); },
  askNotify: async () => await allowed() || (await LocalNotifications.requestPermissions()).display === 'granted',
  planReminders: list => queue = queue.catch(() => {}).then(() => plan(list)),
  set onNotif(f) { nOpen = f; if (f && nTapped) { const x = nTapped; nTapped = null; f(x); } },   // f({ go: 'home' | 'word' | 'streak' | 'profile', kind })
  pending: async () => (await LocalNotifications.getPending()).notifications.length,
  // iPhone only (null on Android, and the app then leaves out their buttons). restore: what this Apple Account bought;
  // null when the person closes Apple's sign-in. Google Play has nothing to restore until something is sold there
  restore: !SELLS ? null : () => System.restore().then(r => r.ids, cancelled),
  // ShiKanji Plus (iPhone only, null on Android). products: [{ id, price, value, currency, period, trial }] as Apple sells
  // them here (trial: free days this account can still get). buy: Apple's pay sheet; what the account owns after it, null
  // when closed, 'pending' when it waits for a parent's OK. owned: what it owns now. onOwned: told whenever that changes
  products: !SELLS ? null : ids => System.products({ ids }).then(r => r.list),
  buy: !SELLS ? null : id => System.buy({ id }).then(r => r.ids, e => e?.code === 'PENDING' ? 'pending' : cancelled(e)),
  owned: !SELLS ? null : () => System.owned().then(r => r.ids),
  set onOwned(f) { if (SELLS) System.addListener('owned', r => f(r.ids)); },
  apple: ANDROID || !APPLE ? null : () => SignIn.apple().catch(cancelled),
  // Google's sign-in page over the app; null when the person closes it
  back: `${SCHEME}://auth`,
  web: url => SignIn.web({ url, scheme: SCHEME }).then(r => r.url, cancelled),
  // the home-screen widgets (Android and iPhone). onWidget: what to do when one is tapped, also for the tap that started
  // the app, before the app was ready to hear it. pinWidget (Android only; an iPhone app can't offer to add a widget):
  // the home screen's own "add this widget?" question
  widget,
  streakWidget,
  streakArt,   // the streak widgets' own picture, for the widget page of the welcome pages
  set onWidget(f) { wOpen = f; if (f && wTapped) { const what = wTapped; wTapped = false; f(what); } },   // f('word' | 'streak')
  // today's word scratched off the widget on the home screen ({ day, h, p, e, lv }, or null), and what to do when that is new
  get widgetSeen() { return wSeen; },
  set onWidgetSeen(f) { wSeenHook = f; },
  pinWidget: ANDROID ? which => Widget.pin({ which: which || 'word' }).then(r => r.asked) : null,   // 'word', 'streakSmall' or 'streakWide'
};
