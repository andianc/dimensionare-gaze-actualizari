import * as G from './geom.js';
import * as C from './camere.js';
import { deseneaza, locSemn, nr } from './desen.js';
import * as D from './date.js';
import { construiestePdf } from './pdf.js';
import { Harta } from './harta.js';
import { paginaDeviz, preturi } from './deviz.js';

const $ = id => document.getElementById(id);
/** Element HTML: h('button', {class:'x', onclick}, 'text' sau alte elemente). Textele nu se citesc niciodată ca HTML. */
function h(tip, at = {}, ...copii) {
  const e = document.createElement(tip);
  for (const [k, v] of Object.entries(at)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v);
  e.append(...copii.flat().filter(c => c != null && c !== false)); return e;
}
const numar = t => { const v = parseFloat(String(t).replace(',', '.')); return Number.isFinite(v) ? v : null; };
let f = null, niv = 0, sel = null, unealta = null, inceput = null, ghid = null, lupa = null;
let inapoi = [], inainte = [], ver = 0, ultimulPerete = null, camera = null;
let probleme = null, verificat = '', ceasVerificare, evid = null; // problemele schiței (null = neverificată) și locul celei deschise
let cam = null; // camera aleasă pentru mutare: un punct din mijlocul ei
const elem = () => f.niveluri[niv].elemente;
const ales = () => elem().find(e => e.id === sel) || null;

let ceasMesaj; function spune(t, ms = 3500) { $('mesaj').textContent = t; $('mesaj').hidden = false; clearTimeout(ceasMesaj); ceasMesaj = setTimeout(() => $('mesaj').hidden = true, ms); }

// ------------------------- lista fișelor -------------------------
async function arataLista() {
  f = null; inchideFoaia(); $('fisa').hidden = true; $('lista').hidden = false;
  const l = await D.fise(); $('gol').hidden = l.length > 0; $('fise').hidden = !l.length;
  $('fise').replaceChildren(...l.map(x => h('li', {}, h('button', { onclick: () => deschide(x.id) }, h('b', {}, numeFisa(x)), h('span', {}, [x.client && x.adresa ? x.adresa : '', new Date(x.modificat).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' }), x.poze.length ? (x.poze.length === 1 ? 'o poză' : `${x.poze.length} poze`) : ''].filter(Boolean).join(' · '))))));
}
const numeFisa = x => x.client || x.adresa || 'Fișă fără nume';
async function deschide(id) {
  f = await D.fisa(id); if (!f) return arataLista();
  niv = 0; sel = cam = probleme = null; verificat = ''; inapoi = []; inainte = [];
  $('lista').hidden = true; $('fisa').hidden = false; pagina('plan'); incadreaza();
}
$('noua').onclick = async () => { const x = D.fisaNoua(); await D.salveaza(x); navigator.storage?.persist?.(); deschide(x.id); };
$('inapoi').onclick = async () => { await salveazaAcum(); arataLista(); };

const PAGINI = { plan: 'Plan', date: 'Date', loc: 'Loc', poze: 'Poze', deviz: 'Deviz' };
$('fisa').querySelector('nav').replaceChildren(...Object.entries(PAGINI).map(([k, t]) => h('button', { role: 'tab', 'data-p': k, onclick: () => pagina(k) }, t)));
function pagina(p) {
  inchideFoaia(); lasaUnealta(); sel = cam = null; $('titlu').textContent = numeFisa(f);
  for (const k in PAGINI) $(k).hidden = k !== p;
  $('trimite').hidden = p === 'deviz'; // aici se trimite devizul: fișa, cu toate datele ei, nu trebuie să ajungă la client din greșeală
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b.dataset.p === p));
  if (p === 'plan') { masoara(); arata(); } if (p === 'date') paginaDate(); if (p === 'loc') paginaLoc(); if (p === 'poze') paginaPoze(); if (p === 'deviz') deviz();
}

// ------------------------- salvare, anulare -------------------------
let ceasSalvare; const salveaza = () => { clearTimeout(ceasSalvare); ceasSalvare = setTimeout(salveazaAcum, 400); };
async function salveazaAcum() { clearTimeout(ceasSalvare); if (f) try { await D.salveaza(f); } catch (e) { spune('Fișa nu s-a putut salva în telefon: ' + e.message, 8000); } }
addEventListener('visibilitychange', () => { if (document.hidden) salveazaAcum(); });
const instantaneu = () => JSON.stringify([f.niveluri, niv]);
/** Face o schimbare pe plan, care se poate anula. retraseaza: conducta se recalculează după ea. */
function schimba(ce, retraseaza = false) {
  const vechi = instantaneu(), r = ce();
  if (instantaneu() !== vechi) { inapoi.push(vechi); if (inapoi.length > 80) inapoi.shift(); inainte = []; ver++; salveaza(); if (retraseaza) traseuAutomat(); }
  arata(); return r;
}
function mergiLa(din, spre) { if (!din.length) return; spre.push(instantaneu()); [f.niveluri, niv] = JSON.parse(din.pop()); ver++; cam = null; if (!ales()) { sel = null; inchideFoaia(); } else arataProprietati(); $('stare').hidden = true; salveaza(); arata(); }
$('anuleaza').onclick = () => mergiLa(inapoi, inainte); $('reface').onclick = () => mergiLa(inainte, inapoi);

// ------------------------- vederea -------------------------
const c = $('c'), ctx = c.getContext('2d'); let v = { s: 60, ox: 0, oy: 0, dpr: 1 };
function masoara() { const r = $('plan').getBoundingClientRect(); if (!r.width) return; const d = Math.min(3, devicePixelRatio || 1); const k = d / v.dpr; v.s *= k; v.ox *= k; v.oy *= k; v.dpr = d; c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
new ResizeObserver(() => { if (f && !$('plan').hidden) { masoara(); arata(); } }).observe($('plan'));
const spreMetri = e => { const r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) * v.dpr - v.ox) / v.s, y: (v.oy - (e.clientY - r.top) * v.dpr) / v.s }; };
const raza = pxl => pxl * v.dpr / v.s;
function incadreaza(m = 1.5) {
  masoara(); const b = G.cutie(elem()), L = c.width, H = c.height;
  if (!b) { v.s = 48 * v.dpr; v.ox = L / 2 - 2 * v.s; v.oy = H / 2 + 1.5 * v.s; }
  else { const l = b.x2 - b.x1 + 2 * m, i = b.y2 - b.y1 + 2 * m, jos = 84 * v.dpr, sus = 60 * v.dpr; v.s = Math.min(L / l, (H - jos - sus) / i, 130 * v.dpr); v.ox = L / 2 - (b.x1 + b.x2) / 2 * v.s; v.oy = sus + (H - jos - sus) / 2 + (b.y1 + b.y2) / 2 * v.s; }
  arata();
}
$('incadreaza').onclick = () => incadreaza();
let cerut = false; const arata = () => { if (!cerut) { cerut = true; requestAnimationFrame(() => { cerut = false; if (f && !$('plan').hidden) desen(); }); } };
function desen() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const lista = ghid?.lista || (ghid?.elemente ? [...elem(), ...ghid.elemente] : elem()), aleasa = ghid?.camera || (cam && cameraAleasa());
  deseneaza(ctx, v, lista, { grila: true, cote: true, selectat: sel, poze: pozeNivel(), probleme: semne(), evid, camera: aleasa?.r, distante: aleasa?.d });
  const X = x => v.ox + x * v.s, Y = y => v.oy - y * v.s, d = v.dpr;
  if (ghid?.p) {
    ctx.strokeStyle = '#1c62c4'; ctx.lineWidth = d; ctx.setLineDash([5 * d, 5 * d]);
    for (const q of [ghid.p.rx, ghid.p.ry]) if (q) { ctx.beginPath(); ctx.moveTo(X(q.x), Y(q.y)); ctx.lineTo(X(ghid.p.x), Y(ghid.p.y)); ctx.stroke(); }
    ctx.setLineDash([]); ctx.lineWidth = 2.5 * d; ctx.beginPath(); ctx.arc(X(ghid.p.x), Y(ghid.p.y), ghid.p.fel ? 9 * d : 5 * d, 0, 7); ctx.stroke();
  }
  // Lupa: ce e sub deget se vede mărit în colțul de sus.
  if (lupa) {
    const R = 62 * d, cx = lupa.x > c.width / 2 ? R + 10 * d : c.width - R - 10 * d, cy = R + 76 * d, m = 1.5, w = R / m;
    const copie = desen.tampon ??= document.createElement('canvas'); copie.width = copie.height = Math.round(2 * w);
    copie.getContext('2d').drawImage(c, lupa.x - w, lupa.y - w, 2 * w, 2 * w, 0, 0, copie.width, copie.height);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip(); ctx.drawImage(copie, cx - R, cy - R, 2 * R, 2 * R); ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.strokeStyle = '#14191d'; ctx.lineWidth = 3 * d; ctx.stroke();
  }
  verificaSchita(); const np = probleme?.length; $('probleme').hidden = !np || !!unealta; if (np) { $('probleme').textContent = np === 1 ? 'O problemă' : `${np} probleme`; $('probleme').classList.toggle('grav', probleme.some(p => p.grav)); }
  $('anuleaza').disabled = !inapoi.length; $('reface').disabled = !inainte.length;
  $('nivel').textContent = f.niveluri[niv].nume + (f.niveluri.length > 1 ? ' ▾' : '');
}
// ------------------------- verificarea schiței -------------------------
/** După fiecare schimbare, când planul stă pe loc, schița se verifică cu regulile programului. */
function verificaSchita() {
  if (prins || asteapta) return; const cheie = [f.id, ver, f.structura, f.geamuri, f.tipImobil].join('|'); if (cheie === verificat) return;
  verificat = cheie; clearTimeout(ceasVerificare);
  if (!f.niveluri.some(n => n.elemente.some(e => G.CONSUMATORI.includes(e.simbol)))) { probleme = []; return; }
  ceasVerificare = setTimeout(() => {
    if (!f || verificat !== cheie) return; if (asteapta || prins) { verificat = ''; return; }
    const nr = 'v' + ++nrCerere; cereri.set(nr, r => { if (!f || verificat !== cheie) return; probleme = r.reusit ? r.probleme : null; arata(); });
    porneste().postMessage({ nr, proiect: JSON.stringify(D.inPgaz(f)) });
  }, 500);
}
/** Un singur semn pe încăpere, roșu dacă măcar o problemă a ei e o greșeală. */
function semne() {
  const g = new Map(); for (const p of probleme || []) if (p.nivel === niv) { const k = p.inchis ? p.contur.join() : `${p.x};${p.y}`, s = g.get(k); if (s) { s.lista.push(p); s.grav ||= p.grav; } else g.set(k, { x: p.x, y: p.y, grav: p.grav, lista: [p] }); }
  return [...g.values()];
}
const perechi = l => l.reduce((r, x, i) => (i % 2 ? r.at(-1).y = x : r.push({ x }), r), []);
const semn = p => h('span', { class: 'semn' + (p.grav ? ' grav' : ''), 'aria-hidden': 'true' }, '!');
function foaieProbleme(l = probleme || []) {
  if (!l.length) return; const toate = l.length === probleme?.length;
  foaie([h('div', { class: 'cap' }, h('b', {}, 'De rezolvat pe plan'), h('button', { 'aria-label': 'Închide', onclick: () => inchideFoaia() }, '✕')),
    toate && h('p', { class: 'nota' }, 'După NTPEE, cu regulile programului. Atinge una ca să vezi locul ei.'),
    h('ul', { class: 'probleme' }, l.map(p => h('li', {}, h('button', { onclick: () => arataProblema(p) }, semn(p), h('span', {}, (f.niveluri.length > 1 ? f.niveluri[p.nivel].nume + '. ' : '') + p.text)))))]);
}
function arataProblema(p) {
  sel = cam = null; if (niv !== p.nivel) { inchideFoaia(); niv = p.nivel; $('stare').hidden = true; incadreaza(); }
  foaie([h('div', { class: 'cap' }, h('b', {}, p.grav ? 'De rezolvat' : 'De verificat'), h('button', { 'aria-label': 'Închide', onclick: () => inchideFoaia() }, '✕')), h('p', {}, p.text),
    probleme?.length > 1 && h('button', { class: 'simplu', style: 'width:100%', onclick: () => foaieProbleme() }, `Toate problemele (${probleme.length})`)], { props: true });
  const puncte = perechi(p.contur); evid = puncte.length ? { puncte, inchis: p.inchis } : null;
  const loc = (puncte.length ? puncte : [p]).map(q => ({ tip: 'text', x1: q.x, y1: q.y })); tineInVedere(loc); arata();
}
$('probleme').onclick = () => foaieProbleme();

const pozeNivel = () => f.poze.map((p, i) => ({ ...p, nr: i + 1 })).filter(p => (p.nivel ?? 0) === niv);

// ------------------------- degetele -------------------------
const degete = new Map(); let prins = null, ciupit = null;
// Stylusul are întâietate: mâna sprijinită pe ecran nu desenează și nu mută nimic; cu două degete planul se mută și se mărește oricând.
let stylus = 0; const eStylus = e => e.pointerType === 'pen' && !!(stylus = Date.now());
const palma = e => e.pointerType === 'touch' && (Math.max(e.width || 0, e.height || 0) > 60 || [...degete.values()].some(q => q.pointerType === 'pen'));
function renunta() { if (prins?.vechi) [f.niveluri, niv] = JSON.parse(prins.vechi); if (prins?.cam) cam = mijloc(prins.cam.r); prins = ciupit = ghid = lupa = inceput = null; }
// Fără asta, pe iPad scrierea de mână a sistemului poate înghiți liniile scurte trase cu stylusul.
c.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
c.addEventListener('pointerdown', e => {
  if (palma(e)) return; if (eStylus(e) && degete.size) { renunta(); degete.clear(); }
  c.setPointerCapture(e.pointerId); degete.set(e.pointerId, e);
  if (degete.size === 2) { renunta(); ciupit = ciupitura(); arata(); return; }
  if (degete.size > 2 || (e.pointerType === 'touch' && Date.now() - stylus < 1500)) return;
  const p = spreMetri(e); prins = { e, p, mutat: false };
  if (unealta) incepe(p, e);
  else if (cam) { const a = cameraAleasa(); if (a && C.contine(a.r, p, Math.max(0.15, raza(14)))) prins.cam = a; }
  else { const el = ales(); if (el && loveste(p, [el])) prins.el = el; }
});
c.addEventListener('pointermove', e => {
  eStylus(e); if (!degete.has(e.pointerId)) return; const ultim = degete.get(e.pointerId); degete.set(e.pointerId, e);
  if (degete.size === 2 && ciupit) { const n = ciupitura(), r = c.getBoundingClientRect(), k = Math.max(8 * v.dpr, Math.min(400 * v.dpr, v.s * n.d / ciupit.d)) / v.s, mx = (n.x - r.left) * v.dpr, my = (n.y - r.top) * v.dpr, ax = (ciupit.x - r.left) * v.dpr, ay = (ciupit.y - r.top) * v.dpr; v.ox = mx - (ax - v.ox) * k; v.oy = my - (ay - v.oy) * k; v.s *= k; ciupit = n; arata(); return; }
  if (!prins) return;
  if (!prins.mutat && Math.hypot(e.clientX - prins.e.clientX, e.clientY - prins.e.clientY) < 9) return;
  prins.mutat = true; const p = spreMetri(e);
  if (unealta) { arataLupa(e); continua(p); arata(); return; }
  if (prins.cam) { trageCamera(p); arata(); return; }
  if (prins.el) { arataLupa(e); trage(p); arata(); return; }
  v.ox += (e.clientX - ultim.clientX) * v.dpr; v.oy += (e.clientY - ultim.clientY) * v.dpr; arata();
});
function arataLupa(e) { if (e.pointerType !== 'touch') return; const r = c.getBoundingClientRect(); lupa = { x: (e.clientX - r.left) * v.dpr, y: (e.clientY - r.top) * v.dpr }; }
const ciupitura = () => { const [a, b] = [...degete.values()]; return { d: Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
const ridica = e => {
  eStylus(e); if (!degete.delete(e.pointerId)) return; ciupit = null; lupa = null;
  const a = prins; prins = null; if (!a) { arata(); return; }
  const p = spreMetri(e);
  if (e.type === 'pointercancel') { prins = a; renunta(); arata(); return; }
  if (unealta) termina(p, a.mutat);
  else if (a.cam && a.mutat) lasaCamera(a);
  else if (a.el && a.mutat) lasa(a);
  else if (!a.mutat) { const poza = pozeNivel().find(q => q.x !== undefined && Math.hypot(q.x - p.x, q.y - p.y) < raza(18)); const s = !sel && !cam && semne().find(q => { const l = locSemn(q, v); return Math.hypot(l.x - p.x, l.y - p.y) < raza(20); }); if (s) s.lista.length > 1 ? foaieProbleme(s.lista) : arataProblema(s.lista[0]); else if (poza && !sel) foaiePoza(poza.id); else atinge(p, e); }
  arata();
};
c.addEventListener('pointerup', ridica); c.addEventListener('pointercancel', ridica);
c.addEventListener('wheel', e => { e.preventDefault(); const r = c.getBoundingClientRect(), k = e.deltaY < 0 ? 1.15 : 1 / 1.15, x = (e.clientX - r.left) * v.dpr, y = (e.clientY - r.top) * v.dpr; v.ox = x - (x - v.ox) * k; v.oy = y - (y - v.oy) * k; v.s *= k; arata(); }, { passive: false });

// Într-o cameră se așteaptă puțin după prima atingere: a doua, imediat, alege camera pentru mutare.
let atins = null;
function atinge(p, e) {
  const dublu = atins && Date.now() - atins.t < 420 && Math.hypot(e.clientX - atins.x, e.clientY - atins.y) < 36; clearTimeout(atins?.ceas); atins = null;
  const r = C.camere(elem()).find(q => C.contine(q, p));
  if (dublu && r) { if (r.dreptunghi) alegeCamera(r); else spune('Se pot muta doar camerele dreptunghiulare.'); return; }
  const el = loveste(p, elem()), acum = () => { if (cam && r && C.contine(r, cam)) return; selecteaza(el); };
  if (!r || el?.tip === 'simbol') return acum();
  const x = f.id, n = niv, plan = ver; atins = { t: Date.now(), x: e.clientX, y: e.clientY, ceas: setTimeout(() => { if (f?.id === x && niv === n && ver === plan && !unealta && !$('plan').hidden) acum(); }, 300) };
}

/** Elementul de sub deget; cele mici au întâietate față de pereți. */
function loveste(p, lista) {
  const pr = raza(20);
  const fel = [
    [e => e.tip === 'simbol' || e.tip === 'punct_traseu', e => { let q = { x: e.x1, y: e.y1 }, m = 0.2; if (e.simbol === 'PRM' || e.simbol === 'PM') { const { u, n } = G.axe(e), l = e.simbol === 'PRM' ? 0.6 : 0.4; q = { x: e.x1 - u.x * l - n.x * 0.22, y: e.y1 - u.y * l - n.y * 0.22 }; m = 0.5; } return Math.max(0, Math.hypot(p.x - q.x, p.y - q.y) - m); }],
    [e => e.tip === 'text', e => Math.max(0, Math.abs(p.x - e.x1) - e.text.length * 0.07) + Math.max(0, Math.abs(p.y - e.y1) - 0.12)],
    [e => e.tip === 'conducta' || e.tip === 'cota' || G.eGol(e), e => G.distanta(p, e) + (G.eGol(e) ? raza(4) : 0)], [e => e.tip === 'perete' || e.tip === 'gard', e => Math.max(0, G.distanta(p, e) - (e.grosime || 0) / 2)]];
  for (const [care, d] of fel) { const g = lista.filter(care).map(e => ({ e, d: d(e) })).filter(x => x.d < pr).sort((a, b) => a.d - b.d)[0]; if (g) return g.e; }
  return null;
}

// ------------------------- mutarea elementului selectat -------------------------
function trage(p) {
  if (!prins.vechi) prins.vechi = instantaneu();
  else [f.niveluri, niv] = JSON.parse(prins.vechi);
  const e = ales(), l = elem(); prins.el = e; if (!e) return; const dx = p.x - prins.p.x, dy = p.y - prins.p.y, g = q => Math.round(q * 20) / 20;
  if (G.eGol(e)) { const w = G.peretele(p, l, 1) || G.pereteleGolului(e, l); if (w) G.aseazaGol(e, w, p); return; }
  if (e.tip === 'gard' || e.tip === 'cota') {
    const k = Math.hypot(prins.p.x - e.x1, prins.p.y - e.y1) < raza(28) ? 1 : Math.hypot(prins.p.x - e.x2, prins.p.y - e.y2) < raza(28) ? 2 : 0;
    if (k) { const q = G.atrage(p, l, raza(18), e); ghid = { p: q }; e['x' + k] = G.r4(q.x); e['y' + k] = G.r4(q.y); }
    else for (const i of [1, 2]) { e['x' + i] = G.r4(e['x' + i] + g(dx)); e['y' + i] = G.r4(e['y' + i] + g(dy)); }
    return;
  }
  if (e.tip === 'perete') { const b = C.pregateste(l), q = C.laturaPeretelui(b, e); if (q) { const k = q.s === 'st' || q.s === 'dr' ? dx : dy, n = C.mutaLatura(b.rooms, q.i, q.s, g(k)); prins.schita = n ? puneCamere(b, n, {}, prins.schita) : reia(prins.schita); return; } }
  if (e.tip === 'perete' || e.tip === 'conducta') { const u = G.unitar(e), n = { x: -u.y, y: u.x }, d = g(dx * n.x + dy * n.y); G.mutaLinie(l, e, n.x * d, n.y * d); return; }
  e.x1 = G.r4(e.x1 + dx); e.y1 = G.r4(e.y1 + dy);
}
// ------------------------- camerele -------------------------
const inlocuieste = l => { const e = elem(); e.length = 0; e.push(...l); };
const reia = schita => { if (schita) inlocuieste(JSON.parse(schita)); return schita; };
/** Pune pe plan camerele noi, dacă fiecare rămâne întreagă; altfel rămâne ultima schiță bună. */
function puneCamere(b, rooms, o = {}, inainte = null) {
  const l = C.construieste(b, rooms, o); if (!C.curat(rooms, l)) return reia(inainte);
  inlocuieste(l); return JSON.stringify(l);
}
/** Camera aleasă: locul ei, schița pregătită și distanțele până la colțurile vecinelor. */
function cameraAleasa() {
  if (cameraAleasa.ver === ver && cameraAleasa.cam === cam && cameraAleasa.l === elem() && !prins?.cam) return cameraAleasa.r;
  const b = C.pregateste(elem()), i = b.rooms.findIndex(r => C.contine(r, cam)); const r = i < 0 ? null : { b, i, r: b.rooms[i], d: C.distante(b.rooms, i) };
  Object.assign(cameraAleasa, { ver, cam, l: elem(), r }); return r;
}
const mijloc = r => ({ x: (r.x1 + r.x2) / 2, y: (r.y1 + r.y2) / 2 });
const numeCamera = r => C.numele(r, elem())?.text || 'Cameră';
function alegeCamera(r) { $('mesaj').hidden = true; sel = null; cam = mijloc(r); arataCamera(); tineInVedere([{ tip: 'cota', x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 }, { tip: 'cota', x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 }]); arata(); }
function trageCamera(p) {
  const a = prins.cam; if (!prins.vechi) prins.vechi = instantaneu(); else [f.niveluri, niv] = JSON.parse(prins.vechi);
  const altele = a.b.rooms.filter((_, i) => i !== a.i), o = a.r, dx = p.x - prins.p.x, dy = p.y - prins.p.y, m = C.asaza({ ...o, x1: o.x1 + dx, x2: o.x2 + dx, y1: o.y1 + dy, y2: o.y2 + dy }, altele, raza(22), a.b.libere);
  let schita = null; const n = a.b.rooms.slice(); n[a.i] = m.r;
  if (m.bun) { schita = puneCamere(a.b, n, { mutata: a.i, faraConducte: true }); if (schita) Object.assign(prins, { schita, bune: n }); }
  if (!schita) reia(prins.schita);
  const bune = prins.bune || a.b.rooms; ghid = { camera: { r: bune[a.i], d: C.distante(bune, a.i) } }; cam = mijloc(bune[a.i]);
}
function lasaCamera(a) {
  ghid = null; if (a.bune) { inapoi.push(a.vechi); inainte = []; ver++; salveaza(); traseuAutomat(); }
  arataCamera();
}
/** O schimbare scrisă în foaia camerei; dacă nu încape, planul rămâne cum era. */
function schimbaCamere(b, rooms, o, i = o.mutata) {
  if (!rooms) return spune('Nu încape: ar ajunge peste altă cameră.');
  let pus = null; schimba(() => { pus = puneCamere(b, rooms, { ...o, faraConducte: true }); }, true);
  if (!pus) spune('Nu încape: ar ajunge peste altă cameră.'); else if (i >= 0 && cam) cam = mijloc(rooms[i]);
}
const CAPETE = { sus: 'sus', jos: 'jos', st: 'în stânga', dr: 'în dreapta' };
function arataCamera() {
  const a = cam && cameraAleasa(); if (!a) { cam = null; return inchideFoaia(); }
  const { b, i, r } = a, gata = () => { arataCamera(); arata(); }, camp = (t, val, pune, o) => campNumar(t, val, x => { pune(x); gata(); }, o);
  const lung = Math.max(0, ...a.d.map(q => q.ating)), vecina = a.d.filter(q => q.ating === lung).slice(0, 2);
  foaie([
    h('div', { class: 'cap' }, h('b', {}, numeCamera(r)), h('button', { class: 'rosu', onclick: () => stergeCamera(a) }, 'Șterge'), h('button', { 'aria-label': 'Închide', onclick: () => selecteaza(null) }, '✕')),
    h('p', { class: 'nota' }, 'Trage camera pe plan sau mut-o cu 10 cm:'),
    h('div', { class: 'rand sageti' }, [['←', 'stânga', 'x', -1], ['↑', 'sus', 'y', 1], ['↓', 'jos', 'y', -1], ['→', 'dreapta', 'x', 1]].map(([semn, spre, k, d]) => { const nou = C.pas(b, i, k, d); return h('button', { class: 'simplu', disabled: !nou, 'aria-label': 'Mută 10 cm spre ' + spre, onclick: () => { const n = b.rooms.slice(); n[i] = nou; schimbaCamere(b, n, { mutata: i }); gata(); } }, semn); })),
    h('div', { class: 'campuri' },
      camp('Lungime ↔ interior (m)', r.x2 - r.x1, x => schimbaCamere(b, C.impinge(b.rooms, i, 'dr', x - (r.x2 - r.x1)), {}, i), { min: 0.5 }), camp('Lățime ↕ interior (m)', r.y2 - r.y1, x => schimbaCamere(b, C.impinge(b.rooms, i, 'sus', x - (r.y2 - r.y1)), {}, i), { min: 0.5 }),
      vecina.reverse().map(q => camp(`Colț ${CAPETE[q.capat]}, față de ${numeCamera(b.rooms[q.j])} (m)`, Math.abs(q.val), x => {
        // Se păstrează partea în care trece camera; de la colțuri aliniate, camera iese în afară.
        const nou = q.val < 0 ? -x : x, d = (nou - q.val) * (q.capat === 'sus' || q.capat === 'dr' ? 1 : -1), k = q.capat === 'sus' || q.capat === 'jos' ? 'y' : 'x', n = b.rooms.slice(); n[i] = { ...r, [k + '1']: G.r4(r[k + '1'] + d), [k + '2']: G.r4(r[k + '2'] + d) };
        schimbaCamere(b, n.some((z, j) => j !== i && C.sePeste(z, n[i])) ? null : n, { mutata: i });
      })))
  ], { props: true });
}
function stergeCamera({ b, i, r }) {
  const nume = C.numele(r, elem()), pastrate = b.rooms.map((_, j) => j).filter(j => j !== i);
  // Pereții comuni rămân ai camerelor vecine și redevin exteriori.
  const goluri = new Map([...b.goluri].map(([g, de]) => [g, de.filter(q => q.i !== i).map(q => ({ ...q, i: pastrate.indexOf(q.i) }))])), afara = [...goluri].filter(([, de]) => !de.length).map(([g]) => g);
  const c = { ...b, elemente: b.elemente.filter(e => e !== nume && !afara.includes(e)), rooms: pastrate.map(j => b.rooms[j]), laturi: pastrate.map(j => b.laturi[j]), goluri: new Map([...goluri].filter(([, de]) => de.length)), inauntru: new Map([...b.inauntru].map(([e, l]) => [e, l.filter(j => j !== i).map(j => pastrate.indexOf(j))]).filter(([, l]) => l.length)) };
  schimba(() => inlocuieste(C.construieste(c, c.rooms, { faraConducte: true })), true); selecteaza(null);
}
/** Numele schimbat în «Balcon» (sau din el) schimbă și grosimea pereților și distanța față de cameră. */
function schimbaNumele(e, text) {
  const l = elem(), b = C.pregateste(l), i = b.rooms.findIndex(r => C.contine(r, { x: e.x1, y: e.y1 })), balcon = C.eBalcon(text); e.text = text;
  if (i < 0 || !!b.rooms[i].balcon === balcon) return;
  const r = { ...b.rooms[i], balcon }, n = b.rooms.slice(), m = C.asaza(r, n.filter((_, j) => j !== i), 0.3, b.libere); n[i] = m.bun ? m.r : r; puneCamere(b, n, { mutata: i });
}

function lasa(a) {
  ghid = null; if (!a.vechi) return; const e = ales(); if (e) asaza(e);
  inapoi.push(a.vechi); inainte = []; ver++; salveaza();
  if (e && (e.tip === 'perete' || G.eGol(e) || e.tip === 'simbol' || e.tip === 'punct_traseu')) traseuAutomat();
  if (e) arataProprietati();
}
/** Lungimea scrisă la un perete de cameră schimbă camera; vecinele se mută întregi, cu mărimile lor. */
function lungimePerete(e, L, d) {
  const b = C.pregateste(elem()), q = C.laturaPeretelui(b, e); if (!q) return G.schimbaLungimea(elem(), e, L);
  const n = C.impinge(b.rooms, q.i, C.capatul(q.s), d); if (!n || !puneCamere(b, n)) spune('Nu încape: ar ajunge peste altă cameră.');
}
/** Grosimea nouă nu schimbă camerele: peretele exterior crește în afară, cel comun depărtează vecina. */
function grosimePeretelui(e, x) {
  const b = C.pregateste(elem()), q = C.laturaPeretelui(b, e); if (!q) return false; const veche = e.grosime, comun = C.vecine(b.rooms, q.i, q.s).length && b.laturi[q.i][q.s].find(o => o.w === e)?.comun;
  if (comun && x > 0.5) { spune('Peretele dintre două camere poate avea cel mult 50 cm.'); return true; }
  const n = comun ? C.impinge(b.rooms, q.i, q.s, (q.s === 'dr' || q.s === 'sus' ? 1 : -1) * (x - veche), true) : b.rooms; if (!comun) e.grosime = x;
  if (!n || !puneCamere(b, n)) { e.grosime = veche; spune('Nu încape: ar ajunge peste altă cameră.'); } return true;
}
const EVACUARE_IN_CAMERA = 'Evacuarea gazelor ar da în altă cameră. Pune centrala la un perete exterior.';
/** Unde ajunge un simbol lăsat pe plan: aparatul la perete, semnul de pământ pe conductă, intrarea în axul peretelui. */
function asaza(e) {
  const l = elem();
  if (e.simbol === 'CT' || e.simbol === 'MG') { if (!G.lipesteDePerete(e, l)) delete e.spatiuSpate; if (e.simbol === 'CT' && C.evacuareInCamera(e, l)) spune(EVACUARE_IN_CAMERA); }
  if (e.simbol === 'IP' || e.simbol === 'EP') { if (G.peConducta(e, l)) G.aranjeazaConducte(l); }
  if (e.pasant) G.peConducta(e, l, 0.7);
  if (e.tip === 'punct_traseu' && e.text === G.INTRARE) { const w = G.peretele({ x: e.x1, y: e.y1 }, l, 1.5); if (w) { const q = G.proiectie({ x: e.x1, y: e.y1 }, w); e.x1 = G.r4(q.x); e.y1 = G.r4(q.y); } }
}

// ------------------------- uneltele -------------------------
const SIMB = (simbol, nume, plus = {}) => ({ nume, simbol, el: { tip: 'simbol', simbol, unghi: 0, ...plus }, indiciu: `Atinge locul: ${nume}` });
const UNELTE = {
  camera: { nume: 'Cameră', indiciu: 'Atinge lângă un perete sau trage un dreptunghi', el: { tip: 'camera' } },
  perete: { nume: 'Perete', indiciu: 'Trage cu degetul de la un capăt la altul', linie: { tip: 'perete', grosime: 0.3 } },
  usa: { nume: 'Ușă', indiciu: 'Atinge peretele în care e ușa', gol: { tip: 'usa', inaltimeGol: 0 }, latime: 0.9 },
  fereastra: { nume: 'Geam', indiciu: 'Atinge peretele în care e geamul', gol: { tip: 'fereastra', inaltimeGol: 1.2 }, latime: 1.2 },
  PRM: SIMB('PRM', 'PRM', { marime: 'G4' }), Contor: SIMB('Contor', 'Contor', { marime: 'G4' }), Coloana: SIMB('Coloana', 'Coloană bloc'),
  Pasant: { ...SIMB('Contor', 'Contor pasant', { marime: 'G4', pasant: true }), indiciu: 'Atinge conducta în locul contorului pasant' },
  CT: SIMB('CT', 'Centrală'), MG: SIMB('MG', 'Aragaz'), Conv: SIMB('Conv', 'Convector'), Arz: SIMB('Arz', 'Arzător'),
  intrare: { nume: 'Intrare în imobil', indiciu: 'Atinge peretele pe unde intră conducta', el: { tip: 'punct_traseu', text: G.INTRARE } },
  IP: SIMB('IP', 'Intră în pământ'), EP: SIMB('EP', 'Iese din pământ'),
  punct: { nume: 'Trece pe aici', indiciu: 'Atinge locul prin care trece conducta', el: { tip: 'punct_traseu' } },
  conducta: { nume: 'Conductă de mână', indiciu: 'Trage conducta, porțiune cu porțiune', linie: { tip: 'conducta' } },
  gard: { nume: 'Gard / limită', indiciu: 'Trage pe limita terenului', linie: { tip: 'gard' } },
  cota: { nume: 'Cotă', indiciu: 'Trage între cele două puncte', linie: { tip: 'cota', inaltimeText: 2.5 } },
  text: { nume: 'Text', indiciu: 'Atinge locul textului', el: { tip: 'text', text: 'Text', inaltimeText: 2.5 } },
  poza: { nume: 'Poză aici', indiciu: 'Atinge locul din care faci poza', el: { tip: 'poza' } },
  Niv: SIMB('Niv', 'Urcă la etaj')
};
const GRUPURI = [['Casă și teren', ['camera', 'perete', 'usa', 'fereastra', 'gard', 'cota', 'text', 'poza']], ['Gaz', ['PRM', 'Contor', 'Pasant', 'CT', 'MG', 'Conv', 'Arz', 'intrare', 'punct', 'IP', 'EP', 'conducta', 'Coloana']]];
$('adauga').onclick = () => {
  const grupuri = GRUPURI.map(([t, l]) => [h('div', { class: 'grup' }, t), h('div', { class: 'placi' }, [...l, ...(t === 'Gaz' && f.niveluri.length > 1 ? ['Niv'] : [])].map(k => h('button', { 'data-u': k, onclick: () => alegeUnealta(k) }, imagine(k), UNELTE[k].nume)))]);
  sel = cam = null; foaie([...grupuri.flat()]); arata();
};
/** Pictograma unei unelte: chiar desenul elementului. */
function imagine(k) {
  const q = document.createElement('canvas'); q.width = 156; q.height = 126; const x = q.getContext('2d'), u = UNELTE[k], w = (x1, y1, x2, y2) => ({ tip: 'perete', x1, y1, x2, y2, grosime: 0.16 });
  const d = (l, s = 60) => deseneaza(x, { s, ox: 78, oy: 63, dpr: 2 }, l, { textMinim: 0 });
  if (k === 'camera') d([w(-.9, -.6, .9, -.6), w(.9, -.6, .9, .6), w(.9, .6, -.9, .6), w(-.9, .6, -.9, -.6)]);
  else if (k === 'perete') d([w(-1, 0, 1, 0)]);
  else if (u.gol) d([w(-1.1, -.2, 1.1, -.2), { ...u.gol, grosime: .16, x1: -.5, y1: -.2, x2: .5, y2: -.2 }]);
  else if (k === 'poza') { x.strokeStyle = '#1c62c4'; x.lineWidth = 7; x.lineJoin = 'round'; x.strokeRect(34, 42, 88, 60); x.strokeRect(62, 28, 32, 14); x.beginPath(); x.arc(78, 72, 17, 0, 7); x.stroke(); }
  else if (k === 'text') { x.font = '700 70px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#14191d'; x.fillText('Aa', 78, 66); }
  else if (u.linie) d([{ ...u.linie, x1: -1, y1: 0, x2: 1, y2: 0 }]);
  else if (k === 'IP' || k === 'EP') { d([{ tip: 'conducta', x1: -1, y1: 0, x2: 1, y2: 0 }]); x.strokeStyle = '#14191d'; x.lineWidth = 7; x.lineCap = 'round'; const j = k === 'IP' ? 1 : -1; x.beginPath(); x.moveTo(78, 63 - 42 * j); x.lineTo(78, 63 + 42 * j); x.moveTo(60, 63 + 24 * j); x.lineTo(78, 63 + 42 * j); x.lineTo(96, 63 + 24 * j); x.stroke(); }
  else { const e = { ...u.el, text: u.el.text === G.INTRARE ? '' : u.el.text, x1: 0, y1: 0 }, m = { PRM: [100, .6, .22], Contor: [200, 0, 0], CT: [120, 0, .22], MG: [165, 0, 0], Conv: [180, 0, -.07], Arz: [230, 0, 0], Coloana: [130, 0, -.12], Niv: [230, 0, 0] }[k]; if (m) { e.x1 = m[1]; e.y1 = m[2]; d([e], m[0]); } else d(k === 'Pasant' ? [{ tip: 'conducta', x1: -.6, y1: 0, x2: .6, y2: 0 }, { ...e, pasant: false }] : [w(-1.1, 0, 1.1, 0), { tip: 'conducta', x1: 0, y1: -.9, x2: 0, y2: .9 }, e].slice(k === 'punct' ? 1 : 0), k === 'Pasant' ? 120 : 70); }
  return q;
}
function alegeUnealta(k) {
  inchideFoaia(); sel = cam = null; unealta = k; inceput = ghid = null; ultimulPerete = null;
  $('indiciu').firstElementChild.textContent = UNELTE[k].indiciu; $('indiciu').querySelector('label').hidden = true;
  $('indiciu').lastElementChild.textContent = UNELTE[k].linie ? 'Gata' : 'Renunță';
  $('indiciu').hidden = false; $('adauga').hidden = $('nivel').hidden = $('incadreaza').hidden = $('stare').hidden = true;
  // Contorul și gardul stau în afara casei: planul se micșorează ca să încapă locul lor.
  if (['PRM', 'Contor', 'gard'].includes(k) && elem().length) incadreaza(4);
  arata();
}
function lasaUnealta() { unealta = null; inceput = ghid = lupa = null; $('indiciu').hidden = true; $('adauga').hidden = $('nivel').hidden = $('incadreaza').hidden = false; if (f) arata(); }
$('indiciu').lastElementChild.onclick = () => { const era = unealta; lasaUnealta(); if (era === 'perete') traseuAutomat(); };
$('ultima').onchange = () => {
  const L = numar($('ultima').value), e = elem().find(x => x.id === ultimulPerete); if (!L || !e) return;
  schimba(() => G.schimbaLungimea(elem(), e, L + (e.tip === 'perete' ? G.scadereCapete(e, elem()) : 0))); $('ultima').blur();
};

function incepe(p) {
  const u = UNELTE[unealta];
  if (u.linie) { const q = G.atrage(p, elem(), raza(26), null, unealta === 'conducta' ? null : 'conducta'); if (unealta === 'conducta') { const s = elem().filter(e => e.tip === 'simbol' && !['IP', 'EP'].includes(e.simbol)).map(e => ({ x: e.x1, y: e.y1 })).find(s => Math.hypot(s.x - p.x, s.y - p.y) < raza(26)); if (s) Object.assign(q, s, { fel: 'capat' }); } inceput = q; ghid = { p: q }; arata(); }
  else if (unealta === 'camera') inceput = G.atrage(p, elem(), raza(26));
}
function continua(p) {
  const u = UNELTE[unealta], l = elem();
  if (u.linie) {
    let q = G.atrage(p, l, raza(20), null, unealta === 'conducta' ? null : 'conducta');
    if (unealta === 'conducta') { const s = l.find(e => e.tip === 'simbol' && Math.hypot(e.x1 - p.x, e.y1 - p.y) < raza(24)); if (s) q = { x: s.x1, y: s.y1, fel: 'capat' }; }
    if (unealta !== 'cota' && (q.fel !== 'capat' || unealta === 'perete')) { const o = G.orto(inceput, q); if (!(unealta === 'gard' && Math.min(Math.abs(p.x - inceput.x), Math.abs(p.y - inceput.y)) > 0.25 * Math.hypot(p.x - inceput.x, p.y - inceput.y))) q = o; }
    ghid = { p: q, elemente: [{ ...u.linie, ...(unealta === 'perete' ? { grosime: grosimePerete(inceput, q) } : {}), x1: inceput.x, y1: inceput.y, x2: q.x, y2: q.y }] };
  } else if (unealta === 'camera') {
    const q = G.atrage(p, l, raza(20)), k = (x1, y1, x2, y2) => ({ tip: 'perete', grosime: C.EXTERIOR, x1, y1, x2, y2 }), a = inceput;
    ghid = { p: q, elemente: [k(a.x, a.y, q.x, a.y), k(q.x, a.y, q.x, q.y), k(q.x, q.y, a.x, q.y), k(a.x, q.y, a.x, a.y)].filter(e => G.lungime(e) > 0.01) };
  } else ghid = { elemente: [nou(p)].filter(Boolean) };
}
/** Peretele desenat de mână: interior dacă stă într-o cameră, altfel exterior. */
const grosimePerete = (a, b) => C.camere(elem()).some(r => C.contine(r, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) ? C.INTERIOR : C.EXTERIOR;
/** Elementul pe care unealta l-ar pune în punctul dat (o ușă are nevoie de un perete). */
function nou(p) {
  const u = UNELTE[unealta], l = elem();
  if (u.gol) { const w = G.peretele(p, l, Math.max(0.5, raza(34))); if (!w) return null; const g = { ...u.gol }; G.aseazaGol(g, w, p, u.latime); return g; }
  if (u.el.tip === 'poza') return { tip: 'punct_traseu', x1: p.x, y1: p.y };
  const e = { ...u.el, x1: G.r4(p.x), y1: G.r4(p.y) };
  if (e.simbol === 'Contor' || e.simbol === 'PRM') e.marime = f.tipContor;
  asaza0(e); return e;
}
const asaza0 = e => { const l = elem(); if (e.simbol === 'IP' || e.simbol === 'EP') G.peConducta(e, l); else asaza(e); };
function termina(p, mutat) {
  const u = UNELTE[unealta], l = elem();
  if (unealta === 'camera') { const a = inceput, q = ghid?.p; ghid = inceput = null; foaieCamera(p, mutat && q && Math.abs(q.x - a.x) > 0.4 && Math.abs(q.y - a.y) > 0.4 ? { a, q } : null); return; }
  if (u.linie) {
    const e = mutat && ghid?.elemente?.[0]; ghid = null; if (!e || G.lungime(e) < 0.1) { inceput = null; return; }
    const pus = schimba(() => { if (e.tip === 'perete') return G.adaugaPerete(l, e)[0]; const x = { ...e, id: G.idNou(), x1: G.r4(e.x1), y1: G.r4(e.y1), x2: G.r4(e.x2), y2: G.r4(e.y2) }; l.push(x); if (x.tip === 'conducta') G.aranjeazaConducte(l); return x; });
    if (pus && unealta !== 'cota' && unealta !== 'conducta') { ultimulPerete = pus.id; $('ultima').value = nr(G.lungime(pus) - (pus.tip === 'perete' ? G.scadereCapete(pus, l) : 0)); $('indiciu').querySelector('label').hidden = false; }
    if (unealta === 'cota') lasaUnealta();
    return;
  }
  ghid = null;
  if (unealta === 'poza') { locPoza = { nivel: niv, x: G.r4(p.x), y: G.r4(p.y) }; lasaUnealta(); $('aparat').click(); return; }
  const e = nou(p); if (!e) { spune('Atinge chiar peretele. Dacă nu e desenat, pune întâi peretele.'); return; }
  e.id = G.idNou(); schimba(() => { l.push(e); if (e.simbol === 'IP' || e.simbol === 'EP') G.aranjeazaConducte(l); }, e.tip === 'simbol' || e.tip === 'punct_traseu');
  lasaUnealta(); selecteaza(e);
}

// ------------------------- camera cu cote -------------------------
const CAMERE = ['Bucătărie', 'Living', 'Dormitor', 'Hol', 'Baie', 'Cameră tehnică', 'Cămară', 'Garaj', 'Balcon'];
function foaieCamera(p, tras) {
  const l = elem(), b = C.pregateste(l); camera = { inaltime: 0, nume: '', L: 4, l: 3, sx: 1, sy: 1, x: 0, y: 0 };
  // Camera se lipește de latura cea mai apropiată de deget și pornește din colțul mai apropiat; altfel, de un perete desenat de mână.
  let rand = null; const balcon = () => C.eBalcon(camera.nume);
  if (tras) { const { a, q } = tras, h = C.EXTERIOR; Object.assign(camera, { sx: Math.sign(q.x - a.x), sy: Math.sign(q.y - a.y), L: Math.max(0.5, Math.abs(q.x - a.x) - h), l: Math.max(0.5, Math.abs(q.y - a.y) - h) }); camera.x = a.x + camera.sx * h / 2; camera.y = a.y + camera.sy * h / 2; }
  else {
    const laturi = b.rooms.flatMap(r => [['st', r.x1, r.y1, r.x1, r.y2], ['dr', r.x2, r.y1, r.x2, r.y2], ['jos', r.x1, r.y1, r.x2, r.y1], ['sus', r.x1, r.y2, r.x2, r.y2]].map(([s, x1, y1, x2, y2]) => ({ s, r, x1, y1, x2, y2 })));
    for (const w of b.libere) { const h = w.grosime / 2; if (Math.abs(w.x1 - w.x2) < 0.02) { const s = p.x < w.x1 ? 'st' : 'dr', x = w.x1 + (s === 'st' ? -h : h); laturi.push({ s, x1: x, x2: x, y1: Math.min(w.y1, w.y2) + 0.15, y2: Math.max(w.y1, w.y2) - 0.15 }); } else if (Math.abs(w.y1 - w.y2) < 0.02) { const s = p.y < w.y1 ? 'jos' : 'sus', y = w.y1 + (s === 'jos' ? -h : h); laturi.push({ s, y1: y, y2: y, x1: Math.min(w.x1, w.x2) + 0.15, x2: Math.max(w.x1, w.x2) - 0.15 }); } }
    const w = laturi.map(e => ({ e, d: G.distanta(p, e) })).sort((a, c) => a.d - c.d)[0];
    if (w && w.d < 4) rand = { ...w.e, capat: Math.hypot(p.x - w.e.x1, p.y - w.e.y1) < Math.hypot(p.x - w.e.x2, p.y - w.e.y2) ? 0 : 1 };
    else Object.assign(camera, { x: G.r4(Math.round(p.x * 2) / 2 - 2), y: G.r4(Math.round(p.y * 2) / 2 - 1.5) });
  }
  const lipeste = () => {
    if (!rand) return; const { s, capat, r } = rand, g = r ? C.grosIntre({ balcon: balcon() }, r) : 0, k = capat ? -1 : 1, x = capat ? rand.x2 : rand.x1, y = capat ? rand.y2 : rand.y1;
    Object.assign(camera, s === 'st' ? { x: rand.x1 - g, sx: -1, y, sy: k } : s === 'dr' ? { x: rand.x1 + g, sx: 1, y, sy: k } : s === 'jos' ? { y: rand.y1 - g, sy: -1, x, sx: k } : { y: rand.y1 + g, sy: 1, x, sx: k });
  };
  if (rand) { lipeste(); if (rand.s === 'st' || rand.s === 'dr') camera.l = Math.max(0.5, G.lungime(rand)); else camera.L = Math.max(0.5, G.lungime(rand)); }
  /** Schița cu camera nouă în ea; null dacă ar sta peste alta. */
  const cuCamera = () => {
    lipeste(); const k = camera, X = k.x + k.sx * k.L, Y = k.y + k.sy * k.l, r = { x1: Math.min(k.x, X), x2: Math.max(k.x, X), y1: Math.min(k.y, Y), y2: Math.max(k.y, Y), ...(k.inaltime ? { inaltime: k.inaltime } : {}), ...(balcon() ? { balcon: true } : {}) };
    for (const q of ['x1', 'x2', 'y1', 'y2']) r[q] = G.r4(r[q]);
    const incerc = [r]; const m = C.asaza(r, b.rooms, 0.25, b.libere); if (rand && !r.balcon) incerc.push(m.r); else incerc.unshift(m.r);
    for (const q of incerc) { if (b.rooms.some(z => C.sePeste(z, q))) continue; const n = [...b.rooms, q], e = C.construieste(b, n); if (!C.curat(n, e)) continue; if (k.nume) e.push({ id: G.idNou(), tip: 'text', text: k.nume, x1: G.r4((q.x1 + q.x2) / 2), y1: G.r4((q.y1 + q.y2) / 2), inaltimeText: 2.5 }); return { r: q, e }; }
    return { r, e: null };
  };
  const vezi = () => { const { r, e } = cuCamera(), w = (x1, y1, x2, y2) => ({ tip: 'perete', grosime: 0.1, x1, y1, x2, y2 }), contur = [w(r.x1, r.y1, r.x2, r.y1), w(r.x2, r.y1, r.x2, r.y2), w(r.x2, r.y2, r.x1, r.y2), w(r.x1, r.y2, r.x1, r.y1)]; ghid = { ...(e ? { lista: e } : { elemente: contur }), camera: { r } }; tineInVedere(contur); arata(); };
  const camp = (t, k, plus = {}) => campNumar(t, camera[k], x => { camera[k] = x; vezi(); }, { live: true, min: 0.3, ...plus });
  const chips = h('div', { class: 'alege sir' }, CAMERE.map(n => h('button', { 'aria-pressed': 'false', onclick: ev => { camera.nume = camera.nume === n ? '' : n; chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === camera.nume))); vezi(); } }, n)));
  foaie([
    h('div', { class: 'cap' }, h('b', {}, 'Cameră'), rand && h('button', { onclick: () => { rand.capat = 1 - rand.capat; vezi(); } }, 'Celălalt colț'), h('button', { 'aria-label': 'Renunță', onclick: () => { inchideFoaia(); lasaUnealta(); } }, '✕')),
    h('div', { class: 'campuri trei' }, camp('Lungime ↔ (m)', 'L'), camp('Lățime ↕ (m)', 'l'), campNumar('Înălțime (m)', f.niveluri[niv].inaltimeCamere, x => camera.inaltime = Math.abs(x - f.niveluri[niv].inaltimeCamere) > 0.001 ? x : 0, { live: true, min: 1 })), chips,
    h('button', { class: 'mare', onclick: () => {
      const { e } = cuCamera(); if (!e) return spune('Aici nu încape: ar sta peste altă cameră.'); ghid = null; inchideFoaia(); lasaUnealta(); schimba(() => inlocuieste(e), true);
      if (!b.rooms.length) incadreaza(); else if (b.rooms.length === 1) spune('Ca să muți o cameră, atinge-o de două ori.', 5000);
    } }, 'Adaugă camera')
  ], { props: true, inchis: () => { ghid = null; if (unealta === 'camera') lasaUnealta(); } });
  $('indiciu').hidden = true; vezi();
}
function campNumar(eticheta, val, pune, o = {}) {
  const i = h('input', { inputMode: 'decimal', autocomplete: 'off', enterKeyHint: 'done', value: val == null ? '' : nr(val, o.z ?? 2) });
  const ia = () => { const x = numar(i.value); if (x === null ? !o.gol : x < (o.min ?? 0)) { if (!o.live) i.value = val == null ? '' : nr(val, o.z ?? 2); return; } if (x !== null) val = x; pune(x); };
  i.addEventListener('focus', () => i.select()); i.addEventListener(o.live ? 'input' : 'change', ia); i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
  return h('label', { class: 'camp' }, eticheta, i);
}

// ------------------------- foaia de jos și proprietățile -------------------------
let laInchidere = null;
function foaie(continut, o = {}) {
  evid = null; laInchidere = o.inchis || null; $('foaie').className = o.props ? 'props' : ''; $('foaie').replaceChildren(...continut.filter(Boolean)); $('foaie').hidden = false; $('foaie').scrollTop = 0; $('umbra').hidden = !!o.props;
}
function inchideFoaia() { $('foaie').hidden = true; if (evid) { evid = null; arata(); } if (mutat && v.ox === mutat.la.ox && v.oy === mutat.la.oy && v.s === mutat.la.s) { Object.assign(v, mutat.din); arata(); } mutat = null; $('umbra').hidden = true; const g = laInchidere; laInchidere = null; g?.(); }
$('umbra').onclick = () => inchideFoaia();
function selecteaza(e) { cam = null; sel = e?.id || null; if (e) { arataProprietati(); tineInVedere([e]); } else inchideFoaia(); arata(); }
/** Planul se mută cât să nu stea elementul sub foaia de proprietăți. */
let mutat = null;
function tineInVedere(l) {
  const din = mutat?.din || { s: v.s, ox: v.ox, oy: v.oy }; muta(l); mutat = { din, la: { ...v } };
}
function muta(l) {
  const b = G.cutie(l); if (!b || $('foaie').hidden) return; if (l.length === 1) { b.x1 -= 0.4; b.x2 += 0.4; b.y1 -= 0.4; b.y2 += 0.4;  } const r = $('foaie').getBoundingClientRect(), z = c.getBoundingClientRect(), ingusta = r.width > z.width * 0.8;
  const jos = ((ingusta ? r.top : z.bottom) - z.top - 24) * v.dpr, sus = 60 * v.dpr, st = 24 * v.dpr, dr = ((ingusta ? z.right : r.left) - z.left - 24) * v.dpr;
  const L = (b.x2 - b.x1) * v.s, H = (b.y2 - b.y1) * v.s, k = Math.min(1, (dr - st) / L, (jos - sus) / H); if (k < 1 && l.length > 1) v.s *= k;
  const x1 = v.ox + b.x1 * v.s, x2 = v.ox + b.x2 * v.s, y1 = v.oy - b.y2 * v.s, y2 = v.oy - b.y1 * v.s;
  if (y2 > jos) v.oy -= y2 - jos; else if (y1 < sus) v.oy += sus - y1;
  if (x2 > dr) v.ox -= x2 - dr; else if (x1 < st) v.ox += st - x1;
}
const MARIMI = ['G4', 'G6', 'G10', 'G16', 'G25'].map(x => [x, x]);
const NUME = { perete: 'Perete', fereastra: 'Geam', usa: 'Ușă', conducta: 'Conductă', gard: 'Gard / limită', cota: 'Cotă', text: 'Text', punct_traseu: 'Conducta trece pe aici', PRM: 'PRM', PM: 'PM', Contor: 'Contor', CT: 'Centrală', MG: 'Aragaz', Conv: 'Convector', Arz: 'Arzător', IP: 'Intră în pământ', EP: 'Iese din pământ', Coloana: 'Coloană', Niv: 'Urcare la etaj' };
function alege(optiuni, curent, pune) { return h('div', { class: 'alege' }, optiuni.map(([k, t]) => h('button', { 'aria-pressed': String(k === curent), onclick: () => pune(k) }, t))); }
function arataProprietati() {
  const e = ales(); if (!e) return cam ? undefined : inchideFoaia(); const l = elem(), camp = (t, val, pune, o) => campNumar(t, val, x => { schimba(() => pune(x), e.tip === 'perete' || G.eGol(e)); arataProprietati(); }, o);
  const cap = h('div', { class: 'cap' }, h('b', {}, e.text === G.INTRARE ? 'Intrare în imobil' : e.pasant ? 'Contor pasant' : NUME[e.simbol || e.tip] || e.tip),
    h('button', { class: 'rosu', 'aria-label': 'Șterge', onclick: sterge }, 'Șterge'), h('button', { 'aria-label': 'Închide', onclick: () => selecteaza(null) }, '✕'));
  const p = [cap], cm = h('div', { class: 'campuri' }); p.push(cm);
  if (e.tip === 'perete') {
    const s = G.lungime(e) - C.lungimeInterioara(C.pregateste(l), e, l);
    cm.append(camp('Lungime la interior (m)', G.lungime(e) - s, x => lungimePerete(e, x + s, x - (G.lungime(e) - s)), { min: 0.2 }), camp('Lățime (m)', e.grosime, x => { if (!grosimePeretelui(e, x)) { e.grosime = x; for (const g of l) if (G.eGol(g) && G.pereteleGolului(g, l) === e) g.grosime = x; } G.reaseaza(elem()); }, { min: 0.05 }),
      camp('Înălțime (m)', e.inaltime || f.niveluri[niv].inaltimeCamere, x => { if (Math.abs(x - f.niveluri[niv].inaltimeCamere) < 0.001) delete e.inaltime; else e.inaltime = x; }, { min: 0.5 }));
    if (s) p.push(h('p', { class: 'nota' }, `În ax: ${nr(G.lungime(e))} m`));
  } else if (G.eGol(e)) {
    const w = G.pereteleGolului(e, l), mij = { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 };
    cm.append(camp('Lățime (m)', G.lungime(e), x => w && G.aseazaGol(e, w, mij, x), { min: 0.2 }), camp(e.tip === 'usa' ? 'Înălțime geam ușă (m)' : 'Înălțime (m)', e.inaltimeGol || 0, x => e.inaltimeGol = x));
    if (w) cm.append(camp('Până la colț (m)', Math.max(0, G.distantaColt(e, w, l)), x => G.puneDistantaColt(e, w, l, x)));
    p.push(h('div', { class: 'rand' }, h('button', { class: 'simplu', onclick: () => { schimba(() => e.inversat = !e.inversat); } }, e.tip === 'usa' ? 'Se deschide invers' : 'Textul pe partea cealaltă'), e.tip === 'usa' && h('button', { class: 'simplu', onclick: () => { schimba(() => G.mutaBalama(e)); } }, 'Balama în stânga / dreapta')));
  } else if (e.tip === 'conducta') {
    const st = G.parcurge(l).get(e);
    cm.append(camp('Lungime (m)', G.lungime(e), x => { G.schimbaLungimea(l, e, x); G.aranjeazaConducte(l); }, { min: 0.05 }));
    p.push(alege([[false, 'Aerian (oțel)'], [true, 'Îngropat (PE)']], !!st?.ingropat, k => { schimba(() => G.schimbaTip(l, e, k)); if (!ales()) { const m = { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 }; sel = elem().filter(G.eConducta).sort((a, b) => G.distanta(m, a) - G.distanta(m, b))[0]?.id; } arataProprietati(); }));
  } else if (e.tip === 'gard') { cm.append(camp('Lungime (m)', G.lungime(e), x => G.schimbaLungimea(l, e, x), { min: 0.2 }), campText('Ce e aici', e, 'text', 'ex. stradă, vecin')); }
  else if (e.tip === 'cota') cm.append(camp('Lungime (m)', G.lungime(e), x => G.schimbaLungimea(l, e, x), { min: 0.05 }));
  else if (e.tip === 'text') { cm.append(campText('Text', e, 'text')); p.push(h('div', { class: 'alege' }, CAMERE.map(n => h('button', { 'aria-pressed': String(n === e.text), onclick: () => { schimba(() => schimbaNumele(e, n), true); arataProprietati(); } }, n)))); }
  else if (e.tip === 'simbol') {
    if (e.pasant) p.push(alege(MARIMI, e.marime || 'G4', k => { schimba(() => e.marime = k); arataProprietati(); }), h('p', { class: 'nota' }, 'Conducta trece prin el. Robinetul dinaintea lui îl pune programul.'));
    else if (['PRM', 'PM', 'Contor'].includes(e.simbol)) { p.push(alege([['PRM', 'PRM'], ['PM', 'PM'], ['Contor', 'Contor fără cutie']], e.simbol, k => { schimba(() => e.simbol = k, true); arataProprietati(); }), alege(MARIMI, e.marime || 'G4', k => { schimba(() => { e.marime = k; f.tipContor = k; }); arataProprietati(); })); }
    if (G.CONSUMATORI.includes(e.simbol)) cm.append(campNumar('Putere (kW)', e.putereKw || null, x => { schimba(() => { if (x) e.putereKw = x; else delete e.putereKw; }); }, { gol: true, z: 1 }), campText('Observație', e, 'nota', 'ex. marcă, model'));
    if (e.simbol === 'CT') p.push(alege([['etans', 'Etanșă'], ['natural', 'Tiraj natural']], e.tiraj || 'etans', k => { schimba(() => { if (k === 'natural') e.tiraj = k; else delete e.tiraj; }); arataProprietati(); }));
    if (!e.pasant && !['Coloana', 'Niv', 'IP', 'EP'].includes(e.simbol)) p.push(h('div', { class: 'rand mic' }, [[90, '⟲ 90°'], [-90, '⟳ 90°'], [15, '⟲ 15°'], [-15, '⟳ 15°']].map(([g, t]) => h('button', { class: 'simplu', onclick: () => { schimba(() => G.roteste(e, g, l), true); arataProprietati(); } }, t))));
    if (G.eCutie(e) && deMana(l).length) p.push(h('div', { class: 'rand' }, h('button', { class: 'simplu', onclick: () => schimba(() => e.inversat = !e.inversat) }, 'Ieșirea pe partea cealaltă')));
    if (e.simbol === 'CT') { const c = G.evacuarea(e, l); p.push(h('p', { class: 'nota' }, !c ? 'În spatele centralei nu e niciun perete: evacuarea gazelor nu are pe unde ieși.' : C.evacuareInCamera(e, l) ? EVACUARE_IN_CAMERA : `Evacuarea gazelor: ${nr(c.lungime)} m, prin peretele de ${Math.round(c.grosime * 100)} cm.`)); }
  }
  if (!cm.childElementCount) cm.remove();
  if (p.length === 1) p.push(h('p', { class: 'nota' }, 'Trage-l cu degetul ca să îl muți.'));
  foaie(p, { props: true });
}
function campText(t, e, k, exemplu = '') { return h('label', { class: 'camp' }, t, h('input', { value: e[k] || '', placeholder: exemplu, autocomplete: 'off', onchange: x => schimba(() => { const val = x.target.value.trim(); if (e.tip === 'text') return schimbaNumele(e, val || 'Text'); if (val) e[k] = val; else delete e[k]; }) })); }
function sterge() {
  const e = ales(); if (!e) return; const l = elem();
  schimba(() => { const gol = e.tip === 'perete' ? l.filter(g => G.eGol(g) && G.pereteleGolului(g, l) === e) : []; const ramase = l.filter(x => x !== e && !gol.includes(x)); l.length = 0; l.push(...ramase); if (e.simbol === 'IP' || e.simbol === 'EP' || e.tip === 'conducta') { for (const x of l) if (e.tip === 'conducta') delete x.automat; G.aranjeazaConducte(l); } if (G.CONSUMATORI.includes(e.simbol) || G.eSursa(e)) if (!sePoate() && deMana(l).length === 0) { const r = l.filter(x => !G.eConducta(x)); l.length = 0; l.push(...r); } }, e.tip !== 'conducta' && e.tip !== 'text' && e.tip !== 'gard' && e.tip !== 'cota');
  selecteaza(null);
}

// ------------------------- traseul automat -------------------------
let lucrator = null, nrCerere = 0, ceasTraseu, asteapta = null;
function porneste() { if (lucrator) return lucrator; lucrator = new Worker('lucrator.js', { type: 'module' }); lucrator.onmessage = ({ data }) => { const da = cereri.get(data.nr); if (da) { cereri.delete(data.nr); da(data.r); } else primeste(data); }; lucrator.onerror = () => { lucrator = null; for (const da of cereri.values()) da({ reusit: false, mesaj: 'Calculul nu a pornit pe acest telefon.' }); cereri.clear(); if (asteapta) primeste({ nr: asteapta.nr, r: { reusit: false, mesaj: 'Calculul traseului nu a pornit pe acest telefon.' } }); }; lucrator.postMessage({ nr: 0 }); return lucrator; }
const deMana = l => l.filter(e => G.eConducta(e) && !e.automat);
const sePoate = () => { const l = elem(); return (l.some(G.eSursa) || (niv > 0 && l.some(e => e.simbol === 'Niv'))) && l.some(e => G.CONSUMATORI.includes(e.simbol) || (niv === 0 && e.simbol === 'Niv')); };
function traseuAutomat() {
  clearTimeout(ceasTraseu); if (!sePoate()) { $('stare').hidden = true; return; }
  // Conducta corectată de mână nu se strică singură: se refă doar când o cere proiectantul.
  if (deMana(elem()).length) { stareTraseu('Refă conducta', () => { cereTraseu(); }); return; }
  ceasTraseu = setTimeout(cereTraseu, 200);
}
function stareTraseu(t, apasa = null) { $('stare').textContent = t; $('stare').onclick = apasa; $('stare').disabled = !apasa; $('stare').hidden = !!unealta; }
function cereTraseu() { asteapta = { nr: ++nrCerere, ver, id: f.id, niv }; stareTraseu('Trasez conducta…'); porneste().postMessage({ nr: asteapta.nr, f: JSON.parse(JSON.stringify(f)), nivel: niv }); }
function primeste({ nr: n, r }) {
  if (!asteapta || n !== asteapta.nr) return; const a = asteapta; asteapta = null; if (!f || f.id !== a.id) return;
  if (ver !== a.ver || prins?.vechi || niv !== a.niv) { if (niv === a.niv && sePoate()) ceasTraseu = setTimeout(cereTraseu, 300); return; }
  if (!r.reusit) { stareTraseu('Conducta nu s-a putut trasa', () => spune(r.mesaj, 7000)); spune(r.mesaj, 6000); arata(); return; }
  f.niveluri[niv].elemente = r.elemente; ver++; salveaza(); if (cam && $('foaie').hidden) arataCamera(); if (sel && !$('foaie').contains(document.activeElement)) { if (ales()) arataProprietati(); else inchideFoaia(); } arata();
  if (r.avertismente.length) stareTraseu('Verifică traseul', () => { $('stare').hidden = true; spune(r.avertismente.join(' '), 9000); }); else $('stare').hidden = true;
}

// ------------------------- niveluri -------------------------
$('nivel').onclick = () => {
  const n = f.niveluri[niv], redeschide = () => $('nivel').onclick();
  foaie([h('div', { class: 'cap' }, h('b', {}, 'Niveluri'), h('button', { 'aria-label': 'Închide', onclick: () => inchideFoaia() }, '✕')),
    alege(f.niveluri.map((x, i) => [i, x.nume]), niv, i => { niv = i; sel = cam = null; $('stare').hidden = true; inchideFoaia(); incadreaza(); }),
    h('div', { class: 'campuri' }, campNumar(`Înălțimea camerelor, ${n.nume.toLowerCase()} (m)`, n.inaltimeCamere, x => schimba(() => n.inaltimeCamere = x), { min: 1 })),
    h('div', { class: 'rand' }, h('button', { class: 'simplu', onclick: () => { schimba(() => { const s = f.niveluri.at(-1); f.niveluri.push({ nume: 'Etaj ' + f.niveluri.length, cota: Math.round((s.cota + s.inaltimeCamere + 0.3) * 100) / 100, inaltimeCamere: s.inaltimeCamere, elemente: s.elemente.filter(e => e.tip === 'perete' || e.tip === 'fereastra' || e.simbol === 'Niv' || (e.tip === 'text' && C.eBalcon(e.text))).map(e => ({ ...e, id: G.idNou() })) }); niv = f.niveluri.length - 1; }); inchideFoaia(); incadreaza(); spune('Etajul pornește cu pereții nivelului de dedesubt. Șterge ce nu se potrivește.'); } }, 'Adaugă etaj'),
      f.niveluri.length > 1 && niv === f.niveluri.length - 1 && h('button', { class: 'simplu rosu', onclick: () => { schimba(() => { f.niveluri.pop(); niv--; }); inchideFoaia(); incadreaza(); } }, 'Șterge ' + n.nume.toLowerCase()))]);
};

// ------------------------- datele, locul -------------------------
function paginaDate() {
  const camp = (t, k, o = {}) => h('label', { class: 'camp' + (o.lat ? ' lat' : '') }, t, h(o.zona ? 'textarea' : 'input', { value: f[k], placeholder: o.ex || '', inputMode: o.mod || 'text', autocomplete: 'off', oninput: e => { f[k] = e.target.value; $('titlu').textContent = numeFisa(f); salveaza(); } }));
  $('date').replaceChildren(h('div', { class: 'campuri' }, camp('Client', 'client', { lat: true }), camp('Adresa lucrării', 'adresa', { lat: true }), camp('Telefon', 'telefon', { mod: 'tel' }), camp('Nr. ATR', 'nrAtr')),
    h('div', { class: 'grup' }, 'Tipul imobilului'), alege([['Casă', 'Casă'], ['Bloc', 'Bloc'], ['Spațiu comercial', 'Spațiu comercial']], f.tipImobil, k => { f.tipImobil = k; salveaza(); paginaDate(); }),
    h('div', { class: 'grup' }, 'Structura'), alege(D.STRUCTURI.map(x => [x, x]), f.structura || D.STRUCTURI[0], k => { f.structura = k; salveaza(); paginaDate(); }),
    h('div', { class: 'grup' }, 'Geamurile'), alege(D.GEAMURI.map(x => [x, x]), f.geamuri || D.GEAMURI[0], k => { f.geamuri = k; salveaza(); paginaDate(); }),
    camp('Observații', 'observatii', { zona: true, ex: 'ce trebuie să știi la birou' }),
    h('button', { class: 'simplu rosu', style: 'margin-top:26px;width:100%', onclick: () => foaie([h('div', { class: 'cap' }, h('b', {}, 'Ștergi fișa?')), h('p', { class: 'nota' }, 'Schița și pozele se șterg din telefon și nu se mai pot recupera.'), h('div', { class: 'rand' }, h('button', { class: 'simplu', onclick: () => inchideFoaia() }, 'Păstrează'), h('button', { class: 'simplu rosu', onclick: async () => { clearTimeout(ceasSalvare); const x = f; await D.stergeFisa(x); arataLista(); } }, 'Șterge fișa'))]) }, 'Șterge fișa'));
}
function paginaLoc() {
  const scrie = () => { info.textContent = f.harta ? `${f.harta.lat.toFixed(6)}, ${f.harta.lon.toFixed(6)}` + (f.harta.precizie ? ` · precizie ${Math.round(f.harta.precizie)} m` : ' · ales pe hartă') : 'Încă nu ai luat coordonatele. Din ele se face planșa G1.'; };
  const info = h('p', { class: 'nota' }), buton = h('button', { class: 'mare', onclick: ia }, 'Ia coordonatele de aici'), zona = h('div', { id: 'harta' }, h('div', { class: 'cruce' }), h('div', { class: 'zoom' }, h('button', { 'aria-label': 'Apropie', onclick: () => harta.zoom(1) }, '+'), h('button', { 'aria-label': 'Depărtează', onclick: () => harta.zoom(-1) }, '−')), h('small', {}, '© OpenStreetMap contributors'));
  $('loc').replaceChildren(buton, info, zona, h('p', { class: 'nota' }, 'Trage harta până când cercul roșu stă pe casă.'));
  const harta = new Harta(zona, (lat, lon) => { f.harta = { lat, lon }; scrie(); salveaza(); });
  scrie(); if (f.harta) harta.mergi(f.harta.lat, f.harta.lon, 18); else harta.mergi(45.9, 25, 6);
  function ia() {
    if (!navigator.geolocation) return spune('Telefonul nu dă coordonatele.');
    buton.disabled = true; buton.textContent = 'Caut poziția…'; let bun = null, ceas; const id = f.id;
    const gata = er => { navigator.geolocation.clearWatch(w); clearTimeout(ceas); buton.disabled = false; buton.textContent = 'Ia coordonatele de aici'; if (f?.id !== id) return; if (bun) { f.harta = bun; harta.mergi(bun.lat, bun.lon, 18); scrie(); salveaza(); } else spune(er?.code === 1 ? 'Permite accesul la locație pentru această aplicație, din setările telefonului.' : 'Nu am prins poziția. Încearcă afară, lângă casă, sau alege locul pe hartă.', 7000); };
    const w = navigator.geolocation.watchPosition(p => { const q = { lat: p.coords.latitude, lon: p.coords.longitude, precizie: p.coords.accuracy }; if (!bun || q.precizie < bun.precizie) bun = q; if (bun.precizie <= 6) gata(); }, gata, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    ceas = setTimeout(gata, 12000);
  }
}

// ------------------------- pozele -------------------------
let locPoza = null; const adrese = new Map();
async function adresaPoza(id) { if (!adrese.has(id)) { const b = await D.poza(id); if (!b) return ''; adrese.set(id, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))); } return adrese.get(id); }
async function micsoreaza(fisier) {
  const a = URL.createObjectURL(fisier), im = new Image(); im.src = a; await im.decode();
  const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), q = document.createElement('canvas'); q.width = Math.round(im.naturalWidth * k); q.height = Math.round(im.naturalHeight * k);
  q.getContext('2d').drawImage(im, 0, 0, q.width, q.height); URL.revokeObjectURL(a); return { buf: new Uint8Array(await (await jpeg(q, 0.82)).arrayBuffer()), l: q.width, h: q.height };
}
const jpeg = (q, cal) => new Promise((da, nu) => q.toBlob(b => b ? da(b) : nu(new Error('imaginea nu s-a putut scrie')), 'image/jpeg', cal));
for (const i of [$('aparat'), $('galerie')]) {
  i.onchange = async () => {
    const l = [...i.files], loc = locPoza; i.value = ''; locPoza = null; let ultima;
    for (const x of l) try { const m = await micsoreaza(x), id = G.idNou(); await D.punePoza(id, m.buf); f.poze.push({ id, l: m.l, h: m.h, cand: Date.now(), nota: '', ...(loc || {}) }); ultima = id; } catch (e) { spune('Poza nu s-a putut adăuga: ' + e.message, 6000); }
    await salveazaAcum(); if (!$('poze').hidden) paginaPoze(); arata(); if (ultima && l.length === 1) foaiePoza(ultima);
  };
  i.oncancel = () => locPoza = null;
}
function paginaPoze() {
  const g = h('div', { class: 'poze' }, f.poze.map((p, i) => { const im = h('img', { alt: 'Poza ' + (i + 1) }); adresaPoza(p.id).then(a => im.src = a); return h('button', { onclick: () => foaiePoza(p.id) }, im, h('span', {}, `${i + 1}. ${p.nota || (p.x !== undefined ? 'pe plan' : 'fără notă')}`)); }));
  $('poze').replaceChildren(h('button', { class: 'mare', onclick: () => { locPoza = null; $('aparat').click(); } }, 'Fă o poză'), h('button', { class: 'simplu', style: 'width:100%;margin-top:10px', onclick: () => { locPoza = null; $('galerie').click(); } }, 'Alege din telefon'), f.poze.length ? g : h('p', { class: 'nota' }, 'Contorul, fațada, locul centralei, coșul, traseul prin casă.'));
}
async function foaiePoza(id) {
  const i = f.poze.findIndex(p => p.id === id), p = f.poze[i]; if (!p) return; const reia = () => { if (!$('poze').hidden) paginaPoze(); arata(); };
  foaie([h('div', { class: 'cap' }, h('b', {}, 'Poza ' + (i + 1)), h('button', { class: 'rosu', onclick: async () => { f.poze.splice(i, 1); await salveazaAcum(); await D.stergePoza(id); inchideFoaia(); reia(); } }, 'Șterge'), h('button', { 'aria-label': 'Închide', onclick: () => { inchideFoaia(); reia(); } }, '✕')),
    h('img', { class: 'poza', alt: 'Poza ' + (i + 1), src: await adresaPoza(id) }), h('label', { class: 'camp' }, 'Ce se vede', h('input', { value: p.nota, placeholder: 'ex. locul contorului', oninput: e => { p.nota = e.target.value; salveaza(); } }))], { inchis: reia });
}

// ------------------------- trimiterea -------------------------
function ceLipseste() {
  const l = f.niveluri.flatMap(n => n.elemente), r = []; const are = t => l.some(t);
  if (!f.client.trim()) r.push('Numele clientului'); if (!f.adresa.trim()) r.push('Adresa lucrării'); if (!f.harta) r.push('Coordonatele, pentru planșa G1');
  if (!are(e => e.tip === 'perete')) r.push('Pereții casei'); if (!are(G.eSursa)) r.push('Contorul / PRM-ul'); if (!are(e => G.CONSUMATORI.includes(e.simbol))) r.push('Consumatorii');
  else if (!are(G.eConducta)) r.push('Conducta');
  if (are(e => e.simbol === 'CT' && !e.putereKw)) r.push('Puterea centralei');
  if (!probleme && are(e => e.simbol === 'MG') && !are(e => e.tip === 'fereastra')) r.push('Geamurile (suprafața vitrată la aragaz)');
  if (!f.poze.length) r.push('Poze'); return r;
}
$('trimite').onclick = async () => {
  if (asteapta) { spune('Aștept să se termine traseul conductei.'); return; }
  lasaUnealta(); sel = cam = null; await salveazaAcum();
  trimite({ titlu: 'Trimite fișa', ce: 'Fișa', previz: 'Prima pagină a fișei', nume: `Teren ${numeFisa(f)} ${D.ziua(new Date())}`, lipsa: ceLipseste(), probleme, gata: 'Fișa e completă.', pregateste: () => fisaPdf(f) });
};
/** Foaia de trimitere, aceeași pentru fișa de teren și pentru deviz. */
async function trimite({ titlu, ce, previz: descriere, nume, lipsa, probleme = null, gata, pregateste }) {
  const buton = h('button', { class: 'mare', disabled: true }, 'Pregătesc documentul…'), jos = h('button', { class: 'simplu', disabled: true }, 'Salvează în telefon');
  const previz = h('img', { class: 'poza', alt: descriere });
  foaie([h('div', { class: 'cap' }, h('b', {}, titlu), h('button', { 'aria-label': 'Închide', onclick: () => inchideFoaia() }, '✕')), previz,
    lipsa.length ? h('div', {}, h('div', { class: 'grup' }, 'Înainte să pleci, mai lipsesc:'), h('ul', { class: 'lipsa' }, lipsa.map(x => h('li', {}, x)))) : !probleme?.length && h('p', { class: 'nota' }, gata), probleme?.length && h('div', {}, h('div', { class: 'grup' }, 'De rezolvat pe plan:'), h('ul', { class: 'probleme' }, probleme.map(p => h('li', {}, h('button', { onclick: () => { pagina('plan'); arataProblema(p); } }, semn(p), h('span', {}, p.text)))))), buton, h('div', { class: 'rand' }, jos)]);
  try {
    // PDF-ul se face înainte de apăsare: foaia de trimitere a telefonului se deschide doar imediat după atingere.
    const { octeti, prima } = await pregateste(); previz.src = prima;
    nume = nume.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 90) + '.pdf'; const fisier = new File([octeti], nume, { type: 'application/pdf' });
    const marime = octeti.length > 1e6 ? nr(octeti.length / 1e6, 1) + ' MB' : Math.round(octeti.length / 1000) + ' KB', poate = !!navigator.canShare?.({ files: [fisier] });
    buton.disabled = false; buton.hidden = !poate; buton.textContent = `WhatsApp, email, alte aplicații (${marime})`; if (!poate) jos.className = 'mare';
    buton.onclick = async () => { try { await navigator.share({ files: [fisier], title: nume }); } catch (e) { if (e.name !== 'AbortError') spune('Nu s-a putut trimite: ' + e.message + '. Salvează documentul și trimite-l din Fișiere.', 7000); } };
    jos.disabled = false; jos.textContent = `Salvează în telefon (${marime})`;
    jos.onclick = async () => { const d = await window.claude?.use?.('downloads'); if (d) return d.save({ filename: nume, data: new Blob([octeti], { type: 'application/pdf' }) }).catch(() => {}); const a = h('a', { href: URL.createObjectURL(fisier), download: nume }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  } catch (e) { buton.textContent = `${ce} nu s-a putut pregăti`; spune(e.message, 8000); }
}
// ------------------------- devizul -------------------------
const cereri = new Map();
const cereDeviz = cerere => new Promise(da => { const n = 'd' + ++nrCerere; cereri.set(n, da); porneste().postMessage({ nr: n, cerere }); });
function deviz() { paginaDeviz({ zona: $('deviz'), h, f, campNumar, alege, foaie, inchideFoaia, spune, salveaza, cere: cereDeviz, trimite, titlu: () => numeFisa(f) }); }

export async function fisaPdf(f) {
  const L = 595, H = 842, k = 2.6, pagini = [], foi = [];
  const foaieNoua = () => { const q = document.createElement('canvas'); q.width = Math.round(L * k); q.height = Math.round(H * k); const x = q.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, q.width, q.height); x.scale(k, k); x.fillStyle = '#14191d'; x.textBaseline = 'alphabetic'; return [q, x]; };
  const scrie = (x, t, px, py, m, gros = 400, lat = L - 72) => { x.font = `${gros} ${m}px system-ui,"Segoe UI",Roboto,sans-serif`; let r = ''; for (const cuv of String(t).split(/\s+/)) { if (r && x.measureText(r + ' ' + cuv).width > lat) { x.fillText(r, px, py); py += m * 1.35; r = cuv; } else r = r ? r + ' ' + cuv : cuv; } x.fillText(r, px, py); return py + m * 1.35; };
  for (const [i, n] of f.niveluri.entries()) {
    const [q, x] = foaieNoua(); let y = 46;
    y = scrie(x, i ? `${numeFisa(f)}, ${n.nume.toLowerCase()}` : numeFisa(f), 36, y, 20, 700);
    if (!i) {
      const cons = f.niveluri.flatMap(m => m.elemente).filter(e => G.CONSUMATORI.includes(e.simbol)).map(e => NUME[e.simbol].toLowerCase() + (e.putereKw ? ` ${nr(e.putereKw, 1)} kW` : '') + (e.tiraj === 'natural' ? ' cu tiraj natural' : ''));
      const lc = f.niveluri.flatMap(m => m.elemente).filter(G.eConducta).reduce((s, e) => s + G.lungime(e), 0);
      for (const t of [f.client && f.adresa, f.telefon && 'Telefon: ' + f.telefon, f.nrAtr && 'ATR: ' + f.nrAtr, f.harta && `Coordonate: ${f.harta.lat.toFixed(6)}, ${f.harta.lon.toFixed(6)}`, cons.length && 'Consumatori: ' + cons.join(', '), `Structura: ${(f.structura || D.STRUCTURI[0]).toLowerCase()}. Geamuri: ${(f.geamuri || D.GEAMURI[0]).toLowerCase()}`, lc && `Conductă pe plan: ${nr(lc, 1)} m`, 'Fișă de teren, ' + new Date().toLocaleDateString('ro-RO'), f.observatii && 'Observații: ' + f.observatii]) if (t) y = scrie(x, t, 36, y, 11);
    }
    const b = G.cutie(n.elemente);
    if (b) { const w = Math.round((L - 56) * k), z = Math.round((H - y - 40) * k), p = document.createElement('canvas'); p.width = w; p.height = z; const m = 0.9, s = Math.min(w / (b.x2 - b.x1 + 2 * m), z / (b.y2 - b.y1 + 2 * m), 170), px = p.getContext('2d'); px.fillStyle = '#fff'; px.fillRect(0, 0, w, z); deseneaza(px, { s, ox: w / 2 - (b.x1 + b.x2) / 2 * s, oy: z / 2 + (b.y1 + b.y2) / 2 * s, dpr: k * 0.75 }, n.elemente, { cote: true, poze: f.poze.map((r, j) => ({ ...r, nr: j + 1 })).filter(r => (r.nivel ?? 0) === i) }); x.drawImage(p, 28, y, w / k, z / k); }
    foi.push(q);
  }
  for (const q of foi) pagini.push({ l: L, h: H, imagini: [{ date: new Uint8Array(await (await jpeg(q, 0.85)).arrayBuffer()), lpx: q.width, hpx: q.height, x: 0, y: 0, l: L, h: H }] });
  for (const [i, p] of f.poze.entries()) {
    const buf = await D.poza(p.id); if (!buf) continue; const q = document.createElement('canvas'); q.width = Math.round(L * k); q.height = Math.round(64 * k); const x = q.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, q.width, q.height); x.scale(k, k); x.fillStyle = '#14191d'; scrie(x, `Poza ${i + 1}${p.nota ? ': ' + p.nota : ''}`, 36, 40, 14, 700);
    const s = Math.min((L - 72) / p.l, (H - 120) / p.h);
    pagini.push({ l: L, h: H, imagini: [{ date: new Uint8Array(await (await jpeg(q, 0.9)).arrayBuffer()), lpx: q.width, hpx: q.height, x: 0, y: 0, l: L, h: 64 }, { date: buf, lpx: p.l, hpx: p.h, x: (L - p.l * s) / 2, y: 72, l: p.l * s, h: p.h * s, poza: i + 1 }] });
  }
  // Prețurile schimbate la deviz ajung și în oferta din program.
  const proiect = D.inPgaz(f), p = preturi(f); if (Object.keys(p).length) proiect.proiect.preturiExecutie = p;
  return { octeti: construiestePdf(pagini, JSON.stringify(proiect)), prima: foi[0].toDataURL('image/jpeg', 0.7) };
}

// ------------------------- pornirea -------------------------
document.addEventListener('gesturestart', e => e.preventDefault());
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
fetch('versiune.json').then(r => r.json()).then(x => $('versiune').textContent = x.versiune).catch(() => {});
arataLista().then(() => porneste()).catch(e => spune('Telefonul nu lasă aplicația să salveze: ' + e.message, 10000));
// Pentru probele automate: ce e pe plan și cum se vede.
if (location.hostname === 'localhost') window.__teren = () => f && { v, e: elem(), cam: cam && cameraAleasa(), r: c.getBoundingClientRect().toJSON() };
