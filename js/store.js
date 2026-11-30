// Merges the models saved from the admin panel (Google Drive) over the base list in products.js
const CACHE_KEY = 'aml_remote_products';
const ORDER_KEY = 'aml_remote_order';

// Sort each section by the saved order; models not listed yet go to the end
function applyOrder(order) {
  ['winter', 'summer'].forEach(s => {
    let ids = (order && order[s]) || [];
    let rank = p => { let i = ids.indexOf(p.id); return i < 0 ? ids.length : i; };
    PRODUCTS[s].sort((a, b) => rank(a) - rank(b));
  });
}

function readOrder() {
  try { return JSON.parse(localStorage.getItem(ORDER_KEY) || '{}'); } catch (e) { return {}; }
}

function mergeProducts(list) {
  list.forEach(r => {
    let season = r.season === 'summer' ? 'summer' : 'winter';
    let p = {
      id: String(r.id).replace(/[^\w-]/g, ''),
      name: String(r.name).replace(/[<>"'`\\]/g, ''),
      price: Number(r.price),
      images: r.images.map(i => String(i).replace(/[^\w-]/g, '')),
      focus: r.focus || {},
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

// The part of a photo chosen in the admin panel: [x%, y%, zoom]
function getFocus(p, id) {
  let f = (p && p.focus && p.focus[id]) || [50, 50, 1];
  return [Number(f[0]), Number(f[1]), Number(f[2])];
}

// Inline style for an object-fit:cover image. zoom=false for small thumbnails without a clipping box
function focusStyle(f, zoom = true) {
  let pos = f[0] + '% ' + f[1] + '%';
  return 'object-position:' + pos + (zoom ? ';transform-origin:' + pos + ';scale:' + f[2] : '');
}

// Show the last known data immediately
try { mergeProducts(JSON.parse(readCache())); applyOrder(readOrder()); } catch (e) {}

// Then fetch fresh data; onChange runs only if something differs
async function syncProducts(onChange) {
  if (!API_URL) return;
  try {
    let res = await (await fetch(API_URL)).json();
    if (!res.ok) return;
    let fresh = JSON.stringify(res.products);
    let freshOrder = JSON.stringify(res.order || {});
    if (fresh === readCache() && freshOrder === JSON.stringify(readOrder())) return;
    mergeProducts(res.products);
    applyOrder(res.order);
    try {
      localStorage.setItem(CACHE_KEY, fresh);
      localStorage.setItem(ORDER_KEY, freshOrder);
    } catch (e) {}
    if (onChange) onChange();
  } catch (e) { console.warn('تعذر تحميل الموديلات', e); }
}
