const V='spicci-2027-01-01e';
const PRE=["./", "index.html", "spicci.css?v=a9a2487d42", "riviera.svg", "dm-400Regular.woff", "dm-700Bold.woff", "comuni.json", "scadenze.html", "strumenti-utili.html", "privacy.html", "cookie.html", "pubblicita.html", "termini.html", "fonti.html", "come-verifichiamo.html", "aiuto.html", "pro.html", "azioni.js?v=8ba75c4a69", "sito.js", "sito-config.js", "promemoria.js?v=35743d75a9", "manifest.webmanifest", "favicon.ico", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-192.png", "icons/maskable-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png"];
// A ogni pubblicazione riempie la nuova cache senza riprendere file vecchi da quella HTTP.
self.addEventListener('install',e=>{
  const richieste=PRE.map(p=>new Request(new URL(p,self.registration.scope),{cache:'reload'}));
  e.waitUntil(caches.open(V).then(c=>c.addAll(richieste)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('spicci-')&&k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET') return;
  const u=new URL(r.url); if(u.origin!==location.origin) return;
  // Non rimpiazzare pagine o risorse valide con risposte temporanee di errore.
  const rete = async () => {
    const res = await fetch(r);
    if(res.ok) {
      try { const c=await caches.open(V); await c.put(r,res.clone()); } catch(e) {}
    }
    return res;
  };
  if(r.mode==='navigate'){
    e.respondWith(rete().catch(async ()=> (await caches.match(r)) || (await caches.match(r,{ignoreSearch:true})) || (await caches.match('index.html')) || Response.error()));
    return;
  }
  // Il CSS ha l'impronta del contenuto nell'URL. I file precaricati appartengono alla versione attiva.
  const hit = caches.match(r,{cacheName:V});
  const update = hit.then(m=>m&&PRE.some(p=>new URL(p,self.registration.scope).href===r.url)?m:rete());
  e.waitUntil(update.then(()=>{},()=>{}));
  e.respondWith(hit.then(m=>m||update));
});
