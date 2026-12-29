// Calculul traseului merge pe firul lui, ca desenul să nu se oprească.
import { traseaza, deviz, verifica, pregateste } from './traseu.js';
// Cu «self.onmessage» pus, .NET se crede fir ajutător și nu mai pornește.
addEventListener('message', async ({ data: { nr, f, nivel, cerere, proiect } }) => {
  try { if (nr === 0) { await pregateste(); return; } if (cerere) { postMessage({ nr, r: await deviz(cerere) }); return; } if (proiect) { postMessage({ nr, r: await verifica(proiect) }); return; } postMessage({ nr, r: await traseaza(f, nivel) }); }
  catch (e) { postMessage({ nr, r: { reusit: false, mesaj: (cerere ? 'Devizul' : proiect ? 'Verificarea' : 'Traseul') + ' nu a putut fi calculat: ' + (e?.message || e) } }); }
});
