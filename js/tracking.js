/* Order Tracking page */
initPage();

(function () {
  const STEPS = [
    ['New', 'تم استلام الطلب'], ['Confirmed', 'تم تأكيد الطلب'], ['Processing', 'جاري التجهيز'],
    ['Shipped', 'تم الشحن'], ['OutForDelivery', 'خرج للتوصيل'], ['Delivered', 'تم التوصيل']
  ];
  const $ = id => document.getElementById(id);
  const icon = name => `<i class="ti ti-${name}" aria-hidden="true"></i>`;
  const money = n => `<bdi>${Number(n).toLocaleString('en-US')}</bdi> ج.م`;
  let byPhone = true, orders = [], shown = null;

  function setMode(phone) {
    byPhone = phone;
    let input = $('trInput');
    input.value = '';
    input.type = phone ? 'tel' : 'text';
    input.inputMode = phone ? 'numeric' : 'text';
    input.autocomplete = phone ? 'tel' : 'off';
    input.placeholder = phone ? '01xxxxxxxxx' : 'AML-000000-000000-XXXXXXXX';
    $('trPrefix').hidden = !phone;
    $('trLabel').textContent = phone ? 'رقم الموبايل' : 'رقم الطلب';
    $('trSub').textContent = 'أدخلي ' + $('trLabel').textContent + ' لمعرفة حالة الطلب';
    [['trByPhone', phone], ['trById', !phone]].forEach(([id, on]) => {
      $(id).classList.toggle('active', on);
      $(id).setAttribute('aria-pressed', on);
    });
    $('trError').textContent = '';
    if (!phone) {
      try { input.value = localStorage.getItem('aml_last_order') || ''; } catch (e) {}
    }
  }

  // Accepts Arabic digits as typed on Arabic keyboards
  const latinDigits = v => v.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

  async function search(value) {
    let query = byPhone
      ? 'action=trackPhone&phone=' + encodeURIComponent(value)
      : 'action=trackOrder&orderId=' + encodeURIComponent(value);
    let res;
    try { res = await (await fetch(API_URL + '?' + query)).json(); }
    catch (e) { throw new Error('تعذر الاتصال، تأكدي من النت وحاولي مرة تانية'); }
    if (!res.ok) throw new Error(res.error || 'تعذر عرض حالة الطلب');
    let list = res.orders || (res.order ? [res.order] : null);
    if (!list) throw new Error('البحث بالموبايل مش متاح دلوقتي، تتبعي برقم الطلب');
    return list;
  }

  $('trForm').onsubmit = async event => {
    event.preventDefault();
    let value = latinDigits($('trInput').value).trim().toUpperCase();
    if (byPhone) value = value.replace(/[\s-]/g, '').replace(/^(\+?20?)(?=1)/, '0');
    if (byPhone ? !/^01[0125]\d{8}$/.test(value) : !value) {
      $('trError').textContent = byPhone ? 'اكتبي رقم موبايل صحيح (11 رقم)' : 'اكتبي رقم الطلب';
      return;
    }
    let btn = $('trBtn');
    btn.disabled = true;
    btn.textContent = 'جاري البحث...';
    $('trError').textContent = '';
    try {
      orders = await search(value);
      orders.length > 1 ? showList() : showOrder(orders[0]);
    } catch (e) {
      $('trError').textContent = e.message;
    } finally {
      btn.disabled = false;
      btn.textContent = 'تتبع الطلب';
    }
  };

  $('trByPhone').onclick = () => { if (!byPhone) setMode(true); };
  $('trById').onclick = () => { if (byPhone) setMode(false); };

  function openResult(html) {
    $('trSearch').hidden = true;
    $('trResult').hidden = false;
    $('trResult').innerHTML = html;
    window.scrollTo(0, 0);
  }

  function backToSearch() {
    shown = null;
    $('trResult').hidden = true;
    $('trSearch').hidden = false;
  }

  const back = text => `<button type="button" class="tr-link tr-back" id="trBack">→ ${text}</button>`;
  const badge = o => `<span class="tr-badge ${escapeHtml(o.status)}">${escapeHtml(o.statusLabel)}</span>`;

  function showList() {
    shown = null;
    openResult(back('بحث جديد') + '<h2 class="tr-h">طلباتك</h2>' + orders.map((o, i) => `
      <button type="button" class="tr-card tr-row" data-i="${i}">
        <span><b dir="ltr">${escapeHtml(o.orderId)}</b><small dir="ltr">${escapeHtml(o.createdAt)}</small></span>
        ${badge(o)}
      </button>`).join(''));
    $('trBack').onclick = backToSearch;
    $('trResult').querySelectorAll('[data-i]').forEach(b => b.onclick = () => showOrder(orders[b.dataset.i]));
  }

  const findProduct = name => getAllProducts().find(p => p.name === name);

  function stepper(o) {
    if (o.status === 'Cancelled') return `<p class="tr-cancelled">${icon('circle-x')} الطلب ده ملغي</p>`;
    let current = STEPS.findIndex(s => s[0] === o.status);
    return `<ol class="tr-steps">${STEPS.map(([, label], i) => `
      <li class="${i < current ? 'done' : i === current ? 'current' : ''}"${i === current ? ' aria-current="step"' : ''}>
        <span class="tr-dot">${i < current ? icon('check') : ''}</span><span>${label}</span>
      </li>`).join('')}</ol>`;
  }

  function itemsCard(o) {
    if (!o.items || !o.items.length) return '';
    return `<div class="tr-card"><h2 class="tr-h">المنتجات المطلوبة</h2>${o.items.map(it => {
      let p = findProduct(it.name);
      return `<div class="tr-item">
        <div class="tr-thumb">${p ? `<img src="${imgUrl(p.imgId, 'w200')}" style="${focusStyle(getFocus(p, p.imgId))}" alt="">` : icon('hanger')}</div>
        <div class="tr-item-info"><b>${escapeHtml(it.name)}</b><small>المقاس: ${escapeHtml(it.size)}</small><small>الكمية: ${Number(it.qty)}</small></div>
        <div class="tr-price">${money(Number(it.price) * Number(it.qty))}</div>
      </div>`;
    }).join('')}</div>`;
  }

  function summaryCards(o) {
    if (!o.total) return '';
    // The transfer is only trusted once the shop moves the order past "New"
    let paid = !['New', 'Cancelled'].includes(o.status);
    let delivered = o.status === 'Delivered';
    return `<div class="tr-grid">
      <div class="tr-card"><h2 class="tr-h">معلومات الشحن</h2>
        <p class="tr-ship">${icon('home')} <b>${escapeHtml(o.governorate)}، مصر</b></p>
        <p class="tr-line"><span>طريقة التوصيل</span><b>توصيل للمنزل</b></p>
      </div>
      <div class="tr-card"><h2 class="tr-h">ملخص الدفع</h2>
        <p class="tr-line total"><span>الإجمالي</span><b>${money(o.total)}</b></p>
        ${o.deposit ? `
        <p class="tr-line ${paid ? 'paid' : ''}"><span>${paid ? 'المدفوع (العربون)' : o.status === 'New' ? 'العربون (تحت المراجعة)' : 'العربون'}</span><b>${money(o.deposit)}</b></p>
        ${o.status === 'Cancelled' || delivered ? '' : `<p class="tr-line"><span>المتبقي</span><b>${money(o.total - o.deposit)}</b></p>`}
        <p class="tr-method">${icon('credit-card')} التحويل عن طريق ${escapeHtml(o.paymentMethod)}</p>` : ''}
      </div>
    </div>`;
  }

  function showOrder(o) {
    shown = o;
    openResult(`
      ${back(orders.length > 1 ? 'العودة إلى الطلبات' : 'بحث جديد')}
      <div class="tr-head">
        <div class="tr-head-id">
          <span class="tr-box">${icon('package')}</span>
          <div><h1 dir="ltr">${escapeHtml(o.orderId)}</h1><p>تم الطلب في <bdi dir="ltr">${escapeHtml(o.createdAt)}</bdi></p></div>
        </div>
        <div class="tr-actions">
          ${o.items ? `<button type="button" class="tr-btn" id="trInvoice">${icon('download')} تحميل الفاتورة</button>
          <button type="button" class="tr-btn primary" id="trReorder">${icon('refresh')} إعادة الطلب</button>` : ''}
        </div>
      </div>
      <div class="tr-card">
        <div class="tr-status">
          <div><small class="tr-accent">رقم الطلب</small>
            <p class="tr-id"><b dir="ltr">${escapeHtml(o.orderId)}</b><button type="button" class="tr-copy" id="trCopy" aria-label="نسخ رقم الطلب">${icon('copy')}</button></p></div>
          <div><small>آخر تحديث</small><p><b>${escapeHtml(o.statusLabel)}</b> <bdi dir="ltr" class="tr-muted">${escapeHtml(o.updatedAt)}</bdi></p></div>
          ${badge(o)}
        </div>
        ${stepper(o)}
      </div>
      ${itemsCard(o)}
      ${summaryCards(o)}`);
    $('trBack').onclick = () => orders.length > 1 ? showList() : backToSearch();
    $('trCopy').onclick = () => copyText(o.orderId);
    if (o.items) {
      $('trInvoice').onclick = () => window.print();
      $('trReorder').onclick = () => reorder(o);
    }
  }

  // Adds the same models to the cart at today's prices
  function reorder(o) {
    let missing = 0;
    o.items.forEach(it => {
      let p = findProduct(it.name);
      if (!p) { missing++; return; }
      let size = String(it.size).replace(/[<>"'`\\]/g, '');
      for (let i = 0; i < Math.min(Number(it.qty), 50); i++) addToCart(p.name, p.price, imgUrl(p.imgId, 'w120'), size);
    });
    if (missing) showToast('بعض الموديلات مبقتش متاحة');
    if (missing < o.items.length) openCart();
  }

  syncProducts(() => { renderWishlist(); if (shown) showOrder(shown); });

  // order-tracking.html?id=AML-... opens that order directly
  let id = new URLSearchParams(location.search).get('id');
  if (id) {
    setMode(false);
    $('trInput').value = id;
    $('trForm').requestSubmit();
  }
})();
