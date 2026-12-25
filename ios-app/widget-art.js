/* The picture on the square home-screen widget, Word of the day (ilkem picked look A, "Gold card", 2026-12-05).
   Before the scratch: the whole square is gold foil with the writing grid pressed into it. After: the app's flashcard face,
   the word light and large, its reading in dark grey, the English small under it (index.html .fc-ch / .fc-py / .fc-en).
   A widget can't use the app's fonts, so the app draws the picture here, with its own fonts, and hands it over as a PNG:
   native.js for today's word; widget-before.mjs for the gold one, which never changes and is kept inside the app
   (android/app/src/main/res/drawable-nodpi/widget_before.png). Everything is measured on a 200-unit square. */
const UI = '"Satoshi",system-ui,sans-serif', HZ = '"Noto Sans JP","Hiragino Sans",sans-serif', PYF = '"Satoshi","Noto Sans JP","Hiragino Sans",sans-serif';   // PYF: the reading line, kana or Hangul among Latin letters
/* the pictures' own words in the app's other languages (the app's language, which i18n.js puts on <html>; the picture
   scripts set SHI_WIDGET_LANG) */
const SAY = { 'Kanji of the day': ['Kanji del día', 'Kanji du jour', 'Kanji des Tages', 'Kanji do dia', 'Kanji del giorno'], 'Tap to scratch': ['Toca y rasca', 'Touchez et grattez', 'Tippen und rubbeln', 'Toque e raspe', 'Tocca e gratta'], 'day streak': ['de racha', 'de série', 'Tage-Serie', 'de sequência', 'di fila'] };
const tr = s => SAY[s]?.[['es', 'fr', 'de', 'pt', 'it'].indexOf((globalThis.SHI_WIDGET_LANG || document.documentElement.lang || '').slice(0, 2))] || s;
const INK = '#171B24', INK2 = '#434B5A', MUTED = '#8790A0', CARD = '#FFFFFF', GOLD_INK = '#7A4A00', SEAL = '#27408B';

function sheet(px, round = true) {   // a square of px pixels with the widget's round corners (Android); the corners stay see-through.
  // round false (iPhone): square corners, as the iPhone rounds every widget itself
  const cv = document.createElement('canvas'); cv.width = cv.height = px;
  const c = cv.getContext('2d'); c.scale(px / 200, px / 200);
  c.beginPath(); c.roundRect(0, 0, 200, 200, round ? 26 : 0); c.clip();
  c.textAlign = 'center';
  return [cv, c];
}
const spaced = (c, em, px) => { if ('letterSpacing' in c) c.letterSpacing = (em * px).toFixed(2) + 'px'; };
function line(c, text, y, font, px, colour, base = 'middle', em = 0) {   // one centred line, made smaller until it fits
  let s = px; c.textBaseline = base; c.fillStyle = colour;
  const set = () => { c.font = font.replace('#', s); spaced(c, em, s); };
  for (set(); c.measureText(text).width > 172 && s > px * .72; set()) s -= .5;
  if (c.measureText(text).width > 172) { while (text.length > 1 && c.measureText(text + '…').width > 172) text = text.slice(0, -1).trimEnd(); text += '…'; }
  c.fillText(text, 100 + (em * s) / 2, y);   // letter-spacing adds its gap after the last letter too
  spaced(c, 0, s);
}

/* The app's sign, cut into the gold as an engraver would: the floor of the cut a shade deeper than the foil, still with the
   foil's fine lines; light falls from the top left, so the cut's upper-left walls are in shadow, its lower-right walls catch
   the light, and the foil's lip just below and right of the cut shines. cy: the middle of the grid */
const SIGN = '漢', SIGN_FONT = '900 76px "Noto Sans JP",sans-serif', CORNER_FONT = '900 22px "Noto Sans JP",sans-serif';
function engrave(c, ch, font, cy) {
  c.font = font; c.textBaseline = 'alphabetic'; c.textAlign = 'center';
  const m = c.measureText(ch), y = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  const k = c.getTransform().a, px = c.canvas.width;
  const layer = () => { const cv = document.createElement('canvas'); cv.width = cv.height = px; const x = cv.getContext('2d');
    x.scale(k, k); x.font = font; x.textBaseline = 'alphabetic'; x.textAlign = 'center'; return [cv, x]; };
  c.fillStyle = 'rgba(255,248,222,.8)'; c.fillText(ch, 100 + .9, y + 1.1);          // the lit lip
  const [cut, x] = layer(), [rest, r] = layer();
  let g = x.createLinearGradient(0, y - m.actualBoundingBoxAscent, 0, y);            // the floor
  g.addColorStop(0, '#B57A18'); g.addColorStop(1, '#D29A34'); x.fillStyle = g; x.fillText(ch, 100, y);
  x.globalCompositeOperation = 'source-atop'; x.strokeStyle = 'rgba(110,64,0,.16)'; x.lineWidth = 1; x.beginPath();
  for (let i = 0; i < 400; i += 5 * Math.SQRT2) { x.moveTo(i, 0); x.lineTo(0, i); } x.stroke();
  r.fillRect(0, 0, 200, 200); r.globalCompositeOperation = 'destination-out'; r.fillText(ch, 100, y);   // all but the sign
  x.setTransform(1, 0, 0, 1, 0, 0);
  for (const [o, blur, colour] of [[2.2, 2.4, 'rgba(84,46,0,.85)'], [-1.1, 1, 'rgba(255,236,170,.75)']]) {   // the walls
    x.shadowColor = colour; x.shadowBlur = blur * k; x.shadowOffsetX = x.shadowOffsetY = o * k; x.drawImage(rest, 0, 0); }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(cut, 0, 0); c.restore();
}

export async function widgetBefore(px = 480, round = true) {
  await Promise.all([document.fonts.load(SIGN_FONT, SIGN), document.fonts.load('700 12px Satoshi', 'Tap')]);
  const [cv, c] = sheet(px, round);
  // the foil: the app's gold (.hdx-foil), fine lines, one band of light
  let g = c.createLinearGradient(0, 0, 200, 200);
  [[0, '#E2AE3E'], [.45, '#FFE7A0'], [.6, '#E9B949'], [1, '#C98F24']].forEach(s => g.addColorStop(...s)); c.fillStyle = g; c.fillRect(0, 0, 200, 200);
  c.strokeStyle = 'rgba(138,90,8,.1)'; c.lineWidth = 1; c.beginPath();
  for (let k = 0; k < 400; k += 5 * Math.SQRT2) { c.moveTo(k, 0); c.lineTo(0, k); } c.stroke();
  const dx = Math.sin(105 * Math.PI / 180) * 122.5, dy = -Math.cos(105 * Math.PI / 180) * 122.5;
  g = c.createLinearGradient(100 - dx, 100 - dy, 100 + dx, 100 + dy);
  [[.36, 'rgba(255,255,255,0)'], [.47, 'rgba(255,255,255,.36)'], [.58, 'rgba(255,255,255,0)']].forEach(s => g.addColorStop(...s)); c.fillStyle = g; c.fillRect(0, 0, 200, 200);
  // the writing grid, pressed in: a light edge under a dark one
  const grid = (o, colour) => { c.strokeStyle = colour; c.setLineDash([]); c.beginPath(); c.roundRect(36 + o, 36 + o, 128, 128, 10); c.stroke();
    c.setLineDash([5, 5]); c.beginPath(); c.moveTo(100 + o, 36 + o); c.lineTo(100 + o, 164 + o); c.moveTo(36 + o, 100 + o); c.lineTo(164 + o, 100 + o); c.stroke(); c.setLineDash([]); };
  grid(1, 'rgba(255,255,255,.45)'); grid(0, 'rgba(122,74,0,.3)');
  // the app's own script, 漢, engraved into the foil, so a home screen with ShiHanzi's 汉 and ShiHangul's 한 beside it shows
  // which gold is which (2026-12-12, ilkem picked option B of five in HANZI/widget-design/app-tell-apart, "graved in")
  engrave(c, SIGN, SIGN_FONT, 101);
  line(c, tr('Kanji of the day'), 14, '700 #px ' + UI, 11.5, GOLD_INK, 'top', .01);
  line(c, tr('Tap to scratch'), 186, '700 #px ' + UI, 12.5, GOLD_INK, 'bottom', .01);
  return cv;
}

/* The band of light that sweeps over the gold now and then (3.45.206), as the app's own gold does (index.html .hd-sheen:
   a 105-degree band, white at .75 in the middle, sliding from -120% to 120% of the card's width in the first 35% of every
   3.6 seconds, eased in and out). A widget can't move anything by itself, so the sweep is baked into still pictures, one
   for each moment (widget-before.mjs), which the widget steps through. x: where the band is, -1.2 to 1.2 */
export function widgetShine(x, px = 160) {
  const [cv, c] = sheet(px);
  const dx = Math.sin(105 * Math.PI / 180) * 122.5, dy = -Math.cos(105 * Math.PI / 180) * 122.5, o = x * 200;
  const g = c.createLinearGradient(100 - dx + o, 100 - dy, 100 + dx + o, 100 + dy);
  [[.35, 'rgba(255,255,255,0)'], [.48, 'rgba(255,255,255,.75)'], [.6, 'rgba(255,255,255,0)']].forEach(s => g.addColorStop(...s));
  c.fillStyle = g; c.fillRect(0, 0, 200, 200);
  return cv;
}

/* w: { h: the word, py: its reading (empty when there is none to show), en: its meanings, the main one first } */
/* 3.45.214 (ilkem): no "Word of the day" foot, and the three lines in better proportion: the character a little smaller,
   the pinyin and English larger and closer in size to each other, as on the app's card (20px pinyin, 18px English), and
   the lot centred in the whole square */
const PY = 20, EN = 17;
export async function widgetAfter(w, px = 480, round = true) {
  const n = [...w.h].length, f = n === 1 ? 80 : n === 2 ? 60 : Math.floor(144 / n);
  await Promise.all([document.fonts.load(`400 ${f}px "Noto Sans JP"`, w.h), document.fonts.load(`500 ${PY}px Satoshi`, 'a'), document.fonts.load(`500 ${PY}px "Noto Sans JP"`, w.py || 'a'), document.fonts.load(`500 ${EN}px Chillax`, 'tea'),
    document.fonts.load(CORNER_FONT, SIGN)]);
  const [cv, c] = sheet(px, round);
  c.fillStyle = CARD; c.fillRect(0, 0, 200, 200);
  // the gold's sign, kept faintly in the corner once it's scratched off (option B)
  c.font = CORNER_FONT; c.fillStyle = 'rgba(39,64,139,.2)'; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText(SIGN, 186, 13); c.textAlign = 'center';
  // laid out as the card's column is: the character's line, 8 down the pinyin's, 3 down the English, the lot centred
  const pyH = w.py ? PY * 1.25 : -8, enH = EN * 1.3, top = (200 - (1.05 * f + 8 + pyH + 3 + enH)) / 2, pyTop = top + 1.05 * f + 8, enTop = pyTop + pyH + 3;
  c.font = `400 ${f}px ${HZ}`; c.textBaseline = 'alphabetic'; c.fillStyle = INK; spaced(c, n > 1 ? .08 : 0, f);
  c.fillText(w.h, 100 + (n > 1 ? .04 * f : 0), top + .9575 * f); spaced(c, 0, f);
  if (w.py) line(c, w.py, pyTop + pyH / 2, '500 #px ' + PYF, PY, INK2, 'middle', .03);
  let en = w.en[0] || ''; c.font = `500 ${EN}px "Chillax",` + UI;   // as many meanings as fit on the one line
  for (const more of w.en.slice(1)) { if (c.measureText(en + '; ' + more).width > 172) break; en += '; ' + more; }
  line(c, en, enTop + enH / 2, '500 #px "Chillax",' + UI, EN, MUTED);
  return cv;
}

/* ---------- the streak widgets (from ShiHanzi, where ilkem asked for Duolingo's two "in ShiHanzi format", 2026-12-05).
   ShiKanji: the done ground is the app's indigo, with the same gold tick and glow ----------
   Small (two squares by two, like Word of the day): the flame, the day count and Shi Shi in the corner. Wide (four by two) adds the streak in the app's
   language and this week, Monday to Sunday. Until you practise today it is white with a faded flame and Shi Shi looking at
   today's empty circle; once you have, it is the app's colour, with today ticked in gold and Shi Shi cheering.
   st: { n: days, mode: 'done' (practised today) | 'wait' (not yet, the streak is alive) | 'none' (no streak),
         wk: Monday to Sunday, each 'on' practised | 'ice' saved by a freeze | 'off' missed | 'now' today, not yet |
             'done' today, practised | 'up' still to come,
         face, flame: Shi Shi and the flame as SVG text, from the app (index.html, streakLook) }
   Measured in the mock-up's own units: wide 264 by 158, square 158 by 158.
   shape: false and true are Android's small (the square, with round corners) and wide; 'square' and 'medium' are the iPhone's
   small and medium widgets, 158 by 158 and 338 by 158 points on a 6.1-inch iPhone, with square corners, as the iPhone rounds
   widgets itself. The medium one is the wide one with more room. */
const svgPic = svg => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('a widget picture did not load'));
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/^<svg(?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"')); });
const DAYS = '月火水木金土日';   // Monday to Sunday

export async function streakArt(st, shape, scale = 4) {
  const k = shape === true ? 'wide' : shape === false ? 'square' : shape, wide = k === 'wide' || k === 'medium', square = k === 'square';
  // r: the Android square's corners, the same as the Word of the day's (26 of its 200 units)
  const W = { wide: 264, medium: 338, square: 158 }[k], H = 158, done = st.mode === 'done', n = String(st.n);
  const m = wide ? { r: k === 'medium' ? 0 : 14, px: 16, py: 15, fl: 32, gap: 5, num: 46, lbl: 12.5, lblGap: 5, shi: 138, sr: 28, sb: 38, gx: k === 'medium' ? .86 : .8, numMax: 104 }
    : { r: shape === false ? 26 * 158 / 200 : 0, px: 16, py: 16, fl: 32, gap: 5, num: 46, lbl: 12.5, lblGap: 5, shi: 104, sr: 22, sb: 28, gx: .8, numMax: 96 };
  await Promise.all([document.fonts.load(`600 ${m.num}px Chillax`, n), document.fonts.load('700 12px Satoshi', 'day streak'),
    document.fonts.load('900 12px "Noto Sans JP"', '日' + n + '連続'), document.fonts.load('600 10px "Noto Sans JP"', DAYS)]);
  const [face, flame] = await Promise.all([svgPic(st.face), svgPic(st.flame)]);
  const cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
  const c = cv.getContext('2d'); c.scale(scale, scale);
  c.beginPath(); c.roundRect(0, 0, W, H, m.r); c.clip();

  // the ground: white, or the app's own colour with faint writing squares and a paler glow of the same colour behind Shi Shi
  if (done) {
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3A57AE'); g.addColorStop(.6, '#27408B'); g.addColorStop(1, '#1D3170'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,255,255,.1)'; c.lineWidth = 1;
    for (let x = 0; x < W; x += 36) for (let y = 0; y < H; y += 36) c.strokeRect(x + 3, y + 3, 30, 30);
    c.setLineDash([2, 2.4]); c.beginPath();
    for (let x = 0; x < W; x += 36) for (let y = 0; y < H; y += 36) { c.moveTo(x + 18, y + 3); c.lineTo(x + 18, y + 33); c.moveTo(x + 3, y + 18); c.lineTo(x + 33, y + 18); }
    c.stroke(); c.setLineDash([]);
    const gx = W * m.gx, gy = H * .78, far = Math.hypot(Math.max(gx, W - gx), Math.max(gy, H - gy));
    const glow = c.createRadialGradient(gx, gy, 0, gx, gy, far * .52); glow.addColorStop(0, 'rgba(150,200,255,.5)'); glow.addColorStop(1, 'rgba(150,200,255,0)'); c.fillStyle = glow; c.fillRect(0, 0, W, H);
  } else { c.fillStyle = CARD; c.fillRect(0, 0, W, H); }

  // Shi Shi, cut off by the corner
  c.drawImage(face, W + m.sr - m.shi, H + m.sb - m.shi, m.shi, m.shi);

  // the flame (faded on a day not practised yet, as in the app) and the count, made smaller if it is very long
  c.globalAlpha = st.mode === 'wait' ? .45 : 1; c.drawImage(flame, m.px, m.py + (m.num - m.fl) / 2, m.fl, m.fl); c.globalAlpha = 1;
  let f = m.num; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  const setNum = () => { c.font = `600 ${f}px "Chillax",${UI}`; spaced(c, -.01, f); };
  for (setNum(); c.measureText(n).width > m.numMax && f > m.num * .6; setNum()) f -= .5;
  const nx = m.px + m.fl + m.gap, ny = m.py + m.num / 2 + f * .355;   // Chillax's figures are about .71 of the size tall: centred on the flame's line
  if (done) { c.fillStyle = 'rgba(8,16,52,.35)'; c.fillText(n, nx, ny + 1.5); }
  c.fillStyle = done ? '#fff' : INK; c.fillText(n, nx, ny); spaced(c, 0, f);

  // "day streak", and in the wide one the same in the app's language
  const ly = m.py + m.num + m.lblGap + m.lbl / 2; c.textBaseline = 'middle';
  c.font = `700 ${m.lbl}px ${UI}`; c.fillStyle = done ? 'rgba(255,255,255,.92)' : INK2; c.fillText(tr('day streak'), m.px, ly + .5);
  if ((wide || square) && st.n) { const x = square ? m.px : m.px + c.measureText(tr('day streak')).width + 5;   // never a streak of 0
    c.font = `900 ${m.lbl}px ${HZ}`; c.fillStyle = done ? '#FFD15C' : SEAL; c.fillText(`${n}日連続`, x, ly + .5 + (square ? m.lbl + 6 : 0)); }

  // this week
  if (wide) {
    const col = 19.5, d = 17, r = d / 2, cy = H - m.py - r, cx = i => m.px + col * (i + .5), wk = st.wk;
    const tick = (x, colour, k = 1) => { c.strokeStyle = colour; c.lineWidth = 1.85 * k; c.lineCap = c.lineJoin = 'round'; c.beginPath();
      c.moveTo(x - 3.1 * k, cy + .35 * k); c.lineTo(x - .9 * k, cy + 2.45 * k); c.lineTo(x + 3.1 * k, cy - 2.1 * k); c.stroke(); };
    for (let i = 0; i < 7; i++) {   // practised days next to each other join into one bar
      if (wk[i] !== 'on' || wk[i - 1] === 'on') continue;
      let j = i; while (wk[j + 1] === 'on') j++;
      if (done) c.fillStyle = 'rgba(255,255,255,.24)';
      else { const g = c.createLinearGradient(0, cy - r, 0, cy + r); g.addColorStop(0, '#FF8A1A'); g.addColorStop(1, '#F2442B'); c.fillStyle = g; }
      c.beginPath(); c.roundRect(cx(i) - r, cy - r, cx(j) - cx(i) + d, d, r); c.fill();
    }
    wk.forEach((k, i) => {
      const x = cx(i), now = k === 'now' || k === 'done';
      c.font = `${now ? 900 : 600} 9.5px ${HZ}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = done ? (now ? '#fff' : 'rgba(255,255,255,.78)') : now ? INK : '#6F7889'; c.fillText(DAYS[i], x, cy - r - 4 - 4.75);
      if (k === 'on') tick(x, '#fff');
      else if (k === 'done') { c.fillStyle = '#FFD15C'; c.beginPath(); c.arc(x, cy, r * 1.12, 0, 7); c.fill(); tick(x, '#1D3170', 1.12); }
      else if (k === 'now') { c.strokeStyle = '#B9C1CF'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, cy, r - .75, 0, 7); c.stroke(); }
      else if (k === 'ice') { c.fillStyle = done ? '#BFE6FB' : '#9ED8FA'; c.beginPath(); c.arc(x, cy, r, 0, 7); c.fill();   // a day a freeze saved: the app's ice blue, with a snowflake
        c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath();
        for (let a = 0; a < 3; a++) { const dx = Math.sin(a * Math.PI / 3) * 4.2, dy = Math.cos(a * Math.PI / 3) * 4.2; c.moveTo(x - dx, cy - dy); c.lineTo(x + dx, cy + dy); } c.stroke(); }
      else { c.fillStyle = done ? 'rgba(5,10,45,.22)' : 'rgba(55,70,105,.11)'; c.beginPath(); c.arc(x, cy, r, 0, 7); c.fill(); }
    });
    c.textAlign = 'left';
  }
  return cv;
}
