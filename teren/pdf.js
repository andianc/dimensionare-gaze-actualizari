// Fișa de teren e un PDF: îl deschide oricine primește mesajul, iar programul scoate din el planul și pozele.
const enc = new TextEncoder();
/** pagini: [{l, h, imagini:[{date:Uint8Array, lpx, hpx, x, y, l, h, poza?}]}] în puncte; proiect: textul .pgaz. */
export function construiestePdf(pagini, proiect) {
  const buc = [], loc = []; let poz = 0;
  const pune = d => { const b = typeof d === 'string' ? enc.encode(d) : d; buc.push(b); poz += b.length; };
  const obj = (nr, dict, flux) => { loc[nr] = poz; pune(`${nr} 0 obj\n`); if (flux) { pune(`<< ${dict} /Length ${flux.length} >>\nstream\n`); pune(flux); pune('\nendstream'); } else pune(`<< ${dict} >>`); pune('\nendobj\n'); };
  pune('%PDF-1.7\n%'); pune(new Uint8Array([226, 227, 207, 211, 10]));
  let nr = 5; const copii = [];
  const date = enc.encode(proiect);
  obj(3, '/Type /EmbeddedFile /Subtype /application#2Fjson /TerenDate 1', date);
  obj(4, '/Type /Filespec /F (teren.pgaz) /UF (teren.pgaz) /EF << /F 3 0 R >>');
  for (const p of pagini) {
    const res = [], cont = [];
    p.imagini.forEach((im, i) => {
      obj(nr, `/Type /XObject /Subtype /Image /Width ${im.lpx} /Height ${im.hpx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode${im.poza ? ` /TerenPoza ${im.poza}` : ''}`, im.date);
      res.push(`/I${i} ${nr} 0 R`); nr++;
      cont.push(`q ${im.l.toFixed(2)} 0 0 ${im.h.toFixed(2)} ${im.x.toFixed(2)} ${(p.h - im.y - im.h).toFixed(2)} cm /I${i} Do Q`);
    });
    obj(nr, '', enc.encode(cont.join('\n'))); const c = nr++;
    obj(nr, `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.l} ${p.h}] /Resources << /XObject << ${res.join(' ')} >> >> /Contents ${c} 0 R`); copii.push(`${nr++} 0 R`);
  }
  obj(1, '/Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(teren.pgaz) 4 0 R] >> >>');
  obj(2, `/Type /Pages /Count ${copii.length} /Kids [${copii.join(' ')}]`);
  const x = poz;
  pune(`xref\n0 ${nr}\n0000000000 65535 f \n`);
  for (let i = 1; i < nr; i++) pune(String(loc[i]).padStart(10, '0') + ' 00000 n \n');
  pune(`trailer\n<< /Size ${nr} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
  const tot = new Uint8Array(poz); let k = 0; for (const b of buc) { tot.set(b, k); k += b.length; }
  return tot;
}
