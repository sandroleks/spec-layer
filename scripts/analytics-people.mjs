/**
 * analytics-people.mjs — people rather than requests, from the rows the proxy
 * already writes. Pure: rows in, tables and weekly records out;
 * analytics-report.mjs does the asking, the printing and the saving.
 *
 * Counting distinct identities overstates free use, for three reasons this
 * module undoes:
 *   - Plugin builds up to 7.0.0 checked the plan once before the saved
 *     license key was read, so each open by a Pro user also wrote `free:`
 *     rows. A free identity that checks its plan within PAIR_SECONDS of a
 *     license is that license's holder, and the two are one person.
 *   - Live checks of the proxy write prose rows under made-up Figma ids. The
 *     plugin checks the plan at every open, so an identity with no quota row
 *     never opened it.
 *   - The maintainer's own accounts, named in an exclude list.
 */

/** How close a free and a license plan check must be to be one open. */
export const PAIR_SECONDS = 3;

/** How long after a limit an activated key is worth showing beside it. */
export const UPGRADE_WINDOW_MINUTES = 30;

/** scripts/smoke-proxy.mjs asks for this library after every deploy; it never existed. */
export const PROBE_LIBRARY = `lib_${'0'.repeat(24)}`;

/** Analytics Engine keeps three months. */
export const RETENTION_DAYS = 92;

const DAY_MS = 86_400_000;
/** What an id is shown as, and enough of it to put in the exclude list. */
export const SHORT_ID_CHARS = 14;
const MIN_EXCLUDE_CHARS = 10;

const LIMITS = { prose: 'ai', publish: 'publishes' };

/** `2026-12-23 14:32:45`, which the SQL API answers in UTC, as milliseconds. */
export function toMs(at) {
  return Date.parse(`${String(at).replace(' ', 'T')}Z`);
}

/** The Monday, in UTC, of the week a moment falls in: `2026-12-21`. */
export function weekOf(ms) {
  const date = new Date(ms);
  const sinceMonday = (date.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - sinceMonday)).toISOString().slice(0, 10);
}

/**
 * The exclude list: one identity, or its first ten characters or more, per
 * line, and `#` starts a comment. A shorter or misspelled entry is refused,
 * because `free:` alone would leave everyone out.
 */
export function parseExclude(text) {
  const entries = text.split('\n').map((line) => line.replace(/#.*/, '').trim()).filter(Boolean);
  for (const entry of entries) {
    if (!/^(free|lic):[0-9a-f]+$/.test(entry) || entry.length < MIN_EXCLUDE_CHARS) {
      throw new Error(`exclude list: "${entry}" is not an identity such as free:0123456789`);
    }
  }
  return entries;
}

/** free identity -> the license whose holder it is. Two licenses in reach is no answer. */
export function pairIdentities(rows) {
  const checks = rows.filter((r) => r.route === 'quota' && r.id).map((r) => ({ id: r.id, ms: toMs(r.at) }));
  const licenses = checks.filter((c) => c.id.startsWith('lic:'));
  const votes = new Map();
  for (const check of checks) {
    if (!check.id.startsWith('free:')) continue;
    const near = new Set(licenses.filter((l) => Math.abs(l.ms - check.ms) <= PAIR_SECONDS * 1000).map((l) => l.id));
    if (near.size !== 1) continue;
    const [license] = near;
    const tally = votes.get(check.id) ?? new Map();
    tally.set(license, (tally.get(license) ?? 0) + 1);
    votes.set(check.id, tally);
  }
  const pairs = new Map();
  for (const [free, tally] of votes) {
    pairs.set(free, [...tally].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]);
  }
  return pairs;
}

const isPublished = (row) => row.route === 'publish' && row.outcome === 'ok' && row.kind !== 'dry_run';
const isLimit = (row) => (row.route === 'publish' && row.outcome === 'library_limit') || row.outcome === 'quota_exhausted';

/**
 * The rows with a person on each, and what was left out. `rows` need `at`,
 * `id`, `route`, `outcome`, `kind`, `subject`, `requests` and `count`, one or
 * more requests each. A pull carries no identity: it stays when its library
 * is not an excluded person's.
 */
export function resolvePeople(rows, exclude = []) {
  const pairs = pairIdentities(rows);
  const personOf = (id) => pairs.get(id) ?? id;
  const matches = (id) => exclude.some((entry) => id.startsWith(entry));
  const ids = new Set(rows.map((r) => r.id).filter(Boolean));
  const own = new Set([...ids].filter(matches).map(personOf));
  // Excluding a license excludes its free halves with it, and the reverse.
  const opened = new Set(rows.filter((r) => r.route === 'quota' && r.id).map((r) => personOf(r.id)));
  const people = new Set([...ids].map(personOf));
  const neverOpened = [...people].filter((p) => !opened.has(p) && !own.has(p));
  const kept = rows
    .filter((r) => r.id && opened.has(personOf(r.id)) && !own.has(personOf(r.id)))
    .map((r) => ({ ...r, ms: toMs(r.at), person: personOf(r.id) }));
  const ownLibraries = new Set(rows.filter((r) => r.id && r.subject && isPublished(r) && own.has(personOf(r.id))).map((r) => r.subject));
  const pulls = rows
    .filter((r) => r.route === 'pull' && r.outcome === 'ok' && r.subject && r.subject !== PROBE_LIBRARY && !ownLibraries.has(r.subject))
    .map((r) => ({ ...r, ms: toMs(r.at) }));
  // Any activation, an excluded person's too: the key can be tried on an account that is not excluded.
  const activations = rows.filter((r) => r.route === 'activate' && r.kind === 'active').map((r) => toMs(r.at)).sort((a, b) => a - b);
  return { rows: kept, pulls, activations, left: { own: own.size, neverOpened: neverOpened.length, merged: pairs.size } };
}

const total = (rows, column) => rows.reduce((sum, r) => sum + Number(r[column] ?? 0), 0);
const distinct = (rows, column) => new Set(rows.map((r) => r[column])).size;

/** One record per week with anything in it, oldest first. New means not seen earlier in the rows given. */
export function weeklyPeople({ rows, pulls }) {
  const firstWeek = new Map();
  const weeks = new Map();
  const at = (week) => {
    if (!weeks.has(week)) weeks.set(week, { rows: [], pulls: [] });
    return weeks.get(week);
  };
  for (const row of [...rows].sort((a, b) => a.ms - b.ms)) {
    const week = weekOf(row.ms);
    if (!firstWeek.has(row.person)) firstWeek.set(row.person, week);
    at(week).rows.push(row);
  }
  for (const pull of pulls) at(weekOf(pull.ms)).pulls.push(pull);
  return [...weeks].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([week, w]) => {
    const people = [...new Set(w.rows.map((r) => r.person))];
    const fresh = people.filter((p) => firstWeek.get(p) === week).length;
    const ai = w.rows.filter((r) => r.route === 'prose' && r.outcome === 'ok');
    const published = w.rows.filter(isPublished);
    return {
      week,
      people: people.length,
      new: fresh,
      returning: people.length - fresh,
      pro: people.filter((p) => p.startsWith('lic:')).length,
      used_ai: distinct(ai, 'person'),
      generations: total(ai, 'count'),
      publishers: distinct(published, 'person'),
      publishes: total(published, 'requests'),
      pulls: total(w.pulls, 'requests'),
      limit_hits: total(w.rows.filter(isLimit), 'requests'),
    };
  });
}

function perPerson(rows) {
  const people = new Map();
  for (const row of rows) people.set(row.person, [...(people.get(row.person) ?? []), row]);
  return [...people].map(([person, own]) => ({
    person,
    rows: own,
    days: new Set(own.map((r) => new Date(r.ms).toISOString().slice(0, 10))).size,
    first: Math.min(...own.map((r) => r.ms)),
    last: Math.max(...own.map((r) => r.ms)),
  }));
}

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The people tables, in the shape analytics-report.mjs prints a section. */
export function peopleSections(resolved) {
  const { rows, pulls, activations } = resolved;
  const people = perPerson(rows);
  const share = (n) => (people.length === 0 ? '' : `${Math.round((n / people.length) * 100)}%`);
  const step = (label, test) => {
    const n = people.filter(test).length;
    return { step: label, people: n, share: share(n) };
  };
  const pulled = new Set(pulls.map((p) => p.subject));
  const did = (test) => (p) => p.rows.some(test);
  const bucket = (label, min, max) => step(label, (p) => p.days >= min && p.days <= max);
  const limits = rows.filter(isLimit).sort((a, b) => a.ms - b.ms).map((r) => {
    const next = activations.find((ms) => ms >= r.ms && ms - r.ms <= UPGRADE_WINDOW_MINUTES * 60_000);
    return {
      day: day(r.ms),
      person: r.person.slice(0, SHORT_ID_CHARS),
      limit: r.outcome === 'library_limit' ? 'libraries' : LIMITS[r.route] ?? r.route,
      pro_key_after: next === undefined ? 'no' : `${Math.max(1, Math.round((next - r.ms) / 60_000))} min`,
    };
  });
  return [
    {
      id: 'people_weekly', title: 'People by week (weeks start Monday, UTC)',
      columns: ['week', 'people', 'new', 'returning', 'pro', 'used_ai', 'publishers', 'pulls', 'limit_hits'],
      rows: weeklyPeople(resolved),
    },
    {
      id: 'funnel', title: 'How far people get', columns: ['step', 'people', 'share'],
      rows: [
        step('Opened the plugin', () => true),
        step('Used AI writing', did((r) => r.route === 'prose' && r.outcome === 'ok')),
        step('Published a library', did(isPublished)),
        step('Had a library pulled', did((r) => isPublished(r) && pulled.has(r.subject))),
        step('Hit a plan limit', did(isLimit)),
        step('Used a Pro key', (p) => p.person.startsWith('lic:')),
      ],
    },
    {
      id: 'return', title: 'On how many days each person was seen', columns: ['step', 'people', 'share'],
      rows: [bucket('1 day', 1, 1), bucket('2 or 3 days', 2, 3), bucket('4 or more', 4, Infinity)],
    },
    {
      id: 'limits', title: `Plan limits hit, and whether any Pro key was activated within ${UPGRADE_WINDOW_MINUTES} minutes`,
      columns: ['day', 'person', 'limit', 'pro_key_after'], rows: limits,
    },
    {
      id: 'most_active', title: 'Most active people (add an id to the exclude list if it is yours)',
      columns: ['person', 'days', 'first', 'last', 'generations', 'publishes'],
      rows: [...people].sort((a, b) => b.days - a.days || b.last - a.last).slice(0, 10).map((p) => ({
        person: p.person.slice(0, SHORT_ID_CHARS), days: p.days, first: day(p.first), last: day(p.last),
        generations: total(p.rows.filter((r) => r.route === 'prose' && r.outcome === 'ok'), 'count'),
        publishes: total(p.rows.filter(isPublished), 'requests'),
      })),
    },
  ];
}

/** Plugin events per week and name: `{ '2026-12-21': { doc_build: { events, installs } } }`. */
export function weeklyEvents(rows) {
  const weeks = {};
  for (const row of rows) {
    const events = (weeks[weekOf(toMs(row.at))] ??= {});
    const entry = (events[row.event] ??= { events: 0, ids: new Set() });
    entry.events += Number(row.events);
    entry.ids.add(row.install);
  }
  for (const events of Object.values(weeks)) {
    for (const [name, entry] of Object.entries(events)) events[name] = { events: entry.events, installs: entry.ids.size };
  }
  return weeks;
}

/**
 * The saved history with these weeks merged in: counts only, never an
 * identity, so nothing here outlives the three months the proxy README
 * promises for one. A finished week is frozen once saved, because its new and
 * returning split needs the weeks before it, and those expire. `resave`
 * rewrites it while Analytics Engine still holds all of it (after the exclude
 * list changed, say). A week already partly expired is saved only when
 * nothing better was, and stays marked incomplete.
 */
export function mergeHistory(saved, { people, events, now, resave = false }) {
  const weeks = new Map((saved?.weeks ?? []).map((w) => [w.week, w]));
  const names = new Set([...people.map((w) => w.week), ...Object.keys(events)]);
  const empty = {
    people: 0, new: 0, returning: 0, pro: 0, used_ai: 0, generations: 0, publishers: 0, publishes: 0, pulls: 0, limit_hits: 0,
  };
  for (const week of names) {
    const start = Date.parse(`${week}T00:00:00Z`);
    const retained = start >= now - RETENTION_DAYS * DAY_MS;
    const complete = retained && start + 7 * DAY_MS <= now;
    const before = weeks.get(week);
    if (before && (!retained || (before.complete && !resave))) continue;
    weeks.set(week, { week, complete, ...empty, ...people.find((w) => w.week === week), events: events[week] ?? {} });
  }
  return { version: 1, weeks: [...weeks.values()].sort((a, b) => (a.week < b.week ? -1 : 1)) };
}
