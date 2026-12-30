import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import app from '../src/index.js';
import { CATALOG, checkCart } from '../src/catalog.js';

for (const p of Object.values(CATALOG)) if (p.lulu) p.lulu = { podPackageId: 'POD', interiorUrl: 'https://f/i.pdf', coverUrl: 'https://f/c.pdf' };
CATALOG.hoodie.printful['Red / M'] = 77;
const books = [{ id: 'stud', qty: 30 }, { id: 'inst', qty: 1 }], hoodie = { id: 'hoodie', qty: 1, size: 'M', color: 'Red' };

function setup(over = {}) {
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, a = []) => ({ bind: (...x) => stmt(sql, x), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a.map((v) => v ?? null)).changes) } }), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }) });
  const env = { DB: { prepare: (s) => stmt(s), batch: async (l) => { db.exec('BEGIN'); for (const s of l) await s.run(); db.exec('COMMIT'); } }, SITE_URL: 'https://s', LULU_API: 'https://lulu', STRIPE_SECRET_KEY: 'k', STRIPE_WEBHOOK_SECRET: 'w', STRIPE_SHIPPING_RATES: 'shr_1', LULU_KEY: 'a', LULU_SECRET: 'b', PRINTFUL_TOKEN: 'p', PRINTFUL_HOOK_SECRET: 'h' };
  const calls = [], wait = [];
  globalThis.fetch = async (u, o) => {
    const k = u.includes('stripe') ? 'stripe' : u.includes('/auth/') ? 'auth' : u.includes('print-jobs') ? 'lulu' : 'printful';
    calls.push([k, o.body]); if (over[k]) return over[k]();
    return Response.json({ stripe: { client_secret: 'cs' }, auth: { access_token: 't' }, lulu: { id: 5 }, printful: { result: { id: 9 } } }[k]);
  };
  const post = (path, body, headers = {}) => app.fetch(new Request(`https://s${path}`, { method: 'POST', body, headers }), env, { waitUntil: (p) => wait.push(p) });
  const buy = async (lines) => (await (await post('/api/checkout', JSON.stringify({ lines }))).json()).order;
  const paid = async (id, secret = 'w', status = 'paid') => {
    const raw = JSON.stringify({ type: 'checkout.session.completed', data: { object: { payment_status: status, client_reference_id: id, amount_total: 1, payment_intent: 'pi', customer_details: { email: 'e', phone: '1' }, shipping_details: { name: 'N', address: { line1: '1', city: 'A', state: 'GA', postal_code: '3', country: 'US' } } } } });
    const t = Math.floor(Date.now() / 1000), r = await post('/api/webhooks/stripe', raw, { 'stripe-signature': `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')}` });
    await Promise.all(wait); return r.status;
  };
  return { db, env, calls, post, buy, paid, n: (k) => calls.filter((c) => c[0] === k).length, jobs: () => db.prepare('SELECT vendor, status, ref, tracking FROM jobs ORDER BY vendor').all().map((x) => ({ ...x })) };
}

test('student books need 30 copies and the matching instructor book', () => {
  assert.match(checkCart([{ id: 'stud', qty: 29 }, { id: 'inst', qty: 1 }]), /minimum/);
  assert.match(checkCart([{ id: 'stud', qty: 30 }]), /must be ordered with/);
  assert.match(checkCart([{ id: 'stud', qty: 30 }, { id: 'g14', qty: 1 }]), /must be ordered with/);
  assert.equal(checkCart(books), null); assert.equal(checkCart([hoodie]), null); assert.equal(checkCart([{ id: 'inst', qty: 1 }]), null);
  assert.ok(checkCart([{ ...hoodie, size: 'XS' }])); assert.ok(checkCart([{ id: 'constructor', qty: 1 }])); assert.ok(checkCart([{ id: 'inst', qty: -1 }]));
});
test('a price sent by the browser is ignored', async () => {
  const s = setup(); await s.buy([{ ...hoodie, cents: 1, price: 1 }]);
  assert.equal(s.calls[0][1].get('line_items[0][price_data][unit_amount]'), '2900');
});
test('a paid mixed order goes once to each printer, even if Stripe repeats itself', async () => {
  const s = setup(), id = await s.buy([...books, hoodie]);
  assert.equal(s.n('lulu') + s.n('printful'), 0);
  assert.equal(await s.paid(id), 200); assert.equal(await s.paid(id), 200); await app.scheduled({}, s.env);
  assert.equal(s.n('lulu'), 1); assert.equal(s.n('printful'), 1);
  assert.deepEqual(s.jobs().map((j) => j.status), ['sent', 'sent']);
  assert.equal(JSON.parse(s.calls.find((c) => c[0] === 'printful')[1]).items[0].sync_variant_id, 77);
});
test('unpaid, forged and unrelated messages order nothing', async () => {
  const s = setup(), id = await s.buy([hoodie]);
  assert.equal(await s.paid(id, 'wrong'), 400); await s.paid(id, 'w', 'unpaid'); await s.paid('donation'); assert.equal(s.n('printful'), 0);
});
test('busy printer is retried; an unclear answer waits for a person', async () => {
  let busy = true; const a = setup({ printful: () => busy ? new Response('', { status: 429 }) : Response.json({ result: { id: 9 } }) });
  await a.paid(await a.buy([hoodie])); assert.equal(a.jobs()[0].status, 'queued'); busy = false; await app.scheduled({}, a.env); assert.equal(a.jobs()[0].status, 'sent');
  const b = setup({ lulu: () => { throw new Error('timeout'); } }); await b.paid(await b.buy(books)); await app.scheduled({}, b.env);
  assert.equal(b.jobs()[0].status, 'review'); assert.equal(b.n('lulu'), 1);
});
test('tracking is saved from both printers, only with a valid key', async () => {
  const s = setup(); await s.paid(await s.buy([...books, hoodie]));
  const raw = JSON.stringify({ topic: 'PRINT_JOB_STATUS_CHANGED', data: { id: 5, status: { name: 'SHIPPED' }, line_items: [{ status: { messages: { tracking_urls: ['https://t/1'] } } }] } });
  assert.equal((await s.post('/api/webhooks/lulu', raw, { 'lulu-hmac-sha256': 'x' })).status, 400);
  await s.post('/api/webhooks/lulu', raw, { 'lulu-hmac-sha256': createHmac('sha256', 'b').update(raw).digest('hex') });
  const pf = JSON.stringify({ type: 'package_shipped', data: { order: { id: 9 }, shipment: { tracking_url: 'https://t/2' } } });
  assert.equal((await s.post('/api/webhooks/printful?key=no', pf)).status, 403); await s.post('/api/webhooks/printful?key=h', pf);
  assert.deepEqual(s.jobs().map((j) => [j.status, j.tracking]), [['shipped', 'https://t/1'], ['shipped', 'https://t/2']]);
});
