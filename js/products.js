const PRODUCTS = {
  winter: [
    {id:'w3', name:'دريس شتوي رباط',       price:950, imgId:'1vuL1XEdhMusDNOfqRwa76ZAlqqZOj05m', badge:'شتوي'},
    {id:'w2', name:'دريس شتوي مضفر',        price:850, imgId:'1-b5MhmhCB_aytZIXgLO_dNpdcioifvGv', badge:'شتوي'},
    {id:'w4', name:'سوت شتوي مضلع',         price:800, imgId:'1VnwU_NYC7O7C-2jIu-OVGD9nlVIYUS2A', badge:'شتوي'},
    {id:'w1', name:'دريس شتوي مضلع',        price:800, imgId:'1lJ5EqdwJoOgamFIJvbRo1Ovk-kpinEbL', badge:'شتوي'},
    {id:'w5', name:'كوت جوخ',               price:950, imgId:'1h7DSZJ90APJnuLfJVhCggD1jp9SAXhxn', badge:'شتوي'},
  ],
  summer: [
    {id:'s7', name:'شيرت دريس',             price:800, imgId:'1V-DedQUohiVV8ckAFP-IJeGcYuvGF9cN', badge:'صيفي'},
    {id:'s4', name:'دريس صيفي رباط',        price:750, imgId:'1U2QM39GGNNPw3bYWAth2cu9b63socJoq', badge:'صيفي'},
    {id:'s3', name:'دريس اوفر سايز',        price:750, imgId:'11vGLbkp0G48B8UXD8SkbT9ul8C92reD_', badge:'صيفي'},
    {id:'s2', name:'دريس بيليسيه رباط',     price:800, imgId:'1_oB3XCHCiMmUgU2_a2ZbZZY5-WZpLt0t', badge:'صيفي'},
    {id:'s1', name:'الكاردي العباية',        price:800, imgId:'1Rk6UwPocW34UsWAV-dR7xQj95_zdW0Yp', badge:'صيفي'},
    {id:'s5', name:'سوت صيفي (شميز-اسكيرت)',price:800, imgId:'1En-JORv0fJmZZrNOEnUmRdKQCf_x9dEp', badge:'صيفي'},
    {id:'s6', name:'شميز دريس صيفي',        price:750, imgId:'1S4UH2DokD-G3eGHnW5DtKKJF6DVKPaMU', badge:'صيفي'},
    {id:'s8', name:'لونج كيمونو',           price:750, imgId:'1Qn4GxR8OCZnbYeUUgS0coadhvhYEwtYc', badge:'صيفي'},
    {id:'s9', name:'ميني كيمونو',           price:700, imgId:'1l1H2w2UmewaJ5sR4kmxkcv-SxU2KQrQQ', badge:'صيفي'},
  ]
};

function driveUrl(id, sz) {
  return 'https://drive.google.com/thumbnail?id=' + id + '&sz=' + sz;
}

// Images come from Cloudinary (resized and compressed); the id is the same Drive file id
function imgUrl(id, sz='w600') {
  if (typeof CLOUD_NAME === 'undefined' || !CLOUD_NAME) return driveUrl(id, sz);
  return 'https://res.cloudinary.com/' + CLOUD_NAME + '/image/upload/f_auto,q_auto,c_limit,w_' +
    sz.slice(1) + '/aml/' + id;
}

// A photo not copied to Cloudinary yet is loaded from Drive instead
document.addEventListener('error', e => {
  let img = e.target;
  if (img.tagName !== 'IMG') return;
  let m = img.src.match(/^https:\/\/res\.cloudinary\.com\/.*,w_(\d+)\/aml\/([\w-]+)$/);
  if (!m) return;
  e.stopPropagation();   // skip the page's own onerror until Drive fails too
  img.src = driveUrl(m[2], 'w' + m[1]);
}, true);

function getAllProducts() {
  return [...PRODUCTS.winter, ...PRODUCTS.summer];
}

function getProductById(pid) {
  return getAllProducts().find(p => p.id === pid) || null;
}
