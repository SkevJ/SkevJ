// The README: the call stack page (callstack.html) as images, because GitHub runs no scripts.
// Each one is drawn twice, for a desktop column and for a phone, so the type stays readable.

import { Doc } from '../lib/doc.mjs';
import { r2, formatInt } from '../lib/svg.mjs';
import { argmax, hourLabel, monthName, shortDate } from '../lib/stats.mjs';

export const WIDE = 840, NARROW = 400;

const C = { blue: '#1a2bff', navy: '#0b1266', deep: '#060a38', pale: '#c6ceff', white: '#ffffff', now: '#ffe100' };
const HEAT = ['#5566ff', '#8996ff', '#b7c0ff', '#e3e7ff', '#ffffff'];
const heat = (c) => Math.min(4, Math.floor(Math.log2(c + 1)) - 1);

const shout = (size) => ({ v: 'AX', size, track: -0.03 });
const strong = (size) => ({ v: 'AL', size, track: -0.005 });
const body = (size = 17) => ({ v: 'AB', size, track: -0.005 });
const mono = (size) => ({ v: 'PM', size, track: 0 });
const monoB = (size) => ({ v: 'PB', size, track: 0 });

const rect = (x, y, w, h, fill, extra = '') => `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="${fill}"${extra}/>`;
const layout = (W) => ({ wide: W > 600, m: W > 600 ? 40 : 20 });
// The largest size up to `size` at which every line fits in `max`.
const fit = (doc, lines, size, max) => shout(Math.min(size, ...lines.map((l) => (size * max) / doc.measure(l, shout(size)))));

const CYCLE = 24, RUN = 0.4; // seconds a loop lasts, and the share of it the year takes to run

// The run: a flame chart of the year (time across, depth up) that plays, then rests on today.
export function run({ fonts, D, W }) {
  const { wide, m } = layout(W), H = wide ? 600 : 850;
  const live = D.current.length, end = D.days.length - 1;
  const title = live ? [`${live} ${live === 1 ? 'call' : 'calls'} deep,`, 'no return yet.'] : ['The stack is empty.', `It once ran ${D.longest.length} deep.`];
  const doc = new Doc({ width: W, height: H, theme: { ink: C.white }, fonts, title: title.join(' ') });
  doc.add(rect(0, 0, W, H, C.blue));

  // The chart. A day stays on the stack until its run ends.
  const from = Math.max(0, end + 1 - (wide ? D.windowDays : 150)), shown = D.days.slice(from);
  const top = wide ? 44 : 282, base = wide ? H - 34 : 540;
  const dw = W / shown.length, rh = (base - top) / Math.max(12, ...shown.map((d) => d[2])), gap = rh > 3 ? 0.9 : 0.5;
  const X = (i) => (Math.max(i, from) - from) * dw;
  const frames = HEAT.map(() => ''), labels = [], returns = [];
  let shape = '', last = end;
  for (let i = end; i >= 0; i--) {
    const [d, c, depth] = D.days[i];
    if (!depth) continue;
    if (i === end || !D.days[i + 1][2]) {
      last = i;
      if (last < from) break;
      if (last < end && depth >= 14) {
        returns.push((last + 1 - from) / shown.length);
        const split = wide && live && last === end - live - 1;
        labels.push(doc.text({ text: split ? `${depth} deep, then ${shortDate(D.days[last + 1][0])} returned` : String(depth), style: monoB(12) }, { x: Math.min(W - 8, Math.max(60, X(last + 1))), y: base - depth * rh - 8, anchor: 'end' }));
      }
    }
    const y = base - depth * rh;
    frames[heat(c)] += `M${r2(X(i))} ${r2(y)}H${r2(X(last + 1))}v${r2(rh - gap)}H${r2(X(i))}z`;
    if (i >= from) shape += `M${r2(X(i))} ${r2(y)}h${r2(dw)}V${r2(base)}h${r2(-dw)}z`;
  }
  frames.forEach((d, k) => d && doc.add(`<path d="${d}" fill="${HEAT[k]}"/>`));
  // While it runs, a veil the colour of the page dims the days that have not happened yet. The
  // yellow bar is as tall as the stack because the stack's own outline clips it.
  doc.def(`<clipPath id="shape"><path d="${shape}"/></clipPath>`);
  doc.add(rect(W, 0, W, base, C.blue, ' class="play" opacity="0.72"'));
  doc.add(`<g clip-path="url(#shape)">${rect(W - Math.max(3, dw), 0, Math.max(3, dw), base, C.now, ' class="play"')}</g>`);
  const pct = (v) => `${r2(v * 100)}%`;
  const loop = `${CYCLE}s linear infinite`;
  doc.css(`@keyframes play{0%{transform:translateX(${-W}px)}${pct(RUN)},100%{transform:none}}.play{animation:play ${loop}}`);
  doc.add(...labels, rect(0, base, W, 2, C.white));
  shown.forEach(([d], i) => {
    if (!d.endsWith('-01')) return;
    doc.add(rect(i * dw, base, 1.5, 8, C.white));
    if (W - i * dw > 40) doc.add(doc.text({ text: monthName(d), style: monoB(12) }, { x: i * dw + 6, y: base + 21 }));
  });

  // The words.
  const head = fit(doc, title, wide ? 62 : 44, wide ? 640 : W - 2 * m);
  let y = wide ? 46 : 38;
  doc.add(doc.text({ text: `${D.name}, ${D.role.toLowerCase()}`, style: body(wide ? 17 : 16) }, { x: m, y }));
  y += head.size + 6;
  for (const line of title) { doc.add(doc.text({ text: line, style: head }, { x: m - head.size * 0.04, y })); y += head.size * 1.02; }
  y += wide ? -18 : -2;
  const words = 'Every day with a contribution calls the next one. Miss a day and the whole stack unwinds. Lighter stripes had more contributions.';
  doc.add(doc.paragraph({ text: words, style: body(wide ? 17 : 16) }, { x: m, y, width: wide ? 440 : W - 2 * m, lh: 24 }).svg);

  // The code, with the statement it is standing on in yellow.
  const code = ['function day(today) {', 'if (!today.contributions) return;', 'day(tomorrow);', '}'];
  const size = wide ? 14.5 : 14, lh = 27, cy = wide ? 304 : 604;
  const line = (k, fill) => doc.text({ text: code[k], style: mono(size), fill }, { x: m + (k % 3 ? size * 1.2 : 0), y: cy + k * lh });
  code.forEach((_, k) => doc.add(line(k, C.white)));
  const barW = doc.measure(code[1], mono(size)) + size * 1.2 + 14, rest = live ? 2 : 1;
  // Standing on `return` whenever a long run ends, on the call the rest of the time.
  const stand = (k) => {
    const on = (step) => (step === k ? 1 : 0);
    const marks = returns.toReversed().map((r) => `${pct(r * RUN)}{opacity:${on(1)}}${pct(Math.min(RUN - 0.001, r * RUN + 0.02))}{opacity:${on(2)}}`).join('');
    doc.css(`@keyframes on${k}{0%{opacity:${on(2)}}${marks}${pct(RUN)},100%{opacity:${on(rest)}}}.on${k}{animation:on${k} ${CYCLE}s step-end infinite}`);
    const ly = cy + k * lh - lh * 0.68;
    doc.add(`<g class="on${k}" opacity="${on(rest)}">${rect(m - 18, ly, barW + 18, lh, C.now)}<path d="M${m - 13} ${r2(ly + lh / 2 - 5)}l8 5-8 5z" fill="${C.deep}"/>${line(k, C.deep)}</g>`);
  };
  stand(1);
  stand(2);

  const frame = (i) => [`day(${shortDate(D.days[i][0])})`, D.days[i][1]];
  const rows = !live ? [['return', '']]
    : live <= 5 ? Array.from({ length: live }, (_, k) => frame(end - k))
      : [frame(end), frame(end - 1), frame(end - 2), [`${formatInt(live - 4)} more`, ''], frame(end - live + 1)];
  const sx = wide ? 400 : m, sy = wide ? cy : 726, sw = wide ? 180 : W - 2 * m;
  rows.forEach(([what, count], k) => {
    const style = k ? mono(13.5) : monoB(13.5), fill = k ? C.white : C.now;
    doc.add(doc.text({ text: what, style, fill }, { x: sx, y: sy + k * 21 }));
    if (count !== '') doc.add(doc.text({ text: String(count), style, fill }, { x: sx + sw, y: sy + k * 21, anchor: 'end' }));
  });
  if (wide) doc.add(rect(m, 410, 132, 38, C.now), doc.text({ text: 'Run it yourself', style: strong(15), fill: C.deep }, { x: m + 66, y: 434, anchor: 'middle' }));
  doc.css('@media (prefers-reduced-motion:reduce){*{animation:none!important}}');
  return doc;
}

// Everything under it: the tech stack, darker the deeper a layer sits, the work, and the load.
export function stack({ fonts, D, W }) {
  const { wide, m } = layout(W), inner = W - 2 * m, half = wide ? (inner - 40) / 2 : inner;
  const doc = new Doc({ width: W, height: 0, theme: { ink: C.white }, fonts, title: 'The other stack' });
  let y = 0;
  // A full-width band: `draw` returns what goes in it and where it ends.
  const band = (fill, drawBand) => {
    const { svg, bottom } = drawBand(y);
    doc.add(rect(0, y, W, bottom - y + 1, fill), svg);
    y = bottom;
  };
  const h2 = (text, x, at, fill, size = 38, max = inner) => doc.text({ text, style: fit(doc, [text], size, max), fill }, { x: x - 1, y: at });
  const para = (text, style, fill, x, at, width, lh) => doc.paragraph({ text, style, fill }, { x, y: at, width, lh });

  band(C.white, (y0) => {
    const p = para(D.intro, body(), C.navy, m, y0 + 104, wide ? 640 : inner, 25);
    return { svg: h2('The other stack', m, y0 + 68, C.blue) + p.svg, bottom: y0 + 104 + p.height + 44 };
  });
  const depths = [[C.pale, C.navy], [C.blue, C.white], [C.navy, C.white]];
  D.tools.forEach((g, i) => band(depths[i % 3][0], (y0) => {
    const ink = depths[i % 3][1], tx = m + 28;
    let svg = doc.text({ text: 'at', style: mono(15), fill: ink }, { x: m, y: y0 + 46 })
      + h2(g.title, tx, y0 + 46, ink, 26, wide ? half - 40 : inner - 28)
      + doc.text({ text: g.meta, style: mono(13), fill: ink }, { x: m, y: y0 + 70 });
    const x = wide ? m + half + 40 : m, first = wide ? y0 + 45 : y0 + 106;
    const main = para(g.items.slice(0, g.primary).join(', '), strong(20), ink, x, first, half, 25);
    const more = para(g.items.slice(g.primary).join(', '), body(15.5), ink, x, first + main.height + 26, half, 23);
    svg += main.svg + more.svg;
    return { svg, bottom: first + main.height + 26 + more.height + 32 };
  }));

  band(C.deep, (y0) => {
    let svg = h2('What runs on it', m, y0 + 74, C.white), top = y0 + 126;
    const cols = wide ? 2 : 1;
    for (let i = 0; i < D.work.length; i += cols) {
      const ends = D.work.slice(i, i + cols).map((w, k) => {
        const x = m + k * (half + 40), p = para(w.body, body(16), C.white, x, top + 28, half, 24);
        svg += h2(w.title, x, top, C.white, 21, half) + p.svg
          + doc.text({ text: w.tags.join(', '), style: mono(12.5), fill: C.pale }, { x, y: top + 28 + p.height + 26 });
        return top + 28 + p.height + 26;
      });
      top = Math.max(...ends) + 50;
    }
    return { svg, bottom: top + 2 };
  });

  band(C.blue, (y0) => {
    let svg = '', at = y0 + 70, bottom = at;
    if (D.hours) {
      const max = Math.max(...D.hours), peak = argmax(D.hours), plotH = 170, slot = half / 24;
      const p = para(`${formatInt(D.commitCount)} commits by hour over 12 months, ${max} of them at ${hourLabel(peak)}. ${D.timezone}, read on ${shortDate(D.commitsAt, { year: true })}.`, body(15.5), C.white, m, at + 28, half, 23);
      const floor = at + 28 + (wide ? 46 : p.height) + 24 + plotH;
      svg += h2(`Peak load: ${hourLabel(peak)}`, m, at, C.white, 28, half) + p.svg;
      D.hours.forEach((v, h) => { if (v) svg += rect(m + h * slot, floor - Math.max(1.5, (v / max) * plotH), slot - 2, Math.max(1.5, (v / max) * plotH), h === peak ? C.now : C.pale); });
      ['00:00', '06:00', '12:00', '18:00'].forEach((text, k) => { svg += doc.text({ text, style: mono(12.5) }, { x: m + k * 6 * slot, y: floor + 20 }); });
      bottom = floor + 20;
      if (!wide) at = bottom + 74;
    }
    if (D.languages.length) {
      const x = wide && D.hours ? m + half + 40 : m, lead = D.languages[0];
      const p = para(`Share by size${D.repos ? ` across ${D.repos} repositories` : ''}, read on ${shortDate(D.languagesAt, { year: true })}.`, body(15.5), C.white, x, at + 28, half, 23);
      svg += h2(`${lead.name}: ${lead.pct}%`, x, at, C.white, 28, half) + p.svg;
      const first = at + 28 + (wide ? 46 : p.height) + 24, bx = x + 142;
      D.languages.forEach((l, i) => {
        const ry = first + i * 32;
        svg += doc.text({ text: l.name, style: strong(15.5) }, { x, y: ry + 16 })
          + doc.text({ text: l.pct ? `${l.pct}%` : '<1%', style: monoB(14) }, { x: x + 100, y: ry + 16 })
          + rect(bx, ry, Math.max(1.5, (l.pct / lead.pct) * (half - 142)), 22, i ? C.pale : C.now);
        bottom = Math.max(bottom, ry + 22);
      });
    }
    return { svg, bottom: bottom + 56 };
  });
  doc.height = y;
  return doc;
}

export function talk({ fonts, D, W }) {
  const { wide, m } = layout(W);
  const doc = new Doc({ width: W, height: 0, theme: { ink: C.deep }, fonts, title: D.contact.word });
  const head = fit(doc, [D.contact.word], 150, W - 2 * m), y = 44 + head.size * 0.78;
  const p = doc.paragraph({ text: D.contact.body, style: body() }, { x: m, y: y + 48, width: W - 2 * m, lh: 25 });
  const ly = y + 48 + p.height + 44, link = strong(24);
  doc.height = ly + 78;
  doc.add(rect(0, 0, W, doc.height, C.now), doc.text({ text: D.contact.word, style: head }, { x: m - (wide ? 6 : 2), y }), p.svg);
  doc.add(doc.text({ text: D.contact.link, style: link }, { x: m, y: ly }), rect(m, ly + 6, doc.measure(D.contact.link, link), 2.5, C.deep));
  doc.add(doc.text({ text: `Read from GitHub up to ${shortDate(D.days.at(-1)[0], { year: true })}`, style: body(14) }, { x: m, y: ly + 44 }));
  return doc;
}
