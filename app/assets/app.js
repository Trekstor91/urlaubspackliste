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
    filter: 'all', search: '', itemId: null, loading: false, docKinds: {}, view: null, routeLoading: null,
  };

  // ---------------------------------------------------------------- scene illustrations (authored SVG)
  const svgWrap = (inner) => `<svg viewBox="0 0 400 240" preserveAspectRatio="xMaxYMax slice" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  const flakes = () => Array.from({ length: 22 }, (_, n) => {
    const x = (n * 53) % 400, r = 1.2 + (n % 3) * 0.8;
    return `<circle class="flake" cx="${x}" cy="0" r="${r}" fill="white" opacity="${0.55 + (n % 4) * 0.1}" style="--d:${7 + (n % 5) * 1.6}s;--dl:-${(n * 0.9) % 9}s;--dx:${(n % 2 ? 1 : -1) * (6 + n % 9)}px"/>`;
  }).join('');
  const SCENES = {
    sea: svgWrap(`
      <defs><linearGradient id="sea-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6f0"/><stop offset="1" stop-color="#f7ecd4"/></linearGradient></defs>
      <rect width="400" height="240" fill="url(#sea-sky)" opacity=".7"/>
      <circle cx="300" cy="78" r="32" fill="#ffc46b"/>
      <circle cx="300" cy="78" r="48" fill="#ffc46b" opacity=".22"/>
      <path d="M352 40q6-6 12 0q6-6 12 0M222 30q4-4 8 0q4-4 8 0" fill="none" stroke="#2c5d6e" stroke-width="2" stroke-linecap="round"/>
      <path d="M150 150 L178 150 L170 160 L156 160Z M164 114 L164 150 L182 146Z" fill="#fff" stroke="#2c5d6e" stroke-width="1.5" stroke-linejoin="round"/>
      <g class="wave-a"><path d="M-20 158 C30 146 70 170 120 158 S210 146 260 158 S350 170 420 156 V240 H-20Z" fill="#59b3c8"/></g>
      <g class="wave-b"><path d="M-20 178 C40 166 80 190 140 178 S230 166 290 178 S370 190 420 176 V240 H-20Z" fill="#2f8fae"/></g>
      <path d="M-20 212 C80 196 180 206 260 214 S380 220 420 206 V240 H-20Z" fill="#f2deb1"/>`),
    snow: svgWrap(`
      <defs><linearGradient id="snow-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9d8f2"/><stop offset="1" stop-color="#eef3fb"/></linearGradient></defs>
      <rect width="400" height="240" fill="url(#snow-sky)" opacity=".8"/>
      <circle cx="320" cy="58" r="20" fill="#fff" opacity=".9"/>
      <path d="M120 240 L210 92 L262 160 L300 110 L400 240Z" fill="#8ea6cf"/>
      <path d="M210 92 L232 128 L220 124 L208 136 L196 120 L188 128Z M300 110 L318 134 L306 130 L296 140 L288 128Z" fill="#fff"/>
      <path d="M40 240 L150 130 L215 200 L260 168 L340 240Z" fill="#5f7fb3"/>
      <path d="M150 130 L172 152 L160 150 L150 160 L140 150 L132 150Z M260 168 L276 182 L264 180 L254 188Z" fill="#fff"/>
      <path d="M-10 240 C80 210 200 214 410 226 V240Z" fill="#fff"/>
      <g fill="#2e4a73"><path d="M330 226 l14-34 14 34z M336 206 l8-20 8 20z"/><path d="M362 230 l11-28 11 28z M367 212 l6-16 6 16z"/><path d="M300 232 l9-22 9 22z"/></g>
      <g>${flakes()}</g>`),
    sun: svgWrap(`
      <defs><linearGradient id="sun-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98a"/><stop offset="1" stop-color="#fff2d0"/></linearGradient></defs>
      <rect width="400" height="240" fill="url(#sun-sky)" opacity=".75"/>
      <g class="rays" stroke="#ffb23f" stroke-width="5" stroke-linecap="round">${Array.from({ length: 12 }, (_, n) => { const a = n * Math.PI / 6; return `<line x1="${300 + Math.cos(a) * 48}" y1="${70 + Math.sin(a) * 48}" x2="${300 + Math.cos(a) * 64}" y2="${70 + Math.sin(a) * 64}"/>`; }).join('')}</g>
      <circle cx="300" cy="70" r="36" fill="#ff9f2e"/>
      <path d="M-20 190 C60 150 140 150 220 176 S340 196 420 160 V240 H-20Z" fill="#b7d36a"/>
      <path d="M-20 212 C90 180 200 190 280 206 S380 214 420 196 V240 H-20Z" fill="#7fb24a"/>
      <g fill="#ffd23f">${Array.from({ length: 9 }, (_, n) => `<circle cx="${120 + n * 30}" cy="${222 - (n % 3) * 4}" r="4"/>`).join('')}</g>
      <path d="M-20 236 C120 224 260 228 420 222 V240 H-20Z" fill="#e9c46a"/>`),
    forest: svgWrap(`
      <rect width="400" height="240" fill="#e1efd9" opacity=".75"/>
      <circle cx="310" cy="64" r="24" fill="#f4e3a6"/>
      <g fill="#3f7d58">${Array.from({ length: 8 }, (_, n) => { const x = 150 + n * 34, h = 70 + (n % 3) * 26; return `<path d="M${x} ${240 - h} l22 ${h - 10} h-44z"/>`; }).join('')}</g>
      <path d="M190 236 l34-48 34 48z" fill="#e07a3f"/><path d="M224 188 l10 48 h-20z" fill="#9b4a22"/>
      <path d="M-20 228 C120 214 260 218 420 220 V240 H-20Z" fill="#6c9a5a"/>`),
    city: svgWrap(`
      <rect width="400" height="240" fill="#ece6f3" opacity=".75"/>
      <g fill="#5d5287">${[[150, 120, 30], [184, 90, 26], [214, 140, 34], [252, 70, 28], [284, 110, 40], [328, 60, 26], [358, 130, 40]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${240 - y}" rx="2"/>`).join('')}</g>
      <g fill="#f6d77a" opacity=".85">${Array.from({ length: 26 }, (_, n) => `<rect x="${156 + (n * 37) % 230}" y="${130 + (n * 23) % 90}" width="5" height="6"/>`).join('')}</g>`),
    dusk: svgWrap(`
      <defs><linearGradient id="dusk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6a6b8"/><stop offset="1" stop-color="#ffd2a1"/></linearGradient></defs>
      <rect width="400" height="240" fill="url(#dusk-sky)" opacity=".75"/>
      <circle cx="290" cy="190" r="46" fill="#ff8a5b"/>
      <path d="M120 120 Q240 20 380 90" fill="none" stroke="#7a2e52" stroke-width="2" stroke-dasharray="5 6"/>
      <path d="M372 84 l14 4 -10 10 z" fill="#7a2e52"/>
      <path d="M-20 214 C120 200 260 204 420 210 V240 H-20Z" fill="#7a2e52" opacity=".85"/>
      <path d="M180 214 q4-40 2-70 M182 146 q-22-6-34 8 M182 146 q22-8 34 6 M182 146 q-14 -18 -30 -16 M182 146 q14-18 30-14" fill="none" stroke="#4b1c35" stroke-width="4" stroke-linecap="round"/>`),
  };

  // ---------------------------------------------------------------- helpers
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const checkSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) % 360; return h; };
  const initials = (s) => String(s).trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || '?';
  const avatar = (name, cls = '') => `<span class="avatar ${cls}" style="--h:${hue(name)}" aria-hidden="true">${esc(initials(name))}</span>`;
  const THEME_ICON = { sea: 'waves', sun: 'sun', snow: 'snowflake', forest: 'tent', city: 'house', dusk: 'plane' };
  const THEME_NAME = { sea: 'See & Strand', sun: 'Sommer', snow: 'Winter', forest: 'Wald & Camping', city: 'Städtetrip', dusk: 'Fernreise' };
  const DOC_ICON = { booking: 'file-text', passport: 'id-card', id: 'id-card', insurance: 'shield-check', health: 'heart-pulse', ticket: 'ticket', license: 'car-front', other: 'paperclip' };

  const dFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
  const dFmtY = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
  const wdFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
  const parseD = (s) => (s ? new Date(s + 'T00:00:00') : null);
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const daysBetween = (a, b) => Math.round((b - a) / 86400000);

  function tripDays(t) {
    if (t.stay_days) return t.stay_days;
    const s = parseD(t.start_date), e = parseD(t.end_date);
    return s && e ? daysBetween(s, e) + 1 : null;
  }
  const autoDays = (t) => { const s = parseD(t.start_date), e = parseD(t.end_date); return s && e ? daysBetween(s, e) + 1 : null; };
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

  /** Effective quantity – mirrors item_qty() in inc/calc.php */
  function effQty(i, days) {
    const base = String(i.quantity ?? '').trim();
    const extra = i.extra || 0;
    if (i.per_day) {
      const f = num(base) ?? 1;
      if (!days) return `${String(f).replace('.', ',')}/Tag${extra ? ' +' + extra : ''}`;
      return String(Math.ceil(f * days) + extra);
    }
    if (!base) return extra ? String(1 + extra) : '';
    if (/^\d+$/.test(base)) return String(Number(base) + extra);
    return base + (extra ? ' +' + extra : '');
  }
  function qtyExplain(i, days) {
    const parts = [];
    if (i.per_day) parts.push(`${String(num(i.quantity) ?? 1).replace('.', ',')} pro Tag${days ? ` × ${days} Tage` : ''}`);
    else if (i.quantity) parts.push(`${i.quantity}`);
    if (i.extra) parts.push(`+${i.extra} zur Sicherheit`);
    return parts.join(' ');
  }
  const breakMin = (sec) => Math.floor(sec / 7200) * 15;
  function fmtDur(sec) {
    const m = Math.round(sec / 60), h = Math.floor(m / 60), r = m % 60;
    return h ? `${h} Std. ${String(r).padStart(2, '0')} Min.` : `${r} Min.`;
  }
  const tFmt = (d) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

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

  async function upload(formData) {
    formData.append('csrf', CSRF);
    let res;
    try { res = await fetch('files.php', { method: 'POST', body: formData, credentials: 'same-origin' }); }
    catch { throw new Error('Keine Verbindung zum Server. Prüfe dein Internet und versuche es erneut.'); }
    let json = {};
    try { json = await res.json(); } catch { /* ignore */ }
    if (res.status === 413) throw new Error('Die Datei ist zu groß für den Server.');
    if (!res.ok) throw new Error(json.error || 'Upload fehlgeschlagen.');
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
    const docsLink = `<a class="nav-extra" href="#/docs" ${state.view === 'docs' ? 'aria-current="page"' : ''}>
        <span class="ic">${icon('folder-lock')}</span><span>Notfallmappe<small>Pässe, Buchungen, Versicherungen</small></span></a>`;
    if (!state.trips.length) {
      nav.innerHTML = docsLink + '<p class="trip-nav__group">Noch keine Urlaube</p>';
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
    nav.innerHTML = docsLink +
      (upcoming.length ? `<p class="trip-nav__group">Geplant</p>${upcoming.map(link).join('')}` : '') +
      (past.length ? `<p class="trip-nav__group">Vergangen</p>${past.map(link).join('')}` : '');
  }

  // ---------------------------------------------------------------- views
  function renderEmpty() {
    state.trip = null;
    state.view = 'empty';
    delete appEl.dataset.world;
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
    const days = tripDays(t);
    state.view = 'trip';
    appEl.dataset.world = t.theme;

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
            <div class="leg" id="days-leg">${daysLegHtml(t)}</div>
            <div class="leg"><small>Mitreisende</small><strong>${persons.length}</strong></div>
          </div>
          <div id="travel">${travelHtml(t)}</div>
          ${t.notes ? `<p class="pass__notes">${esc(t.notes)}</p>` : ''}
          <div class="pass__actions">
            <button class="icon-btn" type="button" data-action="pdf" aria-label="Als PDF exportieren" title="Als PDF exportieren">${icon('file-down')}</button>
            <button class="icon-btn" type="button" data-action="trip-edit" aria-label="Urlaub bearbeiten" title="Urlaub bearbeiten">${icon('pencil')}</button>
          </div>
          <div class="scene" aria-hidden="true">${SCENES[t.theme] || ''}</div>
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
      </div>

      <div class="section-head" id="docs"><h2>Reiseunterlagen</h2><span>Buchung, Pässe, Versicherung – auch offline im PDF gelistet</span></div>
      <div class="docs">${(t.documents || []).map((d) => docHtml(d, t)).join('')}
        <button class="doc doc--new" type="button" data-action="doc-new">${icon('upload')}<span>Dokument ablegen</span><small>PDF oder Foto, max. 15 MB</small></button>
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

  function daysLegHtml(t) {
    const days = tripDays(t), auto = autoDays(t);
    return `<small>Tage vor Ort</small>
      <span class="stepper"><button type="button" data-action="days" data-delta="-1" aria-label="Einen Tag weniger">−</button>
        <strong class="num" aria-live="polite">${days ?? '–'}</strong>
        <button type="button" data-action="days" data-delta="1" aria-label="Einen Tag mehr">+</button></span>
      ${t.stay_days && auto && t.stay_days !== auto ? `<span class="leg__hint">laut Daten ${auto} · <button type="button" data-action="days-auto">zurücksetzen</button></span>` : ''}`;
  }

  function travelHtml(t) {
    if (!t.home_address && !t.house_address) {
      return `<div class="travel travel--cta">${icon('car-front', 'icon icon--sm')}<span>Ferienhaus-Adresse eintragen und Fahrzeit berechnen lassen.</span><button type="button" data-action="trip-edit" data-focus="t-house">Anreise planen</button></div>`;
    }
    if (!t.home_address || !t.house_address) {
      return `<div class="travel travel--cta">${icon('car-front', 'icon icon--sm')}<span>Für die Fahrzeit fehlt noch ${!t.home_address ? 'die Startadresse' : 'die Adresse der Unterkunft'}.</span><button type="button" data-action="trip-edit" data-focus="${!t.home_address ? 't-home' : 't-house'}">Ergänzen</button></div>`;
    }
    const loading = state.routeLoading === t.id;
    const dur = t.route_duration_s;
    const mid = loading ? `${icon('car-front')}Fahrzeit wird berechnet …`
      : dur ? `${icon('car-front')}${fmtDur(dur)} · ${Math.round(t.route_distance_m / 1000).toLocaleString('de-DE')} km`
      : `${icon('route')}keine Route`;
    const facts = [];
    let note = '';
    if (dur && !loading) {
      if (t.start_date && t.departure_time) {
        const dep = new Date(`${t.start_date}T${t.departure_time}:00`);
        const arr = new Date(dep.getTime() + dur * 1000);
        const arrB = new Date(arr.getTime() + breakMin(dur) * 60000);
        facts.push(`<span>${icon('clock')}Abfahrt <strong>${esc(wdFmt.format(dep))} ${tFmt(dep)}</strong></span>`);
        facts.push(`<span>${icon('flag')}Ankunft ca. <strong>${tFmt(arr)}</strong>${breakMin(dur) ? ` · mit Pausen <strong>${tFmt(arrB)}</strong>` : ''}</span>`);
        if (t.checkin_time) {
          const ci = new Date(`${t.start_date}T${t.checkin_time}:00`);
          const diff = Math.round((ci - arrB) / 60000);
          facts.push(`<span>${icon('key-round')}Check-in ab <strong>${esc(t.checkin_time)}</strong>${diff > 0 ? ` – ihr seid ca. ${fmtDur(diff * 60)} früher da` : diff < 0 ? ` – <strong style="color:var(--danger)">${fmtDur(-diff * 60)} nach</strong> Check-in-Beginn` : ''}</span>`);
        }
      } else {
        note = `Tipp: Abfahrtszeit eintragen, dann rechnet die App die Ankunft aus. <button type="button" data-action="trip-edit" data-focus="t-dep">Abfahrt eintragen</button>`;
      }
      if (!note) note = `Schätzung ohne Verkehr und Baustellen; Pausen: 15 Min. je 2 Std. Fahrt. Daten: © OpenStreetMap.`;
    }
    return `<div class="travel">
      <div class="travel__route">
        <span class="travel__end"><small>Start</small><span title="${esc(t.home_address)}">${esc(shortAddr(t.home_address))}</span></span>
        <span class="travel__line${loading ? ' is-loading' : ''}"><b>${mid}</b></span>
        <span class="travel__end travel__end--to"><small>Unterkunft</small><span title="${esc(t.house_address)}">${esc(shortAddr(t.house_address))}</span></span>
      </div>
      ${facts.length ? `<div class="travel__facts">${facts.join('')}</div>` : ''}
      ${t.route_error && !loading ? `<p class="travel__warn">${icon('triangle-alert', 'icon icon--sm')}<span>${esc(t.route_error)} <button type="button" data-action="route-calc">Erneut versuchen</button></span></p>` : ''}
      ${!dur && !t.route_error && !loading ? `<p class="travel__note"><button type="button" data-action="route-calc">Fahrzeit berechnen</button></p>` : ''}
      ${note ? `<p class="travel__note">${note}${dur && t.route_from && t.route_to ? ` · <a href="https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(t.route_from)}%3B${encodeURIComponent(t.route_to)}" target="_blank" rel="noopener">Route ansehen</a>` : ''}</p>` : ''}
    </div>`;
  }
  const shortAddr = (a) => { const parts = String(a || '').split(',').map((x) => x.trim()).filter(Boolean); return parts.length > 1 ? parts.slice(-2).join(', ').replace(/^\d{4,5}\s+/, '') : parts[0] || ''; };

  async function calcRoute(force = false) {
    const t = state.trip;
    if (!t || !t.home_address || !t.house_address) return;
    state.routeLoading = t.id;
    const el = $('#travel'); if (el) el.innerHTML = travelHtml(t);
    try {
      const { route } = await api('route.calc', { id: t.id, force });
      if (state.trip?.id === t.id) Object.assign(state.trip, route);
    } catch (err) { fail(err); }
    state.routeLoading = null;
    if (state.trip?.id === t.id) { const el2 = $('#travel'); if (el2) el2.innerHTML = travelHtml(state.trip); }
  }

  let daysTimer = null;
  function changeDays(delta) {
    const t = state.trip;
    const cur = tripDays(t) ?? 7;
    t.stay_days = Math.max(1, Math.min(365, cur + delta));
    refreshDays();
    clearTimeout(daysTimer);
    daysTimer = setTimeout(() => api('trip.days', { id: t.id, stay_days: t.stay_days }).catch(fail), 400);
  }
  function refreshDays() {
    const t = state.trip;
    $('#days-leg').innerHTML = daysLegHtml(t);
    for (const c of t.categories) for (const i of c.items) if (i.per_day || i.extra) refreshItem(i, { quiet: true });
    if (state.itemId) renderDrawer();
  }

  function docHtml(d, trip) {
    const end = trip ? (trip.end_date || trip.start_date) : null;
    const badges = [];
    if (d.trip_id === null) badges.push(`<span class="doc__badge">${icon('folder-lock')}Immer dabei</span>`);
    if (d.valid_until) {
      const vu = parseD(d.valid_until);
      const limit = end ? parseD(end) : today();
      const soon = new Date(limit); soon.setMonth(soon.getMonth() + 6);
      const cls = vu < limit ? 'doc__badge--warn' : vu < soon ? 'doc__badge--soon' : 'doc__badge--ok';
      const label = vu < today() ? 'Abgelaufen' : vu < limit ? 'Läuft vor Reiseende ab' : 'Gültig bis';
      badges.push(`<span class="doc__badge ${cls}">${icon(vu < limit ? 'triangle-alert' : 'calendar')}${label} ${esc(dFmtY.format(vu))}</span>`);
    }
    if (!d.has_file) badges.push(`<span class="doc__badge">Ohne Datei</span>`);
    const kind = state.docKinds[d.kind] || 'Dokument';
    const tripName = !trip && d.trip_id ? state.trips.find((x) => x.id === d.trip_id)?.name : null;
    return `<article class="doc" data-doc="${d.id}">
      <span class="doc__icon">${icon(DOC_ICON[d.kind] || 'paperclip')}</span>
      <span class="doc__title">${esc(d.title)}</span>
      <span class="doc__meta">${esc([kind, d.person, tripName].filter(Boolean).join(' · '))}</span>
      ${badges.length ? `<span class="doc__badges">${badges.join('')}</span>` : ''}
      <span class="doc__actions">
        ${d.has_file ? `<a class="icon-btn" href="files.php?id=${d.id}" target="_blank" rel="noopener" aria-label="${esc(d.title)} öffnen" title="Öffnen">${icon('external-link')}</a>` : ''}
        <button class="icon-btn" type="button" data-action="doc-edit" aria-label="${esc(d.title)} bearbeiten" title="Bearbeiten">${icon('pencil')}</button>
      </span>
    </article>`;
  }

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
          ${qtyChip(i)}
          <span class="item__meta">${meta.join('')}${icon('chevron-right', 'icon item__chev')}</span>
        </button>
      </li>`;
  }

  function qtyChip(i) {
    const days = state.trip ? tripDays(state.trip) : null;
    const q = effQty(i, days);
    if (!q) return '';
    const calc = i.per_day || i.extra;
    return `<span class="qty${calc ? ' qty--calc' : ''}" ${calc ? `title="${esc(qtyExplain(i, days))}"` : ''}>${calc ? icon(i.per_day ? 'calendar' : 'plus') : ''}${esc(q)}${/^\d+$/.test(q) ? '×' : ''}</span>`;
  }

  function refreshItem(item, { quiet = false } = {}) {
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
    if (quiet) return;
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
    if (location.hash === '#/docs') { closeDrawer(); return renderDocsView(); }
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
        <div class="qty-mode">
          <div class="drawer__row">
            <div class="field" style="margin:0"><label for="d-qty">${item.per_day ? 'Menge pro Tag' : 'Menge'}</label><input id="d-qty" type="text" maxlength="30" value="${esc(item.quantity || '')}" placeholder="${item.per_day ? '1' : 'z. B. 3'}" inputmode="decimal"></div>
            <div class="field" style="margin:0"><label for="d-cat">Kategorie</label>
              <select id="d-cat">${state.trip.categories.map((c) => `<option value="${c.id}" ${c.id === cat.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
            </div>
          </div>
          <label class="switch"><input type="checkbox" id="d-perday" ${item.per_day ? 'checked' : ''}><i></i>Pro Tag rechnen</label>
          <label class="switch"><input type="checkbox" id="d-extra" ${item.extra ? 'checked' : ''}><i></i>+1 zur Sicherheit</label>
          ${item.per_day || item.extra ? `<p class="qty-mode__result">Einpacken: <strong>${esc(effQty(item, tripDays(state.trip)) || '–')}</strong> ${esc(qtyExplain(item, tripDays(state.trip)) ? '= ' + qtyExplain(item, tripDays(state.trip)) : '')}${item.per_day && !tripDays(state.trip) ? ' · Tage vor Ort im Urlaub eintragen' : ''}</p>` : ''}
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
    if (t.id === 'd-qty') saveItem({ quantity: t.value }).then((i) => i && renderDrawer());
    if (t.id === 'd-perday') saveItem({ per_day: t.checked }).then((i) => i && renderDrawer());
    if (t.id === 'd-extra') saveItem({ extra: t.checked ? 1 : 0 }).then((i) => i && renderDrawer());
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

  function suggestWorld(dest, start) {
    if (/(see|meer|strand|küste|kueste|insel|beach|sylt|rügen|ruegen|usedom|föhr|amrum|norderney|borkum|mallorca|kreta|rhodos|adria|riviera|algarve|côte|bucht|hafen)/i.test(dest || '')) return 'sea';
    const m = start ? Number(start.slice(5, 7)) : null;
    if (m && [12, 1, 2, 3].includes(m)) return 'snow';
    if (m && [6, 7, 8].includes(m)) return 'sun';
    return null;
  }

  function tripDialog(trip = null, focusId = null) {
    const lastHome = state.trips.find((x) => x.home_address)?.home_address || '';
    const t = trip || { name: '', destination: '', start_date: '', end_date: '', notes: '', theme: 'sea', home_address: lastHome, house_address: '', departure_time: '', checkin_time: '' };
    const copyOpts = state.trips.map((x) => `<option value="${x.id}">${esc(x.name)} (${x.total} Sachen)</option>`).join('');
    let themeTouched = !!trip;
    openDialog({
      title: trip ? 'Urlaub bearbeiten' : 'Neuer Urlaub',
      lead: trip ? '' : 'Name und Zeitraum reichen für den Anfang – alles andere geht auch später.',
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
        <div class="field"><span class="label" id="t-theme-l">Art des Urlaubs <span class="field__hint" style="font-weight:400">– bestimmt das Aussehen</span></span>
          <div class="world-pick" role="radiogroup" aria-labelledby="t-theme-l">
            ${state.themes.map((th) => `<label data-theme="${th}"><input type="radio" name="theme" value="${th}" ${th === t.theme ? 'checked' : ''}><span><i>${icon(THEME_ICON[th])}</i>${esc(THEME_NAME[th])}</span></label>`).join('')}
          </div>
        </div>
        <h3 class="form-section">${icon('car-front')}Anreise</h3>
        <div class="field"><label for="t-home">Startadresse</label><input id="t-home" name="home_address" maxlength="255" value="${esc(t.home_address || '')}" placeholder="Straße Nr., PLZ Ort" autocomplete="street-address"></div>
        <div class="field"><label for="t-house">Adresse Ferienhaus / Unterkunft</label><input id="t-house" name="house_address" maxlength="255" value="${esc(t.house_address || '')}" placeholder="z. B. Strandstraße 5, 17424 Heringsdorf" autocomplete="off">
          <p class="field__hint">Daraus berechnet die App Fahrzeit und Ankunft (Kartendaten: OpenStreetMap, die Adressen werden dafür an deren Dienste gesendet).</p></div>
        <div class="grid-2">
          <div class="field"><label for="t-dep">Abfahrtszeit</label><input id="t-dep" name="departure_time" type="time" value="${esc(t.departure_time || '')}"></div>
          <div class="field"><label for="t-ci">Check-in ab</label><input id="t-ci" name="checkin_time" type="time" value="${esc(t.checkin_time || '')}"></div>
        </div>
        <h3 class="form-section">${icon('pencil')}Weiteres</h3>
        ${!trip && copyOpts ? `<div class="field"><label for="t-copy">Liste übernehmen von</label>
          <select id="t-copy" name="copy_from"><option value="">Leer starten</option>${copyOpts}</select>
          <p class="field__hint">Übernimmt Kategorien, Einträge und Details – alle Häkchen starten leer.</p></div>` : ''}
        <div class="field"><label for="t-notes">Notizen</label><textarea id="t-notes" name="notes" maxlength="5000" placeholder="Schlüsselübergabe, Parkplatz, Wichtiges …">${esc(t.notes || '')}</textarea></div>`,
      onOpen: (form) => {
        form.addEventListener('change', (e) => {
          if (e.target.name === 'theme') themeTouched = true;
          if (!themeTouched && (e.target.id === 't-dest' || e.target.id === 't-start')) {
            const w = suggestWorld($('#t-dest', form).value, $('#t-start', form).value);
            const r = w && $(`input[name=theme][value="${w}"]`, form);
            if (r) r.checked = true;
          }
        });
        if (focusId) setTimeout(() => { const f = $('#' + focusId, form); f?.scrollIntoView({ block: 'center' }); f?.focus(); }, 30);
      },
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
        calcRoute();
      },
    });
    dialog._dangerHandler = async () => {
      const ok = await confirmDialog({ title: `„${trip.name}“ löschen?`, lead: 'Alle Kategorien, Einträge, Details und die Reiseunterlagen dieses Urlaubs werden endgültig gelöscht.', confirmLabel: 'Urlaub löschen' });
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

  function pdfDialog() {
    const t = state.trip;
    openDialog({
      title: 'Als PDF exportieren',
      lead: 'Zum Ausdrucken, Abhaken auf Papier oder für unterwegs.',
      submitLabel: 'PDF erstellen',
      body: `
        <div class="field"><span class="label">Einträge</span>
          <div class="radio-list">
            <label><input type="radio" name="filter" value="all" checked><span>Alle Einträge<small>Gepackte erscheinen abgehakt</small></span></label>
            <label><input type="radio" name="filter" value="open"><span>Nur noch offene<small>Was noch fehlt – ideal als Einkaufs- oder Restliste</small></span></label>
          </div>
        </div>
        <label class="check-row"><input type="checkbox" name="docs" value="1" checked><span class="check-row__box">${icon('check', 'icon icon--xs')}</span>
          <span>Übersicht der Reiseunterlagen anhängen (Titel, Person, Gültigkeit – ohne die Dateien selbst)</span></label>`,
      onSubmit: async (fd) => {
        const q = new URLSearchParams({ trip: t.id, filter: fd.get('filter') });
        if (fd.get('docs')) q.set('docs', '1');
        window.open(`pdf.php?${q}`, '_blank', 'noopener');
      },
    });
  }

  async function docDialog(doc = null, { tripId = state.trip?.id ?? null } = {}) {
    const d = doc || { kind: 'booking', title: '', person: '', valid_until: '', notes: '', trip_id: tripId };
    const persons = new Set();
    for (const c of state.trip?.categories || []) if (c.kind === 'person') persons.add(c.name);
    const tripChoices = state.trips;
    const scopeTrip = d.trip_id ?? tripId;
    const TITLE_SUGGEST = { booking: 'Buchungsbestätigung', passport: 'Reisepass', id: 'Personalausweis', insurance: 'Auslandskrankenversicherung', health: 'Impfpass', ticket: 'Fährticket', license: 'Führerschein', other: '' };
    openDialog({
      title: doc ? 'Dokument bearbeiten' : 'Dokument ablegen',
      lead: doc ? '' : 'Reisebestätigung, Pässe oder Versicherungskarte – sicher abgelegt und nur nach Anmeldung abrufbar.',
      submitLabel: doc ? 'Speichern' : 'Ablegen',
      danger: doc ? { label: 'Löschen' } : null,
      body: `
        <div class="field"><span class="label">Art</span>
          <div class="chip-radio" role="radiogroup">${Object.entries(state.docKinds).map(([k, l]) => `<label><input type="radio" name="kind" value="${k}" ${k === d.kind ? 'checked' : ''}><span>${icon(DOC_ICON[k] || 'paperclip')}${esc(l)}</span></label>`).join('')}</div>
        </div>
        <div class="field"><label for="doc-title">Titel</label><input id="doc-title" name="title" maxlength="150" required value="${esc(d.title)}" placeholder="${esc(TITLE_SUGGEST[d.kind] || 'z. B. Buchungsbestätigung')}"></div>
        <div class="grid-2">
          <div class="field"><label for="doc-person">Für wen</label><input id="doc-person" name="person" maxlength="100" list="doc-persons" value="${esc(d.person || '')}" placeholder="optional"><datalist id="doc-persons">${[...persons].map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>
          <div class="field"><label for="doc-valid">Gültig bis</label><input id="doc-valid" name="valid_until" type="date" value="${esc(d.valid_until || '')}"><p class="field__hint">Warnt, wenn es vor Reiseende abläuft.</p></div>
        </div>
        <div class="field"><span class="label">Ablage</span>
          <div class="radio-list">
            <label><input type="radio" name="scope" value="global" ${d.trip_id === null ? 'checked' : ''}><span>Notfallmappe – immer dabei<small>Für jede Reise sichtbar, z. B. Pässe, Ausweise, Versicherungskarten</small></span></label>
            <label><input type="radio" name="scope" value="trip" ${d.trip_id !== null ? 'checked' : ''} ${tripChoices.length ? '' : 'disabled'}><span>Nur für einen Urlaub<small>z. B. Buchungsbestätigung, Tickets</small>
              <select name="trip_id" style="margin-top:6px;min-height:36px;padding:4px 8px;border-radius:8px;border:1px solid var(--line-strong);background:var(--surface)">${tripChoices.map((x) => `<option value="${x.id}" ${x.id === scopeTrip ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></span></label>
          </div>
        </div>
        <div class="field"><span class="label">Datei</span>
          ${doc?.has_file ? `<div class="file-current">${icon('paperclip', 'icon icon--sm')}<span>${esc(doc.file_name || 'Datei')}</span><a class="btn btn--sm btn--ghost" href="files.php?id=${doc.id}" target="_blank" rel="noopener">Öffnen</a>
            <label class="btn btn--sm btn--ghost"><input type="checkbox" name="remove_file" value="1" style="accent-color:var(--danger)"> Entfernen</label></div>` : ''}
          <label class="drop" id="drop">${icon('upload')}<strong id="drop-label">${doc?.has_file ? 'Andere Datei wählen' : 'Datei wählen oder hierher ziehen'}</strong><small>PDF, JPG, PNG, WEBP, HEIC · max. 15 MB · auf dem Handy auch direkt per Kamera</small>
            <input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"></label>
        </div>
        <div class="field"><label for="doc-notes">Notiz</label><textarea id="doc-notes" name="notes" maxlength="5000" placeholder="z. B. Buchungsnummer, Notfall-Hotline der Versicherung …">${esc(d.notes || '')}</textarea></div>`,
      onOpen: (form) => {
        const drop = $('#drop', form), inp = $('input[type=file]', drop);
        const show = () => { const f = inp.files[0]; $('#drop-label', form).textContent = f ? `${f.name} (${(f.size / 1048576).toFixed(1).replace('.', ',')} MB)` : 'Datei wählen oder hierher ziehen'; };
        inp.addEventListener('change', show);
        ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
        ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('is-over')));
        drop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) { inp.files = e.dataTransfer.files; show(); } });
        form.addEventListener('change', (e) => {
          if (e.target.name === 'kind') { const ti = $('#doc-title', form); ti.placeholder = TITLE_SUGGEST[e.target.value] || ''; }
          if (e.target.name === 'trip_id') $('input[name=scope][value=trip]', form).checked = true;
        });
      },
      onSubmit: async (fd) => {
        if (!String(fd.get('title') || '').trim()) {
          const ph = $('#doc-title').placeholder;
          if (ph && !ph.startsWith('z. B.')) fd.set('title', ph); else throw new Error('Bitte gib einen Titel an.');
        }
        const f = fd.get('file');
        if (f && f.size > 15 * 1048576) throw new Error('Die Datei ist größer als 15 MB.');
        if (f && !f.size) fd.delete('file');
        if (doc) fd.set('id', doc.id);
        await upload(fd);
        toast(doc ? 'Dokument gespeichert' : 'Dokument abgelegt', { type: 'ok' });
        await refreshDocs();
      },
    });
    dialog._dangerHandler = async () => {
      const ok = await confirmDialog({ title: `„${doc.title}“ löschen?`, lead: 'Der Eintrag und die hochgeladene Datei werden endgültig gelöscht.', confirmLabel: 'Dokument löschen' });
      if (!ok) return;
      try { await api('doc.delete', { id: doc.id }); toast('Dokument gelöscht'); await refreshDocs(); } catch (err) { fail(err); }
    };
  }

  let docsCache = [];
  async function refreshDocs() {
    if (state.view === 'docs') return renderDocsView();
    if (!state.trip) return;
    const { documents } = await api('docs.list', { trip_id: state.trip.id });
    state.trip.documents = documents;
    renderTrip({ animate: false });
  }

  async function renderDocsView() {
    state.view = 'docs';
    state.trip = null;
    delete appEl.dataset.world;
    $('#mobile-title').textContent = 'Notfallmappe';
    document.title = 'Notfallmappe · Packliste';
    renderNav();
    let documents;
    try { ({ documents } = await api('docs.list', {})); } catch (err) { return fail(err); }
    docsCache = documents;
    const global = documents.filter((d) => d.trip_id === null);
    const byTrip = new Map();
    for (const d of documents.filter((x) => x.trip_id !== null)) { if (!byTrip.has(d.trip_id)) byTrip.set(d.trip_id, []); byTrip.get(d.trip_id).push(d); }
    const tripName = (id) => state.trips.find((t) => t.id === id)?.name || 'Urlaub';
    view.innerHTML = `
      <header class="page-head"><span class="page-head__icon">${icon('folder-lock')}</span>
        <div class="page-head__text"><h1>Notfallmappe</h1><p>Pässe, Ausweise, Versicherungen und Buchungen an einem Ort. Die Dateien sind nur nach Anmeldung abrufbar – Gültigkeiten werden geprüft.</p></div>
        <button class="btn btn--accent" type="button" data-action="doc-new-global">${icon('upload', 'icon icon--sm')}<span>Dokument ablegen</span></button>
      </header>
      <div class="section-head"><h2>Immer dabei</h2><span>${plural(global.length, 'Dokument', 'Dokumente')}</span></div>
      <div class="docs">${global.map((d) => docHtml(d, null)).join('')}
        <button class="doc doc--new" type="button" data-action="doc-new-global">${icon('id-card')}<span>Pass oder Ausweis ablegen</span><small>Für alle Urlaube sichtbar</small></button></div>
      ${[...byTrip.entries()].map(([id, list]) => `
        <div class="section-head"><h2><a href="#/trip/${id}">${esc(tripName(id))}</a></h2><span>${plural(list.length, 'Dokument', 'Dokumente')}</span></div>
        <div class="docs">${list.map((d) => docHtml(d, null)).join('')}</div>`).join('')}`;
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
      case 'trip-edit': tripDialog(state.trip, t.dataset.focus || null); break;
      case 'pdf': pdfDialog(); break;
      case 'days': changeDays(Number(t.dataset.delta)); break;
      case 'days-auto': state.trip.stay_days = null; refreshDays(); api('trip.days', { id: state.trip.id, stay_days: null }).catch(fail); break;
      case 'route-calc': calcRoute(true); break;
      case 'doc-new': docDialog(null); break;
      case 'doc-new-global': docDialog(null, { tripId: null }); break;
      case 'doc-edit': {
        const id = Number(t.closest('[data-doc]').dataset.doc);
        const d = (state.trip?.documents || docsCache).find((x) => x.id === id);
        if (d) docDialog(d);
        break;
      }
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
      Object.assign(state, { me: data.me, trips: data.trips, themes: data.themes, icons: data.icons, docKinds: data.doc_kinds });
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
