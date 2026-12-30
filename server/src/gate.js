// Passwords: one for the private test site, one per curriculum page, one for the clip uploader.
// Pages and clips live in private storage (env.PRIVATE), never in the public files.
const enc = new TextEncoder(), DAY = 86400;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(secret, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export const PAGES = {
  '/access-curriculum-schools-military': ['Schools and Military', 'CURRICULUM_SCHOOLS'],
  '/access-curriculum-teen-advanced-edition': ['Advanced Teen Edition', 'CURRICULUM_TEEN'],
  '/access-curriculum-schools-military-1': ['1st to 4th Grade', 'CURRICULUM_YOUNG'],
};
const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const say = (text, status) => new Response(text, { status, headers: PRIVATE });

function form(title, wrong, status = 401) {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0b0a;color:#f3eee4;font:17px/1.5 Outfit,system-ui,sans-serif"><form method="post" style="width:min(340px,88vw)">
<h1 style="font-size:24px;color:#00a8e8">${title}</h1><label for="p">Password</label><input id="p" name="password" type="password" required autofocus autocomplete="current-password" style="box-sizing:border-box;width:100%;margin:8px 0 14px;padding:12px;font-size:17px;border:1px solid #0b4f6c;border-radius:8px;background:#141312;color:#fff">
${wrong ? `<p role="alert" style="color:#ffa294">${wrong}</p>` : ''}<button style="width:100%;padding:13px;border:0;border-radius:99px;background:#007ab3;color:#fff;font-size:17px">Continue</button></form></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...PRIVATE } });
}
async function signedIn(req, env, name) {
  const m = new RegExp(`(?:^|; )siwm_${name}=(\\d+)\\.([0-9a-f]+)`).exec(req.headers.get('cookie') || '');
  return !!m && !!env[name] && +m[1] > Date.now() / 1000 && same(m[2], await hmac(env[name], `${name}.${m[1]}`));
}
// Returns nothing when the visitor may go on, or the page to show instead.
async function ask(req, env, name, title, path = '/') {
  if (!env[name]) return say('This page is not switched on yet.', 503); // no password set means closed, never open
  if (await signedIn(req, env, name)) return;
  if (req.method !== 'POST') return form(title);
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM guesses WHERE ip = ? AND at > datetime('now', '-15 minutes')").bind(ip).first();
  if (n.n >= 10) return form(title, 'Too many tries. Please wait 15 minutes.', 429);
  const given = String((await req.formData().catch(() => new FormData())).get('password') || '');
  if (!same(await hmac(env[name], given), await hmac(env[name], env[name]))) {
    await env.DB.prepare('INSERT INTO guesses (ip) VALUES (?)').bind(ip).run();
    return form(title, 'That password is not right.');
  }
  const until = Math.floor(Date.now() / 1000) + 7 * DAY;
  return new Response(null, { status: 303, headers: { Location: new URL(req.url).pathname, 'Set-Cookie': `siwm_${name}=${until}.${await hmac(env[name], `${name}.${until}`)}; Path=${path}; Max-Age=${7 * DAY}; HttpOnly; Secure; SameSite=Lax`, ...PRIVATE } });
}

async function clip(req, env, key) {
  let ok = false; for (const [, name] of Object.values(PAGES)) ok ||= await signedIn(req, env, name);
  if (!ok) return say('Please sign in first.', 401);
  const { value, metadata } = await env.PRIVATE.getWithMetadata(`clip:${key}`, 'arrayBuffer');
  if (!value) return say('Not added yet.', 404);
  const size = value.byteLength, head = { 'Content-Type': metadata?.type || 'audio/mpeg', 'Accept-Ranges': 'bytes', ...PRIVATE };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''); // iPhones ask for sound in pieces
  if (!r || (!r[1] && !r[2])) return new Response(value, { headers: head });
  const from = r[1] ? +r[1] : Math.max(0, size - +r[2]), to = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}`, ...PRIVATE } });
  return new Response(value.slice(from, to + 1), { status: 206, headers: { ...head, 'Content-Range': `bytes ${from}-${to}/${size}` } });
}

async function uploader(req, env, url) {
  if (req.method === 'PUT') { // same-site only: the page sends this header, other sites cannot
    if (!(await signedIn(req, env, 'ADMIN_PASSWORD')) || req.headers.get('x-siwm') !== '1') return say('Please sign in first.', 401);
    if (url.pathname === '/admin/clips/lessons') { // the lesson pages and the list of clips, in one file
      const b = await req.json().catch(() => null), pages = Object.entries(b?.pages || {});
      if (!Array.isArray(b?.clips) || !pages.length || pages.some(([k, v]) => !PAGES[k] || typeof v !== 'string')) return say('That is not a lessons file.', 400);
      for (const [k, v] of pages) await env.PRIVATE.put(`page:${k}`, v);
      await env.PRIVATE.put('clips', JSON.stringify(b.clips));
      return say('Saved', 200);
    }
    const key = decodeURIComponent(url.pathname.slice('/admin/clips/'.length)), list = await env.PRIVATE.get('clips', 'json') || [];
    const type = (req.headers.get('content-type') || '').split(';')[0], body = await req.arrayBuffer();
    if (!list.some((c) => c.key === key)) return say('No clip by that name.', 404);
    if (!/^audio\/[\w.+-]+$/.test(type) || !body.byteLength || body.byteLength > 24e6) return say('Please choose a sound file under 24 MB.', 400);
    await env.PRIVATE.put(`clip:${key}`, body, { metadata: { type } });
    return say('Saved', 200);
  }
  const stop = await ask(req, env, 'ADMIN_PASSWORD', 'Lesson clips', '/admin'); if (stop) return stop;
  const list = await env.PRIVATE.get('clips', 'json') || [], have = new Set(); let cursor;
  do { const p = await env.PRIVATE.list({ prefix: 'clip:', cursor }); p.keys.forEach((k) => have.add(k.name.slice(5))); cursor = p.list_complete ? null : p.cursor; } while (cursor);
  const data = JSON.stringify(list.map((c) => ({ ...c, have: have.has(c.key) }))).replace(/</g, '\\u003c');
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lesson clips</title><style>
body{margin:0 auto;padding:24px 18px 80px;max-width:760px;background:#0c0b0a;color:#f3eee4;font:17px/1.5 Outfit,system-ui,sans-serif}h1{color:#00a8e8}li{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid #2a2826}ul{list-style:none;padding:0}
li span{flex:1 1 260px}small{display:block;color:#b0a99d}.ok{color:#7fdca4}.no{color:#ffc98a}input{color:#b0a99d;max-width:100%}.all{display:block;padding:22px;border:2px dashed #0b6f99;border-radius:12px}</style></head><body><h1>Lesson clips</h1>
<p>Choose as many of your sound files as you like. Each one goes to the clip with the same name. Anything that doesn't match can be added next to its title.</p>
<label class="all">Add many files <input type="file" id="many" multiple accept="audio/*"></label><p><label>Lesson pages file <input type="file" id="lessons" accept=".json,application/json"></label></p><p id="msg" role="status"></p><ul id="list"></ul>
<script>const C=${data},norm=s=>s.toLowerCase().replace(/\\.[a-z0-9]+$/,'').replace(/[^a-z0-9]+/g,''),L=document.getElementById('list'),M=document.getElementById('msg');
function draw(){L.replaceChildren(...C.map(c=>{const li=document.createElement('li'),s=document.createElement('span'),b=document.createElement('small'),st=document.createElement('b'),i=document.createElement('input');s.textContent=c.title;b.textContent=c.length+' long. '+c.where;s.append(b);st.textContent=c.have?'Added':'Missing';st.className=c.have?'ok':'no';i.type='file';i.accept='audio/*';i.setAttribute('aria-label','File for '+c.title);i.onchange=async()=>{const r=await send(c,i.files[0]);M.textContent=r===true?c.title+' added.':r;draw()};li.append(s,st,i);return li}))}
async function send(c,f){const r=await fetch('/admin/clips/'+encodeURIComponent(c.key),{method:'PUT',headers:{'content-type':f.type||'audio/mpeg','x-siwm':'1'},body:f}).catch(()=>null);if(r&&r.ok){c.have=true;return true}return r?await r.text():'The upload was interrupted. Please try again.'}
document.getElementById('many').onchange=async e=>{const left=[];let n=0;for(const f of e.target.files){const m=C.filter(c=>norm(c.title)===norm(f.name));if(m.length===1&&await send(m[0],f)===true)n++;else left.push(f.name);M.textContent=n+' added so far…'}M.textContent=n+' added.'+(left.length?' Please place these yourself: '+left.join(', '):'');draw()};document.getElementById('lessons').onchange=async e=>{M.textContent='Loading the lesson pages…';const r=await fetch('/admin/clips/lessons',{method:'PUT',headers:{'content-type':'application/json','x-siwm':'1'},body:e.target.files[0]}).catch(()=>null);if(r&&r.ok)location.reload();else M.textContent=r?await r.text():'The upload was interrupted. Please try again.'};draw()</script></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', ...PRIVATE } });
}

export async function gate(req, env) {
  const url = new URL(req.url), path = url.pathname.replace(/\.html$/, '').replace(/(.)\/$/, '$1');
  if (env.STAGING_PASSWORD !== undefined || env.STAGING === 'true') { const stop = await ask(req, env, 'STAGING_PASSWORD', 'Say It With Music test site'); if (stop) return stop; }
  if (path === '/admin/clips' || path.startsWith('/admin/clips/')) return uploader(req, env, url);
  if (path.startsWith('/curriculum-audio/')) return clip(req, env, decodeURIComponent(path.slice(18)));
  if (PAGES[path]) {
    const stop = await ask(req, env, PAGES[path][1], PAGES[path][0]); if (stop) return stop;
    const page = await env.PRIVATE.get(`page:${path}`);
    return page ? new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', ...PRIVATE } }) : say('This page has not been added yet.', 404);
  }
}
