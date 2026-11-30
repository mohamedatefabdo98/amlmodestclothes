/**
 * AML Modest Clothes - لوحة التحكم
 * الصور وبيانات الموديلات بتتخزن في Google Drive بتاعك.
 * الباسورد مش مكتوب هنا: ضيفيه في Project Settings > Script properties باسم ADMIN_PASSWORD
 */
var FOLDER_NAME = 'AML Products';
var DATA_FILE = 'aml-products.json';

function setup() {
  getFolder_();
  if (!PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD')) {
    throw new Error('ضيف ADMIN_PASSWORD في Script properties الأول');
  }
}

function doGet() {
  return json_({ ok: true, products: readProducts_(), order: readOrder_() });
}

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    checkPassword_(req.password);
    if (req.action === 'login') return json_({ ok: true });
    if (req.action === 'save') return json_({ ok: true, product: saveProduct_(req.product) });
    if (req.action === 'order') return json_({ ok: true, order: saveOrder_(req.order) });
    throw new Error('طلب غير معروف');
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function checkPassword_(password) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails') || 0);
  if (fails >= 10) throw new Error('محاولات كتير غلط، جرب بعد 10 دقايق');
  var real = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
  if (!real || password !== real) {
    cache.put('fails', String(fails + 1), 600);
    throw new Error('الباسورد غلط');
  }
  cache.remove('fails');
}

function saveProduct_(input) {
  var name = String(input.name || '').replace(/[<>"'`\\]/g, '').trim();
  var price = Number(input.price);
  var season = input.season === 'summer' ? 'summer' : 'winter';
  var images = input.images || [];
  if (!name) throw new Error('اكتب إسم الموديل');
  if (!(price > 0)) throw new Error('اكتب سعر صحيح');
  if (!images.length) throw new Error('لازم صورة واحدة على الأقل');

  var folder = getFolder_();
  // كل صورة يا إما id موجود بالفعل، يا إما صورة جديدة base64
  // focus = الجزء الظاهر من كل صورة [أفقي %, رأسي %, تكبير]
  var focus = {};
  function keep(id, f) {
    if (f && f.length === 3) {
      focus[id] = [clamp_(f[0], 0, 100, 50), clamp_(f[1], 0, 100, 50), clamp_(f[2], 1, 3, 1)];
    }
    return id;
  }
  var ids = images.map(function (img, i) {
    if (img.id) return keep(String(img.id).replace(/[^\w-]/g, ''), img.focus);
    var blob = Utilities.newBlob(Utilities.base64Decode(img.data), 'image/jpeg',
      name + '-' + Date.now() + '-' + (i + 1) + '.jpg');
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return keep(file.getId(), img.focus);
  });

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var list = readProducts_();
    var product = {
      id: input.id ? String(input.id).replace(/[^\w-]/g, '') : 'p' + Date.now(),
      name: name, price: price, season: season, images: ids, focus: focus
    };
    var index = -1;
    list.forEach(function (p, i) { if (p.id === product.id) index = i; });
    if (index >= 0) list[index] = product; else list.push(product);
    getDataFile_().setContent(JSON.stringify(list));
    return product;
  } finally {
    lock.releaseLock();
  }
}

function clamp_(value, min, max, fallback) {
  var n = Number(value);
  return isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
}

// ترتيب ظهور الموديلات في كل قسم
function saveOrder_(input) {
  var order = {};
  ['winter', 'summer'].forEach(function (season) {
    order[season] = ((input && input[season]) || []).map(function (id) {
      return String(id).replace(/[^\w-]/g, '');
    });
  });
  PropertiesService.getScriptProperties().setProperty('ORDER', JSON.stringify(order));
  return order;
}

function readOrder_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('ORDER') || '{}');
}

function getFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  var folder = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

function getDataFile_() {
  var folder = getFolder_();
  var files = folder.getFilesByName(DATA_FILE);
  return files.hasNext() ? files.next() : folder.createFile(DATA_FILE, '[]', 'application/json');
}

function readProducts_() {
  return JSON.parse(getDataFile_().getBlob().getDataAsString() || '[]');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
