// Camerele: zonele închise de pereți. Mărimea lor interioară e cea măsurată pe teren, deci ea nu se schimbă când o cameră se mută
// sau se lipește de alta; pereții se refac după camere: unul singur între două camere, cei exteriori spre afară.
import { r4, idNou, lungime, eGol, eConducta, pereteleGolului, aseazaGol, distanta, scadereCapete, INTRARE, evacuarea } from './geom.js';
export const EXTERIOR = 0.3, INTERIOR = 0.1; // grosimile implicite cerute de Andrei
/** Balconul e în afara imobilului: pereții lui sunt subțiri, iar cel dinspre cameră rămâne perete exterior. */
export const eBalcon = t => /^\s*(balcon|loggia|logie)/i.test(t || '');
export const grosExterior = r => r.balcon ? INTERIOR : EXTERIOR;
export const grosIntre = (a, b) => !!a.balcon !== !!b.balcon ? EXTERIOR : INTERIOR;
const COMUN = 0.5; // până la atât între două camere e un singur perete
const MIN = 0.3;
/** Laturile: k = axa pe care stă latura, c = coordonata ei în dreptunghi, s = semnul spre afară; j, a, b = axa și capetele de-a lungul ei. */
const LATURI = { st: { k: 'x', c: 'x1', s: -1, a: 'y1', b: 'y2', opus: 'dr', capete: ['jos', 'sus'] }, dr: { k: 'x', c: 'x2', s: 1, a: 'y1', b: 'y2', opus: 'st', capete: ['jos', 'sus'] }, jos: { k: 'y', c: 'y1', s: -1, a: 'x1', b: 'x2', opus: 'sus', capete: ['st', 'dr'] }, sus: { k: 'y', c: 'y2', s: 1, a: 'x1', b: 'x2', opus: 'jos', capete: ['st', 'dr'] } };
const ax = w => Math.abs(w.x1 - w.x2) < 0.02 ? 'x' : Math.abs(w.y1 - w.y2) < 0.02 ? 'y' : null;
/** Peretele drept: axa lui, coordonata axului și capetele. */
const drept = w => { const k = ax(w); if (!k) return null; const j = k === 'x' ? 'y' : 'x'; return { k, c: w[k + '1'], a: Math.min(w[j + '1'], w[j + '2']), b: Math.max(w[j + '1'], w[j + '2']) }; };
const scade = (liber, a, b) => liber.flatMap(([m, n]) => [[m, Math.min(n, a)], [Math.max(m, b), n]].filter(([p, q]) => q - p > 0.05));
const acopera = (a, b, c, d) => Math.min(b, d) - Math.max(a, c);

/** Cât se prelungește capătul peretelui ca să ajungă la fața cealaltă a peretelui de care se leagă (ca pe planșa G2). */
export function prelungire(w, q, pereti) {
  const k = ax(w); let g = 0;
  for (const o of pereti) if (o !== w && (!k || ax(o) !== k) && distanta(q, o) < 0.03) g = Math.max(g, o.grosime);
  return g / 2;
}
/** Zonele închise de pereți: {x1,y1,x2,y2} la interior; dreptunghi = false la cele în L. */
export function camere(elemente) {
  const pereti = elemente.filter(e => e.tip === 'perete' && lungime(e) > 0.05), S = [];
  for (const w of pereti) {
    const d = drept(w); if (!d) continue; const [p, q] = d.k === 'x' ? [{ x: d.c, y: d.a }, { x: d.c, y: d.b }] : [{ x: d.a, y: d.c }, { x: d.b, y: d.c }];
    const h = w.grosime / 2, a = d.a - prelungire(w, p, pereti), b = d.b + prelungire(w, q, pereti);
    S.push(d.k === 'x' ? { x1: d.c - h, x2: d.c + h, y1: a, y2: b } : { x1: a, x2: b, y1: d.c - h, y2: d.c + h });
  }
  if (S.length < 3) return [];
  const axa = l => { const r = []; for (const v of l.sort((a, b) => a - b)) if (!r.length || v - r.at(-1) > 0.004) r.push(v); return [r[0] - 1, ...r, r.at(-1) + 1]; };
  const X = axa(S.flatMap(s => [s.x1, s.x2])), Y = axa(S.flatMap(s => [s.y1, s.y2])), n = X.length - 1, m = Y.length - 1, plin = new Int32Array(n * m);
  const loc = (l, v) => { let i = 0; while (i < l.length - 1 && l[i] < v - 0.005) i++; return i; };
  for (const s of S) for (let i = loc(X, s.x1), i2 = loc(X, s.x2); i < i2; i++) for (let j = loc(Y, s.y1), j2 = loc(Y, s.y2); j < j2; j++) plin[i * m + j] = -1;
  const r = [];
  for (let z = 0, nr = 0; z < n * m; z++) {
    if (plin[z]) continue; nr++; const cel = [], coada = [z]; plin[z] = nr; let afara = false;
    while (coada.length) { const q = coada.pop(), i = Math.floor(q / m), j = q % m; cel.push([i, j]); if (!i || !j || i === n - 1 || j === m - 1) afara = true; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) if (a >= 0 && b >= 0 && a < n && b < m && !plin[a * m + b]) { plin[a * m + b] = nr; coada.push(a * m + b); } }
    if (afara) continue;
    // Latura = fața cea mai lungă; treptele mici (pereți de grosimi diferite, din schițe vechi) nu strică dreptunghiul.
    const inz = (i, j) => plin[i * m + j] === nr, fata = (sir, dinspre) => { const t = new Map(); for (const [i, j] of cel) { const [a, b, v, l] = dinspre(i, j); if (!(a >= 0 && b >= 0 && inz(a, b))) t.set(v, (t.get(v) || 0) + l); } const e = [...t].sort((a, b) => b[1] - a[1]); return [e[0][0], Math.max(...e.map(q => q[1] < 0.17 ? 0 : Math.abs(q[0] - e[0][0])))]; };
    const lx = i => X[i + 1] - X[i], ly = j => Y[j + 1] - Y[j];
    const l = [fata('x1', (i, j) => [i - 1, j, X[i], ly(j)]), fata('x2', (i, j) => [i + 1, j, X[i + 1], ly(j)]), fata('y1', (i, j) => [i, j - 1, Y[j], lx(i)]), fata('y2', (i, j) => [i, j + 1, Y[j + 1], lx(i)])];
    const [x1, x2, y1, y2] = l.map(q => r4(q[0]));
    const b = [Math.min(...cel.map(q => X[q[0]])), Math.max(...cel.map(q => X[q[0] + 1])), Math.min(...cel.map(q => Y[q[1]])), Math.max(...cel.map(q => Y[q[1] + 1]))];
    if (b[1] - b[0] < MIN || b[3] - b[2] < MIN) continue;
    if (l.every(q => q[1] < 0.17)) r.push({ x1, y1, x2, y2, dreptunghi: true }); else r.push({ x1: b[0], y1: b[2], x2: b[1], y2: b[3], dreptunghi: false, celule: cel.map(([i, j]) => [X[i], Y[j], X[i + 1], Y[j + 1]]) });
  }
  return r;
}
export const contine = (r, p, m = 0) => r.celule ? r.celule.some(z => p.x >= z[0] && p.y >= z[1] && p.x <= z[2] && p.y <= z[3]) : p.x > r.x1 - m && p.x < r.x2 + m && p.y > r.y1 - m && p.y < r.y2 + m;

export const numele = (r, elemente) => elemente.find(e => e.tip === 'text' && contine(r, { x: e.x1, y: e.y1 }));

/** Ce ține de camere în schița dată: pereții fiecărei laturi, golurile, ce e înăuntru. Din ea se reface schița după mutare. */
export function pregateste(elemente) {
  const rooms = camere(elemente).filter(r => r.dreptunghi).map(r => { const { x1, y1, x2, y2 } = r; return { x1, y1, x2, y2, ...(eBalcon(numele(r, elemente)?.text) ? { balcon: true } : {}) }; });
  const laturi = rooms.map(() => ({ st: [], dr: [], jos: [], sus: [] })), libere = [], pereteDe = new Map();
  for (const w of elemente.filter(e => e.tip === 'perete')) {
    const d = drept(w), de = []; let ramas = d ? [[d.a, d.b]] : null;
    if (d) rooms.forEach((r, i) => { for (const [s, L] of Object.entries(LATURI)) if (L.k === d.k && Math.abs(d.c - L.s * w.grosime / 2 - r[L.c]) < 0.17 && acopera(d.a, d.b, r[L.a], r[L.b]) > 0.05) { de.push({ i, s }); ramas = scade(ramas, r[L.a] - 0.15, r[L.b] + 0.15); } });
    if (!de.length) { libere.push(w); continue; }
    pereteDe.set(w, de);
    for (const o of de) laturi[o.i][o.s].push({ w, d, comun: de.length > 1 });
    const j = d.k === 'x' ? 'y' : 'x';
    for (const [a, b] of ramas) if (b - a > 0.35) libere.push({ ...w, id: idNou(), [d.k + '1']: d.c, [d.k + '2']: d.c, [j + '1']: r4(a), [j + '2']: r4(b) });
  }
  const goluri = new Map(), inauntru = new Map(), centru = e => ({ x: (e.x1 + (e.x2 ?? e.x1)) / 2, y: (e.y1 + (e.y2 ?? e.y1)) / 2 });
  for (const e of elemente) {
    if (e.tip === 'perete' || e.tip === 'gard' || eConducta(e)) continue;
    if (eGol(e)) { const de = pereteDe.get(pereteleGolului(e, elemente)); if (de) goluri.set(e, de); continue; }
    const p = centru(e), l = rooms.map((_, i) => i).filter(i => contine(rooms[i], p) && (e.tip !== 'cota' || (contine(rooms[i], { x: e.x1, y: e.y1 }, 0.4) && contine(rooms[i], { x: e.x2, y: e.y2 }, 0.4))));
    if (!l.length && e.tip === 'punct_traseu' && e.text === INTRARE) l.push(...rooms.map((_, i) => i).filter(i => contine(rooms[i], p, 0.35)));
    if (l.length) inauntru.set(e, l);
  }
  return { elemente: elemente.slice(), rooms, laturi, libere, goluri, inauntru };
}
/** Vecinele unei laturi: camerele de dincolo de un perete comun, cu porțiunea pe care se ating și grosimea dintre ele. */
export function vecine(rooms, i, s) {
  const L = LATURI[s], O = LATURI[L.opus], r = rooms[i];
  return rooms.map((v, j) => ({ j, g: r4((v[O.c] - r[L.c]) * L.s), a: Math.max(r[L.a], v[L.a]), b: Math.min(r[L.b], v[L.b]) })).filter(v => v.j !== i && v.g > 0.01 && v.g <= COMUN + 0.001 && v.b - v.a > 0.05);
}

/** Schița nouă, cu camerele la locul dat (aceeași ordine ca în b.rooms; cele în plus sunt noi). mutata = camera mutată. */
export function construieste(b, rooms, { mutata = -1, faraConducte = false } = {}) {
  const V = rooms.map((_, i) => Object.fromEntries(Object.keys(LATURI).map(s => [s, vecine(rooms, i, s)])));
  const vechi = (i, s) => b.laturi[i]?.[s] || [];
  const potrivit = (i, s, a, z, doarExterior) => { const L = LATURI[s], d = b.rooms[i] ? rooms[i][L.a] - b.rooms[i][L.a] : 0; return vechi(i, s).filter(q => !doarExterior || (!q.comun && !!b.rooms[i].balcon === !!rooms[i].balcon)).map(q => ({ ...q, m: acopera(q.d.a + d, q.d.b + d, a, z) })).sort((p, q) => q.m - p.m); };
  const grosExt = (i, s, a, z) => potrivit(i, s, a, z, true)[0]?.w.grosime ?? grosExterior(rooms[i]);
  // Grosimea peretelui de pe latura s, la capătul dat (cota de-a lungul ei).
  const grosLa = (i, s, t) => V[i][s].find(v => t > v.a - 0.02 && t < v.b + 0.02)?.g ?? grosExt(i, s, t, t);
  const cap = (i, s, sus) => { const L = LATURI[s], p = L.capete[sus ? 1 : 0], r = rooms[i]; return r[sus ? L.b : L.a] + (sus ? 1 : -1) * grosLa(i, p, r[L.c]) / 2; };
  const noi = [], folosite = new Set();
  const pune = (i, s, k, c, a, z, grosime, altii = []) => {
    const j = k === 'x' ? 'y' : 'x', p = [[i, s], ...altii].flatMap(([q, t]) => potrivit(q, t, a, z)).filter(q => q.m > 0), v = p.find(q => !folosite.has(q.w.id)); if (v) folosite.add(v.w.id);
    const inaltime = rooms[i].inaltime ?? p[0]?.w.inaltime, w = { id: v?.w.id ?? idNou(), tip: 'perete', [k + '1']: r4(c), [j + '1']: r4(a), [k + '2']: r4(c), [j + '2']: r4(z), grosime: r4(grosime), ...(inaltime ? { inaltime } : {}) };
    noi.push({ w, de: [[i, s], ...altii] });
  };
  rooms.forEach((r, i) => {
    for (const [s, L] of Object.entries(LATURI)) {
      let liber = [[cap(i, s, false), cap(i, s, true)]];
      for (const v of V[i][s]) {
        const q = rooms[v.j], jos = r[L.a] >= q[L.a] ? cap(i, s, false) : cap(v.j, L.opus, false), sus = r[L.b] <= q[L.b] ? cap(i, s, true) : cap(v.j, L.opus, true);
        liber = scade(liber, jos, sus);
        if (L.s > 0) pune(i, s, L.k, r[L.c] + v.g / 2, jos, sus, v.g, [[v.j, L.opus]]);
      }
      for (const w of b.libere) { const d = drept(w); if (d && d.k === L.k && Math.abs(d.c - L.s * w.grosime / 2 - r[L.c]) < 0.05) liber = scade(liber, d.a, d.b); }
      for (const [a, z] of liber) { const g = grosExt(i, s, a, z); pune(i, s, L.k, r[L.c] + L.s * g / 2, a, z, g); }
    }
  });
  // Lângă balcon, peretele camerei continuă cu aceeași grosime: rămâne unul singur.
  for (let t = 0; t < noi.length; t++) {
    const { w, de } = noi[t]; if (de.length > 1) continue; const d = drept(w), j = d?.k === 'x' ? 'y' : 'x';
    const o = d && noi.find(q => { const z = q !== noi[t] && Math.abs(q.w.grosime - w.grosime) < 0.004 && q.de.some(p => p[0] === de[0][0] && p[1] === de[0][1]) && drept(q.w); return z && z.k === d.k && Math.abs(z.c - d.c) < 0.004 && Math.min(z.b, d.b) - Math.max(z.a, d.a) > -0.06; });
    if (!o) continue; const z = drept(o.w); o.w[j + '1'] = r4(Math.min(z.a, d.a)); o.w[j + '2'] = r4(Math.max(z.b, d.b)); noi.splice(t, 1); t = -1;
  }
  const muta = (e, i, simplu) => {
    const v = b.rooms[i], n = rooms[i]; if (!v || !n) return { ...e }; const c = { ...e };
    for (const k of ['x', 'y']) { const p = e.x2 === undefined || e.tip === 'simbol' ? e[k + '1'] : (e[k + '1'] + e[k + '2']) / 2, d1 = n[k + '1'] - v[k + '1'], d2 = n[k + '2'] - v[k + '2'], d = simplu ? (d1 + d2) / 2 : p - v[k + '1'] < v[k + '2'] - p ? d1 : d2; c[k + '1'] = r4(e[k + '1'] + d); if (c[k + '2'] !== undefined) c[k + '2'] = r4(e[k + '2'] + d); }
    return c;
  };
  const stapan = l => l.map(q => q.i ?? q).find(i => i !== mutata) ?? (l[0].i ?? l[0]);
  const alte = [];
  for (const e of b.elemente) {
    if (e.tip === 'perete' || (faraConducte && eConducta(e) && e.automat)) continue;
    if (b.goluri.has(e)) {
      const de = b.goluri.get(e), i = stapan(de), s = de.find(q => q.i === i).s, L = LATURI[s], g = muta(e, i); if (!rooms[i]) continue;
      const j = L.k === 'x' ? 'y' : 'x', p = { [L.k]: rooms[i][L.c], [j]: (g[j + '1'] + g[j + '2']) / 2 }, lat = lungime(e);
      const w = noi.filter(q => q.de.some(o => o[0] === i && o[1] === s)).map(q => ({ w: q.w, d: Math.max(0, Math.min(q.w[j + '1'], q.w[j + '2']) + lat / 2 - p[j], p[j] - Math.max(q.w[j + '1'], q.w[j + '2']) + lat / 2) + (lungime(q.w) < lat + 0.1 ? 5 : 0) })).sort((a, c) => a.d - c.d)[0]?.w;
      if (w) aseazaGol(g, w, p, lat); alte.push(g); continue;
    }
    alte.push(b.inauntru.has(e) ? muta(e, stapan(b.inauntru.get(e)), e.tip === 'text') : { ...e });
  }
  // Pereții desenați de mână rămân legați de peretele de care se opreau.
  const libere = b.libere.map(w => {
    const c = { ...w }, d = drept(w); if (!d) return c; const k = d.k === 'x' ? 'y' : 'x';
    for (const n of ['1', '2']) { const q = { x: w['x' + n], y: w['y' + n] }, o = b.elemente.find(e => e.tip === 'perete' && ax(e) === k && !b.libere.includes(e) && distanta(q, e) < 0.05), nou = o && noi.find(z => z.w.id === o.id)?.w; if (nou) c[k + n] = r4(c[k + n] + nou[k + '1'] - o[k + '1']); }
    return c;
  });
  return [...libere, ...noi.map(q => q.w), ...alte];
}

/** Locul camerei lăsate de deget: lipită de vecine (un singur perete între ele), aliniată la colțuri, din 10 în 10 cm față de colțul vecinei. bun = nu stă peste alta. */
export function asaza(r, altele, raza, libere = []) {
  const l = r.x2 - r.x1, h = r.y2 - r.y1, m = { x: l, y: h }, q = { x: r.x1, y: r.y1 }, fix = {};
  const pas = v => Math.round(v * 10) / 10, prag = Math.max(raza, 0.6);
  const ov = (v, k) => Math.min(q[k] + m[k], v[k + '2']) - Math.max(q[k], v[k + '1']);
  const langa = (v, k) => { q[k] = q[k] + m[k] / 2 > (v[k + '1'] + v[k + '2']) / 2 ? v[k + '2'] + grosIntre(r, v) : v[k + '1'] - grosIntre(r, v) - m[k]; fix[k] = v; };
  for (let t = 0; t < 3; t++) {
    const l = altele.map(v => ({ v, x: ov(v, 'x'), y: ov(v, 'y') })).map(o => ({ ...o, d: Math.max(-o.x, -o.y) })).sort((a, b) => a.d - b.d);
    for (const { v } of l) {
      const x = ov(v, 'x'), y = ov(v, 'y');
      if (x > 0 && y > 0) { const k = fix.x && !fix.y ? 'y' : fix.y && !fix.x ? 'x' : x < y ? 'x' : 'y'; if (!fix[k] || fix[k] === v) langa(v, k); }
      else if (y > 0 && -x < prag && !fix.x) langa(v, 'x');
      else if (x > 0 && -y < prag && !fix.y) langa(v, 'y');
      else if (x <= 0 && y <= 0 && -x < 0.6 && -y < 0.6 && !fix.x && !fix.y) { const k = x > y ? 'y' : 'x', j = k === 'x' ? 'y' : 'x'; langa(v, k); q[j] = q[j] > v[j + '1'] ? v[j + '2'] - 0.2 : v[j + '1'] + 0.2 - m[j]; }
    }
  }
  for (const k of ['x', 'y']) {
    const j = k === 'x' ? 'y' : 'x'; if (fix[k]) continue;
    const w = libere.map(e => ({ e, d: drept(e) })).filter(o => o.d?.k === k && acopera(o.d.a, o.d.b, q[j], q[j] + m[j]) > 0.2).flatMap(o => [o.d.c + o.e.grosime / 2, o.d.c - o.e.grosime / 2 - m[k]]).sort((a, b) => Math.abs(a - q[k]) - Math.abs(b - q[k]))[0];
    if (w !== undefined && Math.abs(w - q[k]) < raza) { q[k] = w; continue; }
    // Întâi colțurile camerei de care e lipită, apoi ale celorlalte.
    const baza = fix[j], cap = (baza ? [baza] : altele).flatMap(v => [v[k + '1'], v[k + '2'] - m[k]]).sort((a, b) => Math.abs(a - q[k]) - Math.abs(b - q[k]))[0];
    if (cap !== undefined && Math.abs(cap - q[k]) < Math.min(raza * 0.6, 0.3)) q[k] = cap; else q[k] = baza ? baza[k + '1'] + pas(q[k] - baza[k + '1']) : pas(q[k]);
  }
  // Vecinele se ating pe cel puțin 20 cm, altfel n-ar avea perete comun.
  for (const k of ['x', 'y']) { const j = k === 'x' ? 'y' : 'x', v = fix[k]; if (v && !fix[j] && ov(v, j) < 0.2) q[j] = q[j] > v[j + '1'] ? v[j + '2'] - 0.2 : v[j + '1'] + 0.2 - m[j]; }
  const n = { x1: r4(q.x), y1: r4(q.y), x2: r4(q.x + l), y2: r4(q.y + h) };
  return { r: { ...r, ...n }, bun: altele.every(v => !sePeste(n, v)) };
}
export const sePeste = (a, b) => acopera(a.x1, a.x2, b.x1, b.x2) > 0.01 - 0.03 && acopera(a.y1, a.y2, b.y1, b.y2) > 0.01 - 0.03;

/** Distanțele dintre colțurile camerei i și ale celor lipite de ea; semnul + = camera i trece dincolo de vecină. */
export function distante(rooms, i) {
  const r = rooms[i], l = [], exterior = EXTERIOR; if (!r) return l;
  for (const [s, L] of Object.entries(LATURI)) for (const v of vecine(rooms, i, s)) {
    const q = rooms[v.j], O = LATURI[L.opus];
    for (const sus of [false, true]) {
      const c = sus ? L.b : L.a, f = sus ? 1 : -1, val = r4((r[c] - q[c]) * f), e = f * exterior, j = L.k === 'x' ? 'y' : 'x';
      // Linia de cotă stă în locul liber, lângă camera mai scurtă.
      const la = val >= 0 ? r[L.c] + L.s * (exterior + 0.35) : q[O.c] - L.s * (exterior + 0.35), spre = val >= 0 ? L.s : -L.s;
      l.push({ j: v.j, lat: s, capat: L.capete[sus ? 1 : 0], val, ating: v.b - v.a, axa: L.k, spre, p: { [L.k]: la, [j]: q[c] + e }, q: { [L.k]: la, [j]: r[c] + e } });
    }
  }
  return l;
}

/** Latura s a camerei i se mută cu d; camerele lipite de ea se mută întregi, ca mărimile măsurate să rămână. */
export function impinge(rooms, i, s, d, doarMuta = false) {
  const n = rooms.map(r => ({ ...r })), L = LATURI[s], cu = new Set(), coada = [i];
  while (coada.length) { const q = coada.pop(); for (const v of vecine(rooms, q, s)) if (v.j !== i && !cu.has(v.j)) { cu.add(v.j); coada.push(v.j); } }
  if (!doarMuta) n[i][L.c] = r4(n[i][L.c] + d);
  if (n[i][L.b.replace(/./, L.k)] - n[i][L.a.replace(/./, L.k)] < MIN) return null;
  for (const j of cu) for (const c of [L.k + '1', L.k + '2']) n[j][c] = r4(n[j][c] + d);
  // Camera depărtată de cele lipite împinge mai departe ce ajunge sub ea.
  for (let t = 0; t < rooms.length; t++) for (let j = 0; j < n.length; j++) if (j !== i && !cu.has(j) && [i, ...cu].some(q => sePeste(n[q], n[j]))) { cu.add(j); for (const c of [L.k + '1', L.k + '2']) n[j][c] = r4(n[j][c] + d); }
  return n.some((a, x) => n.some((c, y) => y > x && sePeste(a, c))) ? null : n;
}
/** Peretele tras cu degetul: se mută fețele tuturor camerelor de pe linia lui (una crește, cealaltă scade). */
export function mutaLatura(rooms, i, s, d) {
  const n = rooms.map(r => ({ ...r })), grup = new Set([i + s]), coada = [[i, s]];
  while (coada.length) { const [q, t] = coada.pop(), L = LATURI[t]; n[q][L.c] = r4(n[q][L.c] + d); for (const v of vecine(rooms, q, t)) if (!grup.has(v.j + L.opus)) { grup.add(v.j + L.opus); coada.push([v.j, L.opus]); } }
  return n.some((a, x) => a.x2 - a.x1 < 0.5 || a.y2 - a.y1 < 0.5 || n.some((c, y) => y > x && sePeste(a, c))) ? null : n;
}
/** Latura de cameră pe care stă peretele: la un perete comun, a camerei căreia îi e pe toată lungimea. */
export function laturaPeretelui(b, w) {
  const l = []; b.laturi.forEach((q, i) => { for (const s in q) if (q[s].some(o => o.w === w)) { const L = LATURI[s]; l.push({ i, s, lung: b.rooms[i][L.b] - b.rooms[i][L.a] }); } });
  return l.sort((a, c) => a.lung - c.lung)[0] || null;
}
/** Lungimea interioară a peretelui: a camerei, dacă ține toată latura ei; altfel, fața liberă dintre pereții de la capete. */
export function lungimeInterioara(b, w, elemente) {
  const d = drept(w), l = []; if (d) b.laturi.forEach((q, i) => { for (const s in q) if (q[s].some(o => o.w === w)) { const L = LATURI[s], r = b.rooms[i], m = r[L.b] - r[L.a]; if (acopera(d.a, d.b, r[L.a], r[L.b]) > m - 0.02) l.push(m); } });
  return l.length ? r4(Math.min(...l)) : lungime(w) - scadereCapete(w, elemente);
}
/** Un pas de 10 cm într-o direcție; null dacă acolo e altă cameră sau camera e lipită și nu se desprinde. */
export function pas(b, i, k, semn) {
  const r = b.rooms[i], altele = b.rooms.filter((_, j) => j !== i), m = asaza({ ...r, [k + '1']: r[k + '1'] + semn * 0.1, [k + '2']: r[k + '2'] + semn * 0.1 }, altele, 0, b.libere), j = k === 'x' ? 'y' : 'x', d = (m.r[k + '1'] - r[k + '1']) * semn;
  return m.bun && d > 0.004 && d < 0.16 && Math.abs(m.r[j + '1'] - r[j + '1']) < 0.004 ? m.r : null;
}
/** Capătul de sus / din dreapta al laturii (acolo se mută când se scrie altă lungime). */
export const capatul = s => LATURI[s].capete[1];
/** Pereții refăcuți lasă fiecare cameră întreagă (două camere atinse doar la colț și-ar intra una în alta cu pereții). */
export function curat(rooms, elemente) {
  const g = camere(elemente); return rooms.every(r => g.some(q => q.dreptunghi && ['x1', 'y1', 'x2', 'y2'].every(k => Math.abs(q[k] - r[k]) < 0.01)));
}
/** Evacuarea centralei ar da în altă cameră (balconul e în afara imobilului). */
export function evacuareInCamera(ct, elemente, zone = camere(elemente)) {
  const p = evacuarea(ct, elemente)?.capat;
  return !!p && zone.some(r => (r.celule || [[r.x1, r.y1, r.x2, r.y2]]).some(q => p.x > q[0] && p.x < q[2] && p.y > q[1] && p.y < q[3]) && !eBalcon(numele(r, elemente)?.text));
}
