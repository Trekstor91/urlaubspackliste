/* Packliste – client app (vanilla JS, no build step) */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const appEl = $('.app');
  const CSRF = appEl.dataset.csrf;
  const view = $('#view');
  const nav = $('#trip-nav');
  const drawer = $('#drawer');
  const drawerBody = $('#drawer-body');
  const dialog = $('#dialog');
  const dialogForm = $('#dialog-form');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    me: null, trips: [], trip: null, themes: [], icons: [],
    filter: 'all', search: '', itemId: null, loading: false,
  };

  // ---------------------------------------------------------------- helpers
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const checkSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) % 360; return h; };
  const initials = (s) => String(s).trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || '?';
  const avatar = (name, cls = '') => `<span class="avatar ${cls}" style="--h:${hue(name)}" aria-hidden="true">${esc(initials(name))}</span>`;
  const THEME_ICON = { sea: 'palmtree', sun: 'sun', forest: 'tent', snow: 'mountain-snow', city: 'house', dusk: 'plane' };
  const THEME_NAME = { sea: 'Meer', sun: 'Sonne', forest: 'Wald & Camping', snow: 'Schnee', city: 'Städtetrip', dusk: 'Fernreise' };

  const dFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
  const dFmtY = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
  const wdFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
  const parseD = (s) => (s ? new Date(s + 'T00:00:00') : null);
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const daysBetween = (a, b) => Math.round((b - a) / 86400000);

  function countdown(t) {
    const s = parseD(t.start_date), e = parseD(t.end_date) || s, now = today();
    if (!s) return null;
    const d = daysBetween(now, s);
    if (d > 1) return { text: `noch ${d} Tage`, tone: 'accent' };
    if (d === 1) return { text: 'Morgen geht’s los', tone: 'accent' };
    if (d === 0) return { text: 'Heute geht’s los', tone: 'accent' };
    if (e && daysBetween(now, e) >= 0) return { text: 'Gerade unterwegs', tone: 'ok' };
    return { text: 'Vorbei', tone: '' };
  }

  function dateRange(t) {
    const s = parseD(t.start_date), e = parseD(t.end_date);
    if (!s && !e) return 'Ohne Datum';
    if (s && e) return `${dFmt.format(s)} – ${dFmtY.format(e)}`;
    return dFmtY.format(s || e);
  }

  async function api(action, data = {}) {
    let res;
    try {
      res = await fetch('api.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': CSRF },
        body: JSON.stringify({ action, ...data }),
        credentials: 'same-origin',
      });
    } catch {
      throw new Error('Keine Verbindung zum Server. Prüfe dein Internet und versuche es erneut.');
    }
    let json = {};
    try { json = await res.json(); } catch { /* ignore */ }
    if (res.status === 401) { location.href = 'login.php'; throw new Error('Bitte melde dich erneut an.'); }
    if (!res.ok) throw new Error(json.error || 'Unbekannter Fehler.');
    return json;
  }

  // ---------------------------------------------------------------- toasts
  function toast(msg, { type = 'info', actionLabel, onAction, ms = 3800 } = {}) {
    const el = document.createElement('div');
    el.className = `toast${type === 'error' ? ' toast--error' : ''}`;
    el.innerHTML = `${icon(type === 'error' ? 'circle-alert' : type === 'ok' ? 'check' : 'sparkles')}<span>${esc(msg)}</span>`;
    if (actionLabel) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = actionLabel;
      b.addEventListener('click', () => { onAction?.(); close(); });
      el.append(b);
    }
    $('#toasts').append(el);
    let timer = setTimeout(close, type === 'error' ? 6500 : ms);
    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', () => { timer = setTimeout(close, 1800); });
    function close() { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 230); }
  }
  const fail = (err) => toast(err.message || String(err), { type: 'error' });

  // ---------------------------------------------------------------- stats
  function tripStats(trip) {
    let total = 0, packed = 0;
    for (const c of trip.categories) for (const i of c.items) { total++; if (i.packed) packed++; }
    return { total, packed, pct: total ? Math.round((packed / total) * 100) : 0 };
  }
  const catStats = (c) => ({ total: c.items.length, packed: c.items.filter((i) => i.packed).length });
  function findItem(id) {
    for (const c of state.trip?.categories || []) { const i = c.items.find((x) => x.id === id); if (i) return { item: i, cat: c }; }
    return {};
  }
  function syncNavCounts() {
    if (!state.trip) return;
    const s = tripStats(state.trip);
    const t = state.trips.find((x) => x.id === state.trip.id);
    if (t) { t.total = s.total; t.packed = s.packed; }
    renderNav();
  }

  // ---------------------------------------------------------------- nav
  function renderNav() {
    if (!state.trips.length) {
      nav.innerHTML = '<p class="trip-nav__group">Noch keine Urlaube</p>';
      return;
    }
    const now = today();
    const upcoming = [], past = [];
    for (const t of state.trips) {
      const end = parseD(t.end_date) || parseD(t.start_date);
      (end && end < now ? past : upcoming).push(t);
    }
    upcoming.sort((a, b) => (a.start_date || '9999').localeCompare(b.start_date || '9999'));
    const link = (t) => {
      const pct = t.total ? Math.round((t.packed / t.total) * 100) : 0;
      return `<a class="trip-link" href="#/trip/${t.id}" data-theme="${esc(t.theme)}" ${state.trip?.id === t.id ? 'aria-current="page"' : ''}>
        <span class="trip-link__badge">${icon(THEME_ICON[t.theme] || 'luggage')}</span>
        <span class="trip-link__name">${esc(t.name)}</span>
        <span class="trip-link__meta"><span class="num">${esc(dateRange(t))}</span>
          <span class="trip-link__bar" role="img" aria-label="${pct} Prozent gepackt"><i style="width:${pct}%"></i></span></span>
      </a>`;
    };
    nav.innerHTML =
      (upcoming.length ? `<p class="trip-nav__group">Geplant</p>${upcoming.map(link).join('')}` : '') +
      (past.length ? `<p class="trip-nav__group">Vergangen</p>${past.map(link).join('')}` : '');
  }

  // ---------------------------------------------------------------- views
  function renderEmpty() {
    state.trip = null;
    $('#mobile-title').textContent = 'Packliste';
    view.innerHTML = `
      <section class="empty">
        <div class="empty__art">${icon('luggage')}</div>
        <h1>Wohin geht die nächste Reise?</h1>
        <p>Lege einen Urlaub an, füge Mitreisende wie Laura, Julian und Felix hinzu und sammle alles, was mit muss – von Medikamenten bis zum Sandspielzeug.</p>
        <div class="empty__actions">
          <button class="btn btn--accent btn--lg" type="button" data-action="trip-new">${icon('plus')}<span>Ersten Urlaub anlegen</span></button>
        </div>
      </section>`;
    renderNav();
  }

  function renderTrip({ animate = true } = {}) {
    const t = state.trip;
    if (!t) return renderEmpty();
    $('#mobile-title').textContent = t.name;
    document.title = `${t.name} · Packliste`;
    const persons = t.categories.filter((c) => c.kind === 'person');
    const things = t.categories.filter((c) => c.kind !== 'person');
    const cd = countdown(t);
    const s = parseD(t.start_date), e = parseD(t.end_date);
    const nights = s && e ? daysBetween(s, e) : null;

    // Preserve focus in add-rows across re-renders.
    const focused = document.activeElement?.closest?.('[data-add-cat]')?.dataset.addCat;

    view.innerHTML = `
      <article class="pass" data-theme="${esc(t.theme)}" ${animate ? '' : 'style="animation:none"'}>
        <div class="pass__main">
          <div class="pass__top">
            <span class="chip">${icon(THEME_ICON[t.theme] || 'luggage', 'icon icon--xs')}${esc(THEME_NAME[t.theme] || 'Urlaub')}</span>
            ${cd ? `<span class="chip ${cd.tone ? 'chip--' + cd.tone : ''}">${esc(cd.text)}</span>` : ''}
          </div>
          <h1 class="pass__title">${esc(t.name)}</h1>
          ${t.destination ? `<p class="pass__dest">${icon('map-pin', 'icon icon--sm')}${esc(t.destination)}</p>` : ''}
          <div class="pass__legs">
            <div class="leg"><small>Abreise</small><strong>${s ? `${esc(wdFmt.format(s))}, ${esc(dFmt.format(s))}` : '–'}</strong></div>
            <div class="leg"><small>Rückreise</small><strong>${e ? `${esc(wdFmt.format(e))}, ${esc(dFmt.format(e))}` : '–'}</strong></div>
            ${nights !== null ? `<div class="leg"><small>Nächte</small><strong>${nights}</strong></div>` : ''}
            <div class="leg"><small>Mitreisende</small><strong>${persons.length}</strong></div>
          </div>
          ${t.notes ? `<p class="pass__notes">${esc(t.notes)}</p>` : ''}
          <div class="pass__actions">
            <button class="icon-btn" type="button" data-action="trip-edit" aria-label="Urlaub bearbeiten" title="Urlaub bearbeiten">${icon('pencil')}</button>
          </div>
        </div>
        <div class="pass__stub" id="stub"></div>
      </article>

      <div class="toolbar">
        <div class="search">${icon('search')}<input type="search" id="search" placeholder="Suchen, z. B. „Ladekabel“" value="${esc(state.search)}" aria-label="Einträge durchsuchen"></div>
        <div class="seg" role="group" aria-label="Filter">
          ${[['all', 'Alle'], ['open', 'Offen'], ['packed', 'Gepackt']].map(([k, l]) => `<button type="button" data-filter="${k}" aria-pressed="${state.filter === k}">${l}</button>`).join('')}
        </div>
        <span class="toolbar__spacer"></span>
        <button class="btn btn--sm" type="button" data-action="cat-new" data-kind="thing">${icon('plus', 'icon icon--sm')}<span>Kategorie</span></button>
      </div>

      <div class="section-head"><h2>Mitreisende</h2><span>${plural(persons.length, 'Person', 'Personen')}</span></div>
      <div class="board">${persons.map((c, i) => catHtml(c, i, animate)).join('')}
        <button class="cat cat--new" type="button" data-action="cat-new" data-kind="person" ${animate ? `style="--i:${persons.length}"` : 'style="animation:none"'}>
          <span class="plus">${icon('user')}</span><strong>Person hinzufügen</strong><small>Jede Person bekommt ihre eigene Liste</small>
        </button>
      </div>

      <div class="section-head"><h2>Sachen für alle</h2><span>${plural(things.length, 'Kategorie', 'Kategorien')}</span></div>
      <div class="board">${things.map((c, i) => catHtml(c, i, animate)).join('')}
        <button class="cat cat--new" type="button" data-action="cat-new" data-kind="thing" ${animate ? `style="--i:${things.length}"` : 'style="animation:none"'}>
          <span class="plus">${icon('package')}</span><strong>Kategorie hinzufügen</strong><small>z. B. Spielzeug, Technik, Lebensmittel</small>
        </button>
      </div>`;
    renderStub(false);
    applyFilter();
    renderNav();
    if (focused) $(`[data-add-cat="${focused}"] input`)?.focus();
  }

  function renderStub(celebrateIfDone) {
    const stub = $('#stub');
    if (!stub || !state.trip) return;
    const st = tripStats(state.trip);
    const done = st.total > 0 && st.packed === st.total;
    const prevDone = stub.dataset.done === '1';
    stub.dataset.done = done ? '1' : '0';
    stub.innerHTML = `
      <div>
        <p class="stub__label">Gepackt</p>
        <p class="stub__pct num">${st.pct}<small>%</small></p>
        <p class="stub__count num">${st.packed} von ${plural(st.total, 'Sache', 'Sachen')}</p>
      </div>
      <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${st.pct}" aria-label="Packfortschritt"><i style="width:${st.pct}%"></i></div>
      ${done ? `<span class="stamp${celebrateIfDone && !prevDone ? ' is-new' : ''}">Gepackt</span>` : ''}`;
    if (celebrateIfDone && done && !prevDone) celebrate();
  }

  function catHtml(c, i, animate) {
    const st = catStats(c);
    const done = st.total > 0 && st.packed === st.total;
    const head = c.kind === 'person' ? avatar(c.name) : `<span class="cat__icon">${icon(c.icon)}</span>`;
    return `
      <section class="cat${done ? ' is-done' : ''}" data-cat="${c.id}" style="${animate ? `--i:${i}` : 'animation:none'}" aria-labelledby="cat-h-${c.id}">
        <header class="cat__head">
          ${head}
          <div class="cat__title">
            <h3 id="cat-h-${c.id}">${esc(c.name)}</h3>
            <p data-cat-count>${catCountHtml(st)}</p>
          </div>
          <span class="cat__ring" style="--p:${st.total ? (st.packed / st.total) * 100 : 0}" aria-hidden="true" data-cat-ring ${st.total ? '' : 'hidden'}></span>
          <div class="cat__menu-wrap">
            <button class="icon-btn" type="button" data-action="cat-menu" aria-haspopup="menu" aria-expanded="false" aria-label="Optionen für ${esc(c.name)}">${icon('ellipsis')}</button>
          </div>
        </header>
        <ul class="items">${c.items.map(itemHtml).join('')}</ul>
        ${c.items.length ? '' : `<p class="cat__empty">${c.kind === 'person' ? `Was braucht ${esc(c.name)}?` : 'Noch leer.'} Tippe unten den ersten Eintrag.</p>`}
        <p class="filter-empty" hidden>Nichts passt zum Filter.</p>
        <label class="add-row" data-add-cat="${c.id}">
          ${icon('plus')}<span class="sr-only">Neuer Eintrag für ${esc(c.name)}</span>
          <input type="text" maxlength="150" placeholder="Eintrag hinzufügen …" enterkeyhint="done" autocomplete="off">
        </label>
      </section>`;
  }

  const catCountHtml = (st) => !st.total ? 'Noch keine Einträge' : st.packed === st.total
    ? `${icon('check', 'icon icon--xs')}Alles drin · ${st.total}`
    : `<span class="num">${st.packed}/${st.total}</span> gepackt`;

  function itemHtml(i) {
    const openD = i.details.filter((d) => !d.done).length;
    const meta = [];
    if (i.details.length) meta.push(`<span class="badge${openD && !i.packed ? ' is-open' : ''}" title="${i.details.length} Details, ${openD} offen">${icon('list-checks')}${i.details.length - openD}/${i.details.length}</span>`);
    if (i.notes) meta.push(`<span class="badge" title="Hat eine Notiz">${icon('pencil')}</span>`);
    return `
      <li class="item${i.packed ? ' is-packed' : ''}${state.itemId === i.id ? ' is-selected' : ''}" data-item="${i.id}">
        <button class="pack" type="button" role="checkbox" aria-checked="${i.packed}" aria-label="${esc(i.name)} gepackt" data-action="toggle"><span class="pack__box">${checkSvg}</span></button>
        <button class="item__open" type="button" data-action="item-open" aria-label="${esc(i.name)} – Details öffnen">
          <span class="item__name">${esc(i.name)}</span>
          ${i.quantity ? `<span class="qty">${esc(i.quantity)}×</span>` : ''}
          <span class="item__meta">${meta.join('')}${icon('chevron-right', 'icon item__chev')}</span>
        </button>
      </li>`;
  }

  function refreshItem(item) {
    const li = $(`[data-item="${item.id}"]`);
    if (li) {
      const tmp = document.createElement('template');
      tmp.innerHTML = itemHtml(item).trim();
      const next = tmp.content.firstElementChild;
      // keep checkbox element so the check animation can play
      const oldBox = $('.pack', li);
      oldBox.setAttribute('aria-checked', String(item.packed));
      li.classList.toggle('is-packed', item.packed);
      $('.item__open', li).replaceWith($('.item__open', next));
    }
    const { cat } = findItem(item.id);
    if (cat) refreshCatHead(cat);
    renderStub(true);
    syncNavCounts();
    applyFilter();
  }

  function refreshCatHead(cat) {
    const el = $(`[data-cat="${cat.id}"]`);
    if (!el) return;
    const st = catStats(cat);
    $('[data-cat-count]', el).innerHTML = catCountHtml(st);
    const ring = $('[data-cat-ring]', el);
    ring.style.setProperty('--p', st.total ? (st.packed / st.total) * 100 : 0);
    ring.hidden = !st.total;
    el.classList.toggle('is-done', st.total > 0 && st.packed === st.total);
    $('.cat__empty', el)?.toggleAttribute('hidden', st.total > 0);
  }

  function applyFilter() {
    const q = state.search.trim().toLowerCase();
    for (const c of state.trip?.categories || []) {
      const el = $(`[data-cat="${c.id}"]`);
      if (!el) continue;
      let visible = 0;
      for (const i of c.items) {
        const li = $(`[data-item="${i.id}"]`, el);
        const byFilter = state.filter === 'all' || (state.filter === 'packed' ? i.packed : !i.packed);
        const hay = (i.name + ' ' + (i.notes || '') + ' ' + i.details.map((d) => d.text).join(' ')).toLowerCase();
        const show = byFilter && (!q || hay.includes(q) || c.name.toLowerCase().includes(q));
        li?.classList.toggle('hidden-by-filter', !show);
        if (show) visible++;
      }
      $('.filter-empty', el).hidden = !(c.items.length && !visible);
    }
  }

  // ---------------------------------------------------------------- celebrate
  function celebrate() {
    toast('Alles gepackt – gute Reise!', { type: 'ok' });
    if (reduceMotion) return;
    const wrap = document.createElement('div');
    wrap.className = 'confetti';
    const colors = ['oklch(63% 0.165 38)', 'oklch(57% 0.115 168)', 'oklch(62% 0.12 220)', 'oklch(82% 0.13 80)', 'oklch(55% 0.15 340)'];
    for (let n = 0; n < 90; n++) {
      const i = document.createElement('i');
      i.style.left = Math.random() * 100 + 'vw';
      i.style.background = colors[n % colors.length];
      i.style.setProperty('--x', (Math.random() * 200 - 100) + 'px');
      i.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg');
      i.style.setProperty('--d', (1400 + Math.random() * 1400) + 'ms');
      i.style.animationDelay = Math.random() * 250 + 'ms';
      wrap.append(i);
    }
    document.body.append(wrap);
    setTimeout(() => wrap.remove(), 3200);
  }

  // ---------------------------------------------------------------- routing
  async function route() {
    const m = location.hash.match(/^#\/trip\/(\d+)/);
    closeSidebar();
    if (!m) {
      const pick = pickDefaultTrip();
      if (pick) { history.replaceState(null, '', `#/trip/${pick.id}`); return route(); }
      closeDrawer();
      return renderEmpty();
    }
    const id = Number(m[1]);
    if (state.trip?.id === id) return;
    closeDrawer();
    try {
      const { trip } = await api('trip.get', { id });
      state.trip = trip;
      renderTrip();
      $('#main').focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    } catch (err) {
      fail(err);
      history.replaceState(null, '', '#');
      state.trip = null;
      renderEmpty();
    }
  }

  function pickDefaultTrip() {
    if (!state.trips.length) return null;
    const now = today();
    const upcoming = state.trips
      .filter((t) => { const e = parseD(t.end_date) || parseD(t.start_date); return !e || e >= now; })
      .sort((a, b) => (a.start_date || '9999').localeCompare(b.start_date || '9999'));
    return upcoming[0] || state.trips[0];
  }

  // ---------------------------------------------------------------- item actions
  async function togglePacked(id) {
    const { item } = findItem(id);
    if (!item) return;
    item.packed = !item.packed;
    refreshItem(item);
    if (state.itemId === id) renderDrawer();
    try {
      await api('item.update', { id, packed: item.packed });
    } catch (err) {
      item.packed = !item.packed;
      refreshItem(item);
      if (state.itemId === id) renderDrawer();
      fail(err);
    }
  }

  async function addItem(catId, input) {
    const name = input.value.trim();
    if (!name) return;
    const cat = state.trip.categories.find((c) => c.id === catId);
    input.disabled = true;
    // "3x Socken" / "Socken x3" → quantity
    let qty = null, clean = name;
    const m1 = name.match(/^(\d+)\s*[x×]?\s+(.+)$/i), m2 = name.match(/^(.+?)\s+[x×]\s*(\d+)$/i);
    if (m1) { qty = m1[1]; clean = m1[2]; } else if (m2) { clean = m2[1]; qty = m2[2]; }
    try {
      const { item } = await api('item.create', { category_id: catId, name: clean, quantity: qty });
      cat.items.push(item);
      input.value = '';
      const ul = $(`[data-cat="${catId}"] .items`);
      ul.insertAdjacentHTML('beforeend', itemHtml(item));
      const li = ul.lastElementChild;
      if (!reduceMotion) li.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      refreshCatHead(cat);
      renderStub(false);
      syncNavCounts();
      applyFilter();
    } catch (err) { fail(err); }
    input.disabled = false;
    input.focus();
  }

  // ---------------------------------------------------------------- drawer
  let saveTimer = null;
  function openDrawer(id) {
    state.itemId = id;
    $$('.item.is-selected').forEach((el) => el.classList.remove('is-selected'));
    $(`[data-item="${id}"]`)?.classList.add('is-selected');
    renderDrawer();
    drawer.inert = false;
    drawer.classList.add('is-open');
    // On touch devices don't pop up the keyboard right away.
    const target = matchMedia('(hover: hover)').matches ? '.title-input' : '[data-action="drawer-close"]';
    setTimeout(() => $(target, drawer)?.focus({ preventScroll: true }), reduceMotion ? 0 : 120);
  }

  function closeDrawer() {
    if (!state.itemId) return;
    const prev = state.itemId;
    state.itemId = null;
    drawer.classList.remove('is-open');
    drawer.inert = true;
    $$('.item.is-selected').forEach((el) => el.classList.remove('is-selected'));
    $(`[data-item="${prev}"] .item__open`)?.focus({ preventScroll: true });
  }

  function renderDrawer() {
    const { item, cat } = findItem(state.itemId);
    if (!item) { closeDrawer(); return; }
    const openD = item.details.filter((d) => !d.done).length;
    const crumb = cat.kind === 'person' ? avatar(cat.name, 'avatar--sm') : `<span class="cat__icon">${icon(cat.icon)}</span>`;
    const focusedDetail = document.activeElement?.closest?.('[data-detail]')?.dataset.detail;
    const focusedRole = document.activeElement?.matches?.('[data-detail-text]') ? '[data-detail-text]' : '.pack';
    const addFocused = document.activeElement?.closest?.('[data-add-detail]') != null;
    drawerBody.innerHTML = `
      <div class="drawer__head">
        <span class="drawer__crumb">${crumb}<span>${esc(cat.name)}</span></span>
        <button class="icon-btn" type="button" data-action="drawer-close" aria-label="Schließen (Esc)">${icon('x')}</button>
      </div>
      <div class="drawer__body">
        <textarea class="title-input" id="d-name" rows="1" maxlength="150" aria-label="Name">${esc(item.name)}</textarea>
        <button class="pack-toggle" type="button" role="checkbox" aria-checked="${item.packed}" data-action="drawer-toggle">
          <span class="pack__box">${checkSvg}</span>
          <span>${item.packed ? 'Ist im Koffer' : 'Noch nicht gepackt'}<small>${item.packed ? 'Zum Zurücksetzen antippen' : 'Antippen, sobald es eingepackt ist'}</small></span>
        </button>
        <div class="drawer__row">
          <div class="field" style="margin:0"><label for="d-qty">Menge</label><input id="d-qty" type="text" maxlength="30" value="${esc(item.quantity || '')}" placeholder="z. B. 3" inputmode="text"></div>
          <div class="field" style="margin:0"><label for="d-cat">Kategorie</label>
            <select id="d-cat">${state.trip.categories.map((c) => `<option value="${c.id}" ${c.id === cat.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
          </div>
        </div>
        <section>
          <div class="block-title"><h4>Details</h4><span class="num">${item.details.length ? `${item.details.length - openD} von ${item.details.length} erledigt` : 'Was genau muss mit?'}</span></div>
          <ul class="details">
            ${item.details.map((d) => `
              <li class="detail${d.done ? ' is-done' : ''}" data-detail="${d.id}">
                <button class="pack pack--sm" type="button" role="checkbox" aria-checked="${d.done}" aria-label="${esc(d.text)} erledigt" data-action="detail-toggle"><span class="pack__box">${checkSvg}</span></button>
                <input type="text" value="${esc(d.text)}" maxlength="200" aria-label="Detail bearbeiten" data-detail-text>
                <button class="icon-btn icon-btn--danger" type="button" data-action="detail-delete" aria-label="${esc(d.text)} entfernen">${icon('trash-2', 'icon icon--sm')}</button>
              </li>`).join('')}
            <li><label class="add-row" data-add-detail>${icon('plus')}<span class="sr-only">Neues Detail</span>
              <input type="text" maxlength="200" placeholder="${item.details.length ? 'Weiteres Detail …' : 'z. B. Ibuprofen 400, Nasenspray …'}" enterkeyhint="done" autocomplete="off"></label></li>
          </ul>
        </section>
        <div class="field" style="margin:0">
          <label for="d-notes">Notiz</label>
          <textarea id="d-notes" maxlength="5000" placeholder="Hinweise, Dosierung, wo es liegt …">${esc(item.notes || '')}</textarea>
        </div>
      </div>
      <div class="drawer__foot">
        <span class="save-state" id="save-state"><span class="dot"></span>Gespeichert</span>
        <button class="btn btn--sm btn--ghost" type="button" data-action="item-delete">${icon('trash-2', 'icon icon--sm')}<span>Löschen</span></button>
      </div>`;
    if (focusedDetail) $(`[data-detail="${focusedDetail}"] ${focusedRole}`, drawer)?.focus();
    if (addFocused) $('[data-add-detail] input', drawer)?.focus();
  }

  function setSaving(on) {
    const el = $('#save-state');
    if (!el) return;
    el.classList.toggle('is-saving', on);
    el.lastChild.textContent = on ? 'Speichert …' : 'Gespeichert';
  }

  async function saveItem(patch) {
    const id = state.itemId;
    setSaving(true);
    try {
      const { item } = await api('item.update', { id, ...patch });
      replaceItem(item);
      setSaving(false);
      return item;
    } catch (err) {
      setSaving(false);
      fail(err);
      renderDrawer();
      return null;
    }
  }

  function replaceItem(item) {
    const { cat, item: old } = findItem(item.id);
    if (!cat) return;
    if (cat.id !== item.category_id) {
      cat.items = cat.items.filter((x) => x.id !== item.id);
      state.trip.categories.find((c) => c.id === item.category_id)?.items.push(item);
      renderTrip({ animate: false });
      $(`[data-item="${item.id}"]`)?.classList.add('is-selected');
    } else {
      Object.assign(old, item);
      refreshItem(old);
    }
  }

  drawer.addEventListener('input', (e) => {
    if (e.target.id === 'd-notes') {
      clearTimeout(saveTimer);
      setSaving(true);
      const val = e.target.value;
      saveTimer = setTimeout(() => saveItem({ notes: val }), 650);
    }
  });
  drawer.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'd-qty') saveItem({ quantity: t.value });
    if (t.id === 'd-cat') saveItem({ category_id: Number(t.value) }).then((i) => i && renderDrawer());
    if (t.matches('[data-detail-text]')) {
      const id = Number(t.closest('[data-detail]').dataset.detail);
      if (!t.value.trim()) { deleteDetail(id); return; }
      detailCall('detail.update', { id, text: t.value });
    }
  });
  drawer.addEventListener('focusout', (e) => {
    if (e.target.id === 'd-name') {
      const { item } = findItem(state.itemId);
      const v = e.target.value.trim();
      if (!item) return;
      if (!v) { e.target.value = item.name; toast('Ein Eintrag braucht einen Namen.', { type: 'error' }); return; }
      if (v !== item.name) saveItem({ name: v });
    }
  });
  drawer.addEventListener('keydown', (e) => {
    if (e.target.id === 'd-name' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    if (e.target.matches('[data-add-detail] input') && e.key === 'Enter') {
      e.preventDefault();
      const text = e.target.value.trim();
      if (!text) return;
      e.target.value = '';
      detailCall('detail.create', { item_id: state.itemId, text });
    }
    if (e.target.matches('[data-detail-text]') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  });

  async function detailCall(action, data) {
    setSaving(true);
    try {
      const { item } = await api(action, data);
      if (item) { replaceItem(item); renderDrawer(); }
    } catch (err) { fail(err); renderDrawer(); }
    setSaving(false);
  }
  const deleteDetail = (id) => detailCall('detail.delete', { id });

  // ---------------------------------------------------------------- dialogs
  let dialogSubmit = null;
  function openDialog({ title, lead = '', body, submitLabel = 'Speichern', danger = null, extraFoot = '', onSubmit, onOpen }) {
    dialogForm.innerHTML = `
      <div class="dialog__head"><div style="flex:1"><h2>${esc(title)}</h2>${lead ? `<p>${esc(lead)}</p>` : ''}</div>
        <button class="icon-btn" type="button" data-action="dialog-close" aria-label="Schließen">${icon('x')}</button></div>
      <div class="dialog__body"><div class="alert alert--error" id="dialog-error" role="alert" hidden>${icon('circle-alert')}<p></p></div>${body}</div>
      <div class="dialog__foot">
        ${danger ? `<button class="btn btn--danger" type="button" data-action="dialog-danger">${icon('trash-2', 'icon icon--sm')}<span>${esc(danger.label)}</span></button>` : ''}
        ${extraFoot}
        <button class="btn btn--ghost" type="button" data-action="dialog-close">Abbrechen</button>
        ${submitLabel ? `<button class="btn btn--primary" type="submit" value="ok"><span class="btn__label">${esc(submitLabel)}</span></button>` : ''}
      </div>`;
    dialogSubmit = onSubmit;
    dialog._danger = danger;
    dialog.showModal();
    onOpen?.(dialogForm);
    const first = $('input:not([type=hidden]):not([type=radio]), textarea, select', dialogForm);
    first?.focus();
  }
  function dialogError(msg) {
    const el = $('#dialog-error');
    if (!el) return toast(msg, { type: 'error' });
    el.hidden = !msg;
    $('p', el).textContent = msg || '';
  }
  dialogForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!dialogSubmit) return;
    const btn = $('button[type=submit]', dialogForm);
    btn?.setAttribute('aria-busy', 'true');
    dialogError('');
    try {
      const keepOpen = await dialogSubmit(new FormData(dialogForm), dialogForm);
      if (!keepOpen) dialog.close();
    } catch (err) {
      dialogError(err.message);
    }
    btn?.removeAttribute('aria-busy');
  });
  dialog.addEventListener('close', () => { dialogSubmit = null; });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  function confirmDialog({ title, lead, confirmLabel = 'Löschen' }) {
    return new Promise((resolve) => {
      openDialog({
        title, lead, body: '', submitLabel: null,
        extraFoot: `<button class="btn btn--danger" type="button" data-action="confirm-yes" style="order:3">${icon('trash-2', 'icon icon--sm')}<span>${esc(confirmLabel)}</span></button>`,
      });
      const onClick = (e) => {
        if (e.target.closest('[data-action="confirm-yes"]')) { cleanup(); dialog.close(); resolve(true); }
      };
      const onClose = () => { cleanup(); resolve(false); };
      function cleanup() { dialogForm.removeEventListener('click', onClick); dialog.removeEventListener('close', onClose); }
      dialogForm.addEventListener('click', onClick);
      dialog.addEventListener('close', onClose, { once: true });
      setTimeout(() => $('[data-action="confirm-yes"]', dialogForm)?.focus(), 0);
    });
  }

  function tripDialog(trip = null) {
    const t = trip || { name: '', destination: '', start_date: '', end_date: '', notes: '', theme: 'sea' };
    const copyOpts = state.trips.map((x) => `<option value="${x.id}">${esc(x.name)} (${x.total} Sachen)</option>`).join('');
    openDialog({
      title: trip ? 'Urlaub bearbeiten' : 'Neuer Urlaub',
      lead: trip ? '' : 'Name und Zeitraum reichen für den Anfang.',
      submitLabel: trip ? 'Speichern' : 'Urlaub anlegen',
      danger: trip ? { label: 'Löschen' } : null,
      extraFoot: trip ? `<button class="btn btn--ghost" type="button" data-action="trip-reset">${icon('list-checks', 'icon icon--sm')}<span>Häkchen zurücksetzen</span></button>` : '',
      body: `
        <div class="field"><label for="t-name">Name</label><input id="t-name" name="name" required maxlength="150" value="${esc(t.name)}" placeholder="z. B. Sommer an der Ostsee"></div>
        <div class="field"><label for="t-dest">Reiseziel</label><input id="t-dest" name="destination" maxlength="150" value="${esc(t.destination || '')}" placeholder="z. B. Usedom"></div>
        <div class="grid-2">
          <div class="field"><label for="t-start">Abreise</label><input id="t-start" name="start_date" type="date" value="${esc(t.start_date || '')}"></div>
          <div class="field"><label for="t-end">Rückreise</label><input id="t-end" name="end_date" type="date" value="${esc(t.end_date || '')}"></div>
        </div>
        <div class="field"><span class="label" id="t-theme-l">Stimmung</span>
          <div class="theme-pick" role="radiogroup" aria-labelledby="t-theme-l">
            ${state.themes.map((th) => `<label data-theme="${th}" title="${esc(THEME_NAME[th])}"><input type="radio" name="theme" value="${th}" ${th === t.theme ? 'checked' : ''} aria-label="${esc(THEME_NAME[th])}"><span>${icon('check')}</span></label>`).join('')}
          </div>
        </div>
        ${!trip && copyOpts ? `<div class="field"><label for="t-copy">Liste übernehmen von</label>
          <select id="t-copy" name="copy_from"><option value="">Leer starten</option>${copyOpts}</select>
          <p class="field__hint">Übernimmt Kategorien, Einträge und Details – alle Häkchen starten leer.</p></div>` : ''}
        <div class="field"><label for="t-notes">Notizen</label><textarea id="t-notes" name="notes" maxlength="5000" placeholder="Unterkunft, Check-in, Wichtiges …">${esc(t.notes || '')}</textarea></div>`,
      onSubmit: async (fd) => {
        const data = Object.fromEntries(fd);
        if (!data.name.trim()) throw new Error('Bitte gib dem Urlaub einen Namen.');
        if (data.start_date && data.end_date && data.end_date < data.start_date) throw new Error('Die Rückreise liegt vor der Abreise.');
        if (trip) {
          const res = await api('trip.update', { id: trip.id, ...data });
          state.trip = res.trip; state.trips = res.trips;
          renderTrip({ animate: false });
          toast('Urlaub gespeichert', { type: 'ok' });
        } else {
          const res = await api('trip.create', data);
          state.trips = res.trips; state.trip = res.trip;
          history.pushState(null, '', `#/trip/${res.trip.id}`);
          renderTrip();
          toast(`„${res.trip.name}“ angelegt`, { type: 'ok' });
        }
      },
    });
    dialog._dangerHandler = async () => {
      const ok = await confirmDialog({ title: `„${trip.name}“ löschen?`, lead: 'Alle Kategorien, Einträge und Details dieses Urlaubs werden endgültig gelöscht.', confirmLabel: 'Urlaub löschen' });
      if (!ok) return;
      try {
        const res = await api('trip.delete', { id: trip.id });
        state.trips = res.trips; state.trip = null;
        closeDrawer();
        history.replaceState(null, '', '#');
        route();
        toast('Urlaub gelöscht');
      } catch (err) { fail(err); }
    };
  }

  const THING_SUGGEST = ['Spielzeug', 'Technik', 'Lebensmittel', 'Kleidung', 'Kulturbeutel', 'Reiseapotheke', 'Dokumente', 'Strand', 'Auto', 'Haushalt'];
  const SUGGEST_ICON = { Spielzeug: 'gamepad-2', Technik: 'laptop', Lebensmittel: 'apple', Kleidung: 'shirt', Kulturbeutel: 'bath', Reiseapotheke: 'pill', Dokumente: 'tag', Strand: 'umbrella', Auto: 'car', Haushalt: 'house' };

  function categoryDialog(cat = null, kind = 'thing') {
    const c = cat || { name: '', kind, icon: kind === 'person' ? 'user' : 'package' };
    const used = new Set(state.trip.categories.map((x) => x.name.toLowerCase()));
    openDialog({
      title: cat ? 'Kategorie bearbeiten' : (c.kind === 'person' ? 'Person hinzufügen' : 'Kategorie hinzufügen'),
      submitLabel: cat ? 'Speichern' : 'Hinzufügen',
      danger: cat ? { label: 'Löschen' } : null,
      body: `
        <div class="field"><span class="label">Art</span>
          <div class="kind-pick" role="radiogroup">
            <label><input type="radio" name="kind" value="person" ${c.kind === 'person' ? 'checked' : ''}><span>${icon('user')}<span><strong>Person</strong><small>Mitreisende</small></span></span></label>
            <label><input type="radio" name="kind" value="thing" ${c.kind !== 'person' ? 'checked' : ''}><span>${icon('package')}<span><strong>Sache</strong><small>Für alle</small></span></span></label>
          </div>
        </div>
        <div class="field"><label for="c-name">Name</label><input id="c-name" name="name" maxlength="100" value="${esc(c.name)}" placeholder="${c.kind === 'person' ? 'z. B. Laura' : 'z. B. Technik'}" required autocomplete="off">
          <div class="suggest" data-suggest ${c.kind === 'person' || cat ? 'hidden' : ''}>${THING_SUGGEST.filter((s) => !used.has(s.toLowerCase())).map((s) => `<button type="button" data-suggest-val="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        </div>
        <div class="field" data-icon-field ${c.kind === 'person' ? 'hidden' : ''}><span class="label">Symbol</span>
          <div class="icon-pick" role="radiogroup" aria-label="Symbol">
            ${state.icons.map((ic) => `<label title="${ic}"><input type="radio" name="icon" value="${ic}" ${ic === c.icon ? 'checked' : ''} aria-label="${ic}"><span>${icon(ic)}</span></label>`).join('')}
          </div>
        </div>`,
      onOpen: (form) => {
        form.addEventListener('change', (e) => {
          if (e.target.name === 'kind') {
            const person = e.target.value === 'person';
            $('[data-icon-field]', form).hidden = person;
            if (!cat) $('[data-suggest]', form).hidden = person;
            $('#c-name', form).placeholder = person ? 'z. B. Laura' : 'z. B. Technik';
          }
        });
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-suggest-val]');
          if (!b) return;
          $('#c-name', form).value = b.dataset.suggestVal;
          const ic = SUGGEST_ICON[b.dataset.suggestVal];
          const r = ic && $(`input[name=icon][value="${ic}"]`, form);
          if (r) r.checked = true;
        });
      },
      onSubmit: async (fd) => {
        const data = Object.fromEntries(fd);
        if (!data.name?.trim()) throw new Error('Bitte gib einen Namen ein.');
        if (data.kind === 'person') data.icon = 'user';
        if (cat) {
          const { category } = await api('category.update', { id: cat.id, ...data });
          Object.assign(cat, { name: category.name, kind: category.kind, icon: category.icon });
        } else {
          const { category } = await api('category.create', { trip_id: state.trip.id, ...data });
          state.trip.categories.push(category);
        }
        renderTrip({ animate: false });
        if (!cat) {
          const el = $(`[data-cat="${state.trip.categories.at(-1).id}"]`);
          el?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
          $('.add-row input', el)?.focus({ preventScroll: true });
        }
      },
    });
    dialog._dangerHandler = async () => {
      const ok = await confirmDialog({ title: `„${cat.name}“ löschen?`, lead: `${plural(cat.items.length, 'Eintrag', 'Einträge')} mit allen Details werden ebenfalls gelöscht.`, confirmLabel: 'Kategorie löschen' });
      if (!ok) return;
      try {
        await api('category.delete', { id: cat.id });
        state.trip.categories = state.trip.categories.filter((x) => x.id !== cat.id);
        if (state.itemId && !findItem(state.itemId).item) closeDrawer();
        renderTrip({ animate: false });
        syncNavCounts();
        toast(`„${cat.name}“ gelöscht`);
      } catch (err) { fail(err); }
    };
  }

  function passwordDialog() {
    openDialog({
      title: 'Passwort ändern',
      submitLabel: 'Passwort ändern',
      body: `
        <div class="field"><label for="p-cur">Aktuelles Passwort</label><input id="p-cur" name="current" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="p-new">Neues Passwort</label><input id="p-new" name="new" type="password" autocomplete="new-password" minlength="8" required><p class="field__hint">Mindestens 8 Zeichen.</p></div>
        <div class="field"><label for="p-new2">Neues Passwort wiederholen</label><input id="p-new2" name="new2" type="password" autocomplete="new-password" required></div>`,
      onSubmit: async (fd) => {
        const d = Object.fromEntries(fd);
        if (d.new !== d.new2) throw new Error('Die neuen Passwörter stimmen nicht überein.');
        await api('me.password', d);
        toast('Passwort geändert', { type: 'ok' });
      },
    });
  }

  async function usersDialog() {
    let users;
    try { ({ users } = await api('users.list')); } catch (err) { return fail(err); }
    const list = () => users.map((u) => `
      <li data-user="${u.id}">
        ${avatar(u.display_name)}
        <span class="meta"><strong>${esc(u.display_name)}</strong><small>@${esc(u.username)}${u.is_admin ? ' · Admin' : ''}</small></span>
        <button class="icon-btn" type="button" data-action="user-pw" aria-label="Passwort für ${esc(u.display_name)} neu setzen" title="Passwort neu setzen">${icon('key-round')}</button>
        ${u.is_admin ? '' : `<button class="icon-btn icon-btn--danger" type="button" data-action="user-del" aria-label="${esc(u.display_name)} löschen" title="Löschen">${icon('trash-2')}</button>`}
      </li>`).join('');
    openDialog({
      title: 'Benutzer',
      lead: 'Alle Benutzer sehen und bearbeiten dieselben Urlaube.',
      submitLabel: 'Benutzer anlegen',
      body: `
        <ul class="user-list" id="user-list">${list()}</ul>
        <h3 class="divider-title">Neuen Benutzer anlegen</h3>
        <div class="grid-2">
          <div class="field"><label for="u-name">Anzeigename</label><input id="u-name" name="display_name" maxlength="100" placeholder="z. B. Laura" autocomplete="off"></div>
          <div class="field"><label for="u-user">Benutzername</label><input id="u-user" name="username" maxlength="60" autocapitalize="off" autocomplete="off" placeholder="z. B. laura"></div>
        </div>
        <div class="field"><label for="u-pw">Startpasswort</label><input id="u-pw" name="password" type="text" minlength="8" autocomplete="off" placeholder="Mindestens 8 Zeichen"><p class="field__hint">Gib es der Person weiter – sie kann es danach selbst ändern.</p></div>`,
      onOpen: (form) => {
        form.addEventListener('click', async (e) => {
          const li = e.target.closest('[data-user]');
          if (!li) return;
          const u = users.find((x) => x.id === Number(li.dataset.user));
          if (e.target.closest('[data-action="user-del"]')) {
            if (!window.confirm(`${u.display_name} wirklich löschen? Die Urlaube bleiben erhalten.`)) return;
            try { ({ users } = await api('users.delete', { id: u.id })); $('#user-list').innerHTML = list(); toast(`${u.display_name} gelöscht`); } catch (err) { dialogError(err.message); }
          }
          if (e.target.closest('[data-action="user-pw"]')) {
            const pw = window.prompt(`Neues Passwort für ${u.display_name} (mind. 8 Zeichen):`);
            if (!pw) return;
            try { ({ users } = await api('users.update', { id: u.id, password: pw })); toast('Passwort neu gesetzt', { type: 'ok' }); } catch (err) { dialogError(err.message); }
          }
        });
      },
      onSubmit: async (fd, form) => {
        const d = Object.fromEntries(fd);
        if (!d.display_name.trim() || !d.username.trim()) throw new Error('Bitte Anzeigename und Benutzername ausfüllen.');
        ({ users } = await api('users.create', d));
        $('#user-list').innerHTML = list();
        form.reset();
        $('#u-name', form).focus();
        toast(`${d.display_name} angelegt`, { type: 'ok' });
        return true; // keep dialog open
      },
    });
  }

  // ---------------------------------------------------------------- menus
  let openMenuEl = null;
  function closeMenu() {
    if (!openMenuEl) return;
    openMenuEl.trigger.setAttribute('aria-expanded', 'false');
    if (openMenuEl.temp) openMenuEl.menu.remove(); else openMenuEl.menu.hidden = true;
    openMenuEl = null;
  }
  function toggleUserMenu(btn) {
    if (openMenuEl?.trigger === btn) return closeMenu();
    closeMenu();
    const menu = $('#user-menu');
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    openMenuEl = { menu, trigger: btn };
    $('button', menu)?.focus();
  }
  function openCatMenu(btn) {
    if (openMenuEl?.trigger === btn) return closeMenu();
    closeMenu();
    const catId = Number(btn.closest('[data-cat]').dataset.cat);
    const cat = state.trip.categories.find((c) => c.id === catId);
    const st = catStats(cat);
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = `
      <button role="menuitem" type="button" data-cat-act="edit">${icon('pencil')}Bearbeiten</button>
      <button role="menuitem" type="button" data-cat-act="all" ${!st.total || st.packed === st.total ? 'hidden' : ''}>${icon('check')}Alle als gepackt markieren</button>
      <button role="menuitem" type="button" data-cat-act="none" ${!st.packed ? 'hidden' : ''}>${icon('list-checks')}Häkchen entfernen</button>
      <hr>
      <button role="menuitem" type="button" class="is-danger" data-cat-act="delete">${icon('trash-2')}Löschen</button>`;
    btn.parentElement.append(menu);
    btn.setAttribute('aria-expanded', 'true');
    openMenuEl = { menu, trigger: btn, temp: true };
    $('button:not([hidden])', menu).focus();
    menu.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-cat-act]')?.dataset.catAct;
      if (!act) return;
      closeMenu();
      if (act === 'edit') categoryDialog(cat);
      if (act === 'delete') { categoryDialog(cat); dialog._dangerHandler(); }
      if (act === 'all' || act === 'none') {
        const target = act === 'all';
        const changed = cat.items.filter((i) => i.packed !== target);
        changed.forEach((i) => { i.packed = target; refreshItem(i); });
        try { await Promise.all(changed.map((i) => api('item.update', { id: i.id, packed: target }))); }
        catch (err) { fail(err); }
      }
    });
  }

  // ---------------------------------------------------------------- sidebar (mobile)
  function openSidebar() { appEl.classList.add('sidebar-open'); $('.scrim').hidden = false; $('.sidebar__close').focus(); }
  function closeSidebar() { appEl.classList.remove('sidebar-open'); $('.scrim').hidden = true; }

  // ---------------------------------------------------------------- global events
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-action], [data-filter]');
    if (openMenuEl && !e.target.closest('.menu') && t !== openMenuEl.trigger) closeMenu();
    if (!t) return;
    if (t.dataset.filter) {
      state.filter = t.dataset.filter;
      $$('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === t)));
      applyFilter();
      return;
    }
    const a = t.dataset.action;
    const itemId = Number(t.closest('[data-item]')?.dataset.item);
    switch (a) {
      case 'trip-new': closeSidebar(); tripDialog(); break;
      case 'trip-edit': tripDialog(state.trip); break;
      case 'trip-reset': {
        dialog.close();
        try {
          const res = await api('trip.reset', { id: state.trip.id });
          state.trip = res.trip; state.trips = res.trips;
          renderTrip({ animate: false });
          toast('Alle Häkchen zurückgesetzt');
        } catch (err) { fail(err); }
        break;
      }
      case 'cat-new': categoryDialog(null, t.dataset.kind); break;
      case 'cat-menu': openCatMenu(t); break;
      case 'toggle': togglePacked(itemId); break;
      case 'item-open': state.itemId === itemId && drawer.classList.contains('is-open') ? closeDrawer() : openDrawer(itemId); break;
      case 'drawer-close': closeDrawer(); break;
      case 'drawer-toggle': togglePacked(state.itemId); break;
      case 'detail-toggle': {
        const li = t.closest('[data-detail]');
        const done = t.getAttribute('aria-checked') !== 'true';
        t.setAttribute('aria-checked', String(done));
        li.classList.toggle('is-done', done);
        detailCall('detail.update', { id: Number(li.dataset.detail), done });
        break;
      }
      case 'detail-delete': deleteDetail(Number(t.closest('[data-detail]').dataset.detail)); break;
      case 'item-delete': {
        const { item, cat } = findItem(state.itemId);
        if (!item) break;
        try {
          await api('item.delete', { id: item.id });
          cat.items = cat.items.filter((x) => x.id !== item.id);
          closeDrawer();
          $(`[data-item="${item.id}"]`)?.remove();
          refreshCatHead(cat); renderStub(false); syncNavCounts(); applyFilter();
          toast(`„${item.name}“ gelöscht`, {
            actionLabel: 'Rückgängig',
            onAction: async () => {
              try {
                const { item: re } = await api('item.create', { category_id: cat.id, name: item.name, quantity: item.quantity });
                let restored = re;
                if (item.notes || item.packed) ({ item: restored } = await api('item.update', { id: re.id, notes: item.notes, packed: item.packed }));
                for (const d of item.details) ({ item: restored } = await api('detail.create', { item_id: re.id, text: d.text }));
                cat.items.push(restored);
                renderTrip({ animate: false });
                syncNavCounts();
              } catch (err) { fail(err); }
            },
          });
        } catch (err) { fail(err); }
        break;
      }
      case 'dialog-close': dialog.close(); break;
      case 'dialog-danger': dialog._dangerHandler?.(); break;
      case 'user-menu': toggleUserMenu(t); break;
      case 'password': closeMenu(); passwordDialog(); break;
      case 'users': closeMenu(); usersDialog(); break;
      case 'sidebar-open': openSidebar(); break;
      case 'sidebar-close': closeSidebar(); break;
    }
  });

  view.addEventListener('keydown', (e) => {
    const row = e.target.closest('[data-add-cat]');
    if (row && e.key === 'Enter') { e.preventDefault(); addItem(Number(row.dataset.addCat), e.target); }
    if (row && e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
  });
  view.addEventListener('input', (e) => {
    if (e.target.id === 'search') { state.search = e.target.value; applyFilter(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (openMenuEl) { const tr = openMenuEl.trigger; closeMenu(); tr.focus(); return; }
      if (dialog.open) return;
      if (drawer.classList.contains('is-open')) { closeDrawer(); return; }
      if (appEl.classList.contains('sidebar-open')) closeSidebar();
    }
    if (e.key === '/' && !e.target.closest('input, textarea, select') && !dialog.open) {
      const s = $('#search'); if (s) { e.preventDefault(); s.focus(); }
    }
  });

  window.addEventListener('hashchange', route);

  // ---------------------------------------------------------------- boot
  (async () => {
    try {
      const data = await api('bootstrap');
      Object.assign(state, { me: data.me, trips: data.trips, themes: data.themes, icons: data.icons });
      $$('.avatar[data-name]').forEach((el) => { el.style.setProperty('--h', hue(el.dataset.name)); el.textContent = initials(el.dataset.name); });
      renderNav();
      await route();
      if (new URLSearchParams(location.search).get('welcome')) {
        toast('Alles eingerichtet – viel Spaß beim Packen!', { type: 'ok' });
        history.replaceState(null, '', location.pathname + location.hash);
      }
    } catch (err) {
      view.innerHTML = `<section class="empty"><div class="empty__art">${icon('circle-alert')}</div><h1>Das hat nicht geklappt</h1><p>${esc(err.message)}</p>
        <div class="empty__actions"><button class="btn btn--primary" type="button" onclick="location.reload()">Erneut versuchen</button></div></section>`;
      nav.innerHTML = '';
    }
  })();
})();
