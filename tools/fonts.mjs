/* Fonts, served from our own address instead of Google's or Fontshare's, each with its licence beside it.
   Used by tools/build-site.mjs (the website). Brought over from ShiHanzi (moka2 tools/fonts.mjs) in ShiKanji 0.3.6.

   Why not load them from Google / Fontshare: every visit then sends the visitor's internet address to them, which
   German courts have ruled needs consent (LG München I, 3 O 17493/20, 2022). Served from our own site, nothing goes out.

   Where each font comes from, and what its licence asks:
   - Google Fonts families (Noto Sans JP, Shippori Mincho, Klee One, Yuji Syuku, Baloo 2): SIL Open Font License 1.1.
     Files from the Google Fonts service (their official distributor), the licence text with its copyright lines from
     the google/fonts repository. The OFL lets anyone copy and serve the fonts, as long as the licence goes with them.
   - Satoshi and Chillax: ITF Free Font License 2.0, from the official download on fontshare.com. It allows self-hosting
     on our own website and inside our own app, but NOT handing the files out: never commit them (this repo is public),
     never offer them as a download, never subset or convert them. So they are fetched at build time, unchanged.

   An unknown font family stops the build, so a new font can't go out without its licence being looked at. */
import { mkdir, readFile, writeFile, copyFile, mkdtemp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 16);

async function get(url) {
  for (let n = 1; ; n++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(r.status); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { if (n === 4) throw new Error(`${url}: ${e.message}`); await new Promise(ok => setTimeout(ok, n * 1500)); }
  }
}

/* Google families we use, and their folder in github.com/google/fonts (all under ofl/: SIL Open Font License) */
const GOOGLE = {
  'Noto Sans JP': 'notosansjp',           // kanji and kana everywhere (0.3.0)
  'Shippori Mincho': 'shipporimincho',    // drawn pictures and share images
  'Klee One': 'kleeone',                  // --hz-serif
  'Yuji Syuku': 'yujisyuku',              // the brush hand on the round-end tiles
  'Baloo 2': 'baloo2',                    // the ShiKanji name and the big counts
};
/* Fontshare families we use: the official download, and the files in it (unchanged) */
const FONTSHARE = {
  satoshi: { family: 'Satoshi', faces: [['Satoshi-Variable', '300 900', 'normal'], ['Satoshi-VariableItalic', '300 900', 'italic']] },
  chillax: { family: 'Chillax', faces: [['Chillax-Extralight', 200], ['Chillax-Light', 300], ['Chillax-Regular', 400], ['Chillax-Medium', 500], ['Chillax-Semibold', 600], ['Chillax-Bold', 700]] },
};

export class Fonts {
  /* dir: where font files, style sheets and licences go (served as <page>/<prefix>fonts/…) */
  constructor(dir) { this.dir = dir; this.files = new Map(); this.css = new Map(); this.licences = new Map(); this.fontshare = null; }

  async licence(name, from) {
    if (this.licences.has(name)) return;
    this.licences.set(name, from);
    await mkdir(path.join(this.dir, 'licences'), { recursive: true });
    await writeFile(path.join(this.dir, 'licences', name), await get(from));
  }

  /* one Google Fonts style sheet: saved with all its font files; returns the style sheet's file name */
  async google(url) {
    if (this.css.has(url)) return this.css.get(url);
    const fams = [...new URL(url).searchParams.getAll('family')].map(f => f.split(':')[0].replace(/\+/g, ' '));
    for (const f of fams) {
      if (!GOOGLE[f]) throw new Error(`font "${f}" is not in tools/fonts.mjs: check its licence, then add it to GOOGLE`);
      await this.licence(`${f.replace(/ /g, '')}-OFL.txt`, `https://raw.githubusercontent.com/google/fonts/main/ofl/${GOOGLE[f]}/OFL.txt`);
    }
    let css = (await get(url)).toString();
    const urls = [...new Set([...css.matchAll(/url\(['"]?((?:https:)?\/\/[^'")]+)['"]?\)/g)].map(m => m[1]))];
    if (!urls.length) throw new Error('no font files in ' + url);
    await mkdir(this.dir, { recursive: true });
    for (let i = 0; i < urls.length; i += 12) await Promise.all(urls.slice(i, i + 12).map(async u => {
      if (this.files.has(u)) return;
      const ext = path.extname(new URL(u, 'https://x').pathname) || '.woff2';   // Long Cang and Liu Jian Mao Cao come as a short address without an ending
      const to = 'g-' + hash(u) + ext;
      this.files.set(u, to);
      await writeFile(path.join(this.dir, to), await get(u.startsWith('//') ? 'https:' + u : u));
    }));
    for (const u of urls) css = css.replaceAll(u, this.files.get(u));
    const name = 'g-' + hash(url) + '.css';
    await writeFile(path.join(this.dir, name), `/* ${fams.join(', ')}: SIL Open Font License 1.1, see licences/ */\n` + css);
    this.css.set(url, name);
    return name;
  }

  /* Satoshi and Chillax from Fontshare's official download; one style sheet for both, all weights (a browser only
     loads the weights a page uses) */
  async fontshareCss(url) {
    const asked = new URL(url).searchParams.getAll('f[]').map(f => f.split('@')[0]);
    for (const f of asked) if (!FONTSHARE[f]) throw new Error(`Fontshare font "${f}" is not in tools/fonts.mjs: check its licence, then add it to FONTSHARE`);
    if (this.fontshare) return this.fontshare;
    const tmp = await mkdtemp(path.join(tmpdir(), 'fontshare-'));
    let css = '/* Satoshi and Chillax: ITF Free Font License 2.0 (licences/Fontshare-FFL.txt). Official files from fontshare.com, unchanged. */\n';
    try {
      for (const [slug, { family, faces }] of Object.entries(FONTSHARE)) {
        const zip = path.join(tmp, slug + '.zip');
        await writeFile(zip, await get(`https://api.fontshare.com/v2/fonts/download/${slug}`));
        execFileSync('unzip', ['-q', '-o', zip, '-d', path.join(tmp, slug)]);
        const root = path.join(tmp, slug, `${family}_Complete`);
        if (!this.licences.has('Fontshare-FFL.txt')) {
          const ffl = await readFile(path.join(root, 'License', 'FFL.txt'), 'utf8');
          if (!/ITF Free Font License/.test(ffl)) throw new Error(`${family}: the download's licence is not the ITF Free Font License any more; read it before using the font`);
          await mkdir(path.join(this.dir, 'licences'), { recursive: true });
          await writeFile(path.join(this.dir, 'licences', 'Fontshare-FFL.txt'), ffl);
          this.licences.set('Fontshare-FFL.txt', 'fontshare.com download');
        }
        for (const [file, weight, style = 'normal'] of faces) {
          await copyFile(path.join(root, 'Fonts', 'WEB', 'fonts', file + '.woff2'), path.join(this.dir, file + '.woff2'));
          css += `@font-face{font-family:'${family}';src:url('${file}.woff2') format('woff2');font-weight:${weight};font-style:${style};font-display:swap}\n`;
        }
      }
    } finally { await rm(tmp, { recursive: true, force: true }); }
    await writeFile(path.join(this.dir, 'fontshare.css'), css);
    return this.fontshare = 'fontshare.css';
  }

  /* a page: every Google / Fontshare style sheet it links to now comes from <prefix>fonts/; their preconnects go */
  async page(html, prefix = '') {
    const links = [...html.matchAll(/<link href="(https:\/\/(?:fonts\.googleapis\.com|api\.fontshare\.com)\/[^"]+)" rel="stylesheet">[^\n]*\n?/g)], done = new Set();
    for (const [line, href] of links) {
      const url = href.replaceAll('&amp;', '&');
      const name = url.includes('fontshare.com') ? await this.fontshareCss(url) : await this.google(url);
      // one Fontshare style sheet covers both families, so a page's second Fontshare link goes
      html = html.replace(line, () => done.has(name) ? '' : line.replace(`<link href="${href}"`, `<link href="${prefix}fonts/${name}"`));
      done.add(name);
    }
    return html.replace(/[ \t]*<link rel="preconnect" href="https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|api\.fontshare\.com|cdn\.fontshare\.com)"[^>]*>\r?\n?/g, '');
  }

  /* a short list of what was saved, for the build log and the licences folder */
  async readme() {
    const ofl = [...this.licences.keys()].filter(n => n.endsWith('-OFL.txt'));
    const lines = ['Fonts used by ShiKanji, and their licences.', '',
      'SIL Open Font License 1.1: ' + ofl.map(n => n.replace('-OFL.txt', '')).join(', ') + ' (the *-OFL.txt files).',
      'Copies come from Google Fonts, the official distributor of these families.', '',
      ...(this.fontshare ? ['ITF Free Font License 2.0 (Fontshare-FFL.txt): Satoshi, Chillax. Official files from fontshare.com, unchanged,',
        'used here only by ShiKanji itself, as the licence allows. They may not be copied from here for any other use.', ''] : [])];
    await mkdir(path.join(this.dir, 'licences'), { recursive: true });
    await writeFile(path.join(this.dir, 'licences', 'README.txt'), lines.join('\n'));
    return `${this.files.size + (this.fontshare ? 8 : 0)} font files, ${this.licences.size} licences`;
  }
}
