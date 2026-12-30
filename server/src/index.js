import { gate } from './gate.js';
import { CATALOG, checkCart, missingSetup, variant } from './catalog.js';

const json = (o, status = 200) => Response.json(o, { status });
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(secret, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
function same(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- Checkout: starts a Stripe payment ----------
async function checkout(req, env) {
  const body = await req.json().catch(() => null);
  const lines = body?.lines;
  const problem = checkCart(lines);
  if (problem) return json({ error: problem }, 400);
  const missing = missingSetup(lines);
  if (missing.length) return json({ error: 'Some items are not ready to order yet.', missing }, 503);

  const id = crypto.randomUUID();
  const f = new URLSearchParams({
    mode: 'payment', ui_mode: 'embedded', client_reference_id: id,
    return_url: `${env.SITE_URL}/checkout?paid=${id}`,
    'automatic_tax[enabled]': 'true', 'phone_number_collection[enabled]': 'true',
    allow_promotion_codes: 'true', 'shipping_address_collection[allowed_countries][0]': 'US',
  });
  env.STRIPE_SHIPPING_RATES.split(',').forEach((r, i) => f.set(`shipping_options[${i}][shipping_rate]`, r.trim()));
  lines.forEach((l, i) => {
    const p = CATALOG[l.id], k = `line_items[${i}]`;
    f.set(`${k}[quantity]`, l.qty);
    f.set(`${k}[price_data][currency]`, 'usd');
    f.set(`${k}[price_data][unit_amount]`, p.cents);
    f.set(`${k}[price_data][product_data][name]`, [p.name, variant(l)].filter(Boolean).join(', '));
  });
  const clean = lines.map(({ id, qty, size, color }) => ({ id, qty, size, color }));
  await env.DB.prepare("INSERT INTO orders (id, status, cart) VALUES (?, 'pending', ?)").bind(id, JSON.stringify(clean)).run();
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', body: f,
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Idempotency-Key': id },
  });
  if (!r.ok) { console.error('stripe', r.status, await r.text()); return json({ error: 'Payment is not available right now. Please try again.' }, 502); }
  return json({ order: id, clientSecret: (await r.json()).client_secret });
}

// ---------- Stripe tells us the money arrived ----------
async function stripeWebhook(req, env, ctx) {
  const raw = await req.text();
  const parts = (req.headers.get('stripe-signature') || '').split(',').map((x) => x.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return json({ error: 'bad signature' }, 400);
  const want = await hmac(env.STRIPE_WEBHOOK_SECRET, `${t}.${raw}`);
  if (!parts.some(([k, v]) => k === 'v1' && same(v, want))) return json({ error: 'bad signature' }, 400);

  const ev = JSON.parse(raw), s = ev.data.object;
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(ev.type) || s.payment_status !== 'paid') return json({ ok: true });
  const id = s.client_reference_id;
  const order = id && await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
  if (!order) return json({ ok: true, ignored: true }); // for example a donation link on the same account

  const ship = s.collected_information?.shipping_details || s.shipping_details;
  const to = { name: ship.name, email: s.customer_details.email, phone: s.customer_details.phone, ...ship.address };
  const vendors = [...new Set(JSON.parse(order.cart).map((l) => CATALOG[l.id].vendor))];
  // One transaction. Repeated messages from Stripe change nothing.
  await env.DB.batch([
    env.DB.prepare("UPDATE orders SET status = 'paid', ship_to = ?, total = ?, payment = ? WHERE id = ? AND status = 'pending'").bind(JSON.stringify(to), s.amount_total, s.payment_intent, id),
    ...vendors.map((v) => env.DB.prepare("INSERT OR IGNORE INTO jobs (order_id, vendor, status) VALUES (?, ?, 'queued')").bind(id, v)),
  ]);
  ctx.waitUntil(sendQueued(env));
  return json({ ok: true });
}

// ---------- Printers ----------
class Retry extends Error {}   // the printer definitely did not take the order
class Review extends Error {}  // unclear or refused: a person must look before resending

async function luluToken(env) {
  const r = await fetch(`${env.LULU_API}/auth/realms/glasstree/protocol/openid-connect/token`, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'client_credentials' }),
    headers: { Authorization: `Basic ${btoa(`${env.LULU_KEY}:${env.LULU_SECRET}`)}` },
  }).catch((e) => { throw new Retry(`Lulu sign-in: ${e.message}`); });
  if (!r.ok) throw new Retry(`Lulu sign-in: ${r.status}`);
  return (await r.json()).access_token;
}
async function send(url, headers, body, who) {
  let r;
  try { r = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch (e) { throw new Review(`${who}: no answer (${e.message}). It may have received the order.`); }
  if (r.status === 429) throw new Retry(`${who}: busy`);
  if (!r.ok) throw new Review(`${who}: ${r.status} ${(await r.text()).slice(0, 500)}`);
  return r.json();
}
const PRINTERS = {
  async lulu(env, order, to, lines) {
    const token = await luluToken(env);
    const j = await send(`${env.LULU_API}/print-jobs/`, { Authorization: `Bearer ${token}` }, {
      external_id: order.id, contact_email: env.CONTACT_EMAIL, shipping_level: env.LULU_SHIPPING_LEVEL || 'MAIL',
      production_delay: Number(env.LULU_HOLD_MINUTES || 120),
      shipping_address: { name: to.name, street1: to.line1, street2: to.line2 || undefined, city: to.city, state_code: to.state, postcode: to.postal_code, country_code: to.country, phone_number: to.phone },
      line_items: lines.map((l) => { const p = CATALOG[l.id]; return { external_id: l.id, title: p.name, quantity: l.qty, printable_normalization: { pod_package_id: p.lulu.podPackageId, interior: { source_url: p.lulu.interiorUrl }, cover: { source_url: p.lulu.coverUrl } } }; }),
    }, 'Lulu');
    return String(j.id);
  },
  async printful(env, order, to, lines) {
    const j = await send(`https://api.printful.com/orders?confirm=${env.PRINTFUL_CONFIRM === 'true'}`, { Authorization: `Bearer ${env.PRINTFUL_TOKEN}` }, {
      external_id: order.id.replaceAll('-', ''),
      recipient: { name: to.name, address1: to.line1, address2: to.line2 || undefined, city: to.city, state_code: to.state, zip: to.postal_code, country_code: to.country, phone: to.phone, email: to.email },
      items: lines.map((l) => ({ sync_variant_id: CATALOG[l.id].printful[variant(l)], quantity: l.qty })),
    }, 'Printful');
    return String(j.result.id);
  },
};

export async function sendQueued(env) {
  const { results } = await env.DB.prepare("SELECT * FROM jobs WHERE status = 'queued' ORDER BY rowid LIMIT 20").all();
  for (const job of results) {
    // Claim it, so two runs at once cannot both send it.
    const c = await env.DB.prepare("UPDATE jobs SET status = 'sending', tries = tries + 1, updated = CURRENT_TIMESTAMP WHERE order_id = ? AND vendor = ? AND status = 'queued'").bind(job.order_id, job.vendor).run();
    if (!c.meta.changes) continue;
    const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(job.order_id).first();
    const lines = JSON.parse(order.cart).filter((l) => CATALOG[l.id].vendor === job.vendor);
    let status = 'sent', ref = null, note = null;
    try { ref = await PRINTERS[job.vendor](env, order, JSON.parse(order.ship_to), lines); }
    catch (e) { note = e.message; status = e instanceof Retry && job.tries < 9 ? 'queued' : 'review'; }
    await env.DB.prepare('UPDATE jobs SET status = ?, ref = ?, note = ?, updated = CURRENT_TIMESTAMP WHERE order_id = ? AND vendor = ?').bind(status, ref, note, job.order_id, job.vendor).run();
    if (status === 'review') console.error('ORDER NEEDS REVIEW', job.order_id, job.vendor, note);
  }
}

const track = (env, vendor, ref, status, url) =>
  env.DB.prepare('UPDATE jobs SET status = ?, tracking = COALESCE(?, tracking), updated = CURRENT_TIMESTAMP WHERE vendor = ? AND ref = ?').bind(status, url || null, vendor, String(ref)).run();

async function luluWebhook(req, env) {
  const raw = await req.text();
  if (!same(req.headers.get('lulu-hmac-sha256'), await hmac(env.LULU_SECRET, raw))) return json({ error: 'bad signature' }, 400);
  const d = JSON.parse(raw).data, name = d.status?.name;
  if (name === 'SHIPPED') await track(env, 'lulu', d.id, 'shipped', d.line_items?.map((l) => l.status?.messages?.tracking_urls?.[0]).find(Boolean));
  if (['REJECTED', 'CANCELED'].includes(name)) await track(env, 'lulu', d.id, 'review');
  return json({ ok: true });
}
async function printfulWebhook(req, env, url) {
  if (!env.PRINTFUL_HOOK_SECRET || !same(url.searchParams.get('key'), env.PRINTFUL_HOOK_SECRET)) return json({ error: 'not allowed' }, 403);
  const { type, data } = await req.json();
  if (type === 'package_shipped') await track(env, 'printful', data.order.id, 'shipped', data.shipment.tracking_url);
  if (['order_failed', 'order_canceled', 'package_returned'].includes(type)) await track(env, 'printful', data.order.id, 'review');
  return json({ ok: true });
}

// Sends a page, picture or style file. A hiccup in storage gets two more tries before the visitor sees it.
async function file(req, env, url) {
  let r;
  for (let i = 0; i < 3; i++) {
    r = await env.ASSETS.fetch(req.clone()).catch(() => null);
    if (r && r.status < 500 && !(r.status === 404 && url.pathname.startsWith('/assets/'))) break;
    console.error('file not sent', url.pathname, r?.status, 'try', i + 1);
    await new Promise((ok) => setTimeout(ok, 60 * (i + 1)));
  }
  if (!r) return new Response('Please reload the page.', { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '1' } });
  const h = new Headers(r.headers);
  if (!r.ok && r.status !== 304) h.set('Cache-Control', 'no-store'); // never remember a failure
  else if (/^\/assets\/(css|fonts)\//.test(url.pathname)) h.set('Cache-Control', 'private, max-age=31536000, immutable');
  return new Response(r.body, { status: r.status, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), route = `${req.method} ${url.pathname}`;
    if (route === 'POST /api/checkout') return checkout(req, env);
    if (route === 'POST /api/webhooks/stripe') return stripeWebhook(req, env, ctx);
    if (route === 'POST /api/webhooks/lulu') return luluWebhook(req, env);
    if (route === 'POST /api/webhooks/printful') return printfulWebhook(req, env, url);
    const answer = await gate(req, env); if (answer) return answer;
    return env.ASSETS ? file(req, env, url) : json({ error: 'not found' }, 404);
  },
  async scheduled(_e, env) {
    // A run that died mid-send is unclear, so it goes to a person, never straight back out.
    await env.DB.prepare("UPDATE jobs SET status = 'review', note = 'Stopped while sending. Check the printer before resending.' WHERE status = 'sending' AND updated < datetime('now', '-15 minutes')").run();
    await sendQueued(env);
  },
};
