{
  const KEY = 'pceia-study-v1';
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const read = id => JSON.parse(document.getElementById(id).textContent);
  // the small index is enough for the Today page; notes and questions follow it down the wire and are filled in by boot()
  const box = read('data-index');
  const NOTES = box.n.map(([id, num, part, title, secs]) => ({ id, num, part, title, sections: secs.map(id => ({ id })) }));
  const BANK = box.n.flatMap((n, i) => box.q[i].map(k => ({ id: `${n[0]}-${k}`, ch: n[0], part: n[2] })));
  const by = new Map(BANK.map(q => [q.id, q]));
  const noteOf = Object.fromEntries(NOTES.map(n => [n.id, n]));
  const CARDS = [];
  let full = false;
  const CHAPTERS = NOTES.map(n => { const ids = BANK.filter(q => q.ch === n.id).map(q => q.id); return { id: n.id, part: n.part, n: ids.length, ids, secs: n.sections.map(s => s.id) }; });

  // ---------- saved state ----------
  let canSave = true;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const S = Core.clean(load(), new Set(by.keys()));
  let last = null;                       // the finished paper being reviewed
  try { const z = JSON.parse(localStorage.getItem(KEY + '-last')); if (z?.items?.every(i => by.has(i.id))) last = z; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (canSave) { canSave = false; toast(t('这个浏览器不能保存进度，关掉后会清空。', 'This browser cannot save progress. It will be lost when you close it.')); } } };

  // ---------- words ----------
  const t = (zh, en) => S.lang === 'en' ? en : zh;
  const L = o => o[S.lang] ?? o.zh;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tight = s => s.replace(/([\u3400-\u9fff]) (?=\*\*[\u3400-\u9fff])/g, '$1').replace(/([\u3400-\u9fff]\*\*) (?=[\u3400-\u9fff])/g, '$1');
  const rich = o => esc(tight(L(o))).replace(/\*\*(.+?)\*\*/g, '<b class="hl">$1</b>');
  const bold = o => esc(tight(L(o))).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const plain = o => L(o).replace(/\*\*/g, '');
  const chFull = id => `${chName(id)}${t(' ', ': ')}${esc(L(noteOf[id].title))}`;
  const chName = id => noteOf[id].num ? t(`第 ${noteOf[id].num} 章`, `Chapter ${noteOf[id].num}`) : t('导论', 'Introduction');
  const partName = p => p === 'A' ? t('A 部分', 'Part A') : t('B 部分', 'Part B');
  const pageRef = (part, pg) => t(`课本第 ${printed(part, pg)} 页`, `Textbook p. ${printed(part, pg)}`);
  const printed = (part, pg) => part === 'B' && pg >= 22 ? pg + 126 : pg - 1;
  const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const ROMAN = ['I', 'II', 'III', 'IV', 'V'], ABC = ['A', 'B', 'C', 'D'];
  const pct = x => Math.round(x * 100);

  const P = {
    home: 'M4 11.5 12 4l8 7.5V20h-5.5v-5.5h-5V20H4z', notes: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
    drill: 'M4 20l1-4L16 5l3 3L8 19zM13.5 7.5l3 3', mock: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4.5l3 1.5M9.5 2.5h5', cards: 'M7 8h13v12H7zM4 16V4h12',
    gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', x: 'M6 6l12 12M18 6 6 18', tick: 'M5 12.5l4.5 4.5L19 7.5', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', down: 'M5 9l7 7 7-7',
    star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.9 6.9 19.6l1-5.6-4.1-4 5.7-.8z', flag: 'M6 21V4h12l-2.5 4L18 12H6', grid: 'M5 5h4v4H5zM15 5h4v4h-4zM5 15h4v4H5zM15 15h4v4h-4z', dash: 'M7 12h10', repeat: 'M5 11a7 7 0 0 1 12-4.5L19 8.5M19 4.5v4h-4M19 13a7 7 0 0 1-12 4.5L5 15.500M5 19.500v-4h4'
  };
  const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

  // ---------- frame ----------
  const TABS = [['home', 'home', '今天', 'Today'], ['notes', 'notes', '笔记', 'Notes'], ['practice', 'drill', '练习', 'Practice'], ['mock', 'mock', '模拟考', 'Mock'], ['cards', 'cards', '背诵', 'Revise']];
  function frame(tab) {
    document.documentElement.lang = S.lang === 'en' ? 'en' : 'zh-Hans';
    document.documentElement.dataset.theme = S.theme === 'auto' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : S.theme;
    $('#skip').textContent = t('跳到内容', 'Skip to content');
    $('#top').innerHTML = `<a class="brand" href="#home">PCEIA ${t('备考', 'Study')}</a>
      <nav class="tabs" aria-label="${t('主要页面', 'Main pages')}">${TABS.map(([id, ic, zh, en]) => `<a href="#${id}"${tab === id ? ' aria-current="page"' : ''}>${I(ic)}<span>${t(zh, en)}</span></a>`).join('')}</nav><span class="sp"></span>
      <div class="lang" role="group" aria-label="${t('语言', 'Language')}"><button data-act="lang" data-v="zh" aria-pressed="${S.lang === 'zh'}" lang="zh">中文</button><button data-act="lang" data-v="en" aria-pressed="${S.lang === 'en'}" lang="en">EN</button></div>
      <button class="icon" data-act="settings" aria-label="${t('设置', 'Settings')}">${I('gear')}</button>`;
  }

  // ---------- today ----------
  function planNow() {
    const now = Date.now(), k = Core.dayKey(now);
    Core.today(S, now);
    if (!S.plan || S.plan.k !== k || S.plan.exam !== S.exam) { S.plan = Core.makePlan(S, CHAPTERS, now); save(); }
    return S.plan;
  }
  function taskView(k) {
    const ch = k.ch && noteOf[k.ch] ? `${chName(k.ch)}${t(' ', ': ')}${L(noteOf[k.ch].title)}` : '';
    const did = Math.min(k.n || 0, S.day.ch?.[k.ch] || 0), c = CHAPTERS.find(x => x.id === k.ch), rd = c ? c.secs.filter(x => S.read[k.ch]?.[x]).length : 0;
    if (k.t === 'read') return [`#notes-${k.ch}`, t(`读笔记：${ch}`, `Read ${ch}`) + (rd && rd < c.secs.length ? t(`（${rd}/${c.secs.length} 节）`, ` (${rd}/${c.secs.length})`) : '')];
    if (k.t === 'drill') return [`#go-${k.ch}~${Math.max(1, k.n - did)}`, t(`做 ${k.n} 题：${ch}`, `${count(k.n, 'question')}, ${ch}`) + (did && did < k.n ? t(`（已做 ${did}）`, ` (${did} done)`) : '')];
    if (k.t === 'wrong') return [`#go-wrong~${k.n}`, t(`重做 ${k.n} 道错题`, `Redo ${count(k.n, 'missed question')}`)];
    if (k.t === 'mock') return ['#mock', t('完整模拟考一次', 'Take one full mock exam')];
    if (k.t === 'setup') return ['#mock', t('装好考试浏览器（考前 1 天截止）', 'Install and test the exam browser (at least 1 day before)'), 'examday'];
    return ['#cards-numbers', t('过一遍必背数字和易混点', 'Go over key numbers and mix-ups')];
  }
  function resume() {
    const z = S.session; if (!z) return '';
    const m = z.mode === 'mock' ? Math.max(1, Math.ceil((z.end - Date.now()) / 60000)) : 0;
    return `<div class="resume"><span>${m ? t(`模拟考还在进行，剩 ${m} 分钟`, `Mock exam running, ${count(m, 'minute')} left`) : t(`上次练到第 ${z.i + 1} 题，共 ${z.items.length} 题`, `You stopped at question ${z.i + 1} of ${z.items.length}`)}</span><a class="btn" href="#quiz">${t('继续', 'Continue')}</a></div>`;
  }
  function vHome() {
    const now = Date.now(), plan = planNow(), left = S.exam ? Core.daysBetween(Core.dayKey(now), S.exam) : null;
    const tasks = plan.tasks.filter(k => !k.ch || noteOf[k.ch]).map(k => ({ ...k, done: Core.taskDone(S, k, CHAPTERS, now), v: taskView(k) }));
    const next = tasks.find(k => !k.done), stats = Core.chapterStats(BANK, S);
    const seen = Object.values(stats).reduce((a, c) => a + c.seen, 0), right = Object.values(stats).reduce((a, c) => a + c.right, 0);
    const title = left === null ? `<h1 tabindex="-1">${t('你哪一天考试？', 'When is your exam?')}</h1>`
      : left > 0 ? `<h1 tabindex="-1"><span class="n">${left}</span> ${t('天后考试', left === 1 ? 'day to your exam' : 'days to your exam')}</h1>`
      : left === 0 ? `<h1 tabindex="-1">${t('今天考试，稳住', 'Exam day. Stay calm.')}</h1>` : `<h1 tabindex="-1">${t('考完了吗？', 'All done?')}</h1>`;
    return `<section class="hero"><div class="wrap">${resume()}<div>${title}
      ${left === null ? `<p class="soft" style="margin:10px 0 16px">${t('选好日期，每天该读哪章、做几题会自动排好。', 'Pick the date and each day gets its own chapters and questions.')}</p><div class="days">${Core.examDays(now, 10).map((k, i, l) => { const d = Core.fromKey(k), first = i && l[i - 1].slice(5, 7) !== k.slice(5, 7); return `<button data-act="day" data-v="${k}" aria-label="${esc(dateText(k))}"><small>${new Intl.DateTimeFormat(S.lang === 'en' ? 'en-GB' : 'zh-CN', first ? { month: 'short' } : { weekday: 'short' }).format(d)}</small>${d.getDate()}</button>`; }).join('')}</div>
      <p class="soft small" style="margin-top:12px">${t('只列出 Aii 日历上有 PCEIA 的日子，以报名确认为准。', 'Only days with PCEIA on the Aii calendar. Go by your booking.')}</p>
      <div class="other"><label for="exam">${t('其他日期', 'Another date')}</label><input type="date" id="exam" required data-ph="${t('点这里选日期', 'Tap to pick a date')}" min="${Core.dayKey(now)}"><button class="btn line" data-act="exam">${t('确定', 'Set')}</button></div>`
        : left < 0 ? `<p class="soft" style="margin-top:10px">${t('要再考一次，就换一个新日期。', 'Sitting again? Set a new date.')}</p><button class="btn pri" style="margin-top:16px" data-act="settings">${t('换新日期', 'Set a new date')}</button>`
        : `<p class="soft" style="margin-top:14px">${esc(dateText(S.exam))}</p>${left <= 2 ? `<a class="btn line" style="margin-top:14px" href="#mock" data-sec="examday">${t('考试当天要带什么、几点进场', 'What to bring and when to join')}</a>` : ''}`}</div>
      ${tasks.length ? `<div><h2>${tasks.every(k => k.done) ? t('今天的任务全部完成', 'Today is done') : t('今天的任务', 'Today')}</h2><div class="acts" style="margin:14px 0 8px">${next ? `<a class="btn pri" href="${next.v[0]}"${next.v[2] ? ` data-sec="${next.v[2]}"` : ''}>${t('开始下一项', 'Start next task')}</a>` : ''}<a class="btn ${next ? 'line' : 'pri'}" href="#go-smart10">${t('随手练 10 题', 'Quick 10 questions')}</a></div><ul class="tasks">${tasks.map(k => `<li${k.done ? ' class="done"' : ''}><a href="${k.v[0]}"${k.v[2] ? ` data-sec="${k.v[2]}"` : ''}><span class="tick">${I('tick')}</span><span>${esc(k.v[1])}${k.done ? `<span class="sr"> ${t('已完成', 'done')}</span>` : ''}</span></a></li>`).join('')}</ul></div>` : ''}
    </div></section>
    <div class="wrap"><div class="two"><section class="side" aria-labelledby="est-h"><h2 id="est-h">${t('目前水平', 'Where you stand')}</h2><p class="small soft">${t('按每题第一次作答估计，重做不算。竖线是 50% 及格线。', 'Estimated from your first try at each question. Redos do not count. The line marks the 50% pass mark.')}</p>
      <div class="est">${['A', 'B'].map(p => { const e = Core.estimate(BANK, S, p), n = BANK.filter(q => q.part === p && S.q[q.id]).length; return `<div><div class="t"><h3>${partName(p)}</h3><span class="${e === null ? 'soft small' : 'v'}">${e === null ? t(`再做 ${20 - n} 题就能估计`, `${20 - n} more to get an estimate`) : pct(e) + '%'}</span></div><div class="meter${e !== null && e < .5 ? ' low' : ''}"><i style="width:${e === null ? 0 : pct(e)}%"></i></div></div>`; }).join('')}</div></section>
    <section class="sheet" aria-labelledby="sh-h"><h2 id="sh-h">${t('答题卡', 'Answer sheet')}</h2><p class="small soft">${t(`${BANK.length} 题，做过 ${seen} 题，最近一次答对 ${right} 题`, `${BANK.length} questions, ${seen} tried, ${right} right last time`)}</p>
      <div class="key"><span><span class="dots" aria-hidden="true"><i class="r"></i></span>${t('答对', 'Right')}</span><span><span class="dots" aria-hidden="true"><i class="w"></i></span>${t('答错', 'Wrong')}</span><span><span class="dots" aria-hidden="true"><i></i></span>${t('没做过', 'Not tried')}</span></div>
      ${['A', 'B'].map(p => `<h3 class="part">${partName(p)}</h3>${CHAPTERS.filter(c => c.part === p).map(c => `<a class="chap" href="#go-${c.id}"><span class="nm"><span>${noteOf[c.id].num} ${esc(L(noteOf[c.id].title))}</span><span>${stats[c.id]?.seen || 0} / ${c.n}</span></span><span class="dots" aria-hidden="true">${c.ids.map(id => { const h = S.q[id]; return h ? `<i class="${h[2] ? 'r' : 'w'}"></i>` : '<i></i>'; }).join('')}</span></a>`).join('')}`).join('')}</section></div></div>`;
  }
  const dateText = k => new Intl.DateTimeFormat(S.lang === 'en' ? 'en-GB' : 'zh-CN', { weekday: 'long', day: 'numeric', month: 'long' }).format(Core.fromKey(k)).replace('日星期', '日，星期');

  // ---------- notes ----------
  let query = '';
  function vNotes() {
    return `<div class="wrap"><div class="head"><h1 tabindex="-1">${t('笔记', 'Notes')}</h1><p>${t('每章先看考试重点，读完一节就练一节。', 'Start with the exam focus. Finish a section, then test yourself on it.')}</p></div>
      <label class="sr" for="find">${t('搜索笔记', 'Search notes')}</label><input type="search" id="find" value="${esc(query)}" placeholder="${t('搜索，例如：代位求偿、NCD、7 天', 'Search, e.g. subrogation, 7 days')}" autocomplete="off">
      <div id="found">${found()}</div></div>`;
  }
  const rowsBy = f => `<div class="lists">${['A', 'B'].map(p => `<section><h2 class="part">${partName(p)}</h2><div class="list">${CHAPTERS.filter(c => c.part === p).map(f).join('')}</div></section>`).join('')}</div>`;
  function found() {
    const s = query.trim().toLowerCase();
    if (!s) return rowsBy(c => { const r = c.secs.filter(x => S.read[c.id]?.[x]).length; return `<a class="row" href="#notes-${c.id}"><span class="num">${noteOf[c.id].num}</span><span><span class="ti">${esc(L(noteOf[c.id].title))}</span><span class="bar" style="display:block"><i style="width:${r / c.secs.length * 100}%"></i></span></span><span class="stat">${r === c.secs.length ? t('读完', 'Read') : t(`${r}/${c.secs.length} 节`, `${r}/${c.secs.length}`)}</span></a>`; });
    const rx = new RegExp([...s.replace(/[\s,，]/g, '')].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s,，]*') || '$^', 'i'), hits = [], other = S.lang === 'en' ? 'zh' : 'en', say = (o, l) => o[l].replace(/\*\*/g, '');
    for (const n of NOTES) for (const x of n.sections) {
      const texts = [x.title, ...x.blocks.flatMap(b => [b.zh ? b : null, ...(b.items || []), ...(b.steps || []), ...(b.rows || []).flat()].filter(Boolean))];
      let l = S.lang, hit = texts.find(o => rx.test(say(o, l))); if (!hit) { l = other; hit = texts.find(o => rx.test(say(o, l))); }
      if (hit) hits.push({ n, x, txt: say(hit, l) });
    }
    if (!hits.length) return `<div class="empty"><h2>${t('找不到', 'Nothing found')}</h2><p>${t('换个词试试，中文英文都可以。', 'Try another word, in Chinese or English.')}</p></div>`;
    return `<p class="small soft" style="margin:16px 0 4px">${t(`${hits.length} 节`, count(hits.length, 'section'))}</p>` + hits.map(h => `<a class="hit" href="#notes-${h.n.id}" data-sec="${esc(h.x.id)}"><span class="small soft">${chName(h.n.id)}</span><h3>${esc(L(h.x.title))}</h3><p class="small">${snip(h.txt, rx)}</p></a>`).join('');
  }
  function snip(txt, rx) { const m = rx.exec(txt), i = m.index, s = m[0]; const a = Math.max(0, i - 24); return (a ? '…' : '') + esc(txt.slice(a, i)) + '<mark>' + esc(txt.slice(i, i + s.length)) + '</mark>' + esc(txt.slice(i + s.length, i + 70)); }

  const LABEL = { key: ['key-b', '必记', 'Must know'], trap: ['trap-b', '易混点', 'Easy to mix up'], eg: ['eg-b', '例子', 'Example'], calc: ['calc-b', '计算', 'Worked sum'], mnemo: ['mn-b', '记忆法', 'Memory aid'], now: ['now-b', '现实已更新，考试按课本', 'Changed in real life. The exam follows the book.'] };
  const fits = b => { const em = s => [...s].reduce((a, c) => a + (c > '\u2e7f' ? 1 : .55), 0), w = b.head.map((h, i) => Math.max(...[h, ...b.rows.map(r => r[i])].map(o => em(plain(o))))); return w.reduce((a, x) => a + Math.max(x / 2, Math.min(x, 6)) + 1.9, 0) <= 23.5; };
  function block(b) {
    if (b.t === 'p') return `<p class="blk">${rich(b)}</p>`;
    if (b.t === 'ul' || b.t === 'ol') return `<${b.t} class="blk">${b.items.map(x => `<li>${rich(x)}</li>`).join('')}</${b.t}>`;
    if (b.t === 'table') return `<div class="tb"><table class="${b.head.length > 2 && !fits(b) ? 'wide3' : ''}"><thead><tr>${b.head.map(h => `<th scope="col">${bold(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(plain(b.head[i]))}">${rich(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const [cls, zh, en] = LABEL[b.t];
    return `<div class="blk box ${cls}"><b>${t(zh, en)}</b>${b.t === 'key' || b.t === 'trap' ? bold(b) : rich(b)}${b.steps ? `<ol>${b.steps.map(x => `<li>${bold(x)}</li>`).join('')}</ol>` : ''}</div>`;
  }
  const anchor = id => 's-' + id.replace(/\W/g, '-');
  function vChapter(id) {
    const n = noteOf[id], i = NOTES.indexOf(n), nx = NOTES[i + 1], rd = S.read[id] || {};
    return `<div class="wrap read"><nav class="secnav" aria-label="${t('本章各节', 'Sections')}"><ul>${n.sections.map(x => `<li><a href="#notes-${id}" data-jump="${anchor(x.id)}" class="${rd[x.id] ? 'rd' : ''}">${esc(L(x.title))}</a></li>`).join('')}</ul></nav>
      <article><div class="chaphead"><a class="back" href="#notes">${I('left')}${t('全部章节', 'All chapters')}</a><h1 tabindex="-1">${esc(L(n.title))}</h1><p class="soft" style="margin-top:6px">${chName(id)}${t('，', ', ')}${partName(n.part)}</p><p style="margin-top:14px">${rich(n.summary)}</p></div>
      <div class="focus"><h2>${t('考试重点', 'Exam focus')}</h2><ul style="margin-top:8px">${n.focus.map(f => `<li><span>${bold(f)}</span></li>`).join('')}</ul></div>
      ${n.sections.map(x => { const k = BANK.filter(q => q.ch === id && q.sec === x.id).length; return `<section class="sec" id="${anchor(x.id)}"><header><h2>${esc(L(x.title))}</h2><span class="pg">${pageRef(n.part, x.pg)}</span></header>${x.blocks.map(block).join('')}
        <div class="acts" style="margin-top:20px">${k ? `<button class="btn pri" data-act="sec" data-ch="${id}" data-sec="${esc(x.id)}">${t(`读完，练 ${k} 题`, `Done, try ${count(k, 'question')}`)}</button>` : ''}<button class="btn line" data-act="read" data-ch="${id}" data-sec="${esc(x.id)}" aria-pressed="${!!rd[x.id]}">${rd[x.id] ? I('tick') + t('已读', 'Read') : t('标为已读', 'Mark as read')}</button></div></section>`; }).join('')}
      <div class="acts" style="padding:28px 0"><a class="btn pri" href="#go-${id}">${t('练整章', 'Practise this chapter')}</a>${nx ? `<a class="btn" href="#notes-${nx.id}">${t('下一章：', 'Next: ')}${esc(L(nx.title))}</a>` : ''}</div></article></div>${S.session ? `<a class="btn pri backq" href="#quiz">${I('left')}${t(`回到第 ${S.session.i + 1} 题`, `Back to question ${S.session.i + 1}`)}</a>` : ''}`;
  }

  // ---------- practice ----------
  let size = 20;
  const wrongIds = () => Object.keys(S.wrong).filter(id => by.has(id));
  function vPractice() {
    const st = Core.chapterStats(BANK, S), w = wrongIds().length, m = Object.keys(S.marks).length, past = BANK.filter(q => q.past).length, calc = BANK.filter(q => q.kind === 'calc').length, rom = BANK.filter(q => q.kind === 'roman').length;
    const line = (href, ic, zh, en, n, sub) => `<a class="row" href="${href}"><span class="num">${I(ic)}</span><span><span class="ti">${t(zh, en)}</span><span class="small soft">${sub}</span></span><span class="stat">${n}</span></a>`;
    return `<div class="wrap"><div class="head"><h1 tabindex="-1">${t('练习', 'Practice')}</h1><p>${t('选了答案马上知道对错，每个选项都有解释。', 'See the result at once, with a reason for every option.')}</p></div>
      <div class="acts" style="align-items:center"><div class="seg" role="group" aria-label="${t('每次几题', 'Questions per round')}">${[10, 20, 0].map(n => `<button data-act="size" data-v="${n}" aria-pressed="${size === n}">${n ? t(`${n} 题`, `${n}`) : t('全部', 'All')}</button>`).join('')}</div><a class="btn pri" href="#go-smart">${t(`智能混合练 ${size || 20} 题`, `Smart mix, ${size || 20} questions`)}</a></div>
      <div class="list" style="margin-top:22px">
      ${line('#wrong', 'x', '错题本', 'Missed questions', w, t('连续答对 2 次就会移出', 'Two right in a row clears one'))}
      ${line('#marks', 'star', '收藏', 'Saved', m, t('你标了星号的题', 'Questions you starred'))}
      ${past ? line('#go-past', 'repeat', '旧题考点', 'Points from old sets', past, t('公开的旧练习题考过的点，不是真考卷，题目按第十版重写', 'Points from old public practice sets, not real papers. Rewritten for the 10th edition')) : ''}
      ${line('#go-roman', 'grid', '组合题', 'I, II, III questions', rom, t('判断哪几句是对的', 'Work out which statements are right'))}
      ${calc ? line('#go-calc', 'drill', '计算题', 'Calculations', calc, t('考试一般不能用纸笔，练心算', 'Pen and paper are normally not allowed, so practise in your head')) : ''}</div>
      ${rowsBy(c => { const x = st[c.id] || { seen: 0, right: 0 }; return `<a class="row" href="#go-${c.id}"><span class="num">${noteOf[c.id].num}</span><span><span class="ti">${esc(L(noteOf[c.id].title))}</span><span class="bar" style="display:block"><i style="width:${x.seen / c.n * 100}%"></i></span></span><span class="stat">${x.seen ? `${t('答对 ', '')}${pct(x.right / x.seen)}%${t('', ' right')}<br>` : ''}${x.seen}/${c.n}</span></a>`; })}</div>`;
  }
  function vList(kind) {
    const ids = kind === 'wrong' ? wrongIds().sort((a, b) => S.q[b][3] - S.q[a][3]) : Object.keys(S.marks);
    const head = kind === 'wrong' ? t('错题本', 'Missed questions') : t('收藏', 'Saved');
    return `<div class="narrow"><div class="chaphead"><a class="back" href="#practice">${I('left')}${t('练习', 'Practice')}</a><h1 tabindex="-1">${head}</h1></div>
      ${ids.length ? `<div class="acts" style="margin:16px 0 20px"><a class="btn pri" href="#go-${kind}">${t(`练这 ${ids.length} 题`, `Practise ${count(ids.length, 'question')}`)}</a></div>${ids.map(id => review({ id, ord: [0, 1, 2, 3], pick: -2 }, kind === 'wrong' ? t(`还要连续答对 ${Core.MASTER - S.wrong[id]} 次`, `${Core.MASTER - S.wrong[id]} more right in a row to clear`) : '')).join('')}`
        : `<div class="empty"><h2>${kind === 'wrong' ? t('没有错题', 'No missed questions') : t('还没有收藏', 'Nothing saved yet')}</h2><p>${kind === 'wrong' ? t('做错的题会自动放进来。', 'Questions you miss will land here.') : t('做题时点星号就会收藏。', 'Tap the star on a question to save it.')}</p><a class="btn pri" href="#go-smart">${t('去练习', 'Practise')}</a></div>`}</div>`;
  }

  // ---------- a round of questions ----------
  function start(mode, qs, label, extra = {}) {
    if (!qs.length) { toast(t('这里还没有题目。', 'There are no questions here yet.')); return false; }
    const old = S.session;
    if (old?.mode === 'mock' && !extra.force) { ask(t('模拟考还没交卷', 'Your mock exam is still open'), t('开始新的一轮会放弃这份模拟考。', 'Starting something new will discard it.'), t('放弃并开始', 'Discard and start'), () => { S.session = null; start(mode, qs, label, extra); go('quiz'); }, t('回到模拟考', 'Back to the exam'), () => go('quiz'), 'bad'); return false; }
    S.session = { mode, label, back: /^(practice|wrong|marks|cards|notes)/.test(route) ? route : 'home', i: 0, items: Core.makeItems(qs), flags: {}, t: Date.now(), ...extra };
    save(); return true;
  }
  function begin(raw) {                                   // links such as #go-ch05, #go-wrong
    const [what, lim] = raw.split('~'), most = lim ? +lim : size, cap = l => most ? l.slice(0, most) : l;
    let qs, label;
    if (noteOf[what]) { qs = cap(Core.freshFirst(S, BANK.filter(q => q.ch === what))); label = noteOf[what].title; }
    else if (what === 'wrong') { qs = Core.shuffle(wrongIds()).slice(0, +lim || undefined).map(id => by.get(id)); label = { zh: '错题本', en: 'Missed questions' }; }
    else if (what === 'marks') { qs = Core.shuffle(Object.keys(S.marks)).map(id => by.get(id)); label = { zh: '收藏', en: 'Saved' }; }
    else if (what === 'past') { qs = cap(Core.freshFirst(S, BANK.filter(q => q.past))); label = { zh: '旧题考点', en: 'Points from old sets' }; }
    else if (what === 'roman' || what === 'calc') { qs = cap(Core.freshFirst(S, BANK.filter(q => q.kind === what))); label = what === 'calc' ? { zh: '计算题', en: 'Calculations' } : { zh: '组合题', en: 'I, II, III questions' }; }
    else { qs = Core.smart(BANK, S, what === 'smart10' ? 10 : size || 20, Date.now(), Math.random); label = { zh: '混合练习', en: 'Mixed round' }; }
    return start('drill', qs, label, { from: what });
  }

  const optHtml = (q, item, shown, live) => item.ord.map((o, i) => {
    const right = o === q.a, mine = item.pick === o;
    const cls = !shown ? (mine ? 'sel' : '') : right ? 'ok' : mine ? 'no' : '';
    const why = shown ? (right ? q.why : q.x[o]) : null;
    const mark = shown && right ? I('tick') : shown && mine ? I('x') : `<span>${ABC[i]}</span>`;
    const inner = `<span class="bub">${mark}</span><span class="tx">${rich(q.o[o])}${shown && (right || mine) ? `<span class="sr"> ${right ? t('正确答案', 'Right answer') : t('你的答案', 'Your answer')}</span>` : ''}${why ? `<span class="why">${bold(why)}</span>` : ''}</span>`;
    return live ? `<button class="opt ${cls}" data-act="pick" data-o="${o}"${shown ? ' disabled' : ''} aria-pressed="${mine}">${inner}</button>` : `<div class="opt ${cls}">${inner}</div>`;
  }).join('');
  const stHtml = q => q.st ? `<ul class="st">${q.st.map((x, i) => `<li><span>${ROMAN[i]}</span><span>${rich(x)}</span></li>`).join('')}</ul>` : '';
  const srcHtml = q => `<p class="src"><span>${pageRef(q.part, q.pg)}</span><a href="#notes-${q.ch}" data-sec="${esc(q.sec)}">${t('看这一节笔记', 'Read this section')}</a></p>`;
  function review(item, note = '') {
    const q = by.get(item.id), ok = item.pick === q.a;
    const f = item.pick === -2 ? '<span class="flag n">' + I('dash') : ok ? '<span class="flag g">' + I('tick') : item.pick < 0 ? '<span class="flag n">' + I('dash') : '<span class="flag">' + I('x');
    return `<details class="rev"><summary>${f}</span><span><span>${rich(q.q)}</span>${note ? `<span class="small soft" style="display:block">${note}</span>` : ''}</span>${I('down')}</summary><div class="in">${stHtml(q)}<div class="opts">${optHtml(q, item, true, false)}</div>${srcHtml(q)}</div></details>`;
  }

  function vQuiz() {
    const z = S.session; if (!z) return null;
    const mock = z.mode === 'mock', item = z.items[z.i], q = by.get(item.id), shown = !mock && item.pick >= 0;
    const ok = item.pick === q.a, end = z.i === z.items.length - 1, done = z.items.filter(x => x.pick >= 0).length;
    const n = noteOf[q.ch], sec = n.sections.find(x => x.id === q.sec);
    return `<div class="qbar"><div><button class="icon" data-act="leave" aria-label="${t('离开', 'Leave')}">${I('x')}</button>
      <span class="mid" id="clock" ${mock ? 'role="timer"' : ''}>${mock ? '' : `${z.i + 1} / ${z.items.length}`}</span>
      <button class="swap" data-act="lang" data-v="${S.lang === 'en' ? 'zh' : 'en'}" aria-label="${t('Switch to English', '切换到中文')}">${S.lang === 'en' ? '中文' : 'EN'}</button>
      ${mock ? `<button class="icon${z.flags[item.id] ? ' on' : ''}" data-act="flag" aria-pressed="${!!z.flags[item.id]}" aria-label="${t('标记，稍后再看', 'Flag to check later')}">${I('flag')}</button><button class="icon" data-act="palette" aria-label="${t('打开答题卡', 'Open answer sheet')}">${I('grid')}</button>`
        : `<button class="icon${S.marks[q.id] ? ' on' : ''}" data-act="mark" aria-pressed="${!!S.marks[q.id]}" aria-label="${t('收藏', 'Save')}">${I('star')}</button>`}</div>
      <div class="prog" style="display:block;height:4px;max-width:none"><i style="width:${(mock ? done : z.i + (shown ? 1 : 0)) / z.items.length * 100}%"></i></div></div>
    <div class="${mock ? 'qwide' : 'narrow'}"><article class="q"><p class="where">${mock ? t(`第 ${z.i + 1} 题，${partName(q.part)}`, `Question ${z.i + 1}, ${partName(q.part)}`) : `${chName(q.ch)}${t('，', ', ')}${esc(L(sec ? sec.title : n.title))}${q.past ? `<span class="tag">${t('旧题考过', 'In old sets')}</span>` : ''}`}</p>
      <h1 class="stem" tabindex="-1">${rich(q.q)}</h1>${stHtml(q)}<div class="opts" role="group" aria-label="${t('选项', 'Options')}">${optHtml(q, item, shown, true)}</div>${shown ? srcHtml(q) : ''}</article>
      ${mock ? `<aside aria-label="${t('答题卡', 'Answer sheet')}">${palHtml(z)}</aside>` : ''}</div>
    <div class="foot ${shown ? (ok ? 'g' : 'b') : ''}"><div>${mock ? `<button class="btn" data-act="prev"${z.i ? '' : ' disabled'}>${I('left')}<span class="sr">${t('上一题', 'Previous')}</span></button><p class="say" style="text-align:center"><small>${t(`答了 ${done} / ${z.items.length}`, `${done} of ${z.items.length} answered`)}</small></p>${end ? `<button class="btn pri" data-act="submit">${t('交卷', 'Submit')}</button>` : `<button class="btn pri" data-act="next">${t('下一题', 'Next')}</button>`}`
      : `<p class="say" role="status">${shown ? (ok ? (q.id in S.wrong ? t('答对了', 'Right') + `<small>${t('再对一次就移出错题本', 'One more and it leaves your missed list')}</small>` : t('答对了', 'Right')) : t('答错了', 'Not quite') + `<small>${t('已放进错题本', 'Added to your missed list')}</small>`) : `<small>${t('选一个答案', 'Pick an answer')}</small>`}</p><button class="btn pri" data-act="next"${shown ? '' : ' disabled'}>${end ? t('看结果', 'See results') : t('下一题', 'Next')}</button>`}</div></div>`;
  }
  const palHtml = z => { let p = ''; return `<div class="pal">${z.items.map((x, i) => { const q = by.get(x.id), h = q.part !== p ? `<h3>${partName(p = q.part)}</h3>` : ''; return `${h}<button data-act="goto" data-i="${i}" class="${x.pick >= 0 ? 'a' : ''}${i === z.i ? ' c' : ''}${z.flags[x.id] ? ' f' : ''}" aria-label="${t(`第 ${i + 1} 题`, `Question ${i + 1}`)}${x.pick >= 0 ? t('，已答', ', answered') : ''}${z.flags[x.id] ? t('，已标记', ', flagged') : ''}">${i + 1}</button>`; }).join('')}</div><div class="key pk" aria-hidden="true"><span><i class="a"></i>${t('已答', 'Answered')}</span><span><i></i>${t('没答', 'Blank')}</span><span><i class="f"></i>${t('标记', 'Flagged')}</span></div>`; };

  let clock = 0;
  function tick() {
    clearInterval(clock); const z = S.session; if (z?.mode !== 'mock') return;
    const paint = () => {
      const el = $('#clock'); if (S.session !== z) return clearInterval(clock);
      const s = Math.max(0, Math.round((z.end - Date.now()) / 1000));
      if (!s) { clearInterval(clock); finish(true); return; }
      if (el) { el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.classList.toggle('hot', s <= 300); }
    };
    paint(); if (S.session === z) clock = setInterval(paint, 1000);
  }
  function pick(o) {
    const z = S.session, item = z.items[z.i], q = by.get(item.id);
    if (z.mode === 'mock') { item.pick = o; save(); draw(true); return; }
    if (item.pick >= 0) return;
    const now = Date.now(), wasWrong = q.id in S.wrong; item.pick = o;
    Core.record(S, q.id, o === q.a, now);
    const d = Core.today(S, now); d.ch[q.ch] = (d.ch[q.ch] || 0) + 1; if (wasWrong) d.wrong++;
    save(); draw(true);
    const hit = $('.opt.no') || $('.opt.ok'), foot = $('.foot');
    if (hit && foot) { const r = hit.getBoundingClientRect(); if (r.bottom > foot.getBoundingClientRect().top - 12) hit.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    $('.foot .btn.pri')?.focus({ preventScroll: true });
  }
  function next(d) {
    const z = S.session; if (z.mode === 'drill' && d > 0 && z.items[z.i].pick < 0) return;
    if (d > 0 && z.i === z.items.length - 1) return z.mode === 'mock' ? submit() : finish();
    z.i = Math.min(z.items.length - 1, Math.max(0, z.i + d)); save(); draw(); $('.stem')?.focus({ preventScroll: true }); }
  function submit() {
    const z = S.session, blank = z.items.filter(x => x.pick < 0).length, fl = Object.keys(z.flags).length;
    ask(t('确定交卷吗？', 'Submit your paper?'), [blank ? t(`还有 ${blank} 题没答。`, `${count(blank, 'question')} not answered.`) : t('全部题目都答了。', 'Every question is answered.'), fl ? t(`标记了 ${fl} 题。`, `${count(fl, 'question')} flagged.`) : ''].join(t('', ' ')), t('交卷', 'Submit'), () => finish(), t('继续作答', 'Keep going'));
  }
  function finish(late) {
    const z = S.session; if (!z) return; clearInterval(clock); closeLayer();
    const now = Date.now(), r = Core.score(z.items, by);
    if (z.mode === 'mock') {
      for (const x of z.items) if (x.pick >= 0) Core.record(S, x.id, x.pick === by.get(x.id).a, now);
      Core.today(S, now).mocks++;
      S.mocks.push({ t: now, kind: z.kind, score: r.score, n: r.n, a: r.part.A || null, b: r.part.B || null });
    }
    last = { mode: z.mode, kind: z.kind, label: z.label, from: z.from, sec: z.sec, items: z.items, used: Math.min(now, z.end || now) - z.t, late: !!late };
    try { localStorage.setItem(KEY + '-last', JSON.stringify(last)); } catch {}
    S.session = null; save(); go('result');
  }
  let only = true;
  function vResult() {
    if (!last) return null;
    const r = Core.score(last.items, by), mock = last.mode === 'mock', list = only ? last.items.filter(x => x.pick !== by.get(x.id).a) : last.items, min = Math.max(1, Math.round(last.used / 60000));
    const weak = mock && r.pass ? ['A', 'B'].find(p => r.part[p] && r.part[p][0] / r.part[p][1] < .5) : '';
    const bar = (nm, [a, b]) => `<div><div class="t"><span>${nm}</span><span>${a} / ${b}</span></div><div class="meter${a / b < .5 ? ' low' : ''}"><i style="width:${a / b * 100}%"></i></div></div>`;
    const nt = last.sec && noteOf[last.from], at = nt ? nt.sections.findIndex(x => x.id === last.sec) : -1, on = nt && (nt.sections[at + 1] || nt.sections[at]);
    return `<div class="narrow"><section class="res">${mock ? `<span class="verdict ${weak ? 'm' : r.pass ? 'g' : 'b'}">${weak ? t(`总分及格，但 ${weak} 部分不到 50%`, `Pass overall, but Part ${weak} is under 50%`) : r.pass ? t('及格', 'Pass') : t('未及格', 'Not yet a pass')}</span>` : ''}<h1 tabindex="-1" class="big">${r.score}<small> / ${r.n}</small></h1>
      <p class="soft" style="margin-top:12px">${late(last)}${t(`用了 ${min} 分钟。`, `Took ${count(min, 'minute')}.`)}${r.blank ? t(`${r.blank} 题没答。`, ` ${count(r.blank, 'question')} left blank.`) : ''}</p></section>
      ${mock ? `<div class="bars">${['A', 'B'].filter(p => r.part[p]).map(p => bar(partName(p), r.part[p])).join('')}</div><p class="small soft">${t('Aii 公布的及格标准是 50%，没有说明 A、B 部分是否各自要及格，所以最好两部分都过 50%。', 'Aii publishes a 50% pass mark but does not say whether each part must pass on its own, so aim for 50% or more in both.')}</p>
      <h2 style="margin-top:30px">${t('各章表现', 'By chapter')}</h2><div class="bars">${Object.keys(r.ch).sort().map(c => bar(chFull(c), r.ch[c])).join('')}</div>` : ''}
      <div class="acts" style="margin:24px 0 30px">${on ? `<a class="btn pri" href="#notes-${last.from}" data-sec="${esc(on.id)}">${nt.sections[at + 1] ? t('读下一节', 'Read the next section') : t('回到笔记', 'Back to the notes')}</a>` : ''}${wrongIds().length ? `<a class="btn${on ? '' : ' pri'}" href="#go-wrong">${t('重做错题', 'Redo missed questions')}</a>` : ''}${mock ? `<a class="btn" href="#mock">${t('再考一次', 'Another mock exam')}</a>` : on ? '' : `<a class="btn ${wrongIds().length ? '' : 'pri'}" href="#go-${last.from && !['wrong', 'marks'].includes(last.from) ? last.from : 'smart'}">${t('再来一轮', 'Another round')}</a>`}<a class="btn line" href="#home">${t('回到今天', 'Back to Today')}</a></div>
      <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center"><h2>${t('检讨', 'Review')}</h2><div class="seg" role="group" aria-label="${t('显示哪些题', 'Which questions')}"><button data-act="only" data-v="1" aria-pressed="${only}">${t('答错的', 'Missed')}</button><button data-act="only" data-v="" aria-pressed="${!only}">${t('全部', 'All')}</button></div></div>
      ${list.length ? list.map(x => review(x)).join('') : `<div class="empty"><h2>${t('全对', 'All correct')}</h2><p>${t('这一轮没有错题。', 'You missed nothing this time.')}</p></div>`}</div>`;
  }
  const late = l => l.late ? t('时间到，已自动交卷。 ', 'Time ran out, so your paper was submitted. ') : '';

  // ---------- mock ----------
  const PAPER = { full: ['完整模拟考', 'Full mock exam', 'A、B 部分各 50 题。题数和时间跟真的考试一样，题目是我们自己写的。', '50 questions from each part. Same number and time as the real paper, but the questions are our own.'], past: ['旧题考点卷', 'Points from old sets', '100 题都考公开旧练习题里出现过的点。不是历年试卷，Aii 没有公开真题。', 'All 100 questions test points seen in old public practice sets. These are not past papers, as Aii has released none.'], a: ['只考 A 部分', 'Part A only', '基础、原则、法规、契约、代理、医疗保险', 'Principles, regulation, contracts, agency and health cover'], b: ['只考 B 部分', 'Part B only', '普通保险的产品、核保、索赔、代理员条例', 'General insurance products, underwriting, claims and agent rules'], mini: ['快测', 'Quick test', '时间不够时先测一下', 'When you are short of time'] };
  const MOCK = 'https://aiiasia.org/programmes/practice-examination/', SRC = 'https://aiiasia.org/programmes/pre-contract-examination-for-insurance-agents-pceia/', RULES = 'https://aiiasia.org/wp-content/uploads/2026/03/Rules-and-regulations-for-all-Aii-Examination-Candidates-and-Students-2026-updated-01072026.pdf', TECH = 'https://aiiasia.org/wp-content/uploads/2026/03/VCBE-Minim-Technical-Requirements-2026-updated-01.07.2026.pdf';
  const DAYS = [
    ['形式', 'Format', 'AB 卷 100 题（A 部分 50 题，B 部分 50 题），2 小时，50% 及格，可选中文。', 'The AB paper has 100 questions, 50 from each part, in 2 hours. The pass mark is 50%. Chinese is available.'],
    ['在哪里考', 'Where', '用自己的电脑线上考，由监考员通过 Zoom 看着，全程录影。', 'Online on your own computer, watched live over Zoom and recorded.'],
    ['证件', 'ID', '原装身份证或驾照。护照只限非马来西亚公民。没有证件不能考，也不退费。', 'Original MyKad or driving licence. A passport is only for non-Malaysians. No ID means no exam and no refund.'],
    ['提早进场', 'Be early', '开考前 45 分钟用手机加入 Zoom，名字要跟身份证上的全名一样。开考前 30 分钟停止入场。断线要在 5 分钟内重新加入。', 'Join Zoom on your phone 45 minutes before, with your full name exactly as on your IC. Entry closes 30 minutes before the start. If you drop out, rejoin within 5 minutes.'],
    ['房间', 'Room', '一个人在有墙的房间，关上门。不能戴帽子、耳机或智能手表，也不能用虚拟背景。', 'Be alone in a walled room with the door closed. No hat, earphones or smart watch, and no virtual background.'],
    ['电脑', 'Computer', '只能用一个屏幕，不能用平板。最好别用公司电脑，保安密码没有关掉就不准考。最迟考前 1 天装好考试浏览器，做完示范测试，否则不能考，也不退费。', 'One screen only, no tablet. Avoid a company laptop: if its security password is still on, you cannot sit. Install the exam browser and finish the demo test at least 1 day before, or you cannot sit and get no refund.'],
    ['桌面', 'Desk', '没有允许就不能有纸、笔、笔记。准备一面大镜子，让监考员看到屏幕边缘。考试时不能上厕所，只能喝水。', 'No pens, paper or notes unless allowed. Have a large mirror ready to show the edges of your screen. No toilet breaks. Water only.']
  ];
  function vMock() {
    return `<div class="wrap"><div class="head"><h1 tabindex="-1">${t('模拟考', 'Mock exam')}</h1><p>${t('考试时不显示对错，交卷后才检讨。', 'No answers are shown until you submit.')}</p></div>${S.session?.mode === 'mock' ? resume() : ''}
      <div class="papers">${Object.entries(PAPER).map(([k, [zh, en, a, b]]) => `<section class="paper${k === 'full' ? ' main' : ''}"><div><h2>${t(zh, en)}</h2><p class="soft">${t(a, b)}</p></div><div class="go"><div class="fig"><span>${Core.PAPERS[k].n}<small class="soft">${t('题', 'questions')}</small></span><span>${Core.PAPERS[k].min}<small class="soft">${t('分钟', 'minutes')}</small></span></div><button class="btn${k === 'full' ? '' : ' pri'}" data-act="paper" data-k="${k}">${t('开始', 'Start')}</button></div></section>`).join('')}</div>
      <p class="small soft" style="margin-top:14px">${t('各章题数是我们按内容多少估计的，Aii 没有公布比例。只考一部分的时间是按完整考试的一半计算。', 'Questions per chapter are our own estimate, as Aii does not publish a split. Single-part time is half of the full paper.')}</p>
      <section class="info"><h2>${t('官方题目', 'Official questions')}</h2><p style="margin-top:8px">${t('课本每章后面有“自我评估习题”，答案在书末，值得先做。', 'Each textbook chapter ends with a self-test, with answers at the back of the book. Do those first.')}</p><p style="margin-top:8px">${t('Aii 没有公开历年真题，但官网有卖中文 AB 模拟卷：100 题，120 分钟，RM30。7 天内可以重复做，考前 3 至 5 天买最合适。', 'Aii releases no past papers, but it sells a Chinese AB practice paper: 100 questions, 120 minutes, RM30. You can repeat it for 7 days, so three to five days before the exam is the best time to buy.')} <a href="${MOCK}" target="_blank" rel="noopener">${t('去 Aii 官网', 'Go to the Aii site')}</a></p></section>
      ${S.mocks.length ? `<section class="info"><h2>${t('成绩记录', 'Your results')}</h2><ul class="past">${S.mocks.slice(-10).reverse().map(m => `<li><span>${t(...PAPER[m.kind || 'full'])}<span class="small soft" style="display:block">${new Intl.DateTimeFormat(S.lang === 'en' ? 'en-GB' : 'zh-CN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(m.t)}</span></span><span class="meter${m.score / m.n < .5 ? ' low' : ''}"><i style="width:${m.score / m.n * 100}%"></i></span><b style="text-align:right">${pct(m.score / m.n)}%</b></li>`).join('')}</ul></section>` : ''}
      <section class="info" id="s-examday"><h2>${t('真正考试当天', 'On the real exam day')}</h2><dl>${DAYS.map(([a, b, c, d]) => `<div><dt>${t(a, b)}</dt><dd>${t(c, d)}</dd></div>`).join('')}</dl>
      <div class="acts" style="margin-top:18px"><button class="btn" data-act="setup" aria-pressed="${!!S.setup}">${S.setup ? I('tick') : ''}${S.setup ? t('考试浏览器已准备好', 'Exam browser is ready') : t('我装好了浏览器，也做完示范测试', 'I installed the browser and finished the demo test')}</button></div>
      <p class="small soft" style="margin-top:14px">${t('2026 年 12 月 25 日查自 Aii：', 'Checked on the Aii site on 25 December 2026: ')}<a href="${SRC}" target="_blank" rel="noopener">${t('考试页面', 'exam page')}</a>${t('、', ', ')}<a href="${RULES}" target="_blank" rel="noopener">${t('考试规则', 'rules')}</a>${t('、', ', ')}<a href="${TECH}" target="_blank" rel="noopener">${t('电脑要求', 'computer requirements')}</a>${t('。规则可能更新，考前请再看一次。', '. Rules can change, so check again before your exam.')}</p></section></div>`;
  }

  // ---------- memorise ----------
  let scope = 'all', deck = null, open = false, cover = false;
  const inScope = x => scope === 'all' || x.part === scope || x.ch === scope || x.id === scope;
  function vCards(tab) {
    const seg = [['cards', '卡片', 'Cards'], ['cards-numbers', '必背数字', 'Numbers'], ['cards-traps', '易混点', 'Mix-ups']];
    const pickScope = `<label class="sr" for="scope">${t('范围', 'Chapters')}</label><select id="scope"><option value="all">${t('全部章节', 'All chapters')}</option>${['A', 'B'].map(p => `<option value="${p}"${scope === p ? ' selected' : ''}>${partName(p)}</option>`).join('')}${NOTES.map(n => `<option value="${n.id}"${scope === n.id ? ' selected' : ''}>${chFull(n.id)}</option>`).join('')}</select>`;
    let body = '';
    if (tab === 'cards') {
      const now = Date.now(), pool = CARDS.filter(inScope);
      if (!deck) deck = Core.shuffle(Core.cardsDue(S, pool, now)).slice(0, 20).map(c => c.id);
      const c = CARDS.find(x => x.id === deck[0]), known = pool.filter(x => S.cards[x.id]?.[0] >= 1).length;
      body = `<div class="tools">${pickScope}</div>` + (c ? `<p class="small soft" style="margin-bottom:10px">${t(`这一轮剩 ${deck.length} 张，记住了 ${known} / ${pool.length} 张`, `${deck.length} left this round, ${known} of ${pool.length} known`)}</p>
        <button class="fc${open ? ' open' : ''}" data-act="flip" aria-expanded="${open}"><span class="f">${bold(c.f)}</span>${open ? `<span class="b">${bold(c.b)}</span><span class="small soft">${pageRef(c.part, c.pg)}</span>` : `<span class="small soft">${t('点一下看答案', 'Tap to see the answer')}</span>`}</button>
        <div class="pair">${open ? `<button class="btn bad" data-act="grade" data-v="0">${t('还不会', 'Not yet')}</button><button class="btn pri" data-act="grade" data-v="1">${t('会了', 'Got it')}</button>` : `<button class="btn pri" style="grid-column:1/-1" data-act="flip">${t('看答案', 'Show answer')}</button>`}</div>`
        : `<div class="empty"><h2>${t('这一批背完了', 'This batch is done')}</h2><p>${t('会了的卡片隔几天会再出现。', 'Cards you know will come back in a few days.')}</p>${Core.cardsDue(S, pool, now).length ? `<button class="btn pri" data-act="more">${t('再来 20 张', 'Another 20')}</button>` : `<button class="btn" data-act="again">${t('全部再背一次', 'Go through all again')}</button>`}</div>`);
    } else if (tab === 'cards-numbers') {
      body = `<div class="tools">${pickScope}<button class="btn${cover ? ' pri' : ''}" data-act="cover" aria-pressed="${cover}">${cover ? t('显示数字', 'Show numbers') : t('遮住数字考自己', 'Hide numbers to test yourself')}</button></div>` +
        NOTES.filter(n => (n.numbers || []).length && inScope({ id: n.id, part: n.part })).map(n => `<section style="margin-top:26px"><h2>${chFull(n.id)}</h2><ul class="nums">${n.numbers.map(x => `<li>${cover ? `<button class="n cov" data-act="peek" aria-label="${t('显示数字', 'Show number')}">${esc(t(x.n, x.n_en || x.n))}</button>` : `<span class="n">${esc(t(x.n, x.n_en || x.n))}</span>`}<span>${rich(x)}</span></li>`).join('')}</ul></section>`).join('');
    } else {
      body = `<div class="tools">${pickScope}</div>` + NOTES.filter(n => inScope({ id: n.id, part: n.part })).map(n => { const l = n.sections.flatMap(x => x.blocks.filter(b => b.t === 'trap').map(b => [x, b])); return l.length ? `<section style="margin-top:26px"><h2>${chFull(n.id)}</h2>${l.map(([x, b]) => `<div class="blk box trap-b"><b>${esc(L(x.title))}</b>${bold(b)}</div>`).join('')}</section>` : ''; }).join('');
    }
    return `<div class="narrow"><div class="head"><h1 tabindex="-1">${t('背诵', 'Revise')}</h1></div><div class="seg fill" role="group" aria-label="${t('背诵方式', 'What to revise')}">${seg.map(([id, zh, en]) => `<button data-act="nav" data-v="${id}" aria-pressed="${tab === id}">${t(zh, en)}</button>`).join('')}</div>${body}</div>`;
  }

  // ---------- pages ----------
  let route = '', busy = false;
  const go = r => { if (location.hash === '#' + r) show(); else location.hash = r; };
  function view() {
    const [a, ...rest] = route.split('-'), b = rest.join('-');
    if (a === 'notes') return b && noteOf[b] ? ['notes', vChapter(b)] : ['notes', vNotes()];
    if (a === 'practice') return ['practice', vPractice()];
    if (a === 'wrong' || a === 'marks') return ['practice', vList(a)];
    if (a === 'mock') return ['mock', vMock()];
    if (a === 'cards') return ['cards', vCards(['cards', 'cards-numbers', 'cards-traps'].includes(route) ? route : 'cards')];
    if (a === 'quiz') return ['', vQuiz(), true];
    if (a === 'result') return ['', vResult()];
    return ['home', vHome()];
  }
  function draw(keep) {
    if (!full && route !== 'home') return;
    const y = scrollY, [tab, html, b] = view(), was = keep && document.activeElement, f = was?.dataset?.act && (was.className === 'swap' ? '.swap' : `[data-act=${was.dataset.act}]` + ['o', 'v', 'k', 'sec'].map(k => was.dataset[k] === undefined ? '' : `[data-${k}="${CSS.escape(was.dataset[k])}"]`).join(''));
    if (html === null) { history.replaceState(null, '', '#home'); route = 'home'; return draw(); }
    busy = !!b; document.body.classList.toggle('busy', busy); frame(tab);
    const m = $('main'); m.innerHTML = html; m.classList.toggle('in', !keep); if (!keep && route === 'result') countUp();
    if (keep) { $('.q')?.style.setProperty('animation', 'none'); scrollTo(0, y); if (f) $(f)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
    document.title = `PCEIA ${t('备考', 'Study')}`;
    if (busy) tick(); else clearInterval(clock);
    if (route.startsWith('notes-')) spy();
  }
  function countUp() {                                     // the score counts up once, unless motion is turned off
    const el = $('.big')?.firstChild, n = +el?.data; if (!n || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const t0 = performance.now(), step = now => { if (!el.isConnected) return; const k = Math.min(1, (now - t0) / 700); el.data = Math.round(n * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); setTimeout(() => { el.data = n; }, 900);
  }
  let toSec = ''; const spot = {};
  addEventListener('scroll', () => { if (route.startsWith('notes-') && scrollY) spot[route] = scrollY; }, { passive: true });
  function show() {
    closeLayer(); let r = 'home'; try { r = decodeURIComponent(location.hash.slice(1)) || r; } catch {}
    if (!full && r !== 'home') { route = ''; frame(r.split('-')[0]); $('main').innerHTML = `<div class="wrap"><div class="head"><h1 tabindex="-1">${t('正在打开…', 'Opening…')}</h1></div></div>`; return; }
    if (r.startsWith('go-')) { const ok = begin(r.slice(3)); r = ok ? 'quiz' : (route && !route.startsWith('go') ? route : 'practice'); history.replaceState(null, '', '#' + r); }
    if (r !== 'cards') { open = false; if (r.split('-')[0] !== 'cards') deck = null; }
    route = r;
    if (r === 'cards-numbers' || r === 'cards-traps') { Core.today(S, Date.now()).sheet = 1; save(); }
    const at0 = spot[r]; draw();
    const el = toSec && $('#' + anchor(toSec)); toSec = '';
    if (el) el.scrollIntoView(); else if (at0) scrollTo(0, at0); else if (ready) ($('main h1') || $('main')).focus({ preventScroll: true });
  }
  let seen = null;
  function spy() {
    seen?.disconnect(); const links = Object.fromEntries($$('[data-jump]').map(a => [a.dataset.jump, a]));
    const on = id => { for (const [k, a] of Object.entries(links)) { const x = k === id; if (x && !a.classList.contains('on')) { const u = a.closest('ul'); if (u.scrollWidth > u.clientWidth) u.scrollTo({ left: a.offsetLeft - 60, behavior: 'smooth' }); } a.classList.toggle('on', x); x ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); } };
    seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) on(e.target.id); }, { rootMargin: '-25% 0px -65% 0px' });
    $$('.sec').forEach(x => seen.observe(x));
  }

  // ---------- dialogs ----------
  let back = null, yes = null, no = null;
  function layer(html, label) {
    closeLayer(); back = document.activeElement; const d = document.createElement('div'); d.className = 'layer'; d.id = 'layer';
    d.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">${html}</div>`;
    document.body.append(d); document.body.style.overflow = 'hidden'; $('#app').inert = true; $('.panel', d).focus();
    d.addEventListener('click', e => { if (e.target === d) closeLayer(); });
  }
  function closeLayer() { const d = $('#layer'); if (!d) return; d.remove(); document.body.style.overflow = ''; $('#app').inert = false; const b = back?.isConnected ? back : back?.dataset?.act && $(`[data-act=${back.dataset.act}]`); b?.focus?.({ preventScroll: true }); back = null; yes = no = null; }
  function ask(title, text, ok, f, cancel = t('取消', 'Cancel'), g = null, look = 'pri') { layer(`<header><h2>${title}</h2><button class="icon" data-act="shut" aria-label="${t('关闭', 'Close')}">${I('x')}</button></header><p>${text}</p><div class="acts"><button class="btn" data-act="no">${cancel}</button><button class="btn ${look}" data-act="yes">${ok}</button></div>`, title); yes = f; no = g; }
  function settings() {
    const seg = (k, v, opts) => `<div class="seg fill" role="group">${opts.map(([id, l]) => `<button data-act="${k}" data-v="${id}" aria-pressed="${v === id}">${l}</button>`).join('')}</div>`;
    layer(`<header><h2>${t('设置', 'Settings')}</h2><button class="icon" data-act="no" aria-label="${t('关闭', 'Close')}">${I('x')}</button></header>
      <div class="f"><label for="exam2"><b>${t('考试日期', 'Exam date')}</b></label><input type="date" id="exam2" value="${S.exam}"></div>
      <div class="f"><b>${t('外观', 'Appearance')}</b>${seg('theme', S.theme, [['auto', t('自动', 'Auto')], ['light', t('浅色', 'Light')], ['dark', t('深色', 'Dark')]])}</div>
      <div class="f"><b>${t('进度', 'Progress')}</b><p class="small soft">${t('进度只存在这台设备的这个浏览器里，不会上传，也不会同步到其他设备。', 'Progress stays in this browser on this device. It is not uploaded and does not sync.')}</p><div><button class="btn bad" data-act="wipe">${t('清除全部进度', 'Erase all progress')}</button></div></div>
      <div class="f"><b>${t('关于', 'About')}</b><p class="small soft">${t('自学工具，不是 Aii 的官方网站。笔记和题目是我们自己写的，答案以第十版课本为准。', 'A self-study tool, not an official Aii site. The notes and questions are our own, and the answers follow the 10th edition textbook.')}</p></div>
      <div class="f"><b>${t('关于', 'About')}</b><p class="small soft">${t('内容按 PCEIA 课本第十版（2025）自行编写，题目不是真实考题。本站与亚洲保险学院（Aii）没有关系。', 'Written in our own words from the 10th edition PCEIA textbook (2025). These are not real exam questions. This site is not connected with the Asian Institute of Insurance (Aii).')}</p></div>`, t('设置', 'Settings'));
  }
  let toastT = 0;
  function toast(m) { $('.toast')?.remove(); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = m; document.body.append(d); clearTimeout(toastT); toastT = setTimeout(() => d.remove(), 3600); }

  // ---------- events ----------
  const ACT = {
    lang: d => { S.lang = d.v; save(); draw(true); tick(); }, settings, shut: () => closeLayer(), yes: () => { const f = yes; closeLayer(); f?.(); }, no: () => { const f = no; closeLayer(); f?.(); },
    theme: d => { S.theme = d.v; save(); frame($('.tabs [aria-current]')?.hash.slice(1)); $$('#layer [data-act=theme]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)); },
    wipe: () => ask(t('清除全部进度？', 'Erase all progress?'), t('做题记录、错题本、收藏、卡片和模拟考成绩都会删除，不能恢复。', 'Answers, missed and saved questions, cards and mock results will be deleted. This cannot be undone.'), t('清除', 'Erase'), () => { const keep = { lang: S.lang, theme: S.theme, exam: S.exam }; Object.assign(S, Core.blank(), keep); last = null; try { localStorage.removeItem(KEY + '-last'); } catch {} save(); go('home'); toast(t('已清除', 'Erased')); }, undefined, null, 'bad'),
    day: d => { S.exam = d.v; S.plan = null; save(); draw(); $('main h1').focus({ preventScroll: true }); }, exam: () => { const e = $('#exam'), v = e.value; if (/^20\d\d-/.test(v) && v >= Core.dayKey(Date.now())) ACT.day({ v }); else { toast(t('请选今天或以后的日期。', 'Pick today or a later date.')); e.focus(); } },
    size: d => { size = +d.v; draw(true); }, nav: d => go(d.v),
    read: (d, el) => { const r = S.read[d.ch] ||= {}; const on = !r[d.sec]; on ? r[d.sec] = 1 : delete r[d.sec]; save(); el.setAttribute('aria-pressed', on); el.innerHTML = on ? I('tick') + t('已读', 'Read') : t('标为已读', 'Mark as read'); $(`[data-jump="${anchor(d.sec)}"]`)?.classList.toggle('rd', on); },
    sec: d => { (S.read[d.ch] ||= {})[d.sec] = 1; const n = noteOf[d.ch]; if (start('drill', Core.freshFirst(S, BANK.filter(q => q.ch === d.ch && q.sec === d.sec)), n.sections.find(x => x.id === d.sec).title, { from: d.ch, sec: d.sec })) go('quiz'); },
    paper: d => { const p = Core.PAPERS[d.k], now = Date.now(); if (start('mock', Core.paper(d.k, BANK, S, Math.random), { zh: PAPER[d.k][0], en: PAPER[d.k][1] }, { kind: d.k, end: now + p.min * 60000 })) go('quiz'); },
    pick: d => pick(+d.o), next: () => next(1), prev: () => next(-1), submit,
    goto: d => { S.session.i = +d.i; closeLayer(); save(); draw(); $('.stem')?.focus({ preventScroll: true }); },
    flag: () => { const z = S.session, id = z.items[z.i].id; z.flags[id] ? delete z.flags[id] : z.flags[id] = 1; save(); draw(true); },
    mark: () => { const id = S.session.items[S.session.i].id; S.marks[id] ? delete S.marks[id] : S.marks[id] = 1; save(); draw(true); toast(S.marks[id] ? t('已收藏', 'Saved') : t('已取消收藏', 'Removed')); },
    palette: () => layer(`<header><h2>${t('答题卡', 'Answer sheet')}</h2><button class="icon" data-act="no" aria-label="${t('关闭', 'Close')}">${I('x')}</button></header>${palHtml(S.session)}<div class="acts"><button class="btn pri" data-act="submit">${t('交卷', 'Submit')}</button></div>`, t('答题卡', 'Answer sheet')),
    leave: () => { const z = S.session; if (z.mode === 'mock') ask(t('离开模拟考？', 'Leave the mock exam?'), t('时间会继续走。你可以从“今天”页面回来，或者现在放弃。', 'The clock keeps running. You can come back from Today, or give up now.'), t('先离开', 'Leave for now'), () => go('home'), t('放弃这份', 'Give up'), () => ask(t('放弃这份模拟考？', 'Give up this paper?'), t('已经作答的会全部删除，不能恢复。', 'Your answers will be deleted. This cannot be undone.'), t('放弃', 'Give up'), () => { S.session = null; clearInterval(clock); save(); go('mock'); }, t('继续作答', 'Keep going'), null, 'bad')); else { if (!z.items.some(x => x.pick >= 0)) { S.session = null; save(); } if (z.sec) { toSec = z.sec; go('notes-' + z.from); } else go(z.back || 'home'); } },
    only: d => { only = !!d.v; draw(true); }, flip: () => { open = !open; draw(true); $('.fc')?.focus({ preventScroll: true }); },
    grade: d => { const id = deck.shift(); Core.gradeCard(S, id, d.v === '1', Date.now()); if (d.v !== '1') deck.splice(Math.min(3, deck.length), 0, id); open = false; save(); draw(true); $('.fc')?.focus({ preventScroll: true }); },
    setup: () => { S.setup = S.setup ? 0 : 1; save(); draw(true); },
    more: () => { deck = null; draw(); }, again: () => { deck = Core.shuffle(CARDS.filter(inScope)).map(c => c.id); draw(); },
    cover: () => { cover = !cover; draw(true); }, peek: (d, el) => { const s = document.createElement('span'); s.className = 'n'; s.textContent = el.textContent; el.replaceWith(s); }
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a) {
      if (a.id === 'skip') { e.preventDefault(); $('main').focus(); return; }
      if (a.dataset.jump) { e.preventDefault(); $('#' + a.dataset.jump)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); return; }
      if (a.dataset.sec) toSec = a.dataset.sec;
      if (a.hash === location.hash) { e.preventDefault(); show(); }
      return;
    }
    const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act]?.(b.dataset, b);
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'scope') { scope = e.target.value; deck = null; open = false; draw(true); $('#scope')?.focus(); }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'exam2') { const v = e.target.value; if (v && !/^20\d\d-/.test(v)) return; S.exam = v; S.plan = null; save(); if (!busy) { const p = $('#layer'); draw(true); if (p) $('#app').inert = true; } }
    if (e.target.id === 'find' && !e.isComposing) look(e.target); });
  const look = el => { query = el.value; $('#found').innerHTML = found(); };
  document.addEventListener('compositionend', e => { if (e.target.id === 'find') look(e.target); });
  document.addEventListener('keydown', e => {
    if ($('#layer')) {
      if (e.key === 'Escape') { e.preventDefault(); closeLayer(); }
      if (e.key === 'Tab') { const f = $$('#layer button,#layer input,#layer a').filter(x => !x.disabled), i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
      return;
    }
    if (e.target.id === 'exam' && e.key === 'Enter') { e.preventDefault(); ACT.exam(); return; }
    if (!busy || e.ctrlKey || e.metaKey || e.altKey) return;
    const z = S.session, k = e.key.toLowerCase(), i = '1234'.includes(k) ? +k - 1 : 'abcd'.indexOf(k);
    if (k.length === 1 && i >= 0) { e.preventDefault(); pick(z.items[z.i].ord[i]); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); if (z.mode === 'mock' && z.i === z.items.length - 1) return; next(1); }
    else if (e.key === 'ArrowLeft' && z.mode === 'mock') { e.preventDefault(); next(-1); }
  });
  addEventListener('hashchange', show);
  addEventListener('storage', e => { if (e.key === KEY && !busy) location.reload(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (busy) tick(); else if (route === 'home') draw(true); } });
  matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change', () => { if (S.theme === 'auto') draw(true); });

  // a mock exam that ran out of time while the page was closed is marked straight away
  let ready = false;
  const over = S.session?.mode === 'mock' && S.session.end <= Date.now();
  if (!over && /^#?(home)?$/.test(location.hash)) show();
  function boot() {
    read('data-notes').forEach((n, i) => Object.assign(NOTES[i], n)); read('data-questions').forEach((q, i) => Object.assign(BANK[i], q));
    CARDS.push(...NOTES.flatMap(n => n.cards.map((c, i) => ({ ...c, id: `${n.id}-c${i}`, ch: n.id, part: n.part }))));
    full = true;
    if (over) finish(true); else if (route !== 'home') show();
    ready = true;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch {}
  if ('serviceWorker' in navigator && location.protocol === 'https:' && self === top && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
