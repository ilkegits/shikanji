/* Builds the website that GitHub Pages serves (.github/workflows/pages.yml): the repo's files, with every font served
   from the site itself instead of Google Fonts or Fontshare (see tools/fonts.mjs for why, and the licences).
   The repo keeps the font links as they are, so index.html still opens straight from a folder for testing.
   Run: node tools/build-site.mjs <out folder>     (needs the internet: Google Fonts, GitHub, Fontshare) */
import { cp, readdir, readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Fonts } from './fonts.mjs';

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || '_site');
const SKIP = new Set(['.git', '.github', '.claude', 'node_modules', '_site', '__pycache__', 'ios-app']);   // ios-app: the Android app's own files, not part of the website

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const f of await readdir(SITE)) if (!SKIP.has(f) && path.join(SITE, f) !== OUT)   // one by one: the out folder may sit inside the repo
  await cp(path.join(SITE, f), path.join(OUT, f), { recursive: true, filter: src => !SKIP.has(path.basename(src)) });
await mkdir(path.join(OUT, 'ios-app'), { recursive: true });   // but the widgets' own drawing, which the onboarding's widget page shows (obStreakPics)
await cp(path.join(SITE, 'ios-app', 'widget-art.js'), path.join(OUT, 'ios-app', 'widget-art.js'));

const fonts = new Fonts(path.join(OUT, 'fonts'));
const pages = (await readdir(OUT, { recursive: true })).filter(f => f.endsWith('.html'));
for (const f of pages) {
  const file = path.join(OUT, f), prefix = '../'.repeat(f.split(path.sep).length - 1);
  let html = await readFile(file, 'utf8');
  if (!/fonts\.googleapis\.com|fonts\.gstatic\.com|fontshare\.com/.test(html)) continue;
  html = await fonts.page(html, prefix);
  const left = html.match(/https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|api\.fontshare\.com|cdn\.fontshare\.com)[^"'`) ]*/g);
  if (left) throw new Error(`${f} still loads fonts from outside: ${left.join(' ')}`);
  await writeFile(file, html);
}
console.log(`site in ${OUT}: ${await fonts.readme()}`);
