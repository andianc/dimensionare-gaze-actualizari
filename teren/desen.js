// Desenul schiței pe canvas; simbolurile au forma și mărimea celor de pe planșa G2 la 1:100.
import { lungime, unitar, axe, eGol, evacuarea, parcurge, distanta, INTRARE } from './geom.js';
import { prelungire, pregateste, lungimeInterioara, evacuareInCamera } from './camere.js';
export const nr = (v, z = 2) => v.toFixed(z).replace('.', ',');
const NEGRU = '#14191d', ROSU = '#d9231c', ALBASTRU = '#1c62c4';

export function deseneaza(ctx, v, elemente, o = {}) {
  const X = x => v.ox + x * v.s, Y = y => v.oy - y * v.s, S = v.s;
  const linie = (p, q, cul, g, tip = []) => { ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y)); ctx.lineTo(X(q.x), Y(q.y)); ctx.strokeStyle = cul; ctx.lineWidth = g; ctx.setLineDash(tip); ctx.stroke(); ctx.setLineDash([]); };
  const a = e => ({ x: e.x1, y: e.y1 }), b = e => ({ x: e.x2, y: e.y2 });
  const sel = o.selectat, eSel = e => sel && e.id === sel;
  const etichete = [];
  const text = (t, x, y, m, cul = NEGRU, al = 'center', unghi = 0, fond = true, alte = null) => etichete.push({ t, x, y, m, cul, al, unghi, fond, alte });
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';

  if (o.grila && S > 12) {
    const w = ctx.canvas.width, h = ctx.canvas.height, pas = S > 35 ? 1 : 5;
    ctx.lineWidth = 1;
    for (let x = Math.floor(-v.ox / S / pas) * pas; X(x) < w; x += pas) { ctx.strokeStyle = x % 5 ? '#e9edee' : '#d3dadc'; ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), h); ctx.stroke(); }
    for (let y = Math.floor((v.oy - h) / S / pas) * pas; Y(y) > 0; y += pas) { ctx.strokeStyle = y % 5 ? '#e9edee' : '#d3dadc'; ctx.beginPath(); ctx.moveTo(0, Y(y)); ctx.lineTo(w, Y(y)); ctx.stroke(); }
  }
  const pereti = elemente.filter(e => e.tip === 'perete');
  if (o.camera) { const r = o.camera; ctx.fillStyle = '#fff1b8'; ctx.fillRect(X(r.x1), Y(r.y2), (r.x2 - r.x1) * S, (r.y2 - r.y1) * S); }
  if (o.evid?.inchis) { ctx.beginPath(); o.evid.puncte.forEach((p, i) => i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))); ctx.closePath(); ctx.fillStyle = '#fff1b8'; ctx.fill(); }
  const capat = (w, q) => prelungire(w, q, pereti);
  const banda = (w, cul, plus) => { const u = unitar(w), i = capat(w, a(w)), j = capat(w, b(w)); linie({ x: w.x1 - u.x * i, y: w.y1 - u.y * i }, { x: w.x2 + u.x * j, y: w.y2 + u.y * j }, cul, Math.max(1.5, w.grosime * S + plus)); };
  const f = Math.max(1, v.dpr || 1);
  // Contur, apoi umplere: rămâne doar conturul exterior al pereților legați.
  ctx.lineCap = 'butt';
  for (const w of pereti) { const u = unitar(w), i = capat(w, a(w)) + 1.2 * f / S, j = capat(w, b(w)) + 1.2 * f / S; linie({ x: w.x1 - u.x * i, y: w.y1 - u.y * i }, { x: w.x2 + u.x * j, y: w.y2 + u.y * j }, NEGRU, w.grosime * S + 2.4 * f); }
  for (const w of pereti) banda(w, '#c3cacc', 0);
  for (const w of pereti) if (eSel(w)) banda(w, '#ffc917', 0);

  for (const e of elemente.filter(e => e.tip === 'gard')) {
    linie(a(e), b(e), eSel(e) ? '#b98b00' : '#5b6a52', (eSel(e) ? 4 : 2) * f, [10 * f, 5 * f]);
    const u = unitar(e), L = lungime(e);
    for (let t = 0.5; t < L; t += 1) { const p = { x: e.x1 + u.x * t, y: e.y1 + u.y * t }, k = 0.09; linie({ x: p.x - k, y: p.y - k }, { x: p.x + k, y: p.y + k }, '#5b6a52', f); linie({ x: p.x - k, y: p.y + k }, { x: p.x + k, y: p.y - k }, '#5b6a52', f); }
    if (e.text) text(e.text, (e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2, 0.22, '#46533f');
  }
  for (const g of elemente.filter(eGol)) {
    const u = unitar(g), n = { x: -u.y, y: u.x }, h = g.grosime / 2, pc = (p, k) => ({ x: p.x + n.x * k, y: p.y + n.y * k });
    linie(a(g), b(g), eSel(g) ? '#fff1b8' : '#fff', g.grosime * S + 4 * f);
    for (const p of [a(g), b(g)]) linie(pc(p, -h), pc(p, h), NEGRU, 1.6 * f);
    if (g.tip === 'fereastra') {
      for (const k of [-h, h]) linie(pc(a(g), k), pc(b(g), k), NEGRU, f);
      for (const k of [-h / 3, h / 3]) linie(pc(a(g), k), pc(b(g), k), ALBASTRU, 1.4 * f);
      if (o.cote) { const s = g.inversat ? -1 : 1; text(`${nr(lungime(g), 2)}×${nr(g.inaltimeGol || 0, 2)}`, (g.x1 + g.x2) / 2 + n.x * s * (h + 0.22), (g.y1 + g.y2) / 2 + n.y * s * (h + 0.22), 0.17, ALBASTRU, 'center', unghiText(u), true, [{ x: (g.x1 + g.x2) / 2 - n.x * s * (h + 0.22), y: (g.y1 + g.y2) / 2 - n.y * s * (h + 0.22) }]); }
    } else {
      const s = g.inversat ? -1 : 1, L = lungime(g), p0 = pc(a(g), s * h), p1 = pc(p0, s * L);
      linie(p0, p1, NEGRU, 1.6 * f);
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) { const t = Math.PI / 2 * i / 14, x = p0.x + n.x * s * L * Math.cos(t) + u.x * L * Math.sin(t), y = p0.y + n.y * s * L * Math.cos(t) + u.y * L * Math.sin(t); i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)); }
      ctx.strokeStyle = '#59646b'; ctx.lineWidth = f; ctx.stroke();
      if (o.cote) text(nr(L, 2), (g.x1 + g.x2) / 2 - n.x * s * (h + 0.2), (g.y1 + g.y2) / 2 - n.y * s * (h + 0.2), 0.17, '#59646b', 'center', unghiText(u));
    }
  }
  const camere = o.cote && pregateste(elemente);
  if (o.cote) for (const w of [...pereti, ...elemente.filter(e => e.tip === 'gard')]) {
    const L = w.tip === 'perete' ? lungimeInterioara(camere, w, elemente) : lungime(w); if (L * S < 34 * f) continue;
    const m = locLiber(w, elemente);
    text(nr(L), m.x, m.y, 0.2, eSel(w) ? '#7a5b00' : '#30393f', 'center', unghiText(unitar(w)), w.tip !== 'perete' || w.grosime < 0.2);
  }
  for (const e of elemente.filter(e => e.tip === 'cota')) {
    const u = unitar(e), n = { x: -u.y, y: u.x }; linie(a(e), b(e), eSel(e) ? '#b98b00' : ALBASTRU, f);
    for (const p of [a(e), b(e)]) linie({ x: p.x - n.x * 0.12, y: p.y - n.y * 0.12 }, { x: p.x + n.x * 0.12, y: p.y + n.y * 0.12 }, ALBASTRU, f);
    text(nr(lungime(e)), (e.x1 + e.x2) / 2 + n.x * 0.15, (e.y1 + e.y2) / 2 + n.y * 0.15, 0.2, ALBASTRU, 'center', unghiText(u));
  }

  // Cât trece camera aleasă pe lângă colțurile celei de care e lipită.
  for (const z of o.distante || []) if (Math.abs(z.val) > 0.005) {
    const v = z.axa === 'x', n = v ? { x: 0.1, y: 0 } : { x: 0, y: 0.1 }; linie(z.p, z.q, ALBASTRU, 2 * f);
    for (const p of [z.p, z.q]) linie({ x: p.x - n.x, y: p.y - n.y }, { x: p.x + n.x, y: p.y + n.y }, ALBASTRU, 2 * f);
    const m = Math.max(0.24, 16 * f / S), k = z.spre * m * (v ? 1.45 : 0.85); text(nr(Math.abs(z.val)) + ' m', (z.p.x + z.q.x) / 2 + (v ? k : 0), (z.p.y + z.q.y) / 2 + (v ? 0 : k), m, ALBASTRU);
  }

  ctx.lineCap = 'round';
  if (o.evid && !o.evid.inchis) for (let i = 0; i + 1 < o.evid.puncte.length; i += 2) linie(o.evid.puncte[i], o.evid.puncte[i + 1], '#ffc917', 13 * f);
  const stare = parcurge(elemente);
  for (const [c, s] of stare) {
    if (eSel(c)) linie(a(c), b(c), '#ffc917', 11 * f);
    linie(a(c), b(c), ROSU, 3 * f, s.ingropat ? [9 * f, 6 * f] : []);
    if (o.cote && lungime(c) * S > 46 * f) { const u = unitar(c), n = { x: -u.y, y: u.x }; const loc = [0.5, 0.35, 0.65, 0.2, 0.8].flatMap(t => [0.2, -0.2].map(k => ({ x: c.x1 + (c.x2 - c.x1) * t + n.x * k, y: c.y1 + (c.y2 - c.y1) * t + n.y * k }))); text(nr(lungime(c)), loc[0].x, loc[0].y, 0.17, ROSU, 'center', unghiText(u), true, [...loc.slice(1), null]); }
  }
  ctx.lineCap = 'butt';

  // Evacuarea centralei urmează grosimea peretelui; spre altă cameră nu se desenează (ca în program).
  const cos = e => { const c = evacuarea(e, elemente); return !c ? 0.45 : evacuareInCamera(e, elemente) ? 0 : c.lungime; };
  for (const e of elemente) {
    if (e.tip === 'simbol') simbol(ctx, X, Y, S, f, e, eSel(e), text, e.simbol === 'CT' ? cos(e) : 0);
    if (e.tip === 'punct_traseu') {
      const intrare = e.text === INTRARE; ctx.beginPath(); ctx.arc(X(e.x1), Y(e.y1), Math.max(7 * f, 0.13 * S), 0, 7); ctx.fillStyle = eSel(e) ? '#ffc917' : '#fff'; ctx.fill(); ctx.strokeStyle = ROSU; ctx.lineWidth = 2 * f; ctx.stroke();
      ctx.beginPath(); ctx.arc(X(e.x1), Y(e.y1), Math.max(2.5 * f, 0.045 * S), 0, 7); ctx.fillStyle = ROSU; ctx.fill();
      if (intrare) text('Intrare', e.x1, e.y1 - 0.38, 0.19, ROSU);
    }
    if (e.tip === 'text') text(e.text, e.x1, e.y1, 0.1 * (e.inaltimeText || 2.5), eSel(e) ? '#8a6700' : NEGRU, 'center', e.unghi || 0, eSel(e));
  }
  // Întâi textele cu loc fix, apoi cele care se pot muta: niciunul nu acoperă altul și nici conducta.
  const cutii = [], suprapune = q => cutii.some(z => q[0] < z[2] && q[2] > z[0] && q[1] < z[3] && q[3] > z[1]);
  const cutiaTextului = (t, x, y, h) => { const l = t.t.length * h * 0.3, i = h * 0.5, v = Math.abs(Math.sin(t.unghi * Math.PI / 180)), o = Math.abs(Math.cos(t.unghi * Math.PI / 180)), dx = l * o + i * v, dy = l * v + i * o; return [X(x) - dx, Y(y) - dy, X(x) + dx, Y(y) + dy]; };
  for (const [c] of stare) cutii.push([Math.min(X(c.x1), X(c.x2)) - f, Math.min(Y(c.y1), Y(c.y2)) - f, Math.max(X(c.x1), X(c.x2)) + f, Math.max(Y(c.y1), Y(c.y2)) + f]);
  for (const e of elemente) if (e.pasant) cutii.push([X(e.x1 - 0.22), Y(e.y1 + 0.22), X(e.x1 + 0.22), Y(e.y1 - 0.22)]);
  for (const t of [...etichete.filter(t => !t.alte), ...etichete.filter(t => t.alte)]) {
    const h = Math.max(o.textMinim ?? 10.5 * f, t.m * S); if (t.m * S < 5 * f && !o.textMinim) continue;
    if (t.alte) { const loc = [t, ...t.alte].find(q => !q || !suprapune(cutiaTextului(t, q.x, q.y, h))); if (loc === null) continue; if (loc) [t.x, t.y] = [loc.x, loc.y]; }
    cutii.push(cutiaTextului(t, t.x, t.y, h));
    ctx.save(); ctx.translate(X(t.x), Y(t.y)); ctx.rotate(-t.unghi * Math.PI / 180);
    ctx.font = `600 ${h}px system-ui,"Segoe UI",Roboto,sans-serif`; ctx.textAlign = t.al; ctx.textBaseline = 'middle';
    if (t.fond) { ctx.strokeStyle = 'rgba(255,255,255,.88)'; ctx.lineWidth = h * 0.35; ctx.lineJoin = 'round'; ctx.strokeText(t.t, 0, 0); }
    ctx.fillStyle = t.cul; ctx.fillText(t.t, 0, 0); ctx.restore();
  }
  for (const p of o.probleme || []) {
    const R = 12 * f, q = locSemn(p, v), x = X(q.x), y = Y(q.y); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = p.grav ? ROSU : '#ffc917'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * f; ctx.stroke();
    ctx.fillStyle = p.grav ? '#fff' : NEGRU; ctx.font = `800 ${16 * f}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x, y + f);
  }
  for (const p of o.poze || []) if (p.x !== undefined) {
    const R = 11 * f; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), R, 0, 7); ctx.fillStyle = ALBASTRU; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * f; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `700 ${12 * f}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.nr, X(p.x), Y(p.y));
  }
}
/** Semnul unei probleme stă deasupra locului ei, ca să nu acopere numele camerei sau aparatul. */
export const locSemn = (p, v) => ({ x: p.x, y: p.y + Math.max(0.42, 26 * (v.dpr || 1) / v.s) });
/** Mijlocul celei mai lungi porțiuni de perete fără uși, geamuri, coș sau intrare, ca lungimea să nu stea peste ele. */
function locLiber(w, elemente) {
  const u = unitar(w), L = lungime(w), ocupat = [];
  for (const e of elemente) {
    const t = p => (p.x - w.x1) * u.x + (p.y - w.y1) * u.y;
    if (eGol(e) && distanta({ x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 }, w) < w.grosime / 2) ocupat.push([t({ x: e.x1, y: e.y1 }), t({ x: e.x2, y: e.y2 })].sort((a, b) => a - b));
    else if (e.simbol === 'CT' || e.tip === 'punct_traseu') { const p = { x: e.x1, y: e.y1 }; if (distanta(p, w) < (e.simbol ? 0.6 + w.grosime / 2 : 0.1)) ocupat.push([t(p) - 0.15, t(p) + 0.15]); }
    else if (e.tip === 'conducta') { const p = t({ x: e.x1, y: e.y1 }), q = t({ x: e.x2, y: e.y2 }), d = (x, y) => (x - w.x1) * -u.y + (y - w.y1) * u.x; if (Math.abs(p - q) < 0.02 && d(e.x1, e.y1) * d(e.x2, e.y2) < 0) ocupat.push([p - 0.08, p + 0.08]); }
  }
  let bun = [0, 0], de = 0; for (const [i, j] of [...ocupat.sort((a, b) => a[0] - b[0]), [L, L]].map(o => o.map(t => Math.max(0, Math.min(L, t))))) { if (i - de > bun[1] - bun[0] + 0.01) bun = [de, i]; de = Math.max(de, j); }
  const m = ocupat.length ? (bun[0] + bun[1]) / 2 : L / 2; return { x: w.x1 + u.x * m, y: w.y1 + u.y * m };
}
const unghiText = u => { let g = Math.atan2(u.y, u.x) * 180 / Math.PI; if (g > 90.1) g -= 180; if (g <= -89.9) g += 180; return g; };

function simbol(ctx, X, Y, S, f, e, sel, text, cos) {
  const { u, n } = axe(e), P = (p, q) => ({ x: e.x1 + u.x * p + n.x * q, y: e.y1 + u.y * p + n.y * q });
  const poli = (pts, umplut, cul = NEGRU, g = 1.6) => { ctx.beginPath(); pts.forEach(([p, q], i) => { const r = P(p, q); i ? ctx.lineTo(X(r.x), Y(r.y)) : ctx.moveTo(X(r.x), Y(r.y)); }); ctx.closePath(); if (umplut) { ctx.fillStyle = umplut; ctx.fill(); } ctx.strokeStyle = cul; ctx.lineWidth = g * f; ctx.stroke(); };
  const drept = (p, q, jx, jy, umplut, g) => poli([[p - jx, q - jy], [p + jx, q - jy], [p + jx, q + jy], [p - jx, q + jy]], umplut, NEGRU, g);
  const cerc = (p, q, r, umplut, g = 1.2) => { const c = P(p, q); ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), r * S, 0, 7); if (umplut) { ctx.fillStyle = umplut; ctx.fill(); } ctx.strokeStyle = NEGRU; ctx.lineWidth = g * f; ctx.stroke(); };
  const seg = (p, q, r, s, cul = NEGRU, g = 1.6) => { const a = P(p, q), b = P(r, s); ctx.beginPath(); ctx.moveTo(X(a.x), Y(a.y)); ctx.lineTo(X(b.x), Y(b.y)); ctx.strokeStyle = cul; ctx.lineWidth = g * f; ctx.stroke(); };
  const fond = sel ? '#ffe588' : '#fff', et = (t, p, q, m = 0.18) => { const c = P(p, q); text(t, c.x, c.y, m, NEGRU, 'center', 0, false); };
  switch (e.simbol) {
    case 'CT':
      if (cos) { poli([[-0.06, -0.17], [0.06, -0.17], [0.06, -0.17 - cos], [-0.06, -0.17 - cos]], '#fff'); cerc(0, -0.17 - cos, 0.06, '#fff'); }
      drept(0, 0, 0.22, 0.17, fond); et('CT', 0, 0); break;
    case 'MG':
      drept(0, 0, 0.3, 0.3, fond);
      for (const [p, q] of [[-.13, -.15], [.13, -.15], [-.13, .09], [.13, .09]]) { cerc(p, q, 0.085); cerc(p, q, 0.045); }
      for (const k of [-.14, 0, .14]) cerc(k, 0.25, 0.022, NEGRU); break;
    case 'Conv': drept(0, 0, 0.3, 0.09, fond); { const c = P(0, 0.24); text('Conv', c.x, c.y, 0.18); } break;
    case 'Arz': cerc(0, 0, 0.18, fond, 1.6); et('Arz', 0, 0, 0.15); break;
    case 'Contor': drept(0, 0, 0.15, 0.2, fond); drept(0, 0.07, 0.09, 0.05); et(e.marime || 'G4', 0, -0.1, 0.12); if (e.pasant) { const v = Math.abs(u.y) > 0.7; text('Pasant', e.x1 + (v ? 0.55 : 0), e.y1 + (v ? 0 : 0.36), 0.17); } break;
    case 'PRM': case 'PM': {
      // Punctul simbolului e ieșirea din cutie, pe latura din dreapta: de acolo pleacă instalația.
      const lat = e.simbol === 'PRM' ? 0.6 : 0.4, cx = -lat, cy = -0.22;
      drept(cx, cy, lat, 0.35, fond, 2);
      const kx = e.simbol === 'PRM' ? cx + 0.24 : cx + 0.08;
      drept(kx, cy - 0.08, 0.15, 0.2, '#fff'); et(e.marime || 'G4', kx, cy - 0.13, 0.12);
      if (e.simbol === 'PRM') { cerc(cx - 0.26, cy - 0.06, 0.15, '#fff'); poli([[cx - .41, cy - .06], [cx - .11, cy - .06], [cx - .16, cy - .17], [cx - .26, cy - .21], [cx - .36, cy - .17]], NEGRU, NEGRU, 0.5); }
      seg(kx + 0.09, cy + 0.12, kx + 0.09, 0, ROSU, 2.2); seg(kx + 0.09, 0, 0, 0, ROSU, 2.2);
      const c = P(cx, cy + 0.5); text(e.text || e.simbol, c.x, c.y, 0.2); break;
    }
    case 'Coloana': cerc(0, 0, 0.09, NEGRU); if (sel) cerc(0, 0, 0.16, null, 3); text(e.text || 'Coloană', e.x1, e.y1 + 0.28, 0.18); break;
    case 'Niv': cerc(0, 0, 0.13, fond); seg(-.08, -.08, .08, .08, ROSU, 2); seg(.08, .08, .01, .08, ROSU, 2); seg(.08, .08, .08, .01, ROSU, 2); text('Urcare', e.x1, e.y1 + 0.28, 0.17); break;
    case 'IP': case 'EP': {
      if (sel) seg(0, -0.24, 0, 0.24, '#ffc917', 9);
      seg(0, -0.22, 0, 0.22, NEGRU, 2.4); for (let k = -2; k <= 2; k++) seg(0, k * 0.09, 0.09, k * 0.09 - 0.06, NEGRU, 1);
      const c = P(0, 0.4), d = P(0, -0.4), l = P(0.9, 0.3), r = P(-0.9, -0.3); text(e.simbol === 'IP' ? 'intră în pământ' : 'iese din pământ', c.x, c.y, 0.17, NEGRU, 'center', 0, true, [d, l, r]); break;
    }
    default: cerc(0, 0, 0.16, fond); text(e.text || e.simbol, e.x1, e.y1 + 0.3, 0.18);
  }
  if (e.nota) text(e.nota, e.x1, e.y1 - 0.5, 0.16, '#59646b');
}
