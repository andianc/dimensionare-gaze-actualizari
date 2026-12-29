// Fișele de teren stau în telefon (IndexedDB); pleacă de aici doar când proiectantul le trimite.
import { eConducta, eLinie, idNou } from './geom.js';
import { camere, numele, eBalcon } from './camere.js';
let baza = null;
const cere = r => new Promise((da, nu) => { r.onsuccess = () => da(r.result); r.onerror = () => nu(r.error); });
async function db() {
  if (baza) return baza;
  const r = indexedDB.open('teren-gaze', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('fise', { keyPath: 'id' }); r.result.createObjectStore('poze', { keyPath: 'id' }); };
  return baza = await cere(r);
}
const depozit = async (nume, mod = 'readonly') => (await db()).transaction(nume, mod).objectStore(nume);
export const fise = async () => (await cere((await depozit('fise')).getAll())).sort((a, b) => b.modificat - a.modificat);
export const fisa = async id => cere((await depozit('fise')).get(id));
export const salveaza = async f => { f.modificat = Date.now(); return cere((await depozit('fise', 'readwrite')).put(JSON.parse(JSON.stringify(f)))); };
export const punePoza = async (id, buf) => cere((await depozit('poze', 'readwrite')).put({ id, buf }));
export const poza = async id => (await cere((await depozit('poze')).get(id)))?.buf;
export const stergePoza = async id => cere((await depozit('poze', 'readwrite')).delete(id));
export async function stergeFisa(f) { for (const p of f.poze) await stergePoza(p.id); return cere((await depozit('fise', 'readwrite')).delete(f.id)); }

/** Aceleași texte ca în pasul 1 al programului; primul e cel presupus. */
export const STRUCTURI = ['Zidărie', 'Beton armat'], GEAMURI = ['Termopan sau peste 4 mm', 'Simple, de cel mult 4 mm'];
export const fisaNoua = () => ({
  id: idNou(), creat: Date.now(), modificat: Date.now(), client: '', adresa: '', telefon: '', nrAtr: '', tipImobil: 'Casă', tipContor: 'G4', structura: STRUCTURI[0], geamuri: GEAMURI[0], observatii: '',
  harta: null, poze: [], niveluri: [{ nume: 'Parter', cota: 0, inaltimeCamere: 2.6, elemente: [] }]
});

/** Felul centralelor ajunge în tabelul aparatelor doar când una nu e cea presupusă de program (etanșă). */
function centralele(f) {
  const l = f.niveluri.flatMap(n => n.elemente).filter(e => e.simbol === 'CT'); if (!l.some(e => e.tiraj === 'natural')) return [];
  return l.map(e => ({ tip: e.tiraj === 'natural' ? 'Cazan cu tiraj natural' : 'Cazan cu tiraj forțat și cameră de ardere etanșă', numarBucati: 1, debitUnitarM3h: e.putereKw ? Math.round(e.putereKw / 9.45 * 1000) / 1000 : 2.7, categorie: 'Incalzire', putereKw: e.putereKw || 0 }));
}
/** Proiectul în formatul programului (.pgaz), cu secțiunea «teren» în plus. */
export function inPgaz(f, { cuConducte = true } = {}) {
  const contor = f.niveluri.flatMap(n => n.elemente).find(e => ['PRM', 'PM', 'Contor'].includes(e.simbol) && !e.pasant), tipContor = contor?.marime || f.tipContor;
  const el = e => {
    const o = { tip: e.tip, x1: e.x1, y1: e.y1 };
    if (eLinie(e)) Object.assign(o, { x2: e.x2, y2: e.y2 }); else if (e.tip === 'simbol') Object.assign(o, { x2: e.x1, y2: e.y1 });
    for (const k of ['grosime', 'simbol', 'text', 'unghi', 'inversat', 'inaltimeText', 'inaltimeGol', 'spatiuSpate', 'automat', 'pasant']) if (e[k]) o[k] = e[k];
    if (e.inaltime) o.inaltimePerete = e.inaltime;
    if (e.putereKw) o.putereKw = e.putereKw;
    if (e.marime && (e.pasant || e.marime !== tipContor)) o.marimeContor = e.marime;
    return o;
  };
  // Balconul e în afara imobilului: programul nu îl socotește încăpere, iar geamurile spre el dau în exterior.
  const balcoane = n => camere(n.elemente).map(r => numele(r, n.elemente)).filter(t => eBalcon(t?.text)).map(t => ({ tip: 'nu_incapere', x1: t.x1, y1: t.y1 }));
  const nivel = n => ({ numeNivel: n.nume === 'Parter' ? '' : n.nume, cotaNivel: n.cota, scara: 100, inaltimeCamere: n.inaltimeCamere, niveluri: [], elemente: [...n.elemente.filter(e => cuConducte || !eConducta(e)).map(el), ...balcoane(n)] });
  const plan = nivel(f.niveluri[0]); plan.niveluri = f.niveluri.slice(1).map(nivel);
  const p = {
    numarProiect: '', dataProiect: ziua(new Date()), numeClient: f.client.trim(), adresaInstalatie: f.adresa.trim(), numarAtr: f.nrAtr.trim(), dataAtr: '',
    tipImobil: f.tipImobil, tipContor, numarApartamente: (f.deviz?.Fel ? f.deviz.Fel === 'bloc' : f.tipImobil === 'Bloc') && f.apartamente || 1, aparate: centralele(f),
    structuraCladirii: f.structura || STRUCTURI[0], geamuri: f.geamuri || GEAMURI[0], incaperi: [], planImobil: plan
  };
  if (f.harta) p.harta = { sursa: 'osm', centruLat: f.harta.lat, centruLon: f.harta.lon, zoom: 18, marcajLat: f.harta.lat, marcajLon: f.harta.lon, caleImagine: '', marcajX: -1, marcajY: -1 };
  const note = f.niveluri.flatMap(n => n.elemente.filter(e => e.nota).map(e => `${e.simbol || e.tip} (${n.nume}): ${e.nota}`));
  return {
    versiune: 1, versiuneProgram: '1.47.3', puncte: [], tronsoane: [], proiect: p,
    teren: {
      versiune: 1, creat: new Date(f.creat).toISOString(), telefon: f.telefon.trim(), observatii: f.observatii.trim(), note,
      precizieM: f.harta?.precizie ?? null, poze: f.poze.map((q, i) => ({ nr: i + 1, nota: q.nota || '', cand: new Date(q.cand).toISOString(), nivel: q.nivel ?? null, x: q.x ?? null, y: q.y ?? null }))
    }
  };
}
export const ziua = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
