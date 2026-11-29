// Admin panel. The password is verified by Apps Script, never stored in this code.
(function () {
  let password = '';
  let editing = null;   // product being edited, null = new
  let photos = [];      // {id} existing, or {data} new (base64 jpeg)
  let busy = false;

  document.body.insertAdjacentHTML('beforeend', `
  <div class="modal-bg" id="adminModal" style="z-index:1600">
    <div class="modal-box">
      <button class="modal-close-top" type="button" id="adminClose" title="إغلاق">✕</button>
      <div id="adminBody"></div>
    </div>
  </div>`);
  const modal = document.getElementById('adminModal');
  const body = document.getElementById('adminBody');
  const $ = id => document.getElementById(id);

  document.getElementById('adminClose').onclick = () => { if (!busy) modal.classList.remove('open'); };
  document.getElementById('adminBtn').onclick = () => {
    modal.classList.add('open');
    password ? showMenu() : showLogin();
  };

  async function api(payload) {
    if (!API_URL) throw new Error('لسه محتاج تربط Google Drive: حط رابط السكريبت في js/config.js');
    let res;
    try {
      // text/plain keeps this a "simple" request, which Apps Script requires
      res = await (await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      })).json();
    } catch (e) { throw new Error('تعذر الاتصال، تأكد من النت ورابط السكريبت'); }
    if (!res.ok) throw new Error(res.error);
    return res;
  }

  function showError(msg) {
    let el = $('adminErr');
    el.textContent = msg;
    el.classList.toggle('show', !!msg);
  }

  function showLogin() {
    body.innerHTML = `
      <p class="modal-title">دخول الـ Admin</p>
      <form id="loginForm">
        <div class="field-group"><label class="field-label">الباسورد</label>
          <input class="field-input" id="adminPass" type="password" autocomplete="current-password" required></div>
        <p class="field-err" id="adminErr"></p>
        <button class="next-btn" id="loginBtn">دخول</button>
      </form>`;
    $('loginForm').onsubmit = async e => {
      e.preventDefault();
      let value = $('adminPass').value;
      $('loginBtn').disabled = true;
      showError('');
      try {
        await api({ action: 'login', password: value });
        password = value;
        showMenu();
      } catch (err) { showError(err.message); $('loginBtn').disabled = false; }
    };
  }

  function showMenu(message) {
    body.innerHTML = `
      <p class="modal-title">لوحة التحكم</p>
      <p class="modal-sub" id="adminMsg"></p>
      <button class="next-btn" type="button" id="addBtn">➕ إضافة موديل جديد</button>
      <button class="next-btn" type="button" id="editBtn">✏️ تعديل موديل</button>`;
    $('adminMsg').textContent = message || '';
    $('addBtn').onclick = () => showForm(null);
    $('editBtn').onclick = showList;
  }

  function showList() {
    body.innerHTML = `
      <button class="back-btn" type="button" id="backBtn">← رجوع</button>
      <p class="modal-title">اختار الموديل</p>
      <div class="admin-list">${getAllProducts().map(p => `
        <button type="button" class="admin-item" data-id="${p.id}">
          <img src="${imgUrl(p.imgId, 'w120')}" alt="">
          <span>${p.name}<small>${p.price} جنيه · ${p.badge}</small></span>
        </button>`).join('')}</div>`;
    $('backBtn').onclick = () => showMenu();
    body.querySelectorAll('.admin-item').forEach(b => b.onclick = () => showForm(getProductById(b.dataset.id)));
  }

  function showForm(product) {
    editing = product;
    photos = product ? (product.images || [product.imgId]).map(id => ({ id })) : [];
    body.innerHTML = `
      <button class="back-btn" type="button" id="backBtn">← رجوع</button>
      <p class="modal-title">${product ? 'تعديل الموديل' : 'إضافة موديل جديد'}</p>
      <form id="productForm">
        <div class="field-group"><label class="field-label">إسم الموديل</label>
          <input class="field-input" id="pName" required maxlength="60"></div>
        <div class="field-group"><label class="field-label">السعر بالجنيه المصري</label>
          <input class="field-input" id="pPrice" type="number" min="1" step="1" required></div>
        <div class="field-group"><label class="field-label">القسم</label>
          <select class="field-input" id="pSeason"><option value="winter">الشتوي</option><option value="summer">الصيفي</option></select></div>
        <div class="field-group"><label class="field-label">صور الموديل (تقدر تختار أكتر من صورة)</label>
          <input class="field-input" id="pFiles" type="file" accept="image/*" multiple></div>
        <div class="admin-photos" id="pPhotos"></div>
        <p class="field-err" id="adminErr"></p>
        <button class="next-btn" id="saveBtn">حفظ</button>
      </form>`;
    if (product) {
      $('pName').value = product.name;
      $('pPrice').value = product.price;
      $('pSeason').value = product.badge === 'صيفي' ? 'summer' : 'winter';
    }
    $('backBtn').onclick = () => { if (!busy) editing ? showList() : showMenu(); };
    $('pFiles').onchange = async e => {
      let files = [...e.target.files];
      e.target.value = '';
      showError('');
      $('saveBtn').disabled = true;
      for (let f of files) {
        try { photos.push({ data: await compress(f) }); }
        catch (err) { showError('الملف ده مش صورة مدعومة: ' + f.name); }
      }
      renderPhotos();
      $('saveBtn').disabled = false;
    };
    $('productForm').onsubmit = save;
    renderPhotos();
  }

  function renderPhotos() {
    $('pPhotos').innerHTML = photos.map((p, i) => `
      <div class="admin-photo">
        <img src="${p.id ? imgUrl(p.id, 'w200') : 'data:image/jpeg;base64,' + p.data}" alt="">
        <button type="button" class="admin-photo-rm" data-rm="${i}" title="حذف الصورة">✕</button>
        ${i === 0 ? '<span>الرئيسية</span>' : `<button type="button" class="admin-photo-main" data-main="${i}">اجعلها الرئيسية</button>`}
      </div>`).join('');
    $('pPhotos').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { photos.splice(+b.dataset.rm, 1); renderPhotos(); });
    $('pPhotos').querySelectorAll('[data-main]').forEach(b => b.onclick = () => {
      photos.unshift(photos.splice(+b.dataset.main, 1)[0]);
      renderPhotos();
    });
  }

  // Shrink photos before upload (max 1600px) so saving is fast on mobile data
  async function compress(file) {
    let url = URL.createObjectURL(file);
    try {
      let img = new Image();
      img.src = url;
      await img.decode();
      let scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      let canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      let ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    } finally { URL.revokeObjectURL(url); }
  }

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    if (!photos.length) return showError('ضيف صورة واحدة على الأقل');
    busy = true;
    $('saveBtn').disabled = true;
    $('saveBtn').textContent = 'جاري الحفظ...';
    showError('');
    try {
      let res = await api({
        action: 'save', password,
        product: {
          id: editing ? editing.id : null,
          name: $('pName').value, price: Number($('pPrice').value),
          season: $('pSeason').value, images: photos
        }
      });
      mergeProducts([res.product]);
      let list = JSON.parse(readCache()).filter(p => p.id !== res.product.id);
      list.push(res.product);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(list)); } catch (err) {}
      renderShop();
      showMenu('تم الحفظ ✓');
    } catch (err) {
      showError(err.message);
      $('saveBtn').disabled = false;
      $('saveBtn').textContent = 'حفظ';
    } finally { busy = false; }
  }
})();
