// Checks the notes and question files. Usage: node tools/validate.mjs [ch05 ch06 ...] [--src <folder with chNN.txt>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const si = args.indexOf('--src');
const srcDir = si >= 0 ? args.splice(si, 2)[1] : path.join(root, 'source');
const all = ['ch00', 'ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06', 'ch07', 'ch08', 'ch09', 'ch10'];
const RANGE = { ch00: [7, 21], ch01: [22, 32], ch02: [33, 70], ch03: [71, 98], ch04: [99, 113], ch05: [114, 122], ch06: [123, 148], ch07: [22, 46], ch08: [47, 56], ch09: [57, 66], ch10: [67, 78] };
const want = args.length ? args : all;
let errors = 0, warns = 0;
const E = (w, m) => { errors++; console.log(`ERROR ${w}: ${m}`); };
const W = (w, m) => { warns++; console.log(`WARN  ${w}: ${m}`); };

const squash = s => s.replace(/[\s，。、；：（）()“”"'‘’！？?!,.;:]/g, '');
const KINDS = ['direct', 'not', 'roman', 'case', 'calc'];
const BLOCKS = ['p', 'ul', 'ol', 'table', 'key', 'trap', 'eg', 'calc', 'mnemo', 'now'];

function text(w, o, { max = 0 } = {}) {
  if (!o || typeof o !== 'object') return E(w, 'missing {zh,en}');
  for (const l of ['zh', 'en']) {
    const s = o[l];
    if (typeof s !== 'string' || !s.trim()) { E(w, `empty ${l}`); continue; }
    if (/[\u2013\u2014]/.test(s)) E(w, `${l} has a long dash: ${s.slice(0, 50)}`);
    if (/\p{Extended_Pictographic}/u.test(s)) E(w, `${l} has an emoji`);
    if ((s.match(/\*\*/g) || []).length % 2) E(w, `${l} has unbalanced **`);
    if (/<\/?[a-z]/i.test(s)) E(w, `${l} has HTML`);
  }
  if (typeof o.en === 'string' && /[\u4e00-\u9fff]/.test(o.en)) W(w, `Chinese characters in the English text: ${o.en.slice(0, 60)}`);
  if (typeof o.zh === 'string' && !/[\u4e00-\u9fff]/.test(o.zh) && !/^[\sIVX,.、和0-9A-Za-z%&()+\-\/:'’]*$/.test(o.zh)) W(w, `no Chinese in zh: ${o.zh.slice(0, 40)}`);
  if (typeof o.zh === 'string' && /[這個險會與對為產條約責]/.test(o.zh.replace(/[个险会与对为产条约责]/g, '')) && /[這會與對為產條責險個]/.test(o.zh)) W(w, `Traditional characters: ${o.zh.slice(0, 40)}`);
  if (max && o.zh && o.zh.length > max) W(w, `zh is ${o.zh.length} characters (aim for ${max})`);
}
// numbers in the two languages should match
function nums(w, o) {
  if (!o?.zh || !o?.en) return;
  const g = s => new Set((s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(\.\d+)?/g) || []));
  const a = g(o.zh), b = g(o.en);
  const d = [...a].filter(x => !b.has(x)).concat([...b].filter(x => !a.has(x)));
  if (d.length && !/万|亿|million|billion|月|世纪|century|one|two|three|four|five|six|seven|eight|nine|ten|half|一|两|二|三|四|五|六|七|八|九|十|半/i.test(o.zh + o.en)) W(w, `numbers differ between languages: ${d.join(', ')}`);
}
function lcs(book, s) { // longest run copied from the book
  let best = '';
  for (let i = 0; i + 26 <= s.length; i++) {
    let n = Math.max(26, best.length + 1);
    while (i + n <= s.length && book.includes(s.slice(i, i + n))) { best = s.slice(i, i + n); n++; }
  }
  return best;
}

const stems = new Map();
for (const ch of want) {
  const [lo, hi] = RANGE[ch] || [1, 999];
  const book = (() => { try { return squash(fs.readFileSync(path.join(srcDir, (ch === 'ch00' ? 'intro' : ch) + '.txt'), 'utf8')); } catch { return ''; } })();
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(root, 'content', f, ch + '.json'), 'utf8').replace(/^\uFEFF/, '')); } catch (e) { E(`${f}/${ch}`, e.message); return null; } };
  const page = (w, p) => { if (!Number.isInteger(p) || p < lo || p > hi) E(w, `pg ${p} is outside ${lo} to ${hi}`); };
  const copied = (w, o) => { if (book && o?.zh) { const r = lcs(book, squash(o.zh)); if (r) W(w, `copied from the book (${r.length}): ${r.slice(0, 40)}`); } };

  const n = read('notes');
  let secIds = new Set();
  if (n) {
    text(`${ch} title`, n.title); text(`${ch} summary`, n.summary);
    if (!(n.focus?.length >= 3)) E(`${ch} focus`, 'needs at least 3'); (n.focus || []).forEach((f, i) => { text(`${ch} focus ${i}`, f); nums(`${ch} focus ${i}`, f); });
    for (const s of n.sections || []) {
      const w = `${ch} §${s.id}`; if (secIds.has(s.id)) E(w, 'duplicate section id'); secIds.add(s.id);
      text(w + ' title', s.title); page(w, s.pg);
      if (!s.blocks?.length) E(w, 'no blocks');
      (s.blocks || []).forEach((b, i) => {
        const bw = `${w} block ${i} (${b.t})`;
        if (!BLOCKS.includes(b.t)) return E(bw, 'unknown block type');
        if (b.t === 'ul' || b.t === 'ol') { if (!b.items?.length) E(bw, 'no items'); (b.items || []).forEach((x, j) => { text(`${bw} item ${j}`, x); nums(`${bw} item ${j}`, x); copied(`${bw} item ${j}`, x); }); }
        else if (b.t === 'table') {
          if (!(b.head?.length >= 2 && b.head.length <= 5)) E(bw, 'needs 2 to 5 columns');
          (b.head || []).forEach((x, j) => text(`${bw} head ${j}`, x));
          (b.rows || []).forEach((r, k) => { if (r.length !== b.head?.length) E(bw, `row ${k} has ${r.length} cells, head has ${b.head?.length}`); r.forEach((x, j) => { text(`${bw} row ${k} cell ${j}`, x); nums(`${bw} row ${k} cell ${j}`, x); copied(`${bw} row ${k} cell ${j}`, x); }); });
        } else { text(bw, b); nums(bw, b); copied(bw, b); if (b.t === 'calc') { if (!b.steps?.length) E(bw, 'calc without steps'); (b.steps || []).forEach((x, j) => { text(`${bw} step ${j}`, x); nums(`${bw} step ${j}`, x); }); } }
      });
    }
    (n.numbers || []).forEach((x, i) => { const w = `${ch} number ${i}`; if (!x.n) E(w, 'no n'); text(w, x); page(w, x.pg); });
    (n.cards || []).forEach((x, i) => { const w = `${ch} card ${i}`; text(w + ' front', x.f, { max: 36 }); text(w + ' back', x.b, { max: 90 }); nums(w + ' back', x.b); page(w, x.pg); });
    if (!(n.cards?.length >= 10)) W(`${ch} cards`, `only ${n.cards?.length || 0}`);
  }

  const qs = read('questions');
  if (qs) {
    const ids = new Set(), pos = [0, 0, 0, 0], kinds = {}, lv = [0, 0, 0, 0], sec = {}; let longest = 0, scored = 0;
    for (const q of qs) {
      const w = q.id || '(no id)';
      if (!/^ch\d\d-\d{3}$/.test(w) || !w.startsWith(ch)) E(w, 'bad id'); if (ids.has(w)) E(w, 'duplicate id'); ids.add(w);
      if (!KINDS.includes(q.kind)) E(w, `bad kind ${q.kind}`); if (![1, 2, 3].includes(q.level)) E(w, 'bad level'); page(w, q.pg);
      if (secIds.size && !secIds.has(q.sec)) E(w, `section ${q.sec} is not in the notes`);
      text(w + ' q', q.q); nums(w + ' q', q.q); copied(w + ' q', q.q); text(w + ' why', q.why); nums(w + ' why', q.why); copied(w + ' why', q.why);
      if (q.kind === 'roman') { if (!(q.st?.length >= 3 && q.st.length <= 5)) E(w, 'roman needs 3 to 5 statements'); (q.st || []).forEach((s, i) => { text(`${w} st ${i}`, s); nums(`${w} st ${i}`, s); }); }
      else if (q.st) E(w, 'st is only for roman');
      if (q.o?.length !== 4) E(w, 'needs 4 options'); (q.o || []).forEach((o, i) => { text(`${w} o ${i}`, o); nums(`${w} o ${i}`, o); });
      if (new Set((q.o || []).map(o => squash(o.zh || ''))).size !== 4) E(w, 'two options are the same');
      if (!(q.a >= 0 && q.a <= 3)) E(w, 'bad a'); else pos[q.a]++;
      if (q.x?.length !== 4) E(w, 'x needs 4 entries'); else q.x.forEach((x, i) => { if (i === q.a) { if (x !== null) E(w, 'x must be null at the right answer'); } else { text(`${w} x ${i}`, x); nums(`${w} x ${i}`, x); } });
      if (q.past && !(Array.isArray(q.past) && q.past.length && q.past.every(p => /^(M1|B[123]|T1|S[123]|C1|C2|P1|O1|E1|X1)$/.test(p)))) E(w, 'past must list source ids from content/PAST.md');
      const body = JSON.stringify([q.why, q.x]);
      if (/选项\s*[ABCDabcd1-4一二三四]|第[一二三四]个选项|\boptions?\s+[A-D1-4]\b|(first|second|third|fourth|last) option/i.test(body)) E(w, 'refers to an option by letter or position');
      if (q.kind !== 'roman' && /以上(全部|皆|都)|all of the above|none of the above/i.test(JSON.stringify(q.o))) E(w, 'all of the above in a non-roman question');
      if (q.kind === 'not' && !/\*\*/.test(q.q.zh)) W(w, 'negative word is not bold');
      if (q.kind !== 'not' && /\*\*(NOT|EXCEPT)\*\*/.test(q.q.en)) W(w, 'looks like a "not" question');
      kinds[q.kind] = (kinds[q.kind] || 0) + 1; lv[q.level]++; sec[q.sec] = (sec[q.sec] || 0) + 1;
      if (q.kind !== 'roman' && q.o?.length === 4) { scored++; const L = q.o.map(o => o.zh.length); if (L[q.a] === Math.max(...L) && L.filter(x => x === L[q.a]).length === 1) longest++; }
      const k = squash(q.q.zh || ''); if (q.kind !== 'roman' && stems.has(k)) W(w, `same stem as ${stems.get(k)}`); stems.set(k, w);
      if (book && q.q?.zh) { const st = book.slice(book.lastIndexOf('自我评估习题')); const r = squash(q.q.zh); if (r.length > 12 && st.includes(r)) W(w, 'stem is copied from the self-test'); }
    }
    const pc = x => Math.round(100 * x / (qs.length || 1)) + '%';
    console.log(`${ch}: ${qs.length} questions | answers at 1-4: ${pos.join('/')} | kinds ${Object.entries(kinds).map(([k, v]) => k + ' ' + pc(v)).join(', ')} | levels ${lv.slice(1).map(pc).join('/')} | right answer longest ${scored ? Math.round(100 * longest / scored) : 0}%`);
    if (scored && longest / scored > 0.42) W(ch, 'the right answer is the longest too often');
    if (Math.max(...pos) / qs.length > 0.36) W(ch, 'right answers are bunched in one position');
    for (const id of secIds) if (!sec[id]) W(`${ch} §${id}`, 'no questions');
  }
  if (n) console.log(`${ch}: ${n.sections?.length} sections, ${n.numbers?.length || 0} numbers, ${n.cards?.length || 0} cards`);
}
console.log(`\n${errors} errors, ${warns} warnings`);
process.exit(errors ? 1 : 0);
