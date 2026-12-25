/* Draws the widget's gold picture (widget-art.js, widgetBefore) into android/app/src/main/res/drawable-nodpi/widget_before.png,
   and the shine that sweeps over it (widgetShine) as widget_shine_NN.png pictures there, with res/drawable/widget_shine.xml,
   which says which picture shows at each moment. Run it again only when the gold look changes:  node widget-before.mjs
   It needs Edge or Chrome on this computer (BROWSER=path to pick one) and the internet, for the fonts.
   With a folder as its argument it also saves a few "after" pictures there, to look at:  node widget-before.mjs <folder> */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), LOOK = process.argv[2];
const BROWSER = process.env.BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
if (!BROWSER) throw new Error('no Edge or Chrome found: set BROWSER to one');
const PAGE = `<!doctype html><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;900&display=swap" rel="stylesheet">
<link href="https://api.fontshare.com/v2/css?f[]=satoshi@1,2&display=swap" rel="stylesheet">
<link href="https://api.fontshare.com/v2/css?f[]=chillax@500&display=swap" rel="stylesheet">`;
const SAMPLES = [{ h: '食', py: 'たべる・ショク', en: ['eat', 'food'] }, { h: '水', py: 'みず・スイ', en: ['water'] }, { h: '友達', py: 'ともだち', en: ['friend'] },
  { h: '勉強', py: 'べんきょう', en: ['study'] }, { h: '図書館', py: 'としょかん', en: ['library'] }, { h: '一期一会', py: 'いちごいちえ', en: ['once-in-a-lifetime encounter'] }];

/* The shine: the widget lays a progress spinner over the gold (res/layout/widget_word.xml) whose picture is
   widget_shine.xml. A spinner's picture may be a list of pictures by "level", which the spinner runs from 0 to 10000 again
   and again, evenly, once every 3.6 seconds (android:indeterminateDuration). The sweep takes the first 35% of that, eased
   in and out like the app's (cubic-bezier .42,0,.58,1), in FRAMES steps; the rest of the time nothing shows. Pictures
   with no light on the card at all are left out. */
const FRAMES = 72, SWEEP = 3500;   // about 30 pictures with light in them, nearly 60 a second while the band crosses
const ease = u => { let lo = 0, hi = 1, t = u; for (let i = 0; i < 40; i++) { t = (lo + hi) / 2; const x = 3 * t * (1 - t) ** 2 * .42 + 3 * t * t * (1 - t) * .58 + t ** 3; if (x < u) lo = t; else hi = t; }
  return 3 * t * t * (1 - t) + t ** 3; };   // cubic-bezier(.42,0,.58,1): y for this x
async function shine(run, png) {   // run, png: the browser helpers below
  const res = path.join(HERE, 'android/app/src/main/res'), nodpi = path.join(res, 'drawable-nodpi');
  for (const f of await readdir(nodpi)) if (/^widget_shine_\d+\.png$/.test(f)) await unlink(path.join(nodpi, f));
  const items = []; let n = 0;
  for (let i = 0; i < FRAMES; i++) {
    const x = -1.2 + 2.4 * ease((i + .5) / FRAMES), lo = Math.round(SWEEP * i / FRAMES), hi = Math.round(SWEEP * (i + 1) / FRAMES) - 1;
    const lit = await run(`(() => { const c = widgetShine(${x}, 160).getContext('2d').getImageData(0, 0, 160, 160).data; for (let k = 3; k < c.length; k += 4) if (c[k] > 3) return true; return false; })()`);
    if (!lit) { items.push(['@android:color/transparent', lo, hi]); continue; }
    const name = `widget_shine_${String(++n).padStart(2, '0')}`;
    await writeFile(path.join(nodpi, name + '.png'), await png(`Promise.resolve(widgetShine(${x}, 160))`));
    items.push(['@drawable/' + name, lo, hi]);
  }
  items.push(['@android:color/transparent', SWEEP, 10000]);
  const merged = items.reduce((a, it) => { const l = a[a.length - 1]; if (l && l[0] === it[0] && it[0].includes('transparent')) l[2] = it[2]; else a.push([...it]); return a; }, []);
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<!-- The shine over the widget's gold, one picture for each moment of the sweep (made by ios-app/widget-before.mjs; don't
     edit by hand). The spinner in widget_word.xml runs the level from 0 to 10000 every 3.6 seconds. -->
<level-list xmlns:android="http://schemas.android.com/apk/res/android">
${merged.map(([d, lo, hi]) => `    <item android:drawable="${d}" android:minLevel="${lo}" android:maxLevel="${hi}" />`).join('\n')}
</level-list>
`;
  await writeFile(path.join(res, 'drawable/widget_shine.xml'), xml);
  console.log(`wrote ${n} shine pictures and drawable/widget_shine.xml`);
}

const profile = await mkdtemp(path.join(tmpdir(), 'widget-art-')), port = 9480 + Math.floor(Math.random() * 400);
const browser = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
try {
  let tab;
  for (let i = 0; i < 240 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch (_) {} if (!tab) await sleep(250); }
  if (!tab) throw new Error('the browser did not start');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(); let id = 0;
  await new Promise(ok => { ws.onopen = ok; });
  ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const run = async js => { const r = (await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true })).result;
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send('Page.enable');
  const tree = await send('Page.getFrameTree');
  await send('Page.setDocumentContent', { frameId: tree.result.frameTree.frame.id, html: PAGE });
  await sleep(1500);
  await run((await readFile(path.join(HERE, 'widget-art.js'), 'utf8')).replace(/^export /gm, '') + '\n;window.widgetBefore = widgetBefore; window.widgetAfter = widgetAfter; window.widgetShine = widgetShine; 1');
  const png = async js => Buffer.from((await run(`(async () => (await ${js}).toDataURL('image/png').split(',')[1])()`)), 'base64');
  const missing = await run(`(async () => { await widgetBefore(); const no = []; for (const [f, t] of [[SIGN_FONT, SIGN], ['700 12px Satoshi', 'Tap']]) if (!document.fonts.check(f, t)) no.push(f); return no.join(', '); })()`);
  if (missing) throw new Error('fonts did not load: ' + missing);
  for (const l of ['', 'es', 'fr', 'de', 'pt', 'it']) {
    const dir = path.join(HERE, 'android/app/src/main/res', l ? `drawable-${l}-nodpi` : 'drawable-nodpi'); await mkdir(dir, { recursive: true });
    await run(`window.SHI_WIDGET_LANG = '${l || 'en'}'`);
    const out = path.join(dir, 'widget_before.png'); await writeFile(out, await png('widgetBefore(480)')); console.log('wrote', out);
  }
  await run(`window.SHI_WIDGET_LANG = 'en'`);
  await shine(run, png);
  if (LOOK) { await writeFile(path.join(LOOK, 'before.png'), await png('widgetBefore(480)'));
    for (const [i, w] of SAMPLES.entries()) await writeFile(path.join(LOOK, `after-${i + 1}.png`), await png(`widgetAfter(${JSON.stringify(w)}, 480)`)); console.log('wrote samples to', LOOK); }
  await send('Browser.close').catch(() => {});
} finally { browser.kill('SIGKILL'); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
process.exit(0);
