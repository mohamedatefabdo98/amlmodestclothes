
/**
 * AML Modest Clothes
 * Products + Customer Orders + Order Tracking + Admin Order Management
 * Secrets are stored in Apps Script > Project Settings > Script properties.
 */

var FOLDER_NAME = 'AML Products';
var DATA_FILE = 'aml-products.json';
var ORDERS_SHEET_NAME = 'AML Modest Clothes - Orders';

var ORDER_HEADERS = [
  'Order ID',
  'Created At',
  'Customer Name',
  'Phone 1',
  'Phone 2',
  'Governorate',
  'Address',
  'Color',
  'Items JSON',
  'Total EGP',
  'Status',
  'Last Updated'
];

var ORDER_STATUSES = {
  New: 'طلب جديد',
  Processing: 'قيد التجهيز',
  Shipped: 'تم الشحن',
  Delivered: 'تم التسليم',
  Cancelled: 'ملغي'
};


/* =========================
   SETUP
========================= */

function setup() {
  getFolder_();

  if (!PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD')) {
    throw new Error('ضيف ADMIN_PASSWORD في Script properties الأول');
  }

  getOrdersSheet_();
}


/* =========================
   GET REQUESTS
========================= */

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};

    // Public order tracking
    if (params.action === 'trackOrder') {
      var result = trackOrder_(params.orderId);

      // JSONP support for cross-origin website requests
      if (params.callback && /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(params.callback)) {
        return ContentService
          .createTextOutput(params.callback + '(' + JSON.stringify(result) + ');')
          .setMimeType(ContentService.MimeType.JAVASCRIPT);
      }

      return json_(result);
    }

    // Existing website functionality
    return json_({
      ok: true,
      products: readProducts_(),
      order: readOrder_()
    });

  } catch (err) {
    return json_({
      ok: false,
      error: String(err.message || err)
    });
  }
}


/* =========================
   POST REQUESTS
========================= */

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // Customer checkout - no admin password required
    if (req.action === 'submitOrder') {
      return json_(submitCustomerOrder_(req));
    }

    // All other actions require admin password
    checkPassword_(req.password);

    if (req.action === 'login') {
      return json_({ ok: true });
    }

    if (req.action === 'save') {
      return json_({
        ok: true,
        product: saveProduct_(req.product)
      });
    }

    if (req.action === 'order') {
      return json_({
        ok: true,
        order: saveOrder_(req.order)
      });
    }

    // Admin: get all customer orders
    if (req.action === 'ordersList') {
      return json_({
        ok: true,
        orders: getAllOrders_()
      });
    }

    // Admin: update order status
    if (req.action === 'updateOrderStatus') {
      return json_(
        updateOrderStatus_(req.orderId, req.status)
      );
    }

    throw new Error('طلب غير معروف');

  } catch (err) {
    return json_({
      ok: false,
      error: String(err.message || err)
    });
  }
}


/* =========================
   ADMIN PASSWORD
========================= */

function checkPassword_(password) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails') || 0);

  if (fails >= 10) {
    throw new Error('محاولات كتير غلط، جرب بعد 10 دقايق');
  }

  var real = PropertiesService
    .getScriptProperties()
    .getProperty('ADMIN_PASSWORD');

  if (!real || password !== real) {
    cache.put('fails', String(fails + 1), 600);
    throw new Error('الباسورد غلط');
  }

  cache.remove('fails');
}


/* =========================
   CUSTOMER ORDER SUBMISSION
========================= */

function submitCustomerOrder_(req) {
  var c = req.customer || {};
  var items = Array.isArray(req.items) ? req.items : [];

  var name = cleanText_(c.name, 100);
  var phone1 = cleanText_(c.phone1, 30);
  var phone2 = cleanText_(c.phone2, 30);
  var governorate = cleanText_(c.governorate, 80);
  var address = cleanText_(c.address, 500);
  var color = cleanText_(c.color, 100);

  if (name.trim().split(/\s+/).length < 2) {
    throw new Error('من فضلك اكتب الاسم بالكامل');
  }

  if (!/^01[0-2,5][0-9]{8}$/.test(phone1)) {
    throw new Error('رقم الموبايل غير صحيح');
  }

  if (!governorate || address.length < 5 || color.length < 2) {
    throw new Error('بيانات الشحن غير مكتملة');
  }

  if (!items.length || items.length > 30) {
    throw new Error('السلة فارغة أو تحتوي على عدد غير مسموح من المنتجات');
  }

  var safeItems = items.map(function (it) {
    var qty = Math.floor(Number(it.qty));
    var price = Number(it.price);
    var itemName = cleanText_(it.name, 120);
    var size = cleanText_(it.size, 40);

    if (
      !itemName ||
      !size ||
      !(qty > 0 && qty <= 50) ||
      !(price > 0 && price <= 1000000)
    ) {
      throw new Error('يوجد منتج ببيانات غير صحيحة في السلة');
    }

    return {
      name: itemName,
      size: size,
      qty: qty,
      price: price,
      lineTotal: qty * price
    };
  });

  var total = safeItems.reduce(function (sum, it) {
    return sum + it.lineTotal;
  }, 0);

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);

  var order;

  try {
    var now = new Date();

    // The website can send its own ID so it can display it immediately.
    // If no valid ID is supplied, the server generates one.
    var requestedId = cleanText_(req.orderId, 60);
    var id;

    if (requestedId) {
      if (!/^AML-\d{6}-\d{6}-[A-Fa-f0-9]{8}$/.test(requestedId)) {
        throw new Error('رقم الطلب غير صالح');
      }

      if (orderIdExists_(requestedId)) {
        throw new Error('رقم الطلب مستخدم بالفعل، حاول مرة أخرى');
      }

      id = requestedId;
    } else {
      id = generateOrderId_(now);
    }

    order = {
      id: id,
      createdAt: now,
      updatedAt: now,
      name: name,
      phone1: phone1,
      phone2: phone2,
      governorate: governorate,
      address: address,
      color: color,
      items: safeItems,
      total: total,
      status: 'New'
    };

    saveOrderToSheet_(order);

  } finally {
    lock.releaseLock();
  }

  // The order is already saved.
  // Notification failures must not make the customer submit twice.
  var telegramSent = false;
  var emailSent = false;
  var notificationErrors = [];

  try {
    telegramSent = sendTelegramOrder_(order);
  } catch (tgErr) {
    notificationErrors.push('Telegram: ' + tgErr.message);
  }

  try {
    emailSent = sendEmailOrder_(order);
  } catch (mailErr) {
    notificationErrors.push('Email: ' + mailErr.message);
  }

  return {
    ok: true,
    orderId: order.id,
    saved: true,
    telegramSent: telegramSent,
    emailSent: emailSent,
    notificationErrors: notificationErrors
  };
}


/* =========================
   ORDER ID
========================= */

function generateOrderId_(date) {
  var time = Utilities.formatDate(
    date,
    Session.getScriptTimeZone(),
    'yyMMdd-HHmmss'
  );

  var random = Utilities.getUuid()
    .replace(/-/g, '')
    .substring(0, 8)
    .toUpperCase();

  return 'AML-' + time + '-' + random;
}


function orderIdExists_(orderId) {
  var sheet = getOrdersSheet_();

  if (sheet.getLastRow() < 2) return false;

  var found = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(orderId)
    .matchEntireCell(true)
    .findNext();

  return !!found;
}


/* =========================
   ORDERS SHEET
========================= */

function getOrdersSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('ORDERS_SPREADSHEET_ID');
  var ss;

  if (id) {
    try {
      ss = SpreadsheetApp.openById(id);
    } catch (e) {
      props.deleteProperty('ORDERS_SPREADSHEET_ID');
    }
  }

  if (!ss) {
    ss = SpreadsheetApp.create(ORDERS_SHEET_NAME);
    props.setProperty('ORDERS_SPREADSHEET_ID', ss.getId());
  }

  var sheet = ss.getSheetByName('Orders') || ss.getSheets()[0];

  if (sheet.getName() !== 'Orders') {
    sheet.setName('Orders');
  }

  ensureOrdersHeaders_(sheet);

  return sheet;
}


function ensureOrdersHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, ORDER_HEADERS.length)
      .setValues([ORDER_HEADERS]);

    sheet.setFrozenRows(1);
    return;
  }

  var currentColumns = Math.max(sheet.getLastColumn(), ORDER_HEADERS.length);
  var existing = sheet.getRange(1, 1, 1, currentColumns).getValues()[0];

  ORDER_HEADERS.forEach(function (header) {
    if (existing.indexOf(header) === -1) {
      var nextColumn = sheet.getLastColumn() + 1;
      sheet.getRange(1, nextColumn).setValue(header);
      existing.push(header);
    }
  });

  sheet.setFrozenRows(1);
}


function saveOrderToSheet_(order) {
  var sheet = getOrdersSheet_();

  sheet.appendRow([
    order.id,
    order.createdAt,
    order.name,
    order.phone1,
    order.phone2,
    order.governorate,
    order.address,
    order.color,
    JSON.stringify(order.items),
    order.total,
    order.status,
    order.updatedAt
  ]);
}


/* =========================
   PUBLIC ORDER TRACKING
========================= */

function trackOrder_(orderId) {
  var id = cleanText_(orderId, 60).toUpperCase();

  if (!id || !/^AML-\d{6}-\d{6}-[A-F0-9]{8}$/.test(id)) {
    return {
      ok: false,
      error: 'من فضلك أدخل رقم طلب صحيح'
    };
  }

  var sheet = getOrdersSheet_();
  var lastRow = sheet.getLastRow();

  if (lastRow < 2) {
    return {
      ok: false,
      error: 'لم يتم العثور على الطلب'
    };
  }

  var found = sheet
    .getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(id)
    .matchEntireCell(true)
    .findNext();

  if (!found) {
    return {
      ok: false,
      error: 'رقم الطلب غير موجود، تأكد من كتابته بشكل صحيح'
    };
  }

  var row = found.getRow();
  var values = sheet.getRange(row, 1, 1, sheet.getLastColumn()).getValues()[0];

  var createdAt = values[1];
  var status = String(values[10] || 'New');
  var updatedAt = values[11] || createdAt;

  // Only public, non-sensitive information is returned.
  return {
    ok: true,
    order: {
      orderId: String(values[0]),
      createdAt: formatDate_(createdAt),
      status: status,
      statusLabel: ORDER_STATUSES[status] || 'حالة غير معروفة',
      updatedAt: formatDate_(updatedAt)
    }
  };
}


function formatDate_(value) {
  if (!value) return '';

  var date = value instanceof Date ? value : new Date(value);

  if (isNaN(date.getTime())) return '';

  return Utilities.formatDate(
    date,
    Session.getScriptTimeZone(),
    'yyyy-MM-dd HH:mm'
  );
}


/* =========================
   ADMIN: LIST ORDERS
========================= */

function getAllOrders_() {
  var sheet = getOrdersSheet_();
  var lastRow = sheet.getLastRow();

  if (lastRow < 2) return [];

  var values = sheet
    .getRange(2, 1, lastRow - 1, sheet.getLastColumn())
    .getValues();

  return values.map(function (row) {
    var status = String(row[10] || 'New');

    return {
      orderId: String(row[0]),
      createdAt: formatDate_(row[1]),
      name: String(row[2] || ''),
      phone1: String(row[3] || ''),
      phone2: String(row[4] || ''),
      governorate: String(row[5] || ''),
      address: String(row[6] || ''),
      color: String(row[7] || ''),
      items: parseItems_(row[8]),
      total: Number(row[9] || 0),
      status: status,
      statusLabel: ORDER_STATUSES[status] || 'حالة غير معروفة',
      updatedAt: formatDate_(row[11] || row[1])
    };
  }).reverse();
}


function parseItems_(value) {
  try {
    return JSON.parse(value || '[]');
  } catch (e) {
    return [];
  }
}


/* =========================
   ADMIN: UPDATE ORDER STATUS
========================= */

function updateOrderStatus_(orderId, newStatus) {
  var id = cleanText_(orderId, 60).toUpperCase();
  var status = String(newStatus || '');

  if (!id) {
    throw new Error('رقم الطلب مطلوب');
  }

  if (!Object.prototype.hasOwnProperty.call(ORDER_STATUSES, status)) {
    throw new Error('حالة الطلب غير صحيحة');
  }

  var sheet = getOrdersSheet_();
  var lastRow = sheet.getLastRow();

  if (lastRow < 2) {
    throw new Error('لا توجد طلبات');
  }

  var found = sheet
    .getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(id)
    .matchEntireCell(true)
    .findNext();

  if (!found) {
    throw new Error('الطلب غير موجود');
  }

  var row = found.getRow();
  var now = new Date();

  sheet.getRange(row, 11).setValue(status);
  sheet.getRange(row, 12).setValue(now);

  return {
    ok: true,
    orderId: id,
    status: status,
    statusLabel: ORDER_STATUSES[status],
    updatedAt: formatDate_(now)
  };
}


/* =========================
   TELEGRAM NOTIFICATION
========================= */

function sendTelegramOrder_(order) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TELEGRAM_BOT_TOKEN');
  var chatId = props.getProperty('TELEGRAM_CHAT_ID');

  if (!token || !chatId) {
    throw new Error('بيانات تيليجرام غير موجودة في Script Properties');
  }

  var lines = order.items.map(function (it) {
    return '• ' + it.name +
      ' | المقاس: ' + it.size +
      ' | ' + it.qty + ' × ' + it.price +
      ' = ' + it.lineTotal + ' جنيه';
  }).join('\n');

  var message =
    '🛍️ طلب جديد - AML Modest Clothes\n' +
    'رقم الطلب: ' + order.id + '\n\n' +
    'الاسم: ' + order.name + '\n' +
    'الموبايل: ' + order.phone1 +
    (order.phone2 ? '\nموبايل إضافي: ' + order.phone2 : '') + '\n' +
    'المحافظة: ' + order.governorate + '\n' +
    'العنوان: ' + order.address + '\n' +
    'اللون: ' + order.color + '\n\n' +
    'المنتجات:\n' + lines + '\n\n' +
    'الإجمالي: ' + order.total + ' جنيه';

  var response = UrlFetchApp.fetch(
    'https://api.telegram.org/bot' + token + '/sendMessage',
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: chatId,
        text: message
      }),
      muteHttpExceptions: true
    }
  );

  var result = JSON.parse(response.getContentText() || '{}');

  if (!result.ok) {
    throw new Error(result.description || 'تعذر إرسال رسالة تيليجرام');
  }

  return true;
}


/* =========================
   EMAIL NOTIFICATION
========================= */

function sendEmailOrder_(order) {
  var email = PropertiesService
    .getScriptProperties()
    .getProperty('ORDER_NOTIFICATION_EMAIL');

  if (!email) {
    throw new Error('بريد الإشعارات غير مضبوط');
  }

  var lines = order.items.map(function (it) {
    return it.name +
      ' | المقاس: ' + it.size +
      ' | الكمية: ' + it.qty +
      ' | الإجمالي: ' + it.lineTotal + ' جنيه';
  }).join('\n');

  var body =
    'طلب جديد من AML Modest Clothes\n\n' +
    'رقم الطلب: ' + order.id +
    '\nالاسم: ' + order.name +
    '\nالموبايل: ' + order.phone1 +
    (order.phone2 ? '\nموبايل إضافي: ' + order.phone2 : '') +
    '\nالمحافظة: ' + order.governorate +
    '\nالعنوان: ' + order.address +
    '\nاللون: ' + order.color +
    '\n\nالمنتجات:\n' + lines +
    '\n\nالإجمالي: ' + order.total + ' جنيه';

  MailApp.sendEmail(
    email,
    'طلب جديد ' + order.id + ' - AML Modest Clothes',
    body
  );

  return true;
}


/* =========================
   TEXT HELPERS
========================= */

function cleanText_(value, max) {
  return String(value == null ? '' : value)
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);
}


/* =========================
   AUTHORIZE SERVICES
========================= */

function authorizeOrderServices() {
  getOrdersSheet_();

  var props = PropertiesService.getScriptProperties();

  if (
    !props.getProperty('TELEGRAM_BOT_TOKEN') ||
    !props.getProperty('TELEGRAM_CHAT_ID')
  ) {
    throw new Error('أضف TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID في Script Properties');
  }

  if (!props.getProperty('ORDER_NOTIFICATION_EMAIL')) {
    throw new Error('أضف ORDER_NOTIFICATION_EMAIL في Script Properties');
  }

  Logger.log(
    'Orders sheet ready: ' +
    props.getProperty('ORDERS_SPREADSHEET_ID')
  );
}


/* =========================
   PRODUCT MANAGEMENT
========================= */

function saveProduct_(input) {
  var name = String(input.name || '')
    .replace(/[<>"'`\\]/g, '')
    .trim();

  var price = Number(input.price);
  var season = input.season === 'summer' ? 'summer' : 'winter';
  var images = input.images || [];

  if (!name) throw new Error('اكتب إسم الموديل');
  if (!(price > 0)) throw new Error('اكتب سعر صحيح');
  if (!images.length) throw new Error('لازم صورة واحدة على الأقل');

  var folder = getFolder_();
  var focus = {};

  function keep(id, f) {
    if (f && f.length === 3) {
      focus[id] = [
        clamp_(f[0], 0, 100, 50),
        clamp_(f[1], 0, 100, 50),
        clamp_(f[2], 1, 3, 1)
      ];
    }

    return id;
  }

  var ids = images.map(function (img, i) {
    if (img.id) {
      return keep(
        String(img.id).replace(/[^\w-]/g, ''),
        img.focus
      );
    }

    var blob = Utilities.newBlob(
      Utilities.base64Decode(img.data),
      'image/jpeg',
      name + '-' + Date.now() + '-' + (i + 1) + '.jpg'
    );

    var file = folder.createFile(blob);

    file.setSharing(
      DriveApp.Access.ANYONE_WITH_LINK,
      DriveApp.Permission.VIEW
    );

    return keep(file.getId(), img.focus);
  });

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    var list = readProducts_();

    var product = {
      id: input.id
        ? String(input.id).replace(/[^\w-]/g, '')
        : 'p' + Date.now(),
      name: name,
      price: price,
      season: season,
      images: ids,
      focus: focus
    };

    var index = -1;

    list.forEach(function (p, i) {
      if (p.id === product.id) index = i;
    });

    if (index >= 0) {
      list[index] = product;
    } else {
      list.push(product);
    }

    getDataFile_().setContent(JSON.stringify(list));

    return product;

  } finally {
    lock.releaseLock();
  }
}


function clamp_(value, min, max, fallback) {
  var n = Number(value);

  return isNaN(n)
    ? fallback
    : Math.min(max, Math.max(min, n));
}


/* =========================
   EXISTING PRODUCT ORDER
========================= */

function saveOrder_(input) {
  var order = {};

  ['winter', 'summer'].forEach(function (season) {
    order[season] = ((input && input[season]) || []).map(function (id) {
      return String(id).replace(/[^\w-]/g, '');
    });
  });

  PropertiesService
    .getScriptProperties()
    .setProperty('ORDER', JSON.stringify(order));

  return order;
}


function readOrder_() {
  return JSON.parse(
    PropertiesService.getScriptProperties().getProperty('ORDER') || '{}'
  );
}


/* =========================
   GOOGLE DRIVE
========================= */

function getFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('FOLDER_ID');

  if (id) {
    return DriveApp.getFolderById(id);
  }

  var folder = DriveApp.createFolder(FOLDER_NAME);

  props.setProperty('FOLDER_ID', folder.getId());

  return folder;
}


function getDataFile_() {
  var folder = getFolder_();
  var files = folder.getFilesByName(DATA_FILE);

  return files.hasNext()
    ? files.next()
    : folder.createFile(DATA_FILE, '[]', 'application/json');
}


function readProducts_() {
  return JSON.parse(
    getDataFile_().getBlob().getDataAsString() || '[]'
  );
}


/* =========================
   JSON RESPONSE
========================= */

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}


/* =========================
   TELEGRAM TEST
========================= */

function testTelegram() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TELEGRAM_BOT_TOKEN');
  var chatId = props.getProperty('TELEGRAM_CHAT_ID');

  if (!token || !chatId) {
    throw new Error('بيانات تيليجرام غير موجودة');
  }

  var response = UrlFetchApp.fetch(
    'https://api.telegram.org/bot' + token + '/sendMessage',
    {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: chatId,
        text: '✅ اختبار نظام إشعارات AML Modest Clothes\nتيليجرام جاهز لاستقبال الأوردرات.'
      })
    }
  );

  var result = JSON.parse(response.getContentText());

  if (!result.ok) {
    throw new Error(result.description);
  }

  Logger.log('Telegram test successful');
}
