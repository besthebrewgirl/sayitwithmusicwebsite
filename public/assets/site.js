// Behaviour for the rebuilt pages. Dropdown menus work from CSS alone.
document.addEventListener('click', (e) => {
  const q = e.target.closest('.wixui-accordion__item button[aria-controls]');
  if (q) {
    const item = q.closest('.wixui-accordion__item'), open = q.getAttribute('aria-expanded') !== 'true';
    for (const other of item.parentElement.querySelectorAll('.siwm-open')) if (other !== item) toggle(other, false);
    toggle(item, open);
  }
});
function toggle(item, open) {
  item.classList.toggle('siwm-open', open);
  item.querySelector('button[aria-controls]').setAttribute('aria-expanded', open);
}

// Phone menu
document.querySelectorAll('.wixui-hamburger-open-button').forEach((btn, i) => {
  const panel = document.querySelectorAll('[data-part="hamburger-overlay"]')[i];
  if (btn && panel) {
    const inner = panel.querySelector('[data-animation-name]');
    const set = (on) => { panel.classList.toggle('siwm-menu-open', on); for (const x of [panel, inner]) if (x) { x.dataset.animationName = 'revealFromRight'; x.dataset.animationState = on ? 'enterDone' : 'exitDone'; } panel.dataset.visible = on; btn.setAttribute('aria-expanded', on); document.documentElement.style.overflow = on ? 'hidden' : ''; if (on) panel.querySelector('a,button')?.focus(); else btn.focus(); };
    // The old menu drew its links with a script, so build them from the main menu.
    const list = document.createElement('nav'); list.className = 'siwm-phone-menu'; list.setAttribute('aria-label', 'Phone menu');
    const seen = new Set();
    document.querySelectorAll('nav[data-hook=menu-root] > ul > li').forEach((li) => {
      const name = li.querySelector('[data-part=menu-item-link]')?.textContent.trim(); if (!name || seen.has(name)) return; seen.add(name);
      const top = li.querySelector('[data-part=menu-item-link]'), subs = [...li.querySelectorAll('a[data-part=dropdown-item]')].filter((x) => x.getAttribute('href'));
      const link = (x) => { const n = document.createElement('a'); n.href = x.getAttribute('href') || '#'; n.textContent = x.textContent.trim(); return n; };
      if (!subs.length) return list.append(link(top));
      const d = document.createElement('details'), t = document.createElement('summary'); t.textContent = top.textContent.trim(); d.append(t);
      const had = new Set(); if (top.getAttribute('href')) subs.unshift(top); subs.forEach((x) => { const k = x.getAttribute('href') + x.textContent.trim(); if (!had.has(k)) { had.add(k); d.append(link(x)); } }); list.append(d);
    });
    (inner || panel).append(list);
    btn.addEventListener('click', (e) => { e.preventDefault(); set(true); });
    panel.addEventListener('click', (e) => {
      if (e.target.closest('.wixui-hamburger-close-button,[data-part*="close"]') || !e.target.closest('nav,li,a,button,.wixui-hamburger-menu-container,[data-animation-name=revealFromRight] .siwm-phone-menu') && e.target.matches('.wixui-hamburger-overlay,[data-part=hamburger-overlay]')) set(false);
      const a = e.target.closest('.wixui-vertical-menu__arrow'); if (a) { e.preventDefault(); const li = a.closest('li'); li.classList.toggle('siwm-sub-open'); }
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('siwm-menu-open')) set(false); });
  }
});

// Help Desk: same questions and destinations as the original
{
  const panel = document.getElementById('siwm-directory-panel'), launch = document.getElementById('siwm-directory-launcher');
  const offer = (n) => `Here's what we offer for ${n}:`, info = (n) => `Here's our ${n} info:`;
  const T = [
    ['price', 'booking-page', 'For pricing, request a quote here:', 'Request a Quote', 'price,cost,quote,rate,how much,fee,pricing,expensive,afford'],
    ['books', 'shop', 'You can get the books here:', 'Go to Shop', 'buy,purchase,order,shop,sel book,sel books'],
    ['donate', 'donate', 'To help a student have the experience, donate here:', 'Donate', 'donate,donation,give,giving,sponsor,help a student,contribute'],
    ['', 'psychofmusic', 'Our keynotes and assemblies are covered here:', 'View Keynotes', 'assembly,assemblies,keynote,keynotes,speaker,speaking event,motivational talk,psychology of music'],
    ['', 'selbooks', "Here's more on the SEL Books and what's inside them:", 'SEL Books', 'psychological effects of music,social-emotional,social emotional learning'],
    ['', 'alternativeschoolinfo', offer('alternative schools'), 'Alternative School Info', 'alternative school'],
    ['', 'charterschoolinfo', offer('charter schools'), 'Charter School Info', 'charter school'],
    ['', 'montessorischoolinfo', offer('Montessori schools'), 'Montessori Info', 'montessori'],
    ['', 'schoolinfo', offer('schools'), 'School Info', 'school,k-12,elementary,middle school,high school'],
    ['', 'army', offer('Army installations'), 'Army Info', 'army'], ['', 'navy', offer('Navy installations'), 'Navy Info', 'navy'],
    ['', 'marines', offer('Marine installations'), 'Marines Info', 'marine,marines'], ['', 'airforcebase', offer('Air Force bases'), 'Air Force Info', 'air force'],
    ['', 'nationalguard', offer('the National Guard'), 'National Guard Info', 'national guard'],
    ['', 'military', offer('military communities'), 'Military Programs', 'military,base,installation,service member,armed forces'],
    ['', 'faithbasedinfo', offer('churches and faith-based groups'), 'Faith-Based Info', 'church,faith-based,faith based,ministry'],
    ['', 'non-profits', offer('non-profits'), 'Non-Profit Info', 'non-profit,nonprofit,non profit'],
    ['', 'boysandgirlsclub', offer('Boys and Girls Clubs'), 'Boys & Girls Club Info', 'boys and girls club,boys & girls club'],
    ['', 'ymca', offer('the YMCA'), 'YMCA Info', 'ymca'], ['', 'campusactivitiesinfo', offer('colleges and campus activities'), 'Campus Info', 'college,campus,university'],
    ['', 'juvenilejustice-ovr-info', offer('juvenile justice programs'), 'Juvenile Justice Info', 'juvenile justice,juvenile,ovr'],
    ['', 'info-mentalhealth-wellness', offer('mental health and wellness programs'), 'Mental Health & Wellness Info', 'mental health,wellness'],
    ['', 'recoveryinfo', offer('recovery programs'), 'Recovery Info', 'recovery'], ['', 'treatmentinfo', offer('treatment programs'), 'Treatment Info', 'treatment'],
    ['', 'preventioninfo', offer('prevention programs'), 'Prevention Info', 'prevention'], ['', 'seniorcitizeninfo', offer('senior citizens'), 'Senior Citizens Info', 'senior citizen,senior center,elderly'],
    ['', 'fostercare', offer('foster care programs'), 'Foster Care Info', 'foster care,foster youth'],
    ['', 'learninganddevelopmentinfo', offer('corporate learning & development'), 'L&D Info', 'learning and development,corporate training,l&d'],
    ['', 'info-professional-development', offer('professional development'), 'Professional Development Info', 'professional development,staff training,pd day'],
    ['', '21stcclcinfo', info('21st CCLC program'), '21st CCLC Info', '21st cclc,21cclc'], ['', 'asesinfo', info('ASES program'), 'ASES Info', 'ases'], ['', 'elopinfo', info('ELOP program'), 'ELOP Info', 'elop'],
    ['', 'gearup', info('GEAR UP program'), 'GEAR UP Info', 'gear up'], ['', 'prop28info', info('Prop 28 program'), 'Prop 28 Info', 'prop 28,prop28'], ['', 'talentsearch', info('Talent Search program'), 'Talent Search Info', 'talent search'],
    ['', 'trio', info('TRIO program'), 'TRIO Info', 'trio'], ['', 'upwardbound', info('Upward Bound program'), 'Upward Bound Info', 'upward bound'], ['', 'ronald-mcnair-program', info('Ronald McNair Program'), 'Ronald McNair Info', 'mcnair'],
    ['', 'sssinfo', info('Student Support Services'), 'SSS Info', 'student support services'], ['', 'summerbridge', info('Summer Bridge program'), 'Summer Bridge Info', 'summer bridge'], ['', 'samhsainfo', info('SAMHSA-aligned program'), 'SAMHSA Info', 'samhsa'],
    ['', 'boostprograminfo', info('Boost Program'), 'Boost Program Info', 'boost program'], ['', 'educational-opportunity-centers', info('Educational Opportunity Centers'), 'EOC Info', 'educational opportunity center'],
    ['', 'about', 'You can learn more about who we are here:', 'About Us', 'about you,who are you,your story,your mission,about say it with music,who is say it with music'],
    ['', 'media', 'You can watch our videos here:', 'Watch Videos', 'video,videos,watch'], ['', 'clients', "You can see the impact we've made here:", 'View Impact', 'impact,testimonial,results,success stor,case stud'],
    ['unsure', 'contact-us', 'You can reach our team directly here:', 'Contact Us', 'contact,phone number,email you,reach you,get in touch,person'],
    ['', 'programs', 'You can explore all our programs here:', 'View Programs', 'steam,team building,career path,our programs,what programs'],
    ['info', 'inforequest', 'For program information, send us a request here:', 'Request Information', 'info,information,program,learn more'],
  ].map(([intent, page, text, label, words]) => ({ intent, page, text, label, words: words.split(',') }));
  if (panel && launch) {
    const log = document.getElementById('siwm-directory-messages'), input = document.getElementById('siwm-directory-input');
    const say = (who, text, t) => { const d = document.createElement('div'); d.className = `siwm-msg ${who}`; d.textContent = text; if (t) { const a = document.createElement('a'); a.className = 'siwm-link-btn'; a.href = `/${t.page}`; a.textContent = t.label; d.append(document.createElement('br'), a); } log.append(d); log.scrollTop = log.scrollHeight; };
    const answer = (t) => t ? say('bot', t.text, t) : say('bot', "I'm not sure about that one. Our team can help you here:", T.find((x) => x.intent === 'unsure'));
    const find = (q) => { // the longest matching phrase wins, matched on whole words
      let best, n = 0; const s = q.toLowerCase();
      for (const t of T) for (const w of t.words) if (w.length > n && new RegExp(`(^|\\W)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(s)) { best = t; n = w.length; }
      return best;
    };
    const open = (on) => { panel.classList.toggle('open', on); launch.setAttribute('aria-expanded', on); if (on) { if (!log.children.length) say('bot', 'Hi! What can I help you find today?'); input.focus(); } };
    launch.addEventListener('click', () => open(!panel.classList.contains('open')));
    document.getElementById('siwm-directory-close').addEventListener('click', () => { open(false); launch.focus(); });
    panel.addEventListener('click', (e) => { const b = e.target.closest('.siwm-qa-btn'); if (b) { say('user', b.textContent); answer(T.find((t) => t.intent === b.dataset.intent)); } });
    const send = () => { const q = input.value.trim(); if (!q) return; input.value = ''; say('user', q); answer(find(q)); };
    document.getElementById('siwm-directory-send').addEventListener('click', send);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  }
}

// On phones and tablets, embedded sections grow to show everything in them
{
  const small = matchMedia('(max-width:1000px)');
  const fit = (f) => {
    const slot = f.parentElement; if (!small.matches) { slot.style.removeProperty('height'); return; }
    let d; try { d = f.contentDocument; } catch { return; } // forms and calendars from other sites size themselves
    const main = d?.querySelector('#main, main'); if (!main || f.offsetHeight < 80) return;
    const need = Math.ceil(main.getBoundingClientRect().bottom + (d.defaultView?.scrollY || 0));
    if (need > 80 && Math.abs(need - slot.offsetHeight) > 4) slot.style.setProperty('height', need + 'px', 'important');
  };
  const all = () => document.querySelectorAll('iframe[src*="/embeds/"], iframe[src^="embeds/"]').forEach(fit);
  document.querySelectorAll('iframe').forEach((f) => f.addEventListener('load', () => { fit(f); setTimeout(() => fit(f), 600); }));
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(all, 150); }); all(); addEventListener('load', all);
}

// Buttons inside embedded sections ask the page to move on
addEventListener('message', (e) => {
  if (![...document.querySelectorAll('iframe')].some((f) => f.contentWindow === e.source && /\/embeds\//.test(f.src))) return;
  const to = { shop: '/shop', quote: '/booking-page' }[e.data?.type === 'siwmNav' && e.data.target];
  if (to) location.href = to;
});
