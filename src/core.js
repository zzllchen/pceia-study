// Study logic with no screen code, so it can be tested on its own (tools/test-core.mjs).
const Core = (() => {
  const DAY = 86400000;
  const MASTER = 2;                       // right answers in a row that clear a question from the wrong-answer book
  const BOX_DAYS = [0, 1, 2, 4, 7];       // flashcard review gaps in days
  const PASS = 0.5;

  // Our own estimate of how a paper is spread. Aii publishes the 50 + 50 split but no chapter weights.
  const MIX = {
    A: { ch00: 2, ch01: 6, ch02: 12, ch03: 9, ch04: 8, ch05: 5, ch06: 8 },
    B: { ch07: 20, ch08: 10, ch09: 10, ch10: 10 }
  };
  const PAPERS = {
    full: { parts: ['A', 'B'], n: 100, min: 120 },
    past: { parts: ['A', 'B'], n: 100, min: 120, past: true },
    a: { parts: ['A'], n: 50, min: 60 },
    b: { parts: ['B'], n: 50, min: 60 },
    mini: { parts: ['A', 'B'], n: 20, min: 24 }
  };

  const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / DAY);

  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(list, r = Math.random) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  const blank = () => ({ v: 1, lang: 'zh', theme: 'auto', exam: '', q: {}, wrong: {}, marks: {}, read: {}, cards: {}, mocks: [], plan: null, day: {}, session: null, first: {}, setup: 0 });

  // Accept anything that was saved, keep what is valid, drop what is not.
  function clean(raw, ids) {
    const s = blank();
    if (!raw || typeof raw !== 'object') return s;
    if (raw.lang === 'en') s.lang = 'en';
    if (['light', 'dark'].includes(raw.theme)) s.theme = raw.theme;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw.exam || '')) s.exam = raw.exam;
    const obj = o => (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    for (const [k, v] of Object.entries(obj(raw.q))) if (ids.has(k) && Array.isArray(v) && v.length === 4 && v.every(Number.isFinite)) s.q[k] = v;
    for (const [k, v] of Object.entries(obj(raw.first))) if (k in s.q && (v === 0 || v === 1)) s.first[k] = v;
    if (raw.setup === 1) s.setup = 1;
    for (const [k, v] of Object.entries(obj(raw.wrong))) if (ids.has(k) && Number.isFinite(v)) s.wrong[k] = v;
    for (const k of Object.keys(obj(raw.marks))) if (ids.has(k)) s.marks[k] = 1;
    for (const [k, v] of Object.entries(obj(raw.read))) if (/^ch\d\d$/.test(k)) s.read[k] = { ...obj(v) };
    for (const [k, v] of Object.entries(obj(raw.cards))) if (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite)) s.cards[k] = v;
    if (Array.isArray(raw.mocks)) s.mocks = raw.mocks.filter(m => m && Number.isFinite(m.t) && Number.isFinite(m.score) && Number.isFinite(m.n)).slice(-30);
    if (raw.plan && Array.isArray(raw.plan.tasks)) s.plan = raw.plan;
    s.day = obj(raw.day);
    const z = raw.session;
    if (z && Array.isArray(z.items) && z.items.length && z.items.every(i => i && ids.has(i.id) && Array.isArray(i.ord) && i.ord.length === 4)) s.session = z;
    return s;
  }

  // Record one answer. q[id] = [times seen, times right, last result 0/1, last time]
  function record(s, id, right, now) {
    if (!s.q[id]) s.first[id] = right ? 1 : 0;
    const q = s.q[id] || [0, 0, 0, 0];
    s.q[id] = [q[0] + 1, q[1] + (right ? 1 : 0), right ? 1 : 0, now];
    if (!right) s.wrong[id] = 0;
    else if (id in s.wrong) { s.wrong[id]++; if (s.wrong[id] >= MASTER) delete s.wrong[id]; }
    today(s, now).q++;
    return s;
  }
  function today(s, now) {
    const k = dayKey(now);
    if (s.day.k !== k) s.day = { k, q: 0, ch: {}, mocks: 0, wrong: 0, sheet: 0, cards: 0 };
    return s.day;
  }

  // Option order for one question. Roman-numeral options keep their natural order.
  const optionOrder = (q, r) => q.kind === 'roman' ? [0, 1, 2, 3] : shuffle([0, 1, 2, 3], r);
  const makeItems = (qs, r) => qs.map(q => ({ id: q.id, ord: optionOrder(q, r), pick: -1 }));

  // Prefer questions not seen, then those last answered wrong, then the oldest.
  function freshFirst(s, qs, r) {
    const rank = q => { const h = s.q[q.id]; return !h ? 0 : h[2] === 0 ? 1 : 2; };
    return shuffle(qs, r).sort((a, b) => rank(a) - rank(b) || (s.q[a.id]?.[3] || 0) - (s.q[b.id]?.[3] || 0));
  }

  function paper(kind, bank, s, r) {
    const P = PAPERS[kind], out = [];
    // Aii does not say whether sums are asked, so a paper holds only a few (about 6 in 100)
    let sums = 0;
    const take = (list, n, cap) => { const o = []; for (const q of list) { if (o.length >= n) break; if (q.kind === 'calc') { if (sums >= cap) continue; sums++; } o.push(q); } return o; };
    for (const part of P.parts) {
      const want = P.n / P.parts.length, mix = MIX[part];
      const have = ch => bank.filter(q => q.ch === ch && (!P.past || q.past));
      const total = Object.values(mix).reduce((a, b) => a + b, 0);
      // largest remainder, so the parts always add up exactly
      const rows = Object.entries(mix).map(([ch, w]) => { const e = want * w / total; return { ch, n: Math.floor(e), f: e % 1 }; });
      let left = want - rows.reduce((a, x) => a + x.n, 0);
      for (const x of rows.slice().sort((a, b) => b.f - a.f)) if (left-- > 0) x.n++;
      const picked = [], cap = Math.max(1, Math.round(want * 0.06)); sums = 0;
      for (const x of shuffle(rows, r)) picked.push(...take(freshFirst(s, have(x.ch), r), x.n, cap));
      for (const [ok, c] of [[q => !P.past || q.past, cap], [() => true, cap], [() => true, 99]]) if (picked.length < want) { const got = new Set(picked.map(q => q.id)); picked.push(...take(freshFirst(s, bank.filter(q => q.part === part && !got.has(q.id) && ok(q)), r), want - picked.length, c)); }
      out.push(...shuffle(picked, r));
    }
    return out;
  }

  // Smart practice: due mistakes first, then unseen questions from the weakest chapters, mixed.
  function smart(bank, s, n, now, r) {
    const by = new Map(bank.map(q => [q.id, q]));
    const due = shuffle(Object.keys(s.wrong).filter(id => by.has(id) && now - (s.q[id]?.[3] || 0) > 10 * 60000), r).slice(0, Math.ceil(n * 0.4)).map(id => by.get(id));
    const got = new Set(due.map(q => q.id));
    const acc = chapterStats(bank, s);
    const started = Object.keys(acc).filter(c => acc[c].seen > 0 || Object.keys(s.read[c] || {}).length);
    const pool = bank.filter(q => !got.has(q.id) && !(q.id in s.wrong) && (!started.length || started.includes(q.ch)));
    const weight = q => { const a = acc[q.ch]; const h = s.q[q.id]; return (h ? 0.6 : 0) + (a.seen ? a.right / a.seen : 0.5) * 0.4 + r() * 0.5; };
    const rest = pool.map(q => [weight(q), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const out = due.concat(rest.slice(0, n - due.length));
    if (out.length < n) { const have = new Set(out.map(q => q.id)); out.push(...freshFirst(s, bank.filter(q => !have.has(q.id)), r).slice(0, n - out.length)); }
    return shuffle(out, r);
  }

  function chapterStats(bank, s) {
    const o = {};
    for (const q of bank) { const c = o[q.ch] ||= { n: 0, seen: 0, right: 0, part: q.part }; c.n++; const h = s.q[q.id]; if (h) { c.seen++; c.right += h[2]; } }
    return o;
  }
  // Share of questions answered right on the first try, per part: redos would flatter. null until there is enough to go on.
  function estimate(bank, s, part, min = 20) {
    let seen = 0, right = 0;
    for (const q of bank) if (q.part === part) { const h = s.q[q.id]; if (h) { seen++; right += s.first[q.id] ?? h[2]; } }
    return seen >= min ? right / seen : null;
  }

  // Days on which Aii lists no PCEIA (2026 and 2027 calendars, read 25 December 2026, up to July 2027). Sundays never have one.
  const NO_EXAM = '2026-12-25 2026-12-26 2027-01-01 2027-01-02 2027-01-22 2027-02-01 2027-02-06 2027-02-08 2027-02-24 2027-03-09 2027-03-10 2027-03-11 2027-03-12 2027-03-13 2027-05-01 2027-05-17 2027-05-20 2027-06-07 2027-06-08'.split(' ');
  const examDay = k => fromKey(k).getDay() !== 0 && !NO_EXAM.includes(k);
  function examDays(now, n) { const o = []; for (let i = 1; o.length < n && i < 90; i++) { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); const k = dayKey(d); if (examDay(k)) o.push(k); } return o; }

  // Chapters worth the most marks come first, the short introduction last.
  const ORDER = ['ch02', 'ch07', 'ch08', 'ch09', 'ch10', 'ch03', 'ch06', 'ch04', 'ch01', 'ch05', 'ch00'];
  const marks = c => MIX.A[c.id] || MIX.B[c.id] || 2;
  const need = c => Math.min(c.n, Math.max(6, 2 * marks(c)));   // questions to try before a chapter counts as learned

  // Today's tasks, worked out from what is left and the days that remain.
  function makePlan(s, chapters, now) {
    const k = dayKey(now);
    const left = s.exam ? daysBetween(k, s.exam) : 7;
    const tasks = [];
    const todo = chapters.filter(c => !chapterDone(s, c)).sort((x, y) => ORDER.indexOf(x.id) - ORDER.indexOf(y.id));
    const total = todo.reduce((a, c) => a + need(c), 0), wrong = Object.keys(s.wrong).length;
    if (left < 0) return { k, exam: s.exam, left, tasks };
    if (left === 0) return { k, exam: s.exam, left, tasks: [{ t: 'sheet' }] };
    const setup = s.exam && !s.setup ? [{ t: 'setup' }] : [];    // the exam browser has to be tested at least a day before
    if (left <= 2) tasks.push(...setup);
    if (left === 2 && total > 120) {                              // too late to read everything: key points, then questions
      tasks.push({ t: 'sheet' }, ...todo.map(c => ({ t: 'drill', ch: c.id, n: Math.min(c.n, marks(c)) })));
      return { k, exam: s.exam, left, tasks };
    }
    if (left >= 2 && todo.length) {
      const learnDays = left === 3 && total > 120 ? 2 : Math.max(1, left - 2), target = total / learnDays;
      let sum = 0;
      for (const c of todo) {
        if (sum > 0 && sum + need(c) / 2 > target) break;
        tasks.push({ t: 'read', ch: c.id }, { t: 'drill', ch: c.id, n: need(c) });
        sum += need(c);
      }
    }
    if (wrong) tasks.push({ t: 'wrong', n: Math.min(15, wrong) });
    if ((left === 2 && total <= 60) || (left > 2 && !todo.length) || (left === 1 && !s.mocks.some(m => m.n >= 100))) tasks.push({ t: 'mock', p: 'full' });
    if (left === 1 || !tasks.length) tasks.push({ t: 'sheet' });
    if (left > 2) tasks.push(...setup);
    return { k, exam: s.exam, left, tasks };
  }
  const readAll = (s, c) => c.secs.every(id => s.read[c.id]?.[id]);
  const chapterDone = (s, c) => readAll(s, c) && c.ids.filter(id => s.q[id]).length >= need(c);
  function taskDone(s, task, chapters, now) {
    const d = s.day.k === dayKey(now) ? s.day : { q: 0, ch: {}, mocks: 0, wrong: 0, sheet: 0 };
    const c = chapters.find(x => x.id === task.ch);
    if (task.t === 'setup') return s.setup === 1;
    if (task.t === 'read') return !!c && readAll(s, c);
    if (task.t === 'drill') return (d.ch?.[task.ch] || 0) >= task.n || (!!c && c.ids.every(id => s.q[id]));
    if (task.t === 'wrong') return d.wrong >= task.n || !Object.keys(s.wrong).length;
    if (task.t === 'mock') return d.mocks > 0;
    return d.sheet > 0;
  }

  // Flashcards: s.cards[id] = [box, due time]
  function gradeCard(s, id, known, now) {
    const box = s.cards[id]?.[0] ?? 0;
    const nb = known ? Math.min(box + 1, BOX_DAYS.length - 1) : 0;
    const due = known ? fromKey(dayKey(now)).getTime() + BOX_DAYS[nb] * DAY : now + 60000;
    s.cards[id] = [nb, due];
    today(s, now).cards++;
    return s;
  }
  const cardsDue = (s, cards, now) => cards.filter(c => { const h = s.cards[c.id]; return !h || h[1] <= now; });

  function score(items, by) {
    const o = { n: items.length, score: 0, part: {}, ch: {}, blank: 0 };
    for (const i of items) {
      const q = by.get(i.id), ok = i.pick === q.a ? 1 : 0;
      o.score += ok; if (i.pick < 0) o.blank++;
      for (const [k, v] of [['part', q.part], ['ch', q.ch]]) { const x = o[k][v] ||= [0, 0]; x[0] += ok; x[1]++; }
    }
    o.pass = o.score / o.n >= PASS;
    return o;
  }

  return { DAY, MASTER, PASS, MIX, PAPERS, BOX_DAYS, dayKey, fromKey, daysBetween, rng, shuffle, blank, clean, record, today, optionOrder, makeItems, freshFirst, paper, smart, chapterStats, estimate, examDays, need, makePlan, taskDone, chapterDone, readAll, gradeCard, cardsDue, score };
})();
if (typeof module !== 'undefined') module.exports = Core;
