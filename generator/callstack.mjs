// The year as a program that is still running: today's numbers, for callstack.html and the README.

import { readFile } from 'node:fs/promises';
import { DISPLAY } from './cards/plates.mjs';

export function callstackData({ s, data, langItems, config }) {
  let depth = 0;
  const days = s.days.map(([d, c]) => [d, c, (depth = c ? depth + 1 : 0)]);
  // Today may still be empty; the streak is alive, so the run is paused on yesterday.
  if (s.current.length && !days.at(-1)[1]) days.pop();
  return {
    login: config.login,
    name: `${config.name.first} ${config.name.last}`,
    role: config.role,
    linkedin: config.linkedin,
    timezone: config.timezone.label,
    intro: config.hero.intro,
    work: config.work,
    tools: config.tools.filter((g) => g.items),
    contact: config.contact,
    days,
    windowDays: s.windowDays,
    current: s.current,
    longest: s.longest,
    hours: s.hours,
    commitCount: s.commitCount,
    commitsAt: data.commits?.at?.slice(0, 10),
    languages: langItems.map((l) => ({ name: DISPLAY[l.name] || l.name, pct: l.pct })),
    languagesAt: data.languages?.at?.slice(0, 10),
    repos: data.languages?.repos,
  };
}

export async function callstack(page) {
  const html = await readFile(new URL('./callstack.html', import.meta.url), 'utf8');
  return html.replace('__DATA__', () => JSON.stringify(page).replace(/</g, '\\u003c'));
}
