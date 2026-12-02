const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const BG = require('./boards');
const rooms = {};
const T = { '/manifest.json': 'application/json', '/sw.js': 'text/javascript', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png', '/og.png': 'image/png', '/b.js': 'text/javascript', '/racec.js': 'text/javascript', '/mergec.js': 'text/javascript', '/meta.js': 'text/javascript', '/boards.js': 'text/javascript', '/local.js': 'text/javascript', '/logo.png': 'image/png' };
const srv = http.createServer((q, s) => {
  let p = q.url.split('?')[0];
  if (p == '/favicon.ico') p = '/icon-192.png';
  if (p == '/.well-known/assetlinks.json' && process.env.ASSETLINKS) { s.writeHead(200, { 'Content-Type': 'application/json' }); return s.end(process.env.ASSETLINKS); }
  if (p == '/health') { s.writeHead(200); return s.end('ok'); }
  const f = T[p] ? p.slice(1) : 'index.html';
  fs.readFile(path.join(__dirname, f), (e, d) => {
    if (e) { s.writeHead(404); return s.end(); }
    if (f == 'index.html') d = d.toString().replace(/__HOST__/g, 'https://' + (q.headers.host || ''));
    s.writeHead(200, { 'Content-Type': T[p] || 'text/html' }); s.end(d);
  });
});
const wss = new WebSocketServer({ server: srv, maxPayload: 4096 });
const send = (w, o) => w && w.readyState == 1 && w.send(JSON.stringify(o));
const BADW = /(fuck|shit|bitch|cunt|nigg|slut|whore|rape|porn|dick|cock|pussy|asshole|chut|gand|madarchod|behenchod|bhosd|randi|lund|mc\b|bc\b)/i;
const chatClean = m => { m = String(m || '').normalize('NFKC').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); return !m || BADW.test(m.replace(/[^\p{L}\p{N}]/gu, '')) || BADW.test(m) ? '' : m; };
const RS = [['Zzz... what?', 'Hehe, okay.', 'I am trying!'], ['Talk is cheap!', 'Nice one, friend.', 'Bring it on.'], ['Words will not save you.', 'Cute. Keep typing.', 'I read that. Still winning.']];
const live = r => r.p.filter(x => x.ws && x.ws.readyState == 1);
const hum = r => live(r).filter(x => !x.bot);
const bc = (r, o) => { for (const y of live(r)) send(y.ws, o); };
function info(r) {
  const L = live(r);
  for (const x of L) send(x.ws, { t: 'room', code: r.code, n: L.length, names: { me: x.name || 'You', opp: (L.find(y => y != x) || {}).name || '' }, wins: { me: r.wins[x.pid] || 0, opp: r.p.reduce((s, y) => s + (y.pid != x.pid ? (r.wins[y.pid] || 0) : 0), 0) } });
}
const clean = n => { n = String(n || '').normalize('NFKC').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 14); return !n || /(fuck|shit|bitch|cunt|nigg|slut|whore|rape|porn|dick|cock|pussy|asshole)/i.test(n) ? 'Player' : n; };
function join(ws, c, pid, name) {
  let r = rooms[c];
  if (!r && /^[A-HJ-NP-Z2-9]{6}$/.test(c) && Object.keys(rooms).length < 3000) r = rooms[c] = { code: c, p: [], wins: {}, round: null };
  if (!r) return send(ws, { t: 'err', err: 'Room not found. Ask your friend for a new link.' });
  if (!pid) return;
  let x = r.p.find(y => y.pid == pid);
  if (!x && r.p.some(y => y.bot)) dropBot(r);
  if (!x) { if (r.p.length >= 2) return send(ws, { t: 'err', err: 'That room is full.' }); x = { pid }; r.p.push(x); }
  x.ws = ws; if (name) x.name = clean(name); ws.r = r; ws.x = x; info(r);
}
const SY = '★♥♣☂☾♞⚑✂☎♫⚓✿❄☀♛✈'.split(''), TOP = ['pep', 'mush', 'basil', 'tomato', 'onion', 'fish'];
const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const after = (r, rd, ms, f) => setTimeout(() => { if (r.round === rd && !rd.done) f(); }, ms);
function award(r, rd, w, extra) {
  clearInterval(rd.iv); rd.open = 0; if (w) rd.pts[w] = (rd.pts[w] || 0) + 1;
  bc(r, { t: 'spoint', w, pts: rd.pts, to: G[rd.g].to, ...extra });
  rexEmote(r, w);
  if (w && rd.pts[w] >= G[rd.g].to) return after(r, rd, 1400, () => endDuel(r));
  after(r, rd, 1900, () => G[rd.g].next(r, rd));
}
// Rex sometimes reacts to a point with an emote, in his own style
function rexEmote(r, w) {
  const b = r.p.find(y => y.bot), h = hum(r)[0]; if (!b || !h || !h.ws || Math.random() > 0.4) return;
  const L = b.lvl ?? 1, won = w === b.pid, t = won ? [[4, 0], [5, 0], [5, 3]][L] : [[1, 4], [1, 2], [2, 1]][L];
  setTimeout(() => { if (r.p.includes(b) && live(r).includes(h)) send(h.ws, { t: 'emote', e: t[Math.floor(Math.random() * 2)] }); }, 500 + Math.random() * 700);
}
function endDuel(r) {
  const rd = r.round; if (!rd || rd.done) return; rd.done = 1; clearInterval(rd.iv);
  const L = live(r); let win = null;
  if (L.length == 2) { const a = rd.pts[L[0].pid] || 0, b = rd.pts[L[1].pid] || 0; if (a != b) { win = a > b ? L[0].pid : L[1].pid; r.wins[win] = (r.wins[win] || 0) + 1; } }
  for (const x of L) { const o = L.find(y => y != x); send(x.ws, { t: 'res', g: rd.g, op: o ? o.pid : null, sc: { me: rd.pts[x.pid] || 0, opp: o ? (rd.pts[o.pid] || 0) : 0 }, win: L.length < 2 ? 'left' : win == null ? 'tie' : win == x.pid ? 'me' : 'opp' }); }
  info(r);
}
function thr(r, rd, w, x, y, miss) {
  rd.open = 0; x = Math.max(-100, Math.min(100, x)); y = Math.max(-100, Math.min(100, y));
  const hx = miss ? 0 : x + rd.wind, hy = y, s = miss ? 0 : Math.max(0, Math.round(100 * (1 - Math.hypot(hx, hy) / 120)));
  rd.pts[w] += s; bc(r, { t: 'athrown', i: rd.i, who: w, hx, hy, s, pts: rd.pts, miss: !!miss });
  after(r, rd, 1600, () => G[rd.g].next(r, rd));
}
// Darts / Archery: two-step timing. A line sweeps up and down (tap to lock the height), then a line sweeps sideways (tap to lock the spot).
const tri = (sp, t, ph) => { const u = (((sp * t + ph) % 400) + 400) % 400; return Math.round((u < 200 ? u - 100 : 300 - u) * 10) / 10; };
const aimG = wind => ({
  next(r, rd) {
    rd.i = (rd.i === undefined ? -1 : rd.i) + 1; if (rd.i >= 10) return endDuel(r);
    const w = Object.keys(rd.pts)[rd.i % 2], i = rd.i, m = 1 + 0.06 * (i >> 1), base = wind ? 300 : 250;
    rd.who = w; rd.open = 1; rd.t0 = Date.now(); rd.wind = wind ? Math.round((Math.random() * 2 - 1) * 45) : 0; rd.stage = 0; rd.e1 = 0; rd.ly = 0;
    rd.p = { sy: Math.round((base + Math.random() * 70) * m), sx: Math.round((base + Math.random() * 70) * m), py: Math.round(Math.random() * 400), px: Math.round(Math.random() * 400) };
    bc(r, { t: 'aturn', i, who: w, wind: rd.wind, p: rd.p, pts: rd.pts });
    after(r, rd, 16000, () => { if (rd.i == i && rd.open) thr(r, rd, w, 0, 0, true); });
  },
  msg(r, rd, x, d) {
    if (!rd.open || d.i != rd.i || x.pid != rd.who) return;
    if (x.bot) return thr(r, rd, x.pid, +d.x || 0, +d.y || 0);
    const el = (Date.now() - rd.t0) / 1000; let e = Number(d.e); if (!isFinite(e)) return; const p = rd.p;
    if (d.s == 1 && rd.stage == 0) {
      e = Math.max(Math.max(0, Math.min(e, el)), el - 1); rd.e1 = e; rd.ly = tri(p.sy, e, p.py); rd.stage = 1;
      bc(r, { t: 'alock', i: rd.i, y: rd.ly, e1: e });
    } else if (d.s == 2 && rd.stage == 1) {
      e = Math.max(Math.max(rd.e1, Math.min(e, el)), el - 1);
      thr(r, rd, x.pid, tri(p.sx, e - rd.e1, p.px), rd.ly);
    }
  }
});
const SC = 160;
function snext(r, rd) {
  rd.k++; rd.ids = Object.keys(rd.pts); rd.tick = 0; rd.ev = 0; rd.dash = [0, 0];
  rd.bl = [{ x: 110, y: 160, vx: 0, vy: 0, cd: 0, du: 0 }, { x: 210, y: 160, vx: 0, vy: 0, cd: 0, du: 0 }]; rd.tg = [{ x: 110, y: 160 }, { x: 210, y: 160 }];
  bc(r, { t: 'sstart', k: rd.k, ids: rd.ids });
  after(r, rd, 1000, () => { rd.t0 = Date.now(); rd.iv = setInterval(() => sstep(r, rd), 1000 / 60); });
}
function sbot(rd, i, AR) {
  const b = rd.bl[i], o = rd.bl[1 - i], t = rd.tg[i], d = Math.hypot(o.x - b.x, o.y - b.y), c = Math.hypot(b.x - SC, b.y - SC);
  if (c > AR - 40 && d > 60) { t.x = SC; t.y = SC; }
  else { t.x = o.x + o.vx * 0.15; t.y = o.y + o.vy * 0.15; if (d < 95 && Date.now() > b.cd && c < AR - 45 && Math.random() < [0.04, 0.1, 0.2][rd.lvl ?? 1]) rd.dash[i] = 1; }
}
function sstep(r, rd) {
  if (r.round !== rd || rd.done) return clearInterval(rd.iv);
  const dt = 1 / 60, B = rd.bl, now = Date.now(), AR = Math.max(85, 140 - (now - rd.t0) / 1000 * 1.6);
  rd.ids.forEach((id, i) => {
    const b = B[i], o = B[1 - i], t = rd.tg[i];
    if (r.p.some(y => y.pid == id && y.bot)) sbot(rd, i, AR);
    const dx = t.x - b.x, dy = t.y - b.y, d = Math.hypot(dx, dy);
    if (d > 6) { b.vx += dx / d * 900 * dt; b.vy += dy / d * 900 * dt; }
    if (rd.dash[i]) { rd.dash[i] = 0; if (now > b.cd) { b.cd = now + 1500; b.du = now + 250; const ux = d > 6 ? dx : o.x - b.x, uy = d > 6 ? dy : o.y - b.y, l = Math.hypot(ux, uy) || 1; b.vx += ux / l * 520; b.vy += uy / l * 520; } }
    const cap = now < b.du ? 620 : 230, sp = Math.hypot(b.vx, b.vy); if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
    b.vx *= .985; b.vy *= .985; b.x += b.vx * dt; b.y += b.vy * dt;
  });
  const dx = B[1].x - B[0].x, dy = B[1].y - B[0].y, d = Math.hypot(dx, dy) || 1;
  if (d < 52) {
    const nx = dx / d, ny = dy / d, ov = 52 - d; B[0].x -= nx * ov / 2; B[0].y -= ny * ov / 2; B[1].x += nx * ov / 2; B[1].y += ny * ov / 2;
    const rv = (B[1].vx - B[0].vx) * nx + (B[1].vy - B[0].vy) * ny;
    if (rv < 0) { const j = -1.15 * rv / 2; B[0].vx -= j * nx; B[0].vy -= j * ny; B[1].vx += j * nx; B[1].vy += j * ny; rd.ev = 1; }
    for (let i = 0; i < 2; i++) if (now < B[i].du) { const sg = i == 0 ? 1 : -1; B[1 - i].vx += sg * nx * 260; B[1 - i].vy += sg * ny * 260; }
  }
  for (let i = 0; i < 2; i++) if (Math.hypot(B[i].x - SC, B[i].y - SC) > AR + 6) { clearInterval(rd.iv); return award(r, rd, rd.ids[1 - i], {}); }
  if (++rd.tick % 2 == 0) { bc(r, { t: 'ss', b: B.map(b => [b.x | 0, b.y | 0, now < b.du ? 1 : 0, Math.max(0, b.cd - now) | 0]), ar: AR | 0, ev: rd.ev }); rd.ev = 0; }
}
const G = {
  spot: {
    to: 5,
    next(r, rd) { const p = shuf(SY.slice()); rd.sh = p[0]; rd.open = 1; rd.lock = {}; rd.k++; rd.ts = Date.now(); bc(r, { t: 'sround', k: rd.k, A: shuf(p.slice(1, 6).concat(p[0])), B: shuf(p.slice(6, 11).concat(p[0])), seed: Math.floor(Math.random() * 1e9) }); },
    msg(r, rd, x, d) { if (!rd.open || d.k != rd.k || Date.now() - rd.ts < 250 || (rd.lock[x.pid] || 0) > Date.now()) return; if (d.g == rd.sh) award(r, rd, x.pid); else { rd.lock[x.pid] = Date.now() + 1000; send(x.ws, { t: 'lock', ms: 1000 }); } }
  },
  pizza: {
    to: 3,
    next(r, rd) {
      rd.k++; const k = rd.k, n = rd.k < 3 ? 4 : 5; rd.tgt = Array.from({ length: n }, () => TOP[Math.floor(Math.random() * TOP.length)]);
      rd.open = 0; rd.lock = {}; bc(r, { t: 'pshow', k, slots: rd.tgt, ms: 4000 });
      after(r, rd, 4200, () => { if (rd.k != k) return; rd.open = 1; bc(r, { t: 'pplay', k, n, pal: TOP }); after(r, rd, 50000, () => { if (rd.k == k && rd.open) award(r, rd, null, { why: 'timeout' }); }); });
    },
    msg(r, rd, x, d) {
      if (!rd.open || d.k != rd.k) return; const s = Array.isArray(d.slots) ? d.slots.slice(0, rd.tgt.length) : [];
      if (d.done) {
        if ((rd.lock[x.pid] || 0) > Date.now()) return;
        if (s.length == rd.tgt.length && rd.tgt.every((t, i) => s[i] === t)) award(r, rd, x.pid);
        else { rd.lock[x.pid] = Date.now() + 2000; send(x.ws, { t: 'lock', ms: 2000 }); }
      } else { const f = rd.tgt.map((t, i) => s[i] ? 1 : 0); for (const y of live(r)) if (y !== x) send(y.ws, { t: 'pprog', k: rd.k, filled: f }); }
    }
  },
  darts: aimG(0), archery: aimG(1),
  c4: board(BG.c4), gomoku: board(BG.gomoku), dots: board(BG.dots), uttt: board(BG.uttt), sea: board(BG.sea),
  sumo: {
    to: 2, next: snext,
    msg(r, rd, x, d) {
      const i = rd.ids ? rd.ids.indexOf(x.pid) : -1; if (i < 0 || !rd.tg) return;
      if (d.dash) rd.dash[i] = 1; else if (d.stop) rd.tg[i] = { x: rd.bl[i].x, y: rd.bl[i].y };
      else if (isFinite(+d.x) && isFinite(+d.y)) rd.tg[i] = { x: Math.max(0, Math.min(320, +d.x)), y: Math.max(0, Math.min(320, +d.y)) };
    }
  }
};

// ---- Flip Run: race through a spiky course; gravity flips at purple gates ----
const FH = 130, FR = 14, FGV = 1100, FJV = 360, FSP = 230, FL = 4200;
function fcourse(d) {
  const it = []; let x = 520, gnd = 0, since = 0; const gmin = Math.max(185, 265 - d * 30);
  while (x < FL - 450) {
    const r = Math.random();
    if (since >= 3 && r < 0.3) { it.push({ t: 'g', x }); gnd ^= 1; since = 0; x += gmin + 90; continue; }
    if (r < 0.42) { const h = FR + (Math.random() < 0.5 ? 0 : 52); it.push({ t: 'o', x, y: gnd == 0 ? h : FH - h }); }
    else { it.push({ t: 's', x, s: gnd }); if (d >= 1 && Math.random() < 0.2) it.push({ t: 's', x: x + 62, s: gnd }); }
    since++; x += gmin + Math.random() * 110;
  }
  return it;
}
const fg = (rd, x) => rd.course.filter(o => o.t == 'g' && o.x <= x).length % 2 ? -1 : 1;
function fbot(rd, i, p, now) {
  if (now < p.stun) return; const L = rd.lvl ?? 1, c = rd.course, g = fg(rd, p.x);
  const grounded = g == 1 ? p.y <= FR + .5 : p.y >= FH - FR - .5; if (!grounded) return;
  let k = c.findIndex((o, j) => o.t == 's' && o.x > p.x - 8 && j > (p.skipTo ?? -1));
  if (k < 0) return; const o = c[k];
  if (!p.dec || p.dec.k != k) { let e = k; while (c[e + 1] && c[e + 1].t == 's' && c[e + 1].x - c[e].x < 90) e++; p.dec = { k, e, skip: Math.random() < [0.15, 0.06, 0.02][L], at: (e > k ? 96 : 80) + gauss() * [24, 13, 6][L] }; }
  if (o.x - p.x <= p.dec.at && fg(rd, o.x) == g) { if (!p.dec.skip) p.jump = 1; p.skipTo = p.dec.e; }
}
function fstep(r, rd) {
  if (r.round !== rd || rd.done) return clearInterval(rd.iv);
  const dt = 1 / 60, now = Date.now(), ev = []; rd.tick++;
  rd.ids.forEach((id, i) => {
    const p = rd.fp[i];
    if (r.p.some(y => y.pid == id && y.bot)) fbot(rd, i, p, now);
    const g = fg(rd, p.x);
    if (now >= p.stun) p.x += FSP * (p.sm || 1) * (now < p.boost ? 1.5 : 1) * dt;
    const gr = g == 1 ? p.y <= FR + .5 : p.y >= FH - FR - .5;
    if (p.jb > now && gr && now >= p.stun) { p.jb = 0; p.vy = g * FJV; }   // buffered tap: counts if you press up to 220ms before landing
    if (p.jump) { p.jump = 0; if (gr && now >= p.stun) p.vy = g * FJV; }
    p.vy += -g * FGV * dt; p.y += p.vy * dt;
    if (p.y < FR) { p.y = FR; if (p.vy < 0) p.vy = 0; } if (p.y > FH - FR) { p.y = FH - FR; if (p.vy > 0) p.vy = 0; }
    for (let k = 0; k < rd.course.length; k++) {
      const o = rd.course[k]; if (o.x < p.x - 40) continue; if (o.x > p.x + 40) break;
      if (o.t == 's') { const dw = o.s == 0 ? p.y : FH - p.y; if (Math.abs(p.x - o.x) < 22 && dw < 38 && now >= p.inv) { p.stun = now + 700; p.inv = now + 1700; p.x = Math.max(60, p.x - 50); ev.push([i, 1]); } }
      else if (o.t == 'o' && !rd.got[i].has(k) && Math.hypot(p.x - o.x, p.y - o.y) < 26) { rd.got[i].add(k); p.boost = now + 1300; ev.push([i, 2]); }
    }
  });
  const fin = rd.fp.map((p, i) => [p.x, i]).filter(a => a[0] >= FL).sort((a, b) => b[0] - a[0])[0];
  if (fin || rd.tick > 60 * 50) {
    clearInterval(rd.iv); const w = fin ? rd.ids[fin[1]] : (rd.fp[0].x == rd.fp[1].x ? null : rd.ids[rd.fp[0].x > rd.fp[1].x ? 0 : 1]);
    bc(r, { t: 'fs', p: rd.fp.map(p => [p.x | 0, p.y | 0, 0, 0, 0]), ev }); return award(r, rd, w, {});
  }
  if (rd.tick % 3 == 0 || ev.length) bc(r, { t: 'fs', p: rd.fp.map(p => [p.x | 0, p.y | 0, now < p.stun ? 1 : 0, now < p.boost ? 1 : 0, now < p.inv ? 1 : 0]), ev });
}
G.flip = {
  to: 2,
  next(r, rd) {
    clearInterval(rd.iv); rd.k++; rd.ids = Object.keys(rd.pts); rd.course = fcourse(rd.k - 1); rd.tick = 0;
    const b = r.p.find(y => y.bot), sm = b ? [0.95, 0.99, 1.03][rd.lvl ?? 1] : 1;
    rd.fp = rd.ids.map(id => ({ x: 60, y: FR, vy: 0, stun: 0, boost: 0, inv: 0, jump: 0, sm: r.p.some(y => y.pid == id && y.bot) ? sm : 1 })); rd.got = rd.ids.map(() => new Set());
    bc(r, { t: 'fstart', k: rd.k, ids: rd.ids, L: FL, wait: 1400, c: rd.course.map(o => o.t == 'g' ? [0, o.x] : o.t == 's' ? [1, o.x, o.s] : [2, o.x, Math.round(o.y)]) });
    after(r, rd, 1400, () => { rd.iv = setInterval(() => fstep(r, rd), 1000 / 60); });
  },
  msg(r, rd, x, d) { const i = rd.ids ? rd.ids.indexOf(x.pid) : -1; if (i >= 0 && d.j && rd.fp) rd.fp[i].jb = Date.now() + 220; }
};
Object.assign(G, require('./race')({ award, after, bc }));
Object.assign(G, require('./merge')({ award, after, bc }));
const rr = (a, b) => a + Math.random() * (b - a), gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;
function addBot(r, lvl) {
  const RN = ['Sleepy Rex (bot)', 'Rex (bot)', 'King Rex (bot)']; let bot = r.p.find(y => y.bot);
  if (!bot) {
    bot = { pid: 'BOT', name: RN[lvl], bot: 1 };
    bot.ws = { readyState: 1, r, x: bot, send: m => hear(r, bot, JSON.parse(m)) };
    r.p.push(bot); bot.lvl = lvl; info(r);
  } else { bot.lvl = lvl; bot.name = RN[lvl]; info(r); }
}
function dropBot(r) {
  const rd = r.round; if (rd && !rd.done) { rd.done = 1; clearInterval(rd.iv); }
  r.pending = null; r.wins = {}; r.p = r.p.filter(y => !y.bot); bc(r, { t: 'reset' });
}
function hear(r, bot, m) {
  const L = bot.lvl ?? 1, bt = (ms, f) => setTimeout(() => { if (r.p.includes(bot)) f(); }, ms), say = o => act(bot.ws, o);
  if (m.t == 'intro') bt(rr(700, 1500), () => say({ t: 'ready' }));
  else if (m.t == 'sround') {
    const sh = m.A.find(g => m.B.includes(g)), tap = (g, ms) => bt(ms, () => say({ t: 'in', k: m.k, g }));
    const t = [rr(1800, 3600), rr(900, 2100), rr(600, 1400)][L];
    if (Math.random() < [0.2, 0.08, 0.03][L]) { tap('x', rr(900, 1400)); tap(sh, t + 1500); } else tap(sh, t);
  } else if (m.t == 'pshow') { bot.tgt = m.slots.slice(); }
  else if (m.t == 'pplay' && bot.tgt) {
    const n = m.n, tgt = bot.tgt.slice(), cur = Array(n).fill(null), order = [...Array(n).keys()].sort(() => Math.random() - 0.5);
    const think = (2200 + n * 600 + rr(0, 1200)) * [1.7, 1, 0.75][L], slip = Math.random() < [0.3, 0.15, 0.06][L], wi = order[n - 1];
    const prog = done => say({ t: 'in', k: m.k, slots: cur.slice(), done });
    order.forEach((idx, j) => bt(think * 0.9 * (j + 1) / n, () => { cur[idx] = slip && idx == wi ? m.pal.find(t => t != tgt[idx]) : tgt[idx]; prog(0); }));
    bt(think, () => prog(1));
    if (slip) { bt(think + 2300, () => { cur[wi] = tgt[wi]; prog(0); }); bt(think + 2700, () => prog(1)); }
  } else if (m.t == 'aturn' && m.who == 'BOT') {
    const w = m.wind || 0, sg = [38, 24, 13][L];
    bt(rr(1200, 2400), () => say({ t: 'in', i: m.i, x: Math.round(-w + gauss() * sg), y: Math.round(gauss() * sg) }));
  }
}
const FAST = process.env.FAST, ER = [[0, 1, 4], [0, 3, 5], [3, 5, 0]];
const bview = (r, rd, def, res) => { for (const y of live(r)) { const k = rd.ids.indexOf(y.pid); send(y.ws, { t: 'bs', g: rd.g, ids: rd.ids, turn: rd.turn, win: res && res.win != null ? res.win : null, ...def.view(rd, k) }); } };
const isFree = (def, rd) => def.free && def.free(rd);
function watch(r, rd, def) { const mc = rd.mc; after(r, rd, 60000, () => { if (rd.mc != mc || !rd.open || isFree(def, rd)) return; rd.open = 0; award(r, rd, rd.ids[1 - rd.turn], { why: 'timeout' }); }); }
function botGo(r, rd, def) {
  const bi = rd.ids.findIndex(id => r.p.some(y => y.pid == id && y.bot)); if (bi < 0 || rd.bt || !rd.open) return;
  const bot = r.p.find(y => y.bot), L = bot.lvl ?? 1; if (!isFree(def, rd) && rd.turn != bi) return;
  rd.bt = 1; const mc = rd.mc;
  after(r, rd, FAST ? 15 : 600 + Math.random() * (isFree(def, rd) ? 1200 : [900, 1400, 1800][L]), () => {
    rd.bt = 0; if (rd.mc != mc || !rd.open) return botGo(r, rd, def);
    const mv = def.bot(rd, bi, L); if (mv) play(r, rd, def, bi, mv);
  });
}
function play(r, rd, def, i, d) {
  if (!isFree(def, rd) && i != rd.turn) return false;
  const res = def.move(rd, i, d); if (!res) return false;
  rd.mc++; if (res.turn !== undefined && !res.stay) rd.turn = res.turn;
  bview(r, rd, def, res);
  if (res.win != null) { rd.open = 0; after(r, rd, 1200, () => award(r, rd, rd.ids[res.win], {})); }
  else if (res.draw) { rd.open = 0; after(r, rd, 1200, () => endDuel(r)); }
  else { botGo(r, rd, def); watch(r, rd, def); }
  return true;
}
function board(def) { return {
  to: 1,
  next(r, rd) {
    rd.k++; rd.ids = Object.keys(rd.pts); r.fm = (r.fm || 0) ^ 1; if (r.fm) rd.ids.reverse();
    rd.s = def.init(); rd.turn = 0; rd.open = 1; rd.mc = 0; bview(r, rd, def); botGo(r, rd, def); watch(r, rd, def);
  },
  msg(r, rd, x, d) { const i = rd.ids ? rd.ids.indexOf(x.pid) : -1; if (i >= 0 && rd.open) play(r, rd, def, i, d); }
}; }
function begin(r, g) {
  r.pending = null; const rd = r.round = { g, done: 0, k: 0, pts: {} }, b = r.p.find(y => y.bot); rd.lvl = b ? (b.lvl ?? 1) : 1;
  for (const y of live(r)) rd.pts[y.pid] = 0;
  bc(r, { t: 'dgo', g, now: Date.now(), startAt: Date.now() + 3500 });
  setTimeout(() => { if (r.round === rd) G[g].next(r, rd); }, 3600);
}
function act(ws, d) {
  const r = ws.r, x = ws.x;
  if (d.t == 'pick' && G[d.g]) {
    if (hum(r).length == 2) { r.pending = { g: d.g, ready: {} }; bc(r, { t: 'intro', g: d.g }); }
    else send(ws, { t: 'note', msg: 'Your friend is not connected right now.' });
  } else if (d.t == 'bot' && G[d.g]) {
    if (hum(r).length > 1) return send(ws, { t: 'note', msg: 'Your friend is in this room. Pick Play vs Friend instead.' });
    addBot(r, Math.max(0, Math.min(2, d.lvl | 0))); begin(r, d.g);
  } else if (d.t == 'ready' && r.pending) {
    r.pending.ready[x.pid] = 1;
    if (live(r).every(y => r.pending.ready[y.pid])) begin(r, r.pending.g);
  } else if (d.t == 'quit') {
    const rd = r.round, o = live(r).find(y => y != x);
    if (r.pending) { r.pending = null; if (o && !o.bot) send(o.ws, { t: 'home', msg: (x.name || 'Your friend') + ' backed out.' }); }
    if (rd && !rd.done) {
      rd.done = 1; clearInterval(rd.iv);
      if (o && !o.bot) { r.wins[o.pid] = (r.wins[o.pid] || 0) + 1; send(o.ws, { t: 'res', g: rd.g, op: x.pid, left: 1, sc: { me: rd.pts[o.pid] || 0, opp: rd.pts[x.pid] || 0 }, win: 'me' }); info(r); }
    }
  } else if (d.t == 'emote') {
    const e = d.e, o = live(r).find(y => y != x);
    if (!Number.isInteger(e) || e < 0 || e > 5 || !o || Date.now() - (x.em || 0) < 1200) return;
    x.em = Date.now();
    if (!o.bot) send(o.ws, { t: 'emote', e });
    else if (Math.random() < 0.8) setTimeout(() => { if (r.p.includes(o) && live(r).includes(x)) send(x.ws, { t: 'emote', e: ER[o.lvl ?? 1][Math.floor(Math.random() * 3)] }); }, 700 + Math.random() * 900);
  } else if (d.t == 'say') {
    const o = live(r).find(y => y != x), m = chatClean(d.m);
    if (!m || !o || Date.now() - (x.em || 0) < 1200) return;
    x.em = Date.now();
    if (!o.bot) send(o.ws, { t: 'say', m });
    else if (Math.random() < 0.7) { const L = RS[o.lvl ?? 1]; setTimeout(() => { if (r.p.includes(o) && live(r).includes(x)) send(x.ws, { t: 'say', m: L[Math.floor(Math.random() * L.length)] }); }, 900 + Math.random() * 1100); }
  } else if (d.t == 'in' && r.round && !r.round.done) G[r.round.g].msg(r, r.round, x, d);
}
wss.on('connection', ws => {
  ws.on('message', m => {
    const now = Date.now(); if (now - (ws.w0 || 0) > 1000) { ws.w0 = now; ws.wc = 0; } if (++ws.wc > 90) return;
    let d; try { d = JSON.parse(m); } catch { return; }
    if (d.t == 'create') {
      let c; do c = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); while (rooms[c]);
      rooms[c] = { code: c, p: [], wins: {}, round: null }; join(ws, c, d.pid, d.name);
    } else if (d.t == 'join') join(ws, String(d.code || '').toUpperCase(), d.pid, d.name);
    else if (ws.r) act(ws, d);
  });
  ws.on('close', () => {
    const r = ws.r; if (!r) return;
    if (ws.x && ws.x.ws === ws) ws.x.ws = null;
    if (r.round && !r.round.done && live(r).length < 2) endDuel(r);
    info(r);
    if (!hum(r).length) setTimeout(() => { if (!hum(r).length) delete rooms[r.code]; }, 6e5);
  });
});
srv.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Tussle running'));
