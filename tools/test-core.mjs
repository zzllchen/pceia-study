// Tests the study logic. Usage: node tools/test-core.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { module: { exports: {} } };
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/core.js'), 'utf8'), ctx);
const C = ctx.module.exports;
let n = 0; const test = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const plain = x => JSON.parse(JSON.stringify(x));

const chs = { ch00: ['A', 18], ch01: ['A', 37], ch02: ['A', 75], ch03: ['A', 65], ch04: ['A', 45], ch05: ['A', 36], ch06: ['A', 55], ch07: ['B', 80], ch08: ['B', 45], ch09: ['B', 45], ch10: ['B', 45] };
const bank = Object.entries(chs).flatMap(([ch, [part, k]]) => Array.from({ length: k }, (_, i) => ({ id: `${ch}-${String(i + 1).padStart(3, '0')}`, ch, part, a: i % 4, kind: i % 5 ? 'direct' : 'roman' })));
const by = new Map(bank.map(q => [q.id, q])), ids = new Set(by.keys());
const chapters = Object.entries(chs).map(([id, [part, k]]) => ({ id, part, n: k, secs: ['1', '2'], ids: bank.filter(q => q.ch === id).map(q => q.id) }));
const T0 = new Date(2026, 11, 26, 9).getTime();

for (const [k, want] of [['full', { A: 50, B: 50 }], ['a', { A: 50 }], ['b', { B: 50 }], ['mini', { A: 10, B: 10 }]])
  test(`paper ${k} has the right split and no repeats, 200 seeds`, () => {
    for (let s = 0; s < 200; s++) {
      const p = C.paper(k, bank, C.blank(), C.rng(s)); assert.equal(new Set(p.map(q => q.id)).size, C.PAPERS[k].n);
      const g = {}; p.forEach(q => g[q.part] = (g[q.part] || 0) + 1); assert.deepEqual(g, want);
    }
  });
test('past-topics paper: only tagged questions while there are enough, still full when there are not', () => {
  const tag = k => bank.map((q, i) => i % k ? q : { ...q, past: ['M1'] });
  for (let s = 0; s < 50; s++) { const p = C.paper('past', tag(3), C.blank(), C.rng(s)); assert.equal(new Set(p.map(q => q.id)).size, 100); assert.ok(p.every(q => q.past)); assert.equal(p.filter(q => q.part === 'A').length, 50); }
  const few = C.paper('past', tag(9), C.blank(), C.rng(1)); assert.equal(few.length, 100); assert.equal(few.filter(q => q.past).length, tag(9).filter(q => q.past).length);
});
test('full paper follows the chapter mix', () => { const g = {}; C.paper('full', bank, C.blank(), C.rng(1)).forEach(q => g[q.ch] = (g[q.ch] || 0) + 1); assert.deepEqual(g, plain({ ...C.MIX.A, ...C.MIX.B })); });
test('a paper still fills when a chapter is short', () => { const small = bank.filter(q => q.ch !== 'ch08' || q.id < 'ch08-004'); assert.equal(C.paper('b', small, C.blank(), C.rng(2)).length, 50); });
test('unseen questions come first', () => { const s = C.blank(); bank.filter(q => q.ch === 'ch09').slice(0, 35).forEach(q => C.record(s, q.id, true, T0)); const p = C.paper('b', bank, s, C.rng(3)).filter(q => q.ch === 'ch09'); assert.ok(p.every(q => !s.q[q.id])); });
test('shuffled options stay a permutation; roman keeps order', () => { for (let s = 0; s < 100; s++) for (const i of C.makeItems(bank.slice(0, 10), C.rng(s))) { assert.deepEqual(plain(i.ord).sort(), [0, 1, 2, 3]); if (by.get(i.id).kind === 'roman') assert.deepEqual(plain(i.ord), [0, 1, 2, 3]); } });
test('wrong book: in on a miss, out after two right in a row, a miss resets', () => {
  const s = C.blank(), id = 'ch01-001';
  C.record(s, id, true, T0); assert.ok(!(id in s.wrong)); C.record(s, id, false, T0); assert.equal(s.wrong[id], 0);
  C.record(s, id, true, T0); assert.equal(s.wrong[id], 1); C.record(s, id, false, T0); assert.equal(s.wrong[id], 0);
  C.record(s, id, true, T0); C.record(s, id, true, T0); assert.ok(!(id in s.wrong)); assert.deepEqual(plain(s.q[id]), [6, 4, 1, T0]);
});
test('smart set: right size, no repeats, includes due mistakes, not ones just missed', () => {
  const s = C.blank(); for (let i = 1; i <= 6; i++) C.record(s, `ch01-00${i}`, false, T0); C.record(s, 'ch01-009', false, T0 + 3600000);
  const p = C.smart(bank, s, 20, T0 + 3600000 + 1000, C.rng(5)); assert.equal(p.length, 20); assert.equal(new Set(p.map(q => q.id)).size, 20);
  assert.equal(p.filter(q => q.id in s.wrong).length, 6); assert.ok(!p.some(q => q.id === 'ch01-009'));
  assert.equal(C.smart(bank, C.blank(), 20, T0, C.rng(5)).length, 20);
});
test('smart set still fills when nearly everything is done', () => { const s = C.blank(); bank.forEach((q, i) => C.record(s, q.id, i % 9 > 0, T0)); assert.equal(C.smart(bank, s, 20, T0 + 1000, C.rng(6)).length, 20); });
test('score, blanks and the 50% line', () => {
  const items = bank.filter(q => q.part === 'B').slice(0, 10).map((q, i) => ({ id: q.id, ord: [0, 1, 2, 3], pick: i < 5 ? q.a : i < 8 ? (q.a + 1) % 4 : -1 }));
  const r = C.score(items, by); assert.equal(r.score, 5); assert.equal(r.blank, 2); assert.equal(r.pass, true); items[0].pick = -1; assert.equal(C.score(items, by).pass, false);
});
test('dates: local days, month and year ends', () => { assert.equal(C.daysBetween('2026-12-26', '2027-01-04'), 9); assert.equal(C.dayKey(new Date(2026, 11, 31, 23, 59).getTime()), '2026-12-31'); assert.equal(C.dayKey(new Date(2027, 0, 1, 0, 1).getTime()), '2027-01-01'); });
const live = (left, miss = []) => {   // she does every task, except on the days in miss
  const s = C.blank(); s.exam = C.dayKey(T0 + left * C.DAY); const seen = new Set(), days = [];
  for (let d = 0; d < left; d++) {
    const now = T0 + d * C.DAY, p = C.makePlan(s, chapters, now); assert.ok(p.tasks.length, `day ${d} of ${left} has no tasks`); days.push(p.tasks);
    if (miss.includes(d)) continue;
    for (const t of p.tasks) if (t.t === 'read') { seen.add(t.ch); s.read[t.ch] = { 1: 1, 2: 1 }; } else if (t.t === 'drill') { seen.add(t.ch); const c = chapters.find(c => c.id === t.ch); c.ids.slice(0, t.n).forEach(id => C.record(s, id, true, now)); } else if (t.t === 'mock') s.mocks.push({ t: now, score: 60, n: 100 }); else if (t.t === 'setup') s.setup = 1;
  }
  return { seen, days };
};
const load = tasks => tasks.reduce((a, t) => a + (t.t === 'drill' || t.t === 'wrong' ? t.n : 0), 0), has = (tasks, k) => tasks.some(t => t.t === k);
test('plan covers every chapter, with one full mock, and never swamps a day', () => {
  for (const left of [2, 3, 4, 5, 6, 7, 9, 10, 20]) {
    const { seen, days } = live(left); assert.equal(seen.size, 11, `${left} days: only ${seen.size} chapters planned`);
    assert.ok(days.some(d => has(d, 'mock')), `${left} days: no full mock`); assert.ok(has(days.at(-1), 'sheet'), 'the eve has the key points');
    for (const [i, d] of days.entries()) assert.ok(load(d) <= 125, `${left} days, day ${i}: ${load(d)} questions`);
    if (left >= 4) assert.ok(!has(days.at(-1), 'mock') && !has(days.at(-1), 'read'), `${left} days: the eve should be light`);
  }
});
test('plan recovers after missed days', () => { for (const [left, miss] of [[5, [1, 2]], [5, [0, 1]], [9, [2, 3, 4, 5]]]) { const { days } = live(left, miss); for (const d of days) { assert.ok(load(d) <= 125, load(d) + ' questions'); assert.ok(d.length <= 15, d.length + ' tasks'); } } });
test('the exam browser check stays on the list until it is ticked, and comes first when time is short', () => {
  const s = C.blank(); assert.ok(!has(C.makePlan(s, chapters, T0).tasks, 'setup'));
  s.exam = C.dayKey(T0 + 5 * C.DAY); assert.equal(C.makePlan(s, chapters, T0).tasks.at(-1).t, 'setup'); assert.equal(C.makePlan(s, chapters, T0 + 3 * C.DAY).tasks[0].t, 'setup'); assert.equal(C.makePlan(s, chapters, T0 + 4 * C.DAY).tasks[0].t, 'setup');
  assert.equal(C.taskDone(s, { t: 'setup' }, chapters, T0), false); s.setup = 1; assert.equal(C.taskDone(s, { t: 'setup' }, chapters, T0), true); assert.ok(!has(C.makePlan(s, chapters, T0).tasks, 'setup'));
  assert.equal(C.clean({ setup: 1 }, ids).setup, 1); assert.equal(C.clean({ setup: 'x' }, ids).setup, 0);
});
test('exam days follow the Aii calendar', () => {
  assert.deepEqual(plain(C.examDays(new Date(2026, 11, 25, 23, 30).getTime(), 10)), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09']);
  assert.equal(C.examDays(new Date(2027, 0, 21, 8).getTime(), 1)[0], '2027-01-23');
});
test('level comes from first tries, so redoing does not flatter', () => {
  const s = C.blank(), a = bank.filter(q => q.part === 'A').slice(0, 40); a.forEach((q, i) => C.record(s, q.id, i % 4 === 0, T0)); a.forEach(q => C.record(s, q.id, true, T0 + 1)); assert.equal(C.estimate(bank, s, 'A'), .25);
  const old = C.clean({ q: Object.fromEntries(a.map((q, i) => [q.id, [1, 1, i % 2, T0]])) }, ids); assert.equal(C.estimate(bank, old, 'A'), .5);
  assert.equal(C.estimate(bank, C.clean(plain(s), ids), 'A'), .25);
});
test('a paper holds only a few sums and still fills up', () => {
  const real = bank.map((q, i) => ({ ...q, kind: i % 6 ? q.kind : 'calc' })), all = bank.map(q => ({ ...q, kind: 'calc' }));
  for (let i = 0; i < 30; i++) { const p = C.paper('full', real, C.blank(), C.rng(i)); assert.equal(p.length, 100); assert.equal(new Set(p.map(q => q.id)).size, 100); assert.ok(p.filter(q => q.kind === 'calc').length <= 6); assert.equal(p.filter(q => q.part === 'A').length, 50); }
  assert.equal(C.paper('full', all, C.blank(), C.rng(1)).length, 100);
});
test('plan on exam day is only the sheet; after it, nothing', () => { const s = C.blank(); s.exam = C.dayKey(T0); assert.deepEqual(plain(C.makePlan(s, chapters, T0).tasks), [{ t: 'sheet' }]); s.exam = C.dayKey(T0 - C.DAY); assert.equal(C.makePlan(s, chapters, T0).tasks.length, 0); });
test('tasks tick off', () => {
  const s = C.blank(); const rd = { t: 'read', ch: 'ch01' }, dr = { t: 'drill', ch: 'ch01', n: 20 };
  assert.equal(C.taskDone(s, rd, chapters, T0), false); s.read.ch01 = { 1: 1, 2: 1 }; assert.equal(C.taskDone(s, rd, chapters, T0), true);
  C.today(s, T0).ch.ch01 = 20; assert.equal(C.taskDone(s, dr, chapters, T0), true); assert.equal(C.taskDone(s, dr, chapters, T0 + C.DAY), false);
});
test('flashcards move up, reset, and come due on the day', () => {
  const s = C.blank(), cards = [{ id: 'a' }, { id: 'b' }]; assert.equal(C.cardsDue(s, cards, T0).length, 2);
  C.gradeCard(s, 'a', true, T0); assert.equal(C.cardsDue(s, cards, T0 + 3600000).length, 1); assert.equal(C.cardsDue(s, cards, C.fromKey('2026-12-27').getTime()).length, 2);
  C.gradeCard(s, 'a', false, T0); assert.equal(s.cards.a[0], 0); for (let i = 0; i < 9; i++) C.gradeCard(s, 'a', true, T0); assert.equal(s.cards.a[0], 4);
});
test('estimate waits for 20 answers', () => { const s = C.blank(); bank.slice(0, 19).forEach(q => C.record(s, q.id, true, T0)); assert.equal(C.estimate(bank, s, 'A'), null); C.record(s, bank[19].id, false, T0); assert.equal(C.estimate(bank, s, 'A'), 0.95); });
test('damaged or old saved data never breaks the page', () => {
  for (const bad of [null, 1, 'x', [], {}, { q: [] }, { q: { 'ch01-001': 'no', gone: [1, 1, 1, 1] }, wrong: { gone: 1 }, session: { items: [{ id: 'gone', ord: [0, 1, 2, 3] }] }, mocks: [{}], exam: 'soon', lang: 'fr', plan: 5, day: null, read: { ch01: null } }]) {
    const s = C.clean(bad, ids); assert.equal(s.lang, 'zh'); assert.equal(s.session, null); assert.equal(Object.keys(s.q).length, 0); C.makePlan(s, chapters, T0); C.record(s, 'ch01-001', true, T0);
  }
  const s = C.blank(); C.record(s, 'ch01-001', false, T0); s.lang = 'en'; assert.deepEqual(plain(C.clean(plain(s), ids)), plain(s));
});
console.log(`${n} tests passed`);
