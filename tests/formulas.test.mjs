/**
 * Формулы в Node: службы Google подменены, запросы настоящие.
 * Запуск вместе с учебным сервером: make ci
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../formulas.gs', import.meta.url), 'utf8');
const BASE = process.env.MPDATA_BASE_URL;
if (!BASE) throw new Error('Задайте MPDATA_BASE_URL: адрес учебного сервера');

function store(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getProperty: (name) => values.get(name) ?? null,
    setProperty: (name, value) => values.set(name, value),
    deleteProperty: (name) => values.delete(name),
  };
}

/** Запас с ограничениями настоящего: ключ до 250 знаков, значение до 100 КБ. */
function cacheOf(values) {
  const put = (key, value) => {
    assert.ok(key.length <= 250, 'ключ запаса длиннее 250 знаков');
    assert.ok(Buffer.byteLength(value) <= 100 * 1024, 'значение запаса больше 100 КБ');
    values.set(key, value);
  };
  return {
    get: (key) => values.get(key) ?? null,
    getAll: (keys) => Object.fromEntries(keys.filter((key) => values.has(key)).map((key) => [key, values.get(key)])),
    putAll: (texts) => Object.entries(texts).forEach(([key, value]) => put(key, value)),
  };
}

function curl(url, { headers }) {
  const args = ['-s', '-w', '\n%{http_code}', ...Object.entries(headers).flatMap(([k, v]) => ['-H', `${k}: ${v}`]), url];
  const text = execFileSync('curl', args, { encoding: 'utf8' });
  const cut = text.lastIndexOf('\n');
  return { status: Number(text.slice(cut + 1)), text: text.slice(0, cut) };
}

/** Таблица: ключ, запас и счётчик запросов живут между формулами, переменные скрипта нет, как у Google. */
function sheet({ key = 'test', reply = curl, promptText = '' } = {}) {
  const user = store(key ? { MPDATA_API_KEY: key } : {});
  const script = store();
  const cached = new Map();
  const state = { calls: [], slept: 0, alerts: [], menu: [], user, cached };

  state.run = (name, args = [], { spentMs = 0 } = {}) => {
    const ui = {
      Button: { OK: 'ok' },
      ButtonSet: { OK_CANCEL: 'ok_cancel' },
      prompt: () => ({ getSelectedButton: () => 'ok', getResponseText: () => promptText }),
      alert: (text) => state.alerts.push(text),
      createMenu: () => {
        const menu = { addItem: (label, fn) => (state.menu.push([label, fn]), menu), addToUi: () => {} };
        return menu;
      },
    };
    const context = vm.createContext({
      SpreadsheetApp: { getUi: () => ui },
      PropertiesService: { getUserProperties: () => user, getScriptProperties: () => script },
      CacheService: { getScriptCache: () => cacheOf(cached) },
      Utilities: {
        DigestAlgorithm: { SHA_256: 'sha256' },
        Charset: { UTF_8: 'utf8' },
        computeDigest: (algorithm, text, charset) => createHash(algorithm).update(text, charset).digest(),
        base64EncodeWebSafe: (bytes) => bytes.toString('base64url'),
        sleep: (ms) => {
          state.slept += ms;
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
        },
      },
      UrlFetchApp: {
        fetch: (url, options) => {
          state.calls.push(url.replace(BASE, ''));
          const { status, text } = reply(url, options);
          return { getResponseCode: () => status, getContentText: () => text };
        },
      },
    });
    vm.runInContext(CODE, context);
    context.MPDATA_BASE = BASE;
    context.MPDATA_STARTED -= spentMs;
    const result = context[name](...args);
    return result === undefined ? undefined : JSON.parse(JSON.stringify(result));
  };
  return state;
}

const json = (status, body) => ({ status, text: JSON.stringify(body) });
const idsIn = (url) => decodeURIComponent(new URL(url).searchParams.get('product_ids')).split(',');
const thirty = (known) => [...known, ...Array.from({ length: 30 - known.length }, (_, i) => 900000001 + i)].map((id) => [id]);

test('одна ячейка: значение, а для нескольких полей строка', () => {
  const s = sheet();
  assert.equal(s.run('WB', [152540730]), 1107);
  assert.equal(s.run('WB', [152540730, 'Цена с кошельком']), 1073);
  assert.deepEqual(s.run('WB', ['152540730', 'price, special_price_for, точность остатка, in_stock, продавец']),
    [[1107, 'WB Кошелёк', 'не меньше', true, 'JOYCITY']]);
  assert.equal(s.calls.length, 1, 'остальное пришло из запаса');
});

test('Ozon: обычная цена и цена по карте приходят с ценами, поля карточки только с карточкой', () => {
  const s = sheet();
  assert.equal(s.run('OZON', [6216642010]), 129990);
  assert.deepEqual(s.calls, ['/v1/ozon/prices?product_ids=6216642010']);
  assert.deepEqual(s.run('OZON', [6216642010, 'цена, цена по карте, условие цены']),
    [[129990, 128690, 'карта Ozon Банка или банка-партнёра']]);
  assert.equal(s.calls.length, 1, 'повтор из запаса');
  assert.deepEqual(s.run('OZON', [6216642010, 'цена, условие цены, рейтинг, бренд']),
    [[129990, 'карта Ozon Банка или банка-партнёра', 4.9, 'Xiaomi']]);
  assert.equal(s.calls[1], '/v1/ozon/products/6216642010');
  s.run('OZON', [6216642010, 'цена, бренд']);
  assert.equal(s.calls.length, 2);
});

test('Ozon: 12 артикулов с обычной ценой читает один запрос цен', () => {
  const s = sheet({ reply: (url) => json(200, {
    products: idsIn(url).map((id) => ({ id, availability: 'in_stock', price: Number(id) * 10 })), errors: [], not_read: [],
  }) });
  const ids = Array.from({ length: 12 }, (_, i) => [i + 1]);
  assert.deepEqual(s.run('OZON', [ids, 'цена']), ids.map(([id]) => [id * 10]));
  assert.equal(s.calls.length, 1);
  assert.match(s.calls[0], /^\/v1\/ozon\/prices\?/);
});

test('Ozon: обычная цена не прочиталась: причина вместо цены по карте, в запас не попадает', () => {
  const failed = { id: '1', availability: 'in_stock', special_price: 90, unknown: { price: 'failed' } };
  const read = { id: '2', availability: 'in_stock', price: 100, special_price: 80 };
  const s = sheet({ reply: (url) => json(200, {
    products: [failed, read].filter(({ id }) => idsIn(url).includes(id)), errors: [], not_read: [],
  }) });
  const rows = [['не прочиталось, повторите через минуту', 90], [100, 80]];
  assert.deepEqual(s.run('OZON', [[[1], [2]], 'цена, цена по карте']), rows);
  assert.deepEqual(s.run('OZON', [[[1], [2]], 'цена, цена по карте']), rows);
  assert.deepEqual(s.calls.map((url) => idsIn(BASE + url)), [['1', '2'], ['1']]);
  assert.deepEqual(s.run('OZON', [1, 'цена по карте']), 90);
  assert.deepEqual(s.run('OZON', [1, 'цена по карте']), 90);
  assert.equal(s.calls.length, 3, 'запрошенное прочитано: запись берётся из запаса');
  assert.equal(s.run('OZON', [1]), 'не прочиталось, повторите через минуту');
  assert.equal(s.calls.length, 4, 'обычной цены в этой записи нет: читает заново');
});

test('запас прежней версии не читается', () => {
  const s = sheet();
  s.cached.set('mp:0:ozon:prices:6216642010', JSON.stringify({ price: 'не прочитано' }));
  assert.equal(s.run('OZON', [6216642010]), 129990);
  assert.equal(s.calls.length, 1);
});

test('распроданный товар: причина вместо пустой цены', () => {
  const product = { id: '647737796', availability: 'sold_out', price: null, special_price: null, last_price: 75000, stock: 0,
    stock_precision: 'exact' };
  const s = sheet({ reply: () => json(200, { products: [product], errors: [], not_read: [] }) });
  assert.deepEqual(s.run('OZON', [647737796, 'цена по карте, остаток, старая цена']), [['нет в наличии', 0, '']]);
});

test('ссылки на товар', () => {
  const s = sheet();
  assert.equal(s.run('WB', ['https://www.wildberries.ru/catalog/152540730/detail.aspx?size=256103181']), 1107);
  assert.equal(s.run('OZON', ['https://www.ozon.ru/product/pizhama-eriman-2-2843690447/?at=x', 'остаток']), 214);
  assert.throws(() => s.run('OZON', ['https://www.wildberries.ru/catalog/152540730/detail.aspx']),
    /не артикул и не ссылка на товар Ozon/);
});

test('30 артикулов: 3 запроса цен по 12, 6 запросов карточек по 5, повтор из запаса', () => {
  const s = sheet();
  const prices = s.run('OZON', [thirty([2843690447, 6539482094]), 'остаток']);
  assert.equal(prices.length, 30);
  assert.deepEqual(prices.slice(0, 3), [[214], [284], ['нет такого товара на Ozon']]);
  assert.deepEqual(s.calls.map((url) => idsIn(BASE + url).length), [12, 12, 6]);

  s.run('OZON', [thirty([2843690447, 6539482094]), 'наличие']);
  assert.equal(s.calls.length, 3);

  const cards = s.run('OZON', [thirty([6216642010]), 'рейтинг']);
  assert.deepEqual(cards.slice(0, 2), [[4.9], ['нет такого товара на Ozon']]);
  assert.deepEqual(s.calls.slice(3).map((url) => url.split('?')[0].split('/').pop().split(',').length), [5, 5, 5, 5, 5, 5]);
});

test('пустые ячейки, мусор и повторы не тратят запросы', () => {
  const s = sheet();
  assert.deepEqual(s.run('WB', [[['']]]), [['']]);
  assert.equal(s.calls.length, 0);
  assert.deepEqual(s.run('WB', [[[152540730], [''], ['ААА'], ['152540730']], [['цена', 'остаток']]]),
    [[1107, 361], ['', ''], Array(2).fill('не артикул и не ссылка на товар Wildberries'), [1107, 361]]);
  assert.deepEqual(s.calls.map((url) => idsIn(BASE + url)), [['152540730']]);
  assert.throws(() => s.run('WB', ['']), /Укажите артикул/);
});

test('пустой заголовок оставляет пустой столбец на своём месте', () => {
  const s = sheet();
  const headers = [['Цена', '', 'Цена с кошельком', 'Остаток', ' ']];
  const bad = 'не артикул и не ссылка на товар Wildberries';
  assert.deepEqual(s.run('WB', [[[152540730], ['ААА']], headers]), [[1107, '', 1073, 361, ''], [bad, '', bad, bad, '']]);
  assert.deepEqual(s.run('WB', [152540730, [['', 'Остаток']]]), [['', 361]]);
  assert.equal(s.run('WB', [152540730, [['', '']]]), 1107, 'без единого заголовка придёт цена');
  assert.deepEqual(s.run('WB_SEARCH', ['кружка', 1, [['Место', '', 'Артикул']]]), [[1, '', 261715291]]);
});

test('артикулы в строку или в двух столбцах: ошибка до запроса', () => {
  const s = sheet();
  for (const input of [[[152540730, 1313776942]], [[152540730, ''], [1313776942, 'заметка']]]) {
    assert.throws(() => s.run('WB', [input, 'цена']), /Нужен один столбец с артикулами/);
  }
  assert.equal(s.calls.length, 0);
});

test('товар не найден: текст в ячейке, повтор из запаса', () => {
  const s = sheet();
  assert.equal(s.run('OZON', [5]), 'нет такого товара на Ozon');
  assert.equal(s.run('WB', [5]), 'нет такого товара на Wildberries');
  s.run('OZON', [5]);
  assert.equal(s.calls.length, 2);
});

test('опечатка в поле: ошибка до запроса', () => {
  const s = sheet();
  assert.throws(() => s.run('WB', [152540730, 'цна']), /нет поля «цна»\. Есть: артикул, название, цена,/);
  assert.throws(() => s.run('OZON_SEARCH', ['кружка', 3, 'цена']), /Его даёт формула =OZON\(артикул; "цена"\)/);
  assert.equal(s.calls.length, 0);
});

test('нет ключа, 401 и 402: понятный текст, после отказа новых запросов нет', () => {
  const none = sheet({ key: null });
  assert.throws(() => none.run('WB', [152540730]), /Данные даёт MPData\. Есть бесплатный тариф, без карты\.\n.*keys\?new=1/);
  assert.equal(none.calls.length, 0);

  const wrong = sheet({ key: 'wrong' });
  assert.throws(() => wrong.run('WB', [152540730]), /не принял ключ/);

  const broke = sheet({ key: 'broke' });
  const rows = broke.run('WB', [thirty([152540730]), 'цена']);
  assert.equal(rows.length, 30);
  assert.ok(rows.every(([cell]) => /^Не хватает кредитов\. Владельцу таблицы нужно докупить: https:\/\/app\.mpdata\.dev\/billing\?/.test(cell)));
  assert.equal(broke.calls.length, 1);
  assert.equal(broke.cached.size, 0);
});

test('429: ждёт сколько просят и повторяет, а без времени говорит об этом', () => {
  const s = sheet({ key: 'busy' });
  while (Math.floor(Date.now() / 1000) % 4 !== 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  assert.equal(s.run('WB', [152540730]), 1107);
  assert.equal(s.calls.length, 2);
  assert.equal(s.slept, 2000);

  const late = sheet({ reply: () => json(429, { code: 'rate_limited', retry_after_seconds: 20 }) });
  assert.throws(() => late.run('OZON', [152540730]), /Слишком много запросов сразу.*=OZON\(артикул; поля; 2\)/);
  assert.throws(() => late.run('WB', [152540730, 'цена', 2]), /=WB\(артикул; поля; 3\)/);
  assert.match(late.run('WB', [[[1], [2]]])[1][0], /Слишком много запросов сразу.*A2:A100 на A2:A101/);
  assert.throws(() => late.run('WB_SEARCH', ['кружка']), /=WB_SEARCH\(запрос; сколько; поля; 2\)/);
  assert.equal(late.slept, 0);
});

test('время вышло: прочитанное видно, остальное дочитывает следующий пересчёт', () => {
  const s = sheet();
  s.run('WB', [[[152540730]]]);
  const cut = s.run('WB', [[[152540730], [1313776942]]], { spentMs: 20000 });
  assert.equal(cut[0][0], 1107);
  assert.match(cut[1][0], /не успели прочитать/);
  assert.deepEqual(s.run('WB', [[[152540730], [1313776942], ['']]]), [[1107], [746], ['']]);
  assert.deepEqual(idsIn(BASE + s.calls.at(-1)), ['1313776942']);
});

test('not_read: один повтор только для непрочитанных', () => {
  let call = 0;
  const s = sheet({
    reply: (url) => json(200, call++
      ? { products: [{ id: '2', availability: 'in_stock', price: 20 }], errors: [], not_read: [] }
      : { products: [{ id: '1', availability: 'in_stock', price: 10 }], errors: [], not_read: ['2'], retry_after_seconds: 1 }),
  });
  assert.deepEqual(s.run('WB', [[[1], [2]]]), [[10], [20]]);
  assert.deepEqual(s.calls.map((url) => idsIn(BASE + url)), [['1', '2'], ['2']]);
});

test('непрочитанное поле названо и не попадает в запас', () => {
  const product = { id: '1', availability: 'in_stock', unknown: { price: 'failed' } };
  const s = sheet({ reply: () => json(200, { products: [product], errors: [], not_read: [] }) });
  assert.equal(s.run('WB', [1]), 'не прочиталось, повторите через минуту');
  assert.equal(s.cached.size, 0);
});

test('пропущенное в ответе цен поле не попадает в запас', () => {
  const product = { id: '1', availability: 'in_stock', special_price: 90, unknown: { price: 'not_loaded' } };
  const s = sheet({ reply: () => json(200, { products: [product], errors: [], not_read: [] }) });
  assert.equal(s.run('OZON', [1]), 'не прочитано');
  s.run('OZON', [1]);
  assert.equal(s.calls.length, 2);
});

test('сбой сервиса и ответ не в JSON', () => {
  for (const reply of [() => json(500, { code: 'internal_error' }), () => ({ status: 200, text: '<html>' })]) {
    assert.throws(() => sheet({ reply }).run('WB', [1]), /Данные сейчас не пришли/);
  }
});

test('отказ в запросе: текст по-русски и код для поддержки', () => {
  const s = sheet({ reply: () => json(422, { code: 'invalid_request', detail: 'One parameter is wrong.' }) });
  assert.throws(() => s.run('WB', [1]), (e) => /укажите код: invalid_request\.$/.test(e.message) && !/One/.test(e.message));
});

test('нет связи: одна попытка и текст по-русски', () => {
  const s = sheet({ reply: () => { throw new Error('Address unavailable'); } });
  const rows = s.run('WB', [thirty([])]);
  assert.match(rows[29][0], /^Google не смог обратиться к MPData \(Address unavailable\)\. Через минуту поменяйте/);
  assert.equal(s.calls.length, 1);
});

test('поиск: порядок, число строк, запас', () => {
  const s = sheet();
  const rows = s.run('WB_SEARCH', ['кружка', 2, 'место, артикул, цена, реклама']);
  assert.deepEqual(rows, [[1, 261715291, 634, true], [2, 2291381636, 2001, true]]);
  s.run('WB_SEARCH', ['Кружка', 2]);
  assert.equal(s.calls.length, 1);
  assert.match(decodeURIComponent(s.calls[0]), /^\/v1\/wb\/products\?query=кружка$/);

  const ozon = s.run('OZON_SEARCH', ['наушники', 10]);
  assert.deepEqual(ozon[0], [6229033529, 'Наушники беспроводные Pro 3 наушники с шумоподавлением для телефона', 1890]);
  assert.equal(ozon.length, 3);
  assert.equal(s.calls.length, 3, 'до десяти строк дочитывает по cursor');
});

test('место в поиске берётся из ответа: с пропуском, без места у похожих, неизвестное названо', () => {
  const row = (id, more) => ({ id: String(id), availability: 'in_stock', matches_query: true, ...more });
  const products = [row(1, { position: 1 }), row(2, { position: 3 }), row(3, { position: null, matches_query: false }),
    row(4, { unknown: { position: 'not_shown' } })];
  const s = sheet({ reply: () => json(200, { products, products_complete: true, next_cursor: null }) });
  const rows = s.run('WB_SEARCH', ['кружка', 10, 'артикул, место, по запросу']);
  assert.deepEqual(rows.slice(0, 3), [[1, 1, true], [2, 3, true], [3, '', false]]);
  assert.match(rows[3][1], /^место неизвестно: список изменился/);
});

test('фото приходит от каждого метода', () => {
  const s = sheet();
  for (const [name, args] of [['WB', [152540730, 'фото']], ['WB', [152540730, 'категория, фото']],
    ['OZON', [2843690447, 'фото']], ['OZON', [6216642010, 'бренд, фото']], ['OZON_SEARCH', ['наушники', 1, 'фото']],
    ['WB_SEARCH', ['кружка', 1, 'фото']]]) {
    assert.match([s.run(name, args)].flat(2).at(-1), /^https:\/\/\S+\.(jpg|webp)$/);
  }
});

test('поиск с другим числом строк берёт запас, если строк в нём хватает', () => {
  const product = (id) => ({ id: String(id), title: 'Кружка керамическая с рисунком и ложкой '.repeat(3), price: id,
    url: `https://www.wildberries.ru/catalog/${id}/detail.aspx`, availability: 'in_stock' });
  const reply = (url) => {
    const limit = Number(new URL(url).searchParams.get('limit')) || 100;
    return json(200, { products: Array.from({ length: limit }, (_, i) => product(i + 1)), products_complete: false,
      next_cursor: 'next' });
  };

  const wb = sheet({ reply });
  for (const count of [10, 5, 48, 100]) assert.equal(wb.run('WB_SEARCH', ['кружка', count]).length, count);
  assert.equal(wb.calls.length, 1, 'Wildberries: страница читается целиком');

  const ozon = sheet({ reply });
  for (const count of [100, 10, 48]) assert.equal(ozon.run('OZON_SEARCH', ['кружка', count]).length, count);
  assert.equal(ozon.calls.length, 1);

  const growing = sheet({ reply });
  for (const count of [10, 48, 20]) assert.equal(growing.run('OZON_SEARCH', ['кружка', count]).length, count);
  assert.equal(growing.calls.length, 2, 'больше, чем в запасе: читает заново');

  const whole = sheet({ reply: () => json(200, { products: [product(1)], products_complete: true, next_cursor: null }) });
  for (const count of [5, 50]) assert.equal(whole.run('OZON_SEARCH', ['кружка', count]).length, 1);
  assert.equal(whole.calls.length, 1, 'список прочитан целиком');
});

test('поиск: ничего нет и неполный список', () => {
  const empty = sheet({ reply: () => json(200, { products: [], products_complete: true, next_cursor: null }) });
  assert.equal(empty.run('WB_SEARCH', ['фывапролдж']), 'Ничего не нашлось');

  const page = { products: [{ id: '7', title: 'Кружка' }], products_complete: false, incomplete_reason: 'failed', next_cursor: null };
  const cut = sheet({ reply: () => json(200, page) });
  const rows = cut.run('WB_SEARCH', ['кружка', 5, 'артикул, название']);
  assert.deepEqual(rows[0], [7, 'Кружка']);
  assert.match(rows[1][0], /^Список неполный: 1 из 5/);
  assert.equal(cut.cached.size, 0);
});

test('длинный русский запрос помещается в ключ запаса и не путается с похожим', () => {
  const s = sheet();
  s.run('WB_SEARCH', ['а'.repeat(200), 1]);
  s.run('WB_SEARCH', ['б'.repeat(200), 1]);
  assert.equal(s.calls.length, 2);
});

test('меню: сохранить ключ, отказать неверному, очистить запас', () => {
  const s = sheet({ key: null, promptText: ' test ' });
  s.run('onOpen');
  assert.deepEqual(s.menu.map(([label]) => label), ['Вставить ключ', 'Проверить ключ', 'Очистить сохранённые данные', 'Справка']);
  s.run('mpdataSetKey');
  assert.equal(s.user.getProperty('MPDATA_API_KEY'), 'test');
  assert.match(s.alerts[0], /^Ключ сохранён и работает\./);

  s.run('WB', [152540730]);
  s.run('mpdataClearCache');
  s.run('WB', [152540730]);
  assert.equal(s.calls.filter((url) => url.includes('152540730')).length, 2);

  const wrong = sheet({ key: null, promptText: 'wrong' });
  wrong.run('mpdataSetKey');
  assert.equal(wrong.user.getProperty('MPDATA_API_KEY'), null);
  assert.match(wrong.alerts[0], /^Ключ не сохранён\. MPData не принял/);

  const broke = sheet({ key: null, promptText: 'broke' });
  broke.run('mpdataSetKey');
  assert.equal(broke.user.getProperty('MPDATA_API_KEY'), 'broke');
  assert.match(broke.alerts[0], /^Ключ сохранён и работает\. Не хватает кредитов\. Докупить: https:\/\/app\.mpdata\.dev\/billing\?/);
  s.run('mpdataHelp');
  assert.match(s.alerts.at(-1), /поля Ozon: артикул, название, цена, цена по карте/);
});
