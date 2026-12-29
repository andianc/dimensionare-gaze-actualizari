// Traseul conductei îl calculează chiar regulile programului de pe calculator, compilate pentru telefon.
import { inPgaz, fisaNoua } from './date.js';
import { eConducta, eCutie, aranjeazaConducte, idNou, r4 } from './geom.js';
let punte = null;
export const pregateste = () => punte ??= (async () => {
  const { dotnet } = await import('./nucleu/dotnet.js');
  const r = await dotnet.withApplicationCulture('ro-RO').create();
  return (await r.getAssemblyExports(r.getConfig().mainAssemblyName)).Punte;
})().catch(e => { punte = null; throw e; });

/** Prețul lucrării, din calculul ofertei programului; cererea e descrisă în DevizTeren.vb. */
export const deviz = async cerere => JSON.parse((await pregateste()).Deviz(JSON.stringify(cerere)));

/** Problemele schiței, după aceleași reguli ca planul G2 din program: {reusit, probleme}. */
export const verifica = async proiect => JSON.parse((await pregateste()).Verifica(proiect));

/** Trasează nivelul dat. Robineții, electrovalvele și detectoarele le pune programul de pe calculator, la import. */
export async function traseaza(f, nivel) {
  const P = await pregateste();
  const n = f.niveluri[nivel], fix = n.elemente.filter(e => !eConducta(e));
  const copie = { ...fisaNoua(), ...f, niveluri: f.niveluri.map((x, i) => i === nivel ? { ...x, elemente: fix } : x) };
  const r = JSON.parse(P.Traseaza(JSON.stringify(inPgaz(copie)), nivel, false));
  if (!r.reusit) return r;
  let plan = JSON.parse(r.proiect).proiect.planImobil; if (nivel) plan = plan.niveluri[nivel - 1];
  // Primele elemente sunt cele trimise, în aceeași ordine: aparatele pot fi mutate la perete.
  const elemente = fix.map((e, i) => { const q = plan.elemente[i]; return e.tip === 'simbol' && q?.simbol === e.simbol ? { ...e, x1: r4(q.x1), y1: r4(q.y1), unghi: q.unghi || 0, ...(q.spatiuSpate ? { spatiuSpate: q.spatiuSpate } : {}), ...(eCutie(e) ? { inversat: !!q.inversat } : {}) } : e; });
  for (const c of plan.elemente.filter(eConducta)) elemente.push({ id: idNou(), tip: 'conducta', x1: r4(c.x1), y1: r4(c.y1), x2: r4(c.x2), y2: r4(c.y2), automat: true });
  aranjeazaConducte(elemente);
  return { ...r, elemente };
}
