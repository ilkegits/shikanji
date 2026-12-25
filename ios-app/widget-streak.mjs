/* Draws the streak widgets' two pictures that are kept inside the Android app (android/app/src/main/res/drawable-nodpi/):
   widget_streak_small.webp, widget_streak_wide.webp              what the phone's widget list shows: a 123-day streak, practised today
   widget_streak_small_empty.webp, widget_streak_wide_empty.webp  what a widget shows when the app has handed it nothing for today
   and the iPhone's (ios/App/ShiWidgets/Assets.xcassets): the same two streak pictures in its square and medium shapes, and
   the word widget's gold, with square corners (the iPhone rounds widgets itself).
   Run it again only when the look changes (and raise S_LOOK in native.js then):  node widget-streak.mjs
   It opens the real ../index.html in Edge or Chrome (BROWSER=path to pick one), so Shi Shi and the flame are the app's own,
   and needs the internet, for the fonts. With a folder as its argument it also saves a set of days there as PNGs, to look at:
   node widget-streak.mjs <folder> */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), LOOK = process.argv[2];
const BROWSER = process.env.BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
if (!BROWSER) throw new Error('no Edge or Chrome found: set BROWSER to one');
const week = s => [...s].map(c => ({ o: 'on', i: 'ice', x: 'off', n: 'now', d: 'done', u: 'up' })[c]);
const LIST = { n: 123, mode: 'done', wk: week('ooooduu') }, EMPTY = { n: 0, mode: 'none', wk: week('uuuuuuu') };
const SAMPLES = { 'done-123': LIST, 'wait-123': { n: 123, mode: 'wait', wk: week('oooonuu') }, 'gone': { n: 0, mode: 'none', wk: week('ooxxnuu') },
  'frozen': { n: 7, mode: 'wait', wk: week('oxoiinu') }, 'monday-1': { n: 1, mode: 'done', wk: week('duuuuuu') }, 'sunday-2468': { n: 2468, mode: 'done', wk: week('oooxood') },
  'first-day': { n: 0, mode: 'none', wk: week('xxnuuuu'), began: false }, 'wait-9': { n: 9, mode: 'wait', wk: week('oooooon') } };

const profile = await mkdtemp(path.join(tmpdir(), 'widget-streak-')), port = 9480 + Math.floor(Math.random() * 400);
const browser = spawn(BROWSER, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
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
  await send('Page.navigate', { url: pathToFileURL(path.join(HERE, '..', 'index.html')).href });
  for (let i = 0; i < 80 && !(await run(`typeof streakLook === 'function' && typeof shiFace === 'function' && !!document.querySelector('#flOut')`).catch(() => false)); i++) await sleep(250);
  await sleep(1500);
  // the art file's own names stay inside a block: the app has names of its own
  await run(`{ ${(await readFile(path.join(HERE, 'widget-art.js'), 'utf8')).replace(/^export /gm, '')}\n window.streakArt = streakArt; window.widgetBefore = widgetBefore; } 1`);
  const pic = async (st, wide, type, scale = 4) => Buffer.from(await run(`(async () => { const st = ${JSON.stringify(st)};
    return (await streakArt(streakLook(st, st.began !== false), ${JSON.stringify(wide)}, ${scale})).toDataURL('${type}', .95).split(',')[1]; })()`), 'base64');
  await pic(LIST, true, 'image/png');
  const missing = await run(`['600 46px Chillax', '700 12px Satoshi', '900 12px "Noto Sans JP"'].filter(f => !document.fonts.check(f, '日連続1')).join(', ')`);
  if (missing) throw new Error('fonts did not load: ' + missing);
  for (const l of ['', 'es', 'fr', 'de', 'pt', 'it']) {
  await run(`window.SHI_WIDGET_LANG = '${l || 'en'}'`);
  const res = path.join(HERE, 'android/app/src/main/res', l ? `drawable-${l}-nodpi` : 'drawable-nodpi'); await mkdir(res, { recursive: true });
  for (const [name, st] of [['', LIST], ['_empty', { ...EMPTY, began: false }]]) for (const wide of [false, true]) {
    const out = path.join(res, `widget_streak_${wide ? 'wide' : 'small'}${name}.webp`), b = await pic(st, wide, 'image/webp', wide ? 4 : 3);
    if (b.subarray(8, 12).toString() !== 'WEBP') throw new Error('this browser did not make a WebP picture');
    await writeFile(out, b); console.log('wrote', out, b.length);
  }
  // the iPhone's: one picture each, at three times the size in points (the iPhones with the sharpest screens)
  const cat = path.join(HERE, 'ios/App/ShiWidgets/Assets.xcassets'), image = async (name, b) => {
    const dir = path.join(cat, name + '.imageset'); await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name + '.png'), b);
    await writeFile(path.join(dir, 'Contents.json'), JSON.stringify({ images: [{ filename: name + '.png', idiom: 'universal' }], info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
    console.log('wrote', name, b.length); };
  for (const [name, st] of [['', LIST], ['Empty', { ...EMPTY, began: false }]]) for (const shape of ['square', 'medium'])
    await image(`Streak${shape[0].toUpperCase() + shape.slice(1)}${name}${l ? '_' + l : ''}`, await pic(st, shape, 'image/png', 3));
  await image('WordGold' + (l ? '_' + l : ''), Buffer.from(await run(`widgetBefore(480, false).then(c => c.toDataURL('image/png').split(',')[1])`), 'base64'));
  }
  await run(`window.SHI_WIDGET_LANG = 'en'`);
  if (LOOK) { for (const [name, st] of Object.entries(SAMPLES)) for (const wide of [false, true, 'square', 'medium']) await writeFile(path.join(LOOK, `${name}-${wide === true ? 'wide' : wide === false ? 'small' : wide}.png`), await pic(st, wide, 'image/png'));
    console.log('wrote samples to', LOOK); }
  await send('Browser.close').catch(() => {});
} finally { browser.kill('SIGKILL'); await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {}); }
process.exit(0);
