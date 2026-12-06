/* sw.js — Service Worker do Sudoku: jogo offline e atualização segura.
   · Os arquivos do app são guardados num cache com o número da versão (VERSION) e servidos primeiro dele:
     tudo vem da MESMA versão, sem misturar HTML novo com JavaScript antigo.
   · Uma versão nova é baixada em segundo plano e fica "esperando"; o app avisa o jogador e só então ela assume
     (mensagem SKIP_WAITING), para nunca trocar arquivos no meio de uma partida.
   · Para publicar uma versão nova: `node tools/bump-version.js 2.1.0` (atualiza este arquivo, o HTML, o worker e o package.json). */
const VERSION='2.0.0';
const CACHE='sudoku-'+VERSION;
const EXT_CACHE='sudoku-externo';                      // ativos do site do autor (mesma origem), fora do versionamento do app
const CORE=[
  './','./index.html','./style.css','./app.js','./boot.js','./manifest.webmanifest',
  './sudoku-solver.js','./sudoku-engine.js','./sudoku-bank.js','./sudoku-store.js','./sudoku-game.js','./sudoku-profile.js','./sudoku-worker.js',
  './day-night/day-night.js','./day-night/day-night.css','./favicon.svg',
  './assets/icons/icon-192.png','./assets/icons/icon-512.png','./assets/icons/maskable-512.png',
  './assets/fonts/inter-400.woff','./assets/fonts/inter-500.woff','./assets/fonts/inter-600.woff','./assets/fonts/inter-700.woff',
  './assets/fonts/plexmono-400.woff','./assets/fonts/plexmono-700.woff'
];
const EXTERNAL=/^https:\/\/eliseuangelos\.github\.io\/assets\/icons\//;

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'}))))));
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k.startsWith('sudoku-')&&k!==CACHE&&k!==EXT_CACHE)await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    e.respondWith((async()=>{
      // navegação (inclusive com ?p=… ou ?d=…): sempre o index.html em cache
      const hit=await caches.match(req.mode==='navigate'?'./index.html':req,{ignoreSearch:true});
      if(hit)return hit;
      try{return await fetch(req)}catch(err){
        if(req.mode==='navigate'){const home=await caches.match('./index.html');if(home)return home}
        throw err;
      }
    })());
    return;
  }
  // marca e ícones do site do autor: cache-then-network (usa o que já existe e atualiza em segundo plano)
  if(EXTERNAL.test(req.url)){
    e.respondWith((async()=>{
      const c=await caches.open(EXT_CACHE),hit=await c.match(req);
      const net=fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone());return r}).catch(()=>hit);
      return hit||net;
    })());
  }
});
