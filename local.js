'use strict';
// Same Phone mode: two players share one device. Runs fully in the browser (no server, works offline).
// It plays the part of the server for turn-based games and talks to the normal game screens through hmsg().
(function () {
  const $ = s => document.querySelector(s);
  const COL = ['#e5392f', '#2563c9'];
  const TURNS = ['darts', 'archery', 'c4', 'gomoku', 'dots', 'uttt', 'sea'];
  const tri = (sp, t, ph) => { const u = (((sp * t + ph) % 400) + 400) % 400; return Math.round((u < 200 ? u - 100 : 300 - u) * 10) / 10 };
  let L = null, gateEl = null;

  const hm = d => setTimeout(() => { if (L) hmsg(JSON.parse(JSON.stringify(d))) }, 0);
  const later = (ms, f) => { const t = setTimeout(() => { if (L) f() }, ms); L.tm.push(t); return t };
  const clearGate = () => { if (gateEl) { gateEl.remove(); gateEl = null } };

  // Full-screen "pass the phone" screen. Opaque on purpose, so nothing secret shows through.
  function gate(i, line, cb) {
    clearGate();
    const el = gateEl = document.createElement('div'); el.id = 'gate';
    const nm = L.names[i];
    el.innerHTML = '<div class="gbox"><svg viewBox="-4 -2 108 134" width="120" height="152" class="bnc2">' + mascotSvg(COL[i], { mood: 'happy', arms: 'side' }) + '</svg>'
      + '<div class="L" style="font-size:24px;margin-top:4px">PASS THE PHONE TO</div>'
      + '<div class="L gname" style="color:' + COL[i] + '">' + esc(nm) + '</div>'
      + '<div class="gline">' + line + '</div>'
      + '<button class="b cta" id="gok" style="background:' + COL[i] + '">I\'M READY!</button>'
      + '<button class="b" id="gbk" style="background:#cbd5e1;font-size:14px;padding:6px 12px">Quit to menu</button></div>';
    document.body.appendChild(el);
    $('#gok').onclick = () => { if (gateEl !== el) return; clearGate(); snd('go'); cb() };
    $('#gbk').onclick = () => { clearGate(); home() };
    try { $('#gok').focus() } catch (e) { }
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function setGlobals() {
    room = 'local'; n = 2; wins = { me: L.wins[0], opp: L.wins[1] };
    on = { me: L.names[0], opp: L.names[1], bot: false };
  }

  function startMatch() {
    L.games++; L.first = (L.games - 1) % 2; L.rd = null; clearGate();
    setGlobals();
    const at = Date.now() + 1800;
    hm({ t: 'dgo', g: L.g, now: Date.now(), startAt: at });
    later(1900, () => (L.g == 'darts' || L.g == 'archery') ? beginAim() : beginBoard());
  }

  // ---------- board games ----------
  const BDEF = () => window.BGR[L.g];
  function bview(k) {
    const rd = L.rd, def = BDEF();
    hm({ t: 'bs', g: L.g, ids: L.pids, turn: rd.turn, win: rd.win == null ? null : rd.win, k, ...def.view(rd, k) });
  }
  function beginBoard() {
    const def = BDEF();
    L.rd = { g: L.g, s: def.init(), turn: L.first, win: null, done: 0, placer: 0, pts: { [L.pids[0]]: 0, [L.pids[1]]: 0 } };
    if (L.g == 'sea') { X.fl = null; gate(0, 'Place your fleet in secret.<br>' + esc(L.names[1]) + ', look away!', () => bview(0)) }
    else bview(0);
  }
  function boardIn(d) {
    const rd = L.rd; if (!rd || rd.done) return;
    const def = BDEF(), sea = L.g == 'sea', place = sea && rd.s.ph == 'place', i = place ? rd.placer : rd.turn;
    const res = def.move(rd, i, d); if (!res) return;
    if (place) {
      if (!rd.s.rdy[i]) return bview(i);
      if (rd.s.rdy[0] && rd.s.rdy[1]) { rd.turn = L.first; return gate(rd.turn, 'Fleets are set. Fire away!<br>Only look when it is your turn.', () => bview(rd.turn)) }
      rd.placer = 1; X.fl = null; return gate(1, 'Place your fleet in secret.<br>' + esc(L.names[0]) + ', look away!', () => bview(1));
    }
    if (res.turn !== undefined && !res.stay) rd.turn = res.turn;
    if (res.win != null) { rd.win = res.win; rd.done = 1; bview(sea ? i : 0); return later(1200, () => finish(res.win)) }
    if (res.draw) { rd.done = 1; bview(sea ? i : 0); return later(1200, () => endDuel(null)) }
    bview(sea ? i : 0);
    if (sea && rd.turn != i) { const nx = rd.turn; later(1500, () => gate(nx, 'Your turn to fire!<br>Check the result of the last shot first.', () => bview(nx))) }
  }
  function finish(w) {
    const rd = L.rd; rd.pts[L.pids[0]] = w === 0 ? 1 : 0; rd.pts[L.pids[1]] = w === 1 ? 1 : 0;
    hm({ t: 'spoint', w: L.pids[w], pts: rd.pts, to: 1 }); later(1400, () => endDuel(w));
  }
  function endDuel(w) {
    const rd = L.rd; if (!rd) return; rd.done = 1; clearGate();
    const a = rd.pts[L.pids[0]] || 0, b = rd.pts[L.pids[1]] || 0;
    let win = 'tie'; if (w === 0 || (w === undefined && a > b)) win = 'me'; else if (w === 1 || (w === undefined && b > a)) win = 'opp';
    if (win == 'me') L.wins[0]++; else if (win == 'opp') L.wins[1]++;
    setGlobals();
    hm({ t: 'res', g: L.g, op: L.pids[1], sc: { me: a, opp: b }, win });
  }

  // ---------- darts / archery (two-line timing aim, one throw each, alternating) ----------
  function beginAim() {
    L.rd = { g: L.g, i: -1, done: 0, wind: L.g == 'archery', pts: { [L.pids[0]]: 0, [L.pids[1]]: 0 } };
    aimNext();
  }
  function aimNext() {
    const rd = L.rd; rd.i++;
    if (rd.i >= 10) { const a = rd.pts[L.pids[0]], b = rd.pts[L.pids[1]]; return endDuel(a > b ? 0 : b > a ? 1 : null) }
    const w = rd.i % 2, i = rd.i, m = 1 + 0.06 * (i >> 1), base = rd.wind ? 300 : 250;
    rd.who = w; rd.open = 0; rd.stage = 0; rd.e1 = 0; rd.ly = 0; rd.wd = rd.wind ? Math.round((Math.random() * 2 - 1) * 45) : 0;
    rd.p = { sy: Math.round((base + Math.random() * 70) * m), sx: Math.round((base + Math.random() * 70) * m), py: Math.round(Math.random() * 400), px: Math.round(Math.random() * 400) };
    const what = L.g == 'archery' ? 'arrow' : 'dart', left = 5 - (i >> 1);
    gate(w, i < 2 ? 'Take your first ' + what + '!' : left + ' ' + what + (left > 1 ? 's' : '') + ' left. Aim well!', () => {
      rd.open = 1; rd.t0 = Date.now();
      hm({ t: 'aturn', i, who: L.pids[w], wind: rd.wd, p: rd.p, pts: rd.pts });
      later(16000, () => { if (L.rd === rd && rd.i == i && rd.open) thr(0, 0, true) });
    });
  }
  function aimIn(d) {
    const rd = L.rd; if (!rd || !rd.open || d.i != rd.i) return;
    const el = (Date.now() - rd.t0) / 1000; let e = Number(d.e); if (!isFinite(e)) return; const p = rd.p;
    if (d.s == 1 && rd.stage == 0) { e = Math.max(Math.max(0, Math.min(e, el)), el - 1); rd.e1 = e; rd.ly = tri(p.sy, e, p.py); rd.stage = 1 }
    else if (d.s == 2 && rd.stage == 1) { e = Math.max(Math.max(rd.e1, Math.min(e, el)), el - 1); thr(tri(p.sx, e - rd.e1, p.px), rd.ly) }
  }
  function thr(x, y, miss) {
    const rd = L.rd; rd.open = 0; x = Math.max(-100, Math.min(100, x)); y = Math.max(-100, Math.min(100, y));
    const hx = miss ? 0 : x + rd.wd, hy = y, s = miss ? 0 : Math.max(0, Math.round(100 * (1 - Math.hypot(hx, hy) / 120))), pid2 = L.pids[rd.who];
    rd.pts[pid2] += s;
    hm({ t: 'athrown', i: rd.i, who: pid2, hx, hy, s, pts: rd.pts, miss: !!miss });
    later(1700, aimNext);
  }

  window.Local = {
    TURNS,
    get on() { return !!L },
    start(g, n1, n2) {
      this.stop();
      L = { g, names: [n1, n2], pids: [pid, 'P2'], wins: [0, 0], games: 0, first: 0, tm: [], rd: null, sv: { room, n, wins, on } };
      LOC = this;
      startMatch();
    },
    recv(d) {
      if (!L) return;
      if (d.t == 'pick') { L.g = d.g || L.g; startMatch() }
      else if (d.t == 'in') { if (!L.rd) return; (L.g == 'darts' || L.g == 'archery') ? aimIn(d) : boardIn(d) }
    },
    stop() {
      if (!L) return;
      L.tm.forEach(clearTimeout); clearGate();
      const sv = L.sv; room = sv.room; n = sv.n; wins = sv.wins; on = sv.on; L = null; LOC = null;
    },
    names: () => L ? L.names : ['You', 'Friend']
  };
})();
