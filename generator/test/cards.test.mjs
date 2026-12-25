// Smoke test: every card renders offline, in both themes, with no NaN, no
// "undefined" and balanced groups. (Text overflow is checked at build time,
// where the real font metrics are available.)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { config } from '../config.mjs';
import { themes } from '../lib/theme.mjs';
import { FontKit } from '../lib/fonts.mjs';
import { summarize, languageShares } from '../lib/stats.mjs';
import { hero, section, work, workRowHeight, tools, lately, toolsRowHeight, contact } from '../cards/editorial.mjs';
import { output, rhythm, streak, languages } from '../cards/plates.mjs';
import { callstack, callstackData } from '../callstack.mjs';
import * as readme from '../cards/readme.mjs';

const fonts = await new FontKit().load({ offline: true });

const t0 = Date.parse('2025-09-28T00:00:00Z');
const data = {
  calendar: {
    days: Array.from({ length: 371 }, (_, i) => [new Date(t0 + i * 86400000).toISOString().slice(0, 10), (i * 7) % 5]),
    lastYearTotal: 742,
  },
  languages: { perLanguage: [{ name: 'TypeScript', bytes: 9 }, { name: 'C#', bytes: 6 }, { name: 'TSQL', bytes: 1 }], repos: 3, at: '2026-10-03T00:00:00.000Z' },
  commits: { hours: Array.from({ length: 24 }, (_, h) => (h * 5) % 11), weekdays: [3, 4, 5, 6, 7, 2, 9], total: 36, at: '2026-10-03T00:00:00.000Z' },
};
const s = summarize(data);
const toolsGroup = config.tools.find((g) => !g.entries);
const latelyGroup = config.tools.find((g) => g.entries);

const makers = {
  hero: (theme) => hero({ theme, fonts, config }),
  section: (theme) => section({ theme, fonts, section: config.sections.work }),
  work: (theme) => work({ theme, fonts, item: config.work[0], index: 0, height: workRowHeight(config.work, fonts) }),
  tools: (theme) => tools({ theme, fonts, group: toolsGroup, index: 0, height: toolsRowHeight(config.tools, fonts) }),
  lately: (theme) => lately({ theme, fonts, group: latelyGroup, height: toolsRowHeight(config.tools, fonts) }),
  contact: (theme) => contact({ theme, fonts, config }),
  output: (theme) => output({ theme, fonts, s }),
  rhythm: (theme) => rhythm({ theme, fonts, s, tzLabel: 'UTC−6' }),
  rhythmWithoutHours: (theme) => rhythm({ theme, fonts, s: { ...s, hours: null }, tzLabel: 'UTC−6' }),
  streak: (theme) => streak({ theme, fonts, s }),
  streakBroken: (theme) => streak({ theme, fonts, s: { ...s, current: { length: 0, start: null, end: null } } }),
  languages: (theme) => languages({ theme, fonts, items: languageShares(data.languages.perLanguage), repos: 3 }),
};

const D = callstackData({ s, data, langItems: languageShares(data.languages.perLanguage), config });
const idle = { ...D, current: { length: 0 }, hours: null };
for (const name of ['run', 'stack', 'talk']) {
  makers[`readme-${name}`] = () => readme[name]({ fonts, D, W: readme.WIDE });
  makers[`readme-${name}-narrow`] = () => readme[name]({ fonts, D: idle, W: readme.NARROW });
}

for (const [name, make] of Object.entries(makers)) {
  for (const theme of ['light', 'dark']) {
    test(`${name} renders in ${theme}`, async () => {
      const svg = await (await make(themes[theme])).render();
      assert.match(svg, /^<svg [^>]*viewBox="0 0 \d+ \d+"/);
      assert.ok(svg.trimEnd().endsWith('</svg>'));
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
      // Every opened group is closed.
      assert.equal((svg.match(/<g[ >]/g) || []).length, (svg.match(/<\/g>/g) || []).length);
    });
  }
}

test('a streak past 100 days shows in full, on the card and on the call stack', async () => {
  // 171 active days in a row, and a today that is still empty.
  const days = [...data.calendar.days.map(([d], i) => [d, i < 200 ? 0 : 1]), ['2026-10-04', 0]];
  const long = summarize({ ...data, calendar: { days } });
  const svg = await (await streak({ theme: themes.dark, fonts, s: long })).render();
  assert.match(svg, /<title>Current streak 171 days/);
  assert.equal((svg.match(/class="odo"/g) || []).length, 3);

  const D = callstackData({ s: long, data, langItems: languageShares(data.languages.perLanguage), config });
  assert.match(await readme.run({ fonts, D, W: readme.WIDE }).render(), /<title>171 calls deep, no return yet\.<\/title>/);
  const html = await callstack(D);
  const page = JSON.parse(html.match(/id="data">(.*)<\/script>/)[1]);
  assert.deepEqual(page.days.at(-1), ['2026-10-03', 1, 171]);
  assert.equal(page.current.length, 171);
  new vm.Script(html.match(/<script>([\s\S]*)<\/script>/)[1]); // throws if the page's script does not parse
});

test('every image the README shows is one the build writes', async () => {
  const text = await readFile(new URL('../../README.md', import.meta.url), 'utf8');
  const shown = [...text.matchAll(/\/output\/([\w-]+)\.svg/g)].map((m) => m[1]);
  assert.deepEqual(shown.sort(), ['run', 'stack', 'talk'].flatMap((n) => [`readme-${n}`, `readme-${n}-narrow`]).sort());
});

test('the profile describes kinds of work, never the structure of a private system', () => {
  const text = JSON.stringify(config).toLowerCase();
  assert.doesNotMatch(text, /\bmodules?\b/);
  assert.doesNotMatch(text, /\d[\d,+~]*\s*(screens|users|people use|tests)\b/);
});

test('wrapping honours no-break spaces and forced breaks', () => {
  const style = { v: 'NS', size: 10, track: 0 };
  const lines = fonts.wrap([{ text: 'one two\nthree four', style }], 1000);
  assert.deepEqual(lines.map((l) => l.map((w) => w.text).join('')), ['one two', 'three four']);
  const narrow = fonts.wrap([{ text: 'aa bb cc', style }], 30);
  assert.deepEqual(narrow.map((l) => l.map((w) => w.text).join('')), ['aa', 'bb cc']);
});
