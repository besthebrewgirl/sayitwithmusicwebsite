// Shared cart for every page. Prices shown here are checked again on the server.
window.SIWM = (() => {
const MIN=30; // applied to each student book title; clothing and instructor's books have no minimum
const PAIR={stud:'inst',s14:'g14',sadv:'iadv'}; // each student book needs its instructor's edition
const S5=['S','M','L','XL','2XL','3XL','4XL','5XL'],E='The Psychological Effects of Music';
const P=[
{id:'inst',u:'the-psychological-effects-of-music-instructors-book-for-schools',n:E+' - Instructor\'s Book for Schools',p:35,i:'27747f_9f465dd1227746c88ee5862618ad4e3b.png'},
{id:'stud',u:'the-psychological-effects-of-music-student-book-for-schools',n:E+' - Student Book for Schools',p:35,i:'27747f_2e35734d89934a3487e38c2a6a30c9e2.png',m:1},
{id:'g14',u:'the-psychological-effects-of-music-1st-4th-grade-instructors-guide',n:E+' - 1st-4th Grade - Instructor\'s Guide',p:35,i:'27747f_6cdff727bdf14f3a8aae8249fdde2f37.jpg'},
{id:'s14',u:'the-psychological-effects-of-music-student-book-1st-4th-grade',n:E+' - Student Book 1st-4th Grade',p:35,i:'27747f_b2ee455fe0da4e1384ba0a8c34f0c680.png',m:1},
{id:'iadv',u:'the-psychological-effects-of-music-instructors-book-3',n:E+' - Instructor\'s Book Advanced Version',p:35,i:'27747f_9f465dd1227746c88ee5862618ad4e3b.png'},
{id:'sadv',u:'the-psychological-effects-of-music-students',n:E+' - Students Advanced',p:35,i:'27747f_2e35734d89934a3487e38c2a6a30c9e2.png',m:1},
{id:'stranger',u:'stranger-siwm-t-shirt',n:'Stranger SIWM T-Shirt',p:25,i:'27747f_ba49fae15d5d4354b8b78d6f7cacc073.jpg',z:S5.slice(0,6),c:['Black','White']},
{id:'hoodie',u:'siwm-circa-hoodie',n:'SIWM CIRCA Hoodie',p:29,i:'27747f_62e8eefc8aeb4a3a8286577e0799a507.jpg',z:S5,c:['White','Red','Royal','Heliconia']},
{id:'outta',u:'straight-outta-theme-classic-tee',n:'Straight Outta Theme Classic Tee',p:25,i:'27747f_28a8a16906f54d3a949f85694df3d71d.jpg',z:S5},
{id:'abra',u:'abracadabra-as-i-speak-i-create',n:'Abracadabra - As I speak I create',p:29,i:'27747f_6389b59a82fb4f72b6fc7c2063ff6cba.jpg',z:S5,c:['Maroon','Black','Purple','Red','Orange','Irish Green']}];
const by = (i) => P.find((p) => p.id === i), money = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }), r2 = (n) => Math.round(n * 100) / 100;
const clamp = (v) => Math.min(999, Math.max(1, parseInt(v) || 1)), opt = (l) => [l.c, l.z].filter(Boolean).join(', ');
let cart = []; const seen = [];
function load() { try { cart = (JSON.parse(localStorage.getItem('siwm-cart')) || []).filter((l) => by(l.id) && l.q > 0); } catch { } }
load();
const sum = () => r2(cart.reduce((a, l) => a + by(l.id).p * l.q, 0)), units = () => cart.reduce((a, l) => a + l.q, 0);
const short = () => P.filter((p) => p.m).map((p) => [p, cart.filter((l) => l.id === p.id).reduce((a, l) => a + l.q, 0)]).filter(([, q]) => q && q < MIN);
const need = () => Object.keys(PAIR).filter((k) => cart.some((l) => l.id === k) && !cart.some((l) => l.id === PAIR[k])).map((k) => by(PAIR[k]));
const ready = () => cart.length > 0 && !short().length && !need().length;
function save() { try { localStorage.setItem('siwm-cart', JSON.stringify(cart)); } catch { } draw(); seen.forEach((f) => f()); }
function add(l) { const x = cart.find((c) => c.id === l.id && c.z === l.z && c.c === l.c); x ? x.q = clamp(x.q + l.q) : cart.push(l); const m = PAIR[l.id]; if (m && !cart.some((c) => c.id === m)) cart.push({ id: m, q: 1, auto: 1 }); save(); }
const Q = (q, id = '') => `<div class="sc-qty"><button type="button" data-d="-1" aria-label="Fewer">−</button><input ${id} type="number" min="1" max="999" value="${q}" aria-label="Quantity"><button type="button" data-d="1" aria-label="More">+</button></div>`;

document.body.insertAdjacentHTML('beforeend', `<dialog id="siwm-cart" aria-labelledby="sc-t"><div class="sc-wrap"><div class="sc-head"><h2 id="sc-t">Your cart</h2><button class="sc-link" data-close>Close</button></div><div class="sc-items"></div><div class="sc-foot"><div class="sc-warn" role="status"></div><div class="sc-sub"><span>Subtotal</span><b></b></div><p style="color:var(--c-mute);font-size:14px">Shipping and tax are worked out at checkout.</p><button class="sc-btn" data-go>Check out</button></div></div></dialog><dialog id="siwm-pick"></dialog>`);
const box = document.getElementById('siwm-cart'), pick = document.getElementById('siwm-pick'), $ = (s) => box.querySelector(s);
function draw() {
  document.querySelectorAll('[data-hook=cart-icon-button]').forEach((b) => { let n = b.querySelector('.siwm-count'); if (!n) { n = document.createElement('span'); n.className = 'siwm-count'; b.append(n); b.tabIndex = 0; } n.textContent = units(); b.setAttribute('aria-label', `Cart, ${units()} items`); });
  $('.sc-items').innerHTML = cart.length ? cart.map((l, i) => { const p = by(l.id); return `<div class="sc-item" data-i="${i}"><img src="/media/${p.i}" alt=""><div><b>${p.n}</b><small>${opt(l) ? opt(l) + ' · ' : ''}${money(p.p)} each</small>${l.auto ? '<small class="sky">Added for your staff with the student books</small>' : ''}<div class="sc-row">${Q(l.q)}<button class="sc-link" data-rm>Remove</button></div></div></div>`; }).join('') : '<p style="padding:32px 0">Your cart is empty.</p>';
  $('.sc-warn').innerHTML = short().map(([p, q]) => `<p>Add ${MIN - q} more of ${p.n} to reach the minimum of ${MIN}.</p>`).join('') + need().map((p) => `<p>Your student books need the matching instructor's book. <button class="sc-link" data-add="${p.id}">Add ${p.n}, ${money(p.p)}</button></p>`).join('');
  $('.sc-sub b').textContent = money(sum()); $('[data-go]').disabled = !ready();
}
const step = (b) => { const n = b.parentNode.querySelector('input'); n.value = clamp(+n.value + +b.dataset.d); return n; };
const setQ = (n) => { cart[n.closest('.sc-item').dataset.i].q = clamp(n.value); save(); };
box.addEventListener('click', (e) => {
  const t = e.target, d = t.closest('[data-d]'), a = t.closest('[data-add]');
  if (t === box || t.closest('[data-close]')) box.close();
  else if (t.closest('[data-go]')) location.href = '/checkout';
  else if (t.closest('[data-rm]')) { cart.splice(t.closest('.sc-item').dataset.i, 1); save(); }
  else if (a) { cart.push({ id: a.dataset.add, q: 1, auto: 1 }); save(); }
  else if (d) setQ(step(d));
});
box.addEventListener('change', (e) => setQ(e.target));
const open = () => { load(); draw(); if (!box.open) box.showModal(); };

// Clothing on the shop page: choose size and color first
function choose(p) {
  const s = (l, o, k) => o ? `<label>${l}<select data-k="${k}">${o.map((x) => `<option>${x}</option>`).join('')}</select></label>` : '';
  pick.innerHTML = `<h2>${p.n}</h2><p style="color:var(--c-sky);margin-top:6px">${money(p.p)}</p>${s('Color', p.c, 'c')}${s('Size', p.z, 'z')}<label>Quantity</label>${Q(1)}<button class="sc-btn" data-ok>Add to Cart</button><button class="sc-link" data-close>Cancel</button>`;
  pick.onclick = (e) => { const d = e.target.closest('[data-d]'), g = (k) => pick.querySelector(`[data-k=${k}]`)?.value; if (d) step(d); else if (e.target === pick || e.target.closest('[data-close]')) pick.close(); else if (e.target.closest('[data-ok]')) { pick.close(); add({ id: p.id, z: g('z'), c: g('c'), q: clamp(pick.querySelector('input').value) }); open(); } };
  pick.showModal();
}

// Original shop and product controls
const find = (el) => P.find((p) => p.u === (el?.getAttribute('href') || '').split('/product-page/')[1]);
document.querySelectorAll('[data-hook=product-item-root]').forEach((el) => {
  const p = [...el.querySelectorAll('a[href*="/product-page/"]')].map(find).find(Boolean); if (!p) return;
  wire(el, p); el.querySelector('[data-hook=product-item-add-to-cart-button]')?.addEventListener('click', () => { if (p.z) return choose(p); add({ id: p.id, q: clamp(el.querySelector('input[type=number]')?.value) }); open(); });
});
function wire(el, p) {
  const n = el.querySelector('input[type=number]'); if (!n) return; n.removeAttribute('disabled'); n.value = p.m ? MIN : 1;
  el.querySelectorAll('[data-hook=counter-plus-button],[data-hook=counter-minus-button]').forEach((b) => { b.disabled = false; b.className = b.className.replace(/\S*--disabled/g, ''); b.addEventListener('click', () => { n.value = clamp(+n.value + (b.name === 'increment' ? 1 : -1)); }); });
}
const page = P.find((p) => location.pathname.replace(/\.html$/, '').endsWith('/product-page/' + p.u)), root = document.querySelector('[data-hook=product-page]');
if (page && root) {
  wire(root, page); const got = {}; const err = document.createElement('p'); err.className = 'siwm-err'; err.setAttribute('role', 'alert');
  const buy = root.querySelector('[data-hook=add-to-cart]'); buy?.before(err);
  root.addEventListener('change', (e) => { if (e.target.type === 'radio') take(e.target.getAttribute('aria-label') || e.target.value); });
  root.addEventListener('click', (e) => { const w = e.target.closest('[data-hook=color-picker-item]')?.querySelector('input'); if (w) { w.checked = true; take(w.getAttribute('aria-label')); }
    const o = e.target.closest('[data-hook=box-selection-option]'); if (o) { const v = o.textContent.trim(); if (page.z?.includes(v)) take(v, o); } });
  function take(v, o) { err.textContent = ''; if (page.c?.includes(v)) got.c = v; if (page.z?.includes(v)) { got.z = v; root.querySelectorAll('.siwm-picked').forEach((x) => x.classList.remove('siwm-picked')); [...root.querySelectorAll('[data-hook=box-selection-option]')].find((x) => x.textContent.trim() === v)?.classList.add('siwm-picked'); } }
  const put = () => { const miss = [page.c && !got.c && 'color', page.z && !got.z && 'size'].filter(Boolean); if (miss.length) { err.textContent = `Please choose a ${miss.join(' and a ')}.`; return false; } add({ id: page.id, ...got, q: clamp(root.querySelector('input[type=number]')?.value) }); return true; };
  buy?.addEventListener('click', () => put() && open());
  root.querySelector('[data-hook=buy-now-button]')?.addEventListener('click', () => { if (put()) ready() ? location.href = '/checkout' : open(); });
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-hook=cart-icon-button]')) { e.preventDefault(); open(); } });
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-hook=cart-icon-button]')) { e.preventDefault(); open(); } });
if (/\/cart-page$/.test(location.pathname)) open();
draw();
return { get cart() { return cart; }, clear() { cart = []; save(); }, by, opt, sum, units, ready, money, r2, open, onChange: (f) => seen.push(f) };
})();
