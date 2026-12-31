/**
 * Цены, остатки и поиск Ozon и Wildberries в ячейках Google Таблицы.
 *
 *   =OZON(A2:A100; "название, цена по карте, остаток")      один запрос на 12 товаров
 *   =WB(A2:A100; "название, цена, цена с кошельком, остаток")
 *   =WB_SEARCH("кружка"; 10; "артикул, название, цена")
 *
 * Ключ сохраняется один раз: меню «Ozon и WB» появляется после перезагрузки таблицы.
 * Ответы сохраняются на 6 часов, поэтому пересчёт не тратит кредиты повторно.
 *
 * Данные даёт API MPData, https://mpdata.dev/?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=ozon-wildberries-google-sheets
 * MIT License. Copyright (c) 2026 MPData, Copyright (c) 2026 Apiguru
 * Основа: https://github.com/apiguru-app/apiguru-google-sheets
 *
 * @OnlyCurrentDoc
 */

var MPDATA_BASE = 'https://api.mpdata.dev';
var MPDATA_KEY_URL = 'https://app.mpdata.dev/keys?new=1&utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=ozon-wildberries-google-sheets';
var MPDATA_BILLING_URL = 'https://app.mpdata.dev/billing?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=ozon-wildberries-google-sheets';
var MPDATA_CACHE_SECONDS = 6 * 60 * 60;
var MPDATA_CACHE_MAX_BYTES = 100 * 1024;
var MPDATA_KEY_PROPERTY = 'MPDATA_API_KEY';
var MPDATA_GENERATION_PROPERTY = 'MPDATA_CACHE_GENERATION';
var MPDATA_BATCH = { prices: 12, cards: 5 };
var MPDATA_SEARCH_MAX = 100;
var MPDATA_SEARCH_CALLS = 3;

// Google обрывает формулу через 30 секунд, а запрос может ждать своей очереди до 12.
var MPDATA_STARTED = Date.now();
var MPDATA_LAST_START_MS = 15000;

var MPDATA_SHOPS = { ozon: 'Ozon', wb: 'Wildberries' };
var MPDATA_FORMULAS = { ozon: 'OZON', wb: 'WB' };
var MPDATA_BOTH = ['ozon', 'wb'];

/**
 * prices: где поле приходит вместе с ценами, иначе нужна карточка. search: где оно есть в поиске.
 * from: имя поля в API, если оно другое. lost: что написать, если значение неизвестно.
 */
var MPDATA_FIELDS = [
  { en: 'id', ru: ['артикул'], prices: MPDATA_BOTH, search: MPDATA_BOTH, read: mpdataId_ },
  { en: 'title', ru: ['название'], prices: MPDATA_BOTH, search: MPDATA_BOTH },
  { en: 'price', ru: ['цена'], prices: MPDATA_BOTH, search: ['wb'], read: mpdataPrice_ },
  { en: 'special_price', ru: ['цена по карте', 'цена с кошельком'], prices: MPDATA_BOTH, search: MPDATA_BOTH,
    read: mpdataPrice_ },
  { en: 'special_price_for', ru: ['условие цены'], prices: MPDATA_BOTH, search: ['wb'], read: mpdataWord_ },
  { en: 'old_price', ru: ['старая цена'], prices: MPDATA_BOTH, search: MPDATA_BOTH },
  { en: 'price_is_from', ru: ['цена от'], prices: MPDATA_BOTH, search: MPDATA_BOTH },
  { en: 'stock', ru: ['остаток'], prices: MPDATA_BOTH, search: MPDATA_BOTH },
  { en: 'stock_precision', ru: ['точность остатка'], prices: MPDATA_BOTH, search: MPDATA_BOTH, read: mpdataWord_ },
  { en: 'availability', ru: ['наличие'], prices: MPDATA_BOTH, search: MPDATA_BOTH, read: mpdataAvailability_ },
  { en: 'in_stock', ru: ['в наличии'], from: 'availability', prices: MPDATA_BOTH, search: MPDATA_BOTH,
    read: function (value) { return value === 'in_stock'; } },
  { en: 'rating', ru: ['рейтинг'], prices: ['wb'], search: MPDATA_BOTH },
  { en: 'review_count', ru: ['отзывы'], prices: ['wb'], search: MPDATA_BOTH },
  { en: 'brand', ru: ['бренд'], prices: ['wb'], search: MPDATA_BOTH, read: mpdataName_ },
  { en: 'seller', ru: ['продавец'], prices: ['wb'], search: ['wb'], read: mpdataName_ },
  { en: 'category', ru: ['категория'], prices: [], search: [], read: mpdataName_ },
  { en: 'characteristics', ru: ['характеристики'], prices: [], search: [], read: mpdataCharacteristics_ },
  { en: 'image', ru: ['фото'], from: 'image_urls', prices: MPDATA_BOTH, search: MPDATA_BOTH,
    read: function (value) { return value[0]; } },
  { en: 'url', ru: ['ссылка'], prices: MPDATA_BOTH, search: MPDATA_BOTH },
  { en: 'position', ru: ['место'], searchOnly: true, search: MPDATA_BOTH,
    lost: 'место неизвестно: список изменился, пока его читали. Поменяйте в формуле «обновить», например на 2' },
  { en: 'sponsored', ru: ['реклама'], searchOnly: true, search: ['wb'] },
  { en: 'matches_query', ru: ['по запросу'], searchOnly: true, search: MPDATA_BOTH }
];

var MPDATA_WORDS = {
  partner_banks: 'карта Ozon Банка или банка-партнёра',
  wb_wallet: 'WB Кошелёк',
  exact: 'точно',
  at_least: 'не меньше',
  approximate: 'примерно',
  in_stock: 'в наличии',
  sold_out: 'нет в наличии',
  not_delivered: 'не доставляют в Москву',
  not_for_sale: 'снят с продажи',
  unavailable: 'нельзя купить'
};

var MPDATA_UNKNOWN = {
  not_loaded: 'не прочитано',
  not_shown: 'площадка не показывает',
  failed: 'не прочиталось, повторите через минуту'
};

// Google пересчитывает формулу, только когда меняется её текст или ячейка, от которой она зависит.
var MPDATA_REPEAT_RANGE = 'Через минуту поменяйте в формуле конец диапазона, например A2:A100 на A2:A101.';

// ── Меню ────────────────────────────────────────────────────────────────────

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Ozon и WB')
    .addItem('Вставить ключ', 'mpdataSetKey')
    .addItem('Проверить ключ', 'mpdataTestKey')
    .addItem('Очистить сохранённые данные', 'mpdataClearCache')
    .addItem('Справка', 'mpdataHelp')
    .addToUi();
}

function mpdataSetKey() {
  var ui = SpreadsheetApp.getUi();
  var answer = ui.prompt('Ключ MPData',
    'Данные даёт MPData. Есть бесплатный тариф, без карты.\n' +
    'Создайте его на ' + MPDATA_KEY_URL + ' и вставьте сюда. Пустое поле удалит сохранённый ключ.\n\n' +
    'Ключ вставляет владелец таблицы: формулы берут только его ключ.',
    ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;

  var key = String(answer.getResponseText() || '').trim();
  if (!key) {
    PropertiesService.getUserProperties().deleteProperty(MPDATA_KEY_PROPERTY);
    ui.alert('Ключ удалён.');
    return;
  }

  var check = mpdataCheckKey_(key);
  if (!check.accepted) {
    ui.alert('Ключ не сохранён. ' + check.text);
    return;
  }
  PropertiesService.getUserProperties().setProperty(MPDATA_KEY_PROPERTY, key);
  ui.alert('Ключ сохранён и ' + check.text + '\n\nЕсли в таблице уже есть ошибка, поменяйте в её формуле ' +
    'A2:A100 на A2:A101 или «обновить» на 2.');
}

function mpdataTestKey() {
  var ui = SpreadsheetApp.getUi();
  var key = PropertiesService.getUserProperties().getProperty(MPDATA_KEY_PROPERTY);
  if (!key) {
    ui.alert(mpdataNoKeyText_());
    return;
  }
  var check = mpdataCheckKey_(key);
  ui.alert((check.accepted ? 'Ваш ключ ' : '') + check.text + '\n\nФормулы берут ключ владельца таблицы.');
}

function mpdataClearCache() {
  var props = PropertiesService.getScriptProperties();
  var generation = Number(props.getProperty(MPDATA_GENERATION_PROPERTY) || 0) + 1;
  props.setProperty(MPDATA_GENERATION_PROPERTY, String(generation));
  SpreadsheetApp.getUi().alert('Сохранённые данные удалены. Чтобы прочитать свежие, поменяйте в формуле «обновить», ' +
    'например =OZON(A2:A100; "цена"; 2).\n\nЗа весь список кредиты спишутся заново.');
}

function mpdataHelp() {
  SpreadsheetApp.getUi().alert(
    'OZON(артикулы; поля; обновить) и WB(артикулы; поля; обновить)\n' +
    '  артикулы: артикул, ссылка на товар или диапазон A2:A100\n' +
    '  поля Ozon: ' + mpdataFieldNames_('ozon', false) + '\n' +
    '  поля Wildberries: ' + mpdataFieldNames_('wb', false) + '\n\n' +
    'OZON_SEARCH(запрос; сколько; поля; обновить) и WB_SEARCH(запрос; сколько; поля; обновить)\n' +
    '  сколько: от 1 до ' + MPDATA_SEARCH_MAX + '\n' +
    '  поля Ozon: ' + mpdataFieldNames_('ozon', true) + '\n' +
    '  поля Wildberries: ' + mpdataFieldNames_('wb', true) + '\n\n' +
    'Много товаров? Дайте одной формуле весь столбец: она читает цены по ' + MPDATA_BATCH.prices +
    ' товаров за запрос, карточки по ' + MPDATA_BATCH.cards + '.');
}

/**
 * Неверный артикул ничего не стоит, а ключ сервис проверяет раньше артикула.
 * Возвращает {accepted, text}. Текст о принятом ключе продолжает фразу «Ключ …».
 */
function mpdataCheckKey_(key) {
  var answer = mpdataFetch_('/v1/wb/prices?product_ids=key-check', key);
  if (answer.status === 401) {
    return { accepted: false, text: 'MPData не принял этот ключ. Скопируйте его целиком или создайте новый: ' +
      MPDATA_KEY_URL };
  }
  if (answer.status === 402) {
    return { accepted: true, text: 'работает, но кредиты закончились: ' + MPDATA_BILLING_URL };
  }
  if (answer.status !== 200 && answer.status !== 429) {
    return { accepted: false, text: 'Проверить ключ не удалось: сервис ответил ошибкой ' + answer.status +
      '. Попробуйте через минуту.' };
  }
  var left = (answer.body.meta || {}).credits_remaining;
  return { accepted: true, text: 'работает.' + (typeof left === 'number' ? ' Осталось кредитов: ' + left + '.' : '') +
    '\nПопробуйте в любой пустой ячейке: =WB(152540730; "цена")' };
}

// ── Формулы ─────────────────────────────────────────────────────────────────

/**
 * Данные товара Ozon или целого столбца товаров.
 *
 * @param {string|number|Array<Array<string|number>>} артикулы Артикул, ссылка на товар или диапазон с ними.
 * @param {string} поля Одно поле или несколько через запятую. Без них придёт цена.
 * @param {*} обновить Необязательно. Измените значение, чтобы прочитать заново раньше, чем через 6 часов.
 * @return Значение или строка на каждый товар.
 * @customfunction
 */
function OZON(артикулы, поля, обновить) {
  return mpdataProducts_('ozon', артикулы, поля, обновить);
}

/**
 * Данные товара Wildberries или целого столбца товаров.
 *
 * @param {string|number|Array<Array<string|number>>} артикулы Артикул, ссылка на товар или диапазон с ними.
 * @param {string} поля Одно поле или несколько через запятую. Без них придёт цена.
 * @param {*} обновить Необязательно. Измените значение, чтобы прочитать заново раньше, чем через 6 часов.
 * @return Значение или строка на каждый товар.
 * @customfunction
 */
function WB(артикулы, поля, обновить) {
  return mpdataProducts_('wb', артикулы, поля, обновить);
}

/**
 * Поиск Ozon: строка на товар, в том порядке, в котором их показывает площадка.
 *
 * @param {string} запрос Что искать.
 * @param {number} сколько Сколько строк, от 1 до 100. Без числа придёт 10.
 * @param {string} поля Поля через запятую. Без них придут артикул, название и цена по карте.
 * @param {*} обновить Необязательно. Измените значение, чтобы прочитать заново раньше, чем через 6 часов.
 * @return Строка на каждый товар.
 * @customfunction
 */
function OZON_SEARCH(запрос, сколько, поля, обновить) {
  return mpdataSearch_('ozon', запрос, сколько, поля, 'артикул, название, цена по карте', обновить);
}

/**
 * Поиск Wildberries: строка на товар, в том порядке, в котором их показывает площадка, вместе с рекламой.
 *
 * @param {string} запрос Что искать.
 * @param {number} сколько Сколько строк, от 1 до 100. Без числа придёт 10.
 * @param {string} поля Поля через запятую. Без них придут артикул, название и цена.
 * @param {*} обновить Необязательно. Измените значение, чтобы прочитать заново раньше, чем через 6 часов.
 * @return Строка на каждый товар.
 * @customfunction
 */
function WB_SEARCH(запрос, сколько, поля, обновить) {
  return mpdataSearch_('wb', запрос, сколько, поля, 'артикул, название, цена', обновить);
}

function mpdataProducts_(shop, input, rawFields, refresh) {
  var fields = mpdataFields_(shop, rawFields, 'цена', false);
  var isRange = Array.isArray(input);
  if (isRange && input.some(function (row) { return Array.isArray(row) && row.length > 1; })) {
    throw new Error('Нужен один столбец с артикулами, например A2:A100.');
  }
  var cells = isRange ? input.map(function (row) { return Array.isArray(row) ? row[0] : row; }) : [input];
  var wanted = cells.map(function (cell) { return mpdataResolve_(shop, cell); });

  var inPrices = fields.every(function (f) { return !f || f.prices.indexOf(shop) >= 0; });
  var ids = wanted.filter(function (w) { return w && w.id; }).map(function (w) { return w.id; });
  var advice = isRange ? MPDATA_REPEAT_RANGE : mpdataRepeatOne_(MPDATA_FORMULAS[shop] + '(артикул; поля', refresh);
  var records = ids.length ? mpdataRecords_(shop, ids, fields, inPrices ? 'prices' : 'cards', refresh, advice) : {};

  if (!isRange) {
    var only = wanted[0];
    if (!only) throw new Error('Укажите артикул или ссылку на товар.');
    if (only.error) throw new Error(only.error);
    var found = records[only.id];
    if (found.error && !found.notFound) throw new Error(found.error);
    return fields.length === 1 ? mpdataRow_(found, fields)[0] : [mpdataRow_(found, fields)];
  }
  return wanted.map(function (w) {
    if (!w) return fields.map(function () { return ''; });
    return mpdataRow_(w.error ? w : records[w.id], fields);
  });
}

function mpdataSearch_(shop, rawQuery, count, rawFields, fallback, refresh) {
  var fields = mpdataFields_(shop, rawFields, fallback, true);
  var query = String(rawQuery || '').trim();
  if (!query) throw new Error('Напишите, что искать.');
  var n = Math.max(1, Math.min(MPDATA_SEARCH_MAX, Math.floor(Number(count)) || 10));

  var cache = CacheService.getScriptCache();
  var cacheKey = mpdataCacheKey_(mpdataCachePrefix_(shop), 'search', query.toLowerCase(), refresh);
  var advice = mpdataRepeatOne_(MPDATA_FORMULAS[shop] + '_SEARCH(запрос; сколько; поля', refresh);
  function isEnough(listing) { return listing.complete || listing.rows.length >= n; }

  var found = JSON.parse(cache.get(cacheKey) || 'null');
  if (!found || !isEnough(found)) {
    try {
      found = mpdataReadListing_(shop, query, n);
    } catch (e) {
      throw new Error(mpdataAdvise_(e, advice));
    }
    if (isEnough(found)) {
      var fresh = {};
      fresh[cacheKey] = found;
      mpdataPutAll_(cache, fresh);
    }
  }

  var rows = found.rows.slice(0, n).map(function (row) { return mpdataRow_(row, fields); });
  if (!isEnough(found)) {
    rows.push(fields.map(function (f, i) {
      return i ? '' : 'Список неполный: ' + found.rows.length + ' из ' + n + '. ' + advice;
    }));
  }
  return rows.length ? rows : 'Ничего не нашлось';
}

// ── Поля ────────────────────────────────────────────────────────────────────

function mpdataPlain_(name) {
  return String(name).trim().toLowerCase().replace(/ё/g, 'е').replace(/[\s_]+/g, ' ');
}

/** Поля формулы, null для пустого заголовка. Проверяются до запроса: за опечатку кредиты не списываются. */
function mpdataFields_(shop, raw, fallback, isSearch) {
  var names = Array.isArray(raw) ? [].concat.apply([], raw).map(String)
    : String(raw || '').split(/[,;]/).filter(function (name) { return name.trim(); });
  if (!names.some(function (name) { return name.trim(); })) names = fallback.split(',');

  return names.map(function (name) {
    if (!name.trim()) return null;
    var plain = mpdataPlain_(name);
    var field = MPDATA_FIELDS.filter(function (f) {
      return [f.en].concat(f.ru).some(function (known) { return mpdataPlain_(known) === plain; });
    })[0];
    if (field && mpdataHasField_(shop, field, isSearch)) return field;

    var where = isSearch ? 'В поиске ' + MPDATA_SHOPS[shop] : 'У товара ' + MPDATA_SHOPS[shop];
    var hint = field && isSearch && !field.searchOnly
      ? ' Его даёт формула =' + MPDATA_FORMULAS[shop] + '(артикул; "' + name.trim() + '").' : '';
    throw new Error(where + ' нет поля «' + name.trim() + '».' + hint + ' Есть: ' +
      mpdataFieldNames_(shop, isSearch) + '.');
  });
}

function mpdataHasField_(shop, field, isSearch) {
  return isSearch ? field.search.indexOf(shop) >= 0 : !field.searchOnly;
}

function mpdataFieldNames_(shop, isSearch) {
  return MPDATA_FIELDS.filter(function (f) { return mpdataHasField_(shop, f, isSearch); })
    .map(function (f) { return f.ru[shop === 'wb' && f.ru.length > 1 ? 1 : 0]; }).join(', ');
}

function mpdataRow_(record, fields) {
  return fields.map(function (f) { return f ? record.error || record[f.en] : ''; });
}

/** Товар из ответа -> значения всех полей. common: чего нет ни у одного товара ответа. */
function mpdataCompact_(product, common) {
  var unknown = product.unknown || {};
  var record = {};
  MPDATA_FIELDS.forEach(function (f) {
    var name = f.from || f.en;
    var value = product[name];
    var why = unknown[name] || (common || {})[name];
    if (value === undefined && why) {
      record[f.en] = f.lost || MPDATA_UNKNOWN[why] || MPDATA_UNKNOWN.failed;
      if (why !== 'not_shown') (record.unread = record.unread || []).push(f.en);
      return;
    }
    if (value !== undefined && f.read) value = f.read(value, product);
    record[f.en] = value === undefined || value === null ? '' : value;
  });
  return record;
}

/** Прочитано ли всё, что просит формула. Только такая запись годится из запаса и попадает в него. */
function mpdataIsRead_(record, fields) {
  return !fields.some(function (f) { return f && (record.unread || []).indexOf(f.en) >= 0; });
}

/** Числом, чтобы MATCH и VLOOKUP находили артикул из соседней ячейки. */
function mpdataId_(id) {
  var number = Number(id);
  return Number.isSafeInteger(number) ? number : id;
}

function mpdataPrice_(price, product) {
  return price === null && product.availability !== 'in_stock' ? mpdataAvailability_(product.availability) : price;
}

function mpdataWord_(code) {
  return MPDATA_WORDS[code] || code;
}

function mpdataAvailability_(code) {
  return MPDATA_WORDS[code] || MPDATA_WORDS.unavailable;
}

function mpdataName_(named) {
  return named && named.name;
}

function mpdataCharacteristics_(all) {
  return Object.keys(all).map(function (name) { return name + ': ' + all[name]; }).join(' | ');
}

// ── Чтение ──────────────────────────────────────────────────────────────────

/** Ячейка -> {id}, {error} или null, если она пустая. */
function mpdataResolve_(shop, cell) {
  if (cell === undefined || cell === null || String(cell).trim() === '') return null;
  var text = String(cell).trim();
  var link = shop === 'ozon'
    ? /ozon\.[a-z]+\/(?:[^?#]*\/)?product\/(?:[^/?#]*-)?(\d{1,19})(?:[/?#]|$)/i
    : /(?:wildberries|wb)\.[a-z]+\/(?:[^?#]*\/)?catalog\/(\d{1,19})(?:[/?#]|$)/i;
  var id = /^\d{1,19}$/.test(text) ? text : (text.match(link) || [])[1];
  return id ? { id: id } : { error: 'не артикул и не ссылка на товар ' + MPDATA_SHOPS[shop] };
}

function mpdataCachePrefix_(shop) {
  var generation = PropertiesService.getScriptProperties().getProperty(MPDATA_GENERATION_PROPERTY) || '0';
  return 'mp2:' + generation + ':' + shop + ':';
}

function mpdataCacheKey_(prefix, kind, id, refresh) {
  var extra = refresh === undefined || refresh === null || refresh === '' ? '' : ':' + String(refresh);
  var key = prefix + kind + ':' + id + extra;
  if (key.length > 240 || /[^\x21-\x7e]/.test(key)) {
    key = prefix + kind + ':' + Utilities.base64EncodeWebSafe(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, id + extra, Utilities.Charset.UTF_8));
  }
  return key;
}

function mpdataPutAll_(cache, values) {
  var texts = {};
  Object.keys(values).forEach(function (key) {
    var text = JSON.stringify(values[key]);
    var bytes = encodeURIComponent(text).replace(/%../g, '.').length;
    if (bytes <= MPDATA_CACHE_MAX_BYTES) texts[key] = text;
  });
  cache.putAll(texts, MPDATA_CACHE_SECONDS);
}

/** Записи по артикулам: из сохранённых ответов или пачками, method: prices или cards. advice: как повторить чтение. */
function mpdataRecords_(shop, ids, fields, method, refresh, advice) {
  var cache = CacheService.getScriptCache();
  var prefix = mpdataCachePrefix_(shop);
  function keyOf(kind, id) { return mpdataCacheKey_(prefix, kind, id, refresh); }

  var unique = ids.filter(function (id, i) { return ids.indexOf(id) === i; });
  var kinds = method === 'prices' ? ['cards', 'prices'] : ['cards'];
  var hits = cache.getAll([].concat.apply([], kinds.map(function (kind) {
    return unique.map(function (id) { return keyOf(kind, id); });
  })));
  var out = {};
  var queue = unique.filter(function (id) {
    var hit = kinds.map(function (kind) { return JSON.parse(hits[keyOf(kind, id)] || 'null'); })
      .filter(function (record) { return record && mpdataIsRead_(record, fields); })[0];
    if (hit) out[id] = hit;
    return !hit;
  });

  var rest = 'не успели прочитать за раз. ' + advice;
  var again = [];
  var repeated = false;
  while (queue.length && mpdataHasTime_(0)) {
    var chunk = queue.splice(0, MPDATA_BATCH[method]);
    var body;
    try {
      body = mpdataReadBatch_(shop, method, chunk);
    } catch (e) {
      if (e.stop) {
        rest = mpdataAdvise_(e, advice);
        break;
      }
      chunk.forEach(function (id) { out[id] = { error: mpdataAdvise_(e, advice) }; });
      continue;
    }

    var fresh = {};
    (body.products || []).forEach(function (product) {
      var record = mpdataCompact_(product, body.unknown);
      out[product.id] = record;
      if (mpdataIsRead_(record, fields)) fresh[keyOf(method, product.id)] = record;
    });
    (body.errors || []).forEach(function (problem) {
      var record = mpdataIdProblem_(shop, problem.code);
      out[problem.id] = record;
      if (record.notFound) fresh[keyOf(method, problem.id)] = record;
    });
    mpdataPutAll_(cache, fresh);

    again = again.concat(body.not_read || []);
    var wait = body.retry_after_seconds || 0;
    if (!queue.length && again.length && !repeated && mpdataHasTime_(wait)) {
      Utilities.sleep(wait * 1000);
      queue = again;
      again = [];
      repeated = true;
    }
  }
  unique.forEach(function (id) { out[id] = out[id] || { error: rest }; });
  return out;
}

function mpdataReadBatch_(shop, method, ids) {
  var list = ids.join(',');
  try {
    return method === 'prices'
      ? mpdataGet_('/v1/' + shop + '/prices', { product_ids: list })
      : mpdataGet_('/v1/' + shop + '/products/' + list);
  } catch (e) {
    // Об одном товаре карточка сообщает ошибкой всего запроса, а о нескольких списком errors.
    if (ids.length === 1 && (e.code === 'not_found' || e.code === 'age_restricted')) {
      return { errors: [{ id: ids[0], code: e.code }] };
    }
    throw e;
  }
}

function mpdataIdProblem_(shop, code) {
  if (code === 'not_found') return { error: 'нет такого товара на ' + MPDATA_SHOPS[shop], notFound: true };
  if (code === 'age_restricted') {
    return { error: 'товар 18+, карточка закрыта. Попробуйте отдельную формулу с полями «цена по карте, остаток»' };
  }
  return { error: 'не прочитался, повторите позже' };
}

/**
 * Не меньше n строк поиска, если они есть. complete: дальше площадка ничего не показывает.
 * На Wildberries первая страница читается целиком: около 100 строк стоят столько же, сколько одна.
 */
function mpdataReadListing_(shop, query, n) {
  var rows = [];
  var seen = {};
  var params = { query: query };
  if (shop === 'ozon') params.limit = n;
  for (var call = 1; ; call++) {
    var body = mpdataGet_('/v1/' + shop + '/products', params);
    body.products.forEach(function (product) {
      if (seen[product.id]) return;
      seen[product.id] = true;
      rows.push(mpdataCompact_(product, body.unknown));
    });
    if (rows.length >= n || body.products_complete || !body.next_cursor || call === MPDATA_SEARCH_CALLS ||
        !mpdataHasTime_(0)) {
      return { rows: rows, complete: Boolean(body.products_complete) };
    }
    params.cursor = body.next_cursor;
    params.limit = n - rows.length;
  }
}

// ── Запрос ──────────────────────────────────────────────────────────────────

function mpdataHasTime_(waitSeconds) {
  return Date.now() - MPDATA_STARTED + waitSeconds * 1000 < MPDATA_LAST_START_MS;
}

function mpdataFetch_(pathAndQuery, key) {
  var response;
  try {
    response = UrlFetchApp.fetch(MPDATA_BASE + pathAndQuery, {
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' }, muteHttpExceptions: true
    });
  } catch (e) {
    throw mpdataError_('Google не смог обратиться к MPData (' + e.message + ').', { stop: true, temporary: true });
  }
  var body;
  try { body = JSON.parse(response.getContentText()); } catch (e) { body = null; }
  return { status: response.getResponseCode(), body: body || {} };
}

/** Ответ API. Если сервис просит подождать, ждёт и повторяет, пока у формулы есть время. */
function mpdataGet_(path, params) {
  var key = PropertiesService.getUserProperties().getProperty(MPDATA_KEY_PROPERTY);
  if (!key) throw mpdataError_(mpdataNoKeyText_(), { stop: true });
  var query = Object.keys(params || {}).map(function (name) {
    return encodeURIComponent(name) + '=' + encodeURIComponent(params[name]);
  }).join('&');

  for (;;) {
    var answer = mpdataFetch_(path + (query && '?' + query), key);
    if (answer.status === 200 && answer.body.products) return answer.body;
    var wait = answer.body.retry_after_seconds;
    if (!wait || !mpdataHasTime_(wait)) throw mpdataRefusal_(answer.status, answer.body);
    Utilities.sleep(wait * 1000);
  }
}

function mpdataNoKeyText_() {
  return 'Нужен бесплатный ключ. Данные даёт MPData. Есть бесплатный тариф, без карты.\n' +
    'Создайте ключ на ' + MPDATA_KEY_URL +
    '\nВладелец таблицы вставляет его через меню «Ozon и WB» → «Вставить ключ».';
}

function mpdataRefusal_(status, body) {
  if (status === 401) {
    return mpdataError_('MPData не принял ключ. Владельцу таблицы нужно вставить его заново: меню «Ozon и WB» → ' +
      '«Вставить ключ».', { stop: true });
  }
  if (status === 402) {
    var numbers = typeof body.credits_required === 'number' && typeof body.credits_remaining === 'number'
      ? ': запросу нужно ' + body.credits_required + ', осталось ' + body.credits_remaining : '';
    return mpdataError_('Не хватает кредитов' + numbers + '. Когда придут новые бесплатные, видно здесь: ' + MPDATA_BILLING_URL, { stop: true });
  }
  if (status === 429) {
    return mpdataError_('Слишком много запросов сразу.', { stop: true, temporary: true });
  }
  if (status >= 500 || status === 200) {
    return mpdataError_('Данные сейчас не пришли.', { temporary: true });
  }
  var code = body.code || 'HTTP ' + status;
  return mpdataError_('Запрос не выполнен. Проверьте артикул, поля и слова для поиска. Если не поможет, напишите на ' +
    'support@mpdata.dev и укажите код: ' + code + '.', { code: body.code });
}

/** stop: со следующими пачками будет то же самое. temporary: позже может получиться. */
function mpdataError_(text, about) {
  return Object.assign(new Error(text.trim()), about);
}

function mpdataAdvise_(error, advice) {
  return error.temporary ? error.message + ' ' + advice : error.message;
}

/** call: начало формулы до аргумента «обновить», например WB(артикул; поля. */
function mpdataRepeatOne_(call, refresh) {
  var next = (Number(refresh) || 1) + 1;
  return 'Через минуту поставьте в конце формулы ' + next + ': =' + call + '; ' + next + ').';
}
