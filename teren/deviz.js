// Pagina «Deviz»: prețul îl face calculul ofertei din program (nucleul), aici sunt doar câmpurile și documentul pentru client.
import { nr } from './desen.js';
import { inPgaz, ziua } from './date.js';

const citeste = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const scrie = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const lei = v => v.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
const ALE_LUCRARII = ['Fel', 'Distribuitor', 'ProiectSpecial', 'ExecutieSpeciala', 'TaxaAtr', 'TaxaContor'];
/** Prețurile fișei: cele obișnuite din telefon, cu ce s-a schimbat la lucrarea asta. Numele sunt cele din proiectul programului. */
export const preturi = f => ({ ...citeste('preturi'), ...f.deviz });

const FIRMA = [['nume', 'Numele firmei', 'text'], ['adresa', 'Adresa', 'text'], ['cui', 'CUI', 'text'], ['regCom', 'Reg. Com.', 'text'], ['telefon', 'Telefon', 'tel'], ['email', 'Email', 'email']];

export function paginaDeviz({ zona, h, f, campNumar, alege, foaie, inchideFoaia, spune, salveaza, cere, trimite, titlu }) {
  f.deviz ??= {};
  const total = h('div', { class: 'total', role: 'status' }, 'Calculez devizul…'), rezultat = h('div'), campuri = h('div');
  zona.replaceChildren(total, rezultat, campuri);
  let nrCerere = 0, r = null;
  const cererea = plus => cere({ proiect: JSON.stringify(inPgaz(f)), preturi: preturi(f), apartamente: f.apartamente || 0, ...plus });

  async function socoteste(cuCampuri) {
    const n = ++nrCerere, x = await cererea(); if (n !== nrCerere || !zona.contains(total)) return;
    r = x.reusit ? x : null;
    if (!r) { total.replaceChildren('Devizul nu se poate face încă'); rezultat.replaceChildren(h('p', { class: 'nota' }, x.mesaj)); campuri.replaceChildren(); return; }
    arataRezultatul(); if (cuCampuri) arataCampurile(); else pune();
  }
  const schimba = (k, v) => { if (v == null || v === '') delete f.deviz[k]; else f.deviz[k] = v; salveaza(); };

  function randuri(l, explicatii) {
    return h('ul', { class: 'randuri' }, l.map(x => h('li', {}, h('span', {}, x.denumire, explicatii && h('small', {}, (x.cantitate !== 1 ? `${nr(x.cantitate, 2)} ${x.um} × ${x.pret == null ? '?' : lei(x.pret)}. ` : '') + x.explicatie)), h('b', {}, x.pret == null ? '?' : lei(x.valoare)))));
  }
  function arataRezultatul() {
    total.replaceChildren(...(r.incomplet ? ['Scrie prețul lucrării'] : [h('b', {}, lei(r.total) + ' lei'), h('span', {}, 'total de plată, cu TVA')]));
    rezultat.replaceChildren(...[
      r.avertismente.length && h('ul', { class: 'atentie' }, r.avertismente.map(t => h('li', {}, t))),
      !r.incomplet && h('div', { class: 'grup' }, 'Ce vede clientul'), !r.incomplet && randuri(r.client),
      h('button', { class: 'mare', disabled: r.incomplet, onclick: trimiteDevizul }, 'Trimite devizul'),
      h('details', { open: deschis, ontoggle: e => deschis = e.currentTarget.open }, h('summary', {}, 'Socoteala, doar pentru tine'),
        h('p', { class: 'nota' }, `${nr(r.metriAerieni, 2)} m aerieni, ${nr(r.metriIngropati, 2)} m îngropați, ${r.aparate === 1 ? 'un aparat' : r.aparate + ' aparate'}`), randuri(r.socoteala, true))
    ].filter(Boolean));
  }
  let deschis = false, taxe = [];
  /** Tariful din tabel se vede ca exemplu în câmpul gol al taxei. */
  const pune = () => { for (const [camp, inceput, k] of taxe) { const x = r.socoteala.find(q => q.denumire.startsWith(inceput)); camp.lastElementChild.placeholder = f.deviz[k] == null && x?.pret != null ? nr(x.pret, 2) : ''; } deUnde.textContent = r.distribuitor ? `${r.distribuitor}, ${r.deUnde}. Taxa goală e tariful lui, iar 0 o scoate din deviz.` : 'Localitatea nu e în listă: alege distribuitorul sau scrie taxele.'; };
  const deUnde = h('p', { class: 'nota' });

  function arataCampurile() {
    const casa = r.fel === 'casa', obisnuit = r.preturi;
    const camp = (t, k, o = {}) => { const c = campNumar(t, obisnuit[k], x => { schimba(k, x); if (x === null && !o.gol) delete f.deviz[k]; socoteste(x === null && !o.gol); }, { gol: true, z: Number.isInteger(obisnuit[k]) ? 0 : 2 }); return c; };
    const dist = h('input', { list: 'distribuitori', value: f.deviz.Distribuitor || '', placeholder: r.distribuitor || 'alege sau scrie', autocomplete: 'off', onchange: e => { schimba('Distribuitor', e.target.value.trim()); socoteste(); } });
    const atr = camp('Taxă emitere ATR', 'TaxaAtr', { gol: true }), contor = camp('Taxă montare contor', 'TaxaContor', { gol: true });
    taxe = [[atr, 'Taxă emitere', 'TaxaAtr'], [contor, 'Taxă montare', 'TaxaContor']];
    campuri.replaceChildren(
      h('div', { class: 'grup' }, 'Lucrarea'), alege([['casa', 'Casă sau apartament'], ['bloc', 'Bloc întreg'], ['societate', 'Societate']], r.fel, k => { schimba('Fel', k); socoteste(true); }),
      h('div', { class: 'grup' }, 'Prețuri în lei, cu TVA'),
      h('div', { class: 'campuri' }, ...(casa
        ? [camp('Preț de bază', 'Baza'), camp('Metri incluși', 'MetriInclusi'), camp('Metru aerian în plus', 'MetruAerian'), camp('Metru îngropat în plus', 'MetruIngropat'), camp('Aparat în plus', 'AparatInPlus'), camp('Proiect, din bază', 'Proiect'), camp('Avizare, din bază', 'Avizare')]
        : [r.fel === 'bloc' && campNumar('Apartamente', f.apartamente || r.apartamente, x => { f.apartamente = Math.max(1, Math.round(x)); salveaza(); socoteste(); }, { min: 1, z: 0 }), camp(r.fel === 'bloc' ? 'Proiect, pe apartament' : 'Proiect', 'ProiectSpecial', { gol: true }), camp(r.fel === 'bloc' ? 'Execuție, pe apartament' : 'Execuție cu materiale', 'ExecutieSpeciala', { gol: true }), camp('Avizare, pe dosar', 'Avizare')]).filter(Boolean),
        camp('Neprevăzute %', 'NeprevazuteProcent')),
      h('div', { class: 'grup' }, 'Taxele distribuitorului, cu TVA'), h('label', { class: 'camp' }, 'Distribuitor', dist), h('datalist', { id: 'distribuitori' }, r.distribuitori.map(t => h('option', { value: t }))),
      h('div', { class: 'campuri', style: 'margin-top:10px' }, atr, contor), deUnde,
      h('div', { class: 'rand coloana' },
        h('button', { class: 'simplu', onclick: () => { const p = preturi(f); for (const k of ALE_LUCRARII) delete p[k]; spune(scrie('preturi', p) ? 'Fișele noi pornesc cu aceste prețuri. Taxele rămân ale fiecărei lucrări.' : 'Telefonul nu a putut păstra prețurile.'); } }, 'Aceste prețuri și la fișele noi'),
        h('button', { class: 'simplu', onclick: () => foaieFirma() }, 'Datele firmei mele')));
    pune();
  }

  function foaieFirma(apoi = null) {
    const d = citeste('firma');
    const intrari = FIRMA.map(([k, t, tip]) => [k, h('input', { value: d[k] || '', type: tip, autocomplete: 'off' }), t]);
    foaie([h('div', { class: 'cap' }, h('b', {}, 'Datele firmei mele'), h('button', { 'aria-label': 'Închide', onclick: () => inchideFoaia() }, '✕')),
      h('p', { class: 'nota' }, 'Apar în antetul devizului. Se scriu o singură dată și rămân doar în acest telefon.'),
      h('div', { class: 'campuri' }, intrari.map(([k, i, t]) => h('label', { class: 'camp' + (k === 'nume' || k === 'adresa' ? ' lat' : '') }, t, i))),
      h('button', { class: 'mare', style: 'margin-top:14px', onclick: () => {
        const n = Object.fromEntries(intrari.map(([k, i]) => [k, i.value.trim()])); if (!n.nume) return spune('Scrie numele firmei.');
        if (!scrie('firma', n)) return spune('Telefonul nu a putut păstra datele firmei.');
        inchideFoaia(); if (apoi) apoi(); else spune('Datele firmei sunt salvate.');
      } }, apoi ? 'Continuă' : 'Salvează')]);
  }
  function trimiteDevizul() {
    if (!citeste('firma').nume) return foaieFirma(trimiteDevizul);
    const lipsa = [!f.client.trim() && 'Numele clientului', !f.adresa.trim() && 'Adresa lucrării'].filter(Boolean);
    return trimite({ titlu: 'Trimite devizul', ce: 'Devizul', previz: 'Devizul pentru client', nume: `Deviz ${titlu()} ${ziua(new Date())}`, lipsa, gata: 'Documentul pentru client nu conține socoteala și nici schița.', pregateste: async () => {
      const x = await cererea({ pdf: true, firma: citeste('firma') }); if (!x.reusit || !x.pdf) throw new Error(x.mesaj || 'Lipsește prețul lucrării.');
      // Devizul trimis își ține prețurile, chiar dacă cele obișnuite se schimbă mai târziu.
      f.deviz = Object.fromEntries(Object.entries({ ...x.preturi, ...f.deviz }).filter(([, val]) => val !== null && val !== '')); salveaza();
      return { octeti: Uint8Array.from(atob(x.pdf), c => c.charCodeAt(0)), prima: imagine(x.pagina) };
    } });
  }
  socoteste(true);
}

/** Pagina documentului, desenată pentru previzualizare până sub ultimul rând, din aceleași linii și texte ca PDF-ul (mm, originea jos). */
function imagine(l) {
  const k = 5, jos = Math.min(...l.flatMap(e => e.p.filter((_, i) => i % 2))), q = document.createElement('canvas'); q.width = 210 * k; q.height = Math.round((297 - jos + 12) * k); const x = q.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, q.width, q.height); x.scale(k, k);
  for (const e of l) {
    if (e.tip === 1) { x.fillStyle = '#000'; x.textAlign = ['left', 'center', 'right'][e.al]; x.font = `${e.gros ? 700 : 400} ${e.h * 1.39}px Helvetica,Arial,sans-serif`; x.fillText(e.text, e.p[0], 297 - e.p[1]); continue; }
    if (e.tip !== 0 && e.tip !== 3) continue;
    x.beginPath(); for (let i = 0; i < e.p.length; i += 2) x.lineTo(e.p[i], 297 - e.p[i + 1]); if (e.tip === 3) x.closePath();
    if (e.plin) { x.fillStyle = '#d9d9d9'; x.fill(); } if (e.linie) { x.lineWidth = e.linie; x.stroke(); }
  }
  return q.toDataURL('image/png');
}
