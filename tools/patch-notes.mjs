// Exact text replacements in one chapter's notes. Usage: node tools/patch-notes.mjs ch01 tools/work/fixnotes-ch01.json
// File: [ { "old": "text that occurs exactly once in the JSON file", "new": "replacement", "why": "optional" } ]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [ch, file] = process.argv.slice(2), f = path.join(root, 'content/notes', ch + '.json');
let s = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''); let bad = 0, ok = 0;
for (const [i, e] of JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')).entries()) { const n = s.split(e.old).length - 1; if (n !== 1) { bad++; console.log(`#${i}: found ${n} times: ${e.old.slice(0, 60)}`); continue; } s = s.replace(e.old, () => e.new); ok++; }
JSON.parse(s); if (!bad) fs.writeFileSync(f, s); console.log(bad ? `nothing written, ${bad} problems` : `${ch}: ${ok} changes written`);
