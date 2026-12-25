// Joins content and code into one page. Usage: node tools/build.mjs
// site/index.html works from a web host, as a private page, or opened straight from the disk.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/^\uFEFF/, '');
const ids = ['ch00', 'ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06', 'ch07', 'ch08', 'ch09', 'ch10'];
const notes = [], bank = [];
for (const id of ids) {
  if (!fs.existsSync(path.join(root, 'content/notes', id + '.json')) || !fs.existsSync(path.join(root, 'content/questions', id + '.json'))) { console.log('not ready:', id); continue; }
  const n = JSON.parse(rd(`content/notes/${id}.json`)); notes.push(n);
  for (const q of JSON.parse(rd(`content/questions/${id}.json`))) bank.push({ ...q, ch: id, part: n.part });
}
// "<" is escaped so the data can never close the script tag
const data = (id, o) => `<script type="application/json" id="${id}">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const css = rd('src/app.css'), js = rd('src/core.js').replace(/if \(typeof module[^\n]*\n/, '') + rd('src/app.js');
const page = host => `<!DOCTYPE html>
<html lang="zh-Hans" data-theme="light">
<head>
<meta charset="utf-8">
<title>PCEIA 备考</title>
<meta name="claude:search" content="Bilingual study and quiz site for the Malaysian PCEIA insurance agent exam, Part A and Part B, in Chinese with an English switch. Read chapter notes, practise multiple-choice questions with a reason for every option, sit timed mock exams, redo missed questions and memorise key numbers. White pages, blue ink and a pencil-bubble answer sheet.">
<meta name="description" content="PCEIA A、B 部分中英双语笔记、练习题和模拟考。">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#17181c" media="(prefers-color-scheme: dark)">
${host ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-title" content="PCEIA 备考">` : ''}
<style>
${css}</style>
</head>
<body>
<a class="skip" id="skip" href="#main">跳到内容</a>
<div id="app"><header class="top"><div id="top"><span class="brand">PCEIA 备考</span></div></header>
<main id="main" tabindex="-1"><section class="hero"><div class="wrap"><h1>正在打开…</h1></div></section></main></div>
<noscript><p style="padding:24px">这个网站需要开启 JavaScript。 This site needs JavaScript.</p></noscript>
${data('data-index', { n: notes.map(n => [n.id, n.num, n.part, n.title, n.sections.map(s => s.id)]), q: notes.map(n => bank.filter(q => q.ch === n.id).map(q => q.id.slice(5))) })}
<script>
${js}</script>
${data('data-notes', notes)}
${data('data-questions', bank)}
</body>
</html>
`;
fs.mkdirSync(path.join(root, 'site'), { recursive: true });
fs.mkdirSync(path.join(root, 'site-private'), { recursive: true });
const html = page(true), ver = crypto.createHash('sha256').update(html).digest('hex').slice(0, 12);
fs.writeFileSync(path.join(root, 'site/index.html'), html);
fs.writeFileSync(path.join(root, 'site-private/index.html'), page(false));
fs.writeFileSync(path.join(root, 'site/sw.js'), `// Opens from the phone at once, online or not. A new version is fetched in the background and shown the next time the site is opened.
const C = 'pceia-${ver}', F = ['./', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png'];
addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pceia-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.mode === 'navigate') return e.respondWith(caches.match('./').then(r => r || fetch(e.request)));
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
`);
fs.writeFileSync(path.join(root, 'site/manifest.webmanifest'), JSON.stringify({ name: 'PCEIA 备考', short_name: 'PCEIA 备考', lang: 'zh-Hans', start_url: './', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#1c44cf', icons: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }, { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }] }));
fs.writeFileSync(path.join(root, 'site/_headers'), `/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n`);
const dots = [[1, 0], [0, 1], [2, 2], [1, 3]];
fs.writeFileSync(path.join(root, 'site/icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#1c44cf"/>${[0, 1, 2, 3].map(r => [0, 1, 2].map(c => `<circle cx="${152 + c * 104}" cy="${100 + r * 104}" r="34" ${dots.some(([x, y]) => x === c && y === r) ? 'fill="#fff"' : 'fill="none" stroke="#fff" stroke-width="9" opacity=".75"'}/>`).join('')).join('')}</svg>`);
console.log(`built ${ver}: ${notes.length} chapters, ${bank.length} questions, ${notes.reduce((a, n) => a + n.cards.length, 0)} cards, ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
