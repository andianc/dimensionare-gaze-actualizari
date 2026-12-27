// Calculul traseului merge pe firul lui, ca desenul să nu se oprească.
import { traseaza, deviz, pregateste } from './traseu.js';
// Cu «self.onmessage» pus, .NET se crede fir ajutător și nu mai pornește.
addEventListener('message', async ({ data: { nr, f, nivel, cerere } }) => {
  try { if (nr === 0) { await pregateste(); return; } if (cerere) { postMessage({ nr, r: await deviz(cerere) }); return; } postMessage({ nr, r: await traseaza(f, nivel) }); }
  catch (e) { postMessage({ nr, r: { reusit: false, mesaj: (cerere ? 'Devizul' : 'Traseul') + ' nu a putut fi calculat: ' + (e?.message || e) } }); }
});
