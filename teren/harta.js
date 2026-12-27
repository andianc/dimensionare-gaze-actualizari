// Harta OpenStreetMap: se trage cu degetul, crucea din mijloc rămâne pe imobil.
const T = 256;
const px = (lon, z) => (lon + 180) / 360 * T * 2 ** z;
const py = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * T * 2 ** z; };
const lonDin = (x, z) => x / (T * 2 ** z) * 360 - 180;
const latDin = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / (T * 2 ** z)))) * 180 / Math.PI;
export class Harta {
  constructor(el, schimbat) {
    this.el = el; this.schimbat = schimbat; this.z = 18; this.x = px(25, 18); this.y = py(46, 18); this.dale = new Map();
    const d = new Map(); let dist = 0;
    el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; if ([...d.values()].some(q => q.pointerType === 'pen')) return; if (e.pointerType === 'pen') { d.clear(); dist = 0; } el.setPointerCapture(e.pointerId); d.set(e.pointerId, e); });
    el.addEventListener('pointermove', e => {
      const v = d.get(e.pointerId); if (!v) return; d.set(e.pointerId, e);
      if (d.size === 1) { this.x -= e.clientX - v.clientX; this.y -= e.clientY - v.clientY; this.arata(); }
      else { const [a, b] = [...d.values()], n = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (dist && n / dist > 1.4) { this.zoom(1); dist = n; } else if (dist && n / dist < 0.7) { this.zoom(-1); dist = n; } else dist ||= n; }
    });
    const gata = e => { if (!d.delete(e.pointerId)) return; dist = 0; if (!d.size) this.schimbat(latDin(this.y, this.z), lonDin(this.x, this.z)); };
    el.addEventListener('pointerup', gata); el.addEventListener('pointercancel', gata);
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  }
  zoom(d) { const n = Math.max(6, Math.min(19, this.z + d)), k = 2 ** (n - this.z); this.x *= k; this.y *= k; this.z = n; this.arata(); }
  mergi(lat, lon, z = this.z) { this.z = z; this.x = px(lon, z); this.y = py(lat, z); this.arata(); }
  arata() {
    const L = this.el.clientWidth, H = this.el.clientHeight, x0 = this.x - L / 2, y0 = this.y - H / 2, vii = new Set();
    for (let i = Math.floor(x0 / T); i * T < x0 + L; i++) for (let j = Math.floor(y0 / T); j * T < y0 + H; j++) {
      const k = `${this.z}/${i}/${j}`; vii.add(k); let im = this.dale.get(k);
      if (!im) { im = new Image(); im.alt = ''; im.draggable = false; im.onerror = () => this.el.classList.add('fara-net'); im.onload = () => this.el.classList.remove('fara-net'); im.src = `https://tile.openstreetmap.org/${k}.png`; this.dale.set(k, im); this.el.prepend(im); }
      im.style.transform = `translate(${Math.round(i * T - x0)}px,${Math.round(j * T - y0)}px)`;
    }
    for (const [k, im] of this.dale) if (!vii.has(k)) { im.remove(); this.dale.delete(k); }
  }
}
