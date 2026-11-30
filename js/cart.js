
/* ========== CART ========== */
function loadCart() {
  try { return JSON.parse(localStorage.getItem('aml_cart') || '[]'); } catch(e) { return []; }
}

function saveCart(c) {
  localStorage.setItem('aml_cart', JSON.stringify(c));
}

let cart = loadCart();

function addToCart(name, price, imgSrc, size) {
  let key = name + '||' + size;
  let ex = cart.find(i => i.key === key);
  if (ex) ex.qty++;
  else cart.push({key, name, price, img: imgSrc, size, qty: 1});
  saveCart(cart);
  renderCart();
  showToast('تمت الإضافة ✓');
}

function removeItem(key) {
  cart = cart.filter(i => i.key !== key);
  saveCart(cart);
  renderCart();
}

function changeQty(key, d) {
  let it = cart.find(i => i.key === key);
  if (!it) return;
  it.qty += d;
  if (it.qty <= 0) removeItem(key);
  else {
    saveCart(cart);
    renderCart();
  }
}

function renderCart() {
  let wrap = document.getElementById('cartItems');
  let foot = document.getElementById('cartFoot');
  let cnt = document.getElementById('cartCount');
  let tot = document.getElementById('cartTotal');

  if (!wrap) return;

  let total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  let count = cart.reduce((s, i) => s + i.qty, 0);

  cnt.textContent = count;
  cnt.classList.toggle('show', count > 0);

  let mcnt = document.getElementById('cartCountMobile');
  if (mcnt) mcnt.textContent = count;

  if (!cart.length) {
    wrap.innerHTML = '<p class="cart-empty-msg">السلة فارغة</p>';
    foot.style.display = 'none';
    return;
  }

  foot.style.display = 'block';
  tot.textContent = total + ' جنيه';

  wrap.innerHTML = cart.map(it => {
    let k = it.key.replace(/'/g, "\\'");
    return `<div class="cart-item">
      <img src="${it.img}" alt="${it.name}" onerror="this.style.display='none'">
      <div style="flex:1">
        <p class="cart-item-name">${it.name}</p>
        <p class="cart-item-size">${it.size}</p>
        <p class="cart-item-price">${it.price * it.qty} جنيه</p>
        <div class="qty-row">
          <button class="q-btn" onclick="changeQty('${k}',-1)">−</button>
          <span style="font-weight:600;font-size:.9rem">${it.qty}</span>
          <button class="q-btn" onclick="changeQty('${k}',1)">+</button>
        </div>
      </div>
      <button class="rm-btn" onclick="removeItem('${k}')">✕</button>
    </div>`;
  }).join('');
}

function openCart() {
  document.getElementById('cartDrawer').classList.add('open');
  document.getElementById('backdrop').classList.add('open');
  document.getElementById('wishDrawer').classList.remove('open');
}

function closeCart() {
  document.getElementById('cartDrawer').classList.remove('open');
  if (!document.getElementById('wishDrawer').classList.contains('open'))
    document.getElementById('backdrop').classList.remove('open');
}


/* ========== WISHLIST ========== */
function loadWishlist() {
  try { return JSON.parse(localStorage.getItem('aml_wishlist') || '[]'); } catch(e) { return []; }
}

function saveWishlist(w) {
  localStorage.setItem('aml_wishlist', JSON.stringify(w));
}

let wishlist = loadWishlist();

function toggleWish(e, pid) {
  e.stopPropagation();
  let p = getProductById(pid);
  if (!p) return;

  let btn = e.currentTarget;
  let idx = wishlist.findIndex(x => x.id === pid);

  if (idx >= 0) {
    wishlist.splice(idx, 1);
    btn.classList.remove('saved');
    showToast('تم الحذف من المفضلة');
  } else {
    wishlist.push(p);
    btn.classList.add('saved');
    showToast('تمت الإضافة للمفضلة');
  }

  saveWishlist(wishlist);
  renderWishlist();
}

function renderWishlist() {
  let wrap = document.getElementById('wishItems');
  let badge = document.getElementById('wishCount');

  if (!wrap || !badge) return;

  badge.textContent = wishlist.length;
  badge.classList.toggle('show', wishlist.length > 0);

  let mb = document.getElementById('wishCountMobile');
  if (mb) mb.textContent = wishlist.length;

  if (!wishlist.length) {
    wrap.innerHTML = '<p class="wish-empty-msg">المفضلة فارغة</p>';
    return;
  }

  wrap.innerHTML = wishlist.map(w => getProductById(w.id) || w).map(p => `
    <div class="wish-item">
      <img src="${imgUrl(p.imgId,'w120')}" style="${focusStyle(getFocus(p, p.imgId), false)}" alt="${p.name}" onerror="this.style.display='none'">
      <div style="flex:1">
        <p class="wish-item-name">${p.name}</p>
        <p class="wish-item-price">${p.price} جنيه</p>
        <button class="wish-item-add" onclick="location.href='detail.html?id=${p.id}'">عرض المنتج</button>
      </div>
      <button class="wish-rm" onclick="removeWish('${p.id}')">✕</button>
    </div>`).join('');
}

function removeWish(pid) {
  wishlist = wishlist.filter(x => x.id !== pid);
  saveWishlist(wishlist);
  renderWishlist();
  refreshHearts();
}

function refreshHearts() {
  document.querySelectorAll('.product-card').forEach(card => {
    let btn = card.querySelector('.wishlist-btn');
    let ac = card.querySelector('.card-action');

    if (!btn || !ac) return;

    let m = (ac.getAttribute('href') || ac.getAttribute('onclick') || '').match(/id=([^'"&]+)/);
    if (!m) return;

    let pid = m[1];
    btn.classList.toggle('saved', !!wishlist.find(x => x.id === pid));
  });
}

function openWishlist() {
  renderWishlist();
  document.getElementById('wishDrawer').classList.add('open');
  document.getElementById('backdrop').classList.add('open');
}

function closeWishlist() {
  document.getElementById('wishDrawer').classList.remove('open');
  document.getElementById('backdrop').classList.remove('open');
}


/* ========== CHECKOUT ========== */
function openCheckout() {
  if (!cart.length) return;
  goStep1();
  document.getElementById('checkoutModal').classList.add('open');
}

function closeCheckout() {
  document.getElementById('checkoutModal').classList.remove('open');
}

function goStep1() {
  document.getElementById('step-ship').style.display = 'block';
  document.getElementById('step-platform').style.display = 'none';
}

function goStep2() {
  let valid = true;

  let fields = [
    {id:'sh-name', err:'err-name', ok: v => v.trim().split(/\s+/).length >= 3},
    {id:'sh-phone1', err:'err-phone1', ok: v => /^01[0-2,5]{1}[0-9]{8}$/.test(v.trim())},
    {id:'sh-gov', err:'err-gov', ok: v => v !== ''},
    {id:'sh-address', err:'err-address', ok: v => v.trim().length >= 5},
    {id:'sh-color', err:'err-color', ok: v => v.trim().length >= 2}
  ];

  fields.forEach(f => {
    let el = document.getElementById(f.id);
    let ok = f.ok(el.value);

    el.classList.toggle('err', !ok);
    document.getElementById(f.err).classList.toggle('show', !ok);

    if (!ok) valid = false;
  });

  if (!valid) return;

  document.getElementById('step-ship').style.display = 'none';
  document.getElementById('step-platform').style.display = 'block';
}


/* ========== ORDER ID GENERATOR ========== */
function generateOrderId() {
  const now = new Date();

  const pad = n => String(n).padStart(2, '0');

  const datePart =
    String(now.getFullYear()).slice(-2) +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) + '-' +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds());

  let randomPart = '';

  if (window.crypto && window.crypto.getRandomValues) {
    const bytes = new Uint8Array(4);
    window.crypto.getRandomValues(bytes);

    randomPart = Array.from(bytes)
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  } else {
    randomPart = Math.floor(Math.random() * 0xFFFFFFFF)
      .toString(16)
      .padStart(8, '0')
      .toUpperCase();
  }

  return 'AML-' + datePart + '-' + randomPart;
}


/* ========== COPY ORDER ID ========== */
function copyOrderId() {
  const el = document.getElementById('successOrderId');
  if (!el) return;

  const id = el.textContent.trim();
  if (!id) return;

  const copied = () => showToast('تم نسخ رقم الطلب ✓');

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(id).then(copied).catch(() => {
      fallbackCopyOrderId(id);
    });
  } else {
    fallbackCopyOrderId(id);
  }
}

function fallbackCopyOrderId(id) {
  const ta = document.createElement('textarea');
  ta.value = id;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';

  document.body.appendChild(ta);
  ta.select();

  try {
    document.execCommand('copy');
    showToast('تم نسخ رقم الطلب ✓');
  } catch (e) {
    showToast('تعذر النسخ، يمكنك تحديد الرقم ونسخه');
  }

  document.body.removeChild(ta);
}


/* ========== SEND ORDER TO GOOGLE APPS SCRIPT ========== */
async function doCheckout() {
  if (!cart.length) {
    showToast('السلة فارغة');
    return;
  }

  if (typeof API_URL === 'undefined' || !API_URL) {
    showToast('تعذر الاتصال بنظام الطلبات');
    return;
  }

  const btn = document.getElementById('submitOrderBtn');

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'جارٍ إرسال الطلب...';
  }

  // Generate the ID before sending the order
  const orderId = generateOrderId();

  const payload = {
    action: 'submitOrder',
    orderId: orderId,
    customer: {
      name: document.getElementById('sh-name').value.trim(),
      phone1: document.getElementById('sh-phone1').value.trim(),
      phone2: document.getElementById('sh-phone2').value.trim(),
      governorate: document.getElementById('sh-gov').value,
      address: document.getElementById('sh-address').value.trim(),
      color: document.getElementById('sh-color').value.trim()
    },
    items: cart.map(i => ({
      name: i.name,
      size: i.size,
      qty: i.qty,
      price: i.price
    }))
  };

  try {
    await fetch(API_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload)
    });

    // Display the same ID that was sent to Google Sheets
    const orderIdElement = document.getElementById('successOrderId');

    if (orderIdElement) {
      orderIdElement.textContent = orderId;
    }

    cart = [];
    saveCart(cart);
    renderCart();

    closeCheckout();
    closeCart();

    const ov = document.getElementById('successWa');
    ov.classList.add('show');

    setTimeout(() => {
      ov.classList.remove('show');
    }, 8000);

  } catch (error) {
    console.error('Order submission error:', error);
    showToast('تعذر إرسال الطلب، حاولي مرة أخرى');

  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `
        <div style="font-size:1.5rem">🛍️</div>
        <div>
          <div class="platform-btn-label">تأكيد وإرسال الطلب</div>
          <div class="platform-btn-desc">سيتم تسجيل طلبك وإرسال إشعار للمتجر</div>
        </div>`;
    }
  }
}


/* ========== COPY PAYMENT PHONE NUMBER ========== */
function copyPhoneNum() {
  let num = '01211523707';

  let go = () => {
    document.getElementById('copyPayTitle').textContent = 'تم نسخ الرقم 📋';

    let t = document.getElementById('copyPayToast');
    t.classList.add('show');

    setTimeout(() => t.classList.remove('show'), 3000);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(num).then(go).catch(go);
  } else {
    let ta = document.createElement('textarea');
    ta.value = num;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';

    document.body.appendChild(ta);
    ta.select();

    try {
      document.execCommand('copy');
    } catch(e) {}

    document.body.removeChild(ta);
    go();
  }
}


/* ========== TOAST ========== */
let toastT;

function showToast(msg) {
  let t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');

  clearTimeout(toastT);

  toastT = setTimeout(() => t.classList.remove('show'), 2400);
}


/* ========== SEARCH ========== */
function handleSearch(val) {
  document.getElementById('searchClear').classList.toggle('show', val.length > 0);

  if (val.trim().length === 0) {
    closeSearch();
    return;
  }

  showSearchDropdown();

  let q = val.trim().toLowerCase();
  let results = getAllProducts().filter(p =>
    p.name.toLowerCase().includes(q) || p.badge.includes(q)
  );

  let list = document.getElementById('searchResults');

  if (!results.length) {
    list.innerHTML = '<div class="search-no-results">لا توجد نتائج لـ "' + val + '"</div>';
  } else {
    list.innerHTML = results.map(p => `
      <div class="search-result-item" onclick="location.href='detail.html?id=${p.id}';closeSearch()">
        <img class="search-result-img" style="${focusStyle(getFocus(p, p.imgId), false)}" src="${imgUrl(p.imgId,'w120')}" alt="${p.name}" onerror="this.style.background='var(--sand2)'">
        <div>
          <p class="search-result-name">${p.name}</p>
          <p class="search-result-price">${p.price} جنيه</p>
          <p class="search-result-badge">${p.badge}</p>
        </div>
      </div>`).join('');
  }
}

function showSearchDropdown() {
  let val = document.getElementById('searchInput').value.trim();
  if (!val) return;

  document.getElementById('searchDropdown').classList.add('show');
  document.getElementById('searchBackdrop').classList.add('show');
}

function closeSearch() {
  document.getElementById('searchDropdown').classList.remove('show');
  document.getElementById('searchBackdrop').classList.remove('show');
}

function clearSearch() {
  document.getElementById('searchInput').value = '';
  document.getElementById('searchClear').classList.remove('show');
  closeSearch();
}


/* ========== MOBILE MENU ========== */
function toggleMobileMenu(e) {
  if (e) e.stopPropagation();

  let m = document.getElementById('mobileMenu');
  let btn = document.getElementById('hamburgerBtn');
  let isOpen = m.classList.toggle('open');

  btn.innerHTML = isOpen
    ? '<i class="ti ti-x" aria-hidden="true"></i>'
    : '<i class="ti ti-menu-2" aria-hidden="true"></i>';
}

function closeMobileMenu() {
  document.getElementById('mobileMenu').classList.remove('open');

  document.getElementById('hamburgerBtn').innerHTML =
    '<i class="ti ti-menu-2" aria-hidden="true"></i>';
}

document.addEventListener('click', function(e) {
  let menu = document.getElementById('mobileMenu');
  let btn = document.getElementById('hamburgerBtn');

  if (
    menu &&
    menu.classList.contains('open') &&
    !menu.contains(e.target) &&
    !btn.contains(e.target)
  ) {
    closeMobileMenu();
  }
});


/* ========== SCROLL TO TOP ========== */
window.addEventListener('scroll', () => {
  let btn = document.getElementById('scrollTopBtn');
  if (btn) btn.classList.toggle('show', window.scrollY > 300);
});


/* ========== SHARED NAV HTML ========== */
function buildNav() {
  let currentPage = location.pathname.split('/').pop() || 'index.html';

  document.getElementById('navPlaceholder').innerHTML = `
  <nav id="navbar">
    <a class="nav-logo" href="index.html">
      <img src="https://drive.google.com/thumbnail?id=17BPc3cKKiJ9Y4uh-qiwml0-gxs0zascw&sz=w60" alt="AML" style="height:36px;width:auto" onerror="this.style.display='none'">
      <span class="nav-logo-text">AML <span>Modest</span></span>
    </a>
    <div class="nav-search">
      <span class="nav-search-icon"><i class="ti ti-search" aria-hidden="true"></i></span>
      <input type="text" id="searchInput" placeholder="ابحثي عن منتج..." oninput="handleSearch(this.value)" onfocus="showSearchDropdown()" autocomplete="off">
      <button class="nav-search-clear" id="searchClear" onclick="clearSearch()">✕</button>
    </div>
    <div class="nav-links">
      <a class="nav-link" href="index.html">المتجر</a>
      <a class="nav-link" href="about.html">من نحن</a>
      <a class="nav-link" href="index.html#social">تواصلي معنا</a>
      <button class="nav-wish" onclick="openWishlist()">
        <i class="ti ti-heart" aria-hidden="true"></i> <span class="wish-label">المفضلة</span> <span class="wish-badge" id="wishCount">0</span>
      </button>
      <button class="nav-cart nav-link" onclick="openCart()">
        <i class="ti ti-shopping-bag" aria-hidden="true"></i> <span class="cart-label">السلة</span> <span class="cart-badge" id="cartCount">0</span>
      </button>
    </div>
    <button class="nav-hamburger" id="hamburgerBtn" onclick="toggleMobileMenu(event)" aria-label="القائمة">
      <i class="ti ti-menu-2" aria-hidden="true"></i>
    </button>
  </nav>
  <div class="mobile-menu" id="mobileMenu">
    <a class="mobile-menu-link" href="index.html" onclick="closeMobileMenu()">
      المتجر <i class="ti ti-home" aria-hidden="true"></i>
    </a>
    <a class="mobile-menu-link" href="about.html" onclick="closeMobileMenu()">
      من نحن <i class="ti ti-info-circle" aria-hidden="true"></i>
    </a>
    <a class="mobile-menu-link" href="index.html#social" onclick="closeMobileMenu()">
      تواصلي معنا <i class="ti ti-message-circle" aria-hidden="true"></i>
    </a>
    <div class="mobile-menu-divider"></div>
    <div style="padding:8px 16px 2px">
      <div style="display:flex;gap:10px">
        <button onclick="openWishlist();closeMobileMenu()" style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;background:var(--sand);border:none;border-radius:14px;padding:12px;font-family:'Tajawal',sans-serif;font-size:.95rem;font-weight:600;color:var(--espresso);cursor:pointer;">
          <i class="ti ti-heart" style="color:var(--gold)" aria-hidden="true"></i> المفضلة
          <span style="background:var(--gold);color:white;width:20px;height:20px;border-radius:50%;font-size:.65rem;font-weight:700;display:flex;align-items:center;justify-content:center;" id="wishCountMobile">0</span>
        </button>
        <button onclick="openCart();closeMobileMenu()" style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;background:var(--espresso);border:none;border-radius:14px;padding:12px;font-family:'Tajawal',sans-serif;font-size:.95rem;font-weight:600;color:white;cursor:pointer;">
          <i class="ti ti-shopping-bag" aria-hidden="true"></i> السلة
          <span style="background:var(--gold);color:white;width:20px;height:20px;border-radius:50%;font-size:.65rem;font-weight:700;display:flex;align-items:center;justify-content:center;" id="cartCountMobile">0</span>
        </button>
      </div>
    </div>
  </div>
  <div class="search-backdrop" id="searchBackdrop" onclick="closeSearch()"></div>
  <div class="search-dropdown" id="searchDropdown">
    <div class="search-results-list" id="searchResults"></div>
  </div>`;
}


/* ========== SHARED DRAWERS / MODALS HTML ========== */
function buildDrawers() {
  document.getElementById('drawersPlaceholder').innerHTML = `
  <!-- WISHLIST DRAWER -->
  <div class="wish-drawer" id="wishDrawer">
    <div class="wish-head">
      <span class="wish-head-title"><i class="ti ti-heart" aria-hidden="true"></i> المفضلة</span>
      <button class="close-x" onclick="closeWishlist()">✕</button>
    </div>
    <div class="wish-items-wrap" id="wishItems"></div>
  </div>

  <!-- CART DRAWER -->
  <div class="backdrop" id="backdrop" onclick="closeCart();closeWishlist()"></div>
  <div class="cart-drawer" id="cartDrawer">
    <div class="cart-head">
      <span class="cart-head-title"><i class="ti ti-shopping-bag" aria-hidden="true"></i> سلة المشتريات</span>
      <button class="close-x" onclick="closeCart()">✕</button>
    </div>
    <div class="cart-items-wrap" id="cartItems"></div>
    <div class="cart-foot" id="cartFoot" style="display:none">
      <div class="cart-total-row"><span>الإجمالي:</span><span id="cartTotal">0 جنيه</span></div>
      <button class="checkout-btn" onclick="openCheckout()">🛍️ إتمام الطلب</button>
    </div>
  </div>

  <!-- CHECKOUT MODAL -->
  <div class="modal-bg" id="checkoutModal">
    <div class="modal-box">
      <button class="modal-close-top" onclick="closeCheckout()" title="إغلاق">✕</button>

      <div id="step-ship">
        <p class="modal-title">بيانات الشحن</p>
        <p class="modal-sub">يرجى ملء البيانات لإتمام الطلب</p>

        <div class="field-group">
          <label class="field-label">الاسم ثلاثي <span class="req">*</span></label>
          <input class="field-input" id="sh-name" type="text" placeholder="فاطمة محمد علي">
          <p class="field-err" id="err-name">يرجى كتابة الاسم ثلاثياً</p>
        </div>

        <div class="field-group">
          <label class="field-label">موبايل 1 <span class="req">*</span></label>
          <input class="field-input" id="sh-phone1" type="tel" placeholder="01xxxxxxxxx">
          <p class="field-err" id="err-phone1">أدخلي رقم موبايل صحيح</p>
        </div>

        <div class="field-group">
          <label class="field-label">موبايل 2 <span class="opt">(اختياري)</span></label>
          <input class="field-input" id="sh-phone2" type="tel" placeholder="01xxxxxxxxx">
        </div>

        <div class="field-group">
          <label class="field-label">المحافظة <span class="req">*</span></label>
          <select class="field-input" id="sh-gov">
            <option value="">اختاري المحافظة</option>
            <option>القاهرة</option><option>الجيزة</option><option>الاسكندرية</option>
            <option>الدقهلية</option><option>البحيرة</option><option>الفيوم</option>
            <option>الغربية</option><option>الاسماعيلية</option><option>المنوفية</option>
            <option>المنيا</option><option>القليوبية</option><option>الوادي الجديد</option>
            <option>السويس</option><option>اسوان</option><option>اسيوط</option>
            <option>بني سويف</option><option>بورسعيد</option><option>دمياط</option>
            <option>جنوب سيناء</option><option>شمال سيناء</option><option>الشرقية</option>
            <option>كفر الشيخ</option><option>مطروح</option><option>الاقصر</option>
            <option>قنا</option><option>سوهاج</option><option>البحر الاحمر</option>
          </select>
          <p class="field-err" id="err-gov">يرجى اختيار المحافظة</p>
        </div>

        <div class="field-group">
          <label class="field-label">العنوان <span class="req">*</span></label>
          <textarea class="field-input field-textarea" id="sh-address" placeholder="الشارع، المنطقة، رقم المبنى..."></textarea>
          <p class="field-err" id="err-address">يرجى كتابة العنوان</p>
        </div>

        <div class="field-group">
          <label class="field-label">اللون المطلوب <span class="req">*</span></label>
          <input class="field-input" id="sh-color" type="text" placeholder="اسود، بيج، كحلي...">
          <p class="field-err" id="err-color">يرجى كتابة اللون</p>
        </div>

        <button class="next-btn" onclick="goStep2()">التالي ← إرسال الطلب</button>
        <button class="cancel-btn" onclick="closeCheckout()">إلغاء</button>

        <div class="pay-info-box">
          <p class="pay-info-title">متاح الدفع عبر</p>
          <div class="pay-methods">
            <div class="pay-method-item">
              <img src="https://drive.google.com/thumbnail?id=1wkR_HwU0cOA0OEAlNXssytpu-A40Sq5j&sz=w200" alt="انستا باي" onerror="this.style.display='none'">
              <span>انستا باي</span>
            </div>
            <div class="pay-method-item">
              <img src="https://drive.google.com/thumbnail?id=1VhnylI8ztHS2ru6F65egRXowghg6cxMR&sz=w200" alt="اورانج كاش" onerror="this.style.display='none'">
              <span>اورانج كاش</span>
            </div>
          </div>

          <p class="pay-info-num">
            باستخدام رقم الهاتف الآتي<br>
            <span class="pay-num-row">
              <strong>01211523707</strong>
              <button class="copy-num-btn" onclick="copyPhoneNum()" title="نسخ الرقم">
                <i class="ti ti-copy" aria-hidden="true"></i>
              </button>
            </span>
          </p>
        </div>
      </div>

      <div id="step-platform" style="display:none">
        <button class="back-btn" onclick="goStep1()">← رجوع</button>
        <p class="modal-title">إرسال الطلب</p>

        <button class="platform-btn" id="submitOrderBtn" onclick="doCheckout()">
          <div style="font-size:1.5rem">🛍️</div>
          <div>
            <div class="platform-btn-label">تأكيد وإرسال الطلب</div>
            <div class="platform-btn-desc">سيتم تسجيل طلبك وإرسال إشعار للمتجر</div>
          </div>
        </button>

        <button class="cancel-btn" onclick="closeCheckout()">إلغاء</button>
      </div>
    </div>
  </div>

  <!-- SIZE WARN MODAL -->
  <div class="modal-bg" id="sizeWarn" onclick="this.classList.remove('open')">
    <div class="modal-box size-warn-box" onclick="event.stopPropagation()">
      <div style="font-size:2.5rem;margin-bottom:12px">⚠️</div>
      <p style="font-family:'El Messiri',sans-serif;font-size:1.2rem;color:var(--espresso);margin-bottom:8px">يرجى اختيار المقاس أولاً</p>
      <p style="color:var(--muted);font-size:.87rem;margin-bottom:20px">اختاري مقاسك من الخيارات المتاحة</p>
      <button onclick="document.getElementById('sizeWarn').classList.remove('open')" style="padding:10px 28px;background:var(--espresso);color:white;border:none;border-radius:12px;font-family:'Tajawal',sans-serif;font-size:.95rem;font-weight:700;cursor:pointer">حسناً</button>
    </div>
  </div>

  <!-- ORDER SUCCESS -->
  <div class="success-screen" id="successWa">
    <div class="success-card">
      <div style="font-size:3rem;margin-bottom:12px">❤️</div>

      <h2>تم استلام طلبك بنجاح!</h2>

      <p style="margin:12px 0;color:var(--muted)">
        شكراً لاختيارك AML Modest Clothes
      </p>

      <div style="
        background:var(--sand);
        border-radius:16px;
        padding:18px;
        margin:20px 0;
      ">
        <p style="font-size:.85rem;color:var(--muted);margin-bottom:10px">
          رقم طلبك ORDER ID
        </p>

        <strong
          id="successOrderId"
          dir="ltr"
          style="
            display:block;
            font-size:1.25rem;
            color:var(--espresso);
            letter-spacing:1px;
            word-break:break-all;
            margin-bottom:15px;
          "
        ></strong>

        <button
          onclick="copyOrderId()"
          style="
            background:var(--espresso);
            color:white;
            border:none;
            border-radius:12px;
            padding:12px 22px;
            font-family:'Tajawal',sans-serif;
            font-size:.95rem;
            font-weight:700;
            cursor:pointer;
          "
        >
          <i class="ti ti-copy"></i>
          نسخ رقم الطلب
        </button>
      </div>

      <p style="font-size:.85rem;color:var(--muted);line-height:1.8">
        احتفظي برقم الطلب لمتابعة حالته من زر «تتبع طلبك» في الموقع.
      </p>

      <div class="success-prog">
        <div class="success-fill"></div>
      </div>
    </div>
  </div>

  <!-- COPY PAY TOAST -->
  <div class="copy-pay-toast" id="copyPayToast">
    <div class="copy-pay-icon">✅</div>
    <div>
      <div class="copy-pay-title" id="copyPayTitle">تم نسخ الرقم للتحويل عبر انستاباي</div>
      <div class="copy-pay-sub">بعد إرسال الرسالة لنا برجاء إرسال سكرين شوت بالتحويل</div>
    </div>
  </div>

  <div class="toast" id="toast"></div>

  <button class="scroll-top" id="scrollTopBtn" onclick="window.scrollTo({top:0,behavior:'smooth'})" title="العودة للأعلى">
    <i class="ti ti-arrow-up" aria-hidden="true"></i>
  </button>`;
}


/* ========== INIT ========== */
function initPage() {
  buildNav();
  buildDrawers();
  renderCart();
  renderWishlist();
}
