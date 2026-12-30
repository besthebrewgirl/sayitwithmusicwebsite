import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import app from '../src/index.js';
function setup(extra = {}) {
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (q, a = []) => ({ bind: (...x) => stmt(q, x), first: async () => db.prepare(q).get(...a), run: async () => db.prepare(q).run(...a) });
  const kv = new Map([['page:/access-curriculum-teen-advanced-edition', 'TEEN LESSONS'], ['clips', JSON.stringify([{ key: 'love-tone-0024', title: 'Love </script> Tone', length: '00:24', where: 'Lesson 5' }])]]), meta = {};
  const PRIVATE = { get: async (k, t) => t === 'json' ? JSON.parse(kv.get(k) || 'null') : kv.get(k) ?? null, put: async (k, v, o) => { kv.set(k, v); meta[k] = o?.metadata; }, getWithMetadata: async (k) => ({ value: kv.get(k) ?? null, metadata: meta[k] }), list: async () => ({ keys: [...kv.keys()].filter((k) => k.startsWith('clip:')).map((name) => ({ name })), list_complete: true }) };
  const env = { DB: { prepare: stmt }, PRIVATE, ASSETS: { fetch: async () => new Response('SITE') }, CURRICULUM_TEEN: 'teenpw', CURRICULUM_SCHOOLS: 'schoolpw', ADMIN_PASSWORD: 'adminpw', ...extra };
  const go = (path, o = {}) => app.fetch(new Request(`https://s${path}`, { redirect: 'manual', ...o }), env, {});
  const login = async (path, password) => go(path, { method: 'POST', body: new URLSearchParams({ password }) });
  const cookie = (r) => r.headers.get('set-cookie')?.split(';')[0];
  return { env, go, login, cookie };
}
const T = '/access-curriculum-teen-advanced-edition';
test('curriculum stays shut without the right password, and one password opens one page', async () => {
  const s = setup();
  for (const p of [T, T + '.html', T + '/']) { const r = await s.go(p); assert.equal(r.status, 401); assert.ok(!(await r.text()).includes('LESSONS')); }
  assert.equal(s.cookie(await s.login(T, 'schoolpw')), undefined);
  const c = s.cookie(await s.login(T, 'teenpw')); assert.equal(await (await s.go(T, { headers: { cookie: c } })).text(), 'TEEN LESSONS');
  assert.equal((await s.go('/access-curriculum-schools-military', { headers: { cookie: c } })).status, 401);
  assert.equal((await s.go(T, { headers: { cookie: c.replace(/=\d+/, '=9999999999') } })).status, 401);
  assert.equal((await s.go('/access-curriculum-schools-military-1')).status, 503);
  assert.equal(await (await s.go('/about')).text(), 'SITE');
});
test('ten wrong guesses lock the door', async () => {
  const s = setup(); for (let i = 0; i < 10; i++) await s.login(T, 'x' + i);
  assert.equal((await s.login(T, 'teenpw')).status, 429);
});
test('test site asks for its password everywhere, and stays shut if none is set', async () => {
  const a = setup({ STAGING: 'true', STAGING_PASSWORD: 'st' }); assert.equal((await a.go('/')).status, 401);
  const c = a.cookie(await a.login('/', 'st')); assert.equal(await (await a.go('/', { headers: { cookie: c } })).text(), 'SITE');
  assert.equal((await setup({ STAGING: 'true' }).go('/')).status, 503);
});
test('clips: only the owner adds, only signed-in teachers hear, iPhones get pieces', async () => {
  const s = setup(), put = (cookie, key = 'love-tone-0024', type = 'audio/mpeg') => s.go('/admin/clips/' + key, { method: 'PUT', body: 'abcdefghij', headers: { cookie, 'x-siwm': '1', 'content-type': type } });
  const teen = s.cookie(await s.login(T, 'teenpw')), admin = s.cookie(await s.login('/admin/clips', 'adminpw'));
  assert.equal((await put(teen)).status, 401); assert.equal((await put(admin, 'other')).status, 404); assert.equal((await put(admin, undefined, 'text/html')).status, 400);
  assert.equal((await put(admin)).status, 200); assert.equal((await s.go('/curriculum-audio/love-tone-0024')).status, 401);
  assert.ok(!(await (await s.go('/admin/clips', { headers: { cookie: admin } })).text()).includes('Love </script>'));
  s.env.PRIVATE.getWithMetadata = async () => ({ value: new TextEncoder().encode('abcdefghij').buffer, metadata: { type: 'audio/mpeg' } });
  const r = await s.go('/curriculum-audio/love-tone-0024', { headers: { cookie: teen, range: 'bytes=2-4' } });
  assert.equal(r.status, 206); assert.equal(await r.text(), 'cde'); assert.equal(r.headers.get('content-range'), 'bytes 2-4/10');
});
test('lesson pages load only for the owner, and only real ones', async () => {
  const s = setup(), put = (cookie, body) => s.go('/admin/clips/lessons', { method: 'PUT', body: JSON.stringify(body), headers: { cookie, 'x-siwm': '1' } });
  const good = { pages: { [T]: 'NEW' }, clips: [] }, admin = s.cookie(await s.login('/admin/clips', 'adminpw')), teen = s.cookie(await s.login(T, 'teenpw'));
  assert.equal((await put(teen, good)).status, 401); assert.equal((await put(admin, { pages: { '/about': 'x' }, clips: [] })).status, 400);
  assert.equal((await put(admin, good)).status, 200); assert.equal(await (await s.go(T, { headers: { cookie: teen } })).text(), 'NEW');
});
test('a file that fails once is tried again, and failures are never remembered', async () => {
  const s = setup(); let n = 0; s.env.ASSETS.fetch = async () => ++n < 3 ? new Response('', { status: n === 1 ? 500 : 404 }) : new Response('CSS');
  const r = await s.go('/assets/css/base-1.css'); assert.equal(await r.text(), 'CSS'); assert.match(r.headers.get('cache-control'), /immutable/);
  s.env.ASSETS.fetch = async () => { throw new Error('down'); }; const b = await s.go('/about'); assert.equal(b.status, 503); assert.equal(b.headers.get('cache-control'), 'no-store');
});
