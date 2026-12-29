// Aplicația merge fără internet. La fiecare versiune publicată pe GitHub, VERSIUNE și FISIERE sunt scrise de installer/teren.sh.
const VERSIUNE = '1.4-3dcfca20', FISIERE = ["./","app.js","camere.js","date.js","desen.js","deviz.js","geom.js","harta.js","iconita-180.png","iconita-192.png","iconita-512.png","lucrator.js","manifest.webmanifest","nucleu/Microsoft.VisualBasic.Core.wasm","nucleu/NucleuTeren.wasm","nucleu/System.Collections.Concurrent.wasm","nucleu/System.Collections.wasm","nucleu/System.Drawing.Primitives.wasm","nucleu/System.IO.Pipelines.wasm","nucleu/System.Linq.wasm","nucleu/System.Memory.wasm","nucleu/System.Private.CoreLib.wasm","nucleu/System.Private.Uri.wasm","nucleu/System.Runtime.InteropServices.JavaScript.wasm","nucleu/System.Security.Cryptography.wasm","nucleu/System.Text.Encodings.Web.wasm","nucleu/System.Text.Json.wasm","nucleu/System.Text.RegularExpressions.wasm","nucleu/TerenWasm.wasm","nucleu/dotnet.js","nucleu/dotnet.native.js","nucleu/dotnet.native.wasm","nucleu/dotnet.runtime.js","nucleu/icudt_no_CJK.dat","pdf.js","stil.css","traseu.js","versiune.json"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSIUNE).then(c => Promise.all(FISIERE.map(async f => {
  const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); await c.put(f, r);
}))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSIUNE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSIUNE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || (e.request.mode === 'navigate' ? caches.match(new URL('./', self.registration.scope).href) : null)).then(r => r || fetch(e.request)));
});
