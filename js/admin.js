// Admin panel. The password is verified by Apps Script, never stored in this code.
(function () {
  let password = '';
  let editing = null;   // product being edited, null = new
  let photos = [];      // {id} existing, or {data} new (base64 jpeg), plus focus [x, y, zoom]
  let busy = false;
  let dirty = false;    // unsaved changes on the current screen
  let goBack = null;
  let toastTimer;

  document.body.insertAdjacentHTML('beforeend', `
  <div class="adm" id="adm" role="dialog" aria-modal="true" aria-labelledby="admTitle">
    <div class="adm-panel">
      <header class="adm-head">
        <button type="button" class="adm-hbtn" id="admBack"><i class="ti ti-arrow-right" aria-hidden="true"></i> رجوع</button>
        <h2 id="admTitle"></h2>
        <button type="button" class="adm-hbtn" id="admClose"><i class="ti ti-x" aria-hidden="true"></i> إغلاق</button>
      </header>
      <main class="adm-body" id="admBody"></main>
      <footer class="adm-foot" id="admFoot"></footer>
      <div class="adm-toast" id="admToast" role="status"></div>
    </div>
  </div>`);
  const $ = id => document.getElementById(id);
  const root = $('adm'), body = $('admBody'), foot = $('admFoot');
  const icon = name => `<i class="ti ti-${name}" aria-hidden="true"></i>`;

  // Draws one screen: title, content, bottom buttons, and where "back" goes
  function screen(title, html, footer, back) {
    $('admTitle').textContent = title;
    body.innerHTML = html;
    foot.innerHTML = footer || '';
    foot.hidden = !footer;
    goBack = back || null;
    $('admBack').style.visibility = back ? 'visible' : 'hidden';
    body.scrollTop = 0;
    dirty = false;
  }

  const canLeave = () => !busy && (!dirty || confirm('فيه تعديلات لسه متحفظتش، تخرج من غير حفظ؟'));

  function close() {
    if (!canLeave()) return;
    dirty = false;
    root.classList.remove('open');
    document.body.style.overflow = '';
  }

  $('admClose').onclick = close;
  $('admBack').onclick = () => { if (goBack && !busy) goBack(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('open')) close(); });
  window.addEventListener('beforeunload', e => { if (root.classList.contains('open') && (dirty || busy)) e.preventDefault(); });
  $('adminBtn').onclick = () => {
    root.classList.add('open');
    document.body.style.overflow = 'hidden';
    password ? showMenu() : showLogin();
  };

  function toast(message) {
    let t = $('admToast');
    t.innerHTML = icon('circle-check') + ' ' + message;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  // Spinner + locked button while talking to Google
  function setLoading(button, text) {
    if (!button.dataset.label) button.dataset.label = button.innerHTML;
    button.disabled = !!text;
    button.innerHTML = text ? `<span class="adm-spin"></span> ${text}` : button.dataset.label;
  }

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
    if (msg) el.scrollIntoView({ block: 'nearest' });
  }

  function showLogin() {
    screen('دخول الإدارة', `
      <div class="adm-center">
        <div class="adm-badge">${icon('lock')}</div>
        <form id="loginForm">
          <label class="adm-label" for="adminPass">الباسورد</label>
          <div class="adm-pass">
            <input class="adm-input" id="adminPass" type="password" autocomplete="current-password" required>
            <button type="button" id="showPass">إظهار</button>
          </div>
          <p class="adm-error" id="adminErr" role="alert"></p>
          <button class="adm-btn primary" id="loginBtn">${icon('login')} دخول</button>
        </form>
      </div>`);
    $('showPass').onclick = () => {
      let hidden = $('adminPass').type === 'password';
      $('adminPass').type = hidden ? 'text' : 'password';
      $('showPass').textContent = hidden ? 'إخفاء' : 'إظهار';
    };
    $('loginForm').onsubmit = async e => {
      e.preventDefault();
      let value = $('adminPass').value, button = $('loginBtn');
      setLoading(button, 'جاري الدخول...');
      showError('');
      try {
        await api({ action: 'login', password: value });
        password = value;
        showMenu();
      } catch (err) { showError(err.message); setLoading(button); }
    };
  }

  function showMenu() {
    let card = (id, name, title, text) => `
      <button type="button" class="adm-card" id="${id}">
        <span class="adm-badge">${icon(name)}</span>
        <span><strong>${title}</strong><small>${text}</small></span>
        ${icon('chevron-left')}
      </button>`;
    screen('لوحة التحكم', `
      <div class="adm-stats">
        <div><b>${PRODUCTS.winter.length}</b>موديل شتوي</div>
        <div><b>${PRODUCTS.summer.length}</b>موديل صيفي</div>
      </div>
      ${card('ordersBtn', 'package', 'الأوردرات', 'متابعة الطلبات وتغيير حالتها')}
      ${card('addBtn', 'plus', 'إضافة موديل جديد', 'الإسم والسعر والصور')}
      ${card('editBtn', 'edit', 'تعديل وترتيب الموديلات', 'غير البيانات أو ترتيب الظهور')}
      <button type="button" class="adm-btn ghost" id="logoutBtn">${icon('logout')} تسجيل خروج</button>`);
    $('ordersBtn').onclick = showOrders;
    $('addBtn').onclick = () => showForm(null);
    $('editBtn').onclick = () => showList('winter');
    $('logoutBtn').onclick = () => { password = ''; close(); };
  }

  function showOrders() {
    let orders = [], filter = 'all';
    screen('الأوردرات', `
      <div class="adm-chips" id="orderChips"></div>
      <div class="adm-dates">
        <label>اليوم<select class="adm-input" id="fDay"></select></label>
        <label>الشهر<select class="adm-input" id="fMonth"></select></label>
        <label>السنة<select class="adm-input" id="fYear"></select></label>
      </div>
      <button type="button" class="adm-btn small" id="fClear">${icon('filter-off')} عرض كل التواريخ</button>
      <p class="adm-error" id="adminErr" role="alert"></p>
      <div id="orderList"></div>`,
      `<button type="button" class="adm-btn primary" id="refreshBtn">${icon('refresh')} تحديث الطلبات</button>`,
      () => showMenu());

    // The admin may leave while a request is running, so check the screen is still there
    let list = $('orderList');

    function render() {
      if (!list.isConnected) return;
      // createdAt looks like "2026-11-30 23:10"
      let [year, month, day] = ['fYear', 'fMonth', 'fDay'].map(id => $(id).value);
      let inDate = orders.filter(o => {
        let [y, m, d] = String(o.createdAt).slice(0, 10).split('-');
        return (!year || y === year) && (!month || m === month) && (!day || d === day);
      });
      let count = s => inDate.filter(o => o.status === s).length;
      $('orderChips').innerHTML = [['all', 'الكل', inDate.length], ...Object.entries(ORDER_STATUS).map(([k, v]) => [k, v, count(k)])]
        .map(([k, v, n]) => `<button type="button" data-filter="${k}" class="${k === filter ? 'active' : ''}">${v} (${n})</button>`).join('');
      let shown = inDate.filter(o => filter === 'all' || o.status === filter);
      list.innerHTML = shown.map(o => `
        <article class="adm-order">
          <div class="adm-order-head"><strong dir="ltr">${escapeHtml(o.orderId)}</strong><span class="adm-tag ${escapeHtml(o.status)}">${ORDER_STATUS[o.status] || ''}</span></div>
          <small dir="ltr">${escapeHtml(o.createdAt)}</small>
          <div>${escapeHtml(o.name)}</div>
          <div><a href="tel:${escapeHtml(o.phone1)}">${escapeHtml(o.phone1)}</a>${o.phone2 ? ` · <a href="tel:${escapeHtml(o.phone2)}">${escapeHtml(o.phone2)}</a>` : ''}</div>
          <div>${escapeHtml(o.governorate)} - ${escapeHtml(o.address)}</div>
          <div>اللون: ${escapeHtml(o.color)}</div>
          <ul>${o.items.map(i => `<li>${escapeHtml(i.name)} × ${Number(i.qty)} — ${Number(i.price) * Number(i.qty)} جنيه<br><small>${escapeHtml(i.size)}</small></li>`).join('')}</ul>
          <strong>الإجمالي: ${Number(o.total)} جنيه</strong>
          ${o.deposit ? `<div class="adm-pay">
            <div>العربون المطلوب: <b>${Number(o.deposit)} جنيه</b> (${escapeHtml(o.paymentMethod)})</div>
            <div>محول من: <bdi>${escapeHtml(o.paidFrom)}</bdi></div>
            ${/^https:\/\/drive\.google\.com\//.test(o.receiptUrl) ? `<a href="${escapeHtml(o.receiptUrl)}" target="_blank" rel="noopener">${icon('receipt')} عرض إيصال الدفع</a>` : ''}
          </div>` : '<div class="adm-pay">مفيش إيصال دفع</div>'}
          <div class="adm-status">${Object.entries(ORDER_STATUS).map(([k, v]) => `
            <button type="button" data-id="${escapeHtml(o.orderId)}" data-status="${k}" class="${k === o.status ? 'active' : ''}" ${k === o.status ? 'disabled' : ''}>${v}</button>`).join('')}</div>
        </article>`).join('') || '<p class="adm-hint">مفيش طلبات هنا</p>';

      body.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter = b.dataset.filter; render(); });
      list.querySelectorAll('[data-status]').forEach(b => b.onclick = async () => {
        if (busy) return;
        let order = orders.find(o => o.orderId === b.dataset.id);
        busy = true;
        b.disabled = true;
        b.innerHTML = '<span class="adm-spin"></span>';
        showError('');
        try {
          await api({ action: 'updateOrderStatus', password, orderId: order.orderId, status: b.dataset.status });
          order.status = b.dataset.status;
          toast('تم تغيير الحالة');
        } catch (err) { if (list.isConnected) showError(err.message); }
        finally { busy = false; render(); }
      });
    }

    function options(id, values, text) {
      let select = $(id), current = select.value;
      select.innerHTML = '<option value="">الكل</option>' +
        values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(text(v))}</option>`).join('');
      select.value = values.includes(current) ? current : '';
    }
    function fillDates() {
      let two = n => String(n).padStart(2, '0');
      let years = [...new Set([String(new Date().getFullYear()), ...orders.map(o => String(o.createdAt).slice(0, 4))])].sort().reverse();
      let months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      options('fDay', Array.from({ length: 31 }, (_, i) => two(i + 1)), v => String(Number(v)));
      options('fMonth', months.map((_, i) => two(i + 1)), v => months[v - 1]);
      options('fYear', years, v => v);
    }

    // quiet = automatic refresh, without spinner
    async function load(quiet) {
      let button = $('refreshBtn');
      if (!quiet) setLoading(button, 'جاري التحميل...');
      showError('');
      try {
        // Sheets stores phone numbers as numbers and drops the leading 0
        let phone = v => /^1\d{9}$/.test(v) ? '0' + v : v;
        orders = (await api({ action: 'ordersList', password })).orders
          .map(o => ({ ...o, phone1: phone(o.phone1), phone2: phone(o.phone2) }));
        if (!list.isConnected) return;
        fillDates();
        render();
      } catch (err) { if (list.isConnected) showError(err.message); }
      finally { if (!quiet && button.isConnected) setLoading(button); }
    }

    ['fDay', 'fMonth', 'fYear'].forEach(id => $(id).onchange = render);
    $('fClear').onclick = () => { ['fDay', 'fMonth', 'fYear'].forEach(id => $(id).value = ''); render(); };
    $('refreshBtn').onclick = () => { if (!busy) load(); };
    fillDates();
    load();
    // New orders show up by themselves while this screen is open
    let timer = setInterval(() => {
      if (!list.isConnected) return clearInterval(timer);
      if (!busy && !document.hidden && root.classList.contains('open')) load(true);
    }, 30000);
  }

  function showList(startSeason) {
    // work on a copy; nothing changes on the site until "save order" succeeds
    let draft = { winter: [...PRODUCTS.winter], summer: [...PRODUCTS.summer] };
    let season = startSeason;

    screen('الموديلات', `
      <div class="adm-seg" id="listTabs">
        <button type="button" data-tab="winter">${icon('snowflake')} الشتوي</button>
        <button type="button" data-tab="summer">${icon('sun')} الصيفي</button>
      </div>
      <input class="adm-input" id="listSearch" type="search" placeholder="ابحث بإسم الموديل...">
      <p class="adm-hint" id="listHint"></p>
      <div id="adminList"></div>
      <p class="adm-error" id="adminErr" role="alert"></p>`,
      `<button type="button" class="adm-btn primary" id="orderBtn" disabled>${icon('check')} حفظ الترتيب</button>`,
      () => { if (canLeave()) showMenu(); });

    function renderList() {
      let query = $('listSearch').value.trim().toLowerCase();
      let items = draft[season];
      body.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === season));
      $('listHint').textContent = query
        ? 'امسح البحث عشان تقدر تغير الترتيب'
        : 'الأسهم بتغير ترتيب الظهور، وبعدها دوس "حفظ الترتيب"';
      let rows = items.map((p, i) => ({ p, i })).filter(({ p }) => p.name.toLowerCase().includes(query));
      $('adminList').innerHTML = rows.map(({ p, i }) => `
        <article class="adm-row">
          <span class="adm-num">${i + 1}</span>
          <img src="${imgUrl(p.imgId, 'w200')}" style="${focusStyle(getFocus(p, p.imgId), false)}" alt="">
          <div class="adm-info">
            <strong>${p.name}</strong>
            <small>${p.price} جنيه · ${(p.images || [p.imgId]).length} صورة</small>
            <button type="button" class="adm-btn small" data-edit="${p.id}">${icon('edit')} تعديل</button>
          </div>
          ${query ? '' : `<div class="adm-arrows">
            <button type="button" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>${icon('chevron-up')}<span>لفوق</span></button>
            <button type="button" data-i="${i}" data-d="1" ${i < items.length - 1 ? '' : 'disabled'}>${icon('chevron-down')}<span>لتحت</span></button>
          </div>`}
        </article>`).join('') || '<p class="adm-hint">مفيش موديلات بالإسم ده</p>';

      body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
        if (canLeave()) showForm(getProductById(b.dataset.edit));
      });
      body.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
        if (busy) return;
        let i = +b.dataset.i, j = i + +b.dataset.d;
        [items[i], items[j]] = [items[j], items[i]];
        dirty = true;
        setLoading($('orderBtn'));
        $('orderBtn').disabled = false;
        renderList();
      });
    }

    body.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
      if (busy) return;
      season = b.dataset.tab;
      renderList();
    });
    $('listSearch').oninput = renderList;
    $('orderBtn').onclick = async () => {
      let button = $('orderBtn');
      busy = true;
      setLoading(button, 'جاري الحفظ...');
      showError('');
      try {
        let res = await api({
          action: 'order', password,
          order: { winter: draft.winter.map(p => p.id), summer: draft.summer.map(p => p.id) }
        });
        applyOrder(res.order);
        try { localStorage.setItem(ORDER_KEY, JSON.stringify(res.order)); } catch (e) {}
        renderShop();
        dirty = false;
        setLoading(button);
        button.disabled = true;
        toast('تم حفظ الترتيب');
      } catch (err) {
        showError(err.message);
        setLoading(button);
      } finally { busy = false; }
    };
    renderList();
  }

  function showForm(product) {
    editing = product;
    photos = product ? (product.images || [product.imgId]).map(id => ({ id, focus: getFocus(product, id) })) : [];
    let leave = () => { if (canLeave()) editing ? showList(editing.badge === 'صيفي' ? 'summer' : 'winter') : showMenu(); };

    screen(product ? 'تعديل الموديل' : 'موديل جديد', `
      <div id="formView">
        <form id="productForm" novalidate>
          <section class="adm-box">
            <h3>بيانات الموديل</h3>
            <label class="adm-label" for="pName">إسم الموديل</label>
            <input class="adm-input" id="pName" maxlength="60" placeholder="مثلاً: دريس شتوي مضلع">
            <label class="adm-label" for="pPrice">السعر</label>
            <div class="adm-price"><input class="adm-input" id="pPrice" type="number" inputmode="numeric" min="1" step="1"><span>جنيه</span></div>
            <span class="adm-label">القسم</span>
            <div class="adm-seg">
              <label><input type="radio" name="season" value="winter" checked><span>${icon('snowflake')} الشتوي</span></label>
              <label><input type="radio" name="season" value="summer"><span>${icon('sun')} الصيفي</span></label>
            </div>
          </section>
          <section class="adm-box">
            <h3>صور الموديل <small id="pCount"></small></h3>
            <label class="adm-upload">
              ${icon('photo-plus')}
              <strong>اضغط لاختيار الصور</strong>
              <small>تقدر تختار أكتر من صورة مرة واحدة</small>
              <input id="pFiles" type="file" accept="image/*" multiple>
            </label>
            <div class="adm-photos" id="pPhotos"></div>
          </section>
        </form>
        <p class="adm-error" id="adminErr" role="alert"></p>
      </div>`,
      `<button type="submit" form="productForm" class="adm-btn primary" id="saveBtn">${icon('check')} ${product ? 'حفظ التعديلات' : 'إضافة الموديل'}</button>`,
      leave);

    if (product) {
      $('pName').value = product.name;
      $('pPrice').value = product.price;
      body.querySelector(`[name="season"][value="${product.badge === 'صيفي' ? 'summer' : 'winter'}"]`).checked = true;
    }
    $('productForm').oninput = e => { if (e.target.type !== 'file') dirty = true; };
    $('pFiles').onchange = async e => {
      let files = [...e.target.files];
      e.target.value = '';
      if (!files.length) return;
      showError('');
      busy = true;
      setLoading($('saveBtn'), 'جاري تجهيز الصور...');
      for (let f of files) {
        try { photos.push({ data: await compress(f), focus: [50, 50, 1] }); dirty = true; }
        catch (err) { showError('الملف ده مش صورة مدعومة: ' + f.name); }
      }
      busy = false;
      renderPhotos();
      setLoading($('saveBtn'));
    };
    $('productForm').onsubmit = save;
    renderPhotos();
  }

  function renderPhotos() {
    $('pCount').textContent = photos.length ? `(${photos.length})` : '';
    $('pPhotos').innerHTML = photos.map((p, i) => `
      <figure class="adm-photo${i ? '' : ' main'}">
        <div class="admin-frame"><img src="${photoSrc(p, 'w400')}" style="${focusStyle(p.focus)}" alt=""></div>
        ${i ? '' : `<figcaption>${icon('star')} الصورة الرئيسية</figcaption>`}
        <button type="button" class="adm-btn small" data-crop="${i}">${icon('crop')} الجزء الظاهر</button>
        ${i ? `<button type="button" class="adm-btn small" data-main="${i}">${icon('star')} خليها الرئيسية</button>` : ''}
        <button type="button" class="adm-btn small danger" data-rm="${i}">${icon('trash')} حذف الصورة</button>
      </figure>`).join('');
    let on = (attr, action) => $('pPhotos').querySelectorAll(`[data-${attr}]`)
      .forEach(b => b.onclick = () => { if (!busy) action(+b.dataset[attr]); });
    on('crop', i => showCrop(photos[i]));
    on('rm', i => { photos.splice(i, 1); dirty = true; renderPhotos(); });
    on('main', i => { photos.unshift(photos.splice(i, 1)[0]); dirty = true; renderPhotos(); });
  }

  function photoSrc(photo, size) {
    return photo.id ? imgUrl(photo.id, size) : 'data:image/jpeg;base64,' + photo.data;
  }

  // Drag and zoom to choose what shows. The file itself is never cut.
  // The form stays in the page (hidden) so typed values are kept.
  function showCrop(photo) {
    let f = [...photo.focus];
    let formView = $('formView');
    let saved = { title: $('admTitle').textContent, back: goBack, scroll: body.scrollTop };
    let saveBtn = $('saveBtn');
    formView.hidden = true;
    saveBtn.hidden = true;
    $('admTitle').textContent = 'الجزء الظاهر';
    body.insertAdjacentHTML('beforeend', `
      <div id="cropPanel">
        <p class="adm-hint">حرك الصورة بصباعك وكبرها بالشريط. اللي جوه الإطار هو اللي هيظهر</p>
        <div class="admin-crop" id="cropFrame"><img id="cropImg" src="${photoSrc(photo, 'w800')}" alt="" draggable="false"></div>
        <div class="adm-zoom">${icon('zoom-out')}<input type="range" id="cropZoom" min="1" max="3" step="0.05" aria-label="تكبير">${icon('zoom-in')}</div>
        <button type="button" class="adm-btn ghost" id="cropReset">${icon('refresh')} إرجاع للوضع الأصلي</button>
      </div>`);
    foot.insertAdjacentHTML('beforeend', `<button type="button" class="adm-btn primary" id="cropOk">${icon('check')} تمام</button>`);
    let frame = $('cropFrame'), img = $('cropImg'), zoom = $('cropZoom'), last = null;
    let draw = () => { img.style.cssText = focusStyle(f); zoom.value = f[2]; };
    let done = () => {
      $('cropPanel').remove();
      $('cropOk').remove();
      formView.hidden = false;
      saveBtn.hidden = false;
      $('admTitle').textContent = saved.title;
      goBack = saved.back;
      renderPhotos();
      body.scrollTop = saved.scroll;
    };
    goBack = done;
    zoom.oninput = () => { f[2] = Number(zoom.value); draw(); };
    frame.onpointerdown = e => { last = [e.clientX, e.clientY]; frame.setPointerCapture(e.pointerId); };
    frame.onpointerup = frame.onpointercancel = () => { last = null; };
    frame.onpointermove = e => {
      if (!last || !img.naturalWidth) return;
      let w = frame.clientWidth, h = frame.clientHeight;
      let cover = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      [[e.clientX - last[0], img.naturalWidth * cover * f[2] - w],
       [e.clientY - last[1], img.naturalHeight * cover * f[2] - h]].forEach(([moved, room], axis) => {
        if (room > 0.5) f[axis] = Math.round(Math.min(100, Math.max(0, f[axis] - moved / room * 100)) * 10) / 10;
      });
      last = [e.clientX, e.clientY];
      draw();
    };
    $('cropOk').onclick = () => {
      if (String(photo.focus) !== String(f)) dirty = true;
      photo.focus = f;
      done();
    };
    $('cropReset').onclick = () => { f = [50, 50, 1]; draw(); };
    draw();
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
    let name = $('pName').value.trim(), price = Number($('pPrice').value);
    if (!name) return showError('اكتب إسم الموديل');
    if (!(price > 0)) return showError('اكتب سعر صحيح');
    if (!photos.length) return showError('ضيف صورة واحدة على الأقل');
    let season = body.querySelector('[name="season"]:checked').value;
    let button = $('saveBtn');
    busy = true;
    setLoading(button, 'جاري الحفظ...');
    showError('');
    try {
      let res = await api({
        action: 'save', password,
        product: { id: editing ? editing.id : null, name, price, season, images: photos }
      });
      mergeProducts([res.product]);
      applyOrder(readOrder());
      let list = JSON.parse(readCache()).filter(p => p.id !== res.product.id);
      list.push(res.product);
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(list)); } catch (err) {}
      renderShop();
      busy = false;
      dirty = false;
      let message = editing ? 'تم حفظ التعديلات' : 'تمت إضافة الموديل';
      editing ? showList(res.product.season) : showMenu();
      toast(message);
    } catch (err) {
      showError(err.message);
      setLoading(button);
    } finally { busy = false; }
  }
})();
