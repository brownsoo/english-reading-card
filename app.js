{
const PASS = 80, CARDS = 2, MOST = 10, TRIES = 3, KEY = 'malhaebogi-1';
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const today = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

// ── 저장: 이 기기에 먼저 두고, db가 열리면 다른 기기와 맞춘다 ──
let mem = { view: 'home', kid: 'g1', open: {}, rounds: [], settings: null, draft: null };
try { mem = { ...mem, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
// 하던 카드는 아이마다 따로 두고, 날이 바뀌면 새로 시작한다.
const round = () => mem.open[mem.kid];
for (const k in mem.open) if (mem.open[k]?.date !== today()) delete mem.open[k];
if (mem.view === 'play' && !round()) mem.view = 'home';
if (mem.view === 'end' && !mem.rounds.some(r => r.id === mem.last)) mem.view = 'home';
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...mem, rounds: mem.rounds.slice(0, 200) })); } catch {} };

let db = null, sync = 'wait'; // wait | on | off
const sending = new Set();
const body = r => { const { unsent, ...x } = r; return x; };
async function send(r) {
  if (!db || sending.has(r.id)) return; // 저장 중에 온 알림 때문에 거듭 보내지 않는다
  sending.add(r.id);
  try {
    let sent;
    do { sent = JSON.stringify(body(r)); await db.doc('rounds/' + r.id).set(JSON.parse(sent)); } while (sent !== JSON.stringify(body(r)));
    r.unsent = false;
  } catch { r.unsent = true; }
  sending.delete(r.id); keep();
}
(async () => {
  try { db = await window.claude?.use('db') || null; } catch {}
  if (!db) { sync = 'off'; if (mem.view === 'parent') drawParent(); return; }
  const slow = setTimeout(() => fail(), 10000);
  const fail = () => { sync = 'off'; if (mem.view === 'parent') drawParent(); };
  db.collection('rounds').orderBy('at', 'desc').limit(200).onSnapshot(q => {
    const mine = new Map(mem.rounds.map(r => [r.id, r]));
    for (const d of q.docs) if (!mine.get(d.id)?.unsent) mine.set(d.id, { ...d.data(), id: d.id });
    mem.rounds = [...mine.values()].sort((a, b) => b.at - a.at);
    keep();
    if (!q.metadata?.fromCache) mem.rounds.filter(r => r.unsent).forEach(send);
    if (mem.view === 'parent') drawRecords();
  }, fail);
  db.doc('settings/main').onSnapshot(s => {
    if (s.metadata?.fromCache && !s.exists) return;
    if (!s.metadata?.fromCache) { sync = 'on'; clearTimeout(slow); }
    if (s.exists) mem.settings = s.data();
    keep();
    if (mem.view === 'parent') { mem.draft ? drawSave() : drawParent(); }
    if (mem.view === 'home') draw();
  }, fail);
})();

const kidOf = k => upgrade(k, { ...window.DEFAULTS[k], known: basics(k).length, ...(mem.settings?.[k] && { known: 20, ...mem.settings[k] }) });
const countOf = d => Math.min(MOST, Math.max(1, Math.round(+d?.count) || CARDS)); // 한 판에 읽는 카드 수
const basics = k => listOf(window.DEFAULTS[k].text);
const listOf = text => String(text).split('\n').map(l => { const [s, k = ''] = l.split('|'); return { s: s.trim(), k: k.trim() }; })
  .filter(c => Score.tokens(c.s).length);

// 기본 문장이 늘어나면, 전에 저장한 목록 뒤에 새 문장만 덧붙인다. known은 저장할 때 있던 기본 문장 수다.
// 기본 문장을 절반 넘게 지운 목록은 직접 고른 것으로 보고 그대로 둔다.
function upgrade(k, d) {
  const all = basics(k), known = d.known || 20;
  if (known >= all.length) return d;
  const mine = new Set(listOf(d.text).map(c => c.s)), old = all.slice(0, known);
  const fresh = old.filter(c => mine.has(c.s)).length * 2 >= old.length ? all.slice(known).filter(c => !mine.has(c.s)) : [];
  return { ...d, known: all.length, text: [d.text.trimEnd(), ...fresh.map(c => `${c.s} | ${c.k}`)].join('\n') };
}
if (mem.draft) for (const k in mem.draft) mem.draft[k] = upgrade(k, mem.draft[k]);

// ── 그림 ──
// 삼색 고양이. mood: idle(기본) | listen(귀에 앞발을 대고 듣기) | happy(두 앞발 들고 기뻐하기)
const cat = mood => {
  const up = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="13" ry="14" fill="#fff"/><path d="M${x - 4} ${y - 11}v7M${x + 4} ${y - 11}v7" stroke="#d9c7b4" stroke-width="2.5" stroke-linecap="round"/>`;
  const arm = d => `<path d="${d}" stroke="#fff" stroke-width="25" stroke-linecap="round" fill="none"/>`;
  const down = x => `<path d="M${x} 160v44" stroke="#fff" stroke-width="25" stroke-linecap="round"/><path d="M${x - 5} 207v7M${x + 4} 207v7" stroke="#d9c7b4" stroke-width="2.5" stroke-linecap="round"/>`;
  const eyes = mood === 'happy'
    ? '<path d="M66 84q11-15 22 0M112 84q11-15 22 0" stroke="#241a4a" stroke-width="5.5" stroke-linecap="round" fill="none"/>'
    : '<ellipse cx="77" cy="81" rx="10" ry="12" fill="#241a4a"/><ellipse cx="123" cy="81" rx="10" ry="12" fill="#241a4a"/><circle cx="81" cy="76" r="4" fill="#fff"/><circle cx="127" cy="76" r="4" fill="#fff"/>';
  const mouth = mood === 'happy' ? '<path d="M87 102q13 5 26 0c0 12-5 18-13 18s-13-6-13-18z" fill="#8f1712"/><path d="M93 114q7-6 14 0-3 6-7 6t-7-6z" fill="#ff9c92"/>'
    : mood === 'listen' ? '<ellipse cx="100" cy="108" rx="5" ry="6" fill="#8f1712"/>'
    : '<path d="M100 99v4q-2 8-12 5M100 103q2 8 12 5" stroke="#241a4a" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
  return `<svg class="cat ${mood}" viewBox="0 0 200 230" aria-hidden="true">
<path d="M140 204c34 8 50-10 44-32-4-14-20-12-18 0" stroke="var(--fur)" stroke-width="16" stroke-linecap="round" fill="none"/>
<path d="M60 134c-18 24-24 54-20 86h120c4-32-2-62-20-86z" fill="#fff"/>
<path d="M140 134c18 24 24 54 20 86h-26c-14-20-14-60 6-86z" fill="#f08a2c"/>
<path d="M42 196c-3 8-3 16-2 24h36c-4-18-18-28-34-24z" fill="var(--fur)"/>
<ellipse cx="66" cy="216" rx="22" ry="10" fill="#fff"/><ellipse cx="134" cy="216" rx="22" ry="10" fill="#fff"/>
${mood === 'happy' ? '' : down(114) + (mood === 'listen' ? '' : down(86))}
<g ${mood === 'listen' ? 'transform="rotate(-8 100 120)"' : ''}>
<path d="M48 62L44 10q0-6 6-3l40 26z" fill="var(--fur)"/><path d="M152 62l4-52q0-6-6-3l-40 26z" fill="#f08a2c"/>
<path d="M55 46l-2-22 20 14z" fill="#ff9c92"/><path d="M145 46l2-22-20 14z" fill="#ffd3b0"/>
<path d="M100 26c36 0 62 22 62 53s-26 49-62 49-62-18-62-49 26-53 62-53z" fill="#fff"/>
<path d="M88 27c-28 4-48 22-50 48 16 4 34-4 42-18 5-9 8-20 8-30z" fill="var(--fur)"/>
<path d="M112 27c28 4 48 22 50 48-16 4-34-4-42-18-5-9-8-20-8-30z" fill="#f08a2c"/>
<circle cx="60" cy="101" r="8" fill="#ffc4bb"/><circle cx="140" cy="101" r="8" fill="#ffc4bb"/>
${mood === 'happy' ? '' : '<ellipse cx="77" cy="81" rx="13" ry="15" fill="#fff"/><ellipse cx="123" cy="81" rx="13" ry="15" fill="#fff"/>'}${eyes}
<path d="M94 93h12q2 0 0 3l-6 5-6-5q-2-3 0-3z" fill="#e5342b"/>${mouth}
<path d="M46 92l-22-5M46 101l-22 4M154 92l22-5M154 101l22 4" stroke="var(--fur)" stroke-width="3" stroke-linecap="round"/>
</g>
<path d="M68 130q32 14 64 0" stroke="#1d53c9" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="100" cy="143" r="8" fill="#ffd02e" stroke="#241a4a" stroke-width="2.5"/>
${mood === 'happy' ? arm('M58 158Q34 146 26 128') + up(25, 124) + arm('M142 158Q166 146 174 128') + up(175, 124) : mood === 'listen' ? arm('M64 160Q30 140 34 74') + up(34, 66) : ''}</svg>`;
};
const micIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="currentColor"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3"/></svg>';

// ── 문장 들려주기 ──
let tts = null;
window.claude?.use('tts').then(t => { tts = t; fillVoices(); }, () => {});
// 기본 문장은 미리 녹음해 둔 파일(voice/)로 들려준다. at은 녹음할 때의 속도다.
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const TAPE = { 'rec:f': '자연스러운 여자 목소리', 'rec:m': '자연스러운 남자 목소리' }, taped = {};
for (const [k, at] of [['g1', .7], ['g6', .9]]) for (const c of basics(k)) taped[slug(c.s)] = at;
const player = new Audio();
let turn = 0; // 멈추거나 다른 문장을 누르면 앞선 재생의 오류는 무시한다
function tape(text, rate, voice) {
  const name = slug(text), my = ++turn;
  const other = () => { if (my === turn) speak(text, rate, ''); }; // 녹음을 못 틀면 기기 목소리로
  player.src = `voice/${voice.slice(4)}/${name}.mp3`;
  player.preservesPitch = player.webkitPreservesPitch = true;
  player.defaultPlaybackRate = player.playbackRate = rate / taped[name];
  player.play().catch(other);
}
// 재생 중이 아닐 때 불필요하게 오디오·음성 세션을 건드리면 iOS Safari 마이크 시작과 충돌할 수 있다.
function hush() {
  turn++;
  if (!player.paused) {
    player.pause();
    try { player.currentTime = 0; } catch {}
  }
  try { tts?.stop(); } catch {}
  try {
    if (window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending)) {
      speechSynthesis.cancel();
    }
  } catch {}
}
const SLOW = .4, FAST = 1.2;
const rateOf = (d, k) => Math.min(FAST, Math.max(SLOW, +d?.rate || window.DEFAULTS[k].rate));
// 고를 수 있는 목소리: Claude 페이지에서는 Claude 음성, 그 밖에서는 기기에 들어 있는 영어 음성
const CLAUDE = { buttery: '부드러운 목소리', airy: '가벼운 목소리', glassy: '맑은 목소리', rounded: '둥근 목소리' };
const PLACE = { US: '미국', GB: '영국', AU: '호주', IN: '인도', IE: '아일랜드', ZA: '남아프리카', CA: '캐나다', NZ: '뉴질랜드' };
const JOKE = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|pipe organ|junior|ralph|fred|kathy)\b/i; // 장난용·기계음은 뺀다
function deviceVoices() {
  try { return speechSynthesis.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang) && !JOKE.test(v.name)); } catch { return []; }
}
function voices() {
  if (tts) return Object.entries(CLAUDE).map(([id, name]) => ({ id: 'claude:' + id, name: `Claude의 ${name}` }));
  const order = v => { const i = Object.keys(PLACE).indexOf(v.at); return i < 0 ? 99 : i; }, seen = {};
  return deviceVoices().map(v => ({ id: v.voiceURI, at: v.lang.slice(3, 5).toUpperCase(), name: v.name.replace(/\s*\(.*$/, '') }))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
    .map(v => { const name = `${v.name}${PLACE[v.at] ? ` (${PLACE[v.at]})` : ''}`, n = seen[name] = (seen[name] || 0) + 1; return { id: v.id, name: n > 1 ? `${name} ${n}` : name }; });
}
function fillVoices() { // 음성 목록은 늦게 오기도 해서, 오면 선택 칸만 다시 채운다
  if (mem.view !== 'parent') return;
  const all = [...Object.entries(TAPE).map(([id, name]) => ({ id, name })), { id: 'device', name: '기기 기본 목소리' }, ...voices()];
  for (const k of ['g1', 'g6']) {
    const el = $(`#${k}-voice`), now = (mem.draft?.[k] || kidOf(k)).voice || '';
    if (!el) continue;
    el.innerHTML = all.map(v => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
    el.value = all.some(v => v.id === now) ? now : 'rec:f';
  }
}
try { speechSynthesis.addEventListener('voiceschanged', fillVoices); } catch {}
function browserVoice(text, rate, voice) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    const v = voice && deviceVoices().find(x => x.voiceURI === voice);
    u.lang = 'en-US'; u.rate = rate;
    if (v) { u.voice = v; u.lang = v.lang.replace('_', '-'); }
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { tip = { say: '지금은 소리를 들려줄 수 없어요. 문장을 보고 읽어 보세요.', note: '', canHand: false, code: 'tts' }; draw(); }
}
function listen(text, rate, voice) {
  voice ||= 'rec:f';
  hush();
  if (TAPE[voice] && taped[slug(text)]) tape(text, rate, voice);
  else speak(text, rate, TAPE[voice] || voice === 'device' ? '' : voice);
}
function speak(text, rate, voice) {
  if (!tts) return browserVoice(text, rate, voice);
  // Claude 음성은 0.7이 가장 느린 속도다
  const own = voice.startsWith('claude:') && CLAUDE[voice.slice(7)] ? { voice: voice.slice(7) } : {};
  tts.speak(text, { ...own, language: 'en', rate: Math.max(.7, rate) })
    .catch(e => { if (!['viewer_stopped', 'stopped', 'replaced', 'interrupted'].includes(e?.code)) browserVoice(text, rate, voice); });
}

// ── 음성인식 ──
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let run = null, tip = null, manual = null, shown = null; // shown: 방금 채점한 결과
function start() {
  if (run) return;
  hush(); tip = null; shown = null;
  const card = round().cards[round().i], me = run = { alts: [''], timer: 0, limit: 0, done: false };
  const finish = error => {
    if (me.done) return;
    me.done = true; clearTimeout(me.timer); clearTimeout(me.limit); run = null;
    try { rec.abort(); } catch {}
    if (round()?.cards[round().i] !== card || mem.view !== 'play') return;
    const said = me.alts.filter(a => a.trim());
    if (said.length) return grade(card, said);
    tip = SpeechError.describe(error, SpeechError.detectEnv());
    draw();
  };
  const stop = me.stop = () => {
    if (me.done || me.stopping) return;
    me.stopping = true; clearTimeout(me.timer);
    try { rec.stop(); } catch {}
    me.timer = setTimeout(finish, 1800); // 끝났다는 신호가 오지 않는 기기 대비
  };
  me.cancel = () => { me.done = true; clearTimeout(me.timer); clearTimeout(me.limit); run = null; try { rec.abort(); } catch {} };
  const rec = new Rec();
  rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 3;
  rec.onresult = e => {
    if (me.done) return;
    const alts = [];
    for (let k = 0; k < 3; k++) alts.push(Array.from(e.results, r => (r[k] || r[0]).transcript).join(' '));
    me.alts = alts;
    if (me.stopping) return;
    clearTimeout(me.timer);
    const full = Score.score(card.s, alts[0]).score === 100;
    me.timer = setTimeout(stop, full ? 700 : mem.kid === 'g1' ? 4000 : 3000);
  };
  rec.onerror = e => { me.error = e.error; if (e.error !== 'no-speech' && e.error !== 'aborted') finish(e.error); };
  rec.onend = () => finish(me.error);
  me.limit = setTimeout(stop, 25000);
  try { rec.start(); } catch { return finish('start'); }
  draw();
}
addEventListener('pagehide', () => { run?.cancel(); hush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && run) { run.cancel(); if (mem.view === 'play') draw(); } });

function grade(card, said) {
  const all = said.map(h => ({ ...Score.score(card.s, h), heard: h })).sort((a, b) => b.score - a.score);
  settle(card, all[0]);
}
function settle(card, r, byHand) {
  card.tries++;
  if (card.best == null || r.score > card.best) {
    card.best = r.score; card.hand = !!byHand; card.got = r; // 돌아왔을 때 다시 보여 줄 결과
    card.miss = r.words.filter((_, i) => r.marks[i] < 1).map(w => w.replace(/[.,?!]/g, ''));
  }
  shown = r; manual = null; tip = null;
  draw();
}

// ── 진행 ──
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 안 읽어 본 문장, 오래전에 읽은 문장 순서
function pick(kid) {
  const seen = {};
  mem.rounds.filter(r => r.kid === kid).forEach(r => r.cards.forEach(c => seen[c.s] = Math.max(seen[c.s] || 0, r.at)));
  let all = listOf(kidOf(kid).text);
  if (!all.length) all = listOf(window.DEFAULTS[kid].text);
  return mix(all).sort((a, b) => (seen[a.s] || 0) - (seen[b.s] || 0));
}
// 아직 읽지 않은 카드의 문장을 바꾼다. 이번 판에서 넘긴 문장은 다 돌 때까지 다시 나오지 않는다.
const others = R => pick(mem.kid).filter(c => !R.cards.some(x => x.s === c.s));
function swap() {
  const R = round(), old = R.cards[R.i];
  if (run || old.tries) return;
  const all = others(R);
  if (!all.length) return;
  R.passed = [...(R.passed || []), old.s];
  let c = all.find(x => !R.passed.includes(x.s));
  if (!c) { R.passed = [old.s]; c = all[0]; }
  hush(); manual = null; tip = null;
  R.cards[R.i] = { s: c.s, k: c.k, best: null, tries: 0, miss: [] };
  draw();
}
function deal(kid, again) {
  const cards = again || pick(kid).slice(0, countOf(kidOf(kid)));
  mem.kid = kid; mem.view = 'play'; shown = manual = null; tip = null;
  mem.open[kid] = { date: today(), i: 0, cards: cards.map(c => ({ s: c.s, k: c.k || '', best: null, tries: 0, miss: [] })) };
  draw(); scrollTo(0, 0);
}
// 진행 중인 판을 버리고 새 카드로 1번부터 다시 시작한다.
function restart() {
  const R = round();
  if (!R || run) return;
  // 이미 읽은 카드가 있으면 아이가 실수로 눌러 점수를 날리지 않도록 확인한다.
  if (R.cards.some(c => c.tries > 0) && !confirm('지금까지 읽은 기록을 지우고 새 카드로 처음부터 시작할까요?')) return;
  hush();
  const n = countOf(kidOf(mem.kid));
  const cur = new Set(R.cards.map(c => c.s));
  const pool = pick(mem.kid);
  // 가능하면 방금 보던 문장을 피해 새 카드를 뽑고, 전체 문장 수가 적으면 나머지에서 채운다.
  const fresh = [...pool.filter(c => !cur.has(c.s)), ...pool.filter(c => cur.has(c.s))].slice(0, n);
  deal(mem.kid, fresh);
}
function move(i) {
  const R = round();
  if (!R?.cards[i]) return;
  run?.cancel(); hush(); manual = null; tip = null;
  R.i = i; shown = R.cards[i].got || null;
  draw();
}
function next() {
  const R = round(), n = R.cards.length;
  for (let k = 1; k < n; k++) if (!R.cards[(R.i + k) % n].tries) return move((R.i + k) % n); // 아직 안 읽은 카드로
  shown = manual = null; tip = null;
  const avg = Math.round(R.cards.reduce((a, c) => a + (c.best || 0), 0) / R.cards.length);
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), at: Date.now(), kid: mem.kid, avg, given: false,
    cards: R.cards.map(({ s, k, best, tries, miss, hand }) => ({ s, k, best: best || 0, tries, miss, hand: !!hand })), unsent: true };
  mem.rounds.unshift(r); mem.last = r.id; delete mem.open[mem.kid]; mem.view = 'end';
  send(r); draw(); scrollTo(0, 0);
}

// ── 화면 ──
const go = view => { run?.cancel(); hush(); shown = manual = null; tip = null; mem.view = view; if (view === 'play') shown = round().cards[round().i].got || null; draw(); scrollTo(0, 0); };
function draw() {
  keep();
  document.body.className = mem.view === 'home' || mem.view === 'parent' ? '' : mem.kid;
  ({ home: drawHome, play: drawPlay, end: drawEnd, parent: drawParent })[mem.view]();
}
function drawHome() {
  const b = (k, c) => `<button id="go-${k}" data-do="kid" data-kid="${k}" style="background:${c}">${esc(kidOf(k).name)}<small>${mem.open[k] ? `이어서 하기 (${mem.open[k].i + 1}번째 카드)` : `카드 ${Math.min(countOf(kidOf(k)), listOf(kidOf(k).text).length || MOST)}장 읽기`}</small></button>`;
  app.innerHTML = `<header><span></span><button class="plain" id="to-parent" data-do="parent">부모님</button></header>
<main class="home">${cat('idle')}<h1>솔솔이네 영어 카드</h1><p>평균 ${PASS}점 이상이면 게임할 수 있어요</p>
<div class="kids">${b('g1', '#fff')}${b('g6', '#4fcbd6')}</div></main>`;
}
const arrow = (d, R) => `<button id="${d < 0 ? 'prev' : 'fwd'}" data-do="card" data-i="${R.i + d}" aria-label="${d < 0 ? '이전' : '다음'} 카드로 이동" ${R.cards[R.i + d] ? '' : 'disabled'}><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d < 0 ? 'M15 4l-8 8 8 8' : 'M9 4l8 8-8 8'}"/></svg></button>`;
function drawPlay() {
  const R = round(), c = R.cards[R.i], on = !!run, ok = shown && shown.score >= PASS, left = TRIES - c.tries;
  const fb = !Rec ? SpeechError.describe('unsupported', SpeechError.detectEnv()) : tip;
  const mood = on ? 'listen' : ok ? 'happy' : 'idle';
  const say = on ? '듣고 있어요. 천천히 읽어요.' : manual ? '어른이 듣고, 맞게 읽은 단어를 눌러 주세요.'
    : shown ? (ok ? (shown.score === 100 ? '와, 모든 단어가 들렸어요!' : '잘 읽었어요!') : left > 0 ? '표시된 단어를 한 번 더 읽어 볼까요?' : '끝까지 읽었어요. 다음 카드로 가요.')
    : fb ? fb.say : '빨간 버튼을 누르고 읽어요.';
  const cls = m => m === 1 ? 'y' : m ? 'h' : 'n';
  const en = manual ? manual.words.map((w, i) => `<button id="w${i}" data-do="word" data-i="${i}" class="${manual.marks[i] ? 'y' : ''}" aria-pressed="${!!manual.marks[i]}">${esc(w)}</button>`).join('')
    : shown ? shown.words.map((w, i) => `<span class="${cls(shown.marks[i])}">${esc(w)}</span>`).join('')
    : c.s.split(/\s+/).map(w => `<span>${esc(w)}</span>`).join('');
  const nextBtn = `<button id="next" class="${ok || left <= 0 ? 'fill' : 'line'}" data-do="next">${R.cards.some((x, i) => i !== R.i && !x.tries) ? '다음 카드' : '결과 보기'}</button>`;
  const hear = '<button id="hear" class="line" data-do="hear">들어 보기</button>';
  const mic = Rec ? `<button id="mic" class="mic" data-do="mic" aria-label="읽기 시작">${micIcon}</button>` : '';
  const acts = on ? '<button id="stop" class="mic on" data-do="stop">다 읽었어요</button>'
    : manual ? '<button id="hand-ok" class="fill" data-do="hand-ok">채점하기</button><button class="line" id="hand-no" data-do="hand-no">취소</button>'
    : shown ? (left > 0 && shown.score < 100 ? `${hear}<button id="again" class="${ok ? 'line' : 'fill'}" data-do="again">다시 읽기 (${left}번 남음)</button>` : '') + nextBtn
    : left <= 0 ? nextBtn
    : hear + mic + (fb?.canHand ? '<button id="hand" class="line" data-do="hand">어른이 채점하기</button>' : '') + (c.tries ? nextBtn : '');
  app.innerHTML = `<header class="play-head"><button class="plain" id="quit" data-do="home">그만하기</button><nav class="dots${R.cards.length > 3 ? ' many' : ''}" aria-label="카드 이동">${arrow(-1, R)}${R.cards.map((x, i) => `<button id="card-${i}" data-do="card" data-i="${i}" aria-label="${i + 1}번째 카드${x.tries ? `, ${x.best}점` : ''}" ${i === R.i ? 'aria-current="true"' : ''}><i class="${x.tries && x.best >= PASS ? 'ok' : i === R.i ? 'on' : ''}">${i + 1}</i></button>`).join('')}${arrow(1, R)}</nav><button class="plain" id="restart" data-do="restart" ${on ? 'disabled' : ''}>처음부터</button></header>
<main class="play"><div class="stage">${cat(mood)}<p class="say" role="status">${esc(say)}</p></div>
<div class="card">${shown ? `<div class="num">${shown.score}<small>점</small></div>` : ''}<h1 class="en" lang="en">${en}</h1><p class="ko">${esc(c.k)}</p>${!c.tries && !manual && others(R).length ? `<button class="swap" id="swap" data-do="swap" ${on ? 'disabled' : ''}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h15l-4-4M20 15H5l4 4"/></svg>문장 바꾸기</button>` : ''}
${shown && !shown.hand ? `<div class="key"><b class="y">맞았어요</b><b class="h">끝소리가 달라요</b><b class="n">안 들렸어요</b></div><p class="heard">이렇게 들렸어요: <span lang="en">${esc(shown.heard)}</span></p>` : ''}</div>
<div class="acts">${acts}</div>
${fb?.note ? `<p class="note">${esc(fb.note)}</p>` : ''}</main>`;
}
const rows = r => `<ul class="rows">${r.cards.map(c => `<li><span class="e" lang="en">${esc(c.s)}</span><span class="s">${+c.best}점</span>${c.miss?.length || c.hand ? `<small>${c.miss?.length ? '더 연습할 단어: ' + esc(c.miss.join(', ')) : ''}${c.hand ? ' (어른이 채점)' : ''}</small>` : ''}</li>`).join('')}</ul>`;
function drawEnd() {
  const r = mem.rounds.find(x => x.id === mem.last), win = r.avg >= PASS;
  app.innerHTML = `<header><button class="plain" id="quit" data-do="home">처음으로</button></header>
<main class="end">${cat(win ? 'happy' : 'idle')}<div><p class="jua" style="font-size:24px">평균</p><div class="num">${+r.avg}<small>점</small></div></div>
${win ? `<div class="ticket"><p>참 잘했어요</p><b>게임할 수 있어요</b></div>` : `<h2>${PASS}점까지 ${PASS - r.avg}점 남았어요. 한 번 더 해 볼까요?</h2>`}
<div class="acts" style="min-height:0">${win ? '' : '<button id="retry" class="fill" data-do="retry">같은 카드 다시 읽기</button>'}<button id="fresh" class="${win ? 'fill' : 'line'}" data-do="fresh">새 카드 읽기</button></div>
${rows(r)}</main>`;
}
const GUIDE = `<section class="guide"><h2>목소리 바꾸기 설명서</h2>
<p>“자연스러운” 여자·남자 목소리는 처음부터 들어 있는 문장 ${basics('g1').length + basics('g6').length}개에 쓰여요. 직접 추가하거나 고친 문장은 기기 목소리로 읽어요.</p>
<div class="set"><div class="rec"><h3>아이폰, 아이패드</h3><ol>
<li>위의 “들어 보기 목소리”에서 하나를 골라요. “자연스러운” 목소리부터 들어 보세요.</li><li>“미리 들어 보기”로 듣고, 속도도 함께 맞춰요.</li><li>마음에 들면 “저장하기”를 눌러요.</li></ol>
<p>아이폰 설정에서 따로 내려받은 영어 음성은 Safari 페이지에 나오지 않아요. 내려받은 뒤 원래 있던 목소리가 목록에서 사라질 수도 있어서 권하지 않아요.</p></div>
<div class="rec"><h3>안드로이드</h3><p>“자연스러운” 목소리는 안드로이드에서도 바로 쓸 수 있어요. 직접 추가한 문장의 목소리까지 바꾸고 싶을 때만 아래처럼 해 주세요.</p><ol>
<li>기기 설정에서 “접근성”, “텍스트 음성 변환 출력”을 차례로 열어요.</li><li>기본 엔진으로 Google 음성을 골라요.</li><li>“음성 데이터 설치”에서 영어(미국)를 내려받고, 여러 목소리가 있으면 하나를 골라요.</li><li>크롬에서 이 페이지를 다시 열고, 위의 “들어 보기 목소리”에서 “기기 기본 목소리”를 고른 뒤 “미리 들어 보기”를 눌러요.</li></ol>
<p>메뉴 이름과 위치는 기기마다 달라요. 안 보이면 설정 검색창에서 “텍스트 음성 변환”이나 “글자 읽어주기”를 찾아 보세요.</p></div></div></section>`;
const pct = r => `보통의 ${Math.round(r * 100)}%`;
function drawParent() {
  const d = mem.draft || { g1: kidOf('g1'), g6: kidOf('g6') };
  const f = k => `<fieldset><label>이름<input id="${k}-name" data-k="${k}" data-f="name" maxlength="12" autocomplete="off" value="${esc(d[k].name)}"></label>
<label>한 판에 읽을 카드 수<select id="${k}-count" data-k="${k}" data-f="count">${Array.from({ length: MOST }, (_, i) => `<option value="${i + 1}" ${countOf(d[k]) === i + 1 ? 'selected' : ''}>${i + 1}장</option>`).join('')}</select></label>
<label>들어 보기 목소리<select id="${k}-voice" data-k="${k}" data-f="voice"></select></label>
<div class="speed"><label for="${k}-rate">들어 보기 속도 <output id="${k}-rate-now">${pct(rateOf(d[k], k))}</output></label>
<input type="range" id="${k}-rate" data-k="${k}" data-f="rate" min="${SLOW * 100}" max="${FAST * 100}" step="5" value="${Math.round(rateOf(d[k], k) * 100)}" aria-valuetext="${pct(rateOf(d[k], k))}"><div class="ends"><span>느리게</span><button type="button" class="line" id="${k}-sample" data-do="sample" data-kid="${k}">미리 들어 보기</button><span>빠르게</span></div></div>
<label>읽을 문장 (한 줄에 하나, 영어 | 뜻)<textarea id="${k}-text" data-k="${k}" data-f="text" spellcheck="false" autocapitalize="off">${esc(d[k].text)}</textarea></label></fieldset>`;
  app.innerHTML = `<header><button class="plain" id="quit" data-do="home">처음으로</button></header><main class="parent">
<section><h2>읽기 기록</h2><p>점수는 음성인식이 알아들은 단어의 비율이에요. 발음이 얼마나 정확한지는 재지 않아요.</p><div id="recs"></div></section>
<section><h2>카드 설정</h2><div class="set">${f('g1')}${f('g6')}</div><div class="save" id="save"></div></section>
${GUIDE}</main>`;
  fillVoices(); drawRecords(); drawSave();
}
function drawRecords() {
  const open = new Set([...document.querySelectorAll('#recs details[open]')].map(x => x.dataset.id));
  $('#recs').innerHTML = mem.rounds.slice(0, 60).map(r => `<div class="rec"><div class="top"><span><b class="jua" style="font-size:22px">${esc(kidOf(r.kid).name)} ${+r.avg}점</b><br>${esc(new Date(r.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</span>
${r.avg >= PASS ? `<button class="${r.given ? 'line' : 'fill'}" id="give-${esc(r.id)}" data-do="give" data-id="${esc(r.id)}" aria-pressed="${!!r.given}">${r.given ? '게임했어요' : '게임했다고 표시'}</button>` : ''}</div>
<details data-id="${esc(r.id)}" ${open.has(r.id) ? 'open' : ''}><summary>문장별 점수</summary>${rows(r)}</details></div>`).join('') || '<p class="rec">아직 기록이 없어요. 카드를 끝까지 읽으면 여기에 쌓여요.</p>';
}
let saved = '';
function drawSave() {
  $('#save').innerHTML = `<button class="fill" id="save-btn" data-do="save" ${sync === 'wait' ? 'disabled' : ''}>저장하기</button><span role="status">${esc(saved || (sync === 'wait' ? '저장된 내용을 불러오는 중이에요.' : mem.draft ? '아직 저장하지 않은 내용이 있어요. 저장하기를 눌러 주세요.' : sync === 'off' ? '이 기기에만 저장돼요.' : '아이폰과 아이패드에 함께 저장돼요.'))}</span>`;
}
app.addEventListener('input', e => {
  const { k, f } = e.target.dataset; if (!k) return;
  mem.draft ||= { g1: kidOf('g1'), g6: kidOf('g6') };
  mem.draft[k][f] = f === 'rate' ? e.target.value / 100 : e.target.value;
  if (f === 'rate') { const t = pct(mem.draft[k].rate); $(`#${k}-rate-now`).textContent = t; e.target.setAttribute('aria-valuetext', t); } saved = ''; keep(); drawSave();
});
async function save() {
  const d = mem.draft || { g1: kidOf('g1'), g6: kidOf('g6') }, out = {}, before = { g1: countOf(kidOf('g1')), g6: countOf(kidOf('g6')) };
  for (const k of ['g1', 'g6']) {
    if (!listOf(d[k].text).length) { saved = '문장을 한 줄 이상 적어 주세요.'; return drawSave(); }
    out[k] = { name: d[k].name.trim() || window.DEFAULTS[k].name, known: d[k].known, count: countOf(d[k]), rate: rateOf(d[k], k), voice: d[k].voice || '', text: d[k].text };
  }
  if (db && sync === 'on') {
    try { await db.doc('settings/main').set(out); } catch { saved = '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'; return drawSave(); }
  }
  for (const k in out) if (before[k] !== out[k].count) delete mem.open[k]; // 카드 수가 바뀌면 하던 판 대신 새 판으로
  mem.settings = out; mem.draft = null; saved = '저장했어요.'; keep();
  if (mem.view === 'parent') { drawSave(); drawRecords(); }
}
app.addEventListener('click', e => {
  const b = e.target.closest('[data-do]'); if (!b) return;
  const R = round(), c = R?.cards[R.i];
  ({
    kid() { const k = b.dataset.kid; if (mem.open[k]) { mem.kid = k; go('play'); } else deal(k); },
    home() { go('home'); }, parent() { saved = ''; go('parent'); },
    hear() { const d = kidOf(mem.kid); listen(c.s, rateOf(d, mem.kid), d.voice); }, sample() { const k = b.dataset.kid, d = (mem.draft || {})[k] || kidOf(k); listen((listOf(d.text)[0] || listOf(window.DEFAULTS[k].text)[0]).s, rateOf(d, k), d.voice); }, mic: start, stop() { run?.stop(); }, again() { if (shown.hand || !Rec) { shown = null; manual = blank(c); draw(); } else start(); },
    swap() { swap(); $('#swap')?.focus({ preventScroll: true }); }, next() { hush(); next(); }, card() { const i = +b.dataset.i, id = b.id; move(i); const f = $('#' + id); (f?.disabled ? $('#card-' + i) : f)?.focus({ preventScroll: true }); },
    hand() { manual = blank(c); draw(); }, 'hand-no'() { manual = null; draw(); },
    word() { const i = b.dataset.i; manual.marks[i] = manual.marks[i] ? 0 : 1; draw(); $('#w' + i).focus(); },
    'hand-ok'() { settle(c, { ...manual, score: Score.total(manual.marks), hand: true }, true); },
    retry() { deal(mem.kid, mem.rounds.find(x => x.id === mem.last).cards); }, fresh() { deal(mem.kid); }, restart,
    give() { const r = mem.rounds.find(x => x.id === b.dataset.id); r.given = !r.given; r.unsent = true; keep(); send(r); drawRecords(); $('#give-' + r.id)?.focus(); },
    save
  })[b.dataset.do]();
});
// 카드를 옆으로 밀어서 이동. 듣는 중이나 어른이 채점하는 중에는 실수로 넘어가지 않게 한다.
let from = null;
app.addEventListener('touchstart', e => { from = e.touches.length === 1 && e.target.closest('.card') ? e.touches[0] : null; }, { passive: true });
app.addEventListener('touchend', e => {
  const a = from, z = e.changedTouches[0]; from = null;
  if (!a || run || manual || mem.view !== 'play') return;
  const x = z.clientX - a.clientX, y = z.clientY - a.clientY;
  if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 2) move(round().i + (x < 0 ? 1 : -1));
});
const blank = c => { const r = Score.score(c.s, ''); return { ...r, hand: true }; };
if (mem.view === 'play') shown = round().cards[round().i].got || null;
draw();
}
