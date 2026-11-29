// Merges the models saved from the admin panel (Google Drive) over the base list in products.js
const CACHE_KEY = 'aml_remote_products';

function mergeProducts(list) {
  list.forEach(r => {
    let season = r.season === 'summer' ? 'summer' : 'winter';
    let p = {
      id: String(r.id).replace(/[^\w-]/g, ''),
      name: String(r.name).replace(/[<>"'`\\]/g, ''),
      price: Number(r.price),
      images: r.images.map(i => String(i).replace(/[^\w-]/g, '')),
      badge: season === 'summer' ? 'صيفي' : 'شتوي'
    };
    p.imgId = p.images[0];
    for (let s of ['winter', 'summer']) {
      let i = PRODUCTS[s].findIndex(x => x.id === p.id);
      if (i < 0) continue;
      if (s === season) { PRODUCTS[s][i] = p; return; }
      PRODUCTS[s].splice(i, 1);
    }
    PRODUCTS[season].push(p);
  });
}

function readCache() {
  try { return localStorage.getItem(CACHE_KEY) || '[]'; } catch (e) { return '[]'; }
}

// Show the last known data immediately
try { mergeProducts(JSON.parse(readCache())); } catch (e) {}

// Then fetch fresh data; onChange runs only if something differs
async function syncProducts(onChange) {
  if (!API_URL) return;
  try {
    let res = await (await fetch(API_URL)).json();
    if (!res.ok) return;
    let fresh = JSON.stringify(res.products);
    if (fresh === readCache()) return;
    mergeProducts(res.products);
    try { localStorage.setItem(CACHE_KEY, fresh); } catch (e) {}
    if (onChange) onChange();
  } catch (e) { console.warn('تعذر تحميل الموديلات', e); }
}
