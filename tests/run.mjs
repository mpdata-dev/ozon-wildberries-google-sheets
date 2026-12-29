/** Поднимает учебный сервер с ответами из answers.json и запускает на нём тесты: node tests/run.mjs */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const ANSWERS = JSON.parse(readFileSync(new URL('answers.json', import.meta.url), 'utf8'));
const TESTS = fileURLToPath(new URL('formulas.test.mjs', import.meta.url));

function refusal(key) {
  if (key === 'broke') return [402, { code: 'insufficient_credits', credits_required: 1, credits_remaining: 0 }];
  // Половину времени занят: тест ждёт начала такого промежутка и проверяет повтор.
  if (key === 'busy' && Math.floor(Date.now() / 1000) % 4 < 2) {
    return [429, { code: 'rate_limited', retry_after_seconds: 2 }];
  }
  return ['test', 'busy'].includes(key) ? null : [401, { code: 'unauthorized' }];
}

function byIds(body, ids, isCard) {
  const products = body.products.filter(({ id }) => ids.includes(id));
  if (isCard && ids.length === 1 && !products.length) return [404, { code: 'not_found' }];
  const errors = ids.filter((id) => !products.some((product) => product.id === id)).map((id) => ({ id, code: 'not_found' }));
  return [200, { ...body, products, errors, not_read: [] }];
}

function search(body, params) {
  if (params.get('cursor')) return [200, { ...body, products: [], products_complete: true, next_cursor: null }];
  return [200, { ...body, products: body.products.slice(0, Number(params.get('limit')) || undefined) }];
}

function answer(url, key) {
  const refused = refusal(key);
  if (refused) return refused;
  const [, shop, method, ids] = url.pathname.match(/^\/v1\/(ozon|wb)\/(prices|products)(?:\/([\d,]+))?$/) ?? [];
  if (!shop) return [404, { code: 'unknown_route' }];
  if (method === 'prices') return byIds(ANSWERS[shop].prices, url.searchParams.get('product_ids').split(','), false);
  return ids ? byIds(ANSWERS[shop].product, ids.split(','), true) : search(ANSWERS[shop].search, url.searchParams);
}

const server = createServer((request, response) => {
  const key = (request.headers.authorization ?? '').replace('Bearer ', '');
  const [status, body] = answer(new URL(request.url, 'http://localhost'), key);
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
});

server.listen(0, '127.0.0.1', () => {
  const env = { ...process.env, MPDATA_BASE_URL: `http://127.0.0.1:${server.address().port}` };
  spawn(process.execPath, ['--test', TESTS], { env, stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 1));
});
