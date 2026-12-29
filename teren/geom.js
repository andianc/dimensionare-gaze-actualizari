// Geometria schiței de teren: elementele au aceleași câmpuri ca planul G2 din program (metri, y în sus, pereții în ax).
export const CONSUMATORI = ['CT', 'MG', 'Conv', 'Arz'];
export const SURSE = ['PRM', 'PM', 'Contor', 'Coloana'];
/** Sursa gazului pe nivel; contorul pasant stă pe conductă, deci nu e sursă. */
export const eSursa = e => SURSE.includes(e.simbol) && !e.pasant;
export const eCutie = e => e.simbol === 'PRM' || e.simbol === 'PM';
export const INTRARE = 'Intrare în imobil';
export const eConducta = e => e.tip === 'conducta';
export const eLinie = e => ['perete', 'gard', 'fereastra', 'usa', 'conducta', 'cota'].includes(e.tip);
export const eGol = e => e.tip === 'fereastra' || e.tip === 'usa';
export const ePunct = e => !eLinie(e);
let contorId = 0;
export const idNou = () => 'e' + Date.now().toString(36) + (contorId++).toString(36);
export const r4 = v => Math.round(v * 1e4) / 1e4;

export const lungime = e => Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
export const unitar = e => { const l = lungime(e) || 1; return { x: (e.x2 - e.x1) / l, y: (e.y2 - e.y1) / l }; };
export function proiectie(p, e) {
  const l2 = (e.x2 - e.x1) ** 2 + (e.y2 - e.y1) ** 2;
  let t = l2 ? ((p.x - e.x1) * (e.x2 - e.x1) + (p.y - e.y1) * (e.y2 - e.y1)) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return { x: e.x1 + t * (e.x2 - e.x1), y: e.y1 + t * (e.y2 - e.y1), t };
}
export const distanta = (p, e) => { const q = proiectie(p, e); return Math.hypot(p.x - q.x, p.y - q.y); };
const capete = e => [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
const aproape = (a, b, m = 0.02) => Math.hypot(a.x - b.x, a.y - b.y) <= m;
const paralele = (a, b) => { const u = unitar(a), v = unitar(b); return Math.abs(u.x * v.y - u.y * v.x) < 0.02; };

/** Punctul de sub deget, atras la capete, apoi pe linii, apoi la alinierea cu alte capete, apoi la grila de 5 cm. */
export function atrage(p, elemente, raza, fara = null, faraTip = null) {
  let cel = null, d0 = raza;
  const linii = elemente.filter(e => (e.tip === 'perete' || e.tip === 'gard' || e.tip === 'conducta') && e !== fara && e.tip !== faraTip);
  for (const e of linii) for (const q of capete(e)) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < d0) { d0 = d; cel = { ...q, fel: 'capat' }; } }
  if (cel) return cel;
  d0 = raza * 0.7;
  for (const e of linii) { const q = proiectie(p, e), d = Math.hypot(p.x - q.x, p.y - q.y); if (d < d0) { d0 = d; cel = { x: q.x, y: q.y, fel: 'linie' }; } }
  if (cel) return cel;
  const g = v => Math.round(v * 20) / 20, r = { x: g(p.x), y: g(p.y), fel: '' };
  let dx = raza * 0.5, dy = dx;
  for (const e of linii) for (const q of capete(e)) {
    if (Math.abs(q.x - p.x) < dx) { dx = Math.abs(q.x - p.x); r.x = q.x; r.rx = q; }
    if (Math.abs(q.y - p.y) < dy) { dy = Math.abs(q.y - p.y); r.y = q.y; r.ry = q; }
  }
  return r;
}
/** Linie dreaptă pe orizontală / verticală. */
export const orto = (a, b) => Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? { ...b, y: a.y } : { ...b, x: a.x };

/** Adaugă un perete, fără bucățile peste care există deja unul. */
export function adaugaPerete(elemente, nou) {
  const L = lungime(nou); if (L < 0.05) return [];
  const u = unitar(nou); let libere = [[0, L]];
  for (const w of elemente.filter(e => e.tip === 'perete')) {
    if (!paralele(w, nou)) continue;
    if (Math.abs((w.x1 - nou.x1) * u.y - (w.y1 - nou.y1) * u.x) > 0.05) continue;
    const s = capete(w).map(q => (q.x - nou.x1) * u.x + (q.y - nou.y1) * u.y).sort((a, b) => a - b);
    libere = libere.flatMap(([a, b]) => [[a, Math.min(b, s[0])], [Math.max(a, s[1]), b]].filter(([m, n]) => n - m > 0.05));
  }
  const noi = libere.map(([a, b]) => ({ ...nou, id: idNou(), x1: r4(nou.x1 + u.x * a), y1: r4(nou.y1 + u.y * a), x2: r4(nou.x1 + u.x * b), y2: r4(nou.y1 + u.y * b) }));
  elemente.push(...noi);
  return noi;
}

/** Lungimea la interior: din ax se scad jumătățile pereților care îl întâlnesc la capete. */
export function scadereCapete(w, elemente) {
  return capete(w).reduce((s, q) => {
    const altul = elemente.filter(e => e.tip === 'perete' && e !== w && !paralele(e, w) && distanta(q, e) < 0.05);
    return s + (altul.length ? Math.max(...altul.map(e => e.grosime)) / 2 : 0);
  }, 0);
}

/** Mută o linie perpendicular pe ea; ce e legat de ea se lungește, ce e pe ea merge cu ea. */
export function mutaLinie(elemente, el, dx, dy, tip = el.tip) {
  const linii = elemente.filter(e => e.tip === tip), muta = new Set([el]);
  // Bucățile din aceeași linie, legate cap la cap, se mută împreună.
  for (let schimbat = true; schimbat;) {
    schimbat = false;
    for (const e of linii) if (!muta.has(e) && [...muta].some(m => paralele(m, e) && distanta({ x: e.x1, y: e.y1 }, { ...m, ...prelungit(m) }) < 0.03 && capete(e).some(q => capete(m).some(c => aproape(c, q))))) { muta.add(e); schimbat = true; }
  }
  const vechi = [...muta].map(e => ({ ...e }));
  const pe = p => vechi.some(v => distanta(p, v) < 0.03);
  const trage = [];
  for (const e of linii) if (!muta.has(e)) { if (pe({ x: e.x1, y: e.y1 })) trage.push([e, 'x1', 'y1']); if (pe({ x: e.x2, y: e.y2 })) trage.push([e, 'x2', 'y2']); }
  const lipite = [];
  if (tip === 'perete') for (const e of elemente) if (eGol(e) && pe({ x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 })) lipite.push(e);
  for (const e of [...muta, ...lipite]) { e.x1 = r4(e.x1 + dx); e.x2 = r4(e.x2 + dx); e.y1 = r4(e.y1 + dy); e.y2 = r4(e.y2 + dy); }
  for (const [e, x, y] of trage) { e[x] = r4(e[x] + dx); e[y] = r4(e[y] + dy); }
  if (tip === 'conducta') for (const e of [...muta, ...trage.map(t => t[0])]) delete e.automat;
}
const prelungit = m => { const u = unitar(m); return { x1: m.x1 - u.x * 100, y1: m.y1 - u.y * 100, x2: m.x2 + u.x * 100, y2: m.y2 + u.y * 100 }; };

/** Lungimea nouă (în ax): capătul al doilea se mută, cu tot ce e legat de el. */
export function schimbaLungimea(elemente, el, L) {
  const l0 = lungime(el), d = L - l0; if (L < 0.05 || Math.abs(d) < 0.0005) return;
  const u = unitar(el), cap = { x: el.x2, y: el.y2 };
  const altele = elemente.filter(e => e.tip === el.tip && e !== el);
  const perp = altele.find(e => !paralele(e, el) && (distanta(cap, e) < 0.03));
  if (perp) mutaLinie(elemente, perp, u.x * d, u.y * d);
  if (Math.abs(lungime(el) - L) > 0.001) {
    const legate = altele.filter(e => paralele(e, el) && capete(e).some(q => aproape(q, cap)));
    el.x2 = r4(el.x1 + u.x * L); el.y2 = r4(el.y1 + u.y * L);
    for (const e of legate) if (aproape({ x: e.x1, y: e.y1 }, cap)) { e.x1 = el.x2; e.y1 = el.y2; } else { e.x2 = el.x2; e.y2 = el.y2; }
  }
  if (el.tip === 'conducta') delete el.automat;
}

export const peretele = (p, elemente, raza = 0.6) => elemente.filter(e => e.tip === 'perete').map(e => ({ e, d: distanta(p, e) })).filter(x => x.d < raza).sort((a, b) => a.d - b.d)[0]?.e ?? null;
export const pereteleGolului = (g, elemente) => peretele({ x: (g.x1 + g.x2) / 2, y: (g.y1 + g.y2) / 2 }, elemente, 0.1);
/** Pune golul pe perete, cu mijlocul lângă punct și cu totul între capete. */
export function aseazaGol(g, w, p, latime = lungime(g)) {
  const L = lungime(w), u = unitar(w), m = 0.05; latime = Math.min(latime, L - 2 * m);
  let t = (p.x - w.x1) * u.x + (p.y - w.y1) * u.y;
  t = Math.max(latime / 2 + m, Math.min(L - latime / 2 - m, t));
  const intors = g.x1 !== undefined && ((g.x2 - g.x1) * u.x + (g.y2 - g.y1) * u.y) < 0;
  const a = t - latime / 2, b = t + latime / 2, [c, d] = intors ? [b, a] : [a, b];
  Object.assign(g, { x1: r4(w.x1 + u.x * c), y1: r4(w.y1 + u.y * c), x2: r4(w.x1 + u.x * d), y2: r4(w.y1 + u.y * d), grosime: w.grosime });
}
/** Distanța de la fața interioară a colțului (primul capăt al peretelui) la marginea golului. */
export function distantaColt(g, w, elemente) {
  const u = unitar(w), a = Math.min(...capete(g).map(q => (q.x - w.x1) * u.x + (q.y - w.y1) * u.y));
  return a - marginea(w, elemente);
}
export function puneDistantaColt(g, w, elemente, d) {
  const u = unitar(w), t = d + marginea(w, elemente) + lungime(g) / 2;
  aseazaGol(g, w, { x: w.x1 + u.x * t, y: w.y1 + u.y * t });
}
const marginea = (w, elemente) => { const o = elemente.filter(e => e.tip === 'perete' && e !== w && !paralele(e, w) && distanta({ x: w.x1, y: w.y1 }, e) < 0.05); return o.length ? Math.max(...o.map(e => e.grosime)) / 2 : 0; };

// ---- aparatele la perete: spatele (−n) la 20 cm de fața peretelui, ca în program (pe acolo trece conducta) ----
export const JUMATATE = { CT: [0.22, 0.17], MG: [0.3, 0.3], Conv: [0.3, 0.09], Arz: [0.18, 0.18], Contor: [0.15, 0.2] };
const SPATIU = 0.2;
/** Axele simbolului; cutia întoarsă în oglindă (inversat) are ieșirea pe partea cealaltă. */
export const axe = e => { const a = (e.unghi || 0) * Math.PI / 180, s = eCutie(e) && e.inversat ? -1 : 1; return { u: { x: s * Math.cos(a), y: s * Math.sin(a) }, n: { x: -Math.sin(a), y: Math.cos(a) } }; };
export function lipesteDePerete(el, elemente, raza = 1.2) {
  if (el.simbol !== 'CT' && el.simbol !== 'MG') return false;
  const p = { x: el.x1, y: el.y1 }, w = elemente.filter(e => e.tip === 'perete').map(e => ({ e, d: distanta(p, e) - e.grosime / 2 })).sort((a, b) => a.d - b.d)[0];
  if (!w || w.d > raza) return false;
  return puneCuSpatele(el, w.e, proiectie(p, w.e), p);
}
function puneCuSpatele(el, w, q, p) {
  const u = unitar(w); let n = { x: -u.y, y: u.x };
  if ((p.x - q.x) * n.x + (p.y - q.y) * n.y < 0) n = { x: -n.x, y: -n.y };
  const d = w.grosime / 2 + JUMATATE[el.simbol][1] + SPATIU;
  // Nu intră în peretele de alături.
  const L = lungime(w), j = JUMATATE[el.simbol][0] + 0.15 + w.grosime / 2;
  let t = (q.x - w.x1) * u.x + (q.y - w.y1) * u.y; if (L > 2 * j) t = Math.max(j, Math.min(L - j, t));
  Object.assign(el, { x1: r4(w.x1 + u.x * t + n.x * d), y1: r4(w.y1 + u.y * t + n.y * d), unghi: Math.round((Math.atan2(-n.x, n.y) * 180 / Math.PI + 360) % 360), spatiuSpate: SPATIU });
  return true;
}
/** Rotește; aparatul de perete se mută la peretele din noul lui spate, dacă e unul aproape. */
export function roteste(el, grade, elemente) {
  el.unghi = ((el.unghi || 0) + grade + 360) % 360;
  delete el.spatiuSpate;
  if ((el.simbol !== 'CT' && el.simbol !== 'MG') || grade % 90) return;
  const s = pereteInSpate(el, elemente, 4); if (s) puneCuSpatele(el, s.w, s.q, { x: el.x1, y: el.y1 });
}
/** Peretele din spatele aparatului (pe direcția −n), cu axul la cel mult tMax m: { w, q = punctul de pe ax, t = distanța până la ax }. */
export function pereteInSpate(el, elemente, tMax) {
  const { n } = axe(el), p = { x: el.x1, y: el.y1 };
  let cel = null, t0 = tMax;
  for (const w of elemente) {
    if (w.tip !== 'perete') continue;
    const u = unitar(w), nw = { x: -u.y, y: u.x }, c = n.x * nw.x + n.y * nw.y; if (Math.abs(c) < 0.9) continue;
    const t = ((p.x - w.x1) * nw.x + (p.y - w.y1) * nw.y) / c; if (t <= 0 || t > t0) continue;
    const q = { x: p.x - n.x * t, y: p.y - n.y * t }; if (distanta(q, w) > 0.05) continue;
    t0 = t; cel = { w, q, t };
  }
  return cel;
}
/** Evacuarea centralei: din spatele ei, prin tot peretele, până la 15 cm în afara lui (ca în program). null = nu e perete în spate. */
export function evacuarea(ct, elemente) {
  const s = pereteInSpate(ct, elemente, 1.8); if (!s) return null;
  const { n } = axe(ct), g = s.w.grosime, lung = s.t + g / 2 + 0.15;
  return { grosime: g, lungime: r4(lung - JUMATATE.CT[1]), capat: { x: ct.x1 - n.x * lung, y: ct.y1 - n.y * lung } };
}
/** Peretele și-a schimbat grosimea: aparatele lipite de el rămân la 20 cm de fața lui. */
export function reaseaza(elemente) {
  for (const e of elemente) if (e.spatiuSpate && (e.simbol === 'CT' || e.simbol === 'MG')) roteste(e, 0, elemente);
}
/** Balamaua trece la celălalt capăt; ușa se deschide mai departe în aceeași parte. */
export function mutaBalama(usa) {
  [usa.x1, usa.y1, usa.x2, usa.y2] = [usa.x2, usa.y2, usa.x1, usa.y1]; usa.inversat = !usa.inversat;
}

// ---- conductele: noduri, tronsoane, îngropat / aerian ----
const cheie = q => Math.round(q.x * 50) + ';' + Math.round(q.y * 50);
/** Unește bucățile în prelungire și taie la ramificații și la semnele de pământ: fiecare element = o porțiune dreaptă între noduri. */
export function aranjeazaConducte(elemente) {
  let cond = elemente.filter(eConducta).filter(e => lungime(e) > 0.01);
  const rest = elemente.filter(e => !eConducta(e)), semne = rest.filter(e => e.simbol === 'IP' || e.simbol === 'EP').map(e => ({ x: e.x1, y: e.y1 }));
  const taie = [];
  for (const c of cond) {
    const u = unitar(c), L = lungime(c);
    const t = [...cond.filter(o => o !== c).flatMap(capete), ...semne].filter(q => distanta(q, c) < 0.02).map(q => (q.x - c.x1) * u.x + (q.y - c.y1) * u.y).filter(v => v > 0.02 && v < L - 0.02).sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.02);
    const st = [0, ...t, L];
    for (let i = 0; i < st.length - 1; i++) taie.push({ ...c, id: i ? idNou() : c.id, x1: r4(c.x1 + u.x * st[i]), y1: r4(c.y1 + u.y * st[i]), x2: r4(c.x1 + u.x * st[i + 1]), y2: r4(c.y1 + u.y * st[i + 1]) });
  }
  cond = taie.filter((c, i) => !taie.slice(0, i).some(o => (aproape(capete(o)[0], capete(c)[0]) && aproape(capete(o)[1], capete(c)[1])) || (aproape(capete(o)[0], capete(c)[1]) && aproape(capete(o)[1], capete(c)[0]))));
  for (let gata = false; !gata;) {
    gata = true;
    const noduri = new Map();
    for (const c of cond) for (const q of capete(c)) { const k = cheie(q); noduri.set(k, [...(noduri.get(k) || []), c]); }
    for (const [k, l] of noduri) {
      if (l.length !== 2 || l[0] === l[1] || semne.some(s => cheie(s) === k) || !paralele(l[0], l[1])) continue;
      const [a, b] = l, pa = capete(a).find(q => cheie(q) !== k), pb = capete(b).find(q => cheie(q) !== k);
      if (!pa || !pb) continue;
      const automat = a.automat && b.automat, primul = cheie({ x: a.x1, y: a.y1 }) === k ? [pb, pa] : [pa, pb];
      Object.assign(a, { x1: primul[0].x, y1: primul[0].y, x2: primul[1].x, y2: primul[1].y });
      if (automat) a.automat = true; else delete a.automat;
      cond = cond.filter(c => c !== b); gata = false; break;
    }
  }
  elemente.length = 0; elemente.push(...rest, ...cond);
}
/** De la contor spre consumatori: pentru fiecare conductă, dacă e îngropată și din ce capăt vine gazul. */
export function parcurge(elemente) {
  const cond = elemente.filter(eConducta), stare = new Map(); if (!cond.length) return stare;
  const semn = new Map(elemente.filter(e => e.simbol === 'IP' || e.simbol === 'EP').map(e => [cheie(e = { x: e.x1, y: e.y1, s: e.simbol }), e.s]));
  const nr = s => [...semn.values()].filter(v => v === s).length;
  const surse = elemente.filter(eSursa);
  let ramase = new Set(cond);
  while (ramase.size) {
    let start = null, d0 = 1e9;
    for (const c of ramase) for (const q of capete(c)) for (const s of surse.length ? surse : [{ x1: cond[0].x1, y1: cond[0].y1 }]) { const d = Math.hypot(q.x - s.x1, q.y - s.y1); if (d < d0) { d0 = d; start = q; } }
    const coada = [[start, nr('EP') > nr('IP')]], vazut = new Set();
    while (coada.length) {
      let [q, ingropat] = coada.shift(); const k = cheie(q); if (vazut.has(k)) continue; vazut.add(k);
      if (semn.get(k) === 'IP') ingropat = true; if (semn.get(k) === 'EP') ingropat = false;
      for (const c of ramase) {
        const [a, b] = capete(c), dinA = aproape(a, q, 0.03), dinB = aproape(b, q, 0.03);
        if (!dinA && !dinB) continue;
        stare.set(c, { ingropat, invers: !dinA }); ramase.delete(c); coada.push([dinA ? b : a, ingropat]);
      }
    }
    if (!vazut.size) break;
  }
  return stare;
}
/** Schimbă felul unui tronson: semnele OL-PE / PE-OL se așază singure la capetele porțiunii îngropate. */
export function schimbaTip(elemente, el, ingropat) {
  aranjeazaConducte(elemente);
  const t = elemente.find(e => e.id === el.id); if (!t) return;
  const st = parcurge(elemente); st.get(t).ingropat = ingropat;
  const cond = [...st.keys()];
  const fara = elemente.filter(e => !(e.simbol === 'IP' || e.simbol === 'EP') || !cond.some(c => distanta({ x: e.x1, y: e.y1 }, c) < 0.05));
  const cap = (c, sfarsit) => st.get(c).invers !== sfarsit ? { x: c.x2, y: c.y2 } : { x: c.x1, y: c.y1 };
  const pune = (c, simbol, t) => {
    const a = cap(c, false), b = cap(c, true), L = lungime(c), u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    fara.push({ id: idNou(), tip: 'simbol', simbol, x1: r4(a.x + u.x * t), y1: r4(a.y + u.y * t), unghi: Math.round((Math.atan2(u.y, u.x) * 180 / Math.PI + 360) % 360) });
  };
  const departe = c => Math.min(0.3, lungime(c) / 2);
  for (const c of cond) {
    const s = st.get(c), sus = cond.find(o => o !== c && aproape(cap(o, true), cap(c, false), 0.03));
    // De la contor pleacă supraterană (acolo stă robinetul) și intră în pământ după 30 cm.
    if (!sus && s.ingropat) pune(c, 'IP', departe(c));
    const copii = cond.filter(o => o !== c && aproape(cap(o, false), cap(c, true), 0.03));
    if (copii.length === 1) { const k = st.get(copii[0]).ingropat; if (k !== s.ingropat) pune(copii[0], k ? 'IP' : 'EP', 0); }
    else if (copii.length && !copii.every(o => st.get(o).ingropat === s.ingropat)) {
      // Ramificația cu ramuri de feluri diferite stă deasupra pământului: o singură ieșire, înaintea ei.
      if (s.ingropat) pune(c, 'EP', lungime(c) - departe(c));
      for (const o of copii) if (st.get(o).ingropat) pune(o, 'IP', departe(o));
    }
  }
  elemente.length = 0; elemente.push(...fara);
  aranjeazaConducte(elemente);
}
/** Semnul de pământ pus pe conductă se întoarce după ea. */
export function peConducta(el, elemente, raza = 0.4) {
  const c = elemente.filter(eConducta).map(e => ({ e, d: distanta({ x: el.x1, y: el.y1 }, e) })).sort((a, b) => a.d - b.d)[0];
  if (!c || c.d > raza) return false;
  const q = proiectie({ x: el.x1, y: el.y1 }, c.e), s = parcurge(elemente).get(c.e), u = unitar(c.e), f = s?.invers ? -1 : 1;
  Object.assign(el, { x1: r4(q.x), y1: r4(q.y), unghi: Math.round((Math.atan2(u.y * f, u.x * f) * 180 / Math.PI + 360) % 360) });
  return true;
}
export function cutie(elemente) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const e of elemente) for (const q of eLinie(e) ? capete(e) : [{ x: e.x1, y: e.y1 }]) { a = Math.min(a, q.x); b = Math.min(b, q.y); c = Math.max(c, q.x); d = Math.max(d, q.y); }
  for (const e of elemente) if (e.simbol === 'PRM' || e.simbol === 'PM') { const { u, n } = axe(e), l = e.simbol === 'PRM' ? 1.2 : 0.8; for (const [p, q] of [[0, 0.3], [-l, 0.3], [-l, -0.6], [0, -0.6]]) { const x = e.x1 + u.x * p + n.x * q, y = e.y1 + u.y * p + n.y * q; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } }
  return a > c ? null : { x1: a, y1: b, x2: c, y2: d };
}
