import { describe, expect, it } from 'vitest';
import {
  PROBE_LIBRARY, mergeHistory, pairIdentities, parseExclude, peopleSections, resolvePeople, weekOf, weeklyEvents, weeklyPeople,
} from './analytics-people.mjs';

type Row = {
  at: string; id: string; route: string; outcome: string; kind: string; subject: string; requests: number; count: number;
};
const row = (at: string, id: string, route: string, extra: Partial<Row> = {}): Row => ({
  at, id, route, outcome: 'ok', kind: '', subject: '', requests: 1, count: 0, ...extra,
});

// Synthetic identities, the shape the proxy hashes to.
const ANA = `free:${'a'.repeat(64)}`;
const BEN = `free:${'b'.repeat(64)}`;
const CAL = `free:${'c'.repeat(64)}`;
const KEY = `lic:${'d'.repeat(64)}`;
const OTHER_KEY = `lic:${'e'.repeat(64)}`;
const LIB = `lib_${'1'.repeat(24)}`;

const table = (rows: Row[], id: string, exclude: string[] = []) =>
  peopleSections(resolvePeople(rows, exclude)).find((s) => s.id === id)!.rows as Array<Record<string, unknown>>;

describe('weekOf', () => {
  it('names the Monday in UTC', () => {
    expect(weekOf(Date.parse('2026-12-21T00:00:00Z'))).toBe('2026-12-21');
    expect(weekOf(Date.parse('2026-12-27T23:59:59Z'))).toBe('2026-12-21');
    expect(weekOf(Date.parse('2027-01-01T12:00:00Z'))).toBe('2026-12-28');
  });
});

describe('pairIdentities', () => {
  it('takes a free plan check beside a license check as the same person', () => {
    expect(pairIdentities([row('2026-12-01 10:00:00', ANA, 'quota'), row('2026-12-01 10:00:02', KEY, 'quota')])).toEqual(new Map([[ANA, KEY]]));
  });

  it('does not pair checks further apart, other routes, or a check beside two licenses', () => {
    expect(pairIdentities([row('2026-12-01 10:00:00', ANA, 'quota'), row('2026-12-01 10:00:04', KEY, 'quota')]).size).toBe(0);
    expect(pairIdentities([row('2026-12-01 10:00:00', ANA, 'quota'), row('2026-12-01 10:00:00', KEY, 'publish')]).size).toBe(0);
    expect(pairIdentities([
      row('2026-12-01 10:00:00', ANA, 'quota'), row('2026-12-01 10:00:01', KEY, 'quota'), row('2026-12-01 10:00:01', OTHER_KEY, 'quota'),
    ]).size).toBe(0);
  });
});

describe('resolvePeople', () => {
  const rows = [
    row('2026-12-01 10:00:00', ANA, 'quota'), row('2026-12-01 10:00:01', KEY, 'quota'),
    row('2026-12-01 11:00:00', BEN, 'quota'),
    row('2026-12-01 12:00:00', CAL, 'prose', { count: 1 }),
  ];

  it('counts a Pro user once and leaves out an identity that never opened the plugin', () => {
    const { rows: kept, left } = resolvePeople(rows);
    expect(new Set(kept.map((r) => r.person))).toEqual(new Set([KEY, BEN]));
    expect(left).toEqual({ own: 0, neverOpened: 1, merged: 1 });
  });

  it('excludes both halves of a person from either one', () => {
    for (const entry of [ANA.slice(0, 14), KEY.slice(0, 14)]) {
      const { rows: kept, left } = resolvePeople(rows, [entry]);
      expect(new Set(kept.map((r) => r.person))).toEqual(new Set([BEN]));
      expect(left.own).toBe(1);
    }
  });

  it('drops the deploy probe and pulls of an excluded person’s library', () => {
    const pull = (subject: string) => row('2026-12-01 13:00:00', '', 'pull', { subject });
    const all = [...rows, row('2026-12-01 10:05:00', KEY, 'publish', { subject: LIB, kind: 'created' }), pull(LIB), pull(PROBE_LIBRARY)];
    expect(resolvePeople(all).pulls.map((p) => p.subject)).toEqual([LIB]);
    expect(resolvePeople(all, [KEY]).pulls).toEqual([]);
  });
});

describe('parseExclude', () => {
  it('reads one identity a line and skips comments', () => {
    expect(parseExclude('# mine\nfree:0123456789 # laptop\n\nlic:abcdef0123\n')).toEqual(['free:0123456789', 'lic:abcdef0123']);
  });
  it('refuses an entry that could match everyone', () => {
    expect(() => parseExclude('free:')).toThrow('not an identity');
    expect(() => parseExclude('free:ab')).toThrow('not an identity');
    expect(() => parseExclude('someone')).toThrow('not an identity');
  });
});

describe('the tables', () => {
  const rows = [
    row('2026-12-01 10:00:00', ANA, 'quota'),
    row('2026-12-01 10:01:00', ANA, 'prose', { count: 1 }),
    row('2026-12-01 10:02:00', ANA, 'publish', { kind: 'dry_run', subject: LIB }),
    row('2026-12-08 09:00:00', ANA, 'quota'),
    row('2026-12-08 09:01:00', ANA, 'publish', { kind: 'created', subject: LIB }),
    row('2026-12-08 09:05:00', '', 'pull', { subject: LIB, requests: 3 }),
    row('2026-12-08 11:00:00', BEN, 'quota'),
    row('2026-12-08 11:01:00', BEN, 'publish', { outcome: 'library_limit' }),
    row('2026-12-08 11:08:00', KEY, 'activate', { kind: 'active' }),
    row('2026-12-09 11:00:00', BEN, 'prose', { outcome: 'quota_exhausted' }),
  ];

  it('splits each week into new and returning people', () => {
    expect(weeklyPeople(resolvePeople(rows))).toEqual([
      { week: '2026-11-30', people: 1, new: 1, returning: 0, pro: 0, used_ai: 1, generations: 1, publishers: 0, publishes: 0, pulls: 0, limit_hits: 0 },
      { week: '2026-12-07', people: 2, new: 1, returning: 1, pro: 0, used_ai: 0, generations: 0, publishers: 1, publishes: 1, pulls: 3, limit_hits: 2 },
    ]);
  });

  it('counts how far people get, a dry run never being a publish', () => {
    expect(table(rows, 'funnel').map((r) => [r.step, r.people, r.share])).toEqual([
      ['Opened the plugin', 2, '100%'], ['Used AI writing', 1, '50%'], ['Published a library', 1, '50%'],
      ['Had a library pulled', 1, '50%'], ['Hit a plan limit', 1, '50%'], ['Used a Pro key', 0, '0%'],
    ]);
    expect(table(rows.slice(0, 3), 'funnel')[2].people).toBe(0);
    expect(table(rows, 'return').map((r) => r.people)).toEqual([0, 2, 0]);
  });

  it('shows a limit with the key activated after it, and only one soon after', () => {
    expect(table(rows, 'limits')).toEqual([
      { day: '2026-12-08', person: BEN.slice(0, 14), limit: 'libraries', pro_key_after: '7 min' },
      { day: '2026-12-09', person: BEN.slice(0, 14), limit: 'ai', pro_key_after: 'no' },
    ]);
  });

  it('answers with empty tables when there is nothing', () => {
    expect(table([], 'people_weekly')).toEqual([]);
    expect(table([], 'funnel')[0]).toEqual({ step: 'Opened the plugin', people: 0, share: '' });
  });
});

describe('the saved history', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  const week = (name: string, people: number) => ({ ...weeklyPeople(resolvePeople([row(`${name} 10:00:00`, ANA, 'quota')]))[0], people });

  it('counts events and installs per week, and keeps no id', () => {
    const events = weeklyEvents([
      { at: '2026-12-21 00:00:00', event: 'doc_build', install: 'inst_a', events: 2 },
      { at: '2026-12-22 00:00:00', event: 'doc_build', install: 'inst_a', events: 1 },
      { at: '2026-12-22 00:00:00', event: 'doc_build', install: 'inst_b', events: 1 },
    ]);
    expect(events).toEqual({ '2026-12-21': { doc_build: { events: 4, installs: 2 } } });
    const saved = JSON.stringify(mergeHistory(null, { people: [week('2026-12-21', 1)], events, now }));
    expect(saved).not.toMatch(/inst_|free:|lic:/);
  });

  it('freezes a finished week, rewrites the running one, and rewrites both on resave', () => {
    const saved = mergeHistory(null, { people: [week('2026-12-14', 5), week('2026-12-21', 1)], events: {}, now });
    expect(saved.weeks.map((w) => [w.week, w.people, w.complete])).toEqual([['2026-12-14', 5, true], ['2026-12-21', 1, false]]);
    const next = { people: [week('2026-12-14', 9), week('2026-12-21', 2)], events: {}, now };
    expect(mergeHistory(saved, next).weeks.map((w) => w.people)).toEqual([5, 2]);
    expect(mergeHistory(saved, { ...next, resave: true }).weeks.map((w) => w.people)).toEqual([9, 2]);
  });

  it('never replaces a saved week with what is left of an expired one', () => {
    const later = Date.parse('2027-03-20T12:00:00Z');
    const saved = mergeHistory(null, { people: [week('2026-12-14', 5)], events: {}, now });
    const partial = { people: [week('2026-12-14', 1)], events: {}, now: later, resave: true };
    expect(mergeHistory(saved, partial).weeks.map((w) => w.people)).toEqual([5]);
    expect(mergeHistory(null, partial).weeks.map((w) => [w.people, w.complete])).toEqual([[1, false]]);
  });
});
