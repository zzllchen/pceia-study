// Prints questions compactly. Usage: node tools/show.mjs ch01 [--blind] [--en|--zh] [--ids ch01-001,ch01-002] [--from 1 --to 30]
// --blind hides the answer, the reasons and the past tags, so a checker can answer unaided.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const a = process.argv.slice(2), has = f => a.includes(f), val = f => a.includes(f) ? a[a.indexOf(f) + 1] : null;
const ch = a[0], ids = val('--ids')?.split(','), from = +(val('--from') || 1), to = +(val('--to') || 1e9);
const L = has('--en') ? ['en'] : has('--zh') ? ['zh'] : ['zh', 'en'];
const t = o => L.map(l => o[l]).join(' | ');
const qs = JSON.parse(fs.readFileSync(path.join(root, 'content/questions', ch + '.json'), 'utf8').replace(/^\uFEFF/, ''));
for (const q of qs) {
  const n = +q.id.slice(5); if (ids ? !ids.includes(q.id) : n < from || n > to) continue;
  console.log(`\n${q.id} §${q.sec} p${q.pg} ${q.kind} L${q.level}${!has('--blind') && q.past ? ' past:' + q.past.join(',') : ''}\nQ ${t(q.q)}`);
  (q.st || []).forEach((s, i) => console.log(`  ${['I', 'II', 'III', 'IV', 'V'][i]} ${t(s)}`));
  q.o.forEach((o, i) => console.log(`  [${i}]${!has('--blind') && i === q.a ? '*' : ''} ${t(o)}`));
  if (!has('--blind')) { console.log(`  WHY ${t(q.why)}`); q.x.forEach((x, i) => x && console.log(`  x[${i}] ${t(x)}`)); }
}
