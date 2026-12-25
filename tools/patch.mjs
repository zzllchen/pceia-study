// Applies a patch file to one chapter's questions. Usage: node tools/patch.mjs ch01 tools/work/ch01-xxx.json
// Patch: { "past": {"ch01-003": ["M1","S1"]}, "set": {"ch01-004": {"q.zh": "...", "o.2.en": "...", "pg": 25}}, "remove": ["ch01-009"], "add": [ {question without id}, ... ] }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [ch, file] = process.argv.slice(2), f = path.join(root, 'content/questions', ch + '.json');
const rd = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
let qs = rd(f); const p = rd(path.resolve(file)), by = id => { const q = qs.find(x => x.id === id); if (!q) throw Error('no question ' + id); return q; };
for (const [id, src] of Object.entries(p.past || {})) { const q = by(id); q.past = [...new Set([...(q.past || []), ...src])]; }
for (const [id, set] of Object.entries(p.set || {})) for (const [k, v] of Object.entries(set)) { const ks = k.split('.'), last = ks.pop(); let o = by(id); for (const x of ks) o = o[x]; if (o === undefined) throw Error(`${id}: no ${k}`); o[last] = v; }
if (p.remove) { p.remove.forEach(by); qs = qs.filter(q => !p.remove.includes(q.id)); }
let n = Math.max(0, ...qs.map(q => +q.id.slice(5)));
for (const q of p.add || []) qs.push({ id: `${ch}-${String(++n).padStart(3, '0')}`, ...Object.fromEntries(Object.entries(q).filter(([k]) => k !== 'id')) });
fs.writeFileSync(f, JSON.stringify(qs, null, 1) + '\n');
console.log(`${ch}: ${qs.length} questions, ${qs.filter(q => q.past).length} with past tags, last id ${qs.at(-1).id}`);
