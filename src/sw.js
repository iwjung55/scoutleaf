const scope=self.registration.scope
const prefix='scoutleaf-'+scope+'-',cacheName=prefix+'__HASH__'
const assets=Object.entries(__CACHE_LIST__).map(([name,integrity])=>
 new Request(new URL(name,scope),{cache:'reload',integrity}))
const urls=new Set(assets.map(req=>req.url))
// addAll runs as a single batch. An interrupted update or a response from
// a different release must leave the previous worker in control.
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys()
 const old=k=>k.startsWith(prefix)&&k!==cacheName&&/^[0-9a-f]{16}$/.test(k.slice(prefix.length))
 await Promise.all(keys.filter(old).map(k=>caches.delete(k)))
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const u=new URL(e.request.url)
 u.hash=''
 // A bookmark or a launch link may have a query. Only resolve the two
 // entry points. Never treat other pages or searches as this notebook.
 if(e.request.mode==='navigate'&&(u.pathname===new URL(scope).pathname||u.pathname===new URL('index.html',scope).pathname))u.search=''
 if(u.href===scope)u.pathname+='index.html'
 if(urls.has(u.href))e.respondWith(caches.open(cacheName).then(c=>c.match(u.href)).then(hit=>hit||fetch(e.request)))
})
