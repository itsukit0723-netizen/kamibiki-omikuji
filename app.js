'use strict';
{
const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const R = Math.random, pick = a => a[R() * a.length | 0], clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const EASE = 'cubic-bezier(.16,1,.3,1)';
const DPR = Math.min(devicePixelRatio || 1, 2);

/* ---------- 保存（このスマホの中だけ） ---------- */
const KEY = 'kamibiki.v1';
let S = { players: [], turn: 0, owned: {}, log: [], pity: 0, gap: 0, chain: 0, sound: true, deck: [] };
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const day = t => { const d = new Date(t); return d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate(); };
const today = () => S.log.filter(l => day(l.t) === day(Date.now()) && CARDS[l.id - 1]);
const cardOf = l => CARDS[l.id - 1], gradeOf = c => GRADES[c.g];
const rank = l => { const g = gradeOf(cardOf(l)); return g.rate - g.tier * 100; }; // 小さいほど良い引き
const bestToday = () => today().reduce((b, l) => !b || rank(l) < rank(b) ? l : b, null);
const current = () => S.players[S.turn % (S.players.length || 1)] || '';

/* ---------- 音：収録した楽器の音源を鳴らす ---------- */
const Snd = (() => {
  const names = ['rip', 'open', 'pick', 'tap', 'swish', 'land', 'heart', 'up1', 'up2', 'up3', 'n', 'kyo', 'chu', 'dai', 'daikyo', 'baku', 'mu', 'kami', 'rise', 'sure', 'stop', 'crack', 'don', 'bell', 'crown', 'gan', 'boom', 'dud', 'whis', 'tk'];
  const raw = {}, buf = {}; let ac, out, lid;
  for (const n of names) raw[n] = fetch(`se/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  const unlock = () => {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { ac = new AC(); } catch { return; }
      out = ac.createGain(); out.gain.value = S.sound ? .9 : 0; lid = ac.createBiquadFilter(); lid.type = 'lowpass'; lid.frequency.value = 20000; out.connect(lid).connect(ac.destination);
      for (const n of names) raw[n].then(b => b && ac.decodeAudioData(b, d => buf[n] = d, () => {}));
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  };
  addEventListener('pointerup', unlock); addEventListener('click', unlock); addEventListener('keydown', unlock);
  return {
    play(n, { vol = 1, rate = 1, from = 0, dur, to, sec = 1 } = {}) {
      if (!ac || !buf[n] || !S.sound) return null;
      const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime;
      s.buffer = buf[n]; s.playbackRate.value = rate; if (to) { s.playbackRate.setValueAtTime(rate, t); s.playbackRate.linearRampToValueAtTime(to, t + sec); } s.connect(g).connect(out);
      if (dur) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.setValueAtTime(vol, t + dur * .6); g.gain.linearRampToValueAtTime(0, t + dur); s.start(t, from, dur + .02); }
      else { g.gain.value = vol; s.start(t, from); }
      return { fade(sec = .25) { const n = ac.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + sec); s.stop(n + sec + .05); } };
    },
    // 溜めの間だけ、音にふたをする
    lid(on) { if (lid) { lid.frequency.cancelScheduledValues(ac.currentTime); lid.frequency.setTargetAtTime(on ? 420 : 20000, ac.currentTime, on ? .12 : .02); } },
    set() { if (out) out.gain.value = S.sound ? .9 : 0; },
  };
})();
// 文節の切れ目でだけ改行する
const BR = new Map((typeof BREAKS === 'undefined' ? [] : BREAKS).map(b => [b.replaceAll('|', ''), b.replace(/([」）？])(?=[^|」）、。？])/g, '$1\u2060').split('|').join('\u200b')]));
const say = (e, t) => { e.textContent = BR.get(t) ?? t; e.classList.toggle('br', BR.has(t)); return e; };
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };

/* ---------- 背景 ---------- */
const TINT = [[.80, .80, 1], [.22, .50, 1], [1, .70, .18], [1, .36, .78], [1, .9, .6]], RED = [1, .06, .13];
// 期待の光：青 緑 赤 金 虹
const HOPE = [[.27, .53, 1], [.10, .95, .48], [1, .12, .15], [1, .72, .16], [1, .45, .85]], HOPE_N = ['青', '緑', '赤', '金', '虹'];
const css = c => `rgb(${c.map(v => Math.round(v * 255))})`;
const bgG = makeGL($('bg'), BG_FS, ['R', 'T', 'E', 'H', 'CA', 'W', 'X', 'F', 'CY', 'P', 'C', 'M', 'V']);
const V = [0, 0, 0, 0]; // 筋書きごとのカメラや動きの値
const B = { c: [...TINT[0]], tc: TINT[0], ca: 0, tca: 0, e: .35, te: .35, x: 0, tx: 0, m: 1, f0: 0, h: 0, w: -1, cy: .05, tcy: .05, px: 0, py: 0, pz: 0, tpz: 0, q: 1.15 };
const T0 = performance.now(); let T = 0;
const fxMode = (m, x = 1) => { if (B.x < .02 || B.m === m) { B.m = m; } else { B.x = 0; B.m = m; } B.f0 = T; B.tx = x; };
const wave = () => { B.w = 0; };
function drawBG(dt) {
  if (!bgG || bgG.lost) return;
  const k = 1 - Math.exp(-dt * 5);
  for (let i = 0; i < 3; i++) B.c[i] = lerp(B.c[i], B.tc[i], k * 1.4 > 1 ? 1 : k * 1.4);
  B.ca = lerp(B.ca, B.tca, k); B.e = lerp(B.e, B.te, k); B.x = Math.abs(B.tx - B.x) < .004 ? B.tx : lerp(B.x, B.tx, Math.min(1, k * 1.7)); B.h *= Math.exp(-dt * 4.5); B.cy = lerp(B.cy, B.tcy, k); B.pz = lerp(B.pz, B.tpz, k);
  if (B.w >= 0 && (B.w += dt) > 3) B.w = -1;
  const w = Math.max(80, innerWidth * B.q | 0), h = Math.max(80, innerHeight * B.q | 0), g = bgG.gl, u = bgG.u;
  bgG.size(w, h);
  g.uniform2f(u.R, w, h); g.uniform1f(u.T, T + 20); g.uniform1f(u.E, B.e); g.uniform1f(u.H, B.h); g.uniform1f(u.CA, B.ca); g.uniform1f(u.W, B.w);
  g.uniform1f(u.X, B.x); g.uniform1f(u.F, T - B.f0); g.uniform1f(u.CY, B.cy); g.uniform1i(u.M, B.m); g.uniform3f(u.P, B.px, B.py, B.pz); g.uniform3fv(u.C, B.c); g.uniform4fv(u.V, V);
  bgG.draw();
}
addEventListener('pointermove', e => { const s = Math.min(innerWidth, innerHeight * .62); B.px = (e.clientX - innerWidth / 2) / s; B.py = -(e.clientY - innerHeight / 2) / s; if (e.pressure > 0 || e.pointerType === 'mouse') B.tpz = 1; }, { passive: true });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => B.tpz = 0);

/* ---------- 粒子 ---------- */
const fx = $('fx'), fc = fx.getContext('2d'); let ps = [];
const IRID = ['#29ff94', '#1a5cff', '#ad8cff', '#ff4db8'];
const PAL = { gold: ['#ffe28a', '#ffc13b', '#fff6d6', '#d98a14', '#e3262f'], irid: [...IRID, '#ffffff'], pearl: ['#fff', '#ffe7ad', '#ffcf5e', '#ffd6ef', '#cfe9ff'], red: ['#ff1a2e', '#ff6a3d', '#7a0010'], silver: ['#fff', '#b9ccff', '#6f93ff'], plain: ['#fff', '#cfd2ff'] };
function burst(kind, n, o = {}) {
  if (RM) n = Math.ceil(n * .3);
  const { x = innerWidth / 2, y = innerHeight * .46, sp = 700, pal = PAL.plain, up = 0, spread = Math.PI * 2, dir = -Math.PI / 2, w = 0 } = o;
  for (let i = 0; i < n && ps.length < 760; i++) {
    const a = dir + (R() - .5) * spread, v = sp * (.25 + R() * .85);
    ps.push({ k: kind, x: x + (R() - .5) * w, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, r: R() * 6.28, vr: (R() - .5) * 14, f: R() * 6.28, vf: 4 + R() * 9, s: kind === 'foil' ? 5 + R() * 9 : kind === 'shard' ? 14 + R() * 40 : 1 + R() * 2.2, c: pick(pal), l: 0, L: kind === 'foil' ? 2.2 + R() * 2 : kind === 'ash' ? 3 + R() * 3 : .5 + R() * .9,
      v: kind === 'shard' ? Array.from({ length: 3 + (R() * 2 | 0) }, (_, j, a2) => [j / 4 * 6.28 + R() * .9, .5 + R() * .6]) : null });
  }
}
function drawFX(dt) {
  if (!ps.length) { if (fx.dirty) { fc.clearRect(0, 0, fx.width, fx.height); fx.dirty = 0; } return; }
  fx.dirty = 1; fc.setTransform(DPR, 0, 0, DPR, 0, 0); fc.clearRect(0, 0, innerWidth, innerHeight);
  ps = ps.filter(p => (p.l += dt) < p.L && p.y < innerHeight + 60);
  for (const p of ps) {
    const drag = p.k === 'spark' ? 2.4 : p.k === 'foil' ? 1.9 : p.k === 'ash' ? 1.2 : .8;
    p.vx *= Math.exp(-dt * drag); p.vy = p.vy * Math.exp(-dt * drag) + (p.k === 'foil' ? 420 : p.k === 'shard' ? 900 : p.k === 'ash' ? -60 : 120) * dt;
    if (p.k === 'foil') p.vx += Math.sin(p.f * .7) * 90 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt * (p.k === 'foil' ? .4 : 1); p.f += p.vf * dt;
    const a = clamp((p.L - p.l) / (p.L * .4), 0, 1);
    if (p.k === 'spark') {
      fc.globalCompositeOperation = 'lighter'; fc.globalAlpha = a; fc.strokeStyle = p.c; fc.lineWidth = p.s; fc.lineCap = 'round';
      fc.beginPath(); fc.moveTo(p.x, p.y); fc.lineTo(p.x - p.vx * (p.tr || .035), p.y - p.vy * (p.tr || .035)); fc.stroke();
    } else if (p.k === 'ash') { fc.globalCompositeOperation = 'lighter'; fc.globalAlpha = a * (.5 + .5 * Math.sin(p.f)); fc.fillStyle = p.c; fc.fillRect(p.x, p.y, p.s * 1.3, p.s * 1.3); }
    else {
      fc.globalCompositeOperation = 'source-over'; fc.globalAlpha = a; fc.save(); fc.translate(p.x, p.y); fc.rotate(p.r); const c = Math.cos(p.f); fc.scale(p.k === 'foil' ? 1 : .4 + Math.abs(c) * .6, p.k === 'foil' ? c : 1);
      fc.fillStyle = p.c; fc.beginPath();
      if (p.v) p.v.forEach(([t, r], i) => fc[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r * p.s, Math.sin(t) * r * p.s)); else fc.rect(-p.s / 2, -p.s * .8, p.s, p.s * 1.6);
      fc.fill(); fc.globalAlpha = a * clamp(Math.sin(p.f * 1.3), 0, 1) * .8; fc.fillStyle = '#fff'; fc.fill(); fc.restore();
    }
  }
  fc.globalAlpha = 1; fc.globalCompositeOperation = 'source-over';
}
const shake = (px = 8, ms = 380) => { if (RM) return; const k = Array.from({ length: 9 }, (_, i) => { const a = px * (1 - i / 9); return { transform: `translate(${(R() - .5) * 2 * a}px,${(R() - .5) * 2 * a}px)` }; }); k.push({ transform: 'none' }); document.body.animate(k, ms); };
let lastFlash = -999; // 1秒に3回を超えて光らせない
const flash = (col = '#fff', ms = 420, o = .9) => { const now = performance.now(); if (now - lastFlash < 370) return; lastFlash = now; const v = $('veil'); v.style.background = col; v.animate([{ opacity: RM ? o * .3 : o }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); };

/* ---------- 飛ばせる待ち時間 ---------- */
let run = null;
const wait = ms => new Promise(r => { const my = run; if (my?.skip) return r(); const t = setTimeout(done, ms); function done() { clearTimeout(t); my?.w.delete(done); r(); } my?.w.add(done); });
const newRun = () => run = { skip: false, w: new Set(), snd: null };
$('skip').onclick = () => { if (!run) return; run.skip = true; run.snd?.fade(.15); [...run.w].forEach(f => f()); };

/* ---------- カード ---------- */
const cardG = makeCardGL($('cardCv')), card = $('card'), inner = card.querySelector('.inner');
const K = { on: false, look: null, rot: 0, trot: 0, tx: 0, ty: 0, gx: 0, gy: 0, hold: false, beat: 0, jit: 0 };
let CW = 300, PW = 200;
function setFace(c) {
  const g = gradeOf(c), n = c.g; K.look = cardLook(c); K.card = c;
  const f = $('face'); f.className = 'face g-' + (g.tier ? n : 'n'); f.style.color = g.ink; f.style.setProperty('--ink', g.ink); f.style.setProperty('--pap', g.c[2]);
  $('cTier').textContent = TIERS[g.tier]; $('cNo').textContent = 'No.' + String(c.no).padStart(2, '0');
  $('cGrade').textContent = g.name; $('cTitle').textContent = c.title; say($('cText'), c.text); f.classList.toggle('one', g.name.length === 1);
  const h = $('cTitle'); h.style.fontSize = ''; if (h.scrollWidth > h.clientWidth + 1) h.style.fontSize = (n === 'mu' ? 1.1 : 1.9) * h.clientWidth / h.scrollWidth + 'em';
}
const nap = t => [Math.sin(t * .9) * .42, Math.cos(t * .7) * .34];
function drawCard(dt) {
  if (!K.on) return;
  if (!K.hold) { const [a, b] = nap(T); K.gx = a; K.gy = b; }
  const k = 1 - Math.exp(-dt * (K.hold ? 14 : 4)); K.tx = lerp(K.tx, K.gx, k); K.ty = lerp(K.ty, K.gy, k);
  K.rot = lerp(K.rot, K.trot, 1 - Math.exp(-dt * (11))); K.beat *= Math.exp(-dt * 7);
  const j = K.jit; const jx = (R() - .5) * j, jy = (R() - .5) * j;
  inner.style.transform = `translate3d(${jx}px,${jy}px,0) scale(${1 + K.beat * .07}) rotateX(${-K.ty * 11}deg) rotateY(${K.rot + K.tx * 15}deg)`;
  $('face').style.setProperty('--ty', K.ty + K.tx * .6);
  if (cardG && K.look && Math.cos((K.rot + K.tx * 15) * Math.PI / 180) < .1) cardG.render(K.look, CW * DPR * B.cq | 0, CW * 1.4 * DPR * B.cq | 0, T + 5, [K.tx, K.ty]);
}
B.cq = 1;
// 結果が出たカードは、指で傾けて箔を光らせられる
const point = e => { const r = card.getBoundingClientRect(); K.gx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1) * 1.15; K.gy = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1) * -1.15; };
card.addEventListener('pointerdown', e => { K.hold = true; point(e); });
card.addEventListener('pointermove', e => { if (!K.hold && e.pointerType !== 'mouse') return; K.hold = true; point(e); });
for (const n of ['pointerup', 'pointercancel', 'pointerleave']) card.addEventListener(n, () => K.hold = false);

/* ---------- パック ---------- */
const packs = $('packs'), N_PACK = 5; let sel = 2, packCv = [];
function paintPack(cv, i, tilt, label = 'おみくじ一枚入り') {
  const w = cv.width, h = cv.height, c = cv.getContext('2d');
  c.globalCompositeOperation = 'source-over';
  if (cardG && !cardG.lost) { cardG.render(packLook(i), w, h, T + i * 3, tilt); c.drawImage(cardG.canvas, 0, 0); } else { const g = c.createLinearGradient(0, 0, w, h); IRID.forEach((x, j) => g.addColorStop(j / 3, x)); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.font = `${w * .31}px "WDXL Lubrifont JP N",sans-serif`; c.lineWidth = w * .035; c.strokeStyle = '#fff'; c.fillStyle = '#05000f';
  c.strokeText('神引き', w / 2, h * .735); c.fillText('神引き', w / 2, h * .735);
  c.font = `${w * .083}px "WDXL Lubrifont JP N",sans-serif`; c.lineWidth = w * .02; c.strokeText(label, w / 2, h * .872, w * .9); c.fillText(label, w / 2, h * .872, w * .9);
  // 上下のギザギザ
  c.globalCompositeOperation = 'destination-in'; c.beginPath(); const n = 22, z = w / n * .55; c.moveTo(0, z);
  for (let k = 0; k < n; k++) { c.lineTo((k + .5) * w / n, 0); c.lineTo((k + 1) * w / n, z); }
  c.lineTo(w, h - z); for (let k = n; k > 0; k--) { c.lineTo((k - .5) * w / n, h); c.lineTo((k - 1) * w / n, h - z); } c.closePath(); c.fill(); c.globalCompositeOperation = 'source-over';
}
function buildPacks() {
  packs.textContent = ''; packCv = [];
  for (let i = 0; i < N_PACK; i++) { const b = el('div', 'pk'), c = el('canvas'); c.width = PW * DPR | 0; c.height = PW * 1.5 * DPR | 0; b.append(c); packs.append(b); packCv.push(c); paintPack(c, i, [.1, 0]);
    b.onclick = () => { if (i === sel) openTear(); else toPack(i); }; }
  packs.scrollLeft = sel * PW; flow();
}
const toPack = i => packs.scrollTo({ left: clamp(i, 0, N_PACK - 1) * PW, behavior: RM ? 'auto' : 'smooth' });
function flow() {
  const x = packs.scrollLeft / PW, s = clamp(Math.round(x), 0, N_PACK - 1);
  if (s !== sel) { sel = s; Snd.play('pick', { vol: .8 }); buzz(6); }
  [...packs.children].forEach((b, i) => { const o = i - x, a = Math.abs(o); b.style.transform = `translateX(${-o * 14}%) translateZ(${-a * 70}px) rotateY(${clamp(-o * 34, -60, 60)}deg)`; b.style.zIndex = 10 - Math.round(a * 2); b.style.filter = a > .05 ? `brightness(${Math.max(.35, 1 - a * .4)})` : ''; });
}
packs.addEventListener('scroll', flow, { passive: true });
packs.addEventListener('keydown', e => { if (e.key === 'ArrowRight') toPack(sel + 1); else if (e.key === 'ArrowLeft') toPack(sel - 1); else if (e.key === 'Enter') openTear(); else return; e.preventDefault(); });

/* ---------- 抽選 ---------- */
const KAMI = GRADES.kami.rate;
// いまの本当の排出率。神引きは出ないほど上がり、そのぶんほかが同じ割合で下がる
function rates() {
  const k = Math.min(KAMI + S.gap * RISE, 40), f = (100 - k) / (100 - KAMI), r = {};
  for (const [n, g] of Object.entries(GRADES)) r[n] = n === 'kami' ? k : g.rate * f;
  if (S.pity >= PITY - 1) { for (const n in r) if (GRADES[n].tier < 3) r[n] = 0; const t = Object.values(r).reduce((a, b) => a + b); for (const n in r) r[n] *= 100 / t; }
  return r;
}
const weigh = w => { let r = R() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i; return w.findLastIndex(x => x); };
// 期待度：その色で終わったとき SSR 以上である割合
const ODDS = HOPE.map((_, i) => { let a = 0, b = 0; for (const [k, g] of Object.entries(GRADES)) { const w = LIGHTS[g.tier ? k : 'n'], x = g.rate * w[i] / w.reduce((p, q) => p + q, 0); a += x; if (g.tier >= 3) b += x; } return Math.round(b / a * 100); });
// 直前に使ったものを避けて選ぶ
const used = {};
const fresh = (key, all) => { const old = used[key] || [], o = all.filter(x => !old.includes(x)), v = pick(o.length ? o : all); used[key] = [v, ...old].slice(0, all.length >> 1); return v; };
function draw() {
  const force = window.__rig; // 動作確認用。ふだんは未定義
  const rt = rates(), keys = Object.keys(rt); let g = keys[weigh(keys.map(k => rt[k]))];
  if (force?.g) g = force.g;
  // 今日いちばん出ていないカードの中から選ぶ（運勢の確率には影響しない）
  const seen = {}; for (const l of today()) seen[l.id] = (seen[l.id] || 0) + 1;
  const pool = CARDS.filter(c => c.g === g), low = Math.min(...pool.map(c => seen[c.id] || 0));
  const c = force?.id ? CARDS[force.id - 1] : pick(pool.filter(c => (seen[c.id] || 0) === low)), t = gradeOf(c).tier;
  /* ここから下は見せ方だけ。結果はもう決まっている */
  // 最後に残る光と、そこまでの段
  const hope = force?.hope ?? (g === 'kami' || S.pity >= PITY - 1 ? 4 : weigh(LIGHTS[t ? g : 'n'])), path = [];
  if (hope) { const mid = [1, 2, 3].filter(i => i < hope).sort(() => R() - .5).slice(0, (R() < .75) + (R() < .5)); path.push(...mid.sort(), hope); }
  // 終わったと見せて復活
  const F = { kami: [.6, 'sue', 'kyo', 'sho'], mu: [.25, 'sho', 'dai'], baku: [.3, 'kichi', 'sho'], daikyo: [.3, 'dai'], dai: [.25, 'sho', 'kyo'], chu: [.14, 'sue'] }[g];
  let fake = null; if (F && (force?.fake ?? R() < F[0])) { const k = pick(F.slice(1)); fake = pick(CARDS.filter(x => x.g === k)); }
  const tearTo = !fake && path.length > 1 && R() < .5 ? path.shift() : 0;
  // パックの異変
  const n = [R() < .3, R() < .7, 1, 2, 2][hope] | 0, om = new Set(), kinds = ['shake', 'bell', 'label', ...(hope > 1 ? ['crack', 'freeze'] : [])];
  while (om.size < n) om.add(fresh('omen', kinds.filter(k => !om.has(k)))); if (force?.omen) force.omen.forEach(k => om.add(k));
  const story = force?.story || fresh('story', RM ? ['bell', 'hanabi', 'sun'] : Object.keys(STORY));
  return { c, t, hope, path, tearTo, om, fake, story, heal: !t && !fake && (force?.heal ?? R() < .1) };
}

/* ---------- 破る ---------- */
const tcv = $('tearCv'), tc = tcv.getContext('2d'); let Z = null, pull = null;
function openTear() {
  if ($('home').hidden) return;
  if (!pull || pull.spent) pull = draw(); const W = innerWidth, H = innerHeight, w = Math.min(W * .68, H * .60 / 1.5, 340), h = w * 1.5;
  const src = el('canvas'); src.width = w * DPR | 0; src.height = h * DPR | 0; paintPack(src, sel, [.15, .1]);
  const ty = h * .075, jag = Array.from({ length: 61 }, () => (R() - .5) * 5 * DPR);
  const cut = top => { const c = el('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.beginPath(); x.moveTo(0, top ? 0 : c.height); jag.forEach((j, i) => x.lineTo(i / 60 * c.width, ty * DPR + j)); x.lineTo(c.width, top ? 0 : c.height); x.closePath(); x.clip(); x.drawImage(src, 0, 0); return c; };
  const label = pull.om.has('label') ? fresh('label', LABELS[pull.hope > 1 ? 1 : 0]) : '';
  const cracks = pull.om.has('crack') ? Array.from({ length: 7 }, (_, i) => { let x = (i + .5) / 7 * w, y = ty; const a = [[x, y]]; for (let k = 0; k < 9; k++) a.push([x += (R() - .5) * w * .16, y += h * (.04 + R() * .08)]); return a; }) : null;
  Z = { lv: 0, label, cracks, src, cut, w, h, x: (W - w) / 2, y: (H - h) / 2 + 12, ty, body: cut(false), strip: cut(true), p: 0, dir: 0, t: 0, done: 0, tug: pull.hope >= 2 || R() < .1, beams: Array.from({ length: 11 }, () => [R(), R() - .5, .5 + R() * .5, R() * 9]) };
  tcv.width = W * DPR; tcv.height = H * DPR;
  $('home').hidden = true; $('tear').hidden = false; $('tearHint').hidden = false; $('tearHint').textContent = 'パックの上を、横になぞって破る'; $('autoTear').hidden = false;
  B.te = .15; B.tcy = .05; Snd.play('swish'); $('autoTear').focus({ preventScroll: true }); $('autoTear').blur();
}
function drawTear(dt) {
  if (!Z) return; const z = Z, c = tc, W = innerWidth, H = innerHeight; z.t += dt; const om = pull.om;
  if (z.label && z.t > 1 && !z.done) { const l = z.label; z.label = ''; paintPack(z.src, sel, [.15, .1], l); z.body = z.cut(false); z.strip = z.cut(true); Snd.play('crack'); buzz(30); z.kick = 1; flash('#fff', 300, .35); }
  if (om.has('bell') && z.t > .55) { om.delete('bell'); Snd.play('bell'); wave(); B.h = .8; }
  if (om.has('shake') && z.t > .7) { z.sh = (z.sh || 0) + 1; om.delete('shake'); z.kick = 1.6; Snd.play('don'); buzz([30, 40, 30]); if (z.sh < 2) setTimeout(() => { if (Z === z && !z.done) { z.kick = 2; Snd.play('don', { rate: 1.12 }); buzz(50); } }, 420); }
  z.kick = (z.kick || 0) * Math.exp(-dt * 6); if (z.ice && T > z.ice) thaw(z);
  c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, W, H);
  const enter = 1 - Math.pow(1 - clamp(z.t / .5, 0, 1), 3), out = z.done ? clamp((z.t - z.done) / .55, 0, 1) : 0;
  const jit = z.ice ? 0 : (z.p > 0 && !z.done ? z.p * (1 + z.lv * 1.3 + (z.tug && z.p > .5 ? 3 : 0)) : 0) + z.kick * 15;
  const X = z.x + (R() - .5) * jit, Y = z.y + (1 - enter) * 60 + (R() - .5) * jit + Math.sin(z.t * 1.6) * 3 * (1 - z.p) + out * out * H * .9;
  const col = HOPE[z.lv], front = z.dir < 0 ? z.w * (1 - z.p) : z.w * z.p, a = z.dir < 0 ? front : 0, b = z.dir < 0 ? z.w : front;
  // 漏れる光
  if (z.p > .02) {
    c.globalCompositeOperation = 'lighter';
    const L = H * (.16 + .50 * z.p) * (1 + out);
    z.beams.forEach(([u, s, l, f], i) => {
      const x = X + lerp(a, b, u), y = Y - out * out * H * .9 + z.ty, len = L * l * (.8 + .2 * Math.sin(z.t * 7 + f)), sp = 14 + 34 * z.p * l, dx = (u - .5) * z.w * .7 + s * 90;
      const k = z.lv === 4 ? hex(IRID[i % 4]) : col, g = c.createLinearGradient(x, y, x + dx, y - len), s1 = `${k.map(v => v * 255 | 0)}`; g.addColorStop(0, `rgba(${s1},${.55 * z.p * (1 - out)})`); g.addColorStop(1, `rgba(${s1},0)`);
      c.fillStyle = g; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + dx - sp, y - len); c.lineTo(x + dx + sp, y - len); c.lineTo(x + 5, y); c.fill();
    });
    c.globalCompositeOperation = 'source-over';
  }
  c.globalAlpha = 1 - out * .6; c.shadowColor = '#000c'; c.shadowBlur = 30; c.shadowOffsetY = 16; c.drawImage(z.body, X, Y, z.w, z.h); c.shadowColor = 'transparent'; c.shadowBlur = c.shadowOffsetY = 0; c.globalAlpha = 1;
  if (z.p > .01) { // 切り口のふち
    c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(0, Y + z.ty - 16, 0, Y + z.ty + 34), s1 = col.map(v => v * 255 | 0); g.addColorStop(0, `rgba(${s1},0)`); g.addColorStop(.32, `rgba(255,255,255,${.95 * (1 - out)})`); g.addColorStop(.5, `rgba(${s1},.6)`); g.addColorStop(1, `rgba(${s1},0)`);
    c.fillStyle = g; c.fillRect(X + a, Y + z.ty - 16, b - a, 50); c.globalCompositeOperation = 'source-over';
  }
  if (z.cracks && z.p > .08) { // ひび割れから光がもれる
    c.save(); c.translate(X, Y); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round'; const m = clamp(z.p * 1.25, 0, 1) * 9;
    for (const [lw, st] of [[9, `rgba(${col.map(v => v * 255 | 0)},${.45 * (1 - out)})`], [2.2, `rgba(255,255,255,${1 - out})`]]) { c.lineWidth = lw; c.strokeStyle = st; c.beginPath(); for (const a of z.cracks) { c.moveTo(...a[0]); for (let k = 1; k <= m; k++) c.lineTo(...a[k]); } c.stroke(); }
    c.restore();
  }
  // めくれる切れ端
  const n = 44, sw = z.w / n, src = z.strip.width / n, sh = z.strip.height * (z.ty + 6) / z.h;
  const fly = out * 1.4, FX = (z.dir || 1) * -fly * W * .5, FY = -fly * H * .22 + fly * fly * H * .5;
  c.globalAlpha = 1 - clamp(out * 1.2 - .2, 0, 1);
  const slice = (i, x, y, r) => { c.save(); c.translate(x + FX, y + FY); c.rotate(r); c.drawImage(z.strip, i * src, 0, src + 1.5, sh, 0, -z.ty, sw + .8, z.ty + 6); if (r) { c.globalAlpha *= clamp(Math.abs(r) * .35, 0, .5); c.fillStyle = '#fff'; c.fillRect(0, -z.ty + 2, sw + .5, z.ty); } c.restore(); };
  if (z.dir >= 0) {
    for (let i = n - 1; i >= 0; i--) if (i * sw >= front) slice(i, X + i * sw, Y + z.ty, 0);
    let x = X + front, y = Y + z.ty; for (let i = Math.ceil(front / sw) - 1; i >= 0; i--) { const r = Math.min((front - i * sw) / z.w * 2.6 + .12, 2.3); x -= Math.cos(r) * sw; y -= Math.sin(r) * sw; slice(i, x, y, r); }
  } else {
    for (let i = 0; i < n; i++) if ((i + 1) * sw <= front) slice(i, X + i * sw, Y + z.ty, 0);
    let x = X + front, y = Y + z.ty; for (let i = Math.max(0, Math.ceil(front / sw - 1)); i < n; i++) { const r = -Math.min(((i + 1) * sw - front) / z.w * 2.6 + .12, 2.3); slice(i, x, y, r); x += Math.cos(r) * sw; y += Math.sin(r) * sw; }
  }
  c.globalAlpha = 1;
}
let tx = null, lastRip = 0;
// 破っている途中で全部止まる
function freeze(z) { pull.om.delete('freeze'); z.ice = T + 1.05; Snd.play('stop'); Snd.lid(1); B.te = 0; B.tca = 1; $('bg').style.opacity = 0; buzz(120); $('tearHint').textContent = ''; }
function thaw(z) { z.ice = 0; Snd.lid(0); $('bg').style.opacity = 1; z.kick = 1.4; tint(z); }
function tint(z) { if (!pull.tearTo || z.lv === pull.tearTo) return; z.lv = pull.tearTo; Snd.play(z.lv === 4 ? 'sure' : 'up' + Math.min(z.lv, 3)); flash(css(HOPE[z.lv]), 420, z.lv === 2 ? .38 : .55); wave(); B.h = 1.5; z.kick = 1.5; buzz([40, 30, 80]); burst('spark', 40, { y: z.y + z.ty, w: z.w, sp: 800, pal: z.lv === 4 ? PAL.irid : [css(HOPE[z.lv]), '#fff'] }); }
function tearBy(d) {
  const z = Z; if (!z || z.done || z.ice || z.t < .3) return;
  if (!z.dir) z.dir = d < 0 ? -1 : 1;
  const f = d * z.dir; if (f <= 0) return;
  z.p += f / z.w * (z.tug && z.p > .5 && z.p < .72 ? .42 : 1); $('tearHint').hidden = true; $('autoTear').hidden = true;
  if (z.p > .56) { if (pull.om.has('freeze')) return freeze(z); tint(z); }
  B.tc = HOPE[z.lv]; B.tca = z.lv === 4 ? .25 : clamp(z.p * 1.1, 0, .9); B.te = .2 + z.p * .7;
  if (T - lastRip > .07) { lastRip = T; Snd.play('rip', { from: R() * 1.0, dur: .16 + R() * .06, vol: clamp(f / 9, .35, 1), rate: .92 + R() * .2 }); buzz(8); if (z.p > .1) burst('spark', 2, { x: z.x + (z.dir > 0 ? z.w * z.p : z.w * (1 - z.p)), y: z.y + z.ty, sp: 260, pal: [css(HOPE[z.lv]), '#fff'] }); }
  if (z.p >= .97) {
    z.p = 1; z.done = z.t; Snd.play('open'); buzz([20, 30, 40]); wave(); B.h = 1; flash(css(HOPE[z.lv]), 500, .5);
    burst('spark', 50, { y: z.y + z.ty, w: z.w, sp: 900, dir: -Math.PI / 2, spread: 2.2, pal: z.lv === 4 ? PAL.irid : [css(HOPE[z.lv]), '#fff'] });
    burst('foil', 16, { y: z.y + z.ty, w: z.w, sp: 600, spread: 2.4, pal: IRID });
    setTimeout(() => { $('tear').hidden = true; Z = null; pull.spent = true; ritual(pull); }, 430);
  }
}
$('tear').addEventListener('pointerdown', e => { if (e.target === $('autoTear')) return; tx = e.clientX; try { $('tear').setPointerCapture(e.pointerId); } catch {} });
$('tear').addEventListener('pointermove', e => { if (tx == null) return; const d = e.clientX - tx; tx = e.clientX; if (d) tearBy(d); });
for (const n of ['pointerup', 'pointercancel']) $('tear').addEventListener(n, () => tx = null);
$('autoTear').onclick = () => { const go = () => { if (Z && !Z.done) { tearBy(Z.w * .035); setTimeout(go, 16); } }; go(); };

/* ---------- 演出の部品 ---------- */
const slam = $('slam');
function slamBox(cls, text) { const b = el('div', 'sl ' + cls); for (const ch of text) b.append(el('span', '', ch)); slam.append(b); return b; }
const hit = (s, { from = 2.8, ms = 260, rot = 0, y = 0 } = {}) => s.animate([{ opacity: 0, transform: `translateY(${y}px) scale(${from}) rotate(${rot}deg)` }, { opacity: 1, transform: 'scale(.93)', offset: .7 }, { opacity: 1, transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
const fadeOut = (e, ms = 350) => e.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.35)' }], { duration: ms, fill: 'forwards', easing: 'ease-in' }).finished.then(() => e.remove(), () => e.remove());
const whisper = (t, ms, cls = '') => { const w = el('div', 'whisper ' + cls, t); slam.append(w); w.animate([{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }); return w; };
const slot = $('slot');
const showCard = (from, ms = 520, ease = 'cubic-bezier(.2,1.25,.4,1)') => { slot.style.visibility = ''; return slot.animate([from, { opacity: 1, transform: 'none' }], { duration: run?.skip ? 1 : ms, easing: ease }); };
const cue = (n, o) => { const s = Snd.play(n, o); if (run) run.snd = s; return s; };

// それぞれの登場シーン。秒数は se/*.mp3 と合わせてある
const CINE = {
  async dai() {
    cue('dai'); B.tca = .9; B.tc = TINT[2]; B.te = .1; const veil = $('veil'); veil.style.background = '#000'; const v = veil.animate([{ opacity: 0 }, { opacity: .75 }], { duration: 700, fill: 'forwards' });
    const b = slamBox('dai', '大吉'); await wait(660);
    hit(b.children[0], { ms: 240 }); await wait(240); v.cancel(); shake(14); flash('#ffcf5e', 350, .7); fxMode(1, .75); burst('spark', 40, { pal: PAL.gold, sp: 1000 }); buzz(60); await wait(210);
    hit(b.children[1], { ms: 240 }); await wait(240); shake(20); B.tx = 1; burst('spark', 50, { pal: PAL.gold, sp: 1200 }); buzz(80); await wait(400);
    flash('#fff3c4', 600, .8); wave(); burst('foil', 110, { pal: PAL.gold, sp: 1300, y: innerHeight * .55, spread: 4 }); await wait(500);
    burst('foil', 60, { pal: PAL.gold, sp: 300, y: -20, w: innerWidth, dir: Math.PI / 2 }); await wait(450); fadeOut(b, 260); await wait(260);
    B.tx = .62;
  },
  async daikyo() {
    cue('daikyo'); B.tx = 0; B.tca = 1; B.tc = RED; B.te = 0; const veil = $('veil'); veil.style.background = '#000'; const v = veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'forwards' });
    const w = whisper('……あ。', 1000); await wait(960); w.remove(); const b = slamBox('daikyo', '大凶');
    hit(b.children[0], { ms: 240, rot: -9, y: -260 }); await wait(240); v.cancel(); flash('#ff0a20', 420, .75); fxMode(2, .8); shake(20, 500); burst('spark', 40, { pal: PAL.red, sp: 900 }); buzz(120); await wait(460);
    hit(b.children[1], { ms: 240, rot: 12, y: -260 }); await wait(240); flash('#000', 500, 1); B.f0 = T; B.tx = 1; shake(30, 700); burst('spark', 70, { pal: PAL.red, sp: 1300 }); burst('shard', 14, { pal: ['#12060a', '#2a0409', '#ff1a2e'], sp: 800 }); buzz([180, 60, 120]); await wait(420);
    b.children[1].animate([{ transform: 'none' }, { transform: 'rotate(7deg) translate(6px,8px)' }], { duration: 500, fill: 'forwards', easing: 'cubic-bezier(.3,2.4,.5,1)' });
    burst('ash', 80, { pal: PAL.red, sp: 60, y: innerHeight, w: innerWidth, up: 190, spread: 1 }); await wait(620); fadeOut(b, 260); await wait(260); B.tx = .75;
  },
  async baku() {
    cue('baku'); B.tca = 0; B.te = .3; const veil = $('veil'); veil.style.background = '#000'; const v = veil.animate([{ opacity: 0 }, { opacity: .8 }], { duration: 250, fill: 'forwards' });
    for (const n of ['3', '2', '1']) { const c = slamBox('cnt baku', n); c.children[0].style.opacity = 1; c.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .18 }, { transform: 'scale(.9)', opacity: 1, offset: .7 }, { transform: 'scale(.1)', opacity: 0 }], { duration: 590, fill: 'forwards' }); B.h = 1; buzz(30); shake(4 + (3 - n) * 4, 240); await wait(600); c.remove(); }
    v.cancel(); flash('#fff', 900, 1); fxMode(3, 1); shake(36, 900); buzz([200, 40, 200]); burst('spark', 130, { pal: PAL.irid, sp: 1900 }); burst('shard', 26, { pal: PAL.irid, sp: 1300 });
    const b = slamBox('baku', '爆吉'); [...b.children].forEach(s => hit(s, { from: 5, ms: 200 })); await wait(350);
    burst('foil', 120, { pal: PAL.irid, sp: 1600, spread: 5 }); b.animate([{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(1.09) rotate(-4deg)' }], { duration: 1200, fill: 'forwards' });
    await wait(200); shake(18, 300); wave(); await wait(250); shake(22, 400); B.f0 = T; burst('foil', 80, { pal: PAL.irid, sp: 400, y: -20, w: innerWidth, dir: Math.PI / 2 }); await wait(700); fadeOut(b, 260); await wait(280); B.tx = .55;
  },
  async mu(dark) {
    cue('mu', { from: dark ? .7 : 0 }); ps = []; B.tx = 0; const veil = $('veil'); veil.style.background = '#000'; const v = veil.animate([{ opacity: dark ? 1 : 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' }); await wait(dark ? 300 : 1000);
    whisper('何も起きません。', 1700); await wait(2000); fxMode(4, 1); B.x = 1; v.cancel(); veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1400 });
    await wait(300); whisper('虚無', 1850, 'mu'); await wait(1900);
  },
  async kami(short) {
    cue('kami', { from: short ? 2.3 : 0 }); const veil = $('veil'); veil.style.background = '#000'; veil.animate([{ opacity: short ? 1 : 0 }, { opacity: 1, offset: .15 }, { opacity: 0 }], { duration: short ? 900 : 1800 }); B.tx = 0; B.x = 0; B.tca = 1; B.tc = [1, 1, 1]; B.te = 0;
    if (short) await wait(100); else { await wait(600); B.h = 1; wave(); buzz(40); B.te = .2; await wait(900); B.h = 1.8; wave(); buzz(60); B.te = .5; B.tc = TINT[4]; shake(6); await wait(900); } B.h = 2.6; wave(); buzz(90); B.te = 1; shake(10);
    const d = $('doors'), [l, r] = d.children; d.style.display = 'block'; const cl = [l.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], { duration: 420, fill: 'forwards', easing: 'ease-in' }), r.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 420, fill: 'forwards', easing: 'ease-in' })];
    await wait(450); fxMode(5, 1); B.x = 1; await wait(350);
    [[l, -1], [r, 1]].forEach(([e, s]) => e.animate([{ transform: 'none' }, { transform: `translateX(${s * 4}%)`, offset: .25 }, { transform: `translateX(${s * 115}%)` }], { duration: 900, fill: 'forwards', easing: 'cubic-bezier(.7,0,.2,1)' }));
    shake(12, 900); buzz([60, 30, 60, 30, 200]); await wait(400); flash('#fff', 900, .9); await wait(400); d.style.display = 'none'; cl.forEach(a => a.cancel()); [l, r].forEach(e => e.getAnimations().forEach(a => a.cancel()));
    const b = slamBox('kami', '神引き'); await wait(-0);
    for (let i = 0; i < 3; i++) { hit(b.children[i], { from: 3.4, ms: 220 }); await wait(200); shake(12 + i * 8, 400); burst('spark', 40, { pal: PAL.pearl, sp: 1200, y: innerHeight * (.3 + i * .2) }); buzz(80 + i * 40); if (i < 2) await wait(400); }
    flash('#fff', 700, .8); wave(); burst('foil', 150, { pal: PAL.pearl, sp: 1700, spread: 5, y: innerHeight * .5 }); b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }], { duration: 2000, fill: 'forwards' });
    for (let i = 0; i < 3; i++) { await wait(480); burst('foil', 50, { pal: PAL.pearl, sp: 260, y: -20, w: innerWidth, dir: Math.PI / 2 }); }
    fadeOut(b, 300); await wait(360);
  },
};
const cleanup = () => { hooks.clear(); $('falls')?.remove(); $('cracks')?.remove(); slam.textContent = ''; $('veil').getAnimations().forEach(a => a.cancel()); $('doors').style.display = 'none'; [...$('doors').children].forEach(e => e.getAnimations().forEach(a => a.cancel())); };
const AFTER = { dai: [1, .62], daikyo: [2, .75], baku: [3, .55], mu: [4, 1], kami: [5, 1] };

/* ---------- 演出の土台 ---------- */
const setTint = c => document.documentElement.style.setProperty('--tint', css(c));
const pal = lv => lv === 4 ? PAL.irid : [css(HOPE[lv]), '#fff'];
const hooks = new Set(); // 毎フレーム動かすもの
const every = f => { hooks.add(f); return () => hooks.delete(f); };
const tween = (ms, f, e = x => x) => new Promise(r => { const my = run, t0 = performance.now(); (function k() { const v = my?.skip || run !== my ? 1 : Math.min(1, (performance.now() - t0) / ms); f(e(v)); if (v < 1) requestAnimationFrame(k); else r(); })(); });
const eIn = x => x * x * x, eOut = x => 1 - (1 - x) ** 3, eIO = x => x * x * (3 - 2 * x);
const scene = (m, ...v) => { B.m = m; B.x = 0; B.tx = 1; B.f0 = T; v.forEach((x, i) => V[i] = x); };
const tone = lv => { B.tc = HOPE[lv]; B.tca = lv === 4 ? 0 : 1; setTint(HOPE[lv]); };
const rise = sec => Snd.play('rise', { from: Math.max(0, 4.1 - sec) });
const hush = () => { Snd.lid(0); };
// 光が一段上がる。言葉では説明しない
function step(lv, o = {}) {
  tone(lv); B.h = 1.6; Snd.play(lv === 4 ? 'sure' : 'up' + Math.min(lv, 3)); buzz(lv > 2 ? [60, 30, 60, 30, 120] : [40, 30, 80]); shake(7 + lv * 5);
  flash(lv === 4 ? '#fff' : css(HOPE[lv]), 480, lv === 2 ? .38 : .5); burst('spark', 50 + lv * 30, { pal: pal(lv), sp: 1000 + lv * 160, ...o }); if (lv > 2) burst('foil', 60, { pal: lv === 4 ? PAL.irid : PAL.gold, sp: 1300, ...o });
}
const dark = (ms = 200, o = 1) => { const v = $('veil'); v.style.background = '#000'; return v.animate([{ opacity: 0 }, { opacity: o }], { duration: ms, fill: 'forwards' }); };
const away = async (ms = 520) => { Snd.play('swish', { rate: .8 }); const a = slot.animate([{ transform: 'none' }, { transform: 'translateY(3%) scale(1.09)', offset: .35, easing: 'cubic-bezier(.7,0,1,.6)' }, { transform: 'translateY(-4%) scale(.02) rotate(160deg)', opacity: .9 }], { duration: ms }); await wait(ms - 20); slot.style.visibility = 'hidden'; a.cancel(); };

/* ---------- 筋書き ----------
   p.path の色を順に通り、最後の瞬間に win（弾ける）か、しぼむかが決まる */
const STORY = {
  // 一　千本鳥居：等高線のトンネルを加速し、最後の門が開くか
  async gate(p, win) {
    scene(6, 0, 0, 0, 0); const g = { sp: 1.5 }, stop = every(dt => { V[0] += g.sp * dt; V[1] = clamp((g.sp - 3) / 13, 0, 1); }); await away();
    await tween(650, v => g.sp = 1.5 + v * 6, eIn);
    for (const [i, lv] of p.path.entries()) {
      const a = g.sp; Snd.lid(1); await tween(420, v => g.sp = lerp(a, .5, v), eOut); await wait(130); Snd.lid(0); // スロー
      step(lv); Snd.play('don'); await tween(260, v => g.sp = lerp(.5, 11 + i * 4, v)); await wait(560);
    }
    if (!p.path.length) await wait(380);
    const big = p.hope > 1, ms = big ? 1500 : 620, a = g.sp, s = rise(ms / 1000); B.cy = B.tcy; await tween(ms, v => { g.sp = a * (1 - v) ** 1.6; V[2] = eIO(v); }); s?.fade(.05);
    if (big) { await wait(520); Snd.play('heart', { vol: 2 }); await tween(320, v => V[3] = .035 * Math.sin(v * Math.PI)); await wait(420); Snd.play('heart', { vol: 2.4, rate: .9 }); await tween(420, v => V[3] = .06 * Math.sin(v * Math.PI / 2)); await wait(260); } else await wait(160);
    if (win) { Snd.play('open'); Snd.play('don', { rate: .7 }); shake(22, 500); buzz(120); flash('#fff', 500, .85); await tween(260, v => { V[3] = .06 + v * 1.1; V[2] = 1 + v * .9; }, eIn); burst('spark', 90, { pal: pal(p.hope), sp: 1700 }); }
    else { await tween(big ? 380 : 200, v => V[3] = .02 + v * .17, eOut); if (big) await wait(200); const o = V[3]; await tween(90, v => V[3] = o * (1 - v), eIn); Snd.play('dud'); Snd.play('don', { rate: .6 }); shake(9, 260); buzz(50); await wait(big ? 360 : 140); } // 開きかけて、閉まる
    stop();
  },
  // 二　運勢の滝：名前が流れ落ち、止まりかけて、もう一つ滑る
  async falls(p, win, c) {
    const nm = ['sue', 'chu', 'kyo', 'baku', 'sho', 'dai', 'kichi', 'daikyo', 'mu'], me = c.g; scene(10, 0, 0, 0, 0); await away(420);
    const end = me === 'kami' ? 'baku' : me, i0 = nm.indexOf(end), L = nm.length, box = el('div'); box.id = 'falls'; const rows = Array.from({ length: 7 }, () => { const e = el('div'); box.append(e); return e; }); document.body.append(box);
    let x = 0, sp = 0, last = 0; const at = i => nm[((i % L) + L) % L];
    const paint = () => { const b = Math.round(x), blur = clamp((sp - 5) / 22, 0, 1); V[0] = x * .9; V[1] = blur; if (b !== last) { last = b; if (sp < 24 || b % 2) Snd.play('tk', { vol: clamp(1.1 - sp / 40, .35, 1), rate: .9 + Math.min(sp, 30) * .012 }); if (sp < 9) buzz(8); }
      rows.forEach((e, k) => { const i = b + k - 3, d = i - x, g = at(i); if (e.g !== g) { e.g = g; e.textContent = GRADES[g].name; e.style.color = TINT_G[g]; } const a = d * .5; e.style.transform = `translateY(${-Math.sin(clamp(a, -1.5, 1.5)) * 46}vh) scale(${Math.max(.1, Math.cos(clamp(a, -1.5, 1.5))) * (1 + (1 - Math.min(1, Math.abs(d))) * .35)},${Math.max(.05, Math.cos(clamp(a, -1.5, 1.5))) * (1 + blur * .9)})`; e.style.opacity = Math.max(0, 1 - Math.abs(d) * .3) * (1 - blur * .45); }); };
    const go = (to, ms, e) => { const a = x; let pv = x, pt = performance.now(); return tween(ms, v => { x = lerp(a, to, v); const n = performance.now(); sp = lerp(sp, Math.abs(x - pv) / Math.max(.001, (n - pt) / 1000), .5); pv = x; pt = n; paint(); }, e); };
    const next = (from, k) => { let i = Math.ceil(from); while (((i % L) + L) % L !== k) i++; return i; };
    x = pick([0, 2, 4]); await go(x + 16, 620, eIn);
    // 止まりかける → 光が上がって、また流れだす
    for (const lv of p.path) { const near = Math.round(x + 9); await go(near + .42, 900, eOut); Snd.lid(1); await wait(230); Snd.lid(0); step(lv); B.f0 = T; await go(x + 19 + lv * 3, 560, eIn); }
    const goal = next(x + 12, i0), big = p.hope > 1, up = R() < .5, s = big ? rise(2.3) : null;
    if (big) { // 手前で止まる、または行きすぎる
      const stopAt = up ? goal - 1 : goal + 1; await go(stopAt + (up ? .06 : -.06), 2100, x => 1 - (1 - x) ** 3.4); s?.fade(.05); Snd.lid(1); const a = x; Snd.play('heart', { vol: 2 }); await wait(520); await tween(620, v => { x = a + (up ? 1 : -1) * (.46 * v + Math.sin(v * 38) * .012); sp = 1; paint(); }, eIO); Snd.play('heart', { vol: 2.2 }); await wait(330); Snd.lid(0); await go(goal, 170, eIn);
    } else await go(goal, p.path.length ? 1150 : 900, x => 1 - (1 - x) ** 2.6);
    sp = 0; x = goal; paint(); Snd.play(win ? 'don' : 'land', { rate: .8 }); buzz(60); shake(win ? 16 : 5); rows.forEach((e, k) => { if (k !== 3) e.animate([{ opacity: e.style.opacity }, { opacity: 0 }], { duration: 160, fill: 'forwards' }); }); rows[3].animate([{ scale: 1.9 }, { scale: 1.3 }], { duration: 200, easing: EASE, fill: 'forwards' }); await wait(win ? 420 : 480); box.animate([{ opacity: 1 }, { opacity: 0, transform: win ? 'scale(1.8)' : 'none' }], { duration: 160, fill: 'forwards' }); await wait(150); box.remove();
  },
  // 三　大鈴：一振りごとに響きが広がる。最後の一振りが鳴るか
  async bell(p, win) {
    scene(7, 0, 9, 0, 0); const stop = every(dt => V[1] += dt); let a = .1; await Promise.all([away(420), tween(520, v => V[3] = v, eOut)]);
    const swing = async (amp, back, fwd) => { const s = V[0]; await tween(back, v => V[0] = lerp(s, amp, v), eIO); await tween(fwd, v => V[0] = lerp(amp, -amp * .55, v), eIn); };
    const hum = amp => { const h = every(() => { V[0] = -amp * .55 * Math.cos(V[1] * 5) * Math.exp(-V[1] * 1.3); }); return h; };
    const seq = [p.tearTo, ...p.path];
    for (const [i, lv] of seq.entries()) { a = Math.min(.42, .22 + i * .08); await swing(i % 2 ? -a : a, 330 + i * 60, 170); V[1] = 0; Snd.play('gan', { rate: .84 + i * .11 }); if (i) step(lv); else { tone(lv); B.h = 1; buzz(40); shake(6); } V[2] = i * .16; const h = hum(i % 2 ? -a : a); await wait(i ? 720 : 480); h(); }
    const big = p.hope > 1, d = seq.length % 2 ? -1 : 1, s0 = V[0], s = big ? rise(1.5) : null;
    await tween(big ? 1500 : 420, v => { V[0] = lerp(s0, d * (big ? .5 : .4), v); V[3] = 1 + v * (big ? .3 : .08); }, eIO); s?.fade(.04); await wait(big ? 520 : 90);
    const e = V[0]; Snd.play('swish', { rate: .7 }); await tween(big ? 260 : 190, v => V[0] = lerp(e, 0, v), eIn);
    if (win) { V[1] = 0; Snd.play('gan', { rate: .7, vol: 1.3 }); Snd.play('crack'); shake(26, 600); buzz(160); await tween(300, v => V[2] = .3 + v * .7); flash('#fff', 520, .85); burst('shard', 34, { pal: [...pal(p.hope), '#8890a8'], sp: 1500 }); burst('spark', 90, { pal: pal(p.hope), sp: 1700 }); V[3] = 0; }
    else { Snd.play('dud'); const z = V[3]; await tween(big ? 520 : 260, v => { V[0] = Math.sin(v * 12) * .05 * (1 - v); V[3] = z - v * .1; }); await tween(160, v => V[3] = (z - .1) * (1 - v)); }
    stop();
  },
  // 四　花火：上がって、消えて、一拍。大輪か、不発か
  async hanabi(p, win) {
    scene(9, 0, 0, 0, 0); await away(400); const W = innerWidth, H = innerHeight;
    const shot = async (lv, ms, y, x = W / 2) => { const c = pal(lv), s = Snd.play('whis', { rate: .8, to: 1.9, sec: ms / 1000, vol: .55 }); let e = 0; await tween(ms, v => { const k = 1 - (1 - v) ** 2.2, px = x + Math.sin(v * 15) * 7 * (1 - v), py = lerp(H + 20, y, k); V[0] = k; if ((e += 1) % 1 === 0) { burst('spark', 4, { x: px, y: py, sp: 170, dir: Math.PI / 2, spread: .8, pal: c }); ps.push({ k: 'ash', x: px, y: py, vx: 0, vy: 30, r: 0, vr: 0, f: 1.57, vf: 0, s: 6, c: '#fff', l: 0, L: .3 }); } }); s?.fade(.06); };
    const bloom = (lv, size, x, y) => { const c = pal(lv), n = [46, 70, 100, 150, 210][lv]; tone(lv); B.h = 1.5; V[1] = 1; V[2] = (x - W / 2) / W; V[3] = .5 - y / H;
      for (let i = 0; i < n * 1.25 && ps.length < 760; i++) { const a = R() * 6.283, q = i % 4 === 0, v = size * (q ? .45 : Math.sqrt(1 - (R() * 2 - 1) ** 2)) * (.96 + R() * .08); // 球に散らして、奥行きを出す
        ps.push({ k: 'spark', tr: .10, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: 0, vr: 0, f: 0, vf: 0, s: 2.6 + lv * .5, c: q ? '#fff' : pick(c), l: 0, L: 1.1 + R() * .6 + lv * .15 }); } };
    const fall = every(dt => V[1] *= Math.exp(-dt * 2.2)), seq = [p.tearTo, ...p.path], big = p.hope > 1;
    for (const [i, lv] of seq.entries()) { if (i === 0 && !p.path.length) break; const x = W * (i % 2 ? .66 : .36), y = H * (.40 - i * .035); await shot(lv, 520 + i * 60, y, x); await wait(110); Snd.play('boom', { rate: 1.25 - i * .12, vol: .7 + i * .1 }); bloom(lv, 560 + i * 330, x, y); if (i) step(lv, { x, y }); buzz(40 + i * 25); await wait(480 + i * 90); }
    await shot(p.hope, big ? 1650 : 720, H * .36); // 上がりきって、火が消える
    clearAir(.25); Snd.lid(1); B.te = 0; await wait(big ? 1000 : 260); Snd.lid(0);
    if (win) { Snd.play('boom', { rate: .75, vol: 1.3 }); flash('#fff', 520, .8); shake(28, 700); buzz(180); bloom(p.hope, 2300, W / 2, H * .4); await wait(210); bloom(p.hope, 1500, W / 2, H * .4); await wait(420); }
    else { Snd.play('dud'); burst('spark', 7, { y: H * .36, sp: 130, pal: ['#99a'] }); for (let i = 0; i < 9; i++) ps.push({ k: 'ash', x: W / 2 + (R() - .5) * 40, y: H * .36, vx: (R() - .5) * 30, vy: 40, r: 0, vr: 0, f: R() * 6, vf: 2, s: 3, c: '#889', l: 0, L: 1 }); await wait(big ? 520 : 240); }
    fall();
  },
  // 五　日食：影が太陽を食べていく。重なりきるか、すり抜けるか
  async sun(p, win) {
    scene(8, 1, .25, 0, 0); await Promise.all([away(420), tween(620, v => V[3] = v, eOut)]); const fade = every(dt => V[1] = lerp(V[1], .3, 1 - Math.exp(-dt * 1.6))), N = p.path.length, big = p.hope > 1;
    let m = 1; const to = (x, ms, e = eIO) => { const a = m; return tween(ms, v => { m = lerp(a, x, v); V[0] = m; }, e); };
    await to(.8, 420); for (const [i, lv] of p.path.entries()) { Snd.lid(1); await to(.8 - (i + 1) * .5 / N, 640, eIn); await wait(90); Snd.lid(0); V[1] = 1.3 + i * .25; step(lv); Snd.play('don', { rate: .75 }); await wait(560); }
    const s = rise(big ? 1.9 : .7); await to(big ? .055 : .12, big ? 1900 : 700, eOut); s?.fade(.04); if (big) { Snd.play('heart', { vol: 2 }); await wait(520); Snd.play('heart', { vol: 2.3, rate: .9 }); await to(.02, 560); await wait(240); }
    if (win) { await to(0, 90); B.tca = 1; V[1] = 0; Snd.play('stop'); await wait(big ? 460 : 160); Snd.play('gan', { rate: .75, vol: 1.2 }); shake(22, 600); buzz(160); tone(p.hope); await tween(420, v => { V[2] = v; V[1] = v * 2.4; }, eIn); flash('#fff', 520, .85); burst('spark', 100, { pal: pal(p.hope), sp: 1800 }); }
    else { Snd.play('swish', { rate: .75 }); await to(-1.25, big ? 620 : 380, eIO); Snd.play('land'); }
    fade();
  },
};

// ひび：画面そのものが割れていく
function crackle() {
  const cv = el('canvas'); cv.id = 'cracks'; const W = cv.width = innerWidth * DPR, H = cv.height = innerHeight * DPR, x = cv.getContext('2d'); document.body.append(cv);
  const ox = W * (.42 + R() * .16), oy = H * (.4 + R() * .1), rays = Array.from({ length: 13 }, (_, i) => { let a = i / 13 * 6.283 + R() * .3, px = ox, py = oy; const q = [[px, py]]; for (let k = 0; k < 11; k++) { a += (R() - .5) * .7; const l = H * (.03 + k * .010); q.push([px += Math.cos(a) * l, py += Math.sin(a) * l]); } return q; });
  return { cv, draw(v) { x.clearRect(0, 0, W, H); x.lineJoin = 'round'; for (const [w, c, o] of [[7 * DPR, '#000', 2], [2.2 * DPR, '#fff', 0]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); rays.forEach((q, i) => { const n = v * 11 * (.6 + (i % 5) * .1) / .8; x.moveTo(q[0][0] + o, q[0][1] + o); for (let k = 1; k < q.length && k <= n; k++) x.lineTo(q[k][0] + o, q[k][1] + o); }); for (let r = 2; r < 8; r += 2) if (v * 9 > r + 1) for (let i = 0; i < 13; i++) if ((i * 7 + r) % 4) { const a = rays[i][r], b = rays[(i + 1) % 13][r + (i % 2)]; x.moveTo(a[0] + o, a[1] + o); x.lineTo(b[0] + o, b[1] + o); } x.stroke(); } } };
}
// 終わったと見せて、世界が割れる
async function revive(p) {
  setFace(p.fake); await drop(p.fake); await shout(p.fake); const who = current(); $('who').textContent = who ? who + 'の運勢' : 'あなたの運勢'; $('stageHint').textContent = '上にスワイプでも進みます'; $('next').textContent = '占いを見る'; $('hop').hidden = false; $('copy').hidden = true; const bar = $('bar'); bar.style.pointerEvents = 'none'; bar.hidden = false;
  await wait(1150); const k = crackle(); Snd.play('crack'); buzz(40); shake(5, 200); await tween(90, v => k.draw(v * .22)); await wait(620); Snd.play('crack', { rate: .85 }); buzz(60); shake(9, 260); await tween(110, v => k.draw(.22 + v * .3)); await wait(420);
  const s = rise(.8); K.jit = 6; await tween(760, v => { k.draw(.52 + v * .48); K.jit = 6 + v * 12; }); s?.fade(.04); K.jit = 0; Snd.lid(1); await wait(280); Snd.lid(0);
  Snd.play('open'); Snd.play('boom', { rate: .8 }); buzz(160); shake(28, 600); flash('#fff', 600, .95); burst('shard', 90, { w: innerWidth, y: innerHeight * .45, sp: 1200, pal: ['#fff', '#cfd2ff', ...gradeOf(p.fake).c.slice(0, 2), '#111'] });
  k.cv.remove(); bar.hidden = true; bar.style.pointerEvents = ''; $('who').textContent = $('stageHint').textContent = ''; slot.style.visibility = 'hidden';
}
// 神引きだけの道：鳥居を抜けるたびに、青から虹まで全部の光が灯る
async function realm() {
  scene(6, 0, 0, 0, 0); B.x = 1; const g = { sp: .4 }, stop = every(dt => { V[0] += g.sp * dt * (RM ? .15 : 1); V[1] = RM ? 0 : clamp((g.sp - 3) / 16, 0, 1); }); tone(0); const s = rise(4.1); await wait(300);
  for (let lv = 0; lv < 5; lv++) { tone(lv); B.h = 1.5; Snd.play('gan', { rate: .75 + lv * .13, vol: .8 }); Snd.play('don', { rate: .8 + lv * .1 }); buzz(30 + lv * 25); shake(5 + lv * 5, 300); burst('spark', 40 + lv * 25, { pal: pal(lv), sp: 900 + lv * 300 }); const a = g.sp; await tween(680 - lv * 55, v => g.sp = lerp(a, 3 + lv * 6, v), eIn); }
  s?.fade(.1); Snd.play('sure'); flash('#fff', 500, .6); burst('foil', 90, { pal: PAL.irid, sp: 1500 }); await wait(900);
  const a = g.sp; await tween(1000, v => { g.sp = a * (1 - v) ** 1.6; V[2] = eIO(v); }); stop(); await wait(300);
}
// カードが落ちてくる
async function drop(c) { setFace(c); K.rot = K.trot = 180; B.tx = 0; tone(0); showCard({ opacity: 0, transform: 'translateY(-60vh) rotate(-14deg) scale(.8)' }, 300, 'cubic-bezier(.5,0,.8,.6)'); await wait(290); Snd.play('land'); K.beat = -.8; shake(4, 200); buzz(25); }
// 全員参加の画面。指の数だけ反応する
function crowd(head, foot, o) {
  const c = $('crowd'); c.hidden = false; $('who').style.visibility = 'hidden'; c.className = o.cls || ''; $('cwHead').textContent = head; $('cwFoot').textContent = foot; $('cwNum').textContent = ''; $('cwBar').hidden = !!o.nobar; const bar = $('cwBar').firstElementChild; bar.style.transform = 'scaleX(0)';
  const ids = new Map(); c.onpointerdown = e => { e.preventDefault(); ids.set(e.pointerId, e); o.down?.(e, ids); }; c.onpointermove = e => { if (ids.has(e.pointerId)) o.move?.(e, ids); };
  c.onpointerup = c.onpointercancel = e => { if (ids.delete(e.pointerId)) o.up?.(e, ids); };
  return { c, ids, bar: v => bar.style.transform = `scaleX(${clamp(v, 0, 1)})`, end() { c.hidden = true; $('who').style.visibility = ''; c.onpointerdown = c.onpointermove = c.onpointerup = c.onpointercancel = null; c.querySelectorAll('.ring,.slit').forEach(x => x.remove()); } };
}
// 神引きの直前だけ：全員の指で光をこじあける
async function hands() {
  const my = run, s = Snd.play('rise', { vol: .8 }), slit = el('i', 'slit'), rings = new Map(); const c = crowd('全員、画面に指を', '', { nobar: true, cls: 'hands',
    down(e) { const r = el('i', 'ring'); r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; $('crowd').append(r); rings.set(e.pointerId, r); r.animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260); Snd.play('up1', { rate: .8 + rings.size * .12, vol: .8 }); buzz(40); },
    move(e) { const r = rings.get(e.pointerId); if (r) { r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; } }, up(e) { rings.get(e.pointerId)?.remove(); rings.delete(e.pointerId); } });
  $('crowd').prepend(slit); const a0 = performance.now(); let v = 0, p = a0;
  while (!my.skip) { const now = performance.now(), dt = (now - p) / 1000; p = now; v = Math.min(1, v + dt * (rings.size ? .62 + rings.size * .1 : .38)); slit.style.transform = `scale(${1 + v * v * 14},${.15 + v * .85})`; if (v >= 1) break; await wait(30); }
  s?.fade(.05); c.end(); await wait(420);
}

/* ---------- 引いてから結果まで ---------- */
async function ritual(p) {
  const my = newRun(), play = $('play'), { c, t } = p;
  play.hidden = false; play.className = 'lock'; play.scrollTop = 0; $('who').textContent = $('stageHint').textContent = ''; $('bar').hidden = true; $('chain')?.remove();
  if (card.parentNode !== slot) slot.append(card);
  layout(); setFace(p.fake || c); K.on = true; K.rot = K.trot = 0; K.jit = 0; K.hold = false; $('skip').hidden = false; tone(p.tearTo); B.te = .5;
  Snd.play('swish'); showCard({ opacity: 0, transform: `translateY(75vh) scale(.5) rotate(${pick([-9, 9, 24])}deg)` }, 440); await wait(480);
  const first = p.fake ? { hope: 0, path: [], tearTo: 0 } : p; let read = false;
  if (c.g !== 'kami' || p.fake) { await STORY[p.story](first, !p.fake && t > 0, p.fake || c); read = p.story === 'falls'; }
  else await away();
  if (p.fake) { await revive(p); read = false; if (c.g !== 'kami') { // 割れた先は、一気に駆け抜ける
    if (p.path.length) { scene(6, 0, 1, 0, 0); B.x = 1; const g = { sp: 14 }, stop = every(dt => V[0] += g.sp * dt * (RM ? .1 : 1)); if (RM) V[1] = 0; for (const lv of p.path) { step(lv); await wait(520); g.sp += 6; } const s = rise(.6); await wait(560); s?.fade(.03); stop(); } dark(60); await wait(360); $('veil').getAnimations().forEach(a => a.cancel()); } }
  if (c.g === 'kami') { if (!my.skip) await realm(); if (!my.skip) { Snd.lid(0); p.dark = dark(250); await hands(); } }
  slot.style.visibility = 'hidden'; if (t > 1) { B.tx = 0; B.x = 0; V.fill(0); } // 筋書きの絵を引っこめて、登場シーンへ
  if (p.dark) setTimeout(() => p.dark.cancel(), 60); // 登場シーン側の幕に引きつぐ
  if (t < 2) { await drop(c); if (t) B.te = .5; }
  await reveal(c, my, !!p.dark, read && !t);
  if (t >= 3) { $('skip').hidden = false; await crown(c); }
  $('skip').hidden = true;
  if (p.heal) { await wait(500); const k = crackle(); Snd.play('crack'); buzz(40); await tween(90, v => k.draw(v * .3)); await wait(750); Snd.play('swish', { rate: 1.3 }); await tween(420, v => k.draw(.3 * (1 - v))); k.cv.remove(); } // ひびが入って、直る
  settle(p);
}
// 大当たりの余韻：出にくさと称号をもう一発
async function crown(c) {
  const g = gradeOf(c), b = el('div', 'crown ' + c.g), n = el('b', '', '100％'), who = current(), nth = today().filter(l => cardOf(l).g === c.g).length + 1; document.documentElement.style.setProperty('--tint', TINT_G[c.g]);
  const v = $('veil'); v.style.background = c.g === 'kami' ? '#fffaf0' : '#000'; v.animate([{ opacity: 0 }, { opacity: .78 }], { duration: 200, fill: 'forwards' }); b.append(el('div', '', (who ? who + 'が引いた' : 'あなたが引いた') + g.name), n); slam.append(b); Snd.play('don');
  for (let i = 1; i <= 14; i++) { n.textContent = Math.max(g.rate, Math.round(100 * (1 - i / 14) ** 2)) + '％'; if (i % 4 === 0) Snd.play('tap', { rate: 1 + i * .04 }); await wait(38); }
  n.textContent = g.rate + '％'; Snd.play('crown'); shake(12); buzz(80); n.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 240, easing: EASE }); burst('spark', 60, { pal: PAL[{ baku: 'irid', mu: 'silver', kami: 'pearl' }[c.g]], sp: 1100 });
  const t = el('span', 't', fresh('cr' + c.g, CROWNS[c.g])), m = el('span', '', `${Math.round(100 / g.rate)}枚に1枚${nth > 1 ? `　今日${nth}回目` : ''}`); b.append(m, t); hit(m, { from: 1.4 }); await wait(480); hit(t, { from: 3 }); shake(18); buzz([60, 40, 120]); if (c.g !== 'mu') burst('foil', 130, { pal: c.g === 'kami' ? PAL.pearl : PAL.irid, sp: 1500, spread: 5 });
  await wait(1250); v.getAnimations().forEach(a => a.cancel()); v.animate([{ opacity: .78 }, { opacity: 0 }], { duration: 250 }); if (c.g !== 'mu') burst('foil', 60, { pal: c.g === 'kami' ? PAL.pearl : PAL.irid, sp: 260, y: -20, w: innerWidth, dir: Math.PI / 2 }); clearAir(1.6); await fadeOut(b, 240);
}
// 運勢名をひと目で読ませる短い一撃（0.8秒ほど）
function shout(c, my) {
  const g = gradeOf(c), b = slamBox((g.tier === 1 ? 'chu ' : g.tier ? c.g + ' ' : 'nn ') + 'shout', g.name); if (!g.tier) b.style.setProperty('--col', TINT_G[c.g]);
  [...b.children].forEach((s, i) => { s.style.animationDelay = ''; setTimeout(() => hit(s, { from: g.tier ? 2.6 : 1.9, ms: 170, rot: c.g === 'kyo' ? -8 : 0 }), i * 90); });
  const v = $('veil'); v.style.background = '#000'; v.animate([{ opacity: .72 }, { opacity: .72, offset: .72 }, { opacity: 0 }], { duration: 860 });
  return wait(640).then(() => fadeOut(b, 200));
}
// 結果の文字にかぶる紙吹雪を早めに消す
const clearAir = (s = .7) => { for (const p of ps) p.L = Math.min(p.L, p.l + s * (.5 + R() * .5)); };
async function reveal(c, my, short, read) {
  const g = gradeOf(c), t = g.tier;
  if (t >= 2) {
    $('skip').hidden = false; await CINE[c.g](short); $('skip').hidden = true; cleanup(); if (run?.skip) { const [m, x] = AFTER[c.g]; fxMode(m, x); B.x = x; ps = ps.slice(0, 60); run = null; newRun(); }
    setFace(c); K.rot = K.trot = 180; $('play').classList.toggle('ur', c.g === 'kami'); $('p1').classList.toggle('ur-page', c.g === 'kami');
    if (c.g === 'mu') { showCard({ opacity: 0, transform: 'scale(.96)' }, 1500, 'ease-out'); await wait(900); }
    else { showCard({ opacity: 0, transform: 'scale(3.2) rotate(6deg)' }, 340, 'cubic-bezier(.6,0,.9,.6)'); await wait(330); K.beat = -1.2; shake(16); B.h = 1.5; Snd.play('land'); burst('spark', 50, { pal: PAL[{ dai: 'gold', daikyo: 'red', baku: 'irid', kami: 'pearl' }[c.g]], sp: 1100 }); buzz(60); clearAir(.9); await wait(250); }
  } else {
    setFace(c); K.beat = .8; B.h = .8; Snd.play(t ? 'chu' : c.g === 'kyo' ? 'kyo' : 'n');
    if (t) { flash(css(TINT[1]), 400, .5); wave(); burst('spark', 60, { pal: PAL.silver, sp: 1000 }); burst('foil', 34, { pal: PAL.silver, sp: 900 }); shake(7); buzz(40); }
    else if (c.g === 'kyo') { slot.animate([{ transform: 'none' }, { transform: 'rotate(4deg) translateY(6px)' }, { transform: 'none' }], { duration: 900, delay: 300 }); } else burst('spark', 22, { pal: PAL.plain, sp: 600 });
    B.tc = t ? TINT[1] : hex(g.c[0]); B.tca = .9; B.te = .4; clearAir(.8); await (read ? wait(420) : shout(c, my)); // めくって読めた後は、もう一度見せない
  }
}

/* ---------- 結果 ---------- */
const TINT_G = { sue: '#a5dd78', sho: '#c5aeff', kichi: '#6cb4ff', kyo: '#b4b9c6', chu: '#5c8cff', dai: '#ffc53d', daikyo: '#ff3347', baku: '#ff62c0', mu: '#d9d9e6', kami: '#c98412' };
let last = null;
function fortune(c) {
  const m = gradeOf(c).mood, used = {};
  return Object.keys(FORTUNES).map(k => {
    if (m === 'void') return [k, 0, pick(VOID_LINES)];
    if (m === 'god') return [k, 5, pick(GOD_LINES[k])];
    // たまに調子の違う項目をまぜる
    const mm = R() < .22 ? pick(['good', 'mid', 'bad']) : m;
    return [k, { good: 4 + (R() < .4), mid: 2 + (R() < .55), bad: 1 + (R() < .3) }[mm], pick(FORTUNES[k][mm])];
  });
}
const ALL_TOPICS = Object.entries(TOPICS).flatMap(([k, v]) => v.map(t => [k, t]));
function nextTopic() {
  S.deck = S.deck.filter(i => ALL_TOPICS[i]);
  if (!S.deck.length) { S.deck = ALL_TOPICS.map((_, i) => i); for (let i = S.deck.length - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [S.deck[i], S.deck[j]] = [S.deck[j], S.deck[i]]; } }
  const [k, t] = ALL_TOPICS[S.deck.pop()]; save(); $('topicCat').textContent = k; say($('topicText'), t); $('topicText').textContent = $('topicText').textContent.replace(/([。？])\u200b?(?=.)/g, '$1\n'); // 話題は一文ずつ行を変える
  if (last) last.topic = t;
}
// 話題はその場の全員に回せる
let speaker = '', asked = [];
const others = () => { const rest = S.players.filter(n => !asked.includes(n)); return rest.length ? rest : S.players.filter(n => n !== speaker); };
function showSpeaker() { $('topicWho').textContent = (speaker || '引いた人') + 'が話す番'; $('passTopic').textContent = S.players.length > 1 ? 'ほかの人にも振る' : '全員に振る'; }
$('passTopic').onclick = () => {
  if (S.players.length > 1) { const o = others(); if (o.length === S.players.length - 1 && asked.length >= S.players.length) asked = []; speaker = pick(o); asked.push(speaker); showSpeaker(); } else $('topicWho').textContent = '全員が話す番';
  Snd.play('n', { vol: .7 }); $('topicWho').animate([{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: RM ? 1 : 260, easing: EASE });
};
function thumb(c) { let cv = thumbs.get(c.id); if (!cv) { cv = el('canvas'); cv.width = 220; cv.height = 308; thumbs.set(c.id, cv); queue.push([cv, c]); } return cv; }
function settle(p, replay) {
  const { c } = p, g = gradeOf(c), who = current(), isNew = !S.owned[c.id];
  document.documentElement.style.setProperty('--tint', TINT_G[c.g]);
  if (replay) { $('who').textContent = ''; $('stageHint').textContent = ''; $('copy').hidden = $('hop').hidden = true; $('next').textContent = '図鑑にもどる'; $('bar').hidden = false; last = { replay: true }; return; }
  S.owned[c.id] = (S.owned[c.id] || 0) + 1; S.pity = g.tier >= 3 ? 0 : S.pity + 1; S.gap = c.g === 'kami' ? 0 : S.gap + 1; const cut = g.tier ? 0 : S.chain; S.chain = g.tier ? S.chain + 1 : 0; S.cut = cut > 1 ? cut : 0; S.log.push({ t: Date.now(), who, id: c.id }); if (S.log.length > 500) S.log = S.log.slice(-500);
  if (S.players.length) S.turn = (S.turn + 1) % S.players.length;
  const f = fortune(c), item = c.g === 'mu' ? 'なし' : c.g === 'kami' ? 'いま手に持っているもの全部' : pick(LUCKY); last = { c, who, f, item };
  $('who').textContent = (who ? who + 'の運勢' : 'あなたの運勢') + (isNew ? '　図鑑に初登録' : `　${S.owned[c.id]}枚目`);
  $('fortune').replaceChildren(...f.map(([k, n, t]) => { const d = el('div'), m = el('span', 'm'); m.setAttribute('role', 'img'); m.setAttribute('aria-label', `5段階で${n}`); for (let i = 0; i < 5; i++) m.append(el('i', i < n ? 'on' : '')); d.append(el('dt', '', k), m, say(el('dd'), t)); return d; }));
  say($('lucky').querySelector('b'), item);
  speaker = who; asked = who ? [who] : []; showSpeaker(); nextTopic(); save();
  $('stageHint').textContent = '上にスワイプでも進みます'; $('copy').textContent = '結果をコピー'; pageNo = -1; onPage(); $('bar').hidden = false; $('play').classList.remove('lock');
  if (S.chain > 1) { const k = el('div', '', S.chain + '連鎖'); k.id = 'chain'; slot.append(k); k.animate([{ opacity: 0, transform: 'scale(3) rotate(-20deg)' }, { opacity: 1, transform: 'rotate(-8deg)' }], { duration: RM ? 1 : 240, easing: 'cubic-bezier(.5,0,.9,.5)' }); Snd.play('up' + Math.min(3, S.chain - 1), { rate: 1 + Math.min(S.chain, 8) * .05, vol: .7 }); buzz(30); }
  refresh();
}
let pageNo = 0, movedAt = 0;
function onPage() {
  if (!last || last.replay) return; const n = clamp(Math.round($('play').scrollTop / ($('play').clientHeight || 1)), 0, 2); if (n === pageNo) return; pageNo = n; movedAt = performance.now();
  $('next').textContent = n === 0 ? '占いを見る' : n === 1 ? '話題を見る' : S.players.length > 1 ? `次は${current()}の番` : 'もう一回引く';
  $('copy').hidden = n < 2; $('hop').hidden = n > 1; $('hop').textContent = S.players.length > 1 ? 'とばして次の人' : 'とばして次へ';
}
$('play').addEventListener('scroll', () => { onPage();  const deep = $('play').scrollTop > innerHeight * .4; if (!$('play').classList.contains('ur')) { $('bg').style.opacity = deep ? .4 : 1; } }, { passive: true });
$('reTopic').onclick = () => { const t = $('topic'); Snd.play('pick'); t.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(-115%) rotate(-14deg)', opacity: 1 }], { duration: RM ? 1 : 200, easing: 'ease-in' }).finished.then(() => { nextTopic(); Snd.play('land', { vol: .5 }); t.animate([{ transform: 'translateY(50px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: EASE }); }); };
$('copy').onclick = async () => {
  if (!last?.c) return; const g = gradeOf(last.c);
  const txt = [`【${g.name}】${last.c.title}`, `${last.who ? last.who + 'が引いた　' : ''}${TIERS[g.tier]}（排出率${g.rate}％）`, last.c.text, '', ...last.f.map(([k, n, t]) => `${k} ${'●'.repeat(n)}${'○'.repeat(5 - n)} ${t}`), `ラッキーアイテム：${last.item}`, '', `話題：${last.topic}`].join('\n');
  try { await navigator.clipboard.writeText(txt); } catch { const a = el('textarea'); a.value = txt; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); if (!ok) { $('copy').textContent = 'コピーできません'; return; } }
  $('copy').textContent = 'コピーしました'; Snd.play('tap'); setTimeout(() => $('copy').textContent = '結果をコピー', 1800);
};
$('hop').onclick = () => goHome();
$('next').onclick = () => {
  if (last && !last.replay && pageNo < 2) { $('play').scrollTo({ top: (pageNo + 1) * $('play').clientHeight, behavior: RM ? 'auto' : 'smooth' }); Snd.play('pick'); return; }
  if (!last?.replay && performance.now() - movedAt < 350) return; // 連打で話題を飛ばさない
  const back = last?.replay; goHome(); if (back) sheet('album'); };
function goHome() {
  run = null; K.on = false;  hooks.clear(); $('falls')?.remove(); $('cracks')?.remove(); $('chain')?.remove(); $('play').hidden = true; $('bar').hidden = true; $('play').className = 'lock'; $('p1').classList.remove('ur-page'); $('bg').style.opacity = 1; cleanup();
  $('home').hidden = false; B.tx = 0; B.tca = 0; B.te = .35; B.tcy = .05; Snd.play('pick'); refresh(); layout(); packs.scrollLeft = sel * PW;
}

/* ---------- ホームとシート ---------- */
function refresh() {
  const b = bestToday(), c = b && cardOf(b), box = $('best');
  if (b) { const k = el('b', '', gradeOf(c).name); k.style.color = TINT_G[c.g] === '#c98412' ? '#ffd98a' : TINT_G[c.g]; box.replaceChildren(el('span', '', '今日の最高'), k, el('span', '', b.who ? `${b.who}が引いた` : TIERS[gradeOf(c).tier])); } else box.replaceChildren(el('span', '', '今日はまだ、だれも引いていない'));
  const n = current(); $('turn').replaceChildren(document.createTextNode(n ? n + 'の番' : 'あなたの番'), el('small', '', S.players.length ? 'メンバー' : '友達の名前を入れる'));
  $('nOwned').textContent = `${Object.keys(S.owned).length}/${CARDS.length}`; const left = PITY - S.pity, cells = el('div', 'cells'), line = el('div'); for (let i = 0; i < PITY; i++) cells.append(el('i', i <= S.pity ? 'on' : ''));
  if (left <= 1) line.append('次の1枚は、かならずSSR以上'); else line.append('あと', el('b', '', left), '枚で、SSR以上確定　神引き率', el('b', '', +rates().kami.toFixed(1)), '％');
  $('pity').replaceChildren(line, cells); $('pity').className = left < 4 ? 'hot' : ''; $('pity').style.setProperty('--heat', left <= 1 ? '#ff6cc4' : left < 4 ? '#ffc23d' : left < 6 ? '#ff4d57' : '#8fb4ff'); heckle();
  $('sound').textContent = S.sound ? '音あり' : '音なし'; $('sound').setAttribute('aria-pressed', S.sound);
}
// 前の人の結果を受けて、次の人をあおる
function heckle() {
  const L = today(), l = L.at(-1), n = current(), you = n || 'つぎの人'; let o = ['最初の一枚。ここで決まる気がする'];
  if (l) { const g = cardOf(l).g, w = l.who || '前の人', me = l.who && l.who === n;
    o = { kami: [`${w}が神引き。このあとに引く勇気`, `${w}が全部持っていった。残りをどうぞ`], baku: [`${w}が爆吉。越えるなら神引きだけ`, `まだ${w}の煙が残っている`], mu: [`${w}が虚無へ。戻ってこい`, `${w}の分まで引け`], daikyo: [`${w}が大凶。${you}、仇を取れ`, `${w}が厄を引き受けた。今が安全`], dai: [`${w}が大吉。${you}は、それ以上を`, `${w}の大吉のあと。気まずい番`], chu: [`${w}が中吉。手堅い。越えられる`] }[g] || [`${w}は${GRADES[g].name}。越えるのは簡単`, `${w}が温めておいた。${you}、出番`, `${w}の${GRADES[g].name}で、場が静か`];
    if (me) o = ['もう一枚。さっきのは練習', `${GRADES[g].name}で終わるつもりか`];
    if (S.cut) o = [`${S.cut}連鎖、${w}が止めた`]; if (S.chain > 1) o = [`${S.chain}連鎖中。止めるなよ`, `${S.chain}連鎖中。${you}、つなげ`]; }
  if (PITY - S.pity <= 1) o = [`${you}、おめでとう。先に言っておく`]; else if (PITY - S.pity <= 3) o = ['パックが熱くなってきた', 'そろそろ、来る'];
  $('heckle').textContent = fresh('hk' + o[0], o);
}
$('sound').onclick = () => { S.sound = !S.sound; save(); Snd.set(); refresh(); Snd.play('tap'); };
$('choose').onclick = openTear;
$('best').onclick = () => sheet('log'); $('turn').onclick = () => sheet('players');
document.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => sheet(b.dataset.sheet));
const sheets = { players: listPlayers, album: listAlbum, log: listLog, rates: listRates };
function sheet(id) { sheets[id]?.(); $(id).showModal(); $(id).scrollTop = 0; Snd.play('pick'); }
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top) d.close(); } }));

function listPlayers() {
  $('plist').replaceChildren(...S.players.map((n, i) => { const li = el('li', i === S.turn % S.players.length ? 'on' : ''), a = el('button', '', n), x = el('button', '', '外す');
    a.onclick = () => { S.turn = i; save(); refresh(); listPlayers(); Snd.play('tap'); }; x.onclick = () => { S.players.splice(i, 1); if (i < S.turn) S.turn--; S.turn = S.players.length ? S.turn % S.players.length : 0; save(); refresh(); listPlayers(); }; li.append(a, x); return li; }));
}
$('padd').onsubmit = e => { e.preventDefault(); const v = $('pname').value.trim(); if (!v || S.players.length >= 12) return; if (!S.players.includes(v)) S.players.push(v); $('pname').value = ''; draft(); save(); refresh(); listPlayers(); Snd.play('tap'); };
const draft = () => { try { sessionStorage.setItem(KEY + '.name', $('pname').value); } catch {} };
$('pname').addEventListener('input', draft); try { $('pname').value = sessionStorage.getItem(KEY + '.name') || ''; } catch {}

const thumbs = new Map(); let queue = [];
function listAlbum() {
  const n = Object.keys(S.owned).length; $('albumNote').textContent = n === CARDS.length ? '全部そろいました。おめでとうございます。' : `${CARDS.length}枚中 ${n}枚。引いたカードはタップで大きく見られます。`;
  $('grid').replaceChildren(...ALBUM.map(c => { const g = gradeOf(c), own = S.owned[c.id], b = el('button');
    if (own) { const cv = thumb(c), s = el('span', '', g.name); s.append(el('em', '', own > 1 ? own + '枚' : '')); b.append(cv, s); b.setAttribute('aria-label', `${g.name} ${c.title}`); b.onclick = () => view(c); }
    else { const u = el('div', 'un', TIERS[g.tier]); u.append(el('small', '', 'No.' + String(c.no).padStart(2, '0'))); b.append(u, el('span', '', '？')); b.disabled = true; if (g.tier >= 3) u.style.boxShadow = `inset 0 0 0 1.5px ${g.tier > 3 ? '#ffd98a' : '#ff62c0'}`; }
    return b; }));
}
function view(c) { $('vslot').append(card); layout(); setFace(c); K.on = true;  K.rot = 150; K.trot = 180; K.jit = 0; $('vnote').textContent = `${TIERS[gradeOf(c).tier]}　排出率${gradeOf(c).rate}％　これまでに${S.owned[c.id]}枚${[...new Set(S.log.filter(l => l.id === c.id && l.who).map(l => l.who))].slice(-4).map((n, i) => (i ? '、' : '　引いた人 ') + n).join('')}`; $('replay').hidden = gradeOf(c).tier < 2; $('replay').onclick = () => replay(c); $('viewer').showModal(); Snd.play('swish'); setFace(c); }
$('viewer').addEventListener('close', () => { K.on = $('home').hidden; });
async function replay(c) {
  $('viewer').close(); $('album').close(); $('home').hidden = true; const my = newRun(); const play = $('play'); play.hidden = false; play.className = 'lock'; play.scrollTop = 0; $('who').textContent = $('stageHint').textContent = ''; $('bar').hidden = true; slot.append(card); K.on = true; slot.style.visibility = 'hidden'; layout();
  await reveal(c, my); settle({ c }, true);
}
let sure = 0;
function listLog() {
  const L = today(), b = bestToday(), box = $('logBody'); box.textContent = ''; sure = 0;
  if (!b) box.append(el('p', 'note', 'まだだれも引いていません。最初の一枚をどうぞ。'));
  else {
    const c = cardOf(b), t = el('div', 'top'); t.append(el('small', '', '今日の最高レア'), el('b', '', gradeOf(c).name), el('span', '', `${b.who || '名無し'}「${c.title}」`)); box.append(t);
    // 一人一枚、いちばんレアな引きを並べる
    const best = {}; for (const l of L) { const k = l.who || '名無し'; if (!best[k] || rank(l) < rank(best[k])) best[k] = l; }
    const ppl = Object.entries(best).sort((a, b) => rank(a[1]) - rank(b[1]));
    if (ppl.length > 1) { const g = el('div', 'all'); for (const [n, l] of ppl) { const c = cardOf(l), f = el('figure'), src = thumb(c), cv = el('canvas'); cv.width = 220; cv.height = 308; const copy = (k = 0) => { if (queue.some(q => q[0] === src) && k < 200) return setTimeout(copy, 60, k + 1); cv.getContext('2d').drawImage(src, 0, 0); }; copy(); f.append(cv, el('b', '', gradeOf(c).name), el('span', '', n)); g.append(f); } box.append(el('h3', '', 'みんなの一番いい引き'), g, el('h3', '', '引いた順')); }
    for (const l of [...L].reverse()) { const c = cardOf(l), r = el('div', 'row'), n = el('b', '', gradeOf(c).name); n.style.color = c.g === 'kami' ? '#ffd98a' : TINT_G[c.g]; r.append(el('span', '', l.who || '名無し'), n, el('em', '', TIERS[gradeOf(c).tier])); box.append(r); }
    const x = el('button', 'sub', '今日のきろくを消す'); x.style.marginTop = '16px'; x.onclick = () => { if (!sure++) { x.textContent = '本当に消す（図鑑は残ります）'; return; } const d = day(Date.now()); S.log = S.log.filter(l => day(l.t) !== d); save(); refresh(); listLog(); }; box.append(x);
  }
  const p = el('p', 'note', 'きろくと図鑑は、このスマホのこのブラウザにだけ残ります。1台を回して遊ぶと、全員ぶんがここに並びます。'); p.style.marginTop = '14px'; box.append(p);
}
function listRates() {
  const box = $('rateBody'), r = rates(), top = Math.max(...Object.values(r)); box.textContent = '';
  const row = (name, v, col, cls = '') => { const e = el('div', 'row ' + cls), n = el('b', '', name), b = el('div', 'bar'), i = el('i'); if (name.length > 2) n.style.fontSize = '20px'; i.style.width = v[0] + '%'; i.style.background = col; b.append(i); e.append(n, b, el('em', '', v[1])); box.append(e); };
  for (const [k, g] of Object.entries(GRADES).sort((a, b) => b[1].tier - a[1].tier || a[1].rate - b[1].rate)) row(g.name, [r[k] / top * 100, r[k].toFixed(1) + '%'], k === 'kami' ? '#ffd98a' : TINT_G[k]);
  const p = t => box.append(el('p', 'note', t));
  p(`次の1枚の排出率です。神引きは基本${KAMI}％で、出ないまま1枚引くごとに${RISE}ポイント上がり、出ると${KAMI}％に戻ります。上がった分、ほかの運勢が少しずつ下がります。`);
  p(`${PITY - 1}枚続けてSSR以上（爆吉、虚無、神引き）が出なければ、${PITY}枚目はかならずSSR以上です。`);
  box.append(el('h3', '', '光の色と期待度')); HOPE_N.forEach((n, i) => row(n, [ODDS[i], ODDS[i] + '%'], i === 4 ? `linear-gradient(90deg,${IRID})` : css(HOPE[i]), 'light'));
  p('最後にその色が残ったとき、SSR以上が出る割合です。基本の排出率から計算しています。赤や金でも外れることがあり、青から大当たりが出ることもあります。');
  p('結果はパックを開けはじめた時点で決まっています。演出や、画面にさわること、パックの柄で結果は変わりません。');
  p('同じ運勢の中では、今日まだ出ていないカードから先に出ます。「連鎖」は、中吉・大吉・大凶・SSR以上が続いた枚数です。');
}

/* ---------- 大きさと毎フレーム ---------- */
function layout() {
  const W = innerWidth, H = innerHeight; fx.width = W * DPR; fx.height = H * DPR;
  CW = Math.floor(Math.min(W - 44, (H - 188) / 1.4, 400)); document.documentElement.style.setProperty('--cw', CW + 'px');
  if (!$('home').hidden) { const n = Math.floor(Math.min(W * .62, (packs.clientHeight - 34) / 1.5, 320)); if (n > 60 && n !== PW) { PW = n; document.documentElement.style.setProperty('--pw', PW + 'px'); buildPacks(); } }
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { layout(); if (Z && !Z.done) { $('tear').hidden = true; $('home').hidden = false; Z = null; layout(); } }, 120); });
let prev = T0, frame = 0, slow = 0, live = true;
function tick(now) {
  requestAnimationFrame(tick); const raw = (now - prev) / 1000, dt = Math.min(raw, .05); prev = now; T += dt; frame++;
  // 重い端末では解像度を下げる
  slow = lerp(slow, raw > .026 && raw < .5 ? 1 : 0, .03); if (slow > .6) { slow = 0; if (B.q > .5) B.q *= .75; else if (B.cq > .6) B.cq *= .8; else live = false; }
  const dlg = document.querySelector('dialog[open]');
  if (!dlg || frame % 3 === 0) drawBG(dlg ? dt * 3 : dt);
  if (queue.length && dlg) { const [cv, c] = queue.shift(); if (cardG && !K.on) { cardG.render(cardLook(c), 220, 308, 4, [.25, -.15]); cv.getContext('2d').drawImage(cardG.canvas, 0, 0); } else queue.unshift([cv, c]); }
  if (!$('home').hidden && !dlg && live && frame % 2 === 0 && packCv[sel]) { const [a, b] = nap(T); paintPack(packCv[sel], sel, [a + B.px * B.pz, b]); }
  hooks.forEach(f => f(dt));
  if (Z) drawTear(dt);
  drawCard(dt); drawFX(dt);
  // 確定が近いほど、ホームとパックが熱くなる
  if (!$('home').hidden && !dlg) { const h = clamp((S.pity - PITY + 5) / 4, 0, 1); B.te = .35 + h * .65; const c = packCv[sel]; if (c) { const j = RM ? 0 : h * h * 3.2 * Math.max(0, Math.sin(T * 2.2)); c.style.transform = j ? `translate(${(R() - .5) * j * 2}px,${(R() - .5) * j * 2}px)` : ''; } $('choose').classList.toggle('rain', h >= 1); if (h >= 1 && T - hot > 1.5) { hot = T; B.h = 1; Snd.play('heart', { vol: .6 }); } }
}
let hot = 0;
function backFace() { const c = $('backCv'); c.width = 600; c.height = 840; const x = c.getContext('2d'); if (cardG) { cardG.render(BACK_LOOK, 600, 840, 4, [.1, .1]); x.drawImage(cardG.canvas, 0, 0); } else { x.fillStyle = '#111'; x.fillRect(0, 0, 600, 840); } x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '64px "WDXL Lubrifont JP N",sans-serif'; x.fillText('神引き', 300, 770); }
refresh(); layout(); backFace(); requestAnimationFrame(tick);
document.fonts?.load('40px "WDXL Lubrifont JP N"', '神引きおみくじ一枚入り').then(() => { buildPacks(); backFace(); });
if (window.__rig) window.__setFace = setFace, window.__app = { pull: () => [pull.story, '色' + pull.hope, pull.fake ? '復活' : '', pull.heal ? 'ひび' : ''].join(' '), K, B, V, rates, ODDS, settle, get S() { return S; }, get Z() { return Z; }, ritual, draw }; // 動作確認用
}
