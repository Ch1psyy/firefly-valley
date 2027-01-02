// Долината на светулките: offline copy of one whole build (written by build_site.py)
const V = 'fv-1798861731', PRE = ["./", "game.js?v=1798861731", "icons.js?v=1798861731", "cat.js?v=1798861731", "fin.js?v=1798861731", "light.js?v=1798861731", "held.js?v=1798861731", "fcam.js?v=1798861731", "pad.js?v=1798861731", "hud.js?v=1798861731", "beast.js?v=1798861731", "stones.js?v=1798861731", "houses.js?v=1798861731", "rig.js?v=1798861731", "things.js?v=1798861731", "paws.js?v=1798861731", "phys.js?v=1798861731", "roomphys.js?v=1798861731", "trees.js?v=1798861731", "music.js?v=1798861731", "folk.js?v=1798861731", "arcane.js?v=1798861731", "land.js?v=1798861731", "crops.js?v=1798861731", "world.js?v=1798188840", "assets/pad.webp?h=ab5f2e15ea", "manifest.json", "icon.png", "fonts/nunito.css", "fonts/nunito-cyrillic-ext.woff2", "fonts/nunito-cyrillic.woff2", "fonts/nunito-latin-ext.woff2", "fonts/nunito-latin.woff2", "vendor/three/build/three.module.min.js", "vendor/three/examples/jsm/loaders/GLTFLoader.js", "vendor/three/examples/jsm/utils/BufferGeometryUtils.js", "vendor/three/examples/jsm/utils/SkeletonUtils.js", "vendor/three/examples/jsm/loaders/KTX2Loader.js", "vendor/three/examples/jsm/utils/WorkerPool.js", "vendor/three/examples/jsm/libs/ktx-parse.module.js", "vendor/three/examples/jsm/libs/zstddec.module.js", "vendor/three/examples/jsm/math/ColorSpaces.js", "vendor/three/examples/jsm/libs/basis/basis_transcoder.js", "vendor/three/examples/jsm/libs/basis/basis_transcoder.wasm", "assets/heroine.gltf.json?h=bfa39232bb", "assets/cozy_anims.json?h=859954a6e4", "assets/cat.gltf.json?h=606d5bcb49", "assets/cat_anims.json?h=7595849dc0", "assets/cat_anims.bin?h=8f049f1ea4", "assets/snd/day.mp3?h=cdad756413", "assets/snd/fire.mp3?h=208225305a", "assets/snd/fx.bin?h=b3ef888b1b", "assets/snd/night.mp3?h=1ae6e50fd1", "assets/snd/wind.mp3?h=ed8acad4bb", "assets/kit/house_small_full.gltf.json?h=4487f16c1e", "assets/kit/ext_small_full.gltf.json?h=cfc6320024", "assets/kit/gatehouse.gltf.json?h=be9b89bf8e", "assets/kit/gatehouse_far.gltf.json?h=30959c6b72", "assets/kit/gatehouse_in.gltf.json?h=0c9fc01d5a", "assets/tex/leaf.png?h=a510dfdc0e", "assets/tex/kit_grain.webp?h=55229876ff", "assets/tex/rock.jpg?h=d315809cf5", "assets/tex/sky.webp?h=3e31d6b398", "assets/tex/ground.webp?h=367adc5e2b", "assets/tex/far.webp?h=5711f17651", "assets/tex/cracks.webp?h=253da82dfd", "assets/tex/pine.png?h=a10911a0ee", "assets/tex/blades.png?h=889ab35117", "assets/tex/grass.jpg?h=4adf792a86", "assets/tex/dirt.jpg?h=3a84252762"];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(V);
  for (const u of PRE) {   // a file whose exact URL (with its hash) is in an older copy comes from there: an update downloads only what changed
    const old = u === './' ? null : await caches.match(u);
    if (old) { await c.put(u, old); continue; }
    const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); await c.put(u, r);
  }
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('fv-') && k !== V) await caches.delete(k);
  await self.clients.claim();
})()));
// v69: the phone's store sometimes does not answer at all: after 3 s the network is asked, and only if that fails too is the store waited for
const kept = (r, get) => { const hit = caches.match(r).catch(() => undefined); return Promise.race([hit, new Promise((ok) => setTimeout(() => ok(null), 3000))]).then((h) => h || get().catch(async (err) => { const late = h === null && await hit; if (late) return late; throw err; })); };
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  if (r.mode === 'navigate') {   // the page: network first (4 s), the copy only when there is no network
    e.respondWith((async () => { try { return await Promise.race([fetch(new Request(r.url, { cache: 'no-cache' })), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))]); } catch (err) { return (await caches.match('./', { cacheName: V })) || (await caches.match('./')) || Response.error(); } })());
    return;
  }
  if (u.pathname.includes('/assets/mus/')) {   // a piece of music is kept from the first time it is heard; older versions of it go
    e.respondWith((async () => { const c = await caches.open('ffmus'), hit = await c.match(r); if (hit) return hit; const f = await fetch(r); if (f.ok && f.status === 200) { const w = f.clone(); e.waitUntil((async () => { for (const k of await c.keys()) if (new URL(k.url).pathname === u.pathname) await c.delete(k); await c.put(r, w); })().catch(() => {})); } return f; })());
    return;
  }
  if (u.searchParams.has('h')) {   // a file named by its hash never changes: kept from the first time, so the animals, trees and stones are there at once the next time, on any connection
    e.respondWith(kept(r, async () => { const f = await fetch(r); if (f.ok && f.status === 200) { const w = f.clone(); e.waitUntil((async () => { const c = await caches.open('ffh'); for (const k of await c.keys()) if (new URL(k.url).pathname === u.pathname) await c.delete(k); await c.put(r, w); })().catch(() => {})); } return f; }));
    return;
  }
  e.respondWith(kept(r, () => fetch(r)));
});
