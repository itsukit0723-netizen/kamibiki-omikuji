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
let S = { players: [], turn: 0, owned: {}, log: [], pity: 0, sound: true, deck: [] };
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const day = t => { const d = new Date(t); return d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate(); };
const today = () => S.log.filter(l => day(l.t) === day(Date.now()) && CARDS[l.id - 1]);
const cardOf = l => CARDS[l.id - 1], gradeOf = c => GRADES[c.g];
const bestToday = () => today().reduce((b, l) => !b || gradeOf(cardOf(l)).rate < gradeOf(cardOf(b)).rate ? l : b, null);
const current = () => S.players[S.turn % (S.players.length || 1)] || '';

/* ---------- 音：収録した楽器の音源を鳴らす ---------- */
const Snd = (() => {
  const names = ['rip', 'open', 'pick', 'tap', 'swish', 'land', 'heart', 'up1', 'up2', 'up3', 'n', 'kyo', 'chu', 'dai', 'daikyo', 'baku', 'mu', 'kami'];
  const raw = {}, buf = {}; let ac, out;
  for (const n of names) raw[n] = fetch(`se/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  const unlock = () => {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { ac = new AC(); } catch { return; }
      out = ac.createGain(); out.gain.value = S.sound ? .9 : 0; out.connect(ac.destination);
      for (const n of names) raw[n].then(b => b && ac.decodeAudioData(b, d => buf[n] = d, () => {}));
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  };
  addEventListener('pointerup', unlock); addEventListener('click', unlock); addEventListener('keydown', unlock);
  return {
    play(n, { vol = 1, rate = 1, from = 0, dur } = {}) {
      if (!ac || !buf[n] || !S.sound) return null;
      const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime;
      s.buffer = buf[n]; s.playbackRate.value = rate; s.connect(g).connect(out);
      if (dur) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.setValueAtTime(vol, t + dur * .6); g.gain.linearRampToValueAtTime(0, t + dur); s.start(t, from, dur + .02); }
      else { g.gain.value = vol; s.start(t, from); }
      return { fade(sec = .25) { const n = ac.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + sec); s.stop(n + sec + .05); } };
    },
    set() { if (out) out.gain.value = S.sound ? .9 : 0; },
  };
})();
// 文節の切れ目でだけ改行する
const BR = new Map((typeof BREAKS === 'undefined' ? [] : BREAKS).map(b => [b.replaceAll('|', ''), b.replace(/([」）？])(?=[^|」）、。？])/g, '$1\u2060').split('|').join('\u200b')]));
const say = (e, t) => { e.textContent = BR.get(t) ?? t; e.classList.toggle('br', BR.has(t)); return e; };
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };

/* ---------- 背景 ---------- */
const TINT = [[.80, .80, 1], [.22, .50, 1], [1, .70, .18], [1, .36, .78], [1, .9, .6]], RED = [1, .06, .13];
const css = c => `rgb(${c.map(v => Math.round(v * 255))})`;
const bgG = makeGL($('bg'), BG_FS, ['R', 'T', 'E', 'H', 'CA', 'W', 'X', 'F', 'CY', 'P', 'C', 'M']);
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
  g.uniform1f(u.X, B.x); g.uniform1f(u.F, T - B.f0); g.uniform1f(u.CY, B.cy); g.uniform1i(u.M, B.m); g.uniform3f(u.P, B.px, B.py, B.pz); g.uniform3fv(u.C, B.c);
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
  for (let i = 0; i < n && ps.length < 420; i++) {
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
      fc.beginPath(); fc.moveTo(p.x, p.y); fc.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); fc.stroke();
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
const flash = (col = '#fff', ms = 420, o = .9) => { const v = $('veil'); v.style.background = col; v.animate([{ opacity: RM ? o * .3 : o }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); };

/* ---------- 飛ばせる待ち時間 ---------- */
let run = null;
const wait = ms => new Promise(r => { const my = run; if (my?.skip) return r(); const t = setTimeout(done, ms); function done() { clearTimeout(t); my?.w.delete(done); r(); } my?.w.add(done); });
const newRun = () => run = { skip: false, w: new Set(), snd: null };
$('skip').onclick = () => { if (!run) return; run.skip = true; run.snd?.fade(.15); [...run.w].forEach(f => f()); };

/* ---------- カード ---------- */
const cardG = makeCardGL($('cardCv')), card = $('card'), inner = card.querySelector('.inner');
const K = { on: false, look: null, rot: 0, trot: 0, tx: 0, ty: 0, gx: 0, gy: 0, hold: false, phase: '', beat: 0, jit: 0 };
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
  K.rot = lerp(K.rot, K.trot, 1 - Math.exp(-dt * (K.drag ? 30 : 11))); K.beat *= Math.exp(-dt * 7);
  const j = K.jit; const jx = (R() - .5) * j, jy = (R() - .5) * j;
  inner.style.transform = `translate3d(${jx}px,${jy}px,0) scale(${1 + K.beat * .07}) rotateX(${-K.ty * 11}deg) rotateY(${K.rot + K.tx * 15}deg)`;
  $('face').style.setProperty('--ty', K.ty + K.tx * .6);
  if (cardG && K.look && Math.cos((K.rot + K.tx * 15) * Math.PI / 180) < .1) cardG.render(K.look, CW * DPR * B.cq | 0, CW * 1.4 * DPR * B.cq | 0, T + 5, [K.tx, K.ty]);
}
B.cq = 1;
let flipDone = null, sx = 0, moved = 0;
card.addEventListener('pointerdown', e => { sx = e.clientX; moved = 0; K.hold = true; try { if (K.phase === 'flip') card.setPointerCapture(e.pointerId); } catch {} point(e); });
card.addEventListener('pointermove', e => {
  if (!K.hold && e.pointerType !== 'mouse') return;
  if (K.phase === 'flip') {
    if (!K.hold) return; const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx)); K.drag = true; K.trot = clamp(dx / CW * 150, -88, 88); B.te = .5 + Math.abs(K.trot) / 88;
    if (Math.abs(K.trot) > 74) flip(Math.sign(K.trot));
  } else { K.hold = true; point(e); }
});
const point = e => { if (K.phase === 'flip') { K.gx = K.gy = 0; return; } const r = card.getBoundingClientRect(); K.gx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1) * 1.15; K.gy = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1) * -1.15; };
const letGo = () => { if (K.phase === 'flip' && K.hold) { K.drag = false; if (moved < 8) flip(1); else K.trot = 0; } K.hold = false; };
for (const n of ['pointerup', 'pointercancel', 'pointerleave']) card.addEventListener(n, n === 'pointerup' ? letGo : () => { if (K.phase === 'flip' && n === 'pointerleave') return; if (K.phase === 'flip') { K.trot = 0; K.drag = false; } K.hold = false; });
card.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && K.phase === 'flip') { e.preventDefault(); flip(1); } });
function flip(s) { if (K.phase !== 'flip') return; K.phase = ''; K.drag = false; K.hold = false; flipDone?.(s); }

/* ---------- パック ---------- */
const packs = $('packs'), N_PACK = 5; let sel = 2, packCv = [];
function paintPack(cv, i, tilt) {
  const w = cv.width, h = cv.height, c = cv.getContext('2d');
  c.globalCompositeOperation = 'source-over';
  if (cardG && !cardG.lost) { cardG.render(packLook(i), w, h, T + i * 3, tilt); c.drawImage(cardG.canvas, 0, 0); } else { const g = c.createLinearGradient(0, 0, w, h); IRID.forEach((x, j) => g.addColorStop(j / 3, x)); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.font = `${w * .31}px "WDXL Lubrifont JP N",sans-serif`; c.lineWidth = w * .035; c.strokeStyle = '#fff'; c.fillStyle = '#05000f';
  c.strokeText('神引き', w / 2, h * .735); c.fillText('神引き', w / 2, h * .735);
  c.font = `${w * .083}px "WDXL Lubrifont JP N",sans-serif`; c.lineWidth = w * .02; c.strokeText('おみくじ一枚入り', w / 2, h * .872); c.fillText('おみくじ一枚入り', w / 2, h * .872);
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
function draw() {
  const force = window.__rig; // 動作確認用。ふだんは未定義
  let keys = Object.keys(GRADES); if (S.pity >= PITY - 1) keys = keys.filter(k => GRADES[k].tier >= 3);
  let r = R() * keys.reduce((a, k) => a + GRADES[k].rate, 0), g = keys[keys.length - 1];
  for (const k of keys) if ((r -= GRADES[k].rate) < 0) { g = k; break; }
  if (force?.g) g = force.g;
  // 今日いちばん出ていないカードの中から選ぶ（運勢の確率には影響しない）
  const seen = {}; for (const l of today()) seen[l.id] = (seen[l.id] || 0) + 1;
  const pool = CARDS.filter(c => c.g === g), low = Math.min(...pool.map(c => seen[c.id] || 0));
  const c = force?.id ? CARDS[force.id - 1] : pick(pool.filter(c => (seen[c.id] || 0) === low)), t = gradeOf(c).tier;
  // 演出の筋書き：どの光から始まり、どこで化けるか
  const start = t === 0 ? 0 : t === 1 ? (R() < .5 ? 0 : 1) : t === 2 ? pick([0, 1, 1, 2]) : t === 3 ? pick([0, 1, 2, 3]) : pick([0, 1]);
  const FAKE = { kami: [.7, ['sue', 'kyo']], baku: [.45, ['kichi', 'sho']], mu: [.35, ['dai']], daikyo: [.45, ['dai']], dai: [.3, ['sho']] }[c.g];
  let fake = null; if (FAKE && (force?.fake ?? R() < FAKE[0])) fake = pick(CARDS.filter(x => x.g === pick(FAKE[1])));
  if (FAKE && force?.fake && !fake) fake = CARDS.find(x => x.g === FAKE[1][0]);
  const top = fake ? Math.min(gradeOf(fake).tier + (R() < .5 ? 1 : 0), 3) : Math.min(t, 3);
  return { c, t, start: Math.min(start, top), top, fake, tease: t === 0 && R() < .25 };
}

/* ---------- 破る ---------- */
const tcv = $('tearCv'), tc = tcv.getContext('2d'); let Z = null, pull = null;
function openTear() {
  if ($('home').hidden) return;
  pull = draw(); const W = innerWidth, H = innerHeight, w = Math.min(W * .68, H * .60 / 1.5, 340), h = w * 1.5;
  const src = el('canvas'); src.width = w * DPR | 0; src.height = h * DPR | 0; paintPack(src, sel, [.15, .1]);
  const ty = h * .075, jag = Array.from({ length: 61 }, () => (R() - .5) * 5 * DPR);
  const cut = top => { const c = el('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.beginPath(); x.moveTo(0, top ? 0 : c.height); jag.forEach((j, i) => x.lineTo(i / 60 * c.width, ty * DPR + j)); x.lineTo(c.width, top ? 0 : c.height); x.closePath(); x.clip(); x.drawImage(src, 0, 0); return c; };
  Z = { w, h, x: (W - w) / 2, y: (H - h) / 2 + 12, ty, body: cut(false), strip: cut(true), p: 0, dir: 0, t: 0, done: 0, tug: pull.t >= 2 || R() < .1, beams: Array.from({ length: 11 }, () => [R(), R() - .5, .5 + R() * .5, R() * 9]) };
  tcv.width = W * DPR; tcv.height = H * DPR;
  $('home').hidden = true; $('tear').hidden = false; $('tearHint').hidden = false; $('autoTear').hidden = false;
  B.te = .15; B.tcy = .05; Snd.play('swish'); $('autoTear').focus({ preventScroll: true }); $('autoTear').blur();
}
function drawTear(dt) {
  if (!Z) return; const z = Z, c = tc, W = innerWidth, H = innerHeight; z.t += dt;
  c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, W, H);
  const enter = 1 - Math.pow(1 - clamp(z.t / .5, 0, 1), 3), out = z.done ? clamp((z.t - z.done) / .55, 0, 1) : 0;
  const jit = z.p > 0 && !z.done ? z.p * (1 + pull.start * 1.3 + (z.tug && z.p > .5 ? 3 : 0)) : 0;
  const X = z.x + (R() - .5) * jit, Y = z.y + (1 - enter) * 60 + (R() - .5) * jit + Math.sin(z.t * 1.6) * 3 * (1 - z.p) + out * out * H * .9;
  const col = TINT[pull.start], front = z.dir < 0 ? z.w * (1 - z.p) : z.w * z.p, a = z.dir < 0 ? front : 0, b = z.dir < 0 ? z.w : front;
  // 漏れる光
  if (z.p > .02) {
    c.globalCompositeOperation = 'lighter';
    const L = H * (.16 + .50 * z.p) * (1 + out);
    z.beams.forEach(([u, s, l, f], i) => {
      const x = X + lerp(a, b, u), y = Y - out * out * H * .9 + z.ty, len = L * l * (.8 + .2 * Math.sin(z.t * 7 + f)), sp = 14 + 34 * z.p * l, dx = (u - .5) * z.w * .7 + s * 90;
      const k = pull.start === 3 ? hex(IRID[i % 4]) : col, g = c.createLinearGradient(x, y, x + dx, y - len), s1 = `${k.map(v => v * 255 | 0)}`; g.addColorStop(0, `rgba(${s1},${.55 * z.p * (1 - out)})`); g.addColorStop(1, `rgba(${s1},0)`);
      c.fillStyle = g; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + dx - sp, y - len); c.lineTo(x + dx + sp, y - len); c.lineTo(x + 5, y); c.fill();
    });
    c.globalCompositeOperation = 'source-over';
  }
  c.globalAlpha = 1 - out * .6; c.shadowColor = '#000c'; c.shadowBlur = 30; c.shadowOffsetY = 16; c.drawImage(z.body, X, Y, z.w, z.h); c.shadowColor = 'transparent'; c.shadowBlur = c.shadowOffsetY = 0; c.globalAlpha = 1;
  if (z.p > .01) { // 切り口のふち
    c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(0, Y + z.ty - 16, 0, Y + z.ty + 34), s1 = col.map(v => v * 255 | 0); g.addColorStop(0, `rgba(${s1},0)`); g.addColorStop(.32, `rgba(255,255,255,${.95 * (1 - out)})`); g.addColorStop(.5, `rgba(${s1},.6)`); g.addColorStop(1, `rgba(${s1},0)`);
    c.fillStyle = g; c.fillRect(X + a, Y + z.ty - 16, b - a, 50); c.globalCompositeOperation = 'source-over';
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
function tearBy(d) {
  const z = Z; if (!z || z.done || z.t < .3) return;
  if (!z.dir) z.dir = d < 0 ? -1 : 1;
  const f = d * z.dir; if (f <= 0) return;
  z.p += f / z.w * (z.tug && z.p > .5 && z.p < .72 ? .42 : 1); $('tearHint').hidden = true; $('autoTear').hidden = true;
  B.tc = TINT[pull.start]; B.tca = clamp(z.p * 1.1, 0, .9); B.te = .2 + z.p * .7;
  if (T - lastRip > .07) { lastRip = T; Snd.play('rip', { from: R() * 1.0, dur: .16 + R() * .06, vol: clamp(f / 9, .35, 1), rate: .92 + R() * .2 }); buzz(8); if (z.p > .1) burst('spark', 2, { x: z.x + (z.dir > 0 ? z.w * z.p : z.w * (1 - z.p)), y: z.y + z.ty, sp: 260, pal: [css(TINT[pull.start]), '#fff'] }); }
  if (z.p >= .97) {
    z.p = 1; z.done = z.t; Snd.play('open'); buzz([20, 30, 40]); wave(); B.h = 1; flash(css(TINT[pull.start]), 500, .5);
    burst('spark', 50, { y: z.y + z.ty, w: z.w, sp: 900, dir: -Math.PI / 2, spread: 2.2, pal: pull.start === 3 ? PAL.irid : [css(TINT[pull.start]), '#fff'] });
    burst('foil', 16, { y: z.y + z.ty, w: z.w, sp: 600, spread: 2.4, pal: IRID });
    setTimeout(() => { $('tear').hidden = true; Z = null; ritual(pull); }, 430);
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
const cue = n => { const s = Snd.play(n); if (run) run.snd = s; return s; };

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
  async mu() {
    cue('mu'); ps = []; B.tx = 0; const veil = $('veil'); veil.style.background = '#000'; const v = veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' }); await wait(1000);
    whisper('何も起きません。', 1700); await wait(2000); fxMode(4, 1); B.x = 1; v.cancel(); veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1400 });
    await wait(300); whisper('虚無', 1850, 'mu'); await wait(1900);
  },
  async kami() {
    cue('kami'); const veil = $('veil'); veil.style.background = '#000'; veil.animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 0 }], { duration: 1800 }); B.tx = 0; B.x = 0; B.tca = 1; B.tc = [1, 1, 1]; B.te = 0;
    await wait(600); B.h = 1; wave(); buzz(40); B.te = .2; await wait(900); B.h = 1.8; wave(); buzz(60); B.te = .5; B.tc = TINT[4]; shake(6); await wait(900); B.h = 2.6; wave(); buzz(90); B.te = 1; shake(10);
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
const cleanup = () => { slam.textContent = ''; $('veil').getAnimations().forEach(a => a.cancel()); $('doors').style.display = 'none'; [...$('doors').children].forEach(e => e.getAnimations().forEach(a => a.cancel())); };
const AFTER = { dai: [1, .62], daikyo: [2, .75], baku: [3, .55], mu: [4, 1], kami: [5, 1] };

/* ---------- 引いてからめくるまで ---------- */
async function ritual(p) {
  const my = newRun(), play = $('play'), { c, t } = p; $('skip').hidden = true;
  play.hidden = false; play.className = 'lock'; play.scrollTop = 0; $('who').textContent = ''; $('stageHint').textContent = ''; $('bar').hidden = true;
  if (card.parentNode !== slot) slot.append(card);
  layout(); setFace(p.fake || c); K.on = true; K.phase = ''; K.rot = K.trot = 0; K.jit = 0; K.hold = K.drag = false;
  B.tc = TINT[p.start]; B.tca = .92; B.te = .45;
  Snd.play('swish'); showCard({ opacity: 0, transform: 'translateY(75vh) scale(.5) rotate(-9deg)' }, 620); await wait(760);
  // 鼓動と昇格
  const beat = async () => { Snd.play('heart'); K.beat = 1; B.h = 1; buzz(25); await wait(230); K.beat = .7; await wait(480); };
  for (let lv = p.start; lv < p.top; lv++) {
    await beat(); if (lv + 1 >= 2) { K.jit = 3; await beat(); K.jit = 7; await wait(260); K.jit = 0; }
    B.tc = TINT[lv + 1]; if (lv + 1 === 3) B.tca = .35; B.te = .6 + lv * .15; wave(); B.h = 1.4; K.beat = 1.8; Snd.play('up' + (lv + 1)); buzz([40, 30, 80]); shake(6 + lv * 6);
    document.documentElement.style.setProperty('--tint', css(TINT[lv + 1])); flash(css(TINT[lv + 1]), 420, .5); burst('spark', 40 + lv * 25, { pal: lv === 2 ? PAL.irid : [css(TINT[lv + 1]), '#fff'], sp: 900 });
    const u = slamBox('up', '昇格'); [...u.children].forEach(s => hit(s, { from: 2.2, ms: 180 })); await wait(620); await fadeOut(u, 200);
  }
  if (p.tease) { await beat(); K.jit = 4; await beat(); K.jit = 0; $('stageHint').textContent = '気のせいでした'; await wait(900); }
  // めくる
  $('stageHint').textContent = 'カードを横にはらって、めくる'; K.phase = 'flip'; card.focus({ preventScroll: true });
  const s = await new Promise(r => flipDone = r); $('stageHint').textContent = ''; Snd.play('swish');
  if (p.fake) {
    K.trot = 180 * s; await wait(330); Snd.play('land'); Snd.play(p.fake.g === 'dai' ? 'chu' : p.fake.g === 'kyo' ? 'kyo' : 'n', { vol: .8 }); burst('spark', 16); clearAir(); shout(p.fake); await wait(1500);
    // 化ける
    K.jit = 2; Snd.play('heart'); B.h = 1; await wait(500); K.jit = 6; Snd.play('heart', { rate: 1.1 }); B.h = 1.4; buzz(60); $('stageHint').textContent = '……ん？'; await wait(480); K.jit = 13; await wait(300); K.jit = 0; $('stageHint').textContent = '';
    flash('#fff', 350, .8); shake(16); Snd.play('open'); const r = slot.getBoundingClientRect(); burst('shard', 40, { y: r.top + r.height / 2, w: r.width * .8, sp: 800, pal: [...gradeOf(p.fake).c.slice(0, 3), '#fff'] }); slot.style.visibility = 'hidden'; await wait(260);
  } else if (t >= 2) {
    K.trot = 82 * s; slot.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 260, easing: 'ease-in' }); await wait(240); slot.style.visibility = 'hidden';
  } else { K.trot = 180 * s; await wait(300); }
  await reveal(c, my); settle(p);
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
async function reveal(c, my) {
  const g = gradeOf(c), t = g.tier;
  if (t >= 2) {
    $('skip').hidden = false; await CINE[c.g](); $('skip').hidden = true; cleanup(); if (my.skip) { const [m, x] = AFTER[c.g]; fxMode(m, x); B.x = x; ps = ps.slice(0, 60); run = null; newRun(); }
    setFace(c); K.rot = K.trot = 180; $('play').classList.toggle('ur', c.g === 'kami'); $('p1').classList.toggle('ur-page', c.g === 'kami');
    if (c.g === 'mu') { showCard({ opacity: 0, transform: 'scale(.96)' }, 1500, 'ease-out'); await wait(900); }
    else { showCard({ opacity: 0, transform: 'scale(3.2) rotate(6deg)' }, 340, 'cubic-bezier(.6,0,.9,.6)'); await wait(330); K.beat = -1.2; shake(16); B.h = 1.5; Snd.play('land'); burst('spark', 50, { pal: PAL[{ dai: 'gold', daikyo: 'red', baku: 'irid', kami: 'pearl' }[c.g]], sp: 1100 }); buzz(60); clearAir(.9); await wait(250); }
  } else {
    setFace(c); K.beat = .8; B.h = .8; Snd.play(t ? 'chu' : c.g === 'kyo' ? 'kyo' : 'n');
    if (t) { flash(css(TINT[1]), 400, .5); wave(); burst('spark', 60, { pal: PAL.silver, sp: 1000 }); burst('foil', 34, { pal: PAL.silver, sp: 900 }); shake(7); buzz(40); }
    else if (c.g === 'kyo') { slot.animate([{ transform: 'none' }, { transform: 'rotate(4deg) translateY(6px)' }, { transform: 'none' }], { duration: 900, delay: 300 }); } else burst('spark', 22, { pal: PAL.plain, sp: 600 });
    B.tc = t ? TINT[1] : hex(g.c[0]); B.tca = .9; B.te = .4; clearAir(.8); await shout(c, my);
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
  S.owned[c.id] = (S.owned[c.id] || 0) + 1; S.pity = g.tier >= 3 ? 0 : S.pity + 1; S.log.push({ t: Date.now(), who, id: c.id }); if (S.log.length > 500) S.log = S.log.slice(-500);
  if (S.players.length) S.turn = (S.turn + 1) % S.players.length;
  const f = fortune(c), item = c.g === 'mu' ? 'なし' : c.g === 'kami' ? 'いま手に持っているもの全部' : pick(LUCKY); last = { c, who, f, item };
  $('who').textContent = (who ? who + 'の運勢' : 'あなたの運勢') + (isNew ? '　図鑑に初登録' : `　${S.owned[c.id]}枚目`);
  $('fortune').replaceChildren(...f.map(([k, n, t]) => { const d = el('div'), m = el('span', 'm'); m.setAttribute('role', 'img'); m.setAttribute('aria-label', `5段階で${n}`); for (let i = 0; i < 5; i++) m.append(el('i', i < n ? 'on' : '')); d.append(el('dt', '', k), m, say(el('dd'), t)); return d; }));
  say($('lucky').querySelector('b'), item);
  speaker = who; asked = who ? [who] : []; showSpeaker(); nextTopic(); save();
  $('stageHint').textContent = '上にスワイプでも進みます'; $('copy').textContent = '結果をコピー'; pageNo = -1; onPage(); $('bar').hidden = false; $('play').classList.remove('lock');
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
  run = null; K.on = false; K.phase = ''; $('play').hidden = true; $('bar').hidden = true; $('play').className = 'lock'; $('p1').classList.remove('ur-page'); $('bg').style.opacity = 1; cleanup();
  $('home').hidden = false; B.tx = 0; B.tca = 0; B.te = .35; B.tcy = .05; Snd.play('pick'); refresh(); layout(); packs.scrollLeft = sel * PW;
}

/* ---------- ホームとシート ---------- */
function refresh() {
  const b = bestToday(), c = b && cardOf(b), box = $('best');
  if (b) { const k = el('b', '', gradeOf(c).name); k.style.color = TINT_G[c.g] === '#c98412' ? '#ffd98a' : TINT_G[c.g]; box.replaceChildren(el('span', '', '今日の最高'), k, el('span', '', b.who ? `${b.who}が引いた` : TIERS[gradeOf(c).tier])); } else box.replaceChildren(el('span', '', '今日はまだ、だれも引いていない'));
  const n = current(); $('turn').replaceChildren(document.createTextNode(n ? n + 'の番' : 'あなたの番'), el('small', '', S.players.length ? 'メンバー' : '友達の名前を入れる'));
  $('nOwned').textContent = `${Object.keys(S.owned).length}/${CARDS.length}`; const left = PITY - S.pity; $('pity').replaceChildren(...(left <= 1 ? [document.createTextNode('次の1枚は、かならずSSR以上')] : ['あと', el('b', '', left), '枚以内に、かならずSSR以上']));
  $('sound').textContent = S.sound ? '音あり' : '音なし'; $('sound').setAttribute('aria-pressed', S.sound);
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
function view(c) { $('vslot').append(card); layout(); setFace(c); K.on = true; K.phase = ''; K.rot = 150; K.trot = 180; K.jit = 0; $('vnote').textContent = `${TIERS[gradeOf(c).tier]}　排出率${gradeOf(c).rate}％　これまでに${S.owned[c.id]}枚${[...new Set(S.log.filter(l => l.id === c.id && l.who).map(l => l.who))].slice(-4).map((n, i) => (i ? '、' : '　引いた人 ') + n).join('')}`; $('replay').hidden = gradeOf(c).tier < 2; $('replay').onclick = () => replay(c); $('viewer').showModal(); Snd.play('swish'); setFace(c); }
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
    const best = {}; for (const l of L) { const k = l.who || '名無し'; if (!best[k] || gradeOf(cardOf(l)).rate < gradeOf(cardOf(best[k])).rate) best[k] = l; }
    const ppl = Object.entries(best).sort((a, b) => gradeOf(cardOf(a[1])).rate - gradeOf(cardOf(b[1])).rate);
    if (ppl.length > 1) { const g = el('div', 'all'); for (const [n, l] of ppl) { const c = cardOf(l), f = el('figure'), src = thumb(c), cv = el('canvas'); cv.width = 220; cv.height = 308; const copy = (k = 0) => { if (queue.some(q => q[0] === src) && k < 200) return setTimeout(copy, 60, k + 1); cv.getContext('2d').drawImage(src, 0, 0); }; copy(); f.append(cv, el('b', '', gradeOf(c).name), el('span', '', n)); g.append(f); } box.append(el('h3', '', 'みんなの一番いい引き'), g, el('h3', '', '引いた順')); }
    for (const l of [...L].reverse()) { const c = cardOf(l), r = el('div', 'row'), n = el('b', '', gradeOf(c).name); n.style.color = c.g === 'kami' ? '#ffd98a' : TINT_G[c.g]; r.append(el('span', '', l.who || '名無し'), n, el('em', '', TIERS[gradeOf(c).tier])); box.append(r); }
    const x = el('button', 'sub', '今日のきろくを消す'); x.style.marginTop = '16px'; x.onclick = () => { if (!sure++) { x.textContent = '本当に消す（図鑑は残ります）'; return; } const d = day(Date.now()); S.log = S.log.filter(l => day(l.t) !== d); save(); refresh(); listLog(); }; box.append(x);
  }
  const p = el('p', 'note', 'きろくと図鑑は、このスマホのこのブラウザにだけ残ります。1台を回して遊ぶと、全員ぶんがここに並びます。'); p.style.marginTop = '14px'; box.append(p);
}
function listRates() {
  const box = $('rateBody'); box.textContent = '';
  for (const [k, g] of Object.entries(GRADES).sort((a, b) => a[1].rate - b[1].rate)) { const r = el('div', 'row'), n = el('b', '', g.name), b = el('div', 'bar'), i = el('i'); if (k === 'kami') { r.style.gridTemplateColumns = ''; n.style.fontSize = '20px'; } i.style.width = g.rate / 20 * 100 + '%'; i.style.background = k === 'kami' ? '#ffd98a' : TINT_G[k]; b.append(i); r.append(n, b, el('em', '', g.rate + '%')); box.append(r); }
  for (const t of [`SSR以上（爆吉、虚無、神引き）は合わせて5％。${PITY}枚目までに一度も出なければ、${PITY}枚目はかならずSSR以上になります。`, '同じ運勢の中では、今日まだ出ていないカードから先に出ます。パックの柄で確率は変わりません。結果はパックを開けはじめた時点で決まっていて、昇格の演出はそれを見せるためのものです。', '大凶は4％。大吉の半分しか出ないので、引いたら自慢してください。']) box.append(el('p', 'note', t));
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
  if (Z) drawTear(dt);
  drawCard(dt); drawFX(dt);
}
function backFace() { const c = $('backCv'); c.width = 600; c.height = 840; const x = c.getContext('2d'); if (cardG) { cardG.render(BACK_LOOK, 600, 840, 4, [.1, .1]); x.drawImage(cardG.canvas, 0, 0); } else { x.fillStyle = '#111'; x.fillRect(0, 0, 600, 840); } x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '64px "WDXL Lubrifont JP N",sans-serif'; x.fillText('神引き', 300, 770); }
refresh(); layout(); backFace(); requestAnimationFrame(tick);
document.fonts?.load('40px "WDXL Lubrifont JP N"', '神引きおみくじ一枚入り').then(() => { buildPacks(); backFace(); });
if (window.__rig) window.__setFace = setFace, window.__app = { K, B, get S() { return S; }, get Z() { return Z; }, ritual, draw }; // 動作確認用
}
