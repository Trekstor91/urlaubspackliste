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
    filter: 'all', search: '', itemId: null, loading: false, docKinds: {}, docOpen: [], view: null, routeLoading: null, tab: 'pack', passOpen: true, weather: null, weatherFor: null, weatherLoading: null,
    vault: { set: false, unlocked: false, until: null, locked_for: 0 },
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
    ocean: svgWrap(`
      <defs><linearGradient id="oc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd3f0"/><stop offset=".6" stop-color="#c8f0fb"/><stop offset="1" stop-color="#fff4d9"/></linearGradient>
        <linearGradient id="oc-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1aa3c9"/><stop offset="1" stop-color="#0b5e8e"/></linearGradient></defs>
      <rect width="400" height="240" fill="url(#oc-sky)"/>
      <circle cx="318" cy="66" r="30" fill="#ffd27a"/><circle cx="318" cy="66" r="52" fill="#ffd27a" opacity=".25"/>
      <g class="gull" fill="none" stroke="#1d4c63" stroke-width="2" stroke-linecap="round"><path d="M200 46q6-6 12 0q6-6 12 0"/><path d="M246 30q4-4 8 0q4-4 8 0"/></g>
      <g class="boat"><path d="M92 128 h44 l-8 10 h-28z" fill="#fff" stroke="#0b4a6b" stroke-width="1.5"/><path d="M112 88 v40 l22-6z" fill="#ff7a59"/></g>
      <g class="wave-a"><path d="M-40 140 C10 126 60 152 110 140 S210 126 260 140 S360 154 440 136 V240 H-40Z" fill="#5cc8e2"/></g>
      <g class="wave-b"><path d="M-40 162 C20 148 70 174 130 162 S230 148 290 162 S380 176 440 158 V240 H-40Z" fill="url(#oc-sea)"/></g>
      <g class="wave-a" opacity=".55"><path d="M-40 186 C30 176 90 196 160 186 S270 176 330 188 S400 196 440 182" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M-20 214 C80 200 180 210 260 216 S380 222 420 208 V240 H-20Z" fill="#f4dfae"/>
      <g fill="#ff9e7a"><path d="M60 224l4-6 4 6-4 4z"/><circle cx="330" cy="228" r="3"/></g>`),
    winter: svgWrap(`
      <defs><linearGradient id="wi-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3f7a"/><stop offset=".55" stop-color="#7f9bd6"/><stop offset="1" stop-color="#e6eefb"/></linearGradient></defs>
      <rect width="400" height="240" fill="url(#wi-sky)"/>
      <circle cx="78" cy="48" r="16" fill="#f7f3df"/><circle cx="86" cy="44" r="14" fill="#2f4483" opacity=".9"/>
      <g fill="#fff" opacity=".7">${Array.from({ length: 14 }, (_, n) => `<circle cx="${(n * 71) % 400}" cy="${8 + (n * 29) % 70}" r="${n % 3 ? 0.8 : 1.4}"/>`).join('')}</g>
      <path d="M90 240 L190 70 L250 150 L300 96 L420 240Z" fill="#a9bde3"/>
      <path d="M190 70 L214 112 L200 106 L188 122 L174 104 L166 114Z M300 96 L322 124 L308 120 L298 132 L288 118Z" fill="#fff"/>
      <path d="M10 240 L140 120 L220 210 L270 170 L370 240Z" fill="#6d88c4"/>
      <path d="M140 120 L166 146 L152 144 L140 156 L128 144 L118 146Z" fill="#fff"/>
      <path d="M-10 240 C80 206 200 212 410 222 V240Z" fill="#fff"/>
      <g fill="#24386b"><path d="M320 226 l16-40 16 40z M327 202 l9-24 9 24z"/><path d="M356 232 l12-30 12 30z M361 212 l7-18 7 18z"/><path d="M290 234 l10-24 10 24z"/></g>
      <g fill="#fff"><path d="M320 194 l16-10 16 10 -16-4z" opacity=".9"/></g>
      <g>${flakes()}${flakes()}</g>`),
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
  // Umbruchstellen nach / damit lange Gerichtnamen sauber umbrechen
  const escBreak = (s) => esc(s).replace(/\//g, '/<wbr>');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const checkSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) % 360; return h; };
  const initials = (s) => String(s).trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || '?';
  const avatar = (name, cls = '') => `<span class="avatar ${cls}" style="--h:${hue(name)}" aria-hidden="true">${esc(initials(name))}</span>`;
  const THEME_ICON = { ocean: 'waves', winter: 'mountain-snow', sea: 'umbrella', sun: 'sun', snow: 'snowflake', forest: 'tent', city: 'house', dusk: 'plane' };
  const THEME_NAME = { ocean: 'Meer', winter: 'Winter', sea: 'See & Strand', sun: 'Sommer', snow: 'Schnee (dezent)', forest: 'Wald & Camping', city: 'Städtetrip', dusk: 'Fernreise' };
  /** Big full-page backdrops for the strong looks (Meer, Winter). */
  const WORLD_BG = {
    ocean: `<svg viewBox="0 0 1200 400" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <g class="wb-wave wb-wave--1"><path d="M0 120 C150 80 300 160 450 120 S750 80 900 120 S1100 160 1200 110 V400 H0Z"/></g>
      <g class="wb-wave wb-wave--2"><path d="M0 190 C160 150 320 230 480 190 S800 150 960 190 S1120 230 1200 180 V400 H0Z"/></g>
      <g class="wb-wave wb-wave--3"><path d="M0 260 C140 230 300 290 460 260 S780 230 940 262 S1120 292 1200 250 V400 H0Z"/></g></svg>`,
    winter: `<div class="wb-snow">${Array.from({ length: 60 }, (_, n) => `<i style="left:${(n * 37) % 100}%;--s:${3 + (n % 4) * 2}px;--d:${9 + (n % 7) * 2.2}s;--dl:-${(n * 1.3) % 14}s;--dx:${(n % 2 ? 1 : -1) * (10 + n % 30)}px;opacity:${0.45 + (n % 5) * 0.1}"></i>`).join('')}</div>
      <svg class="wb-hills" viewBox="0 0 1200 300" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path d="M0 220 C200 150 380 240 600 190 S1000 140 1200 200 V300 H0Z"/><path d="M0 260 C240 220 460 280 700 250 S1040 230 1200 260 V300 H0Z"/></svg>`,
  };
  function setWorld(theme) {
    if (theme) appEl.dataset.world = theme; else delete appEl.dataset.world;
    const bg = $('#world-bg');
    if (!bg) return;
    const html = (theme && WORLD_BG[theme]) || '';
    if (bg.dataset.for !== (theme || '')) { bg.innerHTML = html; bg.dataset.for = theme || ''; }
    bg.hidden = !html;
  }
  const DOC_ICON = { booking: 'file-text', passport: 'id-card', id: 'id-card', insurance: 'shield-check', health: 'heart-pulse', ticket: 'ticket', license: 'car-front', other: 'paperclip', guestcard: 'id-card', email: 'inbox', portal: 'external-link', info: 'lightbulb' };

  const dFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
  const dFmtY = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
  const wdFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
  const parseD = (s) => (s ? new Date(s + 'T00:00:00') : null);
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const daysBetween = (a, b) => Math.round((b - a) / 86400000);

  /** The trip with the own dates of this family (packing, deadlines, journey); the day plan uses the common dates. Mirrors family_view(). */
  const fam = (t) => (t.own_start || t.own_end ? { ...t, start_date: t.own_start || t.start_date, end_date: t.own_end || t.end_date, stay_days: null, own_start: null, own_end: null, later: !!t.own_start } : t);
  const tripDays = (t) => commonDays(fam(t));
  function commonDays(t) {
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
    if (res.status === 423) { state.vault.unlocked = false; setTimeout(rerenderDocs, 0); }
    if (!res.ok) throw Object.assign(new Error(json.error || 'Unbekannter Fehler.'), { status: res.status });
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
    if (res.status === 423) { state.vault.unlocked = false; setTimeout(rerenderDocs, 0); }
    if (!res.ok) throw Object.assign(new Error(json.error || 'Upload fehlgeschlagen.'), { status: res.status });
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
    for (const c of trip.categories) for (const i of c.items) if (isOurs(c, i)) { total++; if (i.packed) packed++; }
    return { total, packed, pct: total ? Math.round((packed / total) * 100) : 0 };
  }
  /** Entries for everyone (packed_by is set) are done once every family has ticked them; i.packed is the own tick. */
  const isDone = (i) => i.packed_by ? state.trip.families.every((f) => i.packed_by.includes(f.id)) : i.packed;
  /** Lists show what is done first, then what the own family has ticked, open entries last; within each part the stored order. */
  const tickRank = (i) => (isDone(i) ? 2 : i.packed ? 1 : 0);
  const byTick = (items) => [...items].sort((a, b) => tickRank(b) - tickRank(a));
  function setPacked(i, on) {
    i.packed = on;
    if (i.packed_by) i.packed_by = [...i.packed_by.filter((f) => f !== state.family.id), ...(on ? [state.family.id] : [])];
  }
  /** Who has ticked an entry for everyone and who is missing. */
  function ticksOf(i) {
    const has = (f) => i.packed_by.includes(f.id), fams = state.trip.families, names = (l) => l.map((f) => f.name).join(', ');
    const yes = fams.filter(has), no = fams.filter((f) => !has(f));
    return { n: yes.length, total: fams.length, text: [yes.length ? `Abgehakt: ${names(yes)}` : '', no.length ? `Fehlt noch: ${names(no)}` : ''].filter(Boolean).join(' · ') };
  }
  const catStats = (c) => ({ total: c.items.length, packed: c.items.filter(isDone).length });
  function findItem(id) {
    for (const c of state.trip?.categories || []) { const i = c.items.find((x) => x.id === id); if (i) return { item: i, cat: c }; }
    return {};
  }
  function syncNavCounts() {
    if (!state.trip) return;
    const s = tripStats(state.trip);
    const t = state.trips.find((x) => x.id === state.trip.id);
    if (t) { t.total = s.total; t.packed = s.packed; t.shared = isShared(state.trip); t.organizer = state.trip.organizer; }
    renderNav();
    if (state.view === 'trip') refreshTabs();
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
        <span class="trip-link__name">${esc(t.name)}${t.shared ? `<span class="trip-link__shared" title="Gemeinsam mit anderen Familien">${icon('users', 'icon icon--xs')}<span class="sr-only">(gemeinsamer Urlaub)</span></span>` : ''}</span>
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
    setWorld(null);
    $('#mobile-title').textContent = 'Packliste';
    view.innerHTML = `
      <section class="empty">
        <div class="empty__art">${icon('luggage')}</div>
        <h1>Wohin geht die nächste Reise?</h1>
        <p>Lege einen Urlaub an, füge alle Mitreisenden hinzu und sammle alles, was mit muss – von Medikamenten bis zum Sandspielzeug.</p>
        <div class="empty__actions">
          <button class="btn btn--accent btn--lg" type="button" data-action="trip-new">${icon('plus')}<span>Ersten Urlaub anlegen</span></button>
          <a class="btn btn--ghost btn--lg" href="hilfe.php">${icon('book-open')}<span>So funktioniert's</span></a>
        </div>
      </section>`;
    renderNav();
  }

  // Shared trips: which families are on board, and who sees what
  const isShared = (t) => (t?.families || []).length > 1;
  const otherFamilies = (t) => t.families.filter((f) => f.id !== state.family.id).map((f) => f.name).join(', ');
  const organizerName = (t) => t.families.find((f) => f.organizer)?.name || '';
  const isCommon = (c) => c.shared && isShared(state.trip);
  /** Common category with a section per family. */
  const hasSections = (c) => !!c.by_family && isCommon(c);
  const isOurs = (c, i) => !hasSections(c) || !i.family_id || i.family_id === state.family.id;
  /** Sections of a category: for everyone, the own family, then the others. */
  function sectionsOf() {
    const fams = [...state.trip.families].sort((a, b) => (b.id === state.family.id) - (a.id === state.family.id));
    return [{ id: 0, name: 'Für alle' }, ...fams.map((f) => ({ id: f.id, name: f.name }))];
  }
  const sectionItems = (c, id) => c.items.filter((i) => (i.family_id || 0) === id);
  const scopeHtml = (common, text) => !isShared(state.trip) ? '' :
    `<p class="scope${common ? ' scope--common' : ''}">${icon(common ? 'users' : 'lock', 'icon icon--sm')}<span><strong>${common ? 'Gemeinsam' : 'Nur eure Familie'}</strong> – ${text}</span></p>`;

  function renderTrip({ animate = true } = {}) {
    const t = state.trip;
    if (!t) return renderEmpty();
    $('#mobile-title').textContent = t.name;
    document.title = `${t.name} · Packliste`;
    const persons = t.categories.filter((c) => c.kind === 'person');
    const things = t.categories.filter((c) => c.kind !== 'person');
    const cd = countdown(fam(t));
    const s = parseD(fam(t).start_date), e = parseD(fam(t).end_date);
    const days = tripDays(t);
    state.view = 'trip';
    setWorld(t.theme);

    // Preserve focus in add-rows across re-renders.
    const focused = document.activeElement?.closest?.('[data-add-cat]')?.dataset;

    view.innerHTML = `
      <div class="passrow">
        <button class="passbar" type="button" id="passbar" data-action="pass-toggle" data-theme="${esc(t.theme)}" aria-controls="pass"></button>
        <button class="passrow__wifi" type="button" id="wifi-quick" data-action="wifi" aria-label="WLAN der Unterkunft" title="WLAN der Unterkunft" hidden>${icon('wifi')}</button>
      </div>
      <article class="pass" id="pass" data-theme="${esc(t.theme)}" ${animate ? '' : 'style="animation:none"'}>
        <div class="pass__main">
          <div class="pass__actions">
            <button class="icon-btn" type="button" data-action="wifi" aria-label="WLAN der Unterkunft" title="WLAN der Unterkunft">${icon('wifi')}</button>
            <button class="icon-btn" type="button" data-action="pdf" aria-label="Als PDF exportieren" title="Als PDF exportieren">${icon('file-down')}</button>
            <button class="icon-btn" type="button" data-action="cal-sub" aria-label="Tagesplan im Kalender abonnieren" title="Im Kalender abonnieren">${icon('calendar-days')}</button>
            <button class="icon-btn" type="button" data-action="trip-reuse" aria-label="Urlaub kopieren oder als Vorlage speichern" title="Kopieren oder als Vorlage speichern">${icon('copy')}</button>
            <button class="icon-btn" type="button" data-action="trip-edit" aria-label="Urlaub bearbeiten" title="Urlaub bearbeiten">${icon('pencil')}</button>
          </div>
          <div class="pass__top">
            <span class="chip">${icon(THEME_ICON[t.theme] || 'luggage', 'icon icon--xs')}${esc(THEME_NAME[t.theme] || 'Urlaub')}</span>
            <button class="chip chip--btn" type="button" data-action="share">${icon(isShared(t) ? 'users' : 'plus', 'icon icon--xs')}<span>${isShared(t) ? `Mit ${esc(otherFamilies(t))}` : 'Mit anderer Familie reisen'}</span></button>
            ${cd ? `<span class="chip ${cd.tone ? 'chip--' + cd.tone : ''}">${esc(cd.text)}</span>` : ''}
          </div>
          <h1 class="pass__title">${esc(t.name)}</h1>
          ${t.destination ? `<p class="pass__dest">${icon('map-pin', 'icon icon--sm')}${esc(t.destination)}</p>` : ''}
          <div class="pass__legs">
            <div class="leg"><small>Abreise</small><strong>${s ? `${esc(wdFmt.format(s))}, ${esc(dFmt.format(s))}` : '–'}</strong></div>
            <div class="leg"><small>Rückreise</small><strong>${e ? `${esc(wdFmt.format(e))}, ${esc(dFmt.format(e))}` : '–'}</strong></div>
            <div class="leg" id="days-leg">${daysLegHtml(t)}</div>
            ${s && fam(t) !== t ? `<div class="leg"><small>Gemeinsam</small><strong class="leg__common">${esc(dateRange(t))}</strong></div>` : ''}
            <div class="leg"><small>${isShared(t) ? 'Von euch dabei' : 'Mitreisende'}</small><strong>${persons.length}</strong></div>
          </div>
          <div id="travel">${travelHtml(t)}</div>
          ${t.notes ? `<p class="pass__notes">${esc(t.notes)}</p>` : ''}
          <div class="scene" aria-hidden="true">${SCENES[t.theme] || ''}</div>
        </div>
        <div class="pass__stub" id="stub"></div>
      </article>

      <nav class="tabs" role="tablist" aria-label="Bereiche" id="tabs">${tabsHtml()}</nav>
      <h2 class="area-head" id="area-head"></h2>
      <div id="tab-panel" class="tab-panel" role="tabpanel" aria-labelledby="area-head"></div>`;
    renderStub(false);
    renderTab(animate);
    renderNav();
    if (focused) $(`[data-add-cat="${focused.addCat}"][data-add-fam="${focused.addFam}"] input`)?.focus();
  }

  /** Trip card: open when a trip is opened, a one-line summary inside the areas. */
  function renderPassbar() {
    const bar = $('#passbar'), t = state.trip;
    if (!bar || !t) return;
    const open = state.passOpen, cd = countdown(fam(t)), pct = `${tripStats(t).pct} % gepackt`;
    $('#pass').hidden = !open;
    $('#wifi-quick').hidden = open || !t.wifi_ssid;
    bar.classList.toggle('is-open', open);
    bar.setAttribute('aria-expanded', String(open));
    bar.innerHTML = (open
      ? '<span class="passbar__text"><small>Urlaubsübersicht einklappen</small></span>'
      : `<span class="passbar__icon">${icon(THEME_ICON[t.theme] || 'luggage')}</span>
        <span class="passbar__text"><strong class="passbar__wide">${esc(t.name)}</strong><strong class="passbar__slim num">${cd ? `${esc(cd.text)} · ` : ''}${pct}</strong>
          <small class="num">${esc(dateRange(fam(t)))}<span class="passbar__wide"> · ${pct}</span></small></span>
        ${cd ? `<span class="chip passbar__wide ${cd.tone ? 'chip--' + cd.tone : ''}">${esc(cd.text)}</span>` : ''}`) + icon('chevron-down', 'icon icon--sm passbar__chev');
  }

  const TABS = [
    ['pack', 'Packliste', 'luggage'], ['common', 'Gemeinsam', 'users'], ['plan', 'Tagesplan', 'calendar-days'], ['shop', 'Einkaufen', 'shopping-cart'], ['todo', 'Aufgaben', 'list-todo'],
    ['budget', 'Budget', 'wallet'], ['docs', 'Unterlagen', 'folder-lock'],
  ];
  /** The common packing list only exists while several families travel together. */
  const tabsOf = (t) => TABS.filter(([k]) => k !== 'common' || isShared(t));
  const tripHash = (tab) => `#/trip/${state.trip.id}${tab === 'pack' ? '' : '/' + tab}`;
  /** Only the packing lists and tasks carry a counter. */
  function tabCount(k) {
    const t = state.trip;
    if (k === 'pack' || k === 'common') { const st = tripStats({ categories: t.categories.filter((c) => !!isCommon(c) === (k === 'common')) }); return st.total - st.packed || ''; }
    if (k === 'todo') return (t.todos || []).filter((x) => !x.done).length || '';
    return '';
  }
  /** Phones: these areas share one button in the bottom bar and open in a small menu above it. Wide screens show them side by side. */
  const TAB_GROUPS = [
    { key: 'packing', label: 'Packen', icon: 'luggage', tabs: ['pack', 'common'] },
    { key: 'errands', label: 'Erledigen', icon: 'list-todo', tabs: ['shop', 'todo'] },
  ];
  let openTabGroup = null;
  function tabsHtml() {
    const count = (n) => (n ? `<span class="tab__count">${n}</span>` : '');
    const link = ([k, l, ic]) => `<a class="tab" role="tab" href="${tripHash(k)}" aria-selected="${state.tab === k}" data-tab="${k}">${icon(ic)}${l}${count(tabCount(k))}</a>`;
    const tabs = tabsOf(state.trip);
    return tabs.map((tab) => {
      const g = TAB_GROUPS.find((x) => x.tabs.includes(tab[0]));
      const members = g ? tabs.filter(([k]) => g.tabs.includes(k)) : [];
      if (members.length < 2) return link(tab);
      if (members[0] !== tab) return ''; // already part of its group
      const sum = members.reduce((n, [k]) => n + Number(tabCount(k)), 0);
      return `<div class="tabgrp" role="presentation">
        <button class="tab tabgrp__btn" type="button" role="tab" data-tab-group="${g.key}" aria-haspopup="true" aria-expanded="${openTabGroup === g.key}" aria-controls="tabgrp-${g.key}" aria-selected="${g.tabs.includes(state.tab)}">${icon(g.icon)}<span class="tabgrp__label">${g.label}${icon('chevron-down', 'icon tabgrp__chev')}</span>${count(sum)}</button>
        <div class="tabgrp__menu" id="tabgrp-${g.key}" role="presentation">${members.map(link).join('')}</div>
      </div>`;
    }).join('') + `<span class="tabs__live${live.ok ? '' : ' is-off'}" id="live" title="Änderungen anderer Geräte werden automatisch übernommen"><i></i>${live.ok ? 'Live' : 'Offline'}</span>`;
  }
  function refreshTabs() {
    const el = $('#tabs'), html = el && tabsHtml();
    if (!el || el.tabsHtml === html) return; // unchanged: keep focus and an open menu as they are
    el.innerHTML = el.tabsHtml = html;
  }
  function setTabGroup(key) {
    if (openTabGroup === key) return;
    openTabGroup = key;
    const el = $('#tabs');
    if (!el) return;
    if (key) el.classList.remove('is-min');
    $$('[data-tab-group]', el).forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.tabGroup === key)));
    el.tabsHtml = tabsHtml();
  }

  function renderTab(animate = false) {
    const panel = $('#tab-panel');
    if (!panel) return;
    const t = state.trip;
    if (state.tab === 'common' && !isShared(t)) { // the other family has left, or an old link
      state.tab = 'pack';
      history.replaceState(null, '', tripHash('pack'));
    }
    const [, label, ic] = TABS.find(([k]) => k === state.tab);
    $('#area-head').innerHTML = `${icon(ic)}${label}`;
    if (state.tab === 'plan') {
      const at = ['.daystrip', '.tt__scroll'].map((q) => $(q, panel)?.scrollLeft);
      panel.innerHTML = scopeHtml(true, 'Den Tagesplan mit Essen und allen Terminen macht ihr mit allen Familien zusammen.') + planHtml();
      if (at.every((x) => x === undefined)) showPlanDay(); // plan just opened: start at the current day
      else ['.daystrip', '.tt__scroll'].forEach((q, i) => { const el = $(q, panel); if (el && at[i]) el.scrollLeft = at[i]; });
      loadWeather();
    }
    else if (state.tab === 'shop') panel.innerHTML = shopHtml();
    else if (state.tab === 'todo') panel.innerHTML = todoHtml();
    else if (state.tab === 'budget') panel.innerHTML = budgetHtml();
    else if (state.tab === 'docs') panel.innerHTML = tripDocsHtml(t);
    else {
      const at = $('.dayhub__cards', panel)?.scrollLeft;
      panel.innerHTML = state.tab === 'common' ? commonHtml(animate) : packHtml(animate);
      scrollDayHub(at);
      applyFilter();
      loadWeather();
    }
    refreshTabs();
  }

  const packToolbarHtml = (common = false) => `
      <div class="toolbar" style="margin-top:22px">
        <div class="search">${icon('search')}<input type="search" id="search" placeholder="Suchen, z. B. „Ladekabel“" value="${esc(state.search)}" aria-label="Einträge durchsuchen"></div>
        <div class="seg" role="group" aria-label="Filter">
          ${[['all', 'Alle'], ['open', 'Offen'], ['packed', 'Gepackt']].map(([k, l]) => `<button type="button" data-filter="${k}" aria-pressed="${state.filter === k}">${l}</button>`).join('')}
        </div>
        <span class="toolbar__spacer"></span>
        <button class="btn btn--sm" type="button" data-action="cat-new" data-kind="thing" ${common ? 'data-common="1"' : ''}>${icon('plus', 'icon icon--sm')}<span>Kategorie</span></button>
      </div>`;

  function packHtml(animate) {
    const t = state.trip;
    const persons = t.categories.filter((c) => c.kind === 'person');
    const things = t.categories.filter((c) => c.kind !== 'person' && !isCommon(c));
    return `
      <div id="weather">${dayHubHtml()}</div>
      <div id="season">${seasonHtml()}</div>
      ${memoryHtml()}
      ${scopeHtml(false, 'jede Familie hat ihre eigene Packliste. Was alle betrifft, steht im Bereich „Gemeinsam“.')}
      ${packToolbarHtml()}

      <div class="section-head"><h2>Mitreisende</h2><span>${plural(persons.length, 'Person', 'Personen')}</span>
        <label class="switch switch--sm section-head__switch"><input type="checkbox" data-change="persons-closed" ${t.persons_closed ? 'checked' : ''}><i></i>Keine weiteren Personen</label></div>
      <div class="board">${persons.map((c, i) => catHtml(c, i, animate)).join('')}
        ${t.persons_closed ? '' : `<button class="cat cat--new" type="button" data-action="cat-new" data-kind="person" ${animate ? `style="--i:${persons.length}"` : 'style="animation:none"'}>
          <span class="plus">${icon('user')}</span><strong>Person hinzufügen</strong><small>Jede Person bekommt ihre eigene Liste</small>
        </button>`}
      </div>

      <div class="section-head"><h2>${isShared(t) ? 'Sachen für eure ganze Familie' : 'Sachen für alle'}</h2><span>${plural(things.length, 'Kategorie', 'Kategorien')}</span></div>
      <div class="board">${things.map((c, i) => catHtml(c, i, animate)).join('')}
        <button class="cat cat--new" type="button" data-action="cat-new" data-kind="thing" ${animate ? `style="--i:${things.length}"` : 'style="animation:none"'}>
          <span class="plus">${icon('package')}</span><strong>Kategorie hinzufügen</strong><small>z. B. Spielzeug, Technik, Lebensmittel</small>
        </button>
      </div>`;
  }

  /** Common packing list of all families (tab of its own). */
  function commonHtml(animate) {
    const common = state.trip.categories.filter(isCommon);
    return `
      ${scopeHtml(true, 'alle Familien sehen und ergänzen diese Kategorien. Was für alle ist, hakt jede Familie selbst ab – erledigt ist es, wenn alle abgehakt haben. Zum Umsortieren am Griff links ziehen.')}
      ${packToolbarHtml(true)}
      <div class="board">${common.map((c, i) => catHtml(c, i, animate)).join('')}
        <button class="cat cat--new" type="button" data-action="cat-new" data-kind="thing" data-common="1" ${animate ? `style="--i:${common.length}"` : 'style="animation:none"'}>
          <span class="plus">${icon('users')}</span><strong>Gemeinsame Kategorie</strong><small>z. B. Grillen, Spiele, Strandmuschel</small>
        </button>
      </div>`;
  }

  function renderStub(celebrateIfDone) {
    const stub = $('#stub');
    if (!stub || !state.trip) return;
    renderPassbar();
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

  // Collapsed lists: remembered per trip on this device.
  const closedKey = () => `pl-cats-closed-${state.trip.id}`;
  function closedCats() {
    if (state.closedFor !== state.trip.id) {
      let ids = [];
      try { ids = JSON.parse(stored(closedKey(), '[]')); } catch { /* damaged entry */ }
      state.closedCats = new Set(Array.isArray(ids) ? ids : []);
      state.closedFor = state.trip.id;
    }
    return state.closedCats;
  }
  function toggleCat(id) {
    const closed = closedCats();
    if (closed.has(id)) closed.delete(id); else closed.add(id);
    store(closedKey(), JSON.stringify([...closed].filter((x) => state.trip.categories.some((c) => c.id === x))));
    applyFilter();
  }
  /** While searching every list is open, otherwise matches would stay hidden. */
  const isCatClosed = (c) => closedCats().has(c.id) && !state.search.trim();

  function catHtml(c, i, animate) {
    const st = catStats(c);
    const done = st.total > 0 && st.packed === st.total;
    const head = c.kind === 'person' ? avatar(c.name) : `<span class="cat__icon">${icon(c.icon)}</span>`;
    return `
      <section class="cat${done ? ' is-done' : ''}${isCatClosed(c) ? ' is-closed' : ''}" data-cat="${c.id}" style="${animate ? `--i:${i}` : 'animation:none'}" aria-labelledby="cat-h-${c.id}">
        <header class="cat__head">
          ${head}
          <div class="cat__title">
            <h3 id="cat-h-${c.id}"><button class="cat__toggle" type="button" data-action="cat-toggle" aria-expanded="${!isCatClosed(c)}" aria-controls="cat-b-${c.id}">${esc(c.name)}</button></h3>
            <p data-cat-count>${catCountHtml(st)}</p>
          </div>
          <span class="cat__ring" style="--p:${st.total ? (st.packed / st.total) * 100 : 0}" aria-hidden="true" data-cat-ring ${st.total ? '' : 'hidden'}></span>
          ${icon('chevron-down', 'icon icon--sm cat__chev')}
          <div class="cat__menu-wrap">
            <button class="icon-btn" type="button" data-action="cat-menu" aria-haspopup="menu" aria-expanded="false" aria-label="Optionen für ${esc(c.name)}">${icon('ellipsis')}</button>
          </div>
        </header>
        <div class="cat__body" id="cat-b-${c.id}" ${isCatClosed(c) ? 'hidden' : ''}>
        ${hasSections(c) ? sectionsOf().map((s) => sectionHtml(c, s)).join('') : `<ul class="items">${byTick(c.items).map(itemHtml).join('')}</ul>`}
        ${c.items.length ? '' : `<p class="cat__empty">${c.kind === 'person' ? `Was braucht ${esc(c.name)}?` : 'Noch leer.'} Tippe unten den ersten Eintrag.</p>`}
        <p class="filter-empty" hidden>Nichts passt zum Filter.</p>
        ${hasSections(c) ? '' : addRowHtml(c, 0, c.name)}
        </div>
      </section>`;
  }
  const addRowHtml = (c, famId, label) => `
        <label class="add-row" data-add-cat="${c.id}" data-add-fam="${famId}">
          ${icon('plus')}<span class="sr-only">Neuer Eintrag für ${esc(label)}</span>
          <input type="text" maxlength="150" placeholder="Eintrag hinzufügen …" enterkeyhint="done" autocomplete="off">
        </label>`;
  const sectionCount = (items) => items.length ? `${items.filter(isDone).length}/${items.length}` : '';
  function sectionHtml(c, s) {
    const items = sectionItems(c, s.id);
    return `<section class="cat__sec" data-sec="${s.id}" aria-label="${esc(c.name)}: ${esc(s.name)}">
          <h4><span>${esc(s.name)}</span><small data-sec-count>${sectionCount(items)}</small></h4>
          <ul class="items">${byTick(items).map(itemHtml).join('')}</ul>
          ${addRowHtml(c, s.id, `${c.name}, ${s.name}`)}
        </section>`;
  }

  const catCountHtml = (st) => !st.total ? 'Noch keine Einträge' : st.packed === st.total
    ? `${icon('check', 'icon icon--xs')}Alles drin · ${st.total}`
    : `<span class="num">${st.packed}/${st.total}</span> gepackt`;

  function daysLegHtml(t) {
    const days = tripDays(t), auto = autoDays(t);
    if (!t.organizer || fam(t) !== t) return `<small>Tage vor Ort</small><strong class="num">${days ?? '–'}</strong>`;
    return `<small>Tage vor Ort</small>
      <span class="stepper"><button type="button" data-action="days" data-delta="-1" aria-label="Einen Tag weniger">−</button>
        <strong class="num" aria-live="polite">${days ?? '–'}</strong>
        <button type="button" data-action="days" data-delta="1" aria-label="Einen Tag mehr">+</button></span>
      ${t.stay_days && auto && t.stay_days !== auto ? `<span class="leg__hint">laut Daten ${auto} · <button type="button" data-action="days-auto">zurücksetzen</button></span>` : ''}`;
  }

  const mapLink = (q) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(q)}`;
  function keyHtml(t) {
    if (!t.key_pickup && !t.key_pickup_note) return '';
    return `<p class="travel__key">${icon('key-round', 'icon icon--sm')}<span><strong>Schlüssel abholen${t.key_pickup ? ':' : ''}</strong> ${t.key_pickup ? `<a href="${mapLink(t.key_pickup)}" target="_blank" rel="noopener">${esc(t.key_pickup)}</a>` : ''}${t.key_pickup_note ? `<small>${esc(t.key_pickup_note)}</small>` : ''}</span></p>`;
  }
  const wifiLineHtml = (t) => (t.wifi_ssid ? `<p class="travel__key">${icon('wifi', 'icon icon--sm')}<span><strong>WLAN:</strong> ${esc(t.wifi_ssid)} · <button class="link-btn" type="button" data-action="wifi">Verbinden</button></span></p>` : '');
  function travelHtml(t) {
    return travelCoreHtml(t) + keyHtml(t) + wifiLineHtml(t);
  }
  function travelCoreHtml(t) {
    t = fam(t);
    if (!t.house_address && !t.organizer) {
      return `<div class="travel travel--cta">${icon('car-front', 'icon icon--sm')}<span>Die Adresse der Unterkunft trägt „${esc(organizerName(t))}“ ein – dann rechnet die App eure Fahrzeit aus.</span></div>`;
    }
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
    const sug = dur && !loading ? departureSuggestion(t) : null;
    if (sug) {
      const same = t.departure_time === sug.time;
      const head = same
        ? `Abfahrt passt – ihr seid ${sug.label} um <strong>${esc(sug.target)}</strong> da`
        : `Vorschlag: Abfahrt <strong>${esc(wdFmt.format(sug.dep))} ${esc(sug.time)}</strong> – damit ihr ${sug.label} um <strong>${esc(sug.target)}</strong> da seid`;
      facts.push(`<span class="travel__sug${same ? ' is-set' : ''}">${icon(same ? 'circle-check' : 'history')}<span>${head}<small>${esc(sug.explain)}</small></span>${same || sug.prevDay ? '' : `<button type="button" data-action="dep-take" data-time="${esc(sug.time)}">Übernehmen</button>`}</span>`);
    }
    if (dur && !loading) {
      if (t.start_date && t.departure_time) {
        const dep = new Date(`${t.start_date}T${t.departure_time}:00`);
        const arr = new Date(dep.getTime() + dur * 1000);
        const arrB = new Date(arr.getTime() + breakMin(dur) * 60000);
        facts.push(`<span>${icon('clock')}Abfahrt <strong>${esc(wdFmt.format(dep))} ${tFmt(dep)}</strong></span>`);
        facts.push(`<span>${icon('flag')}Ankunft ca. <strong>${tFmt(arr)}</strong>${breakMin(dur) ? ` · mit Pausen <strong>${tFmt(arrB)}</strong>` : ''}</span>`);
        if (t.checkin_time && !t.later) {
          const ci = new Date(`${t.start_date}T${t.checkin_time}:00`);
          const diff = Math.round((ci - arrB) / 60000);
          facts.push(`<span>${icon('key-round')}Check-in ab <strong>${esc(t.checkin_time)}</strong>${diff > 0 ? ` – ihr seid ca. ${fmtDur(diff * 60)} früher da` : diff < 0 ? ` – <strong style="color:var(--danger)">${fmtDur(-diff * 60)} nach</strong> Check-in-Beginn` : ''}</span>`);
        }
      } else if (!sug) {
        note = `Tipp: Abfahrtszeit eintragen, dann rechnet die App die Ankunft aus – oder Check-in bzw. Wunsch-Ankunft eintragen, dann schlägt sie die Abfahrt vor. <button type="button" data-action="trip-edit" data-focus="t-arrive">Ankunft eintragen</button>`;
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
  /**
   * Backwards calculation: when do we have to leave to arrive at the desired time (or check-in)?
   * Driving time + breaks (15 min per 2 h) + reserve (10 % of the driving time, at least 15 min), rounded down to 5 minutes.
   */
  function departureSuggestion(t) {
    t = fam(t);
    const target = t.arrive_by || (t.later ? null : t.checkin_time); // check-in is on the first common day
    const dur = t.route_duration_s;
    if (!target || !dur || !t.start_date) return null;
    const brk = breakMin(dur) * 60;
    const reserve = Math.max(15 * 60, Math.round(dur * 0.1 / 60) * 60);
    const arr = new Date(`${t.start_date}T${target}:00`);
    const dep = new Date(arr.getTime() - (dur + brk + reserve) * 1000);
    dep.setMinutes(dep.getMinutes() - (dep.getMinutes() % 5), 0, 0);
    const prevDay = dep.getDate() !== arr.getDate();
    return {
      dep, time: tFmt(dep), target, label: t.arrive_by ? 'zur Wunsch-Ankunft' : 'zum Check-in',
      explain: `${fmtDur(dur)} Fahrt${brk ? ` + ${fmtDur(brk)} Pausen` : ''} + ${fmtDur(reserve)} Reserve${prevDay ? ' · Abfahrt schon am Vortag!' : ''}`,
      prevDay,
    };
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

  const isOpenDoc = (d) => state.docOpen.includes(d.kind);
  /** Marks a link to a document's file so that PDFs open in the viewer. */
  const pdfAttrs = (d) => (d.mime === 'application/pdf' ? ` data-pdf="${esc(d.title)}"${isOpenDoc(d) ? '' : ' data-pdf-locked'}` : '');
  const docAddBtn = (kind, ic, text, hint) => `<button class="doc doc--new" type="button" data-action="doc-new" data-kind="${kind}">${icon(ic)}<span>${text}</span><small>${hint}</small></button>`;
  /** Trip "Unterlagen" tab: only the open bookings and tickets, shared with all families of the trip. Protected papers live in the emergency folder. */
  function tripDocsHtml(trip) {
    const open = (trip.documents || []).filter(isOpenDoc);
    return `
      <div class="section-head"><h2>Buchungen & Tickets</h2><span>${icon('users', 'icon icon--xs')} ohne Passwort, für alle mitreisenden Familien</span></div>
      <div class="docs">${open.map((d) => docHtml(d, trip)).join('')}${docAddBtn('booking', 'upload', 'Buchung, Ticket & Co. ablegen', 'Auch Gästekarten, E-Mails und Infos – antippen oder Dateien hierher ziehen')}${docAddBtn('portal', 'external-link', 'Link zum Gästeportal', 'Nur die Adresse, ohne Dokument')}</div>
      <p class="docs__hint">${icon('folder-lock', 'icon icon--xs')}<span>Ausweise, Krankenkasse & Versicherungen liegen geschützt in der <button class="link-btn" type="button" data-action="go-vault">Notfallmappe</button>.</span></p>`;
  }
  /** Emergency folder: only the password-protected papers, grouped by trip – plus "Immer dabei" for the ones without a trip. */
  function vaultDocsHtml(docs) {
    const head = `<div class="section-head"><h2>Geschützte Unterlagen</h2><span>${icon('lock', 'icon icon--xs')} nur eure Familie, mit Passwort${state.vault.unlocked ? ` · ${vaultBadge()}` : ''}</span></div>`;
    if (!state.vault.unlocked) return head + vaultHtml();
    const addId = docAddBtn('id', 'id-card', 'Ausweis oder Karte ablegen', 'Pass, Krankenkasse, Versicherung, Führerschein');
    const byTrip = new Map();
    for (const d of docs.filter((d) => !isOpenDoc(d))) { const k = d.trip_id || 0; if (!byTrip.has(k)) byTrip.set(k, []); byTrip.get(k).push(d); }
    const tripKeys = [...byTrip.keys()].filter((k) => k !== 0).sort((a, b) => {
      const ia = state.trips.findIndex((t) => t.id === a), ib = state.trips.findIndex((t) => t.id === b);
      return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
    });
    const group = (label, ic, arr, trip, extra = '') => `<h3 class="docs__group">${icon(ic, 'icon icon--sm')}${esc(label)}</h3>
        <div class="docs">${arr.map((d) => docHtml(d, trip)).join('')}${extra}</div>`;
    let out = group('Immer dabei', 'folder-lock', byTrip.get(0) || [], null, addId);
    for (const k of tripKeys) { const trip = state.trips.find((t) => t.id === k); out += group(trip?.name || 'Reise', 'calendar-days', byTrip.get(k), trip || null); }
    return head + out;
  }
  const urlHost = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return 'Link'; } };
  function docHtml(d, trip) {
    const end = trip ? (fam(trip).end_date || fam(trip).start_date) : null;
    const badges = [];
    if (d.family) badges.push(`<span class="doc__badge">${icon('users')}von ${esc(d.family)}</span>`);
    if (d.trip_id === null) badges.push(`<span class="doc__badge">${icon('folder-lock')}Immer dabei${isOpenDoc(d) ? ' · nur eure Familie' : ''}</span>`);
    if (d.valid_until) {
      const vu = parseD(d.valid_until);
      const limit = end ? parseD(end) : today();
      const soon = new Date(limit); soon.setMonth(soon.getMonth() + 6);
      const cls = vu < limit ? 'doc__badge--warn' : vu < soon ? 'doc__badge--soon' : 'doc__badge--ok';
      const label = vu < today() ? 'Abgelaufen' : vu < limit ? 'Läuft vor Reiseende ab' : 'Gültig bis';
      badges.push(`<span class="doc__badge ${cls}">${icon(vu < limit ? 'triangle-alert' : 'calendar')}${label} ${esc(dFmtY.format(vu))}</span>`);
    }
    if (d.url) badges.push(`<a class="doc__badge doc__link" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${icon('external-link')}${esc(urlHost(d.url))}</a>`);
    if (!d.has_file && !d.url && !(isOpenDoc(d) && d.notes)) badges.push(`<span class="doc__badge">Ohne Datei</span>`);
    const kind = state.docKinds[d.kind] || 'Dokument';
    const tripName = !trip && d.trip_id ? state.trips.find((x) => x.id === d.trip_id)?.name : null;
    return `<article class="doc" data-doc="${d.id}">
      <span class="doc__icon">${icon(DOC_ICON[d.kind] || 'paperclip')}</span>
      <span class="doc__title">${esc(d.title)}</span>
      <span class="doc__meta">${esc([kind, d.person, tripName].filter(Boolean).join(' · '))}</span>
      ${isOpenDoc(d) && d.notes ? `<span class="doc__notes">${esc(d.notes)}</span>` : ''}
      ${badges.length ? `<span class="doc__badges">${badges.join('')}</span>` : ''}
      <span class="doc__actions">
        ${d.has_file ? `<a class="icon-btn" href="files.php?id=${d.id}"${pdfAttrs(d)} target="_blank" rel="noopener" aria-label="${esc(d.title)} öffnen" title="Öffnen">${icon('external-link')}</a>` : ''}
        ${d.family ? '' : `<button class="icon-btn" type="button" data-action="doc-edit" aria-label="${esc(d.title)} bearbeiten" title="Bearbeiten">${icon('pencil')}</button>`}
      </span>
    </article>`;
  }

  const gripHtml = (i) => (isCommon(state.trip.categories.find((c) => c.id === i.category_id) || {}) ? `<button class="item__grip" type="button" data-grip aria-label="${esc(i.name)} verschieben: ziehen oder Pfeiltasten" title="Ziehen zum Verschieben">${icon('grip-vertical', 'icon icon--sm')}</button>` : '');
  function itemHtml(i) {
    const openD = i.details.filter((d) => !d.done).length;
    const meta = [];
    if (i.packed_by) { const k = ticksOf(i); meta.push(`<span class="badge badge--ticks${k.n === k.total ? ' is-full' : ''}" title="${esc(k.text)}">${icon('users')}<span class="sr-only">Familien abgehakt: </span>${k.n}/${k.total}</span>`); }
    if (i.details.length) meta.push(`<span class="badge${openD && !i.packed ? ' is-open' : ''}" title="${i.details.length} Details, ${openD} offen">${icon('list-checks')}${i.details.length - openD}/${i.details.length}</span>`);
    if (i.notes) meta.push(`<span class="badge" title="Hat eine Notiz">${icon('pencil')}</span>`);
    if (i.to_buy) meta.push(`<span class="badge is-buy" title="Muss noch gekauft werden">${icon('shopping-cart')}</span>`);
    if (i.forgotten) meta.push(`<span class="badge is-forgot" title="Hat im Urlaub gefehlt">${icon('history')}</span>`);
    return `
      <li class="item${isDone(i) ? ' is-packed' : ''}${state.itemId === i.id ? ' is-selected' : ''}" data-item="${i.id}">
        <span class="swipe-bg" aria-hidden="true"><span class="swipe-bg__pack">${icon('check')}<b></b></span></span>
        <span class="swipe-tray" inert>
          <button type="button" data-action="qty-dec" aria-label="Menge verringern">${icon('minus')}</button>
          <button type="button" data-action="qty-inc" aria-label="Menge erhöhen">${icon('plus')}</button>
          <button type="button" class="is-danger" data-action="swipe-del" aria-label="${esc(i.name)} löschen">${icon('trash-2')}</button>
        </span>
        ${gripHtml(i)}
        <button class="pack" type="button" role="checkbox" aria-checked="${i.packed}" aria-label="${esc(i.name)} gepackt" data-action="toggle"><span class="pack__box">${checkSvg}</span></button>
        <button class="item__open" type="button" data-action="item-open" aria-label="${esc(i.name)} – Details öffnen">
          <span class="item__name">${esc(i.name)}</span>
          ${qtyChip(i)}
          <span class="item__meta">${meta.join('')}${icon('chevron-right', 'icon item__chev')}</span>
        </button>
        <button class="icon-btn icon-btn--danger item__del" type="button" data-action="swipe-del" aria-label="${esc(i.name)} löschen" title="Löschen">${icon('trash-2', 'icon icon--sm')}</button>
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
      li.classList.toggle('is-packed', isDone(item));
      $('.item__open', li).replaceWith($('.item__open', next));
    }
    if (quiet) return;
    const { cat } = findItem(item.id);
    if (cat) { refreshCatHead(cat); if (li) { const next = item.packed && nextOpen(li); reorderItems(li, cat, item); if (next) next.focus({ preventScroll: true }); } }
    renderStub(true);
    syncNavCounts();
    applyFilter();
  }

  /** A ticked entry moves up, the focus stays below: checkbox of the next open entry (or the one before, at the end of the list).
      Look it up before reordering, focus it afterwards – moving an element in the DOM drops its focus. */
  function nextOpen(li) {
    if (!li.contains(document.activeElement)) return null;
    const all = [...li.parentElement.children], at = all.indexOf(li);
    const next = [...all.slice(at + 1), ...all.slice(0, at).reverse()]
      .find((el) => !el.classList.contains('hidden-by-filter') && $('.pack', el)?.getAttribute('aria-checked') === 'false');
    return next ? $('.pack', next) : null;
  }

  /** Brings a list into order after an entry was ticked. The entry itself stays in the DOM (check animation), the others move around it.
      The page must not scroll along: see overflow-anchor on .items. */
  function reorderItems(li, cat, item) {
    const now = [...li.parentElement.children];
    const els = new Map(now.map((el) => [Number(el.dataset.item), el]));
    const want = byTick(hasSections(cat) ? sectionItems(cat, item.family_id || 0) : cat.items).map((i) => els.get(i.id)).filter(Boolean);
    if (want.length !== now.length || want.every((el, k) => el === now[k])) return;
    const top = new Map(reduceMotion ? [] : now.map((el) => [el, el.getBoundingClientRect().top]));
    const at = want.indexOf(li);
    want.slice(0, at).forEach((el) => li.before(el));
    want.slice(at + 1).reverse().forEach((el) => li.after(el));
    for (const [el, y] of top) {
      const dy = y - el.getBoundingClientRect().top;
      if (dy) el.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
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
    el.querySelectorAll('[data-sec]').forEach((s) => { $('[data-sec-count]', s).textContent = sectionCount(sectionItems(cat, Number(s.dataset.sec))); });
    $('.cat__empty', el)?.toggleAttribute('hidden', st.total > 0);
  }

  function applyFilter() {
    const q = state.search.trim().toLowerCase();
    for (const c of state.trip?.categories || []) {
      const el = $(`[data-cat="${c.id}"]`);
      if (!el) continue;
      const closed = isCatClosed(c), toggle = $('.cat__toggle', el);
      el.classList.toggle('is-closed', closed);
      $('.cat__body', el).hidden = closed;
      toggle.setAttribute('aria-expanded', String(!closed));
      toggle.disabled = !!q;
      let visible = 0;
      for (const i of c.items) {
        const li = $(`[data-item="${i.id}"]`, el);
        const byFilter = state.filter === 'all' || (state.filter === 'packed') === isDone(i);
        const hay = (i.name + ' ' + (i.notes || '') + ' ' + i.details.map((d) => d.text).join(' ')).toLowerCase();
        const show = byFilter && (!q || hay.includes(q) || c.name.toLowerCase().includes(q));
        li?.classList.toggle('hidden-by-filter', !show);
        if (show) visible++;
      }
      $('.filter-empty', el).hidden = !(c.items.length && !visible);
    }
  }

  // ---------------------------------------------------------------- weather
  const WMO = (c) => c === 0 ? ['sun', 'Sonnig'] : c <= 2 ? ['cloud-sun', 'Heiter'] : c === 3 || c === 45 || c === 48 ? ['cloud', 'Bewölkt']
    : (c >= 71 && c <= 77) || c === 85 || c === 86 ? ['cloud-snow', 'Schnee'] : c >= 95 ? ['cloud-rain', 'Gewitter'] : ['cloud-rain', 'Regen'];
  const nameKey = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const tripHasItem = (name) => state.trip.categories.some((c) => c.items.some((i) => nameKey(i.name) === nameKey(name)));

  function weatherTips(days) {
    const tips = [];
    const add = (name, why, ic) => { if (!tips.some((x) => x.name === name)) tips.push({ name, why, ic }); };
    for (const d of days) {
      const snowy = (d.code >= 71 && d.code <= 77) || d.code === 85 || d.code === 86 || (d.tmax ?? 99) <= 2;
      if (!snowy && ((d.rain_prob ?? 0) >= 50 || (d.rain_mm ?? 0) >= 3)) { add('Regenjacke', 'Regen angesagt', 'cloud-rain'); add('Regenschirm', 'Regen angesagt', 'umbrella'); }
      if ((d.tmax ?? 0) >= 25) { add('Sonnencreme', `bis ${Math.round(d.tmax)} °C`, 'sun'); add('Sonnenhut', `bis ${Math.round(d.tmax)} °C`, 'sun'); }
      if ((d.uv ?? 0) >= 6) add('Sonnencreme LSF 50', `UV-Index ${Math.round(d.uv)}`, 'sun');
      if ((d.tmin ?? 99) <= 5) { add('Mütze', `nachts ${Math.round(d.tmin)} °C`, 'snowflake'); add('Handschuhe', `nachts ${Math.round(d.tmin)} °C`, 'snowflake'); }
      if ((d.tmin ?? 99) <= 0 || (d.code >= 71 && d.code <= 86)) add('Winterjacke', 'Frost oder Schnee', 'snowflake');
      if ((d.wind ?? 0) >= 40) add('Windjacke', `Wind bis ${Math.round(d.wind)} km/h`, 'cloud');
    }
    return tips;
  }

  // Suggestions can be switched off per trip (remembered on this device, like single dismissed ones).
  const tipsOff = (kind) => { try { return localStorage.getItem(`pl-tips-off-${kind}-${state.trip.id}`) === '1'; } catch { return false; } };
  const tipsToggle = (kind, label) => `<button class="link-btn" type="button" data-action="tips-toggle" data-kind="${kind}">${label}</button>`;
  function weatherTipsHtml(tips) {
    if (!tips.length) return '';
    if (tipsOff('weather')) return `<div class="tips-foot">${tipsToggle('weather', 'Packvorschläge zum Wetter anzeigen')}</div>`;
    return `<div class="tips">${tips.map((x) => tripHasItem(x.name)
        ? `<span class="tip is-done">${icon('check')}${esc(x.name)}</span>`
        : `<span class="tip">${icon(x.ic)}${esc(x.name)} <small style="color:var(--ink-3)">${esc(x.why)}</small><button type="button" data-action="tip-add" data-name="${esc(x.name)}">+ Aufnehmen</button></span>`).join('')}</div>
      <div class="tips-foot">${tipsToggle('weather', 'Vorschläge ausblenden')}</div>`;
  }
  /** Packing suggestions only look at the days the family is there. */
  const ourWeather = (t, days) => { const f = fam(t); return f === t ? days : days.filter((d) => d.date >= f.start_date && d.date <= f.end_date); };
  function weatherHtml() {
    const t = state.trip;
    const w = state.weatherFor === t.id ? state.weather : null;
    if (!t.start_date) return '';
    if (!w) return `<div class="panel weather"><p class="weather__info">${icon('cloud-sun')}Wettervorhersage wird geladen …</p></div>`;
    if (w.status === 'past' || w.status === 'nodate') return '';
    if (w.status === 'later') return `<div class="panel weather"><p class="weather__info">${icon('cloud-sun')}Die Wettervorhersage für ${esc(t.destination || 'das Reiseziel')} gibt es ab dem ${esc(dFmtY.format(parseD(w.available_from)))} (höchstens 16 Tage im Voraus).</p></div>`;
    if (w.status === 'noplace') return `<div class="panel weather"><p class="weather__info">${icon('cloud-sun')}Für die Wettervorhersage bitte Reiseziel oder Adresse der Unterkunft eintragen.</p></div>`;
    if (w.status !== 'ok') return `<div class="panel weather"><p class="weather__info">${icon('triangle-alert')}${esc(w.error || 'Wetter nicht verfügbar.')} <button class="link-btn" type="button" data-action="weather-reload">Erneut laden</button></p></div>`;
    const tips = weatherTips(ourWeather(t, w.days));
    return `<div class="panel weather">
      <div class="weather__head"><h3>${icon('cloud-sun')}Wetter am Zielort</h3><span class="panel__lead">${esc(shortAddr(w.place))}${w.partial ? ' · weitere Tage folgen, sobald verfügbar' : ''} · Open-Meteo</span></div>
      <div class="weather__days">${w.days.map((d) => { const [ic, lbl] = WMO(d.code); const dt = parseD(d.date); return `<div class="wday" title="${lbl}">
        <small>${esc(wdFmt.format(dt))} ${dt.getDate()}.</small>${icon(ic)}<strong>${Math.round(d.tmax)}°</strong><span>${Math.round(d.tmin)}°</span>
        <span class="rain">${d.rain_prob != null ? d.rain_prob + ' %' : ''}</span></div>`; }).join('')}</div>
      ${weatherTipsHtml(tips)}
    </div>`;
  }

  /**
   * Day hub: one card per holiday day with weather, meals and activities – tap opens the day in the day plan.
   * Without days (no dates) the plain weather panel is shown.
   */
  function dayHubHtml() {
    const t = state.trip;
    const n = planDayCount(t);
    if (!n) return weatherHtml();
    const w = state.weatherFor === t.id ? state.weather : null;
    const p = plan();
    const now = today();
    let info = '';
    if (t.start_date && !w) info = 'Wettervorhersage wird geladen …';
    else if (w?.status === 'later') info = `Wetter ab ${dFmtY.format(parseD(w.available_from))} (höchstens 16 Tage im Voraus)`;
    else if (w?.status === 'noplace') info = 'Für das Wetter Reiseziel oder Unterkunft eintragen';
    else if (w?.status === 'ok') info = `Wetter: ${shortAddr(w.place)} · Open-Meteo${w.partial ? ' · weitere Tage folgen' : ''}`;
    const errHtml = w && !['ok', 'later', 'noplace', 'past', 'nodate'].includes(w.status)
      ? `<p class="weather__info">${icon('triangle-alert')}${esc(w.error || 'Wetter nicht verfügbar.')} <button class="link-btn" type="button" data-action="weather-reload">Erneut laden</button></p>` : '';
    const cards = Array.from({ length: n }, (_, i) => {
      const k = i + 1;
      const d = dayDate(t, k);
      const wd = dayWeather(t, k);
      const meals = p.meals.filter((m) => m.day_no === k);
      const acts = p.activities.filter((a) => a.day_no === k);
      const isToday = d && daysBetween(now, d) === 0;
      const away = awayOn(t, k).some((f) => f.id === state.family.id);
      const past = d && d < now;
      const wHtml = wd ? (() => { const [ic, lbl] = WMO(wd.code); return `<span class="dcard__w" title="${esc(lbl)}">${icon(ic)}<strong>${Math.round(wd.tmax)}°</strong><span>${Math.round(wd.tmin)}°</span>${wd.rain_prob != null ? `<em>${wd.rain_prob} %</em>` : ''}</span>`; })()
        : `<span class="dcard__w is-none">${icon('cloud-sun')}<span>${past ? 'vorbei' : 'noch kein Wetter'}</span></span>`;
      const mealLines = Object.entries(MEAL_SLOT).map(([slot, [lbl, ic]]) => {
        const m = meals.find((x) => x.slot === slot);
        return m ? `<li title="${esc(lbl)}">${icon(ic, 'icon icon--xs')}<span>${esc(m.title || (m.eat_out ? 'Auswärts essen' : lbl))}${m.kids_title != null ? ` · ${esc(kidsLabel(m))}` : ''}</span></li>` : '';
      }).join('');
      const actLines = acts.slice(0, 3).map((a) => `<li class="${a.done ? 'is-done' : ''}" style="${kindCss(a.kind)}">${a.start_time ? `<b class="num">${esc(a.start_time)}</b>` : icon(kindIcon(a), 'icon icon--xs')}<span>${esc(a.title)}${actWho(a) ? ` · ${esc(actWho(a))}` : ''}</span></li>`).join('')
        + (acts.length > 3 ? `<li class="dcard__more">+ ${acts.length - 3} weitere</li>` : '');
      const rainNote = rainy(wd) && !acts.some((a) => a.bad_weather) ? `<span class="dcard__hint">${icon('cloud-rain', 'icon icon--xs')}Regen – Schlechtwetter-Idee?</span>` : '';
      return `<button type="button" class="dcard${isToday ? ' is-today' : ''}${past ? ' is-past' : ''}${away ? ' is-away' : ''}" data-action="plan-open" data-day="${k}" aria-label="${esc(dayLabel(t, k, true))} im Tagesplan öffnen">
        <span class="dcard__head"><span><small>${isToday ? 'Heute' : `Tag ${k}`}</small><strong>${esc(d ? `${wdFmt.format(d)} ${d.getDate()}.${d.getMonth() + 1}.` : `Tag ${k}`)}</strong></span>${wHtml}</span>
        <span class="dcard__sec"><span class="dcard__label">${icon('utensils', 'icon icon--xs')}Essen</span>${mealLines ? `<ul>${mealLines}</ul>` : '<span class="dcard__empty">+ planen</span>'}</span>
        <span class="dcard__sec"><span class="dcard__label">${icon('compass', 'icon icon--xs')}Programm</span>${actLines ? `<ul>${actLines}</ul>` : '<span class="dcard__empty">frei</span>'}</span>
        ${awayNames(t, k) ? `<span class="dcard__away">${icon('house', 'icon icon--xs')}ohne ${esc(awayNames(t, k))}</span>` : ''}
        ${rainNote}
      </button>`;
    }).join('');
    const tips = w?.status === 'ok' ? weatherTips(ourWeather(t, w.days)) : [];
    return `<div class="panel weather dayhub">
      <div class="weather__head"><h3>${icon('calendar-days')}Eure Urlaubstage</h3><span class="panel__lead">${esc(info || 'Essen, Unternehmungen und Wetter pro Tag – antippen zum Planen')}</span></div>
      ${errHtml}
      <div class="dayhub__cards">${cards}</div>
      ${weatherTipsHtml(tips)}
    </div>`;
  }

  /** Day hub: back to where it was, or – when it has just been opened – today's card first. */
  function scrollDayHub(at) {
    const row = $('.dayhub__cards'), card = row && $('.dcard.is-today', row);
    if (!row) return;
    if (at !== undefined) row.scrollLeft = at;
    else if (card) row.scrollLeft += card.getBoundingClientRect().left - row.getBoundingClientRect().left - 2;
  }
  function refreshDayHub() {
    const el = $('#weather'); if (!el) return;
    const at = $('.dayhub__cards', el)?.scrollLeft;
    el.innerHTML = dayHubHtml();
    scrollDayHub(at);
  }

  async function loadWeather(force = false) {
    const t = state.trip;
    if (!t?.start_date) return;
    if (!force && state.weatherFor === t.id && state.weather) return;
    if (state.weatherLoading === t.id) return;
    state.weatherLoading = t.id;
    try {
      const { weather } = await api('weather.get', { id: t.id });
      state.weather = weather; state.weatherFor = t.id;
    } catch (err) { state.weather = { status: 'error', error: err.message }; state.weatherFor = t.id; }
    state.weatherLoading = null;
    if (state.trip?.id === t.id) refreshDayHub();
    const se = $('#season'); if (se && state.trip?.id === t.id) se.innerHTML = seasonHtml();
    if (state.tab === 'plan' && state.trip?.id === t.id && !dialog.open && !state.dragging && !$('#tab-panel')?.contains(document.activeElement)) renderTab(false);
  }

  /** Add an item by name into the best-matching category (creates "Kleidung" if there is none). */
  async function addToBestCategory(name, preferCat = null, extra = {}) {
    const t = state.trip;
    const own = t.categories.filter((c) => !isCommon(c)); // suggestions never land on the other families' lists
    let cat = (preferCat && own.find((c) => nameKey(c.name) === nameKey(preferCat)))
      || own.find((c) => c.kind === 'thing' && nameKey(c.name) === 'kleidung')
      || own.find((c) => c.kind === 'thing') || own[0];
    if (!cat) {
      const { category } = await api('category.create', { trip_id: t.id, name: preferCat || 'Kleidung', kind: 'thing', icon: 'shirt' });
      t.categories.push(category); cat = category;
    }
    let { item } = await api('item.create', { category_id: cat.id, name });
    if (Object.keys(extra).length) ({ item } = await api('item.update', { id: item.id, ...extra }));
    cat.items.push(item);
    return cat;
  }

  // ---------------------------------------------------------------- seasonal suggestions
  // p = per person (goes into every person's list), otherwise into the first matching category.
  const SEASONS = {
    winter: { name: 'Winter', ic: 'snowflake', items: [
      ['Winterjacke', 1], ['Mütze', 1], ['Schal', 1], ['Handschuhe', 1], ['Thermounterwäsche', 1], ['Warme Socken', 1], ['Gefütterte Stiefel', 1],
      ['Lippenpflege', 0, ['Reiseapotheke', 'Kulturbeutel']], ['Eiskratzer', 0, ['Autofahrt']], ['Wärmflasche', 0]] },
    spring: { name: 'Frühling', ic: 'leaf', items: [
      ['Übergangsjacke', 1], ['Regenjacke', 1], ['Pullover', 1], ['Regenschirm', 0], ['Sonnenbrille', 1],
      ['Zeckenschutz', 0, ['Reiseapotheke']], ['Heuschnupfen-Tabletten', 0, ['Reiseapotheke']]] },
    summer: { name: 'Sommer', ic: 'sun', items: [
      ['Sonnencreme', 0, ['Strand & Baden', 'Reiseapotheke']], ['After-Sun', 0, ['Strand & Baden', 'Reiseapotheke']], ['Sonnenhut', 1], ['Sonnenbrille', 1],
      ['Badesachen', 1], ['Sandalen', 1], ['Mückenschutz', 0, ['Reiseapotheke']], ['Trinkflasche', 1]] },
    autumn: { name: 'Herbst', ic: 'leaf', items: [
      ['Regenjacke', 1], ['Gummistiefel', 1], ['Pullover', 1], ['Schal', 1], ['Warme Socken', 1], ['Regenschirm', 0], ['Taschenlampe', 0, ['Technik']]] },
  };
  const monthSeason = (m) => (m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn');
  /** Seasons of the trip (start and end month; southern hemisphere shifted by half a year, tropics count as summer). */
  function tripSeasons(t) {
    t = fam(t);
    const s = parseD(t.start_date);
    if (!s) return [];
    const e = parseD(t.end_date) || s;
    const lat = /^(-?[\d.]+),/.test(t.route_to || '') ? parseFloat(t.route_to) : null;
    if (lat != null && Math.abs(lat) <= 23.5) return ['summer'];
    const shift = lat != null && lat < 0 ? 6 : 0;
    return [...new Set([s, e].map((d) => monthSeason((d.getMonth() + shift) % 12)))];
  }
  const hasLike = (name) => { const k = nameKey(name); return state.trip.categories.some((c) => c.items.some((i) => { const n = nameKey(i.name); return n === k || n.includes(k) || (n.length > 3 && k.includes(n)); })); };
  const seasonHidden = (t) => { try { return JSON.parse(localStorage.getItem('pl-season-hide-' + t.id) || '[]'); } catch { return []; } };
  function seasonList(t) {
    const hidden = seasonHidden(t);
    // Weather tips are more specific – don't suggest the same thing twice.
    const w = state.weatherFor === t.id && state.weather?.status === 'ok' ? weatherTips(ourWeather(t, state.weather.days)).map((x) => nameKey(x.name)) : [];
    const out = [];
    for (const key of tripSeasons(t)) for (const [name, perPerson, cats] of SEASONS[key].items) {
      if (out.some((x) => x.name === name) || hidden.includes(name) || w.includes(nameKey(name))) continue;
      out.push({ name, perPerson: !!perPerson, cats: cats || null, season: key, done: hasLike(name) });
    }
    return out;
  }
  function seasonHtml() {
    const t = state.trip;
    const e = parseD(fam(t).end_date) || parseD(t.start_date);
    if (!e || e < today()) return '';
    const list = seasonList(t);
    const open = list.filter((x) => !x.done);
    if (!open.length) return '';
    if (tipsOff('season')) return `<div class="tips-foot">${tipsToggle('season', 'Vorschläge zur Jahreszeit anzeigen')}</div>`;
    const seasons = tripSeasons(t).map((k) => SEASONS[k]);
    const persons = t.categories.filter((c) => c.kind === 'person').length;
    return `<section class="panel season">
      <h3>${icon(seasons[0].ic)}Passend zur Jahreszeit</h3>
      <p class="panel__lead">${esc(seasons.map((x) => x.name).join(' / '))}${t.destination ? ` in ${esc(t.destination)}` : ''} – ${persons ? 'Kleidung kommt in die Liste jeder Person, ' : ''}der Rest in die passende Kategorie.</p>
      <div class="tips">${open.map((x) => `<span class="tip">${icon(x.perPerson && persons ? 'users' : SEASONS[x.season].ic)}${esc(x.name)}
        <button type="button" data-action="season-add" data-name="${esc(x.name)}">+ Aufnehmen</button>
        <button type="button" class="tip__x" data-action="season-hide" data-name="${esc(x.name)}" aria-label="${esc(x.name)} nicht mehr vorschlagen">${icon('x', 'icon icon--xs')}</button></span>`).join('')}</div>
      <div class="panel__foot">${open.length > 1 ? `<button class="link-btn" type="button" data-action="season-add-all">Alle ${open.length} aufnehmen</button>` : ''}${tipsToggle('season', 'Vorschläge ausblenden')}</div>
    </section>`;
  }
  /** Adds a seasonal suggestion: per-person items into every person category, the rest into the best category. */
  async function addSeasonal(x) {
    const t = state.trip;
    const persons = t.categories.filter((c) => c.kind === 'person');
    if (x.perPerson && persons.length) {
      let n = 0;
      for (const c of persons) {
        if (c.items.some((i) => nameKey(i.name) === nameKey(x.name))) continue;
        const { item } = await api('item.create', { category_id: c.id, name: x.name });
        c.items.push(item); n++;
      }
      return n;
    }
    const pref = (x.cats || []).find((cn) => t.categories.some((c) => !isCommon(c) && nameKey(c.name) === nameKey(cn)));
    await addToBestCategory(x.name, pref || null);
    return 1;
  }

  // ---------------------------------------------------------------- forgotten memory
  function memoryHtml() {
    const t = state.trip;
    const here = (m) => m.times === 1 && m.last_trip === t.name;
    const missing = (t.memory || []).filter((m) => !here(m) && !tripHasItem(m.name));
    const noted = (t.memory || []).filter(here);
    const started = t.start_date && parseD(fam(t).start_date) <= today();
    if (!missing.length && !started) return '';
    return `<section class="panel memory">
      <h3>${icon('history')}${missing.length ? 'Nicht vergessen!' : 'Etwas vergessen?'}</h3>
      <p class="panel__lead">${missing.length ? 'Das hat bei früheren Urlauben gefehlt und steht noch nicht auf dieser Liste.' : 'Notiere, was gefehlt hat – beim nächsten Urlaub erinnert dich die App daran.'}</p>
      ${missing.length ? `<div class="memory__list">${missing.map((m) => `<span class="mem">${esc(m.name)} <small>${m.times > 1 ? m.times + '× vergessen' : esc(m.last_trip || '')}</small>
        <button type="button" data-action="mem-add" data-id="${m.id}">${icon('plus', 'icon icon--xs')}Aufnehmen</button>
        <button type="button" class="mem__x" data-action="mem-del" data-id="${m.id}" aria-label="${esc(m.name)} aus dem Gedächtnis entfernen">${icon('x', 'icon icon--xs')}</button></span>`).join('')}</div>` : ''}
      ${started && noted.length ? `<div class="memory__list">${noted.map((m) => `<span class="mem">${icon('check', 'icon icon--xs')}${esc(m.name)} <small>gemerkt</small>
        <button type="button" class="mem__x" data-action="mem-del" data-id="${m.id}" aria-label="${esc(m.name)} aus dem Gedächtnis entfernen">${icon('x', 'icon icon--xs')}</button></span>`).join('')}</div>` : ''}
      ${started ? `<form class="memory__add" data-form="memory"><input name="name" maxlength="150" placeholder="Was hat gefehlt? z. B. Taschenlampe" aria-label="Was hat gefehlt?"><button class="btn btn--sm" type="submit">Merken</button></form>` : ''}
    </section>`;
  }

  // ---------------------------------------------------------------- shopping
  const storeName = (id) => state.trip.stores.find((s) => s.id === id)?.name || '';
  const priceFmt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  /** "1,99 € · bis 31. Dez." with the state of the offer: not yet valid, last day, expired. */
  function offerHtml(o, label = 'Angebot') {
    if (!o) return '';
    const from = parseD(o.from), until = parseD(o.until), now = today();
    const d = (x) => dFmt.format(x);
    let cls = '', when = '';
    if (until && until < now) { cls = ' is-late'; when = `abgelaufen am ${d(until)}`; }
    else if (from && from > now) { cls = ' is-soon'; when = !until ? `ab ${d(from)}` : o.from === o.until ? `nur am ${d(from)}` : `${d(from)} bis ${d(until)}`; }
    else if (until) when = +until === +now ? 'nur noch heute' : `bis ${d(until)}`;
    const text = [label, o.price != null && priceFmt.format(o.price), when].filter(Boolean).join(' · ');
    return text && `<span class="offer${cls}">${icon('tag', 'icon icon--xs')}${text}</span>`;
  }
  const offerFields = (o = null) => `<label class="switch"><input type="checkbox" name="offer" ${o ? 'checked' : ''}><i></i>Angebot</label>
      ${offerDetails(o)}`;
  const offerDetails = (o) => `<div class="offer-fields">
        <label>Preis (€)<input type="text" name="price" inputmode="decimal" maxlength="10" placeholder="1,99" value="${o?.price != null ? o.price.toFixed(2).replace('.', ',') : ''}"></label>
        <label>Gültig ab<input type="date" name="from" value="${o?.from || ''}"></label>
        <label>Gültig bis<input type="date" name="until" value="${o?.until || ''}"></label>
      </div>`;
  const offerValues = (fd) => ({ price: fd.get('price'), from: fd.get('from'), until: fd.get('until') });
  const offerFrom = (fd) => (fd.get('offer') ? offerValues(fd) : null);
  /** Store and offer in the forms for new entries; the store stays selected for the next one. */
  const purchaseFields = (form) => storeSelect(form) + offerFields();
  const storeSelect = (form) => {
    const { stores } = state.trip;
    const last = state.addStore?.[form];
    return `${stores.length ? `<select name="store_id" aria-label="Laden"><option value="">Kein fester Laden</option>${stores.map((s) => `<option value="${s.id}" ${s.id === last ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}`;
  };
  function purchaseFrom(fd, form) {
    const store_id = Number(fd.get('store_id')) || null;
    state.addStore = { ...state.addStore, [form]: store_id };
    return { store_id, offer: form === 'offer' ? offerValues(fd) : offerFrom(fd) };
  }
  const chipRadio = (field, label, list, cur) => `<div class="chip-radio" role="radiogroup" aria-label="${label}">${list.map(([k, l]) => `<label><input type="radio" name="${field}" value="${k}" ${String(k) === String(cur) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>`;
  const storeField = (cur) => {
    const { stores } = state.trip;
    return `<div class="field"><span class="label">Laden</span>${stores.length ? chipRadio('store_id', 'Laden', [['', 'Kein fester Laden'], ...stores.map((s) => [s.id, s.name])], cur ?? '') : ''}
          <input type="text" name="store_name" maxlength="60" placeholder="${stores.length ? 'Oder neuer Laden' : 'Neuer Laden'}, z. B. Edeka" aria-label="Neuer Laden"></div>`;
  };
  // Archive of both shopping lists. Entries of the packing list count only with a date; "to_buy" off alone is not a purchase.
  const isArchived = (x) => ('to_buy' in x ? !x.to_buy && !!(x.bought_on || x.ordered_for) : x.bought);
  const statusOf = (x) => (!isArchived(x) ? { status: 'open' } : x.ordered_for ? { status: 'ordered', status_date: x.ordered_for } : { status: 'bought', status_date: x.bought_on || '' });
  /** Status, store, offer and – at the destination – department of an entry; save(values) sends them. */
  function purchaseDialog(name, entry, withDept, save) {
    const was = statusOf(entry);
    openDialog({
      title: 'Einkauf bearbeiten', lead: name,
      body: `<div class="field status-edit"><span class="label">Status</span>
          <div class="chip-radio" role="radiogroup" aria-label="Status">${[['open', 'Noch offen'], ['bought', 'Gekauft am'], ['ordered', 'Bestellt für']].map(([k, l]) => `<label><input type="radio" name="status" value="${k}" ${k === was.status ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          <input type="date" name="status_date" value="${was.status_date ?? isoD(today())}" aria-label="Datum"></div>
        <div class="field offer-edit">${offerFields(entry.offer)}</div>
        ${storeField(entry.store_id)}
        ${withDept ? `<div class="field"><span class="label">Warengruppe</span>${chipRadio('dept', 'Warengruppe', [['', 'Automatisch'], ...Object.entries(state.shopDepts)], entry.dept_set ? entry.dept : '')}</div>` : ''}`,
      onSubmit: async (fd) => {
        const now = { status: fd.get('status'), status_date: fd.get('status_date') };
        const moved = now.status !== was.status || (now.status !== 'open' && now.status_date !== was.status_date);
        if (moved && now.status !== 'open' && !now.status_date) throw new Error('Bitte ein Datum angeben.');
        await save({ ...(moved ? now : {}), store_id: Number(fd.get('store_id')) || null, store_name: fd.get('store_name'), offer: offerFrom(fd), ...(withDept ? { dept: fd.get('dept') || null } : {}) });
        renderTab(false);
      },
    });
  }
  // Offers of interest: on no shopping list until taken over. Valid ones first (ending soonest), then coming ones, expired ones last.
  function offersHtml() {
    const t = state.trip, now = isoD(today());
    const rank = ({ offer: o }) => (o.until && o.until < now ? 2 : o.from && o.from > now ? 1 : 0);
    const key = (x) => (rank(x) === 1 ? x.offer.from : x.offer.until) || '9999';
    const list = [...t.offers].sort((a, b) => rank(a) - rank(b) || key(a).localeCompare(key(b)) || a.id - b.id);
    return `<section class="panel offers">
      <h3>${icon('bookmark')}Angebote-Merkliste</h3>
      ${scopeHtml(true, 'alle Familien sehen diese Angebote, können neue merken und sie übernehmen.')}
      <p class="panel__lead">Interessante Angebote erst einmal merken. Auf eine Einkaufsliste kommen sie nur mit „Übernehmen“.</p>
      ${list.length ? `<ul class="clist">${list.map((x) => `<li class="crow crow--offer" data-offer="${x.id}">
        <span class="crow__text"><strong>${esc(x.text)}</strong>${storeName(x.store_id) ? `<small>${esc(storeName(x.store_id))}</small>` : ''}${offerHtml(x.offer, '')}</span>
        <span class="crow__side"><button class="btn btn--sm" type="button" data-action="offer-take" aria-label="${esc(x.text)} in die Einkaufsliste übernehmen">${icon('shopping-cart', 'icon icon--sm')}Übernehmen</button><button class="icon-btn" type="button" data-action="offer-edit" aria-label="Angebot ${esc(x.text)} bearbeiten" title="Bearbeiten">${icon('pencil', 'icon icon--sm')}</button></span></li>`).join('')}</ul>`
        : '<p class="empty-mini">Noch keine Angebote gemerkt.</p>'}
      <form class="addbar" data-form="offer"><input name="text" maxlength="150" placeholder="z. B. Sonnencreme, Grillkohle" aria-label="Was ist im Angebot?" required>
        ${storeSelect('offer')}${offerDetails(null)}
        <button class="btn btn--sm btn--primary" type="submit">${icon('plus', 'icon icon--sm')}Merken</button></form>
    </section>`;
  }
  function offerDialog(x) {
    const trip = state.trip;
    openDialog({
      title: 'Angebot bearbeiten',
      body: `<div class="field"><label for="offer-text">Was?</label><input id="offer-text" type="text" name="text" maxlength="150" value="${esc(x.text)}" required></div>
        <div class="field offers">${offerDetails(x.offer)}</div>
        ${storeField(x.store_id)}`,
      danger: { label: 'Löschen' },
      onSubmit: async (fd) => {
        Object.assign(trip, await api('offer.save', { id: x.id, text: fd.get('text'), store_id: Number(fd.get('store_id')) || null, store_name: fd.get('store_name'), offer: offerValues(fd) }));
        if (state.trip === trip) renderTab(false);
      },
    });
    dialog._dangerHandler = async () => {
      try {
        Object.assign(trip, await api('offer.delete', { id: x.id }));
        dialog.close();
        if (state.trip === trip) renderTab(false);
        toast(`„${x.text}“ gelöscht`, { actionLabel: 'Rückgängig', onAction: () => restoreOffer(trip, x).catch(fail) });
      } catch (err) { dialogError(err.message); }
    };
  }
  async function restoreOffer(trip, x) {
    const store_id = trip.stores.some((s) => s.id === x.store_id) ? x.store_id : null;
    Object.assign(trip, await api('offer.save', { trip_id: trip.id, text: x.text, store_id, offer: x.offer }));
    if (state.trip === trip) renderTab(false);
  }
  /** Asks for the shopping list and moves the offer there, with store, price and dates. */
  function takeOfferDialog(x) {
    const trip = state.trip, own = trip.categories.filter((c) => !isCommon(c)), last = state.takeOffer;
    const before = own.length > 0 && last?.list !== 'local';
    openDialog({
      title: 'In die Einkaufsliste übernehmen', lead: x.text, submitLabel: 'Übernehmen',
      body: `<div class="field take-list"><span class="label">Liste</span>
          ${chipRadio('list', 'Liste', [...(own.length ? [['before', 'Vor der Reise besorgen']] : []), ['local', 'Am Urlaubsort einkaufen']], before ? 'before' : 'local')}
          ${own.length ? `<label class="take-list__cat">Kategorie der Packliste<select name="category_id">${own.map((c) => `<option value="${c.id}" ${c.id === last?.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}</div>`,
      onSubmit: async (fd) => {
        const local = fd.get('list') === 'local', cat = Number(fd.get('category_id'));
        const { id, kept, trip: fresh } = await api('offer.take', { id: x.id, category_id: local ? null : cat });
        state.takeOffer = { list: local ? 'local' : 'before', cat: local ? last?.cat : cat };
        const show = (data) => { if (state.trip?.id !== trip.id) return; state.trip = data; renderTab(false); syncNavCounts(); };
        show(fresh);
        toast(`„${x.text}“ steht jetzt auf ${kept ? 'eurer Einkaufsliste und bleibt für die anderen gemerkt' : 'der Einkaufsliste'}`, {
          type: 'ok', actionLabel: 'Rückgängig',
          onAction: async () => {
            try {
              if (!kept) await api('offer.save', { trip_id: trip.id, text: x.text, store_id: x.store_id, offer: x.offer });
              await api(local ? 'lshop.delete' : 'item.delete', { id });
              show((await api('trip.get', { id: trip.id })).trip);
            } catch (err) { fail(err); }
          },
        });
      },
    });
  }
  function storeDialog(s) {
    openDialog({
      title: 'Laden bearbeiten', body: `<div class="field"><label for="store-name">Name</label><input id="store-name" type="text" name="name" maxlength="60" value="${esc(s.name)}" required></div>`,
      danger: { label: 'Laden löschen' },
      onSubmit: async (fd) => { state.trip.stores = (await api('store.save', { id: s.id, name: fd.get('name') })).stores; renderTab(false); },
    });
    dialog._dangerHandler = async () => {
      try {
        state.trip = (await api('store.delete', { id: s.id })).trip;
        dialog.close(); renderTab(false);
        toast(`„${s.name}“ gelöscht. Die Einträge bleiben auf der Liste.`);
      } catch (err) { dialogError(err.message); }
    };
  }
  function storesHtml(rows) {
    const t = state.trip;
    const open = (s) => rows.filter(({ i }) => i.store_id === s.id).length + plan().shop.filter((x) => x.store_id === s.id && !x.bought).length;
    return `<section class="panel stores">
      <h3>${icon('shopping-bag')}Läden</h3>
      <p class="panel__lead">Für die Einkaufslisten und die Angebote${isShared(t) ? ', gemeinsam für alle Familien' : ''}. Antippen zum Umbenennen oder Löschen.</p>
      ${t.stores.length ? `<div class="tpl-chips">${t.stores.map((s) => `<button type="button" data-action="store-edit" data-id="${s.id}">${esc(s.name)} <small>${open(s)} offen</small></button>`).join('')}</div>` : ''}
      <form class="addbar" data-form="store"><input name="name" maxlength="60" placeholder="z. B. Edeka, Aldi, Bäcker" aria-label="Neuer Laden" required>
        <button class="btn btn--sm btn--primary" type="submit">${icon('plus', 'icon icon--sm')}Laden hinzufügen</button></form>
    </section>`;
  }
  /** Groups for the stores in use, entries without a store last: [name, entries]. */
  const byStore = (list, idOf) => [...state.trip.stores.map((s) => [s.name, list.filter((x) => idOf(x) === s.id)]), ['Ohne festen Laden', list.filter((x) => !storeName(idOf(x)))]].filter(([, l]) => l.length);
  // Sub-tabs of the shopping tab; the device remembers the last one.
  const SHOP_VIEWS = [['before', 'Vor der Reise', 'shopping-cart'], ['local', 'Am Urlaubsort', 'utensils'], ['offers', 'Angebote', 'bookmark'], ['stores', 'Läden', 'shopping-bag'], ['archive', 'Archiv', 'history']];
  const shopView = () => { let v; try { v = localStorage.getItem('pl-shop-view'); } catch { v = state.shopView; } return SHOP_VIEWS.some(([k]) => k === v) ? v : 'before'; };
  const shopPdfHtml = () => { const t = state.trip; return `<div class="panel__foot"><a class="link-btn" href="pdf.php?trip=${t.id}&mode=shopping${shopGroup() === 'day' ? '' : `&group=${shopGroup()}`}" data-pdf="Einkaufslisten – ${esc(t.name)}" target="_blank" rel="noopener">Beide Einkaufslisten als PDF</a></div>`; };
  function shopHtml() {
    const t = state.trip;
    const rows = [];
    for (const c of t.categories) for (const i of c.items) if (i.to_buy && isOurs(c, i)) rows.push({ i, c });
    const own = t.categories.filter((c) => !isCommon(c));
    const days = tripDays(t);
    const buyRow = ({ i, c }) => `<li class="crow" data-item="${i.id}">
        <button class="pack" type="button" role="checkbox" aria-checked="false" aria-label="${esc(i.name)} gekauft" data-action="shop-done"><span class="pack__box">${checkSvg}</span></button>
        <span class="crow__text"><strong>${esc(i.name)}${effQty(i, days) ? ` · ${esc(effQty(i, days))}${/^\d+$/.test(effQty(i, days)) ? '×' : ''}` : ''}</strong><small>${esc(c.name)}${isCommon(c) && !(hasSections(c) && i.family_id) ? ' · gemeinsam, für alle Familien' : ''}</small>${offerHtml(i.offer)}</span>
        <span class="crow__side"><button class="icon-btn" type="button" data-action="shop-edit" aria-label="Status, Laden und Angebot für ${esc(i.name)}" title="Status, Laden & Angebot">${icon('pencil', 'icon icon--sm')}</button><button class="icon-btn" type="button" data-action="item-open-any" aria-label="${esc(i.name)} öffnen">${icon('chevron-right')}</button></span></li>`;
    const clist = (list) => `<ul class="clist">${list.map(buyRow).join('')}</ul>`;
    const grouped = rows.some(({ i }) => i.store_id);
    const beforeHtml = () => `<section class="panel shop-list">
      <h3>${icon('shopping-cart')}Vor der Reise besorgen</h3>
      ${scopeHtml(false, 'jede Familie besorgt ihre Sachen selbst.')}
      <p class="panel__lead">Alles, was vor dem Packen noch besorgt werden muss. Abhaken = gekauft: Der Eintrag wandert ins Archiv und bleibt auf der Packliste.</p>
      ${rows.length ? (grouped ? byStore(rows, ({ i }) => i.store_id).map(([n, l]) => `<div class="lgroup"><h4><span>${esc(n)}</span></h4>${clist(l)}</div>`).join('') : clist(rows))
        : `<p class="empty-mini">Nichts zu kaufen. Markiere im Eintrag „Muss noch gekauft werden“ oder füge hier etwas hinzu.</p>`}
      <form class="addbar" data-form="shop">
        <input name="name" maxlength="150" placeholder="Was muss gekauft werden?" aria-label="Was muss gekauft werden?" required>
        <select name="category_id" aria-label="Kategorie">${own.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
        ${purchaseFields('shop')}
        <button class="btn btn--sm btn--primary" type="submit" ${own.length ? '' : 'disabled title="Lege zuerst eine Kategorie an"'}>${icon('plus', 'icon icon--sm')}Hinzufügen</button>
      </form>
      ${shopPdfHtml()}
    </section>`;
    const view = shopView(), archive = archivedPurchases();
    const count = { before: rows.length, local: plan().shop.filter((s) => !isArchived(s)).length, offers: t.offers.length, stores: t.stores.length, archive: archive.length };
    return `<div class="seg shop-tabs" role="group" aria-label="Bereich in Einkaufen">${SHOP_VIEWS.map(([k, l, ic]) => `<button type="button" data-action="shop-view" data-view="${k}" aria-pressed="${k === view}">${icon(ic, 'icon icon--sm')}<span>${l}</span>${count[k] ? `<small>${count[k]}</small>` : ''}</button>`).join('')}</div>
      ${{ before: beforeHtml, local: localShopHtml, offers: offersHtml, stores: () => storesHtml(rows), archive: () => archiveHtml(archive) }[view]()}`;
  }
  const lshopRow = (s, where = '', withStore = true) => `<li class="crow" data-lshop="${s.id}">
      <button class="pack" type="button" role="checkbox" aria-checked="false" aria-label="${esc(s.text)} gekauft" data-action="lshop-toggle"><span class="pack__box">${checkSvg}</span></button>
      <span class="crow__text"><strong>${esc(s.text)}</strong>${((sub) => (sub ? `<small>${esc(sub)}</small>` : ''))([withStore && storeName(s.store_id), where, s.kids && 'Kindermenü'].filter(Boolean).join(' · '))}${offerHtml(s.offer)}</span>
      <span class="crow__side"><button class="icon-btn" type="button" data-action="lshop-edit" aria-label="Status, Laden, Angebot und Warengruppe für ${esc(s.text)}" title="Status, Laden, Angebot & Warengruppe">${icon('pencil', 'icon icon--sm')}</button>${s.meal_id ? '' : `<button class="icon-btn icon-btn--danger" type="button" data-action="lshop-del" aria-label="${esc(s.text)} löschen">${icon('trash-2', 'icon icon--sm')}</button>`}</span></li>`;
  const dayText = (iso) => `${wdFmt.format(parseD(iso))}, ${dFmt.format(parseD(iso))}`;
  const sameStatus = (a, b) => a.status === b.status && (a.status === 'open' || a.status_date === b.status_date);
  /** Entry of a row on the shopping tab, with a function that stores a new status and offers undo. */
  function shopEntry(li) {
    const local = 'lshop' in li.dataset, id = Number(local ? li.dataset.lshop : li.dataset.item);
    const trip = state.trip, x = local ? plan().shop.find((s) => s.id === id) : findItem(id).item;
    if (!x) return null;
    const was = statusOf(x), name = x.text || x.name;
    const send = async (status) => {
      if (local) trip.plan = (await api('lshop.update', { id, ...status })).plan;
      else { const { item } = await api('item.update', { id, ...status }); const cur = trip.categories.flatMap((c) => c.items).find((i) => i.id === id); if (cur) Object.assign(cur, item); }
      if (state.trip === trip) renderTab(false);
    };
    const set = async (to) => {
      await send(to);
      const msg = to.status === 'open' ? 'steht wieder auf der Einkaufsliste' : to.status === 'ordered' ? `bestellt für ${dayText(to.status_date)}`
        : to.status_date === isoD(today()) ? 'gekauft, jetzt im Archiv' : `gekauft am ${dayText(to.status_date)}`;
      toast(`„${name}“ ${msg}`, { actionLabel: 'Rückgängig', onAction: () => send(was).catch(fail) });
    };
    return { local, name, was, set };
  }
  /** Ticked off = into the archive with today's date; back = onto the list again. */
  async function moveShopEntry(btn, back) {
    const li = btn.closest('li'), entry = shopEntry(li);
    if (!entry || btn.disabled) return;
    btn.disabled = true;
    btn.setAttribute('aria-checked', String(!back));
    if (!reduceMotion) await li.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(12px)' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished;
    try { await entry.set(back ? { status: 'open' } : { status: 'bought', status_date: isoD(today()) }); } catch (err) { fail(err); renderTab(false); }
  }
  /** Asks for the day after dropping an entry on "Anderer Tag". */
  function shopDateDialog(entry, status) {
    const day = today();
    if (status === 'ordered') day.setDate(day.getDate() + 1);
    openDialog({
      title: status === 'ordered' ? 'Bestellt für' : 'Gekauft am', lead: entry.name,
      body: `<div class="field"><label for="shop-date">Datum</label><input id="shop-date" type="date" name="date" value="${isoD(day)}" required></div>`,
      onSubmit: async (fd) => {
        if (!fd.get('date')) throw new Error('Bitte ein Datum angeben.');
        await entry.set({ status, status_date: fd.get('date') });
      },
    });
  }
  /** Bar with the days to drop on; the archive itself is in another sub-tab. */
  function shopDockHtml(entry) {
    const now = isoD(today()), next = today();
    next.setDate(next.getDate() + 1);
    const tomorrow = isoD(next);
    const all = [...plan().shop, ...state.trip.categories.flatMap((c) => c.items.filter((i) => isOurs(c, i)))].filter(isArchived);
    const days = (key) => [...new Set(all.map((x) => x[key]).filter(Boolean))].sort();
    const bought = days('bought_on').filter((d) => d !== now).reverse().slice(0, 3);
    const ordered = days('ordered_for').filter((d) => d >= now && d !== tomorrow).slice(0, 3);
    const chip = (drop, text) => `<span class="shop-dock__chip${drop === `${entry.was.status}:${entry.was.status_date}` ? ' is-current' : ''}" data-drop="${drop}">${esc(text)}</span>`;
    const row = (ic, label, chips) => `<div class="shop-dock__row"><b>${icon(ic, 'icon icon--sm')}${label}</b>${chips.join('')}</div>`;
    return row('check', 'Gekauft am', [chip(`bought:${now}`, 'Heute'), ...bought.map((d) => chip(`bought:${d}`, dayText(d))), chip('bought:', 'Anderer Tag …')])
      + row('calendar', 'Bestellt für', [chip(`ordered:${tomorrow}`, 'Morgen'), ...ordered.map((d) => chip(`ordered:${d}`, dayText(d))), chip('ordered:', 'Anderer Tag …')])
      + (entry.was.status === 'open' ? '' : row('shopping-cart', 'Zurück', [chip('open:', 'Auf die Einkaufsliste')]));
  }
  /** Drag entries of the shopping lists onto a day: mouse directly, finger after a short hold. */
  function bindShopDrag() {
    let d = null, wait = null, justDragged = 0;
    const stopWait = () => { clearTimeout(wait?.timer); wait = null; };
    function place() {
      const under = document.elementFromPoint(d.x, d.y);
      const el = under?.closest('[data-drop]') || null, drop = el?.dataset.drop;
      if (el !== d.over) { d.over?.classList.remove('is-drop'); el?.classList.add('is-drop'); d.over = el; }
      d.drop = el ? drop : null;
    }
    function step() {
      if (!d) return;
      if (!d.li.isConnected) { end(false); return; }
      const edge = 70, floor = d.dock.getBoundingClientRect().top;
      const v = d.y < edge ? (d.y - edge) / 6 : d.y < floor && d.y > floor - edge ? (d.y - floor + edge) / 6 : 0;
      if (v) { window.scrollBy(0, v); place(); }
      d.raf = requestAnimationFrame(step);
    }
    function begin(w) {
      stopWait();
      const entry = shopEntry(w.li);
      if (!entry) return;
      const ghost = w.li.cloneNode(true), dock = document.createElement('div');
      ghost.removeAttribute('data-item'); ghost.removeAttribute('data-lshop');
      ghost.classList.add('crow--ghost');
      ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
      dock.className = 'shop-dock'; dock.setAttribute('aria-hidden', 'true');
      dock.innerHTML = shopDockHtml(entry);
      document.body.append(dock, ghost);
      w.li.classList.add('is-dragged'); document.body.classList.add('is-dragging');
      window.getSelection()?.removeAllRanges();
      state.dragging = true;
      d = { li: w.li, entry, ghost, dock, id: w.id, x: w.x, y: w.y, over: null, drop: null };
      d.w = ghost.offsetWidth; d.h = ghost.offsetHeight;
      move(w.x, w.y);
      d.raf = requestAnimationFrame(step);
    }
    function move(x, y) {
      d.x = x; d.y = y;
      // Above the pointer, so the day below stays readable.
      d.ghost.style.transform = `translate(${Math.max(6, Math.min(window.innerWidth - d.w - 6, x - d.w / 2))}px, ${Math.max(6, y - d.h - 18)}px)`;
      place();
    }
    async function end(drop) {
      const { li, entry, ghost, dock, over, raf, drop: target } = d;
      cancelAnimationFrame(raf);
      d = null; justDragged = Date.now();
      ghost.remove(); dock.remove(); over?.classList.remove('is-drop'); li.classList.remove('is-dragged');
      document.body.classList.remove('is-dragging');
      state.dragging = false;
      if (!drop || !target) return;
      const [status, date] = target.split(':');
      if (status !== 'open' && !date) { shopDateDialog(entry, status); return; }
      const to = { status, ...(date ? { status_date: date } : {}) };
      if (sameStatus(to, entry.was)) return;
      try { await entry.set(to); } catch (err) { fail(err); renderTab(false); }
    }
    view.addEventListener('pointerdown', (e) => {
      const li = state.tab === 'shop' && e.target.closest('.crow[data-lshop], .crow[data-item]');
      if (!li || d || !e.isPrimary || (e.pointerType === 'mouse' && e.button)) return;
      stopWait();
      const w = wait = { li, id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' };
      if (!w.mouse) w.timer = setTimeout(() => { if (wait === w && li.isConnected) { navigator.vibrate?.(10); begin(w); } }, 300);
    });
    window.addEventListener('pointermove', (e) => {
      if (wait && e.pointerId === wait.id) {
        const far = Math.hypot(e.clientX - wait.x, e.clientY - wait.y);
        if (wait.mouse && far > 4) begin(wait);
        else if (!wait.mouse && far > 8) stopWait();
      }
      if (d && e.pointerId === d.id) move(e.clientX, e.clientY);
    });
    window.addEventListener('pointerup', (e) => { stopWait(); if (d && e.pointerId === d.id) end(true); });
    window.addEventListener('pointercancel', (e) => { stopWait(); if (d && e.pointerId === d.id) end(false); });
    window.addEventListener('keydown', (e) => { if (d && e.key === 'Escape') { e.stopPropagation(); end(false); } }, true);
    view.addEventListener('touchmove', (e) => { if (d) e.preventDefault(); }, { passive: false });
    view.addEventListener('contextmenu', (e) => { if (d || (wait && !wait.mouse)) e.preventDefault(); });
    // The click that follows a drag must not tick or open anything.
    view.addEventListener('click', (e) => { if (Date.now() - justDragged < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  /** Bought and ordered entries of both lists: coming orders first, then backwards by date, entries without a date last. */
  function archivedPurchases() {
    const t = state.trip, p = plan();
    const mealOf = (s) => { const m = p.meals.find((x) => x.id === s.meal_id); return m && `${dayLabel(t, m.day_no)} · ${m.title || MEAL_SLOT[m.slot][0]}`; };
    return [
      ...p.shop.filter(isArchived).map((s) => ({ x: s, name: s.text, attr: `data-lshop="${s.id}"`, sub: ['Am Urlaubsort', mealOf(s), s.kids && 'Kindermenü'] })),
      ...t.categories.flatMap((c) => c.items.filter((i) => isArchived(i) && isOurs(c, i)).map((i) => ({ x: i, name: i.name, attr: `data-item="${i.id}"`, sub: ['Vor der Reise', c.name] }))),
    ];
  }
  function archiveHtml(list) {
    const now = isoD(today()), groups = new Map();
    for (const e of list) {
      const date = e.x.ordered_for || e.x.bought_on || '', key = `${e.x.ordered_for ? 'o' : 'b'}${date}`;
      if (!groups.has(key)) groups.set(key, { date, ordered: !!e.x.ordered_for, list: [] });
      groups.get(key).list.push(e);
    }
    const coming = (g) => g.ordered && g.date >= now;
    const sorted = [...groups.values()].sort((a, b) => coming(b) - coming(a) || (coming(a) ? 1 : -1) * a.date.localeCompare(b.date));
    const label = (g) => (g.date ? `${g.ordered ? 'Bestellt für' : 'Gekauft am'} ${dayText(g.date)}` : 'Gekauft, ohne Datum');
    const row = ({ x, name, attr, sub }) => `<li class="crow" ${attr}>
        <button class="pack" type="button" role="checkbox" aria-checked="true" aria-label="${esc(name)} zurück auf die Einkaufsliste" title="Zurück auf die Einkaufsliste" data-action="shop-back"><span class="pack__box">${checkSvg}</span></button>
        <span class="crow__text"><strong>${esc(name)}</strong><small>${esc([...sub, storeName(x.store_id)].filter(Boolean).join(' · '))}</small>${offerHtml(x.offer && { price: x.offer.price })}</span>
        <span class="crow__side"><button class="icon-btn" type="button" data-action="${'to_buy' in x ? 'shop-edit' : 'lshop-edit'}" aria-label="Status und Datum für ${esc(name)}" title="Status & Datum">${icon('pencil', 'icon icon--sm')}</button>${'to_buy' in x || x.meal_id ? '' : `<button class="icon-btn icon-btn--danger" type="button" data-action="lshop-del" aria-label="${esc(name)} löschen">${icon('trash-2', 'icon icon--sm')}</button>`}</span></li>`;
    return `<section class="panel shop-archive">
      <h3>${icon('history')}Archiv</h3>
      <p class="panel__lead">Gekauftes und Bestelltes aus beiden Listen. Häkchen entfernen = zurück auf die Einkaufsliste, Stift = Datum ändern oder „Bestellt für“ wählen. Einträge lassen sich auch auf ein Datum ziehen (am Handy kurz gedrückt halten).</p>
      ${sorted.map((g) => `<div class="lgroup"${g.date ? ` data-drop="${g.ordered ? 'ordered' : 'bought'}:${g.date}"` : ''}><h4><span>${esc(label(g))}</span><small>${g.list.length}</small></h4><ul class="clist">${g.list.map(row).join('')}</ul></div>`).join('')}
      ${list.length ? '' : '<p class="empty-mini">Noch nichts gekauft oder bestellt.</p>'}
      ${plan().shop.some((s) => s.bought) ? '<div class="panel__foot"><button class="link-btn" type="button" data-action="lshop-reset">Alles vom Urlaubsort zurück auf die Liste</button></div>' : ''}
    </section>`;
  }
  const shopGroup = () => { let g; try { g = localStorage.getItem('pl-shop-group'); } catch { g = state.shopGroup; } return ['dept', 'store'].includes(g) ? g : 'day'; };

  // ---------------------------------------------------------------- todos
  function dueInfo(td) {
    const t = fam(state.trip);
    if (td.days_before == null) return null;
    if (!t.start_date) return { cls: '', text: td.days_before === 0 ? 'am Abreisetag' : `${td.days_before} Tage vorher` };
    const due = parseD(t.start_date); due.setDate(due.getDate() - td.days_before);
    const diff = daysBetween(today(), due);
    if (td.done) return { cls: '', text: dFmt.format(due) };
    if (diff < 0) return { cls: 'due--late', text: `überfällig seit ${dFmt.format(due)}` };
    if (diff === 0) return { cls: 'due--today', text: 'heute' };
    if (diff === 1) return { cls: 'due--today', text: 'morgen' };
    return { cls: '', text: diff <= 14 ? `in ${diff} Tagen` : dFmt.format(due) };
  }
  /** Who a to-do is for; the family that created it switches it by tapping. */
  function todoScope(td) {
    if (!isShared(state.trip)) return '';
    const label = `${icon(td.shared ? 'users' : 'lock', 'icon icon--xs')}${td.shared ? 'Für alle Familien' : 'Nur unsere Familie'}`;
    return td.own ? `<button class="scope-btn${td.shared ? ' is-common' : ''}" type="button" data-action="todo-scope" title="Antippen zum Umstellen">${label}</button>` : `<span class="scope-btn is-common">${label}</span>`;
  }
  function todoListHtml(phase) {
    // Done first, so the open ones stay together at the bottom; each part keeps the order from the server.
    const list = (state.trip.todos || []).filter((x) => x.phase === phase).sort((a, b) => b.done - a.done);
    const done = list.filter((x) => x.done).length;
    const isBefore = phase === 'before';
    return `<section class="panel">
      <h3>${icon(isBefore ? 'list-todo' : 'door-open')}${isBefore ? 'Vor der Abreise' : 'Rückreise-Check'}</h3>
      <p class="panel__lead">${isBefore ? 'Was zu Hause erledigt werden muss – mit Fälligkeit relativ zur Abreise.' : 'Bevor ihr das Ferienhaus verlasst: damit nichts liegen bleibt.'}</p>
      ${list.length ? `<div class="progress-line"><i style="width:${Math.round((done / list.length) * 100)}%"></i></div>` : ''}
      ${list.length ? `<ul class="clist">${list.map((td) => { const di = dueInfo(td); return `<li class="crow${td.done ? ' is-done' : ''}" data-todo="${td.id}">
        <button class="pack" type="button" role="checkbox" aria-checked="${td.done}" aria-label="${esc(td.text)} erledigt" data-action="todo-toggle"><span class="pack__box">${checkSvg}</span></button>
        <span class="crow__text"><strong>${esc(td.text)}</strong>${todoScope(td)}</span>
        <span class="crow__side">${di ? `<span class="due ${di.cls}">${esc(di.text)}</span>` : ''}${td.own ? `<button class="icon-btn icon-btn--danger" type="button" data-action="todo-del" aria-label="${esc(td.text)} löschen">${icon('trash-2', 'icon icon--sm')}</button>` : ''}</span></li>`; }).join('')}</ul>`
        : `<p class="empty-mini">Noch keine Aufgaben.</p>`}
      <form class="addbar" data-form="todo" data-phase="${phase}">
        <input name="text" maxlength="200" placeholder="${isBefore ? 'z. B. Blumen gießen lassen' : 'z. B. Strandspielzeug aus dem Schuppen'}" aria-label="Neue Aufgabe" required>
        ${isBefore ? `<select name="days_before" aria-label="Fällig"><option value="0">am Abreisetag</option><option value="1">1 Tag vorher</option><option value="2">2 Tage vorher</option><option value="3">3 Tage vorher</option><option value="7">1 Woche vorher</option><option value="14">2 Wochen vorher</option><option value="30">1 Monat vorher</option><option value="">ohne Termin</option></select>` : ''}
        ${isShared(state.trip) ? '<select name="shared" aria-label="Für wen?"><option value="">Nur unsere Familie</option><option value="1">Für alle Familien</option></select>' : ''}
        <button class="btn btn--sm btn--primary" type="submit">${icon('plus', 'icon icon--sm')}Hinzufügen</button>
      </form>
      <div class="panel__foot"><button class="link-btn" type="button" data-action="todo-defaults" data-phase="${phase}">${list.length ? 'Fehlende Standard-Aufgaben ergänzen' : 'Standard-Aufgaben einfügen'}</button></div>
    </section>`;
  }
  const todoHtml = () => `${(isShared(state.trip) ? `<p class="scope">${icon('users', 'icon icon--sm')}<span><strong>Pro Aufgabe einstellbar</strong> – nur für eure Familie oder für alle. Gemeinsame Aufgaben sehen alle und haken sie ab.</span></p>` : '')}<div class="two-col">${todoListHtml('before')}${todoListHtml('return')}</div>`;

  // ---------------------------------------------------------------- budget
  const budgetFam = (id) => state.trip.budget.families.find((f) => f.id === id);
  const famName = (f) => `${f.name}${f.gone ? ' (nicht mehr dabei)' : ''}`;
  function budgetHtml() {
    const t = state.trip, b = t.budget, kitty = b.mode === 'kitty', several = b.families.length > 1;
    const stat = (label, value, hint = '', cls = '') => `<div class="stat ${cls}"><small>${label}</small><strong>${priceFmt.format(value)}</strong>${hint ? `<span>${hint}</span>` : ''}</div>`;
    const expenses = b.entries.filter((e) => e.kind === 'expense').length;
    const modes = [['split', 'Kosten teilen'], ['kitty', 'Haushaltskasse']];
    return `${scopeHtml(true, 'alle Familien sehen das Budget und tragen ihre eigenen Einträge ein.')}
      <div class="budget__mode">
        ${t.organizer ? `<div class="seg" role="group" aria-label="Art der Abrechnung">${modes.map(([k, l]) => `<button type="button" data-action="budget-mode" data-mode="${k}" aria-pressed="${b.mode === k}">${l}</button>`).join('')}</div>` : `<strong>${modes.find(([k]) => k === b.mode)[1]}</strong>`}
        <p>${kitty ? 'Alle zahlen in eine gemeinsame Kasse ein. Wer etwas bezahlt, bekommt das Geld sofort aus der Kasse zurück – auf Wunsch gerundet.' : several ? 'Jede Familie trägt ein, was sie bezahlt hat. Am Ende wird die Summe geteilt.' : 'Alle Ausgaben auf einen Blick. Geteilt wird, sobald eine weitere Familie mitfährt.'}</p>
      </div>
      <div class="stats">${kitty
        ? stat('In der Kasse', b.kitty, b.kitty < 0 ? 'Zu wenig eingezahlt – bitte auffüllen' : '', b.kitty < 0 ? 'stat--bad' : '') + stat('Eingezahlt', b.deposits) + stat('Ausgegeben', b.total, b.refunded !== b.total ? `erstattet ${priceFmt.format(b.refunded)}` : plural(expenses, 'Ausgabe', 'Ausgaben'))
        : stat('Ausgegeben', b.total, plural(expenses, 'Ausgabe', 'Ausgaben'))}</div>
      <div class="two-col">
        <section class="panel">
          <h3>${icon('receipt')}${kitty ? 'Kassenbuch' : 'Ausgaben'}</h3>
          <div class="budget__add"><button class="btn btn--primary btn--sm" type="button" data-action="budget-new" data-kind="expense">${icon('plus', 'icon icon--sm')}Ausgabe eintragen</button>
            ${kitty ? `<button class="btn btn--sm" type="button" data-action="budget-new" data-kind="deposit">${icon('piggy-bank', 'icon icon--sm')}Einzahlen</button>` : ''}</div>
          ${b.entries.length ? `<ul class="clist">${b.entries.map(budgetRow).join('')}</ul>` : `<p class="empty-mini">${kitty ? 'Noch nichts in der Kasse. Tragt zuerst ein, wer wie viel einzahlt.' : 'Noch keine Ausgaben. Tragt ein, wer wann was für wie viel Euro gekauft hat.'}</p>`}
          ${b.entries.length ? `<div class="panel__foot"><a class="link-btn" href="pdf.php?trip=${t.id}&mode=budget" data-pdf="Kassenzettel – ${esc(t.name)}" target="_blank" rel="noopener">Kassenzettel als PDF</a></div>` : ''}
        </section>
        ${kitty ? kittyPanel(b) : several ? splitPanel(b) : ''}
      </div>`;
  }
  function budgetRow(e) {
    const kitty = state.trip.budget.mode === 'kitty', f = budgetFam(e.family_id), several = state.trip.budget.families.length > 1;
    const who = e.person ? `${e.person}${several ? ` (${f.name})` : ''}` : f.name;
    const title = e.kind === 'settlement' ? `${f.name} an ${budgetFam(e.to_family_id).name}` : e.kind === 'deposit' ? (e.text || 'Einzahlung') : e.text;
    const rounded = e.refunded !== null;
    const d = parseD(e.spent_on);
    const sub = [`${wdFmt.format(d)}, ${dFmtY.format(d)}`, e.kind === 'settlement' ? `Ausgleich${rounded ? ` für ${priceFmt.format(e.amount)}, gerundet` : ''}` : who, kitty && e.kind === 'expense' && (rounded ? `${priceFmt.format(e.refunded)} erstattet` : 'aus der Kasse erstattet')].filter(Boolean).join(' · ');
    return `<li class="crow" data-budget="${e.id}"><span class="crow__ic">${icon({ expense: 'receipt', deposit: 'piggy-bank', settlement: 'arrow-right-left' }[e.kind])}</span>
      <span class="crow__text"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>
      <span class="crow__side"><b class="num${e.kind === 'deposit' ? ' is-plus' : ''}">${e.kind === 'deposit' ? '+' : ''}${priceFmt.format(e.kind === 'settlement' && rounded ? e.refunded : e.amount)}</b>${!e.own ? '' : e.kind === 'settlement'
        ? `<button class="icon-btn icon-btn--danger" type="button" data-action="budget-del" aria-label="Ausgleich ${esc(title)} löschen">${icon('trash-2', 'icon icon--sm')}</button>`
        : `<button class="icon-btn" type="button" data-action="budget-edit" aria-label="${esc(title)} bearbeiten">${icon('pencil', 'icon icon--sm')}</button>`}</span></li>`;
  }
  const weightText = (w) => String(w).replace('.', ',');
  function splitPanel(b) {
    const equal = b.families.every((f) => f.weight === b.families[0].weight);
    const bal = (f) => (f.balance > 0 ? `<b class="num is-plus">bekommt ${priceFmt.format(f.balance)}</b>` : f.balance < 0 ? `<b class="num is-minus">schuldet ${priceFmt.format(-f.balance)}</b>` : '<b>ausgeglichen</b>');
    return `<section class="panel">
      <h3>${icon('arrow-right-left')}Abrechnung</h3>
      <p class="panel__lead">${equal ? 'Zu gleichen Teilen' : `Im Verhältnis ${b.families.map((f) => weightText(f.weight)).join(' : ')}`}${state.trip.organizer ? ' · <button class="link-btn" type="button" data-action="budget-shares">Verhältnis ändern</button>' : ''}</p>
      <ul class="clist">${b.families.map((f) => `<li class="crow crow--fam"><span class="crow__text"><strong>${esc(famName(f))}</strong><small>bezahlt ${priceFmt.format(f.paid)} · Anteil ${priceFmt.format(f.share)}</small></span><span class="crow__side">${bal(f)}</span></li>`).join('')}</ul>
      ${b.transfers.length ? `<h4 class="budget__h">So seid ihr quitt</h4><ul class="clist">${b.transfers.map((x, n) => `<li class="crow crow--fam"><span class="crow__text"><strong>${esc(budgetFam(x.from).name)} zahlt ${priceFmt.format(x.amount)}</strong><small>an ${esc(budgetFam(x.to).name)}</small></span>
        <span class="crow__side">${[x.from, x.to].includes(state.family.id) || (state.trip.organizer && budgetFam(x.from).gone && budgetFam(x.to).gone) ? `<button class="btn btn--sm" type="button" data-action="budget-settle" data-n="${n}">${icon('check', 'icon icon--sm')}Bezahlt</button>` : ''}</span></li>`).join('')}</ul>`
        : b.total ? '<p class="empty-mini">Alles ausgeglichen – niemand schuldet jemandem etwas.</p>' : ''}
    </section>`;
  }
  const kittyPanel = (b) => `<section class="panel">
      <h3>${icon('piggy-bank')}Einzahlungen</h3>
      <ul class="clist">${b.families.map((f) => `<li class="crow crow--fam"><span class="crow__text"><strong>${esc(famName(f))}</strong></span><span class="crow__side"><b class="num">${priceFmt.format(f.deposit)}</b></span></li>`).join('')}</ul>
    </section>`;
  const amountText = (v) => v.toFixed(2).replace('.', ',');
  /** New or existing expense or deposit: who, when, what, how much. */
  function budgetDialog(e, kind = e?.kind || 'expense') {
    const t = state.trip, dep = kind === 'deposit', refund = !dep && t.budget.mode === 'kitty', fid = e?.family_id ?? state.family.id;
    const mine = people().filter((p) => p.family_id === fid);
    const first = (s) => s.trim().split(/\s+/)[0].toLowerCase();
    const me = mine.find((p) => p.id === -state.me.id) || mine.find((p) => first(p.name) === first(state.me.display_name));
    const cur = e ? e.person || '' : me?.name || state.me.display_name;
    const names = [...new Set([...mine.map((p) => p.name), cur].filter(Boolean))];
    openDialog({
      title: `${dep ? 'Einzahlung' : 'Ausgabe'} ${e ? 'bearbeiten' : 'eintragen'}`,
      lead: t.budget.mode !== 'kitty' ? '' : dep ? 'Geld, das ihr in die Haushaltskasse legt.' : 'Das Geld geht sofort aus der Haushaltskasse zurück an die Person.',
      danger: e ? { label: 'Löschen' } : null,
      body: `<div class="field"><label for="b-amount">Betrag (€)</label><input id="b-amount" type="text" name="amount" inputmode="decimal" maxlength="14" placeholder="23,50" autocomplete="off" required value="${e ? amountText(e.amount) : ''}"></div>
        ${refund ? `<div class="field"><label for="b-refund">Genau erstattet (€) <span class="field__hint" style="font-weight:400">(optional)</span></label><input id="b-refund" type="text" name="refunded" inputmode="decimal" maxlength="14" placeholder="wie Betrag" autocomplete="off" value="${e && e.refunded !== null ? amountText(e.refunded) : ''}">
          <p class="field__hint">Nur ausfüllen, wenn auf- oder abgerundet wurde. Genau dieser Betrag geht aus der Kasse.</p></div>` : ''}
        <div class="field"><label for="b-text">${dep ? 'Notiz (optional)' : 'Was?'}</label><input id="b-text" type="text" name="text" maxlength="150" ${dep ? '' : 'required'} placeholder="${dep ? 'z. B. Anteil für die erste Woche' : 'z. B. Einkauf bei Edeka'}" value="${esc(e?.text || '')}"></div>
        <div class="grid-2">
          <div class="field"><label for="b-who">Wer?</label><select id="b-who" name="person">${names.map((n) => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="" ${cur ? '' : 'selected'}>${esc(budgetFam(fid).name)} (ohne Person)</option></select></div>
          <div class="field"><label for="b-on">Wann?</label><input id="b-on" type="date" name="spent_on" required value="${e?.spent_on || isoD(today())}"></div>
        </div>`,
      onSubmit: async (fd) => {
        t.budget = (await api('budget.save', { ...(e ? { id: e.id } : { trip_id: t.id, kind }), ...Object.fromEntries(fd) })).budget;
        renderTab(false);
        const b = t.budget;
        toast(b.mode === 'kitty' ? `Gespeichert – ${b.kitty < 0 ? `in der Kasse fehlen ${priceFmt.format(-b.kitty)}` : `in der Kasse sind ${priceFmt.format(b.kitty)}`}` : 'Gespeichert', { type: 'ok' });
      },
    });
    dialog._dangerHandler = async () => {
      if (!window.confirm(`„${e.text || 'Einzahlung'}“ über ${priceFmt.format(e.amount)} löschen?`)) return;
      try { t.budget = (await api('budget.delete', { id: e.id })).budget; dialog.close(); renderTab(false); } catch (err) { dialogError(err.message); }
    };
  }
  /** A proposed payment was made – often rounded. */
  function budgetSettleDialog(x) {
    const t = state.trip;
    openDialog({
      title: 'Ausgleich bezahlt', lead: `${budgetFam(x.from).name} an ${budgetFam(x.to).name} – offen sind ${priceFmt.format(x.amount)}.`, submitLabel: 'Bezahlt',
      body: `<div class="grid-2">
          <div class="field"><label for="b-paid">Genau gezahlt (€)</label><input id="b-paid" type="text" name="paid" inputmode="decimal" maxlength="14" autocomplete="off" required value="${amountText(x.amount)}"></div>
          <div class="field"><label for="b-paid-on">Wann?</label><input id="b-paid-on" type="date" name="spent_on" required value="${isoD(today())}"></div>
        </div>
        <label class="check-row"><input type="checkbox" name="even" value="1" checked><span class="check-row__box">${icon('check', 'icon icon--xs')}</span>
          <span>Damit seid ihr quitt – eine Differenz ist nur gerundet. Ohne Häkchen bleibt sie offen.</span></label>`,
      onSubmit: async (fd) => {
        t.budget = (await api('budget.settle', { trip_id: t.id, ...x, paid: fd.get('paid'), spent_on: fd.get('spent_on'), keep_rest: !fd.get('even') })).budget;
        if (state.trip === t) renderTab(false);
        toast('Ausgleich gespeichert', { type: 'ok' });
      },
    });
  }
  function budgetSharesDialog() {
    const t = state.trip;
    openDialog({
      title: 'Verhältnis festlegen', lead: 'Zum Beispiel nach Personen: 4 für vier und 2 für zwei Mitreisende. Gleiche Zahlen teilen gleichmäßig, 0 zahlt nicht mit.',
      body: t.budget.families.map((f) => `<div class="field"><label for="b-share-${f.id}">${esc(famName(f))}</label><input id="b-share-${f.id}" type="text" name="${f.id}" inputmode="decimal" maxlength="7" required value="${weightText(f.weight)}"></div>`).join(''),
      onSubmit: async (fd) => { t.budget = (await api('budget.shares', { trip_id: t.id, shares: Object.fromEntries(fd) })).budget; renderTab(false); },
    });
  }

  // ---------------------------------------------------------------- day plan: meals, activities, shopping at the destination
  const MEAL_SLOT = { morning: ['Morgens', 'sunrise'], noon: ['Mittags', 'sun'], afternoon: ['Nachmittags', 'coffee'], evening: ['Abends', 'moon'] };
  /** Everyone travelling along: the own person lists plus the people of the other families and members without a list (id < 0). */
  const people = (t = state.trip) => {
    const own = t.categories.filter((c) => c.kind === 'person').map((c) => ({ id: c.id, name: c.name, family_id: state.family.id }));
    const all = [...own, ...(t.other_people || [])];
    const rank = (p) => (t.families || []).findIndex((f) => f.id === p.family_id);
    return isShared(t) ? all.sort((a, b) => rank(a) - rank(b)) : all;
  };
  /** Names of those taking part in an entry, '' = everyone. */
  const actWho = (a) => (a.people?.length ? people().filter((p) => a.people.includes(p.id)).map((p) => p.name).join(', ') : '');
  // Participants as round icons (no subset = everyone, nothing shown). Used consistently in lists and the time grid.
  const whoDots = (ids) => { const c = ids?.length ? people().filter((p) => ids.includes(p.id)) : []; return c.length ? `<span class="who-dots" title="${esc(c.map((p) => p.name).join(', '))}">${c.map((p) => avatar(p.name, 'avatar--xs')).join('')}</span>` : ''; };
  const kidsLabel = (m) => `Kinder: ${m.kids_title || 'eigenes Menü'}`;
  const ACT_SLOT = { day: ['Ganztags', 'calendar'], ...MEAL_SLOT };
  const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const plan = () => state.trip.plan || (state.trip.plan = { meals: [], shop: [], activities: [] });
  function planDayCount(t) {
    const p = t.plan || { meals: [], activities: [] };
    const used = Math.max(0, ...p.meals.map((m) => m.day_no), ...p.activities.filter((a) => a.day_no).map((a) => a.day_no));
    return Math.max(commonDays(t) || 0, used);
  }
  function dayDate(t, n) { const s = parseD(t.start_date); if (!s) return null; const d = new Date(s); d.setDate(d.getDate() + n - 1); return d; }
  function dayLabel(t, n, long = false) {
    const d = dayDate(t, n);
    if (!d) return `Tag ${n}`;
    return long ? `${wdFmt.format(d)}, ${dFmt.format(d)}` : `${wdFmt.format(d)} ${d.getDate()}.${d.getMonth() + 1}.`;
  }
  /** Is a family not there (yet / any more) on a day of the plan? */
  function isAway(t, f, n) {
    const d = dayDate(t, n), iso = d && isoD(d);
    return !!iso && !!((f.own_start && iso < f.own_start) || (f.own_end && iso > f.own_end));
  }
  const awayOn = (t, n) => (isShared(t) ? t.families.filter((f) => isAway(t, f, n)) : []);
  const awayNames = (t, n) => awayOn(t, n).map((f) => f.name).join(', ');
  function currentPlanDay(t) {
    const n = planDayCount(t);
    if (state.planDay && state.planDay <= n && state.planFor === t.id) return state.planDay;
    const s = parseD(t.start_date);
    let d = 1;
    if (s && today() >= s) d = Math.min(n || 1, daysBetween(s, today()) + 1);
    state.planDay = d; state.planFor = t.id;
    return d;
  }
  function dayWeather(t, n) {
    const w = state.weatherFor === t.id ? state.weather : null;
    const d = dayDate(t, n);
    if (!w || w.status !== 'ok' || !d) return null;
    return w.days.find((x) => x.date === isoD(d)) || null;
  }
  const rainy = (w) => w && ((w.rain_prob ?? 0) >= 60 || (w.rain_mm ?? 0) >= 3 || w.code >= 61);

  /** "10:00–12:30", "10:00" or the old part-of-day label. */
  const actTime = (a) => a.start_time ? `${a.start_time}${a.end_time ? '–' + a.end_time : ''}` : (a.slot && a.slot !== 'day' ? ACT_SLOT[a.slot][0] : '');
  function actRow(a, { idea = false } = {}) {
    const t = state.trip;
    const n = planDayCount(t);
    const when = idea ? '' : actTime(a);
    return `<li class="crow crow--act${a.done ? ' is-done' : ''}" data-act="${a.id}" style="${kindCss(a.kind)}">
      ${idea ? `<span class="crow__ic">${icon(a.bad_weather ? 'cloud-rain' : 'lightbulb')}</span>`
        : `<button class="pack" type="button" role="checkbox" aria-checked="${a.done}" aria-label="${esc(a.title)} erledigt" data-action="act-toggle"><span class="pack__box">${checkSvg}</span></button>`}
      <button class="crow__text crow__tap" type="button" data-action="act-edit" aria-label="${esc(a.title)} bearbeiten">
        ${when ? `<span class="time-chip">${icon('clock', 'icon icon--xs')}${esc(when)}</span>` : ''}
        <strong>${a.kind !== 'trip' && !idea ? icon(kindIcon(a), 'icon icon--sm crow__kind') : ''}${esc(a.title)}</strong>${whoDots(a.people)}${(() => { const s = [a.bad_weather ? 'auch bei Regen' : '', a.notes || ''].filter(Boolean); return s.length ? `<small>${s.map(esc).join(' · ')}</small>` : ''; })()}</button>
      ${idea && n ? `<span class="crow__side"><select class="mini-select" data-change="act-day" aria-label="${esc(a.title)} einem Tag zuweisen"><option value="">Tag wählen …</option>${Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${esc(dayLabel(t, i + 1))}</option>`).join('')}</select></span>` : ''}
    </li>`;
  }

  // ---------------------------------------------------------------- schedule: day/week as a time grid
  const ACT_KIND = { // label, icon, suggested title, start, minutes
    nap: ['Mittagsschlaf', 'bed', 'Mittagsschlaf', '13:00', 90],
    groceries: ['Einkaufen', 'shopping-cart', 'Einkaufen', '10:00', 60],
    shopping: ['Shoppen', 'shopping-bag', 'Shoppen gehen', '15:00', 120],
    trip: ['Unternehmung', 'compass', '', '10:00', 120],
    other: ['Eigener Eintrag', 'tag', '', '10:00', 60],
  };
  const MEAL_PLAN = { morning: ['Frühstück', '08:00', 45], noon: ['Mittagessen', '12:00', 60], afternoon: ['Kaffee & Snack', '15:00', 45], evening: ['Abendessen', '18:00', 60] };
  const TT_SNAP = 15;
  const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  // Own entry types ("Art") live in the plan; built-ins in ACT_KIND. "cat:<id>" points to an own one.
  const planKinds = () => plan()?.kinds || [];
  const kindOf = (k) => {
    if (String(k).startsWith('cat:')) { const c = planKinds().find((x) => `cat:${x.id}` === k); return c ? { label: c.name, icon: c.icon, color: c.color } : { label: 'Eigener Eintrag', icon: 'tag' }; }
    const b = ACT_KIND[k]; return b ? { label: b[0], icon: b[1] } : { label: 'Eigener Eintrag', icon: 'tag' };
  };
  const kindIcon = (a) => (String(a.kind).startsWith('cat:') ? kindOf(a.kind).icon : ACT_KIND[a.kind]?.[1]) || 'compass';
  /** CSS for the colour of an own category; slightly mixed with the text colour, so light and dark tones stay legible. */
  const kindCss = (k) => { const c = kindOf(k).color; return c ? `--k:color-mix(in oklab, ${c} 85%, var(--ink))` : ''; };
  // Palette for own categories: per tone light, strong, dark.
  const KIND_COLORS = { Rot: ['#fca5a5', '#ef4444', '#b91c1c'], Orange: ['#fdba74', '#f97316', '#c2410c'], Gelb: ['#fde047', '#eab308', '#a16207'], Grün: ['#86efac', '#22c55e', '#15803d'], Türkis: ['#5eead4', '#14b8a6', '#0f766e'],
    Blau: ['#93c5fd', '#3b82f6', '#1d4ed8'], Violett: ['#c4b5fd', '#8b5cf6', '#6d28d9'], Pink: ['#f9a8d4', '#ec4899', '#be185d'], Braun: ['#d6b896', '#a47148', '#6f4518'], Grau: ['#cbd5e1', '#64748b', '#334155'] };
  const colorPalette = [0, 1, 2].flatMap((i) => Object.entries(KIND_COLORS).map(([n, c]) => [c[i], `${n}${[' hell', '', ' dunkel'][i]}`]));
  const freeColor = () => { const used = planKinds().map((c) => c.color), mid = Object.values(KIND_COLORS).map((c) => c[1]); return mid.find((c) => !used.includes(c)) || mid[planKinds().length % mid.length]; };
  // Icons offered for an own category, and a keyword guess from its name.
  const KIND_ICONS = ['palmtree', 'waves', 'mountain-snow', 'tent', 'route', 'car', 'plane', 'camera', 'utensils', 'coffee', 'shopping-bag', 'map-pin', 'gamepad-2', 'bed', 'sun', 'umbrella', 'dog', 'apple', 'leaf', 'book-open', 'bath', 'sparkles', 'pill', 'baby', 'ticket', 'heart', 'star', 'compass', 'tag'];
  const KIND_ICON_HINTS = [
    [/schwimm|baden|strand|see|meer|pool|wasser/, 'waves'], [/wander|berg|gipfel|klettern|gipf/, 'mountain-snow'], [/rad|fahrrad|velo|bike/, 'route'],
    [/essen|restaurant|mittag|abend|grill|picknick/, 'utensils'], [/kaffee|caf|frühstück|fruehstueck|bäck|baeck/, 'coffee'], [/shopp|einkauf|laden|markt|mall/, 'shopping-bag'],
    [/museum|kultur|stadt|sehensw|besichtig|kirche|schloss/, 'map-pin'], [/kino|film|spiel|zocken|brettspiel/, 'gamepad-2'], [/auto|fahrt|ausflug|roadtrip/, 'car'],
    [/flug|flughafen|airport/, 'plane'], [/schlaf|ruhe|nap|siesta|mittagsschlaf|pause/, 'bed'], [/foto|sightsee/, 'camera'], [/camping|zelt/, 'tent'],
    [/sonne|sonnen|liegen|faul/, 'sun'], [/tier|zoo|hund|safari/, 'dog'], [/lesen|buch|bücher/, 'book-open'], [/wellness|spa|sauna|therme|massage/, 'bath'],
    [/party|feier|fest|tanz|disco|bar/, 'sparkles'], [/arzt|apotheke|medik|tablett|krank/, 'pill'], [/kind|baby|spielplatz/, 'baby'],
    [/ticket|event|konzert|show|theater/, 'ticket'], [/sport|lauf|jogg|fitness|gym/, 'heart'], [/wein|weingut|brauerei|trink/, 'apple'], [/natur|park|garten|wald/, 'leaf'],
    [/regen|schirm/, 'umbrella'], [/palme|tropen|insel/, 'palmtree'], [/segel|boot|schiff|kreuzfahrt/, 'waves'],
  ];
  const iconForName = (name) => { const s = (name || '').toLowerCase(); return (KIND_ICON_HINTS.find(([re]) => re.test(s)) || [, 'tag'])[1]; };
  const stored = (k, fallback) => { try { return localStorage.getItem(k) ?? fallback; } catch { return fallback; } };
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
  const planView = () => state.planView || (state.planView = stored('pl-plan-view', matchMedia('(max-width: 860px)').matches ? 'day' : 'week'));
  const mealHints = () => (state.mealHints ??= stored('pl-meal-hints', '1') !== '0');

  // "Nur bestimmte Personen": who the plan is narrowed to, remembered per trip on this device.
  const planWho = (t = state.trip) => {
    if (state.planWhoFor !== t.id) {
      let v; try { v = JSON.parse(stored(`pl-plan-who-${t.id}`, 'null')); } catch { v = null; }
      state.planWho = { on: !!v?.on, ids: Array.isArray(v?.ids) ? v.ids : null }; state.planWhoFor = t.id;
    }
    return state.planWho;
  };
  function setPlanWho(v) {
    const t = state.trip;
    state.planWho = { ...planWho(t), ...v }; state.planWhoFor = t.id;
    store(`pl-plan-who-${t.id}`, JSON.stringify(state.planWho));
  }
  /** Does at least one selected person take part? No participants on the entry = everyone does. */
  function planShows(x) {
    const w = planWho();
    const ids = w.on ? people().filter((p) => w.ids?.includes(p.id)).map((p) => p.id) : [];
    return !ids.length || !x.people?.length || x.people.some((id) => ids.includes(id));
  }
  function planWhoHtml() {
    const crew = people(), w = planWho();
    if (crew.length < 2) return '';
    const none = !crew.some((p) => w.ids?.includes(p.id));
    return `<div class="tt__people"><label class="switch"><input type="checkbox" data-change="plan-who-on" ${w.on ? 'checked' : ''}><i></i>Nur bestimmte Personen</label>
      ${w.on ? `<div class="chip-radio" role="group" aria-label="Einträge zeigen von">${crew.map((p) => `<label><input type="checkbox" data-change="plan-who" value="${p.id}" ${w.ids?.includes(p.id) ? 'checked' : ''}><span>${avatar(p.name, 'avatar--xs')}${esc(p.name)}</span></label>`).join('')}</div>
      <p class="field__hint">${none ? 'Wähle eine oder mehrere Personen – bis dahin siehst du alles.' : 'Du siehst nur Einträge, an denen die Auswahl teilnimmt. Einträge für alle gehören dazu.'}</p>` : ''}</div>`;
  }

  /** Everything on the schedule of a day. Meals without a clock time (or not planned yet) stand at their suggested time. */
  function ttItems(day, hints = mealHints()) {
    const p = plan();
    const meals = Object.entries(MEAL_PLAN).map(([slot, [label, at, dur]]) => {
      const m = p.meals.find((x) => x.day_no === day && x.slot === slot);
      if (!m && !hints) return null;
      return { key: `meal-${day}-${slot}`, type: 'meal', day, slot, m, label, title: m?.title || (m?.eat_out ? 'Auswärts essen' : ''), icon: MEAL_SLOT[slot][1], start: toMin(m?.time || at), dur: m?.duration ?? dur, fixed: !!m?.time };
    }).filter(Boolean);
    const acts = p.activities.filter((a) => a.day_no === day).map((a) => {
      const start = a.start_time ? toMin(a.start_time) : null;
      return { key: `act-${a.id}`, type: 'act', day, a, title: a.title, icon: kindIcon(a), start, dur: a.end_time ? toMin(a.end_time) - start : 60, fixed: true };
    });
    return [...meals, ...acts];
  }
  const ttFind = (key) => { const m = /^meal-(\d+)-/.exec(key); const day = m ? Number(m[1]) : plan().activities.find((a) => `act-${a.id}` === key)?.day_no; return day ? ttItems(day, true).find((x) => x.key === key) : null; };
  const ttRange = (it, start = it.start) => (it.type === 'act' && it.a.end_time ? `${toTime(start)}–${toTime(start + it.dur)}` : toTime(start));

  /** Entries at the same time stand side by side. */
  function ttLayout(items) {
    const list = items.filter((x) => x.start !== null).sort((a, b) => a.start - b.start || b.dur - a.dur);
    const height = (x) => Math.max(30, x.dur);
    let cluster = [], end = -1;
    const flush = () => { const n = Math.max(0, ...cluster.map((x) => x.col + 1)); cluster.forEach((x) => { x.cols = n; }); cluster = []; };
    for (const x of list) {
      if (x.start >= end) { flush(); end = -1; }
      const busy = new Set(cluster.filter((y) => y.start + height(y) > x.start).map((y) => y.col));
      x.col = 0; while (busy.has(x.col)) x.col++;
      cluster.push(x); end = Math.max(end, x.start + height(x));
    }
    flush();
    return list;
  }
  function ttEvent(it, lo) {
    const kind = it.type === 'meal' ? 'meal' : it.a.kind;
    const name = it.type === 'meal' ? it.label : it.title;
    const dish = it.type === 'meal' ? it.title : ''; // meals: the dish name under the slot name
    // Participants as round icons under the name – the same for meals and activities. No subset = everyone (nothing shown).
    const partIds = it.type === 'meal' ? (it.m?.people || []) : (it.a.people || []);
    const crew = partIds.length ? people().filter((p) => partIds.includes(p.id)) : [];
    const whoAv = crew.map((p) => avatar(p.name, 'avatar--xs')).join('');
    const whoNames = crew.map((p) => p.name).join(', ');
    const timed = it.start !== null;
    const len = Math.max(30, it.dur);
    const narrow = timed && it.cols > 1 && planView() === 'week';
    return `<button type="button" class="tt__ev${it.type === 'meal' && !it.m ? ' is-hint' : ''}${it.a?.done ? ' is-done' : ''}${timed && len < 45 ? ' is-short' : ''}${narrow ? ' is-narrow' : ''}" data-kind="${kind}" data-tt="${it.key}" data-action="tt-open"
      style="${kindCss(kind)}${timed ? `;--s:${(it.start - lo * 60) / 60};--l:${len / 60};--c:${it.col};--cs:${it.cols}` : ''}"
      title="${esc([ttRange(it), name, dish, whoNames].filter(Boolean).join(' · '))}" aria-label="${esc([timed ? `${ttRange(it)} Uhr${it.fixed ? '' : ' (Vorschlag)'}` : 'Ohne Uhrzeit', name, dish, whoNames && `mit ${whoNames}`].filter(Boolean).join(', '))}">
      <span class="tt__t">${icon(it.icon, 'icon icon--xs')}${timed ? `<span data-tt-time>${ttRange(it)}</span>` : ''}</span><strong>${escBreak(name)}</strong>${dish ? `<small>${escBreak(dish)}</small>` : ''}${whoAv ? `<span class="tt__who">${whoAv}</span>` : ''}${timed && (it.type === 'act' || it.m) ? '<span class="tt__grip tt__grip--top" data-ttgrip="top" aria-hidden="true"></span><span class="tt__grip tt__grip--bottom" data-ttgrip="bottom" aria-hidden="true"></span>' : ''}</button>`;
  }
  function timetableHtml(t, n, day) {
    const week = planView() === 'week';
    const first = week ? Math.floor((day - 1) / 7) * 7 + 1 : day;
    const last = week ? Math.min(n, first + 6) : day;
    const days = Array.from({ length: last - first + 1 }, (_, i) => first + i);
    const items = new Map(days.map((k) => [k, ttItems(k).filter((x) => planShows(x.a || x.m || {}))]));
    const timed = [...items.values()].flat().filter((x) => x.start !== null);
    const lo = Math.min(6, ...timed.map((x) => Math.floor(x.start / 60)));
    const hi = Math.min(24, Math.max(23, ...timed.map((x) => Math.ceil((x.start + Math.max(30, x.dur)) / 60))));
    const now = new Date();
    const isToday = (k) => { const d = dayDate(t, k); return d && daysBetween(today(), d) === 0; };
    const head = days.map((k) => {
      const d = dayDate(t, k), w = dayWeather(t, k);
      return `<button type="button" class="tt__day${isToday(k) ? ' is-today' : ''}" data-action="plan-day-view" data-day="${k}" aria-label="${esc(dayLabel(t, k, true))} als Tagesansicht öffnen">
        <small>${d ? esc(wdFmt.format(d)) : 'Tag'}</small><strong>${d ? `${d.getDate()}.${d.getMonth() + 1}.` : k}</strong>${w ? `<span title="${esc(WMO(w.code)[1])}">${icon(WMO(w.code)[0], 'icon icon--xs')}${Math.round(w.tmax)}°</span>` : ''}${awayNames(t, k) ? `<em class="tt__away">ohne ${esc(awayNames(t, k))}</em>` : ''}</button>`;
    }).join('');
    const w = !week && dayWeather(t, day);
    const nav = (to, ic, label) => `<button class="icon-btn" type="button" data-action="plan-day" data-day="${to}" aria-label="${label}" title="${label}" ${to < 1 || to > n ? 'disabled' : ''}>${icon(ic)}</button>`;
    return `<section class="panel tt${state.planEdit ? ' is-edit' : ''}" aria-label="Zeitplan">
      <div class="tt__top">
        <div class="tt__nav">${week ? nav(first - 7, 'chevron-left', 'Vorherige Woche') : nav(day - 1, 'chevron-left', 'Vorheriger Tag')}
          <div><small>${week ? `Woche ${Math.floor((first - 1) / 7) + 1} von ${Math.ceil(n / 7)}` : `Tag ${day} von ${n}`}</small><h3>${esc(week ? `${dayLabel(t, first)} – ${dayLabel(t, last)}` : dayLabel(t, day, true))}</h3></div>
          ${week ? nav(first + 7, 'chevron-right', 'Nächste Woche') : nav(day + 1, 'chevron-right', 'Nächster Tag')}</div>
        ${w ? `<span class="dayhead__w" title="${esc(WMO(w.code)[1])}">${icon(WMO(w.code)[0])}${Math.round(w.tmax)}° / ${Math.round(w.tmin)}°${w.rain_prob != null ? ` · ${w.rain_prob} % Regen` : ''}</span>` : ''}
        <div class="seg" role="group" aria-label="Ansicht">${[['day', 'Tag'], ['week', 'Woche']].map(([k, l]) => `<button type="button" data-action="plan-view" data-view="${k}" aria-pressed="${planView() === k}">${l}</button>`).join('')}</div>
      </div>
      ${planWhoHtml()}
      ${!week && awayNames(t, day) ? `<p class="tt__awayline">${icon('house', 'icon icon--sm')}An diesem Tag nicht da: ${esc(awayNames(t, day))}</p>` : ''}
      <div class="tt__add" role="group" aria-label="Eintrag einplanen">${Object.entries(ACT_KIND).map(([k, [l, ic]]) => `<button type="button" class="tt__chip" data-kind="${k}" data-action="act-new">${icon(ic, 'icon icon--sm')}${l}</button>`).join('')}</div>
      <div class="tt__lock"><button type="button" class="btn btn--sm${state.planEdit ? ' btn--accent' : ''}" data-action="plan-edit">${icon(state.planEdit ? 'check' : 'pencil', 'icon icon--sm')}${state.planEdit ? 'Fertig' : 'Bearbeiten'}</button><span>${state.planEdit ? 'Eintrag oder Rand kurz halten, dann ziehen.' : `${icon('lock', 'icon icon--xs')}Verschieben gesperrt`}</span></div>
      <div class="tt__scroll"><div class="tt__grid${week ? ' is-week' : ''}" style="--n:${days.length};--hours:${hi - lo}" data-lo="${lo}" data-hi="${hi}">
        ${week ? `<span class="tt__corner"></span>${head}` : ''}
        <span class="tt__corner tt__corner--free">ohne Zeit</span>${days.map((k) => `<div class="tt__free" data-ttfree="${k}">${items.get(k).filter((x) => x.start === null).map((x) => ttEvent(x, lo)).join('')}</div>`).join('')}
        <div class="tt__hours" aria-hidden="true">${Array.from({ length: hi - lo }, (_, i) => `<span>${i ? `${lo + i}:00` : ''}</span>`).join('')}</div>
        ${days.map((k) => `<div class="tt__col${isToday(k) ? ' is-today' : ''}" data-ttcol="${k}">${ttLayout(items.get(k)).map((x) => ttEvent(x, lo)).join('')}${isToday(k) && now.getHours() >= lo && now.getHours() < hi ? `<i class="tt__now" style="--s:${now.getHours() + now.getMinutes() / 60 - lo}"></i>` : ''}</div>`).join('')}
      </div></div>
      <div class="tt__foot"><p class="field__hint"><span class="mouse-only">Einträge mit der Maus auf eine andere Uhrzeit${week ? ' oder einen anderen Tag' : ''} ziehen, freie Stelle anklicken für einen neuen Eintrag.</span><span class="touch-only">${state.planEdit ? 'Eintrag kurz gedrückt halten, dann ziehen; am Rand halten ändert die Dauer. Freie Stelle antippen für einen neuen Eintrag.' : 'Eintrag antippen zum Öffnen. Zum Verschieben erst auf „Bearbeiten“ tippen.'}</span></p>
        <label class="switch"><input type="checkbox" data-change="meal-hints" ${mealHints() ? 'checked' : ''}><i></i>Essensvorschläge</label></div>
    </section>`;
  }

  /** New day and/or start (minutes, null = without time) for an entry; offers undo. */
  async function ttMove(it, day, start) {
    const t = state.trip;
    const put = async (to, time, end) => {
      if (it.type === 'act') return api('activity.update', { id: it.a.id, day_no: to, start_time: time, end_time: end });
      if (to === (it.at ?? it.day)) return api('meal.time', { trip_id: t.id, day_no: to, slot: it.slot, time });
      return api('meal.move', { id: it.m.id, day_no: to, slot: it.slot, time });
    };
    const time = start === null ? null : toTime(start);
    const end = it.type === 'act' && it.a.end_time && start !== null ? toTime(start + it.dur) : null;
    const swap = it.type === 'meal' && day !== it.day && plan().meals.some((m) => m.day_no === day && m.slot === it.slot);
    const name = it.type === 'meal' ? it.label : it.title;
    try {
      t.plan = (await put(day, time, end)).plan;
      it.at = day;
      toast(`„${name}“: ${[day !== it.day ? dayLabel(t, day) : '', time ? `${time} Uhr` : 'ohne Uhrzeit'].filter(Boolean).join(', ')}${swap ? ' (Tage getauscht)' : ''}`, {
        type: 'ok', ms: 6000, actionLabel: 'Rückgängig',
        onAction: async () => {
          try {
            t.plan = (await put(it.day, it.type === 'act' ? it.a.start_time : it.m?.time ?? null, it.a?.end_time ?? null)).plan;
            if (state.trip === t && state.tab === 'plan') renderTab(false);
          } catch (err) { fail(err); }
        },
      });
    } catch (err) { fail(err); }
  }

  /** Mouse: drag right away. Finger: only in edit mode, hold briefly, then drag (so scrolling never moves an entry). */
  function bindTimetable() {
    let touch = false; // last pointer was a finger or pen
    const locked = () => touch && !state.planEdit;
    let d = null, wait = null, saving = false, justDragged = 0, rz = null;
    const stopWait = () => { clearTimeout(wait?.timer); wait = null; };
    // Resize: drag an activity's top or bottom edge to change its start or end time.
    function beginResize({ el, it, id, edge, y }) {
      stopWait();
      el.classList.add('is-resizing'); document.body.classList.add('is-dragging');
      state.dragging = true;
      rz = { el, it, id, edge, grid: el.closest('.tt__grid'), col: el.closest('.tt__col'), start: it.start, end: it.start + it.dur, cur: null, y0: y, scroll0: window.scrollY, moved: false };
    }
    function resizeMove(y) {
      if (!rz || (!rz.moved && Math.abs(y - rz.y0) < 4)) return; // holding alone changes nothing
      rz.moved = true;
      const { grid, col, edge } = rz;
      const r = col.getBoundingClientRect(), lo = Number(grid.dataset.lo) * 60, hiCap = Math.min(1439, Number(grid.dataset.hi) * 60);
      const raw = (edge === 'bottom' ? rz.end : rz.start) + ((y - rz.y0 + window.scrollY - rz.scroll0) / r.height) * (Number(grid.dataset.hi) * 60 - lo);
      const at = Math.max(lo, Math.min(hiCap, Math.round(raw / TT_SNAP) * TT_SNAP));
      let s = rz.start, en = rz.end;
      if (edge === 'bottom') en = Math.max(s + TT_SNAP, at);
      else s = Math.min(en - TT_SNAP, at);
      rz.cur = { start: s, end: en };
      rz.el.style.setProperty('--s', (s - lo) / 60);
      rz.el.style.setProperty('--l', (en - s) / 60);
      const lbl = $('[data-tt-time]', rz.el);
      if (lbl) lbl.textContent = `${toTime(s)}–${toTime(en)}`;
    }
    async function resizeEnd(commit) {
      const { it, el, cur } = rz, t = state.trip;
      document.body.classList.remove('is-dragging'); el.classList.remove('is-resizing');
      state.dragging = false; justDragged = Date.now();
      const changed = commit && cur && (cur.start !== it.start || cur.end !== it.start + it.dur);
      rz = null;
      if (!changed) { if (state.tab === 'plan') renderTab(false); return; }
      const isAct = it.type === 'act', name = isAct ? it.title : it.label;
      // Meals keep a start time and an own length; activities keep start and end.
      const save = (v) => isAct
        ? api('activity.update', { id: it.a.id, day_no: it.day, start_time: v.start, end_time: v.end })
        : api('meal.time', { trip_id: t.id, day_no: it.day, slot: it.slot, time: v.start, duration: v.dur });
      const prev = isAct ? { start: it.a.start_time, end: it.a.end_time } : { start: it.m?.time ?? null, dur: it.m?.duration ?? null };
      const next = isAct ? { start: toTime(cur.start), end: toTime(cur.end) } : { start: toTime(cur.start), dur: cur.end - cur.start };
      saving = true;
      try {
        t.plan = (await save(next)).plan;
        toast(`„${name}“: ${toTime(cur.start)}–${toTime(cur.end)} Uhr`, {
          type: 'ok', ms: 6000, actionLabel: 'Rückgängig',
          onAction: async () => { try { t.plan = (await save(prev)).plan; if (state.trip === t && state.tab === 'plan') renderTab(false); } catch (err) { fail(err); } },
        });
      } catch (err) { fail(err); }
      saving = false;
      if (state.tab === 'plan') renderTab(false);
    }
    const startOf = (grid, it, y, col) => {
      const r = col.getBoundingClientRect(), lo = Number(grid.dataset.lo) * 60, hi = Math.min(1439, Number(grid.dataset.hi) * 60);
      const raw = lo + ((y - r.top) / r.height) * (Number(grid.dataset.hi) * 60 - lo);
      return Math.max(lo, Math.min(Math.floor((hi - it.dur) / TT_SNAP) * TT_SNAP, Math.round(raw / TT_SNAP) * TT_SNAP));
    };
    function place() {
      const { it, grid, ghost } = d;
      view.querySelectorAll('.is-drop').forEach((el) => el.classList.remove('is-drop'));
      d.target = null; ghost.hidden = true;
      if (!grid.isConnected) return;
      const canMoveDay = it.type === 'act' || it.m;
      const chip = document.elementFromPoint(d.x, d.y)?.closest('.dchip');
      if (chip) {
        if (!canMoveDay) return;
        chip.classList.add('is-drop');
        d.target = { day: Number(chip.dataset.day), start: it.type === 'meal' && !it.fixed ? undefined : it.start };
        return;
      }
      const box = grid.getBoundingClientRect();
      if (d.y < box.top - 40 || d.y > box.bottom + 40 || d.x < box.left - 40 || d.x > box.right + 40) return;
      const cols = $$('[data-ttcol]', grid);
      const col = canMoveDay ? cols.reduce((a, b) => { const gap = (el) => { const r = el.getBoundingClientRect(); return Math.max(r.left - d.x, d.x - r.right, 0); }; return gap(b) < gap(a) ? b : a; }) : cols.find((c) => Number(c.dataset.ttcol) === it.day);
      const day = Number(col.dataset.ttcol);
      if (it.type === 'act' && d.y < col.getBoundingClientRect().top) {
        $(`[data-ttfree="${day}"]`, grid).classList.add('is-drop');
        d.target = { day, start: null };
        return;
      }
      const start = startOf(grid, it, d.y - d.oy, col);
      if (ghost.parentNode !== col) col.append(ghost);
      ghost.hidden = false;
      ghost.style.setProperty('--s', (start - Number(grid.dataset.lo) * 60) / 60);
      $('[data-tt-time]', ghost).textContent = ttRange(it, start);
      d.target = { day, start };
    }
    function step() {
      if (!d) return;
      const edge = 90, h = window.innerHeight, sc = $('.tt__scroll', view);
      const v = d.y < edge ? (d.y - edge) / 6 : d.y > h - edge ? (d.y - h + edge) / 6 : 0;
      const r = sc?.getBoundingClientRect();
      const side = r && sc.scrollWidth > sc.clientWidth ? (d.x < r.left + 50 ? -7 : d.x > r.right - 40 ? 7 : 0) : 0;
      if (v) window.scrollBy(0, v);
      if (side) sc.scrollLeft += side;
      if (v || side) place();
      d.raf = requestAnimationFrame(step);
    }
    function begin({ el, it, id, x, y }) {
      stopWait();
      const r = el.getBoundingClientRect(), ghost = el.cloneNode(true);
      ghost.classList.add('is-ghost'); ghost.classList.remove('is-hint');
      ghost.removeAttribute('data-tt'); ghost.removeAttribute('data-action');
      ghost.tabIndex = -1; ghost.setAttribute('aria-hidden', 'true');
      if (it.start === null) $('.tt__t', ghost).insertAdjacentHTML('beforeend', '<span data-tt-time></span>');
      ghost.style.setProperty('--l', Math.max(30, it.dur) / 60); ghost.style.setProperty('--c', 0); ghost.style.setProperty('--cs', 1);
      el.classList.add('is-dragged'); document.body.classList.add('is-dragging');
      state.dragging = true;
      d = { el, it, id, x, y, ghost, grid: el.closest('.tt__grid'), oy: it.start === null ? 12 : y - r.top, target: null };
      place();
      d.raf = requestAnimationFrame(step);
    }
    async function end(drop) {
      const { it, target, raf, ghost, el } = d;
      cancelAnimationFrame(raf);
      d = null; justDragged = Date.now();
      document.body.classList.remove('is-dragging');
      const start = target && (target.start === undefined ? it.start : target.start);
      const changed = drop && target && (target.day !== it.day || start !== it.start);
      if (changed) {
        saving = true; // the preview stays until the server has answered
        if (target.start === undefined) await moveMeal(it.m, target.day, it.slot);
        else await ttMove(it, target.day, target.start);
        saving = false;
      }
      state.dragging = false;
      ghost.remove(); el.classList.remove('is-dragged');
      if (changed && state.tab === 'plan') renderTab(false);
      else view.querySelectorAll('.is-drop').forEach((x) => x.classList.remove('is-drop'));
    }
    view.addEventListener('pointerdown', (e) => {
      if (e.isPrimary) touch = e.pointerType !== 'mouse';
      const el = e.target.closest('[data-tt]');
      if (!el || locked() || d || rz || saving || !e.isPrimary || (e.pointerType === 'mouse' && e.button)) return;
      const it = ttFind(el.dataset.tt);
      if (!it) return;
      const mouse = e.pointerType === 'mouse';
      const grip = (it.type === 'act' || it.m) && it.start !== null && e.target.closest('[data-ttgrip]');
      const resize = () => beginResize({ el, it, id: e.pointerId, edge: grip.dataset.ttgrip, y: e.clientY });
      if (grip && mouse) { e.preventDefault(); el.setPointerCapture?.(e.pointerId); resize(); return; }
      stopWait();
      const w = wait = { el, it, id: e.pointerId, x: e.clientX, y: e.clientY, mouse };
      if (!mouse) w.timer = setTimeout(() => { if (wait === w && el.isConnected) { navigator.vibrate?.(10); if (grip) resize(); else begin(w); } }, 300);
    });
    window.addEventListener('pointermove', (e) => {
      if (rz && e.pointerId === rz.id) { resizeMove(e.clientY); return; }
      if (wait && e.pointerId === wait.id) {
        const far = Math.hypot(e.clientX - wait.x, e.clientY - wait.y);
        if (wait.mouse && far > 4) begin(wait);
        else if (!wait.mouse && far > 8) stopWait();
      }
      if (!d || e.pointerId !== d.id) return;
      d.x = e.clientX; d.y = e.clientY;
      place();
    });
    window.addEventListener('pointerup', (e) => { stopWait(); if (rz && e.pointerId === rz.id) { resizeEnd(true); return; } if (d && e.pointerId === d.id) end(true); });
    window.addEventListener('pointercancel', (e) => { stopWait(); if (rz && e.pointerId === rz.id) { resizeEnd(false); return; } if (d && e.pointerId === d.id) end(false); });
    window.addEventListener('keydown', (e) => { if (rz && e.key === 'Escape') { e.stopPropagation(); resizeEnd(false); return; } if (d && e.key === 'Escape') { e.stopPropagation(); end(false); } }, true);
    view.addEventListener('touchmove', (e) => { if (d || rz) e.preventDefault(); }, { passive: false });
    view.addEventListener('contextmenu', (e) => { if (d || (wait && !wait.mouse)) e.preventDefault(); });
    // The click that follows a drag must not open the entry.
    view.addEventListener('click', (e) => { if (Date.now() - justDragged < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
    view.addEventListener('click', (e) => {
      if (!e.target.matches('[data-ttcol]') || locked()) return;
      const grid = e.target.closest('.tt__grid'), r = e.target.getBoundingClientRect(), lo = Number(grid.dataset.lo) * 60;
      const at = lo + ((e.clientY - r.top) / r.height) * (Number(grid.dataset.hi) * 60 - lo);
      activityDialog(null, { day: Number(e.target.dataset.ttcol), start: Math.floor(at / 30) * 30, kind: 'other' });
    });
    // Keyboard: up/down = 15 minutes, left/right = day.
    view.addEventListener('keydown', async (e) => {
      const el = e.target.closest?.('[data-tt]');
      const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (!el || !dir || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      const it = ttFind(el.dataset.tt);
      if (!it || saving || d || rz) return;
      const day = it.day + dir[0];
      if (day < 1 || day > planDayCount(state.trip) || (dir[0] && it.type === 'meal' && !it.m)) return;
      const start = !dir[1] ? it.start : it.start === null ? 600 : it.start + dir[1] * TT_SNAP;
      if (start !== null && (start < 0 || start + it.dur > 1439)) return;
      saving = state.dragging = true;
      await ttMove(it, day, start);
      saving = state.dragging = false;
      if (state.tab !== 'plan') return;
      if (dir[0]) { state.planDay = day; state.planFor = state.trip.id; }
      renderTab(false);
      $(`[data-tt="${it.type === 'meal' ? `meal-${day}-${it.slot}` : it.key}"]`)?.focus();
    });
  }

  function planHtml() {
    const t = state.trip;
    const p = plan();
    const n = planDayCount(t);
    const ideas = p.activities.filter((a) => !a.day_no);
    const ideasPanel = `<section class="panel">
      <h3>${icon('lightbulb')}Ideen-Sammlung</h3>
      <p class="panel__lead">Was ihr unternehmen könntet – später einem Tag zuweisen. Schlechtwetter-Ideen schlägt die App vor, wenn Regen angesagt ist.</p>
      ${ideas.length ? `<ul class="clist">${ideas.map((a) => actRow(a, { idea: true })).join('')}</ul>` : '<p class="empty-mini">Noch keine Ideen. Zum Beispiel: Strandtag, Schwimmbad, Fahrradtour, Museum.</p>'}
      <form class="addbar" data-form="idea">
        <input name="title" maxlength="150" placeholder="z. B. Ausflug zur Seebrücke" aria-label="Neue Idee" required>
        <label class="switch"><input type="checkbox" name="bad_weather" value="1"><i></i>Auch bei Regen</label>
        <button class="btn btn--sm btn--primary" type="submit">${icon('plus', 'icon icon--sm')}Merken</button>
      </form>
    </section>`;
    if (!n) {
      return `<div class="two-col"><section class="panel">
        <h3>${icon('calendar-days')}Tagesplan</h3>
        <p class="panel__lead">Für den Essens- und Tagesplan braucht die App die Reisedaten oder die Anzahl der Tage vor Ort.</p>
        <div class="panel__foot">${t.organizer ? '<button class="btn btn--sm btn--primary" type="button" data-action="trip-edit">Reisedaten eintragen</button>' : `Die Reisedaten trägt „${esc(organizerName(t))}“ ein.`}</div>
      </section>${ideasPanel}</div>`;
    }
    const day = currentPlanDay(t);
    const meals = p.meals.filter((m) => m.day_no === day);
    const acts = p.activities.filter((a) => a.day_no === day && planShows(a));
    const w = dayWeather(t, day);
    const rainIdeas = rainy(w) ? ideas.filter((a) => a.bad_weather) : [];
    const shopByMeal = (id) => p.shop.filter((s) => s.meal_id === id);
    const strip = Array.from({ length: n }, (_, i) => {
      const k = i + 1;
      const mc = p.meals.filter((m) => m.day_no === k && planShows(m)).length, ac = p.activities.filter((a) => a.day_no === k && planShows(a)).length;
      const d = dayDate(t, k);
      return `<button type="button" class="dchip" role="tab" aria-selected="${k === day}" data-action="plan-day" data-day="${k}">
        <small>${d ? esc(wdFmt.format(d)) : 'Tag'}</small><strong>${d ? d.getDate() : k}</strong>
        ${(() => { const wk = dayWeather(t, k); return wk ? `<span class="dchip__w">${icon(WMO(wk.code)[0])}${Math.round(wk.tmax)}°</span>` : ''; })()}
        <span class="dchip__dots">${'<i></i>'.repeat(Math.min(4, mc))}${ac ? '<i class="is-act"></i>' : ''}</span></button>`;
    }).join('');
    const week = planView() === 'week';
    return `
      ${week ? '' : `<div class="daystrip" role="tablist" aria-label="Urlaubstage">${strip}</div>`}
      ${week ? timetableHtml(t, n, day) : ''}
      ${week ? `<div class="two-col">${ideasPanel}</div>` : `<div class="two-col">
        ${timetableHtml(t, n, day)}
        <div class="stack"><section class="panel">
          <h4 class="plan__h" style="margin-top:0">${icon('utensils')}Essen</h4>
          <div class="meals">${Object.entries(MEAL_SLOT).map(([k, [lbl, ic]]) => {
            const m = meals.find((x) => x.slot === k);
            if (m && !planShows(m)) return ''; // taken, but not by the selected people
            const ing = m ? shopByMeal(m.id) : [];
            return `<button type="button" class="meal${m ? ' has-meal' : ''}" data-action="meal-edit" data-slot="${k}"${m ? ` draggable="true" data-meal="${m.id}"` : ''}>
              <span class="meal__slot">${icon(ic)}${lbl}${m?.time ? ` <b class="meal__time">${esc(m.time)} Uhr</b>` : ''}</span>
              <strong>${m ? escBreak(m.title || (m.eat_out ? 'Auswärts essen' : 'Gericht noch offen')) : 'Noch nichts geplant'}</strong>
              ${m && m.kids_title != null ? `<span class="meal__kids">${icon('baby', 'icon icon--xs')}<span>${escBreak(kidsLabel(m))}</span></span>` : ''}
              <small>${m ? [m.eat_out ? 'auswärts' : '', ing.length ? `${ing.length} Zutat${ing.length === 1 ? '' : 'en'}${ing.every((s) => s.bought) ? ' · alles gekauft' : ''}` : ''].filter(Boolean).join(' · ') : '+ Gericht eintragen'}</small>
              ${m ? whoDots(m.people) : ''}
            </button>`;
          }).join('')}</div>
          ${meals.length ? '<p class="field__hint" style="margin-top:6px">Verschieben: Gericht antippen und Tag oder Mahlzeit ändern.<span class="mouse-only"> Mit der Maus geht es auch per Ziehen, auf ein anderes Feld oder oben auf einen Tag.</span></p>' : ''}
          <h4 class="plan__h">${icon('compass')}Programm</h4>
          ${rainIdeas.length ? `<div class="rain-hint">${icon('cloud-rain')}<span>Regen angesagt – passende Ideen:</span>${rainIdeas.map((a) => `<button type="button" data-action="act-assign" data-id="${a.id}">+ ${esc(a.title)}</button>`).join('')}</div>` : ''}
          ${acts.length ? `<ul class="clist">${acts.map((a) => actRow(a)).join('')}</ul>` : '<p class="empty-mini">Noch nichts geplant – ein Ruhetag ist auch schön.</p>'}
          <form class="addbar" data-form="activity">
            <input name="title" maxlength="150" placeholder="z. B. Strandtag, Radtour" aria-label="Neue Unternehmung" required>
            <input class="time-in" name="start_time" type="time" aria-label="Uhrzeit (optional)" title="Uhrzeit (optional)">
            <button class="btn btn--sm btn--primary" type="submit">${icon('plus', 'icon icon--sm')}Planen</button>
          </form>
          <p class="field__hint" style="margin-top:6px">Uhrzeit ist optional. Zum Ändern einfach auf einen Eintrag tippen.</p>
        </section>
        ${ideasPanel}</div>
      </div>`}`;
    /* Überblick aller Tage am Ende des Tagesplans, bis auf Weiteres abgeschaltet (zum Einschalten wieder ans Template anhängen):
      <section class="panel overview">
        <h3>${icon('calendar-days')}Überblick</h3>
        <div class="overview__scroll"><table class="ovt"><thead><tr><th>Tag</th>${Object.values(MEAL_SLOT).map(([l]) => `<th>${l}</th>`).join('')}<th>Programm</th></tr></thead><tbody>
        ${Array.from({ length: n }, (_, i) => { const k = i + 1; return `<tr${k === day ? ' class="is-cur"' : ''}><th><button type="button" class="link-btn" data-action="plan-day" data-day="${k}">${esc(dayLabel(t, k))}</button></th>
          ${Object.keys(MEAL_SLOT).map((s) => { const m = p.meals.find((x) => x.day_no === k && x.slot === s); return `<td>${m ? `${m.time ? `<small class="num">${esc(m.time)}</small> ` : ''}${esc(m.title || (m.eat_out ? 'auswärts' : '–'))}${m.kids_title != null ? `<br><small>${esc(kidsLabel(m))}</small>` : ''}` : '<span class="muted">–</span>'}</td>`; }).join('')}
          <td>${p.activities.filter((a) => a.day_no === k).map((a) => `${a.start_time ? `<small class="num">${esc(a.start_time)}</small> ` : ''}${esc(a.title)}${actWho(a) ? ` <small>(${esc(actWho(a))})</small>` : ''}`).join(', ') || '<span class="muted">–</span>'}</td></tr>`; }).join('')}
        </tbody></table></div>
      </section>
    */
  }

  /** Scrolls the day strip and – on phones – the week to the selected day; sideways only, the page itself stays put. */
  function showPlanDay() {
    const strip = $('.daystrip'), chip = $('.dchip[aria-selected="true"]', strip || undefined);
    if (strip && chip) {
      const s = strip.getBoundingClientRect(), c = chip.getBoundingClientRect();
      strip.scrollLeft += c.left + c.width / 2 - (s.left + s.width / 2);
    }
    const sc = $('.tt__scroll'), col = sc && $(`[data-ttcol="${currentPlanDay(state.trip)}"]`, sc);
    if (sc && col) sc.scrollLeft = col.offsetLeft - 52;
  }

  /** Moves a meal to another day/time of day; a meal already planned there changes places with it. */
  async function moveMeal(m, day, slot) {
    if (m.day_no === day && m.slot === slot) return;
    const t = state.trip;
    const other = plan().meals.find((x) => x.day_no === day && x.slot === slot);
    try {
      const res = await api('meal.move', { id: m.id, day_no: day, slot });
      t.plan = res.plan;
      renderTab(false);
      const where = `${day !== m.day_no ? `${dayLabel(t, day)}, ` : ''}${MEAL_SLOT[slot][0]}`;
      const lostTime = m.time && !t.plan.meals.find((x) => x.id === m.id)?.time;
      toast(`${other ? 'Getauscht' : 'Verschoben'}: „${m.title || 'Mahlzeit'}“ ist jetzt ${where}${lostTime ? ' (ohne Uhrzeit)' : ''}`, {
        type: 'ok', ms: 6000, actionLabel: 'Rückgängig',
        onAction: async () => {
          try {
            const back = await api('meal.move', { id: m.id, day_no: m.day_no, slot: m.slot, time: m.time });
            t.plan = back.plan;
            if (state.trip === t) renderTab(false);
          } catch (err) { fail(err); }
        },
      });
    } catch (err) { fail(err); }
  }
  // Dragging with the mouse: onto another meal field of the day or onto a day in the strip above.
  function bindMealDrag() {
    let dragged = null;
    const target = (e) => dragged && e.target.closest?.('.meal, .dchip');
    const clear = () => view.querySelectorAll('.is-drop').forEach((el) => el.classList.remove('is-drop'));
    view.addEventListener('dragstart', (e) => {
      const el = e.target.closest?.('[data-meal]');
      dragged = el ? plan().meals.find((m) => m.id === Number(el.dataset.meal)) : null;
      if (!dragged) return;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragged.title || 'Mahlzeit');
    });
    view.addEventListener('dragover', (e) => {
      const el = target(e);
      clear();
      if (!el) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      el.classList.add('is-drop');
    });
    view.addEventListener('drop', (e) => {
      const el = target(e), m = dragged;
      clear(); dragged = null;
      if (!el) return;
      e.preventDefault();
      if (el.matches('.dchip')) moveMeal(m, Number(el.dataset.day), m.slot);
      else moveMeal(m, m.day_no, el.dataset.slot);
    });
    view.addEventListener('dragend', () => { clear(); dragged = null; });
  }
  function mealDialog(slot, day = currentPlanDay(state.trip), fromGrid = false) {
    const t = state.trip;
    const m = plan().meals.find((x) => x.day_no === day && x.slot === slot);
    const ingText = (kids) => (m ? plan().shop.filter((s) => s.meal_id === m.id && s.kids === kids).map((s) => s.text).join('\n') : '');
    const kids = m?.kids_title != null;
    const crew = people(t);
    const chosen = crew.filter((p) => m?.people?.includes(p.id)).map((p) => p.id);
    const whoChip = (p) => `<label><input type="checkbox" name="people" value="${p.id}" ${chosen.includes(p.id) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`;
    openDialog({
      title: `${MEAL_SLOT[slot][0]} · ${dayLabel(t, day, true)}`,
      returnTo: fromGrid ? `[data-tt="meal-${day}-${slot}"]` : `[data-action="meal-edit"][data-slot="${slot}"]`,
      lead: 'Die Zutaten landen automatisch auf der Einkaufsliste am Urlaubsort.',
      submitLabel: 'Speichern',
      danger: m ? { label: 'Entfernen' } : null,
      body: `
        ${m ? `<div class="grid-2 grid-2--times">
          <div class="field"><label for="m-day">Tag</label><select id="m-day" name="day_no">${Array.from({ length: planDayCount(t) }, (_, i) => `<option value="${i + 1}" ${i + 1 === day ? 'selected' : ''}>${esc(dayLabel(t, i + 1))}</option>`).join('')}</select></div>
          <div class="field"><label for="m-slot">Mahlzeit</label><select id="m-slot" name="slot">${Object.entries(MEAL_SLOT).map(([k, [l]]) => `<option value="${k}" ${k === slot ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
        <p class="field__hint" data-move-hint style="margin:-6px 0 14px" hidden></p>` : ''}
        <div class="grid-2 grid-2--time">
          <div class="field"><label for="m-title">Gericht</label><input id="m-title" name="title" maxlength="150" value="${esc(m?.title || '')}" placeholder="${{ morning: 'z. B. Brötchen & Rührei', noon: 'z. B. Nudeln mit Tomatensoße', afternoon: 'z. B. Kuchen, Obst', evening: 'z. B. Grillen' }[slot]}" autocomplete="off"></div>
          <div class="field"><label for="m-time">Uhrzeit</label><input id="m-time" name="time" type="time" value="${esc(m?.time || (m ? '' : MEAL_PLAN[slot][1]))}"></div>
        </div>
        <label class="check-row"><input type="checkbox" name="eat_out" value="1" ${m?.eat_out ? 'checked' : ''}><span class="check-row__box">${icon('check', 'icon icon--xs')}</span><span>Auswärts essen (Restaurant, Imbiss, Café)</span></label>
        ${crew.length > 1 ? `<div class="field" role="group" aria-labelledby="m-who" style="margin-top:14px"><span class="label" id="m-who">Wer isst mit?</span>
          <div class="chip-radio"><label><input type="checkbox" name="people_all" value="1" ${chosen.length ? '' : 'checked'}><span>${icon('users')}Alle</span></label>${isShared(t) ? '' : crew.map(whoChip).join('')}</div>
          ${isShared(t) ? t.families.map((f) => { const own = crew.filter((p) => p.family_id === f.id); return own.length ? `<div class="who-fam" data-who-fam="${f.id}"><small>${esc(f.name)}</small><div class="chip-radio">${own.map(whoChip).join('')}</div></div>` : ''; }).join('') : ''}</div>` : ''}
        <div class="field" style="margin-top:14px"><label for="m-ing">Zutaten – eine pro Zeile</label><textarea id="m-ing" name="ingredients" rows="5" placeholder="500 g Spaghetti&#10;Tomatensoße&#10;Parmesan">${esc(ingText(false))}</textarea></div>
        <div class="field"><label class="switch"><input type="checkbox" name="kids" value="1" ${kids ? 'checked' : ''}><i></i>Separates Kindermenü</label></div>
        <div data-kids ${kids ? '' : 'hidden'}>
          <div class="field"><label for="m-kids">Gericht für die Kinder</label><input id="m-kids" name="kids_title" maxlength="150" value="${esc(m?.kids_title || '')}" placeholder="z. B. Nudeln mit Butter" autocomplete="off"></div>
          <div class="field"><label for="m-kids-ing">Zutaten fürs Kindermenü – eine pro Zeile</label><textarea id="m-kids-ing" name="kids_ingredients" rows="3" placeholder="250 g Nudeln&#10;Butter">${esc(ingText(true))}</textarea></div>
        </div>
        <div class="field"><label for="m-notes">Notiz</label><input id="m-notes" name="notes" maxlength="2000" value="${esc(m?.notes || '')}" placeholder="z. B. Felix ohne Zwiebeln"></div>`,
      onOpen: (form) => {
        form.addEventListener('change', (e) => {
          if (e.target.name === 'kids') {
            $('[data-kids]', form).hidden = !e.target.checked;
            if (e.target.checked) $('#m-kids', form).focus();
          }
          // "Alle" and single people exclude each other; nobody ticked = everyone.
          if (e.target.name === 'people_all' || e.target.name === 'people') {
            const boxes = $$('[name="people"]', form);
            if (e.target.name === 'people_all') boxes.forEach((b) => { b.checked = false; });
            form.elements.people_all.checked = !boxes.some((b) => b.checked);
          }
          if (e.target.name !== 'day_no' && e.target.name !== 'slot') return;
          const fd = new FormData(form), toDay = Number(fd.get('day_no')), toSlot = fd.get('slot');
          const other = plan().meals.find((x) => x.id !== m.id && x.day_no === toDay && x.slot === toSlot);
          // The clock time belongs to the old time of day – unless it was typed in just now.
          const time = $('#m-time', form), auto = form._autoTime ?? (m.time || '');
          if (time.value === auto) form._autoTime = time.value = (toSlot === slot ? m.time : other?.time) || '';
          const hint = $('[data-move-hint]', form);
          hint.hidden = !other;
          hint.textContent = other ? `Dort ist schon „${other.title || 'eine Mahlzeit'}“ geplant – die beiden tauschen die Plätze.` : '';
        }, { signal: dialog._scope.signal });
      },
      onSubmit: async (fd) => {
        const toDay = Number(fd.get('day_no') || day), toSlot = fd.get('slot') || slot;
        const moved = m && (toDay !== day || toSlot !== slot);
        if (moved) t.plan = (await api('meal.move', { id: m.id, day_no: toDay, slot: toSlot })).plan;
        const res = await api('meal.save', { trip_id: t.id, day_no: toDay, slot: toSlot, time: fd.get('time'), title: fd.get('title'), notes: fd.get('notes'), eat_out: !!fd.get('eat_out'), ingredients: fd.get('ingredients'),
          kids_title: fd.get('kids') ? fd.get('kids_title') : null, kids_ingredients: fd.get('kids_ingredients'),
          ...(crew.length > 1 ? { people: fd.getAll('people').map(Number) } : {}) });
        t.plan = res.plan; renderTab(false);
        if (moved) toast(`Verschoben auf ${dayLabel(t, toDay)}, ${MEAL_SLOT[toSlot][0]}`, { type: 'ok' });
      },
    });
    dialog._dangerHandler = async () => {
      try { const res = await api('meal.delete', { id: m.id }); t.plan = res.plan; dialog.close(); renderTab(false); } catch (err) { dialogError(err.message); }
    };
  }

  /** a = null: new entry, preset = { kind, day, start (minutes) }. */
  function activityDialog(a, preset = {}, fromGrid = false) {
    const t = state.trip;
    const n = planDayCount(t);
    const isNew = !a;
    const kind = a?.kind || preset.kind || 'trip';
    const suggest = (k) => {
      const [, , title, at, dur] = ACT_KIND[k] || [, , '', '10:00', 60]; // own categories: no suggested name, 1 h at 10:00
      const start = preset.start ?? toMin(at);
      return { title, start_time: toTime(start), end_time: toTime(Math.min(1439, start + dur)) };
    };
    const v = a || { ...suggest(kind), day_no: preset.day || currentPlanDay(t) };
    const twins = a?.day_no ? plan().activities.filter((x) => x.id !== a.id && x.day_no && x.title === a.title && x.kind === a.kind && String(x.people) === String(a.people)).length : 0;
    const crew = people(t);
    const chosen = crew.filter((p) => a?.people?.includes(p.id)).map((p) => p.id);
    const whoChip = (p) => `<label><input type="checkbox" name="people" value="${p.id}" ${chosen.includes(p.id) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`;
    const check = (name, label, on = false) => `<label class="check-row"><input type="checkbox" name="${name}" value="1" ${on ? 'checked' : ''}><span class="check-row__box">${icon('check', 'icon icon--xs')}</span><span>${label}</span></label>`;
    const kindOpts = (sel) => `${Object.entries(ACT_KIND).map(([k, [l]]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(l)}</option>`).join('')}${planKinds().length ? `<optgroup label="Eigene Kategorien">${planKinds().map((c) => `<option value="cat:${c.id}" ${`cat:${c.id}` === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>` : ''}<option value="__new__">＋ Eigene Kategorie …</option>`;
    openDialog({
      title: isNew ? 'Neuer Eintrag' : a.title,
      returnTo: isNew ? null : fromGrid ? `[data-tt="act-${a.id}"]` : `[data-act="${a.id}"] [data-action="act-edit"]`,
      submitLabel: isNew ? 'Einplanen' : 'Speichern',
      danger: isNew ? null : { label: 'Löschen' },
      body: `
        <div class="field"><label for="a-kind">Art</label>
          <div class="kind-row">
            <span class="kind-row__ic" data-kind-ic>${icon(kindOf(kind).icon)}</span>
            <select id="a-kind" name="kind">${kindOpts(kind)}</select>
            <button type="button" class="icon-btn" data-kedit title="Diese Kategorie bearbeiten" aria-label="Diese Kategorie bearbeiten" hidden>${icon('pencil', 'icon icon--sm')}</button>
            <button type="button" class="icon-btn kind-row__del" data-kdel title="Diese Kategorie löschen" aria-label="Diese Kategorie löschen" ${String(kind).startsWith('cat:') ? '' : 'hidden'}>${icon('trash-2', 'icon icon--sm')}</button>
            <span class="kind-row__confirm" data-kdel-confirm hidden>Löschen? <button type="button" class="link-btn" data-kdel-yes>Ja</button> <button type="button" class="link-btn" data-kdel-no>Nein</button></span>
          </div>
          <div class="kind-new" data-kind-new hidden>
            <input type="text" name="kind_name" maxlength="40" placeholder="Name, z. B. Schwimmen" aria-label="Name der Kategorie" autocomplete="off">
            <span class="label">Symbol</span>
            <div class="kind-icons" role="radiogroup" aria-label="Symbol wählen">${KIND_ICONS.map((ic) => `<button type="button" class="kind-icons__b" data-kic="${ic}" aria-pressed="false" title="${ic}">${icon(ic)}</button>`).join('')}</div>
            <span class="label">Farbe</span>
            <div class="kind-colors" role="group" aria-label="Farbe wählen">${colorPalette.map(([c, n]) => `<button type="button" class="kind-colors__b" data-kcol="${c}" style="--c:${c}" aria-pressed="false" aria-label="${n}" title="${n}"></button>`).join('')}</div>
            <label class="kind-colors__own"><input type="color" name="kind_color" value="#3b82f6"><span>Eigene Farbe mischen</span></label>
            <div class="kind-new__act"><button type="button" class="btn btn--sm btn--primary" data-kadd>Hinzufügen</button><button type="button" class="btn btn--sm btn--ghost" data-kcancel>Abbrechen</button></div>
          </div>
        </div>
        <div class="field"><label for="a-title">Was?</label><input id="a-title" name="title" type="text" maxlength="150" value="${esc(v.title)}" placeholder="z. B. Strandtag, Friseur, Oma anrufen" autocomplete="off" required></div>
        ${crew.length > 1 ? `<div class="field" role="group" aria-labelledby="a-who"><span class="label" id="a-who">Wer ist dabei?</span>
          <div class="chip-radio"><label><input type="checkbox" name="people_all" value="1" ${chosen.length ? '' : 'checked'}><span>${icon('users')}Alle</span></label>${isShared(t) ? '' : crew.map(whoChip).join('')}</div>
          ${isShared(t) ? t.families.map((f) => { const own = crew.filter((p) => p.family_id === f.id); return own.length ? `<div class="who-fam" data-who-fam="${f.id}"><small>${esc(f.name)}<span hidden> – an diesem Tag nicht da</span></small><div class="chip-radio">${own.map(whoChip).join('')}</div></div>` : ''; }).join('') : ''}</div>` : ''}
        <div class="field"><label for="a-day">Tag</label><select id="a-day" name="day_no"><option value="">Noch kein Tag (Ideen-Sammlung)</option>${Array.from({ length: n }, (_, i) => `<option value="${i + 1}" ${v.day_no === i + 1 ? 'selected' : ''}>${esc(dayLabel(t, i + 1, true))}</option>`).join('')}</select></div>
        ${isNew && n > 1 ? `<div class="field">${check('every', `Jeden Urlaubstag einplanen (${n} Tage)`)}</div>` : ''}
        <div class="grid-2 grid-2--times">
          <div class="field"><label for="a-start">Von</label><input id="a-start" name="start_time" type="time" value="${esc(v.start_time || '')}"></div>
          <div class="field"><label for="a-end">Bis <span class="field__hint" style="font-weight:400">(optional)</span></label><input id="a-end" name="end_time" type="time" value="${esc(v.end_time || '')}"></div>
        </div>
        <div class="field"><label for="a-notes">Notiz</label><textarea id="a-notes" name="notes" rows="2" maxlength="2000" placeholder="Treffpunkt, Preise, Adresse …">${esc(a?.notes || '')}</textarea></div>
        ${check('bad_weather', 'Geht auch bei Regen', a?.bad_weather)}
        ${twins ? `<div style="margin-top:10px">${check('same', `Auch für „${esc(a.title)}“ an ${twins === 1 ? 'dem anderen Tag' : `den ${twins} anderen Tagen`} übernehmen (Art, Name, Teilnehmer, Uhrzeit, Löschen)`)}</div>` : ''}`,
      onOpen: (form) => {
        const el = form.elements;
        const signal = dialog._scope.signal;
        const markAway = () => $$('[data-who-fam]', form).forEach((box) => {
          const off = !el.every?.checked && !!el.day_no.value && isAway(t, t.families.find((f) => f.id === Number(box.dataset.whoFam)), Number(el.day_no.value));
          box.classList.toggle('is-away', off); $('small span', box).hidden = !off;
        });
        markAway();
        // --- "Art": preview icon, suggestions, and the "own category" panel ---
        const panel = $('[data-kind-new]', form), nameIn = () => el.kind_name;
        let prevKind = kind, iconManual = false, editId = null, color = null;
        const pickedIcon = () => $('.kind-icons__b[aria-pressed="true"]', form)?.dataset.kic;
        const setIcon = (ic) => $$('.kind-icons__b', form).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kic === ic)));
        const syncKind = () => {
          const k = el.kind.value;
          $('[data-kind-ic]', form).innerHTML = icon(kindOf(k).icon);
          $('[data-kind-ic]', form).style.cssText = kindCss(k);
          $('[data-kdel]', form).hidden = $('[data-kedit]', form).hidden = !String(k).startsWith('cat:');
          $('[data-kdel-confirm]', form).hidden = true;
        };
        const applySuggest = (k) => { // suggestions follow the type as long as they were not changed by hand
          if (!isNew) return;
          const old = form._suggest || suggest(prevKind), next = form._suggest = suggest(k);
          if (el.title.value === old.title || !el.title.value.trim()) el.title.value = next.title;
          if (el.start_time.value === old.start_time && el.end_time.value === old.end_time) { el.start_time.value = next.start_time; el.end_time.value = next.end_time; }
        };
        const setColor = (c) => {
          color = c;
          $$('.kind-colors__b', form).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kcol === c)));
          if (c) el.kind_color.value = c;
          $('.kind-colors__own', form).classList.toggle('is-on', !!c && !colorPalette.some(([x]) => x === c));
          panel.style.cssText = c ? `--k:color-mix(in oklab, ${c} 85%, var(--ink))` : '';
        };
        const openPanel = (c = null) => { // c = own category to edit, null = new one
          panel.hidden = false; editId = c?.id ?? null; iconManual = !!c;
          setIcon(c?.icon || iconForName('')); setColor(c ? c.color : freeColor());
          nameIn().value = c?.name || ''; nameIn().focus();
          $('[data-kadd]', form).textContent = c ? 'Kategorie speichern' : 'Hinzufügen';
          $('[data-kdel]', form).hidden = $('[data-kedit]', form).hidden = $('[data-kdel-confirm]', form).hidden = true;
        };
        /** Saves the open panel and selects the category. */
        const saveKind = form._saveKind = async () => {
          const name = nameIn().value.trim();
          const res = await api('kind.save', { ...(editId ? { id: editId } : { trip_id: t.id }), name, icon: pickedIcon() || iconForName(name), color });
          t.plan = res.plan;
          el.kind.innerHTML = kindOpts(`cat:${res.kind_id}`);
          closeNew(`cat:${res.kind_id}`);
          renderTab(false); // entries of this category in the plan behind the dialog
        };
        const closeNew = (toKind) => { panel.hidden = true; editId = null; el.kind.value = toKind; prevKind = toKind; syncKind(); applySuggest(toKind); };
        form._suggest = null; syncKind();
        form.addEventListener('change', (e) => {
          if (e.target.name === 'day_no' || e.target.name === 'every') markAway();
          if (e.target.name === 'people_all' || e.target.name === 'people') {
            const boxes = $$('[name="people"]', form);
            if (e.target.name === 'people_all') boxes.forEach((b) => { b.checked = false; });
            el.people_all.checked = !boxes.some((b) => b.checked);
          }
          if (e.target.name === 'every') el.day_no.disabled = e.target.checked;
          if (e.target.name === 'kind') {
            if (el.kind.value === '__new__') { openPanel(); return; }
            if (!panel.hidden) { panel.hidden = true; editId = null; }
            prevKind = el.kind.value; syncKind(); applySuggest(el.kind.value);
          }
        }, { signal });
        form.addEventListener('input', (e) => { if (e.target.name === 'kind_name' && !iconManual) setIcon(iconForName(e.target.value)); if (e.target.name === 'kind_color') setColor(e.target.value); }, { signal });
        form.addEventListener('click', async (e) => {
          const ib = e.target.closest('.kind-icons__b');
          if (ib) { iconManual = true; setIcon(ib.dataset.kic); return; }
          const cb = e.target.closest('.kind-colors__b');
          if (cb) { setColor(cb.dataset.kcol); return; }
          if (e.target.closest('[data-kedit]')) { const c = planKinds().find((x) => `cat:${x.id}` === el.kind.value); if (c) openPanel(c); return; }
          if (e.target.closest('[data-kcancel]')) { closeNew(prevKind); return; }
          if (e.target.closest('[data-kadd]')) {
            if (!nameIn().value.trim()) { nameIn().focus(); return; }
            const add = e.target.closest('[data-kadd]'); add.disabled = true;
            try { await saveKind(); } catch (err) { fail(err); } finally { add.disabled = false; }
            return;
          }
          if (e.target.closest('[data-kdel]')) { $('[data-kdel-confirm]', form).hidden = false; return; }
          if (e.target.closest('[data-kdel-no]')) { $('[data-kdel-confirm]', form).hidden = true; return; }
          if (e.target.closest('[data-kdel-yes]')) {
            const k = el.kind.value;
            if (!String(k).startsWith('cat:')) return;
            try {
              const res = await api('kind.delete', { id: Number(k.slice(4)) });
              t.plan = res.plan;
              el.kind.innerHTML = kindOpts('other');
              closeNew('other');
              renderTab(false);
            } catch (err) { fail(err); }
          }
        }, { signal });
      },
      onSubmit: async (fd) => {
        if (fd.get('end_time') && !fd.get('start_time')) throw new Error('Bitte zuerst eine Startzeit angeben.');
        if (fd.get('end_time') && fd.get('end_time') <= fd.get('start_time')) throw new Error('Das Ende liegt vor dem Beginn.');
        // Category panel still open: save it along, so nothing typed there gets lost.
        if (!$('[data-kind-new]', dialogForm).hidden && String(fd.get('kind_name') || '').trim()) {
          await dialogForm._saveKind();
          fd.set('kind', dialogForm.elements.kind.value);
        }
        const every = !!fd.get('every');
        // Every day = every day on which at least one of the chosen people is there.
        const fams = t.families.filter((f) => crew.some((p) => p.family_id === f.id && fd.getAll('people').includes(String(p.id))));
        const days = every ? Array.from({ length: n }, (_, i) => i + 1).filter((k) => !fams.length || fams.some((f) => !isAway(t, f, k))) : [];
        const kindVal = fd.get('kind') === '__new__' ? (a?.kind || 'trip') : fd.get('kind'); // "new category" left open = keep a sensible type
        const res = await api('activity.save', { ...(isNew ? { trip_id: t.id } : { id: a.id }), kind: kindVal, title: fd.get('title'), day_no: fd.get('day_no'), slot: fd.get('start_time') ? 'day' : a?.slot || 'day', start_time: fd.get('start_time'), end_time: fd.get('end_time'), bad_weather: !!fd.get('bad_weather'), notes: fd.get('notes'), same: !!fd.get('same'),
          ...(crew.length > 1 ? { people: fd.getAll('people').map(Number) } : {}),
          ...(every ? { days } : {}) });
        t.plan = res.plan;
        if (isNew && !every && fd.get('day_no')) { state.planDay = Number(fd.get('day_no')); state.planFor = t.id; }
        renderTab(false);
        if (every) toast(`„${String(fd.get('title')).trim()}“ steht jetzt an ${days.length === n ? 'jedem Urlaubstag' : `${days.length} Tagen`} im Plan`, { type: 'ok' });
      },
    });
    dialog._dangerHandler = async () => {
      try { const res = await api('activity.delete', { id: a.id, same: !!dialogForm.elements.same?.checked }); t.plan = res.plan; dialog.close(); renderTab(false); } catch (err) { dialogError(err.message); }
    };
  }

  function localShopHtml() {
    const t = state.trip;
    const p = plan();
    const shop = p.shop.filter((s) => !isArchived(s)); // the rest is in the archive
    const groups = p.meals.filter((m) => shop.some((s) => s.meal_id === m.id)).map((m) => `
      <div class="lgroup"><h4><span>${esc(dayLabel(t, m.day_no))} · ${MEAL_SLOT[m.slot][0]}</span><button type="button" class="link-btn" data-action="meal-open" data-day="${m.day_no}" data-slot="${m.slot}">${esc(m.title || 'Mahlzeit')}</button></h4>
        <ul class="clist">${shop.filter((s) => s.meal_id === m.id).map((s) => lshopRow(s)).join('')}</ul></div>`).join('');
    const mode = shopGroup();
    const from = (s) => { const m = p.meals.find((x) => x.id === s.meal_id); return m ? `${dayLabel(t, m.day_no)} · ${m.title || MEAL_SLOT[m.slot][0]}` : ''; };
    const dayOf = (s) => p.meals.find((m) => m.id === s.meal_id)?.day_no ?? 999;
    const depts = mode !== 'dept' ? '' : Object.entries(state.shopDepts).map(([k, label]) => {
      const list = shop.filter((s) => s.dept === k).sort((a, b) => dayOf(a) - dayOf(b));
      return list.length ? `<div class="lgroup" data-dept="${k}"><h4><span>${esc(label)}</span><small>${list.length}</small></h4><ul class="clist">${list.map((s) => lshopRow(s, from(s))).join('')}</ul></div>` : '';
    }).join('');
    const deptRank = Object.keys(state.shopDepts);
    const stores = mode !== 'store' ? '' : byStore(shop, (s) => s.store_id).map(([name, list]) => `<div class="lgroup"><h4><span>${esc(name)}</span><small>${list.length}</small></h4>
      <ul class="clist">${list.sort((a, b) => deptRank.indexOf(a.dept) - deptRank.indexOf(b.dept) || dayOf(a) - dayOf(b)).map((s) => lshopRow(s, from(s), false)).join('')}</ul></div>`).join('');
    const extra = shop.filter((s) => !s.meal_id);
    return `<section class="panel shop-list">
      <h3>${icon('utensils')}Am Urlaubsort einkaufen</h3>
      ${scopeHtml(true, 'alle Familien sehen diese Liste und haken hier ab.')}
      <p class="panel__lead">Aus dem Essensplan im Reiter „Tagesplan“, dazu eigene Einträge. ${p.shop.length ? `${shop.length} von ${p.shop.length} noch offen, Abgehaktes wandert ins Archiv.` : ''}</p>
      ${shop.length ? `<div class="seg shop-seg" role="group" aria-label="Gruppieren">${[['day', 'Nach Tag'], ['dept', 'Nach Warengruppe'], ['store', 'Nach Laden']].map(([k, l]) => `<button type="button" data-action="shop-group" data-group="${k}" aria-pressed="${k === mode}">${l}</button>`).join('')}</div>` : ''}
      ${{ day: groups, dept: depts, store: stores }[mode]}
      ${mode === 'day' && extra.length ? `<div class="lgroup"><h4><span>Außerdem</span></h4><ul class="clist">${extra.map((s) => lshopRow(s)).join('')}</ul></div>` : ''}
      ${shop.length ? '' : `<p class="empty-mini">${p.shop.length ? 'Alles eingekauft.' : 'Noch leer. Trage im Tagesplan Gerichte mit Zutaten ein oder füge hier etwas hinzu.'}</p>`}
      <form class="addbar" data-form="lshop"><input name="text" maxlength="150" placeholder="z. B. Wasser, Kaffee, Brötchen" aria-label="Für den Einkauf vor Ort" required>
        ${purchaseFields('lshop')}
        <button class="btn btn--sm btn--primary" type="submit">${icon('plus', 'icon icon--sm')}Hinzufügen</button></form>
      ${shopPdfHtml()}
    </section>`;
  }

  // ---------------------------------------------------------------- templates
  async function saveTemplate(cat) {
    openDialog({
      title: 'Als Vorlage speichern',
      lead: `Speichert die ${plural(cat.items.length, 'Eintrag', 'Einträge')} von „${cat.name}“ inklusive Details, damit du sie in künftigen Urlauben per Klick übernehmen kannst.`,
      submitLabel: 'Vorlage speichern',
      body: `<div class="field"><label for="tpl-name">Name der Vorlage</label><input id="tpl-name" name="name" maxlength="100" value="${esc(cat.name)}" required></div>`,
      onSubmit: async (fd) => {
        let res = await api('template.save', { category_id: cat.id, name: fd.get('name') });
        if (res.exists) {
          if (!window.confirm(`Es gibt schon eine Vorlage „${res.name}“. Überschreiben?`)) return true;
          res = await api('template.save', { category_id: cat.id, name: fd.get('name'), overwrite: true });
        }
        toast(`Vorlage „${res.name}“ gespeichert (${plural(res.count, 'Eintrag', 'Einträge')})`, { type: 'ok' });
      },
    });
  }
  const tplChips = (list, action) => `<div class="tpl-chips">${list.map((x) => `<button type="button" data-action="${action}" data-tpl="${x.id}">${icon(x.icon || 'user')}${esc(x.name)} <small>${x.count}</small></button>`).join('')}</div>`;
  async function applyTemplateInto(cat) {
    let templates;
    try { ({ templates } = await api('template.list')); } catch (err) { return fail(err); }
    if (!templates.length) return toast('Noch keine Vorlagen. Speichere zuerst eine Kategorie über „Als Vorlage speichern“.');
    openDialog({ title: `Vorlage in „${cat.name}“ einfügen`, lead: 'Fehlende Einträge werden ergänzt, vorhandene bleiben unverändert.', submitLabel: null, body: tplChips(templates, 'tpl-into'), });
    dialog._tplTarget = cat.id;
  }
  async function manageTemplates() {
    let templates, trips;
    const load = async () => { [{ templates }, { trip_templates: trips }] = await Promise.all([api('template.list'), api('trip_template.list')]); };
    try { await load(); } catch (err) { return fail(err); }
    const body = () => `<h3 class="divider-title">Ganze Urlaube</h3>${tripsHtml()}<h3 class="divider-title">Packlisten</h3>${listsHtml()}`;
    const tripsHtml = () => trips.length ? `<ul class="user-list">${trips.map((x) => `<li><span class="cat__icon">${icon(THEME_ICON[x.theme] || 'luggage')}</span>
      <span class="meta"><strong>${esc(x.name)}</strong><small>${esc([x.days && plural(x.days, 'Tag', 'Tage'), x.families.length ? `mit ${x.families.join(', ')}` : 'nur eure Familie', x.plan && 'mit Tagesplan'].filter(Boolean).join(' · '))}</small></span>
      <button class="btn btn--ghost btn--sm" type="button" data-action="ttpl-use" data-tpl="${x.id}">Verwenden</button>
      <button class="icon-btn icon-btn--danger" type="button" data-action="ttpl-del" data-tpl="${x.id}" data-name="${esc(x.name)}" aria-label="Vorlage ${esc(x.name)} löschen">${icon('trash-2')}</button></li>`).join('')}</ul>`
      : '<p class="empty-mini">Noch keine. In einem Urlaub oben auf das Kopieren-Symbol tippen und „Als Vorlage speichern“ wählen.</p>';
    const listsHtml = () => templates.length ? `<ul class="user-list">${templates.map((x) => `<li data-tplrow="${x.id}"><span class="cat__icon">${icon(x.icon || 'user')}</span><span class="meta"><strong>${esc(x.name)}</strong><small>${plural(x.count, 'Eintrag', 'Einträge')}</small></span>
      <button class="icon-btn icon-btn--danger" type="button" data-action="tpl-del" data-tpl="${x.id}" aria-label="Vorlage ${esc(x.name)} löschen">${icon('trash-2')}</button></li>`).join('')}</ul>`
      : '<p class="empty-mini">Noch keine Vorlagen. Im Menü einer Kategorie (•••) findest du „Als Vorlage speichern“.</p>';
    openDialog({ title: 'Vorlagen', lead: 'Ganze Urlaube und einzelne Packlisten zum Wiederverwenden. Eigene Packlisten speicherst du im Menü einer Kategorie (•••).', submitLabel: null,
      body: `<div id="tpl-manage">${body()}</div>`,
      extraFoot: `<button class="btn btn--ghost" type="button" data-action="tpl-defaults">${icon('refresh-cw', 'icon icon--sm')}<span>Standardvorlagen wiederherstellen</span></button>` });
    dialog._tplRefresh = async () => { await load(); $('#tpl-manage').innerHTML = body(); };
  }

  // ---------------------------------------------------------------- live sync
  const live = { ok: true, busy: false };
  const strip = (t) => JSON.stringify({ ...t, fp: null });
  async function syncTick() {
    if (live.busy || document.hidden || state.view !== 'trip' || !state.trip || dialog.open || PdfViewer.isOpen || state.dragging) return;
    const ae = document.activeElement;
    live.busy = true;
    try {
      const { fp } = await api('trip.sync', { id: state.trip.id });
      const wasOk = live.ok; live.ok = true; if (!wasOk) refreshTabs();
      if (fp === state.trip.fp) return;
      if (ae && ae.matches?.('input, textarea, select') && (view.contains(ae) || drawer.contains(ae))) return; // don't disturb typing
      const { trip } = await api('trip.get', { id: state.trip.id });
      if (!state.trip || trip.id !== state.trip.id) return;
      if (strip(trip) === strip(state.trip)) { state.trip.fp = trip.fp; return; }
      state.trip = trip;
      const y = window.scrollY;
      renderTrip({ animate: false });
      window.scrollTo({ top: y });
      if (state.itemId) { if (findItem(state.itemId).item) renderDrawer(); else closeDrawer(); }
      syncNavCounts();
    } catch (err) {
      if (err.status === 404) return await tripGone();
      if (live.ok) { live.ok = false; refreshTabs(); }
    } finally { live.busy = false; }
  }
  /** The open trip was deleted elsewhere, or another family ended the shared trip for us. */
  async function tripGone() {
    toast(isShared(state.trip) ? 'Ihr seid bei diesem gemeinsamen Urlaub nicht mehr dabei. Eure Listen liegen jetzt in einem eigenen Urlaub.' : 'Diesen Urlaub gibt es nicht mehr.', { ms: 8000 });
    state.trip = null;
    closeDrawer();
    try { state.trips = (await api('trips.list')).trips; } catch (err) { fail(err); }
    history.replaceState(null, '', '#');
    route();
  }
  setInterval(syncTick, 8000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncTick(); });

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
    if (!state.me) return; // still booting – boot calls route() itself
    if (!state.family) return renderNoFamily();
    const m = location.hash.match(/^#\/trip\/(\d+)(?:\/(common|plan|shop|todo|budget|docs))?/);
    closeSidebar();
    if (location.hash === '#/docs') { closeDrawer(); return renderDocsView(); }
    if (!m) {
      const pick = pickDefaultTrip();
      if (pick) { history.replaceState(null, '', `#/trip/${pick.id}`); return route(); }
      closeDrawer();
      return renderEmpty();
    }
    const id = Number(m[1]);
    const tab = m[2] || 'pack';
    if (state.trip?.id === id && state.view === 'trip') {
      if (state.tab !== tab) {
        state.tab = tab;
        state.planEdit = false;
        state.passOpen = false;
        closeDrawer();
        renderPassbar();
        renderTab(true);
        window.scrollTo({ top: 0 });
      }
      return;
    }
    state.tab = tab;
    state.planEdit = false;
    state.passOpen = tab === 'pack';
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
    setPacked(item, !item.packed);
    refreshItem(item);
    if (state.itemId === id) renderDrawer();
    try {
      await api('item.update', { id, packed: item.packed });
    } catch (err) {
      setPacked(item, !item.packed);
      refreshItem(item);
      if (state.itemId === id) renderDrawer();
      fail(err);
    }
  }

  async function addItem(catId, input, famId = 0) {
    const name = input.value.trim();
    if (!name) return;
    const cat = state.trip.categories.find((c) => c.id === catId);
    input.disabled = true;
    // "3x Socken" / "Socken x3" → quantity
    let qty = null, clean = name;
    const m1 = name.match(/^(\d+)\s*[x×]?\s+(.+)$/i), m2 = name.match(/^(.+?)\s+[x×]\s*(\d+)$/i);
    if (m1) { qty = m1[1]; clean = m1[2]; } else if (m2) { clean = m2[1]; qty = m2[2]; }
    try {
      const { item } = await api('item.create', { category_id: catId, family_id: famId || null, name: clean, quantity: qty });
      cat.items.push(item);
      input.value = '';
      const ul = $(`[data-cat="${catId}"] ${famId ? `[data-sec="${famId}"] ` : ''}.items`);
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

  async function deleteItem(item, cat) {
    try {
      await api('item.delete', { id: item.id });
      cat.items = cat.items.filter((x) => x.id !== item.id);
      if (state.itemId === item.id) closeDrawer();
      const li = $(`[data-item="${item.id}"]`);
      if (li && !reduceMotion) await li.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-24px)' }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished;
      li?.remove();
      refreshCatHead(cat); renderStub(false); syncNavCounts(); applyFilter();
      toast(`„${item.name}“ gelöscht`, {
        actionLabel: 'Rückgängig',
        onAction: async () => {
          try {
            const { item: re } = await api('item.create', { category_id: cat.id, family_id: item.family_id, name: item.name, quantity: item.quantity, per_day: item.per_day, packed_by: item.packed_by || [] });
            let { item: restored } = await api('item.update', { id: re.id, notes: item.notes, packed: item.packed, extra: item.extra, ...(isArchived(item) ? statusOf(item) : { to_buy: item.to_buy }), offer: item.offer, store_id: storeName(item.store_id) ? item.store_id : null });
            for (const d of item.details) ({ item: restored } = await api('detail.create', { item_id: re.id, text: d.text }));
            cat.items.push(restored);
            renderTrip({ animate: false });
            syncNavCounts();
          } catch (err) { fail(err); }
        },
      });
    } catch (err) { fail(err); }
  }

  /** Quantity +/- (swipe tray): "3" → "4", "2 Paar" → "3 Paar", empty counts as 1. Sent to the server after a short pause. */
  const qtyTimers = {};
  function bumpQty(id, delta) {
    const { item } = findItem(id);
    if (!item) return;
    const q = String(item.quantity ?? '').trim();
    const m = q.match(/^(\d+(?:[.,]\d+)?)(.*)$/);
    const cur = m ? parseFloat(m[1].replace(',', '.')) : 1;
    let next = Math.round((cur + delta) * 10) / 10;
    if (next < 1) { toast('Weniger geht nicht – zum Entfernen den Papierkorb nehmen.'); return; }
    const rest = m ? m[2] : '';
    let val = String(next).replace('.', ',') + rest;
    if (!item.per_day && !rest && next === 1) val = '';
    item.quantity = val || null;
    refreshItem(item, { quiet: true });
    const chip = $(`[data-item="${id}"] .qty`);
    if (chip && !reduceMotion) chip.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    if (state.itemId === id) renderDrawer();
    clearTimeout(qtyTimers[id]);
    qtyTimers[id] = setTimeout(async () => {
      try { const { item: up } = await api('item.update', { id, quantity: item.quantity ?? '' }); Object.assign(item, up); refreshItem(item, { quiet: true }); }
      catch (err) { fail(err); }
    }, 450);
  }

  // ---------------------------------------------------------------- drag & drop in the common categories
  /** Stored order of a category with the entry at its new place. "shown" = ids of the section as displayed (ticked ones first); only neighbours in the same state count. */
  function placedIds(item, to, shown) {
    const ids = to.items.map((i) => i.id).filter((x) => x !== item.id);
    const alike = (id) => { const o = to.items.find((i) => i.id === id); return o && tickRank(o) === tickRank(item); };
    const k = shown.indexOf(item.id);
    const next = shown.slice(k + 1).find(alike), prev = shown.slice(0, k).reverse().find(alike);
    ids.splice(next ? ids.indexOf(next) : prev ? ids.indexOf(prev) + 1 : ids.length, 0, item.id);
    return ids;
  }
  /** Stores a new place: category, section and the order of all entries there. */
  async function moveItem(item, catId, famId, ids) {
    const from = findItem(item.id).cat, to = state.trip.categories.find((c) => c.id === catId);
    const movedOut = from !== to || (hasSections(to) && (item.family_id || 0) !== famId);
    try {
      const { item: up } = await api('item.move', { id: item.id, category_id: catId, family_id: famId || null, ids });
      from.items = from.items.filter((x) => x.id !== item.id);
      to.items.push(Object.assign(item, up));
      const pos = (x) => { const k = ids.indexOf(x.id); return k < 0 ? ids.length : k; };
      to.items.sort((a, b) => pos(a) - pos(b));
      if (movedOut) toast(`„${item.name}“ ist jetzt unter ${to.name}${hasSections(to) ? ` · ${sectionsOf().find((s) => s.id === famId)?.name || ''}` : ''}`, { type: 'ok' });
    } catch (err) { fail(err); }
    const y = window.scrollY;
    renderTrip({ animate: false });
    window.scrollTo({ top: y });
    syncNavCounts();
    if (state.itemId === item.id) renderDrawer();
  }
  /** Works with mouse, pen and finger: grab an entry by its handle. */
  function bindItemDrag() {
    let d = null;
    const listOf = (el) => [...el.querySelectorAll('.item[data-item]')];
    const idOf = (li) => Number(li.dataset.item);
    const commonCats = () => $$('.cat[data-cat]:not(.is-closed)', view).filter((el) => { const c = state.trip.categories.find((x) => x.id === Number(el.dataset.cat)); return c && isCommon(c); });
    function place(x, y) {
      const cat = commonCats().find((el) => { const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
      d.line.remove(); d.target = null;
      if (!cat) return;
      const gap = (el) => { const r = el.getBoundingClientRect(); return Math.max(r.top - y, y - r.bottom, 0); };
      const secs = $$('[data-sec]', cat);
      const box = secs.length ? secs.reduce((a, b) => (gap(b) < gap(a) ? b : a)) : cat;
      const ul = $('.items', box);
      const before = listOf(ul).find((li) => { if (li === d.li || !li.offsetHeight) return false; const r = li.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null;
      ul.insertBefore(d.line, before);
      d.target = { cat, box, before };
    }
    function step() {
      if (!d) return;
      const edge = 80, h = window.innerHeight;
      const v = d.y < edge ? (d.y - edge) / 6 : d.y > h - edge ? (d.y - h + edge) / 6 : 0;
      if (v) { window.scrollBy(0, v); place(d.x, d.y); }
      d.raf = requestAnimationFrame(step);
    }
    function end(drop) {
      if (!d) return;
      const { li, line, ghost, target, raf, item } = d;
      cancelAnimationFrame(raf);
      const cat = target?.cat, sec = target?.box.dataset.sec;
      let ids = null;
      if (drop && target) {
        const shown = [];
        for (const el of $$('.item[data-item], .drop-line', target.box)) { if (el === line) shown.push(item.id); else if (el !== li) shown.push(idOf(el)); }
        ids = placedIds(item, state.trip.categories.find((c) => c.id === Number(cat.dataset.cat)), shown);
      }
      line.remove(); ghost.remove(); li.classList.remove('is-dragged'); document.body.classList.remove('is-dragging');
      d = null; state.dragging = false;
      if (!ids) return;
      const catId = Number(cat.dataset.cat), famId = Number(sec || 0);
      const same = catId === item.category_id && (sec === undefined || famId === (item.family_id || 0)) && ids.join() === state.trip.categories.find((c) => c.id === catId).items.map((i) => i.id).join();
      if (!same) moveItem(item, catId, sec === undefined ? 0 : famId, ids);
    }
    view.addEventListener('pointerdown', (e) => {
      const grip = e.target.closest('[data-grip]');
      if (!grip || d || (e.pointerType === 'mouse' && e.button)) return;
      const li = grip.closest('.item'), { item } = findItem(idOf(li));
      if (!item) return;
      e.preventDefault();
      closeSwipe();
      const r = li.getBoundingClientRect(), ghost = li.cloneNode(true), line = document.createElement('li');
      ghost.removeAttribute('data-item');
      ghost.classList.add('item--ghost');
      ghost.style.width = `${r.width}px`;
      line.className = 'drop-line'; line.setAttribute('aria-hidden', 'true');
      document.body.append(ghost);
      li.classList.add('is-dragged'); document.body.classList.add('is-dragging');
      state.dragging = true;
      d = { li, item, ghost, line, id: e.pointerId, x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, target: null };
      ghost.style.transform = `translate(${r.left}px, ${r.top}px)`;
      d.raf = requestAnimationFrame(step);
    });
    window.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.x = e.clientX; d.y = e.clientY;
      d.ghost.style.transform = `translate(${d.x - d.ox}px, ${d.y - d.oy}px)`;
      place(d.x, d.y);
    });
    window.addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); });
    window.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
    window.addEventListener('keydown', (e) => { if (d && e.key === 'Escape') { e.stopPropagation(); end(false); } }, true);
    // Keyboard: arrow keys on the handle move the entry within its section.
    view.addEventListener('keydown', async (e) => {
      const li = e.target.closest?.('[data-grip]')?.closest('.item');
      if (!li || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const { item, cat } = findItem(idOf(li));
      const other = e.key === 'ArrowUp' ? li.previousElementSibling : li.nextElementSibling;
      if (!other?.dataset.item) return;
      if (tickRank(findItem(idOf(other)).item) !== tickRank(item)) return; // ticked entries stay above the open ones
      const shown = listOf(li.parentElement).map(idOf).filter((x) => x !== item.id);
      shown.splice(shown.indexOf(idOf(other)) + (e.key === 'ArrowDown' ? 1 : 0), 0, item.id);
      await moveItem(item, cat.id, item.family_id || 0, placedIds(item, cat, shown));
      $(`[data-item="${item.id}"] [data-grip]`)?.focus();
    });
  }

  // ---------------------------------------------------------------- swipe in the packing list (touch)
  // Right: pack / unpack. Left: reveals − / + / delete.
  const TRAY_W = 156, PACK_AT = 84;
  let swipeOpen = null, swipeJust = 0;
  function closeSwipe(except = null) {
    if (!swipeOpen || swipeOpen === except) return;
    swipeOpen.style.setProperty('--sx', '0px');
    swipeOpen.classList.remove('is-tray');
    $('.swipe-tray', swipeOpen)?.setAttribute('inert', '');
    swipeOpen = null;
  }
  (() => {
    let s = null;
    bindMealDrag();
    bindShopDrag();
    bindTimetable();
    bindDocDrop();
    bindItemDrag();
    view.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      const li = e.target.closest('.item[data-item]');
      if (!li || e.target.closest('.swipe-tray, [data-grip]')) return;
      s = { li, x0: e.clientX, y0: e.clientY, base: li.classList.contains('is-tray') ? -TRAY_W : 0, dx: 0, mode: null, id: e.pointerId };
    });
    view.addEventListener('pointermove', (e) => {
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
      if (!s.mode) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s = null; return; }
        if (Math.abs(dx) < 10) return;
        s.mode = 'swipe';
        s.li.classList.add('is-swiping');
        try { s.li.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      let x = s.base + dx;
      if (x > 0) x = Math.min(x, 140) * (x > PACK_AT ? 0.85 : 1);
      else x = Math.max(x, -TRAY_W - 40);
      s.dx = x;
      s.li.style.setProperty('--sx', `${x}px`);
      s.li.classList.toggle('is-left', x < 0);
      const armed = x >= PACK_AT;
      if (armed !== s.li.classList.contains('is-armed') && navigator.vibrate) navigator.vibrate(8);
      s.li.classList.toggle('is-armed', armed);
      $('.swipe-bg__pack b', s.li).textContent = findItem(Number(s.li.dataset.item)).item?.packed ? 'Nicht gepackt' : 'Gepackt';
    });
    const end = (e) => {
      if (!s || e.pointerId !== s.id) return;
      const { li, mode, dx } = s;
      s = null;
      li.classList.remove('is-swiping', 'is-armed', 'is-left');
      if (!mode) return;
      swipeJust = Date.now();
      const id = Number(li.dataset.item);
      if (dx >= PACK_AT) {
        li.style.setProperty('--sx', '0px'); li.classList.remove('is-tray'); if (swipeOpen === li) swipeOpen = null;
        togglePacked(id);
      } else if (dx <= -TRAY_W / 2) {
        closeSwipe(li);
        li.style.setProperty('--sx', `-${TRAY_W}px`); li.classList.add('is-tray'); $('.swipe-tray', li).removeAttribute('inert'); swipeOpen = li;
      } else {
        li.style.setProperty('--sx', '0px'); li.classList.remove('is-tray'); $('.swipe-tray', li)?.setAttribute('inert', '');
        if (swipeOpen === li) swipeOpen = null;
      }
    };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    // A swipe must not also count as a tap on the item.
    view.addEventListener('click', (e) => {
      if (Date.now() - swipeJust < 350 && e.target.closest('.item') && !e.target.closest('.swipe-tray')) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    document.addEventListener('pointerdown', (e) => {
      if (!swipeOpen || swipeOpen.contains(e.target)) return;
      closeSwipe();
      if (e.target.closest('.item')) swipeJust = Date.now(); // first tap only closes the open tray
    }, true);
  })();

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
          <span>${item.packed ? (isDone(item) ? 'Ist im Koffer' : 'Bei euch im Koffer') : 'Noch nicht gepackt'}<small>${item.packed ? 'Zum Zurücksetzen antippen' : 'Antippen, sobald es eingepackt ist'}</small></span>
        </button>
        ${item.packed_by ? `<p class="scope">${icon('users', 'icon icon--sm')}<span><strong>${ticksOf(item).n} von ${ticksOf(item).total} Familien</strong> – erledigt, sobald alle abgehakt haben. ${esc(ticksOf(item).text)}</span></p>` : ''}
        <div class="qty-mode">
          <div class="drawer__row">
            <div class="field" style="margin:0"><label for="d-qty">${item.per_day ? 'Menge pro Tag' : 'Menge'}</label><input id="d-qty" type="text" maxlength="30" value="${esc(item.quantity || '')}" placeholder="${item.per_day ? '1' : 'z. B. 3'}" inputmode="decimal"></div>
            <div class="field" style="margin:0"><label for="d-cat">Kategorie</label>
              <select id="d-cat">${state.trip.categories.map((c) => `<option value="${c.id}" ${c.id === cat.id ? 'selected' : ''}>${esc(c.name)}${isCommon(c) ? ' (gemeinsam)' : ''}</option>`).join('')}</select>
            </div>
          </div>
          ${hasSections(cat) ? `<div class="field" style="margin:0"><label for="d-fam">Abschnitt</label>
            <select id="d-fam">${sectionsOf().map((s) => `<option value="${s.id}" ${s.id === (item.family_id || 0) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}
          <label class="switch"><input type="checkbox" id="d-perday" ${item.per_day ? 'checked' : ''}><i></i>Pro Tag rechnen</label>
          <label class="switch"><input type="checkbox" id="d-extra" ${item.extra ? 'checked' : ''}><i></i>+1 zur Sicherheit</label>
          <label class="switch"><input type="checkbox" id="d-tobuy" ${item.to_buy ? 'checked' : ''}><i></i>Muss noch gekauft werden</label>
          <label class="switch"><input type="checkbox" id="d-forgot" ${item.forgotten ? 'checked' : ''}><i></i>Hat im Urlaub gefehlt</label>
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
      const moved = old.family_id !== item.family_id;
      Object.assign(old, item);
      if (moved) renderTrip({ animate: false }); else refreshItem(old);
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
    if (t.id === 'd-tobuy') saveItem({ to_buy: t.checked }).then((i) => { if (i) { renderDrawer(); refreshTabs(); } });
    if (t.id === 'd-forgot') saveItem({ forgotten: t.checked }).then((i) => { if (i) { renderDrawer(); if (t.checked) toast('Gemerkt – beim nächsten Urlaub erinnert dich die App daran.', { type: 'ok' }); } });
    if (t.id === 'd-fam') saveItem({ family_id: Number(t.value) || null });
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
  // Änderungsprotokoll – beim Klick auf die Versionsnummer. Neueste Version oben.
  // Bei jedem Release hier einen Eintrag ergänzen (kleine Korrekturen dürfen knapp zusammengefasst werden).
  const CHANGELOG = [
    { v: '2.12.2', items: ['Eure Urlaubstage: Die Karten beginnen beim Öffnen beim aktuellen Tag'] },
    { v: '2.12.1', items: ['Tagesplan: Springt beim Öffnen direkt zum aktuellen Tag, in der Tages- und Wochenansicht'] },
    { v: '2.12.0', items: ['Budget: „Kassenzettel als PDF“ zeigt den aktuellen Stand der Abrechnung im Stil eines Kassenbons'] },
    { v: '2.11.0', items: [
      'Zeitplan am Handy: Einträge sind gegen versehentliches Verschieben gesperrt – erst „Bearbeiten“ antippen, dann ziehen',
      'Dauer ändern am Handy: Die Ränder eines Eintrags reagieren erst nach kurzem Halten',
    ] },
    { v: '2.10.0', items: [
      'Einkaufen ist in Untertabs aufgeteilt: Vor der Reise, Am Urlaubsort, Angebote, Läden und Archiv',
      'Angebote-Merkliste gemeinsam für alle mitreisenden Familien – auch die bisher gemerkten Angebote',
    ] },
    { v: '2.9.0', items: [
      'Angebote-Merkliste: Angebote mit Laden, Preis und Gültigkeit merken und bei Bedarf in eine der Einkaufslisten übernehmen',
      'Auswahl-Chips in Dialogen: Die Ansicht verrutscht nicht mehr seitlich',
    ] },
    { v: '2.8.0', items: [
      'Haushaltskasse: „Genau erstattet“ hält fest, wie viel wirklich aus der Kasse ging, wenn auf- oder abgerundet wurde',
      'Kosten teilen: Bei „Bezahlt“ lässt sich der genau gezahlte Betrag eintragen – die Differenz gilt als gerundet oder bleibt offen',
    ] },
    { v: '2.7.0', items: [
      'WLAN der Unterkunft: einmal eintragen, dann per QR-Code verbinden – aus jedem Bereich mit einem Tipp erreichbar',
      'iPhone, iPad und Mac: „WLAN hinzufügen“ richtet das Netz ein, auch schon vor der Abreise',
    ] },
    { v: '2.6.2', items: ['Menüleiste: „Einkaufen“ und „Unterlagen“ zeigen keine Zähler mehr'] },
    { v: '2.6.1', items: ['Packliste: Beim Abhaken bleibt die Ansicht bei den offenen Einträgen und springt nicht mehr nach oben'] },
    { v: '2.6.0', items: ['Einkaufen: Einträge per Ziehen auf „Gekauft am“ oder „Bestellt für“ ablegen, im Archiv umdatieren oder zurück auf die Liste holen'] },
    { v: '2.5.0', items: [
      'Einkaufen: Abgehaktes aus beiden Listen wandert in ein Archiv, sortiert nach „Gekauft am“',
      'Neu im Archiv: „Bestellt für“ mit Datum, z. B. für Lieferungen oder vorbestellte Brötchen',
    ] },
    { v: '2.4.1', items: ['Abgehakte Einträge rücken jetzt auch in den Packlisten und unter „Gemeinsam“ nach oben'] },
    { v: '2.4.0', items: [
      'Abgehakte Aufgaben rücken nach oben, die offenen stehen gesammelt darunter',
      'Tagesplan: Der Schalter „Nur bestimmte Personen“ zeigt nur Einträge, an denen die Auswahl teilnimmt. Er ersetzt die Übersicht „Wer hat wann frei?“',
      'Eigene Kategorien im Tagesplan lassen sich bearbeiten und haben eine Farbe – aus der Palette oder selbst gemischt',
      'Kalender-Abo: zeigt, welche Familie später kommt oder früher fährt',
    ] },
    { v: '2.3.0', items: [
      'Aufgeräumte Leiste am Handy: „Packen“ (Packliste und Gemeinsam) und „Erledigen“ (Einkaufen und Aufgaben) klappen per Tipp auf',
      'Die Knöpfe oben in der Urlaubskarte verdecken keinen Text mehr',
    ] },
    { v: '2.2.0', items: [
      'Gemeinsame Packliste in einem eigenen Bereich „Gemeinsam“',
      'Gemeinsame Einträge „für alle“ sind erst erledigt, wenn jede Familie abgehakt hat',
      'Packlisten auf- und zuklappen, die App merkt sich den Zustand',
    ] },
    { v: '2.0.0', items: [
      'Sicherheitsprüfung und Fehlerbehebungen',
      'Urlaubskarte einklappbar, Bereichsname beim Wechsel',
      'Impressum, Datenschutz und Betreiber-Hinweis',
      'Hilfeseite mit bebilderter Anleitung',
      'Dieses Änderungsprotokoll',
    ] },
    { v: '1.18.0', items: ['PDF-Viewer; Korrektur beim Ablegen von Dokumenten'] },
    { v: '1.17.0', items: ['Budget und neue Arten bei Buchungen & Tickets'] },
    { v: '1.16.0', items: ['Urlaube kopieren und als Vorlage speichern'] },
    { v: '1.15.0', items: ['Buchungen für alle mitreisenden Familien'] },
    { v: '1.14.0', items: ['Eigener Reisezeitraum je Familie'] },
    { v: '1.13.0 – 1.13.1', items: ['Teilnehmer pro Termin, auch aus allen Familien'] },
    { v: '1.12.0', items: ['Läden und Angebote in der Einkaufsliste'] },
    { v: '1.11.0', items: ['Zeitplan für Tag und Woche mit Drag & Drop'] },
    { v: '1.10.0', items: ['Mehrere Dokumente, Drag & Drop, Warengruppen, Kindermenü'] },
    { v: '1.9.0', items: ['Abschnitte je Familie in gemeinsamen Kategorien'] },
    { v: '1.8.0', items: ['Gemeinsame Packkategorien und Besorgungsliste'] },
    { v: '1.7.0', items: ['Gemeinsamer Urlaub mit mehreren Familien'] },
    { v: '1.6.0 – 1.6.3', items: ['Urlaubstage-Zentrale, Jahreszeit-Vorschläge, Wischen; diverse Handy-Fixes'] },
    { v: '1.5.0', items: ['Familien mit eigenen Urlaubsverwaltungen'] },
    { v: '1.4.0', items: ['PIN-Anmeldung, dauerhafte Anmeldung, geschützte Notfallmappe, Looks & Mobilansicht'] },
    { v: 'Erste Versionen', items: ['Packliste, Tagesplan, Einkauf, Aufgaben, PDF-Export, Anreise und Notfallmappe'] },
  ];

  function showChangelog() {
    const body = `<div class="changelog">${CHANGELOG.map((c, i) => `
      <section class="cl">
        <h3 class="cl__v">Version ${esc(c.v)}${i === 0 ? '<span class="cl__now">aktuell</span>' : ''}</h3>
        <ul class="cl__list">${c.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </section>`).join('')}</div>`;
    openDialog({ title: 'Was ist neu?', lead: 'Kurzüberblick der Änderungen je Version.', body, submitLabel: '' });
  }

  function openDialog({ title, lead = '', body, submitLabel = 'Speichern', danger = null, extraFoot = '', onSubmit, onOpen, returnTo = null }) {
    dialog._returnTo = returnTo;
    dialogForm.innerHTML = `
      <div class="dialog__head"><div style="flex:1"><h2>${esc(title)}</h2>${lead ? `<p>${esc(lead)}</p>` : ''}</div>
        <button class="icon-btn" type="button" data-action="dialog-close" aria-label="Schließen">${icon('x')}</button></div>
      <div class="dialog__body"><div class="alert alert--error" id="dialog-error" role="alert" hidden>${icon('circle-alert')}<p></p></div>${body}</div>
      <div class="dialog__foot">
        ${danger ? `<button class="btn btn--danger" type="button" data-action="dialog-danger">${icon('trash-2', 'icon icon--sm')}<span>${esc(danger.label)}</span></button>` : ''}
        ${extraFoot}
        <button class="btn btn--ghost" type="button" data-action="dialog-close">${submitLabel ? 'Abbrechen' : 'Schließen'}</button>
        ${submitLabel ? `<button class="btn btn--primary" type="submit" value="ok"><span class="btn__label">${esc(submitLabel)}</span></button>` : ''}
      </div>`;
    dialogSubmit = onSubmit;
    dialog._danger = danger;
    dialog._scope?.abort(); // drops the listeners of the previous dialog, the form element is reused
    dialog._scope = new AbortController();
    lockScroll();
    if (!dialog.open) dialog.showModal();
    onOpen?.(dialogForm);
    const first = $('input:not([type=hidden]):not([type=radio]), textarea, select', dialogForm);
    // Touch devices: only pop up the keyboard for empty (new) entries – details/edits open calmly.
    const touch = !matchMedia('(hover: hover)').matches;
    if (first && (!touch || (first.matches('input[type=text], input:not([type]), textarea') && !first.value))) first.focus();
    else { const h = $('.dialog__head h2', dialogForm); h.tabIndex = -1; h.focus({ preventScroll: true }); }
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
  dialog.addEventListener('close', () => {
    dialogSubmit = null;
    unlockScroll();
    // Back to where the dialog was opened from (the element may have been re-rendered in the meantime).
    const sel = dialog._returnTo;
    dialog._returnTo = null;
    if (sel) setTimeout(() => {
      const el = $(sel);
      if (!el || dialog.open) return;
      el.classList.add('is-refocused');
      el.addEventListener('blur', () => el.classList.remove('is-refocused'), { once: true });
      el.focus({ preventScroll: true, focusVisible: false });
      el.scrollIntoView({ block: 'nearest' });
    }, 30);
  });

  // ---------------------------------------------------------------- on-screen keyboard (phones)
  // Sheets sit above the keyboard: --kb = covered height at the bottom, --vvh = visible height.
  let lockY = null;
  function lockScroll() {
    if (lockY !== null || !matchMedia('(max-width: 860px)').matches) return;
    lockY = window.scrollY;
    document.body.style.top = `-${lockY}px`;
    document.body.classList.add('is-scroll-locked');
  }
  function unlockScroll() {
    if (lockY === null || dialog.open || PdfViewer.isOpen) return; // the PDF viewer can lie on top of a dialog
    document.body.classList.remove('is-scroll-locked');
    document.body.style.top = '';
    window.scrollTo(0, lockY);
    lockY = null;
  }
  function openPdf(url, title, locked = false) {
    lockScroll();
    PdfViewer.open({ url, title, locked, onClose: unlockScroll });
  }
  // Links to PDFs open in the viewer (Ctrl/Cmd/Shift + click still gives a tab of its own).
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-pdf]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openPdf(a.href, a.dataset.pdf, 'pdfLocked' in a.dataset);
  });
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const sync = () => {
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty('--kb', kb > 40 ? `${kb}px` : '0px');
      document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    };
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    sync();
  }
  // Keep the field being typed in visible inside the sheet.
  document.addEventListener('focusin', (e) => {
    if (!e.target.matches?.('input, textarea, select') || !e.target.closest('.dialog, .drawer')) return;
    if (!matchMedia('(max-width: 860px)').matches) return;
    setTimeout(() => e.target.scrollIntoView({ block: 'center' }), 320);
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog && !dialog._keepOpen) dialog.close(); });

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
    if (/(meer|strand|küste|kueste|insel|beach|sylt|rügen|ruegen|usedom|föhr|amrum|norderney|borkum|mallorca|kreta|rhodos|adria|riviera|algarve|côte|bucht|hafen|ostsee|nordsee)/i.test(dest || '')) return 'ocean';
    if (/(see\b|see$)/i.test(dest || '')) return 'sea';
    if (/(ski|alpen|berg|tirol|zillertal|arlberg|schnee|piste|hütte|huette)/i.test(dest || '')) return 'winter';
    const m = start ? Number(start.slice(5, 7)) : null;
    if (m && [12, 1, 2, 3].includes(m)) return 'winter';
    if (m && [6, 7, 8].includes(m)) return 'sun';
    return null;
  }

  /** Own dates of a family within the common ones: arriving later and/or leaving earlier. */
  function periodFields(t, limit = true) {
    const f = fam(t), on = f !== t, lim = limit ? `min="${esc(t.start_date)}" max="${esc(t.end_date)}"` : '';
    return `<div class="field"><label class="switch"><input type="checkbox" id="t-own" name="own_period" value="1" ${on ? 'checked' : ''}><i></i>Wir kommen später oder fahren früher</label>
        <p class="field__hint" style="margin-top:6px">Gemeinsamer Zeitraum: ${esc(dateRange(t))}. Packmengen, Countdown und Aufgaben richten sich dann nach euren Tagen. Die anderen Familien sehen, wann ihr da seid.</p></div>
      <div class="grid-2" data-own-period ${on ? '' : 'hidden'}>
        <div class="field"><label for="t-own-start">Eure Abreise</label><input id="t-own-start" name="own_start" type="date" ${lim} value="${esc(f.start_date)}"></div>
        <div class="field"><label for="t-own-end">Eure Rückreise</label><input id="t-own-end" name="own_end" type="date" ${lim} value="${esc(f.end_date)}"></div>
      </div>`;
  }
  const bindPeriod = (form) => $('#t-own', form)?.addEventListener('change', (e) => { $('[data-own-period]', form).hidden = !e.target.checked; });
  /** Form data; without the switch the common dates apply. */
  function withPeriod(fd) {
    const { own_period: on, ...data } = Object.fromEntries(fd);
    if ('own_start' in data && !on) data.own_start = data.own_end = '';
    if (data.own_start && data.own_end && data.own_end < data.own_start) throw new Error('Eure Rückreise liegt vor eurer Abreise.');
    return data;
  }

  /** Families taking part only edit their own journey; everything else belongs to the organizing family. */
  function journeyDialog(trip, focusId = null) {
    openDialog({
      title: 'Euer Zeitraum und eure Anreise',
      lead: `Name, gemeinsamen Zeitraum und Unterkunft pflegt „${organizerName(trip)}“. Startadresse und Uhrzeiten eurer Anreise sehen die anderen Familien nicht.`,
      extraFoot: `<button class="btn btn--ghost" type="button" data-action="trip-reset">${icon('list-checks', 'icon icon--sm')}<span>Häkchen zurücksetzen</span></button>`,
      body: `
        ${trip.start_date && trip.end_date ? periodFields(trip) : ''}
        <div class="field"><label for="t-home">Startadresse</label><input id="t-home" name="home_address" maxlength="255" value="${esc(trip.home_address || '')}" placeholder="Straße Nr., PLZ Ort" autocomplete="street-address">
          <p class="field__hint">Für die Fahrzeit werden Start- und Zieladresse an Dienste von OpenStreetMap gesendet.</p></div>
        <div class="grid-2">
          <div class="field"><label for="t-dep">Abfahrtszeit</label><input id="t-dep" name="departure_time" type="time" value="${esc(trip.departure_time || '')}"></div>
          <div class="field"><label for="t-arrive">Wunsch-Ankunft</label><input id="t-arrive" name="arrive_by" type="time" value="${esc(trip.arrive_by || '')}"></div>
        </div>`,
      onOpen: (form) => { bindPeriod(form); if (focusId) setTimeout(() => $('#' + focusId, form)?.focus(), 30); },
      onSubmit: async (fd) => {
        const res = await api('trip.update', { id: trip.id, ...withPeriod(fd) });
        state.trip = res.trip; state.trips = res.trips;
        renderTrip({ animate: false });
        toast('Gespeichert', { type: 'ok' });
        calcRoute();
      },
    });
  }

  // ---------------------------------------------------------------- travelling with other families
  function shareDialog() {
    const t = state.trip;
    const row = (f) => `<li data-share-family="${f.id}">${avatar(f.name)}
      <span class="meta"><strong>${esc(f.name)}${f.id === state.family.id ? ' (ihr)' : ''}</strong><small>${f.organizer ? 'hat den Urlaub angelegt' : 'fährt mit'}${t.start_date && t.end_date ? ` · ${esc(dateRange(fam({ ...f, start_date: t.start_date, end_date: t.end_date })))}` : ''}</small></span>
      ${f.id === state.family.id && t.start_date && t.end_date ? '<button class="btn btn--ghost btn--sm" type="button" data-action="trip-edit" data-focus="t-own">Zeitraum ändern</button>' : ''}
      ${t.organizer && !f.organizer ? `<button class="icon-btn icon-btn--danger" type="button" data-action="share-remove" title="Vom Urlaub abmelden" aria-label="${esc(f.name)} vom Urlaub abmelden">${icon('trash-2')}</button>` : ''}</li>`;
    openDialog({
      title: 'Mit anderen Familien reisen',
      submitLabel: null,
      extraFoot: t.organizer ? '' : `<button class="btn btn--danger" type="button" data-action="share-leave">${icon('log-out', 'icon icon--sm')}<span>Aussteigen</span></button>`,
      body: `
        <div class="share-split">
          <div><h3>${icon('users', 'icon icon--sm')}Gemeinsam</h3><p>Budget, Buchungen, Tickets und Gästekarten, Essensplan, Einkauf am Urlaubsort, Unternehmungen, Reisedaten, Notizen sowie Packkategorien und Aufgaben, die ihr für alle freigebt</p></div>
          <div><h3>${icon('lock', 'icon icon--sm')}Jede Familie für sich</h3><p>Packliste, Aufgaben, Ausweise und Krankenkasse, Anreise und bei Bedarf ein eigener Zeitraum</p></div>
        </div>
        <h3 class="divider-title">Dabei</h3>
        <ul class="user-list">${t.families.map(row).join('')}</ul>
        ${t.organizer ? `
        <h3 class="divider-title">Familie einladen</h3>
        <p class="field__hint">Schick den Link an die andere Familie. Er gilt 30 Tage und für bis zu 10 Familien. Eine Familie, die die App noch nicht nutzt, braucht vorher ein eigenes Familienkonto${state.me.is_admin ? ' – den Code dafür erzeugst du im Betreiber-Bereich' : ' – den Code dafür gibt es beim Betreiber der App'}.</p>
        <button class="btn btn--primary" type="button" data-action="share-invite">${icon('ticket', 'icon icon--sm')}<span>Einladungslink erzeugen</span></button>
        <ul class="user-list" id="share-invites"></ul>` : ''}`,
    });
    if (t.organizer) api('share.invites', { trip_id: t.id }).then((r) => renderShareInvites(r.invites)).catch((err) => dialogError(err.message));
  }
  function renderShareInvites(invites) {
    const el = $('#share-invites');
    if (el) el.innerHTML = invites.map((i) => `<li data-code="${esc(i.code)}"><span class="ic">${icon('ticket')}</span>
      <span class="meta"><strong class="num">${esc(prettyCode(i.code))}</strong><small>${i.uses}/${i.max_uses} genutzt · gültig bis ${esc(fmtDateTime(i.expires_at))}</small></span>
      <button class="icon-btn" type="button" data-action="share-copy" title="Einladungslink kopieren" aria-label="Einladungslink kopieren">${icon('copy')}</button>
      <button class="icon-btn icon-btn--danger" type="button" data-action="share-inv-del" title="Einladung löschen" aria-label="Einladung löschen">${icon('trash-2')}</button></li>`).join('');
  }
  async function shareAction(action, el) {
    const t = state.trip;
    const code = el.closest('[data-code]')?.dataset.code;
    try {
      switch (action) {
        case 'share-invite': {
          const res = await api('share.invite', { trip_id: t.id });
          renderShareInvites(res.invites);
          copyText(joinUrl(res.code), 'Einladungslink');
          break;
        }
        case 'share-copy': copyText(joinUrl(code), 'Einladungslink'); break;
        case 'share-inv-del': renderShareInvites((await api('share.invite_delete', { trip_id: t.id, code })).invites); break;
        case 'share-remove': {
          const f = t.families.find((x) => x.id === Number(el.closest('[data-share-family]').dataset.shareFamily));
          if (!window.confirm(`„${f.name}“ vom Urlaub abmelden? Die Familie behält ihre Packliste, Aufgaben und Unterlagen in einem eigenen Urlaub. Ihre Einträge im Budget bleiben hier. Offene Einladungen werden ungültig.`)) return;
          const res = await api('share.remove', { trip_id: t.id, family_id: f.id });
          state.trip = res.trip; state.trips = res.trips;
          renderTrip({ animate: false });
          shareDialog();
          toast(`„${f.name}“ ist nicht mehr dabei`);
          break;
        }
        case 'share-leave': {
          if (!window.confirm(`Bei „${t.name}“ aussteigen? Eure Packliste, Aufgaben und Unterlagen bleiben als eigener Urlaub erhalten. Budget, Essensplan, gemeinsame Listen und Unternehmungen bleiben bei den anderen Familien.`)) return;
          const res = await api('share.leave', { trip_id: t.id });
          dialog.close();
          state.trips = res.trips; state.trip = null;
          history.replaceState(null, '', `#/trip/${res.trip_id}`);
          route();
          toast('Ihr seid ausgestiegen – das hier ist jetzt euer eigener Urlaub');
          break;
        }
      }
    } catch (err) { dialogError(err.message); }
  }
  /** Opened from an invitation link: the current family joins the shared trip. */
  async function joinTripDialog(code) {
    let info;
    try { info = await api('share.check', { code }); } catch (err) { return fail(err); }
    const t = info.trip;
    if (info.joined) { location.hash = `#/trip/${t.id}`; return toast(`„${state.family.name}“ ist bei „${t.name}“ schon dabei`); }
    const lastHome = state.trips.find((x) => x.home_address)?.home_address || '';
    openDialog({
      title: `Mitfahren: ${t.name}`,
      lead: [t.destination, dateRange(t), `mit ${info.families.map((f) => f.name).join(', ')}`].filter(Boolean).join(' · '),
      submitLabel: 'Mitfahren',
      body: `
        <p class="dialog-text">Du meldest <strong>„${esc(state.family.name)}“</strong> an. Essen, Einkauf am Urlaubsort und Unternehmungen plant ihr zusammen, Buchungen und Tickets zu diesem Urlaub sehen alle. Eure Packliste, Aufgaben, Ausweise und Anreise sieht nur eure Familie.</p>
        ${state.families.length > 1 ? '<p class="field__hint">Falsche Familie? Brich ab, wechsle oben in der Seitenleiste die Familie und öffne den Link noch einmal.</p>' : ''}
        ${state.trips.length ? `<div class="field"><label for="j-copy">Packliste und Aufgaben übernehmen von</label>
          <select id="j-copy" name="copy_from"><option value="">Leer starten</option>${state.trips.map((x) => `<option value="${x.id}">${esc(x.name)} (${x.total} Sachen)</option>`).join('')}</select></div>` : ''}
        ${t.start_date && t.end_date ? periodFields(t) : ''}
        <div class="field"><label for="j-home">Eure Startadresse <span class="field__hint" style="font-weight:400">(optional)</span></label><input id="j-home" name="home_address" maxlength="255" value="${esc(lastHome)}" placeholder="Straße Nr., PLZ Ort" autocomplete="street-address">
          <p class="field__hint">Für die Fahrzeit. Die Adresse wird dafür an Dienste von OpenStreetMap gesendet, die anderen Familien sehen sie nicht.</p></div>`,
      onOpen: bindPeriod,
      onSubmit: async (fd) => {
        const res = await api('share.join', { code, ...withPeriod(fd) });
        state.trips = res.trips; state.trip = res.trip; state.tab = 'pack'; state.passOpen = true;
        history.pushState(null, '', `#/trip/${res.trip.id}`);
        renderTrip();
        toast(`Ihr seid bei „${res.trip.name}“ dabei`, { type: 'ok' });
        calcRoute();
      },
    });
  }

  // ---------------------------------------------------------------- reusing a trip
  function reuseDialog() {
    openDialog({
      title: 'Urlaub wiederverwenden',
      lead: `„${state.trip.name}“ selbst bleibt unverändert.`,
      submitLabel: null,
      body: `<div class="picks">
        <button class="pick" type="button" data-action="reuse-copy">${icon('calendar-days')}<span><strong>Auf neue Zeiten kopieren</strong><small>Legt gleich einen neuen Urlaub mit anderen Daten an</small></span></button>
        <button class="pick" type="button" data-action="reuse-template">${icon('bookmark-plus')}<span><strong>Als Vorlage speichern</strong><small>Für später – auswählbar bei „Neuer Urlaub“</small></span></button>
      </div>`,
    });
  }
  function tripTemplateDialog() {
    const t = state.trip;
    openDialog({
      title: 'Urlaub als Vorlage speichern',
      lead: 'Merkt sich Reisedaten ohne Datum, Packliste und Aufgaben, so wie sie jetzt sind. Unterlagen und Häkchen gehören nicht dazu.',
      submitLabel: 'Vorlage speichern',
      body: `
        <div class="field"><label for="tt-name">Name der Vorlage</label><input id="tt-name" name="name" maxlength="150" value="${esc(t.name)}" required></div>
        ${isShared(t) ? `<div class="field"><span class="label">Beteiligte Familien</span><div class="radio-list">
          <label><input type="radio" name="with_families" value="1" checked><span>Mit ${esc(otherFamilies(t))}<small>Beim Anlegen könnt ihr einzelne Familien noch abwählen</small></span></label>
          <label><input type="radio" name="with_families" value=""><span>Nur eure Familie<small>Gemeinsame Listen und Pläne werden zu euren eigenen, was nur andere betrifft, entfällt</small></span></label>
        </div></div>` : ''}
        ${planCheck}`,
      onSubmit: async (fd) => {
        const data = { trip_id: t.id, ...Object.fromEntries(fd) };
        let res = await api('trip_template.save', data);
        if (res.exists) {
          if (!window.confirm(`Es gibt schon eine Vorlage „${res.name}“. Überschreiben?`)) return true;
          res = await api('trip_template.save', { ...data, overwrite: true });
        }
        toast(`Vorlage „${res.name}“ gespeichert – auswählbar bei „Neuer Urlaub“`, { type: 'ok' });
      },
    });
  }
  const planCheck = `<label class="check-row"><input type="checkbox" name="with_plan" value="1" checked><span class="check-row__box">${icon('check', 'icon icon--xs')}</span>
    <span>Tagesplan übernehmen (Essen, Unternehmungen und Einkaufsliste am Urlaubsort)</span></label>`;
  /** New trip, optionally prefilled from "trip:<id>" or "template:<id>"; keep = what was already entered. */
  async function newTripDialog(from = '', keep = {}) {
    const [type, id] = from.split(':');
    try {
      const [{ trip_templates: templates }, data] = await Promise.all([api('trip_template.list'), from ? api('trip.source', { [`from_${type}`]: Number(id) }) : null]);
      tripDialog(null, null, { from, templates, keep, ...data });
    } catch (err) { fail(err); }
  }

  function tripDialog(trip = null, focusId = null, src = null) {
    if (trip && !trip.organizer) return journeyDialog(trip, focusId);
    const lastHome = state.trips.find((x) => x.home_address)?.home_address || '';
    const t = trip || { name: '', destination: '', start_date: '', end_date: '', notes: '', theme: 'ocean', home_address: lastHome, house_address: '', departure_time: '', checkin_time: '', arrive_by: '', key_pickup: '', key_pickup_note: '', ...src?.fields, ...src?.keep };
    const option = (value, label) => `<option value="${value}" ${value === src.from ? 'selected' : ''}>${esc(label)}</option>`;
    const sources = !src ? '' : (src.templates.length ? `<optgroup label="Vorlagen">${src.templates.map((x) => option(`template:${x.id}`, x.name)).join('')}</optgroup>` : '')
      + (state.trips.length ? `<optgroup label="Bisherige Urlaube">${state.trips.map((x) => option(`trip:${x.id}`, [x.name, x.start_date && dateRange(x)].filter(Boolean).join(' · '))).join('')}</optgroup>` : '');
    let themeTouched = !!trip || !!src?.from, endTouched = !!t.end_date;
    openDialog({
      title: trip ? 'Urlaub bearbeiten' : src?.from.startsWith('trip:') ? 'Urlaub kopieren' : 'Neuer Urlaub',
      lead: trip ? '' : 'Name und Zeitraum reichen für den Anfang – alles andere geht auch später.',
      submitLabel: trip ? 'Speichern' : 'Urlaub anlegen',
      danger: trip ? { label: 'Löschen' } : null,
      extraFoot: trip ? `<button class="btn btn--ghost" type="button" data-action="trip-reset">${icon('list-checks', 'icon icon--sm')}<span>Häkchen zurücksetzen</span></button>` : '',
      body: `
        ${sources ? `<div class="field"><label for="t-from">Übernehmen aus</label>
          <select id="t-from"><option value="">Leer starten</option>${sources}</select>
          ${src.from ? '<p class="field__hint">Packliste und Aufgaben kommen mit, alle Häkchen starten leer. Unterlagen bleiben beim alten Urlaub.</p>' : ''}</div>` : ''}
        ${src?.families?.length ? `<div class="field"><span class="label">Wer fährt wieder mit?</span>
          ${src.families.map((f) => `<label class="check-row check-row--tight"><input type="checkbox" name="family_ids" value="${f.id}" checked><span class="check-row__box">${icon('check', 'icon icon--xs')}</span><span>${esc(f.name)}</span></label>`).join('')}
          <p class="field__hint">Angehakte Familien sind sofort dabei und sehen den neuen Urlaub. Ohne Häkchen fahrt ihr alleine, gemeinsame Listen gehören dann nur euch.</p></div>` : ''}
        ${src?.has_plan ? planCheck : ''}
        <div class="field"><label for="t-name">Name</label><input id="t-name" name="name" required maxlength="150" value="${esc(t.name)}" placeholder="z. B. Sommer an der Ostsee"></div>
        <div class="field"><label for="t-dest">Reiseziel</label><input id="t-dest" name="destination" maxlength="150" value="${esc(t.destination || '')}" placeholder="z. B. Usedom"></div>
        <div class="grid-2">
          <div class="field"><label for="t-start">Abreise</label><input id="t-start" name="start_date" type="date" value="${esc(t.start_date || '')}"></div>
          <div class="field"><label for="t-end">Rückreise</label><input id="t-end" name="end_date" type="date" value="${esc(t.end_date || '')}"></div>
        </div>
        ${src?.from && src.days ? `<p class="field__hint" style="margin:-8px 0 16px">Bisher ${plural(src.days, 'Tag', 'Tage')} – die Rückreise wird passend vorgeschlagen. Ist der neue Urlaub kürzer, entfällt das Essen der übrigen Tage und Unternehmungen wandern in die Ideen-Sammlung.</p>` : ''}
        ${trip && trip.start_date && trip.end_date && (isShared(trip) || fam(trip) !== trip) ? periodFields(trip, false) : ''}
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
        <div class="field"><label for="t-arrive">Wunsch-Ankunft <span class="field__hint" style="font-weight:400">(optional)</span></label><input id="t-arrive" name="arrive_by" type="time" value="${esc(t.arrive_by || '')}">
          <p class="field__hint">Daraus (oder aus dem Check-in) rechnet die App rückwärts, wann ihr losfahren solltet – inkl. Pausen und Reserve.</p></div>
        <div class="field"><label for="t-key">Schlüssel abholen bei</label><input id="t-key" name="key_pickup" maxlength="255" value="${esc(t.key_pickup || '')}" placeholder="z. B. Vermietungsbüro, Hauptstraße 12, 17424 Heringsdorf" autocomplete="off"></div>
        <div class="field"><label for="t-keynote">Hinweis zur Schlüsselübergabe</label><input id="t-keynote" name="key_pickup_note" maxlength="255" value="${esc(t.key_pickup_note || '')}" placeholder="z. B. Mo–Sa 9–18 Uhr, Schlüsselbox Code im Postfach"></div>
        <h3 class="form-section">${icon('pencil')}Weiteres</h3>
        <div class="field"><label for="t-notes">Notizen</label><textarea id="t-notes" name="notes" maxlength="5000" placeholder="Parkplatz, WLAN, Wichtiges …">${esc(t.notes || '')}</textarea></div>`,
      onOpen: (form) => {
        bindPeriod(form);
        form.addEventListener('change', (e) => {
          if (e.target.id === 't-from') {
            // Entered dates stay, and so does the name unless it came from the previous choice.
            const [name, start, end] = ['#t-name', '#t-start', '#t-end'].map((s) => $(s, form).value);
            return newTripDialog(e.target.value, { ...(name && name !== src.fields?.name ? { name } : {}), start_date: start, end_date: end });
          }
          if (e.target.id === 't-end') endTouched = true;
          if (e.target.id === 't-start' && src?.from && src.days && !endTouched && e.target.value) {
            const end = parseD(e.target.value); end.setDate(end.getDate() + src.days - 1);
            $('#t-end', form).value = isoD(end);
          }
          if (e.target.name === 'theme') themeTouched = true;
          if (!themeTouched && (e.target.id === 't-dest' || e.target.id === 't-start')) {
            const w = suggestWorld($('#t-dest', form).value, $('#t-start', form).value);
            const r = w && $(`input[name=theme][value="${w}"]`, form);
            if (r) r.checked = true;
          }
        }, { signal: dialog._scope.signal });
        if (focusId) setTimeout(() => { const f = $('#' + focusId, form); f?.scrollIntoView({ block: 'center' }); f?.focus(); }, 30);
      },
      onSubmit: async (fd) => {
        const data = withPeriod(fd);
        if (!data.name.trim()) throw new Error('Bitte gib dem Urlaub einen Namen.');
        if (data.start_date && data.end_date && data.end_date < data.start_date) throw new Error('Die Rückreise liegt vor der Abreise.');
        if (trip) {
          const res = await api('trip.update', { id: trip.id, ...data });
          state.trip = res.trip; state.trips = res.trips;
          renderTrip({ animate: false });
          toast('Urlaub gespeichert', { type: 'ok' });
        } else {
          const [type, id] = (src?.from || '').split(':');
          const res = await api('trip.create', { ...data, family_ids: fd.getAll('family_ids').map(Number), ...(type ? { [`from_${type}`]: Number(id) } : {}) });
          state.trips = res.trips; state.trip = res.trip; state.tab = 'pack'; state.passOpen = true;
          history.pushState(null, '', `#/trip/${res.trip.id}`);
          renderTrip();
          toast(`„${res.trip.name}“ angelegt`, { type: 'ok' });
        }
        calcRoute();
      },
    });
    dialog._dangerHandler = async () => {
      const ok = await confirmDialog({ title: `„${trip.name}“ löschen?`, lead: isShared(trip)
        ? `Eure Packliste, Aufgaben und Reiseunterlagen dieses Urlaubs werden endgültig gelöscht. ${otherFamilies(trip)} behalten den gemeinsamen Urlaub mit Essensplan, Einkauf und Unternehmungen.`
        : 'Alle Kategorien, Einträge, Details und die Reiseunterlagen dieses Urlaubs werden endgültig gelöscht.', confirmLabel: 'Urlaub löschen' });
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

  // Calendar subscription: a stable, secret .ics URL that Google/Apple poll periodically.
  async function calendarDialog() {
    const t = state.trip;
    let token = t.cal_token;
    if (!token) {
      try { const r = await api('cal.link', { trip_id: t.id }); state.trip = t.id === state.trip?.id ? r.trip : state.trip; token = r.trip.cal_token; }
      catch (err) { return fail(err); }
    }
    const urlFor = (tok) => new URL(`cal.php?trip=${t.id}&token=${tok}`, location.href).href;
    const noDates = !t.start_date;
    openDialog({
      title: 'Kalender abonnieren',
      lead: `Essen und Unternehmungen aus dem Tagesplan landen in deinem Kalender und aktualisieren sich automatisch.${isShared(t) ? ' Kommt eine Familie später oder fährt sie früher, steht das am jeweiligen Tag.' : ''}`,
      submitLabel: '',
      returnTo: '[data-action="cal-sub"]',
      body: `
        ${noDates ? `<div class="alert alert--info">${icon('circle-alert')}<p>Trage zuerst Abreise- und Rückreisedatum ein – sonst ist der Kalender leer, weil die Tage kein echtes Datum haben.</p></div>` : ''}
        <div class="field"><span class="label">Abo-Adresse</span>
          <div class="cal-url"><input type="text" id="cal-url" readonly value="${esc(urlFor(token))}">
            <button class="btn btn--sm" type="button" data-cal-copy>${icon('copy', 'icon icon--sm')}<span>Kopieren</span></button></div>
        </div>
        <a class="btn btn--primary cal-open" id="cal-open" href="${esc(urlFor(token).replace(/^https?:/, 'webcal:'))}">${icon('external-link', 'icon icon--sm')}<span>Im Kalender öffnen (iPhone/Mac)</span></a>
        <div class="cal-how">
          <p><strong>Apple (iPhone, iPad, Mac):</strong> Auf „Im Kalender öffnen“ tippen und „Abonnieren“ bestätigen.</p>
          <p><strong>Google Kalender:</strong> Am Rechner unter „Weitere Kalender“ → „Per URL“ die Abo-Adresse einfügen.</p>
        </div>
        <p class="cal-note">${icon('circle-alert', 'icon icon--xs')}<span>Jeder mit diesem Link kann euren Reiseplan sehen${isShared(t) ? ', auch welche Familie wann an- oder abreist' : ''}. Bei Bedarf <button class="link-btn" type="button" data-cal-reset>Link zurücksetzen</button> <span class="cal-confirm" hidden>– sicher? Der alte Link wird ungültig. <button class="link-btn" type="button" data-cal-yes>Ja, zurücksetzen</button> · <button class="link-btn" type="button" data-cal-no>Abbrechen</button></span></span></p>`,
      onOpen: (d) => {
        const sig = dialog._scope.signal;
        const input = $('#cal-url', d), open = $('#cal-open', d);
        $('[data-cal-copy]', d).addEventListener('click', async () => {
          const btn = $('[data-cal-copy] span', d);
          try { await navigator.clipboard.writeText(input.value); const o = btn.textContent; btn.textContent = 'Kopiert ✓'; setTimeout(() => { btn.textContent = o; }, 2000); }
          catch { input.select(); window.prompt('Abo-Adresse zum Kopieren:', input.value); }
        }, { signal: sig });
        const confirm = $('.cal-confirm', d);
        $('[data-cal-reset]', d).addEventListener('click', (e) => { e.target.hidden = true; confirm.hidden = false; }, { signal: sig });
        $('[data-cal-no]', d).addEventListener('click', () => { confirm.hidden = true; $('[data-cal-reset]', d).hidden = false; }, { signal: sig });
        $('[data-cal-yes]', d).addEventListener('click', async () => {
          try {
            const r = await api('cal.reset', { trip_id: t.id });
            if (t.id === state.trip?.id) state.trip = r.trip;
            const nu = urlFor(r.trip.cal_token);
            input.value = nu; open.href = nu.replace(/^https?:/, 'webcal:');
            confirm.innerHTML = '– neuer Link aktiv ✓';
          } catch (err) { dialogError(err.message); }
        }, { signal: sig });
      },
    });
  }

  // ---------------------------------------------------------------- Wi-Fi of the accommodation
  /** Text of a Wi-Fi QR code as phone cameras understand it. */
  function wifiQrText(t) {
    const part = (s) => s.replace(/[\\;,:"]/g, '\\$&');
    return `WIFI:T:${t.wifi_password ? 'WPA' : 'nopass'};S:${part(t.wifi_ssid)};${t.wifi_password ? `P:${part(t.wifi_password)};` : ''}${t.wifi_hidden ? 'H:true;' : ''};`;
  }
  /** QR code as SVG, always dark on white and with the quiet zone scanners need. */
  function qrSvg(text, label) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(), quiet = 4;
    let path = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n + 2 * quiet} ${n + 2 * quiet}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  }
  /** Only Apple devices can add a network from a web page (configuration profile). iPads pretend to be a Mac. */
  const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const isMac = !isAppleMobile && /Macintosh/.test(navigator.userAgent);

  function wifiDialog() {
    const t = state.trip;
    if (!t.wifi_ssid) return wifiEditDialog();
    const row = (label, value, what) => `<div class="field"><span class="label">${label}</span>
        <div class="cal-url"><input type="text" readonly value="${esc(value)}" aria-label="${label}">
          <button class="btn btn--sm" type="button" data-wifi-copy="${what}">${icon('copy', 'icon icon--sm')}<span>Kopieren</span></button></div></div>`;
    const steps = isMac
      ? 'Öffne danach die geladene Datei und bestätige das Profil in den Systemeinstellungen.'
      : 'Öffne danach innerhalb von 8 Minuten die <strong>Einstellungen</strong>, tippe oben auf <strong>„Profil geladen“</strong> und dann auf <strong>„Installieren“</strong>.';
    openDialog({
      title: 'WLAN der Unterkunft',
      submitLabel: '',
      extraFoot: `<button class="btn btn--ghost" type="button" data-wifi-edit>${icon('pencil', 'icon icon--sm')}<span>Ändern</span></button>`,
      body: `
        ${isAppleMobile || isMac ? `<button class="btn btn--primary cal-open" type="button" data-wifi-add>${icon('wifi', 'icon icon--sm')}<span>WLAN hinzufügen</span></button>
        <div class="cal-how wifi-how"><p>${steps} Das Gerät verbindet sich dann von selbst, sobald ihr dort seid – das geht also auch schon vor der Abreise.</p>
          <p>Der Hinweis „Nicht signiert“ ist normal. Löschst du das Profil, ist auch das WLAN wieder weg.</p>
          <p data-wifi-fallback hidden>Es passiert nichts? <button class="link-btn" type="button" data-wifi-link>Link kopieren</button> und in Safari öffnen (10 Minuten gültig).</p></div>` : ''}
        <figure class="wifi-qr">${qrSvg(wifiQrText(t), `QR-Code für das WLAN ${t.wifi_ssid}`)}
          <figcaption>Mit der Kamera eines anderen Handys scannen und „Verbinden“ antippen.</figcaption></figure>
        ${row('Netzwerk', t.wifi_ssid, 'ssid')}
        ${t.wifi_password ? row('Passwort', t.wifi_password, 'password') : '<p class="field__hint">Offenes WLAN ohne Passwort.</p>'}`,
      onOpen: (d) => {
        let link = null;
        const getLink = async () => new URL((await api('wifi.link', { trip_id: t.id })).url, location.href).href;
        d.addEventListener('click', async (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          if (b.dataset.wifiCopy) return copyText(b.dataset.wifiCopy === 'ssid' ? t.wifi_ssid : t.wifi_password, b.dataset.wifiCopy === 'ssid' ? 'Netzwerkname' : 'Passwort');
          if ('wifiEdit' in b.dataset) return wifiEditDialog();
          if ('wifiLink' in b.dataset) return copyText(link, 'Link');
          if ('wifiAdd' in b.dataset) {
            try {
              link = await getLink();
              $('[data-wifi-fallback]', d).hidden = false;
              location.href = link;
            } catch (err) { dialogError(err.message); }
          }
        }, { signal: dialog._scope.signal });
      },
    });
  }

  function wifiEditDialog() {
    const t = state.trip;
    openDialog({
      title: t.wifi_ssid ? 'WLAN ändern' : 'WLAN der Unterkunft',
      lead: `Einmal eintragen, dann verbinden sich alle per QR-Code.${isShared(t) ? ' Alle mitreisenden Familien sehen Name und Passwort.' : ''}`,
      danger: t.wifi_ssid ? { label: 'Löschen' } : null,
      body: `
        <div class="field"><label for="w-ssid">Netzwerkname (SSID)</label><input id="w-ssid" name="ssid" type="text" required maxlength="32" value="${esc(t.wifi_ssid || '')}" placeholder="Genau wie auf dem Router oder Aushang" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></div>
        <div class="field"><label for="w-pass">Passwort</label><input id="w-pass" name="password" type="text" maxlength="64" value="${esc(t.wifi_password || '')}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false">
          <p class="field__hint">Groß- und Kleinschreibung beachten. Leer lassen, wenn das WLAN kein Passwort hat.</p></div>
        <label class="check-row"><input type="checkbox" name="hidden" value="1" ${t.wifi_hidden ? 'checked' : ''}><span class="check-row__box">${icon('check', 'icon icon--xs')}</span>
          <span>Verstecktes Netzwerk (taucht nicht in der WLAN-Liste auf)</span></label>`,
      onSubmit: async (fd) => {
        if (!fd.get('ssid').trim()) throw new Error('Bitte gib den Netzwerknamen ein.');
        const res = await api('wifi.save', { trip_id: t.id, ssid: fd.get('ssid'), password: fd.get('password'), hidden: !!fd.get('hidden') });
        wifiChanged(res.trip);
        wifiDialog();
        return true;
      },
    });
    dialog._dangerHandler = async () => {
      try {
        wifiChanged((await api('wifi.delete', { trip_id: t.id })).trip);
        dialog.close();
        toast('WLAN gelöscht');
      } catch (err) { dialogError(err.message); }
    };
  }
  function wifiChanged(trip) {
    if (state.trip?.id !== trip.id) return;
    state.trip = trip;
    $('#travel').innerHTML = travelHtml(trip);
    renderPassbar();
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
            <label><input type="radio" name="filter" value="open"><span>Nur noch offene<small>Was noch fehlt – ideal als Restliste</small></span></label>
            <label><input type="radio" name="filter" value="shopping"><span>Einkaufslisten<small>Vor der Reise besorgen und am Urlaubsort einkaufen</small></span></label>
          </div>
        </div>
        <label class="check-row"><input type="checkbox" name="todos" value="1" ${(t.todos || []).length ? 'checked' : ''}><span class="check-row__box">${icon('check', 'icon icon--xs')}</span>
          <span>Aufgaben vor der Abreise und Rückreise-Check anhängen</span></label>
        <label class="check-row"><input type="checkbox" name="plan" value="1" ${(t.plan?.meals.length || t.plan?.activities.length) ? 'checked' : ''}><span class="check-row__box">${icon('check', 'icon icon--xs')}</span>
          <span>Tagesplan anhängen (Essen und Unternehmungen je Tag)</span></label>
        <label class="check-row"><input type="checkbox" name="docs" value="1" checked><span class="check-row__box">${icon('check', 'icon icon--xs')}</span>
          <span>Übersicht der Reiseunterlagen anhängen (Titel, Person, Gültigkeit – ohne die Dateien selbst)</span></label>`,
      onSubmit: async (fd) => {
        const f = fd.get('filter');
        const q = new URLSearchParams({ trip: t.id, filter: f === 'shopping' ? 'all' : f });
        if (f === 'shopping') { q.set('mode', 'shopping'); if (shopGroup() !== 'day') q.set('group', shopGroup()); }
        if (fd.get('docs')) q.set('docs', '1');
        if (fd.get('todos')) q.set('todos', '1');
        if (fd.get('plan')) q.set('plan', '1');
        dialog.close();
        openPdf(`pdf.php?${q}`, `${f === 'shopping' ? 'Einkaufslisten' : 'Packliste'} – ${t.name}`);
        return true;
      },
    });
  }

  const TITLE_SUGGEST = { booking: 'Buchungsbestätigung', passport: 'Reisepass', id: 'Personalausweis', insurance: 'Auslandskrankenversicherung', health: 'Impfpass', ticket: 'Fährticket', license: 'Führerschein', other: '', guestcard: 'Gästekarte', email: '', portal: 'Gästeportal', info: '' };
  async function docDialog(doc = null, { tripId = state.trip?.id ?? null, kind = 'booking' } = {}) {
    const d = doc || { kind, title: '', person: '', valid_until: '', notes: '', trip_id: tripId };
    const persons = new Set();
    for (const c of state.trip?.categories || []) if (c.kind === 'person') persons.add(c.name);
    const tripChoices = state.trips;
    const scopeTrip = d.trip_id ?? tripId;
    const kinds = Object.entries(state.docKinds).filter(([k]) => state.vault.unlocked || state.docOpen.includes(k));
    const whoSees = (k, scope) => (!state.docOpen.includes(k) ? 'Nur eure Familie sieht das Dokument, geschützt mit dem Passwort der Notfallmappe.'
      : scope === 'trip' ? 'Ohne Passwort sichtbar, auch für alle Familien, die bei diesem Urlaub mitfahren.' : 'Ohne Passwort sichtbar, aber nur für eure Familie. Für alle Mitreisenden unten einen Urlaub wählen.');
    openDialog({
      title: doc ? 'Dokument bearbeiten' : 'Dokument ablegen',
      lead: doc ? '' : 'Nur nach Anmeldung abrufbar.',
      submitLabel: doc ? 'Speichern' : 'Ablegen',
      danger: doc ? { label: 'Löschen' } : null,
      body: `
        <div class="field"><span class="label">Art</span>
          <div class="chip-radio" role="radiogroup">${kinds.map(([k, l]) => `<label><input type="radio" name="kind" value="${k}" ${k === d.kind ? 'checked' : ''}><span>${icon(DOC_ICON[k] || 'paperclip')}${esc(l)}</span></label>`).join('')}</div>
          <p class="field__hint" data-who-sees style="margin-top:8px">${whoSees(d.kind, d.trip_id === null ? 'global' : 'trip')}</p>
          ${state.vault.unlocked ? '' : '<p class="field__hint">Für Ausweise, Krankenkasse und Versicherungen zuerst die Notfallmappe mit dem Passwort öffnen.</p>'}
        </div>
        <div class="field"><label for="doc-title">Titel</label><input id="doc-title" name="title" maxlength="150" required value="${esc(d.title)}" placeholder="${esc(TITLE_SUGGEST[d.kind] || 'z. B. Buchungsbestätigung')}"></div>
        <div class="field"><label for="doc-url">Link <span data-url-optional ${d.kind === 'portal' ? 'hidden' : ''}>(optional)</span></label><input id="doc-url" name="url" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="500" value="${esc(d.url || '')}" placeholder="z. B. https://gast.beispiel.de/…"></div>
        <div class="grid-2" data-no-portal ${d.kind === 'portal' ? 'hidden' : ''}>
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
        <div class="field" ${doc?.has_file ? '' : `data-no-portal ${d.kind === 'portal' ? 'hidden' : ''}`}><span class="label">Datei</span>
          ${doc?.has_file ? `<div class="file-current">${icon('paperclip', 'icon icon--sm')}<span>${esc(doc.file_name || 'Datei')}</span><a class="btn btn--sm btn--ghost" href="files.php?id=${doc.id}"${pdfAttrs(doc)} target="_blank" rel="noopener">Öffnen</a>
            <label class="btn btn--sm btn--ghost"><input type="checkbox" name="remove_file" value="1" style="accent-color:var(--danger)"> Entfernen</label></div>` : ''}
          <label class="drop" id="drop">${icon('upload')}<strong id="drop-label">${doc?.has_file ? 'Andere Datei wählen' : doc ? 'Datei wählen oder hierher ziehen' : 'Datei(en) wählen oder hierher ziehen'}</strong><small>PDF, JPG, PNG, WEBP, HEIC · max. 15 MB · auf dem Handy auch direkt per Kamera</small>
            <input type="file" name="file" ${doc ? '' : 'multiple'} accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"></label>
        </div>
        <div class="field"><label for="doc-notes">Notiz</label><textarea id="doc-notes" name="notes" maxlength="5000" placeholder="z. B. Buchungsnummer, Notfall-Hotline der Versicherung …">${esc(d.notes || '')}</textarea></div>`,
      onOpen: (form) => {
        const drop = $('#drop', form), inp = $('input[type=file]', drop);
        const show = () => { if (inp.files.length > 1) return docBatchDialog([...inp.files], { tripId }); const f = inp.files[0]; $('#drop-label', form).textContent = f ? `${f.name} (${(f.size / 1048576).toFixed(1).replace('.', ',')} MB)` : 'Datei wählen oder hierher ziehen'; };
        inp.addEventListener('change', show);
        ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
        ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('is-over')));
        drop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) { if (doc && e.dataTransfer.files.length > 1) return toast('Für ein bestehendes Dokument geht nur eine Datei.', { type: 'error' }); inp.files = e.dataTransfer.files; show(); } });
        form.addEventListener('change', (e) => {
          if (e.target.name === 'kind') { const ti = $('#doc-title', form); ti.placeholder = TITLE_SUGGEST[e.target.value] || 'z. B. Anreise-Infos';
            const portal = e.target.value === 'portal';
            $$('[data-no-portal]', form).forEach((el) => { el.hidden = portal; });
            $('[data-url-optional]', form).hidden = portal; }
          if (e.target.name === 'trip_id') $('input[name=scope][value=trip]', form).checked = true;
          const now = new FormData(form);
          $('[data-who-sees]', form).textContent = whoSees(now.get('kind'), now.get('scope'));
        }, { signal: dialog._scope.signal });
      },
      onSubmit: async (fd) => {
        if (!String(fd.get('title') || '').trim()) {
          const ph = $('#doc-title').placeholder;
          if (ph && !ph.startsWith('z. B.')) fd.set('title', ph); else throw new Error('Bitte gib einen Titel an.');
        }
        const f = fd.get('file');
        if (f && f.size > 15 * 1048576) throw new Error('Die Datei ist größer als 15 MB.');
        if (f && !f.size) fd.delete('file');
        if (fd.get('kind') === 'portal' && !String(fd.get('url')).trim()) throw new Error('Bitte gib den Link zum Gästeportal ein.');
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

  // ---------------------------------------------------------------- several documents at once
  const DOC_MAX = 15 * 1048576;
  const DOC_EXT = /\.(pdf|jpe?g|png|webp|heic|heif)$/i;
  /** Title, kind and person as far as the file name tells. */
  function guessDoc(file, persons) {
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[_\s-]+/g, ' ').trim();
    const n = base.toLowerCase();
    const kind = [
      ['guestcard', /gästekarte|gaestekarte|kurkarte|guest ?card/], ['passport', /reisepass|passport|(^| )pass( |$)/], ['id', /ausweis|\bperso\b|\bid ?card\b/], ['health', /impf|gesundheit|krankenkasse|krankenversicherungskarte|allergie|attest/],
      ['insurance', /versicher|insurance|police|\badac\b|\behic\b/], ['license', /führerschein|fuehrerschein|driving/],
      ['ticket', /ticket|bordkarte|boarding|fahrkarte|fähre/], ['booking', /buchung|booking|reservier|bestätigung|bestaetigung|confirmation|mietvertrag/], ['email', /(^| )(e ?)?mail( |$)/],
    ].find(([, re]) => re.test(n.normalize('NFC')))?.[0] || 'other';
    const camera = !/\p{L}{3}/u.test(n.replace(/\b(img|image|dsc|dscn|pxl|scan|scanned|foto|photo|bild|whatsapp|screenshot|dokument|document|at|am|um)\b/g, ''));
    return { title: camera ? '' : base.slice(0, 150), kind, person: persons.find((p) => ` ${n} `.includes(` ${p.toLowerCase()} `)) || '' };
  }
  /** Overview of dropped or chosen files: set the details, then store all of them. Nothing is uploaded before that. */
  function docBatchDialog(files, { tripId = null } = {}) {
    const persons = [...new Set([...(state.trip?.categories || []).filter((c) => c.kind === 'person').map((c) => c.name),
      ...docsCache.map((d) => d.person), ...(state.trip?.documents || []).map((d) => d.person)].filter(Boolean))];
    const rows = [];
    const urls = [];
    let seq = 0;
    let askPw = false; // storing failed because the emergency folder is locked
    const scopeOptions = (sel) => `<option value="" ${sel ? '' : 'selected'}>Notfallmappe – immer dabei</option>${state.trips.map((t) => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>Nur: ${esc(t.name)}</option>`).join('')}`;
    const rowHtml = (r) => `<li class="batch__row${r.error ? ' is-error' : ''}" data-row="${r.id}">
      <a class="batch__thumb" href="${r.url}"${r.pdf ? ` data-pdf="${esc(r.file.name)}"` : ''} target="_blank" rel="noopener" title="Datei ansehen">${r.image ? `<img src="${r.url}" alt="">` : icon('file-text')}</a>
      <div class="batch__file"><strong>${esc(r.file.name)}</strong><small>${r.file.size < 104858 ? `${Math.ceil(r.file.size / 1024)} KB` : `${(r.file.size / 1048576).toFixed(1).replace('.', ',')} MB`}</small></div>
      <button class="icon-btn icon-btn--danger" type="button" data-batch-remove aria-label="${esc(r.file.name)} nicht ablegen" title="Nicht ablegen">${icon('x')}</button>
      ${r.bad ? '' : `<div class="batch__fields">
        <label class="batch__title"><span>Titel</span><input data-f="title" maxlength="150" value="${esc(r.title)}" placeholder="${esc(TITLE_SUGGEST[r.kind] || 'z. B. Buchungsbestätigung')}" autocomplete="off"></label>
        <label><span>Art</span><select data-f="kind">${[['Ohne Passwort, für alle Mitreisenden', true], ['Nur eure Familie, mit Passwort', false]].map(([label, open]) => `<optgroup label="${label}">${Object.entries(state.docKinds).filter(([k]) => k !== 'portal' && state.docOpen.includes(k) === open).map(([k, l]) => `<option value="${k}" ${k === r.kind ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label><span>Für wen</span><input data-f="person" maxlength="100" list="batch-persons" value="${esc(r.person)}" placeholder="optional" autocomplete="off"></label>
        <label><span>Gültig bis</span><input data-f="valid_until" type="date" value="${esc(r.valid_until)}"></label>
        <label><span>Ablage</span><select data-f="trip">${scopeOptions(r.trip)}</select></label>
      </div>`}
      <p class="batch__state" role="status">${esc(r.error || '')}</p></li>`;
    const good = () => rows.filter((r) => !r.bad);
    const sync = () => {
      const n = good().length;
      const btn = $('button[type=submit]', dialogForm);
      btn.disabled = !n;
      $('.btn__label', btn).textContent = n === 1 ? '1 Dokument ablegen' : `${n} Dokumente ablegen`;
      $('[data-batch-all]', dialogForm).hidden = n < 2;
      // The password is only needed while a protected kind is chosen – switching back must not leave it behind.
      const pw = $('[data-batch-unlock]', dialogForm);
      const need = askPw && !state.vault.unlocked && good().some((r) => !state.docOpen.includes(r.kind));
      if (!need && !pw.hidden) { $('input', pw).value = ''; dialogError(''); }
      pw.hidden = !need;
      dialog._keepOpen = n > 0; // a stray click beside the dialog must not throw the entries away
    };
    const add = (list) => {
      for (const file of list) {
        if (rows.some((r) => r.file.name === file.name && r.file.size === file.size && r.file.lastModified === file.lastModified)) continue;
        const okType = DOC_EXT.test(file.name) || /^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/.test(file.type);
        const bad = !okType ? 'Geht nicht: Erlaubt sind PDF, JPG, PNG, WEBP und HEIC.' : file.size > DOC_MAX ? 'Geht nicht: Die Datei ist größer als 15 MB.' : !file.size ? 'Geht nicht: Die Datei ist leer.' : '';
        const url = URL.createObjectURL(file);
        urls.push(url);
        const r = { id: ++seq, file, url, image: /^image\/(jpeg|png|webp)$/.test(file.type), pdf: !bad && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)), bad: !!bad, error: bad, valid_until: '', trip: tripId, ...guessDoc(file, persons) };
        rows.push(r);
        $('[data-batch-list]', dialogForm).insertAdjacentHTML('beforeend', rowHtml(r));
      }
      sync();
    };
    const mark = (r, text, cls = '') => {
      const el = $(`[data-row="${r.id}"]`, dialogForm);
      if (!el) return;
      el.classList.toggle('is-error', cls === 'error');
      el.classList.toggle('is-busy', cls === 'busy');
      $('.batch__state', el).textContent = text;
    };
    openDialog({
      title: 'Dokumente ablegen',
      lead: 'Angaben prüfen und ergänzen – hochgeladen wird erst beim Ablegen.',
      submitLabel: 'Ablegen',
      body: `
        <datalist id="batch-persons">${persons.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
        <label class="batch__all" data-batch-all hidden><span>Ablage für alle</span><select data-all-trip><option value="keep" selected>einzeln festlegen</option>${scopeOptions(-1).replace(' selected', '')}</select></label>
        <ul class="batch" data-batch-list></ul>
        <label class="drop drop--more">${icon('plus')}<strong>Weitere Dateien wählen oder hierher ziehen</strong><small>PDF, JPG, PNG, WEBP, HEIC · max. 15 MB je Datei</small>
          <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"></label>
        <div class="field" data-batch-unlock hidden style="margin-top:14px"><label for="batch-pw">Für Ausweise, Karten und Sonstiges: Passwort der Notfallmappe</label>
          <input id="batch-pw" type="password" autocomplete="current-password"></div>`,
      onOpen: (form) => {
        const opt = { signal: dialog._scope.signal };
        form.addEventListener('input', (e) => {
          const r = rows.find((x) => x.id === Number(e.target.closest('[data-row]')?.dataset.row));
          if (!r || !e.target.dataset.f) return;
          r[e.target.dataset.f] = e.target.dataset.f === 'trip' ? Number(e.target.value) || null : e.target.value;
          if (e.target.dataset.f === 'kind') {
            $('[data-f=title]', e.target.closest('[data-row]')).placeholder = TITLE_SUGGEST[r.kind] || 'z. B. Buchungsbestätigung';
            mark(r, '');
            sync();
          }
          if (e.target.dataset.f === 'trip') $('[data-all-trip]', form).value = 'keep';
        }, opt);
        form.addEventListener('change', (e) => {
          if (e.target.type === 'file') { add([...e.target.files]); e.target.value = ''; }
          if (e.target.matches('[data-all-trip]') && e.target.value !== 'keep') {
            for (const r of good()) { r.trip = Number(e.target.value) || null; $(`[data-row="${r.id}"] [data-f=trip]`, form).value = e.target.value; }
          }
        }, opt);
        form.addEventListener('click', (e) => {
          const el = e.target.closest('[data-batch-remove]')?.closest('[data-row]');
          if (!el) return;
          rows.splice(rows.findIndex((r) => r.id === Number(el.dataset.row)), 1);
          el.remove();
          sync();
        }, opt);
        dialog.classList.add('dialog--wide');
        dialog._addFiles = add;
        dialog.addEventListener('close', () => {
          dialog.classList.remove('dialog--wide');
          dialog._addFiles = null; dialog._keepOpen = false;
          urls.forEach((u) => URL.revokeObjectURL(u));
        }, { once: true });
        add(files);
      },
      onSubmit: async () => {
        const pw = $('[data-batch-unlock]', dialogForm);
        if (!pw.hidden) {
          await afterVaultChange((await api('vault.unlock', { password: $('input', pw).value })).vault);
          askPw = false;
          sync();
        }
        let stored = 0, failed = 0, locked = false;
        dialogForm.classList.add('is-sending');
        try {
          for (const r of good()) {
            if (!dialog.open) break; // cancelled: what is stored stays, the rest is not sent
            mark(r, 'Wird abgelegt …', 'busy');
            const fd = new FormData();
            fd.set('title', r.title.trim() || TITLE_SUGGEST[r.kind] || r.file.name.replace(/\.[^.]+$/, '').slice(0, 150));
            fd.set('kind', r.kind); fd.set('person', r.person); fd.set('valid_until', r.valid_until);
            fd.set('scope', r.trip ? 'trip' : 'global'); if (r.trip) fd.set('trip_id', r.trip);
            fd.set('file', r.file);
            try {
              await upload(fd);
              stored++;
              rows.splice(rows.indexOf(r), 1);
              $(`[data-row="${r.id}"]`, dialogForm)?.remove();
            } catch (err) {
              failed++;
              mark(r, err.message, 'error');
              if (err.status === 423) { locked = true; break; }
            }
          }
        } finally { dialogForm.classList.remove('is-sending'); }
        if (stored) {
          toast(stored === 1 ? '1 Dokument abgelegt' : `${stored} Dokumente abgelegt`, { type: 'ok' });
          if (!locked) await refreshDocs();
        }
        if (!dialog.open) return;
        if (locked) askPw = true;
        sync();
        if (locked) { $('input', pw).focus(); throw new Error(state.vault.set ? 'Die übrigen Dokumente gehören in die gesperrte Notfallmappe. Gib unten das Passwort ein, deine Angaben sind noch da.' : 'Die übrigen Dokumente brauchen den Schutz der Notfallmappe. Lege dafür zuerst ihr Passwort fest.'); }
        if (failed) throw new Error(`${plural(failed, 'Datei konnte', 'Dateien konnten')} nicht abgelegt werden – der Grund steht jeweils dabei.`);
      },
    });
  }
  /** Files dragged from the computer onto the emergency folder or a trip's documents. */
  function bindDocDrop() {
    const onDocs = () => state.view === 'docs' || (state.view === 'trip' && state.tab === 'docs');
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const mark = (on) => document.body.classList.toggle('is-doc-drop', on);
    document.addEventListener('dragover', (e) => {
      if (!hasFiles(e) || !onDocs()) return;
      e.preventDefault();
      mark(!dialog.open && !PdfViewer.isOpen);
    });
    document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) mark(false); });
    document.addEventListener('drop', (e) => {
      mark(false);
      if (!hasFiles(e) || !onDocs() || e.defaultPrevented) return;
      e.preventDefault(); // otherwise the browser would open the file
      const files = [...e.dataTransfer.files];
      if (!files.length || PdfViewer.isOpen) return;
      if (dialog.open) return dialog._addFiles?.(files);
      docBatchDialog(files, { tripId: state.view === 'trip' ? state.trip.id : pickDefaultTrip()?.id ?? null });
    });
  }

  // ---------------------------------------------------------------- vault (password for the emergency folder)
  const timeLeft = () => state.vault.until ? Math.max(0, Math.round((state.vault.until * 1000 - Date.now()) / 60000)) : 0;
  const vaultBadge = () => `<span class="vault-badge">${icon('lock', 'icon icon--xs')}offen, sperrt sich in ${timeLeft()} Min. <button type="button" class="link-btn" data-action="vault-lock">Jetzt sperren</button> · <button type="button" class="link-btn" data-action="vault-change">Passwort ändern</button></span>`;
  function vaultHtml() {
    const v = state.vault;
    if (!v.set) return `<section class="panel vault">
      <span class="vault__icon">${icon('folder-lock')}</span>
      <h3>Notfallmappe schützen</h3>
      <p class="panel__lead">Lege ein eigenes Passwort für die Notfallmappe fest. Ausweise, Krankenkasse und Versicherungen sind dann nur nach Eingabe dieses Passworts sichtbar – zusätzlich zur Anmeldung. Das Passwort gilt für eure ganze Familie. Buchungen und Tickets brauchen es nicht.</p>
      <form class="vault__form" data-form="vault-set">
        <input name="new" type="password" minlength="6" autocomplete="new-password" placeholder="Neues Passwort (mind. 6 Zeichen)" aria-label="Neues Passwort" required>
        <input name="new2" type="password" autocomplete="new-password" placeholder="Wiederholen" aria-label="Passwort wiederholen" required>
        <button class="btn btn--primary" type="submit">${icon('lock', 'icon icon--sm')}Passwort festlegen</button>
      </form></section>`;
    return `<section class="panel vault">
      <span class="vault__icon">${icon('lock')}</span>
      <h3>Notfallmappe gesperrt</h3>
      <p class="panel__lead">Gib das Passwort der Notfallmappe ein. Sie bleibt danach ${VAULT_MIN} Minuten offen.</p>
      <form class="vault__form" data-form="vault-unlock">
        <input type="text" name="username" value="notfallmappe" autocomplete="username" hidden>
        <input name="password" type="password" autocomplete="current-password" placeholder="Passwort der Notfallmappe" aria-label="Passwort der Notfallmappe" required>
        <button class="btn btn--primary" type="submit">${icon('key-round', 'icon icon--sm')}Öffnen</button>
      </form></section>`;
  }
  const VAULT_MIN = 15;
  function rerenderDocs() {
    if (!state.vault.unlocked) PdfViewer.closeLocked();
    if (state.view === 'docs') renderDocsView();
    else if (state.view === 'trip') { if (state.tab === 'docs') renderTab(false); else refreshTabs(); }
  }
  let vaultTimer = null;
  function scheduleVaultLock() {
    clearTimeout(vaultTimer);
    if (!state.vault.unlocked || !state.vault.until) return;
    vaultTimer = setTimeout(() => { state.vault.unlocked = false; if (state.trip) state.trip.documents = (state.trip.documents || []).filter(isOpenDoc); rerenderDocs(); }, Math.max(0, state.vault.until * 1000 - Date.now()) + 500);
  }
  async function afterVaultChange(vault) {
    state.vault = vault;
    scheduleVaultLock();
    if (state.trip && state.view === 'trip') {
      try { const { trip } = await api('trip.get', { id: state.trip.id }); state.trip = trip; } catch (err) { fail(err); }
      if (vault.unlocked) state.trip.docs_locked = false;
    }
    rerenderDocs();
  }
  function vaultChangeDialog() {
    openDialog({
      title: 'Passwort der Notfallmappe ändern',
      lead: 'Gilt für alle Benutzer.',
      submitLabel: 'Ändern',
      body: `
        <input type="text" name="username" value="notfallmappe" autocomplete="username" hidden>
        <div class="field"><label for="v-cur">Aktuelles Passwort</label><input id="v-cur" name="current" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="v-new">Neues Passwort</label><input id="v-new" name="new" type="password" minlength="6" autocomplete="new-password" required><p class="field__hint">Mindestens 6 Zeichen.</p></div>
        <div class="field"><label for="v-new2">Wiederholen</label><input id="v-new2" name="new2" type="password" autocomplete="new-password" required></div>`,
      onSubmit: async (fd) => {
        if (fd.get('new') !== fd.get('new2')) throw new Error('Die neuen Passwörter stimmen nicht überein.');
        const { vault } = await api('vault.set', { current: fd.get('current'), new: fd.get('new') });
        await afterVaultChange(vault);
        toast('Passwort der Notfallmappe geändert', { type: 'ok' });
      },
    });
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
    setWorld(null);
    $('#mobile-title').textContent = 'Notfallmappe';
    document.title = 'Notfallmappe · Packliste';
    renderNav();
    let documents;
    try { ({ documents } = await api('docs.list', {})); } catch (err) { return fail(err); }
    if (state.view !== 'docs') return; // left in the meantime
    docsCache = documents;
    view.innerHTML = `
      <header class="page-head"><span class="page-head__icon">${icon('folder-lock')}</span>
        <div class="page-head__text"><h1>Notfallmappe</h1><p>Ausweise, Krankenkasse und Versicherungen – nur für eure Familie und mit Passwort geschützt. Buchungen und Tickets findet ihr beim jeweiligen Urlaub unter „Unterlagen“.</p></div>
      </header>
      ${vaultDocsHtml(documents)}`;
  }

  const THING_SUGGEST = ['Spielzeug', 'Technik', 'Lebensmittel', 'Kleidung', 'Kulturbeutel', 'Reiseapotheke', 'Dokumente', 'Strand', 'Auto', 'Haushalt'];
  const SUGGEST_ICON = { Spielzeug: 'gamepad-2', Technik: 'laptop', Lebensmittel: 'apple', Kleidung: 'shirt', Kulturbeutel: 'bath', Reiseapotheke: 'pill', Dokumente: 'tag', Strand: 'umbrella', Auto: 'car', Haushalt: 'house' };

  /** Switches to the packing list (own or common) that holds this category. */
  function showCatTab(cat) {
    const tab = isCommon(cat) ? 'common' : 'pack';
    if (state.tab === tab) return;
    history.pushState(null, '', tripHash(tab));
    route();
  }

  function categoryDialog(cat = null, kind = 'thing', common = false) {
    const c = cat || { name: '', kind, icon: kind === 'person' ? 'user' : 'package', shared: common, by_family: false, own: true };
    const canShare = isShared(state.trip) && c.own;
    const used = new Set(state.trip.categories.map((x) => x.name.toLowerCase()));
    openDialog({
      title: cat ? 'Kategorie bearbeiten' : (c.kind === 'person' ? 'Person hinzufügen' : 'Kategorie hinzufügen'),
      submitLabel: cat ? 'Speichern' : 'Hinzufügen',
      danger: cat && c.own ? { label: 'Löschen' } : null,
      body: `
        <div class="field" ${c.own ? '' : 'hidden'}><span class="label">Art</span>
          <div class="kind-pick" role="radiogroup">
            <label><input type="radio" name="kind" value="person" ${c.kind === 'person' ? 'checked' : ''}><span>${icon('user')}<span><strong>Person</strong><small>Mitreisende</small></span></span></label>
            <label><input type="radio" name="kind" value="thing" ${c.kind !== 'person' ? 'checked' : ''}><span>${icon('package')}<span><strong>Sache</strong><small>z. B. Technik, Strand</small></span></span></label>
          </div>
        </div>
        <div class="field"><label for="c-name">Name</label><input id="c-name" name="name" maxlength="100" value="${esc(c.name)}" placeholder="${c.kind === 'person' ? 'z. B. Laura' : 'z. B. Technik'}" required autocomplete="off">
          <div class="suggest" data-suggest ${c.kind === 'person' || cat ? 'hidden' : ''}>${THING_SUGGEST.filter((s) => !used.has(s.toLowerCase())).map((s) => `<button type="button" data-suggest-val="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        </div>
        <div class="field" data-icon-field ${c.kind === 'person' ? 'hidden' : ''}><span class="label">Symbol</span>
          <div class="icon-pick" role="radiogroup" aria-label="Symbol">
            ${state.icons.map((ic) => `<label title="${ic}"><input type="radio" name="icon" value="${ic}" ${ic === c.icon ? 'checked' : ''} aria-label="${ic}"><span>${icon(ic)}</span></label>`).join('')}
          </div>
        </div>
        ${canShare ? `<div class="field" data-shared-field ${c.kind === 'person' ? 'hidden' : ''}><span class="label">Für wen?</span>
          <div class="kind-pick" role="radiogroup" aria-label="Für wen?">
            <label><input type="radio" name="shared" value="0" ${c.shared ? '' : 'checked'}><span>${icon('lock')}<span><strong>Nur unsere Familie</strong><small>Andere sehen sie nicht</small></span></span></label>
            <label><input type="radio" name="shared" value="1" ${c.shared ? 'checked' : ''}><span>${icon('users')}<span><strong>Geteilt</strong><small>Alle sehen sie, jede Familie hakt ab</small></span></span></label>
          </div></div>` : ''}
        ${isShared(state.trip) ? `<div class="field" data-sections-field ${c.shared && c.kind !== 'person' ? '' : 'hidden'}><label class="switch"><input type="checkbox" name="by_family" value="1" ${c.by_family ? 'checked' : ''}><i></i>Abschnitte für jede Familie</label>
          <p class="field__hint">Neben „Für alle“ bekommt jede Familie ihren eigenen Abschnitt, z. B. für Schlafsäcke oder Fahrräder.</p></div>` : ''}
        ${cat ? '' : '<div class="field" data-tpl-field hidden><span class="label">Oder aus Vorlage übernehmen</span><div data-tpl-list></div></div>'}`,
      onOpen: (form) => {
        if (!cat) api('template.list').then(({ templates }) => {
          if (!templates.length || !$('[data-tpl-field]', form)) return;
          $('[data-tpl-list]', form).innerHTML = tplChips(templates, 'tpl-new');
          $('[data-tpl-field]', form).hidden = false;
        }).catch(() => {});
        form.addEventListener('change', (e) => {
          const now = new FormData(form);
          if (canShare) $('[data-sections-field]', form).hidden = now.get('kind') === 'person' || now.get('shared') !== '1';
          if (e.target.name === 'kind') {
            const person = e.target.value === 'person';
            $('[data-icon-field]', form).hidden = person;
            if (canShare) $('[data-shared-field]', form).hidden = person;
            if (!cat) $('[data-suggest]', form).hidden = person;
            $('#c-name', form).placeholder = person ? 'z. B. Laura' : 'z. B. Technik';
          }
        }, { signal: dialog._scope.signal });
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-suggest-val]');
          if (!b) return;
          $('#c-name', form).value = b.dataset.suggestVal;
          const ic = SUGGEST_ICON[b.dataset.suggestVal];
          const r = ic && $(`input[name=icon][value="${ic}"]`, form);
          if (r) r.checked = true;
        }, { signal: dialog._scope.signal });
      },
      onSubmit: async (fd) => {
        const data = Object.fromEntries(fd);
        if (!data.name?.trim()) throw new Error('Bitte gib einen Namen ein.');
        if (data.kind === 'person') data.icon = 'user';
        if (isShared(state.trip)) {
          if (canShare) data.shared = data.kind !== 'person' && fd.get('shared') === '1';
          data.by_family = (canShare ? data.shared : true) && !!fd.get('by_family');
        }
        if (cat) {
          const { category } = await api('category.update', { id: cat.id, ...data });
          Object.assign(cat, { name: category.name, kind: category.kind, icon: category.icon, shared: category.shared, by_family: category.by_family, items: category.items });
        } else {
          const { category } = await api('category.create', { trip_id: state.trip.id, ...data });
          state.trip.categories.push(category);
        }
        renderTrip({ animate: false });
        if (!cat) {
          const added = state.trip.categories.at(-1);
          showCatTab(added);
          const el = $(`[data-cat="${added.id}"]`);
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

  const pinAttrs = 'type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" class="pin-input"';
  function passwordDialog() {
    openDialog({
      title: 'PIN ändern',
      lead: 'Andere Geräte, auf denen du angemeldet bleibst, werden dabei abgemeldet.',
      submitLabel: 'PIN ändern',
      body: `
        <div class="field"><label for="p-cur">Aktuelle PIN</label><input id="p-cur" name="current" ${pinAttrs} autocomplete="current-password" required></div>
        <div class="field"><label for="p-new">Neue PIN</label><input id="p-new" name="new" ${pinAttrs} autocomplete="new-password" required><p class="field__hint">Genau 6 Ziffern.</p></div>
        <div class="field"><label for="p-new2">Neue PIN wiederholen</label><input id="p-new2" name="new2" ${pinAttrs} autocomplete="new-password" required></div>`,
      onSubmit: async (fd) => {
        const d = Object.fromEntries(fd);
        if (!/^\d{6}$/.test(d.new)) throw new Error('Die PIN muss aus genau 6 Ziffern bestehen.');
        if (d.new !== d.new2) throw new Error('Die neuen PINs stimmen nicht überein.');
        await api('me.pin', d);
        toast('PIN geändert', { type: 'ok' });
      },
    });
  }

  // ---------------------------------------------------------------- families
  const joinUrl = (code) => new URL(`join.php?code=${encodeURIComponent(code)}`, location.href).href;
  const prettyCode = (c) => String(c).replace(/(.{4})(?=.)/g, '$1-');
  const fmtDateTime = (s) => { const d = new Date(String(s).replace(' ', 'T')); return isNaN(d) ? s : dFmtY.format(d); };
  const ROLE_NAME = { admin: 'Admin', member: 'Mitglied' };

  function renderFamilyChip() {
    const chip = $('#fam-chip');
    if (!chip) return;
    const f = state.family;
    chip.hidden = false;
    chip.innerHTML = `<span class="ic">${icon('users')}</span>
      <span class="fam-chip__text"><small>${state.families.length > 1 ? 'Familie · wechseln' : 'Familie'}</small><strong>${esc(f ? f.name : 'Keine Familie')}</strong></span>${icon('chevron-down', 'icon icon--sm')}`;
    const role = $('#user-chip small');
    if (role) role.textContent = state.me.is_admin ? 'Betreiber' + (f ? ` · ${ROLE_NAME[f.role]}` : '') : (f ? ROLE_NAME[f.role] : 'Ohne Familie');
    $$('[data-action="trip-new"]').forEach((b) => { b.hidden = !f; });
  }

  function renderNoFamily() {
    state.trip = null;
    state.view = 'empty';
    setWorld(null);
    $('#mobile-title').textContent = 'Packliste';
    nav.innerHTML = '<p class="trip-nav__group">Keine Familie</p>';
    view.innerHTML = `
      <section class="empty">
        <div class="empty__art">${icon('users')}</div>
        <h1>Du gehörst noch keiner Familie an</h1>
        <p>Urlaube, Vorlagen und die Notfallmappe gehören immer einer Familie. Löse einen Einladungscode ein, um einer Familie beizutreten oder eine eigene anzulegen.</p>
        <div class="empty__actions">
          <a class="btn btn--accent btn--lg" href="join.php">${icon('ticket')}<span>Einladungscode einlösen</span></a>
          ${state.me.is_admin ? `<button class="btn btn--ghost btn--lg" type="button" data-action="operator">${icon('shield')}<span>Betreiber-Bereich</span></button>` : ''}
        </div>
      </section>`;
  }

  async function switchFamily(id) {
    try { await api('family.switch', { id }); } catch (err) { return fail(err); }
    location.href = location.pathname; // fresh start in the other family
  }

  async function copyText(text, what) {
    try { await navigator.clipboard.writeText(text); toast(`${what} kopiert`, { type: 'ok' }); }
    catch { window.prompt(`${what} zum Kopieren:`, text); }
  }

  async function familyDialog() {
    if (!state.family) return renderNoFamily();
    let info;
    try { info = await api('family.info'); } catch (err) { return fail(err); }
    const isAdmin = info.family.role === 'admin';
    const myId = state.me.id;
    const members = () => info.members.map((m) => `
      <li data-member="${m.id}">
        ${avatar(m.display_name)}
        <span class="meta"><strong>${esc(m.display_name)}${m.id === myId ? ' (du)' : ''}</strong><small>@${esc(m.username)} · ${ROLE_NAME[m.role]}</small></span>
        ${isAdmin ? `
          <button class="icon-btn" type="button" data-act="role" title="${m.role === 'admin' ? 'Admin-Rechte entziehen' : 'Zum Admin machen'}" aria-label="${m.role === 'admin' ? 'Admin-Rechte entziehen' : 'Zum Admin machen'}: ${esc(m.display_name)}">${icon(m.role === 'admin' ? 'shield-check' : 'shield')}</button>
          ${m.only_here && m.id !== myId ? `<button class="icon-btn" type="button" data-act="pin" title="PIN neu setzen" aria-label="PIN für ${esc(m.display_name)} neu setzen">${icon('key-round')}</button>` : ''}
          ${m.id !== myId ? `<button class="icon-btn icon-btn--danger" type="button" data-act="remove" title="Aus der Familie entfernen" aria-label="${esc(m.display_name)} aus der Familie entfernen">${icon('trash-2')}</button>` : ''}` : ''}
      </li>`).join('');
    const invites = () => info.invites.length ? info.invites.map((i) => `
      <li data-code="${esc(i.code)}">
        <span class="ic">${icon('ticket')}</span>
        <span class="meta"><strong class="num">${esc(prettyCode(i.code))}</strong><small>${i.note ? esc(i.note) + ' · ' : ''}${i.uses}/${i.max_uses} genutzt · gültig bis ${esc(fmtDateTime(i.expires_at))}</small></span>
        <button class="icon-btn" type="button" data-act="inv-copy" title="Einladungslink kopieren" aria-label="Einladungslink kopieren">${icon('copy')}</button>
        <button class="icon-btn icon-btn--danger" type="button" data-act="inv-del" title="Einladung löschen" aria-label="Einladung löschen">${icon('trash-2')}</button>
      </li>`).join('') : '<li class="muted-row">Keine offenen Einladungen.</li>';
    const switcher = state.families.length > 1 ? `
      <h3 class="divider-title">Familie wechseln</h3>
      <div class="fam-switch">${state.families.map((f) => `
        <button class="fam-switch__btn" type="button" data-fam="${f.id}" ${f.id === state.family.id ? 'aria-current="true"' : ''}>
          ${icon(f.id === state.family.id ? 'circle-check' : 'users')}<span>${esc(f.name)}<small>${ROLE_NAME[f.role]}</small></span></button>`).join('')}
      </div>` : '';
    openDialog({
      title: info.family.name,
      lead: isAdmin ? 'Du bist Admin dieser Familie. Nur Mitglieder sehen ihre Urlaube, Vorlagen und die Notfallmappe.' : 'Nur Mitglieder dieser Familie sehen ihre Urlaube, Vorlagen und die Notfallmappe.',
      submitLabel: '',
      body: `
        ${switcher}
        ${isAdmin ? `<div class="field"><label for="fam-name">Name der Familie</label>
          <div class="inline-form"><input id="fam-name" name="name" maxlength="100" value="${esc(info.family.name)}"><button class="btn btn--ghost" type="button" data-act="rename">Umbenennen</button></div></div>` : ''}
        <h3 class="divider-title">Mitglieder</h3>
        <ul class="user-list" id="fam-members">${members()}</ul>
        ${isAdmin ? `
        <h3 class="divider-title">Mitglieder einladen</h3>
        <p class="field__hint">Erzeuge einen Code und schicke ihn (oder den Link) z. B. per Messenger. Wer ihn einlöst, legt ein eigenes Konto mit PIN an – oder tritt mit seinem bestehenden Konto bei. Gültig 14 Tage, bis zu 10 Personen.</p>
        <div class="inline-form"><input class="input" id="inv-note" maxlength="100" placeholder="Notiz, z. B. Oma & Opa" autocomplete="off"><button class="btn btn--primary" type="button" data-act="invite">${icon('ticket', 'icon icon--sm')}<span>Code erzeugen</span></button></div>
        <ul class="user-list" id="fam-invites">${invites()}</ul>
        <details class="fold"><summary>Konto direkt anlegen (z. B. für Kinder)</summary>
          <div class="grid-2">
            <div class="field"><label for="m-name">Anzeigename</label><input id="m-name" maxlength="100" autocomplete="off" placeholder="z. B. Felix"></div>
            <div class="field"><label for="m-user">Benutzername</label><input id="m-user" maxlength="60" autocapitalize="off" autocomplete="off" placeholder="z. B. felix"></div>
          </div>
          <div class="field"><label for="m-pin">Start-PIN</label><input id="m-pin" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="6 Ziffern"></div>
          <button class="btn btn--ghost" type="button" data-act="create">${icon('plus', 'icon icon--sm')}<span>Konto anlegen</span></button>
        </details>` : ''}
        <h3 class="divider-title">Einladungscode einlösen</h3>
        <p class="field__hint">Für einen gemeinsamen Urlaub mit einer anderen Familie – oder um selbst Mitglied einer weiteren Familie zu werden (du wechselst dann hier oben).</p>
        <div class="inline-form"><input class="input" id="join-code" maxlength="20" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off"><button class="btn btn--ghost" type="button" data-act="join">Einlösen</button></div>
        <h3 class="divider-title">Familie verlassen${isAdmin ? ' oder löschen' : ''}</h3>
        <div class="inline-form">
          <button class="btn btn--ghost" type="button" data-act="leave">${icon('log-out', 'icon icon--sm')}<span>Familie verlassen</span></button>
          ${isAdmin ? `<button class="btn btn--danger" type="button" data-act="delete">${icon('trash-2', 'icon icon--sm')}<span>Familie löschen</span></button>` : ''}
        </div>`,
      onOpen: (form) => {
        const reload = async () => {
          info = await api('family.info');
          $('#fam-members').innerHTML = members();
          if ($('#fam-invites')) $('#fam-invites').innerHTML = invites();
        };
        form.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-act], [data-fam]');
          if (!b) return;
          if (b.dataset.fam) { if (Number(b.dataset.fam) !== state.family.id) switchFamily(Number(b.dataset.fam)); return; }
          const li = b.closest('[data-member]');
          const m = li ? info.members.find((x) => x.id === Number(li.dataset.member)) : null;
          dialogError('');
          try {
            switch (b.dataset.act) {
              case 'rename': {
                const name = $('#fam-name').value.trim();
                await api('family.rename', { name });
                state.family.name = name;
                state.families.find((f) => f.id === state.family.id).name = name;
                renderFamilyChip();
                $('.dialog__head h2', form).textContent = name;
                toast('Familie umbenannt', { type: 'ok' });
                break;
              }
              case 'role':
                await api('family.member_update', { user_id: m.id, role: m.role === 'admin' ? 'member' : 'admin' });
                await reload();
                break;
              case 'pin': {
                const pin = window.prompt(`Neue 6-stellige PIN für ${m.display_name}:\n(Entsperrt auch ein gesperrtes Konto und meldet die Geräte von ${m.display_name} ab.)`);
                if (!pin) return;
                await api('family.member_update', { user_id: m.id, pin: pin.trim() });
                toast('PIN neu gesetzt', { type: 'ok' });
                break;
              }
              case 'remove':
                if (!window.confirm(`${m.display_name} aus der Familie entfernen? Gehört das Konto keiner anderen Familie an, wird es gelöscht. Die Urlaube bleiben erhalten.`)) return;
                await api('family.member_remove', { user_id: m.id });
                await reload();
                toast(`${m.display_name} entfernt`);
                break;
              case 'invite': {
                const { code } = await api('family.invite', { note: $('#inv-note').value.trim() });
                $('#inv-note').value = '';
                await reload();
                copyText(joinUrl(code), 'Einladungslink');
                break;
              }
              case 'inv-copy': copyText(joinUrl(b.closest('[data-code]').dataset.code), 'Einladungslink'); break;
              case 'inv-del':
                await api('family.invite_delete', { code: b.closest('[data-code]').dataset.code });
                await reload();
                break;
              case 'create': {
                const d = { display_name: $('#m-name').value.trim(), username: $('#m-user').value.trim(), pin: $('#m-pin').value.trim() };
                if (!d.display_name || !d.username) throw new Error('Bitte Anzeigename und Benutzername ausfüllen.');
                await api('family.member_create', d);
                ['#m-name', '#m-user', '#m-pin'].forEach((s) => { $(s).value = ''; });
                await reload();
                toast(`${d.display_name} angelegt`, { type: 'ok' });
                break;
              }
              case 'join': {
                const code = $('#join-code').value.replace(/[^a-z0-9]/gi, '');
                if (code.length !== 12) throw new Error('Der Code hat 12 Zeichen (Bindestriche zählen nicht).');
                location.href = `join.php?code=${encodeURIComponent(code)}`;
                break;
              }
              case 'leave':
                if (!window.confirm(`„${info.family.name}“ wirklich verlassen? Du siehst ihre Urlaube danach nicht mehr.`)) return;
                await api('family.leave');
                location.href = location.pathname;
                break;
              case 'delete': {
                const c = window.prompt(`Achtung: Das löscht ALLE Urlaube, Vorlagen und Dokumente von „${info.family.name}“ endgültig – für alle Mitglieder. Gemeinsame Urlaube bleiben den anderen Familien erhalten.\n\nZur Bestätigung den Namen der Familie eingeben:`);
                if (c == null) return;
                await api('family.delete', { confirm: c.trim() });
                location.href = location.pathname;
                break;
              }
            }
          } catch (err) { dialogError(err.message); }
        }, { signal: dialog._scope.signal });
      },
    });
  }

  async function operatorDialog() {
    let d;
    try { d = await api('admin.overview'); } catch (err) { return fail(err); }
    const fams = () => d.families.map((f) => `
      <li data-fid="${f.id}"><span class="ic">${icon('users')}</span>
        <span class="meta"><strong>${esc(f.name)}</strong><small>${f.members} Mitglied${f.members === 1 ? '' : 'er'} · ${f.trips} Urlaub${f.trips === 1 ? '' : 'e'}</small></span>
        <button class="icon-btn icon-btn--danger" type="button" data-act="fam-del" title="Familie löschen" aria-label="Familie ${esc(f.name)} löschen">${icon('trash-2')}</button></li>`).join('') || '<li class="muted-row">Noch keine Familien.</li>';
    const users = () => d.users.map((u) => `
      <li data-uid="${u.id}">${avatar(u.display_name)}
        <span class="meta"><strong>${esc(u.display_name)}</strong><small>@${esc(u.username)}${u.is_admin ? ' · Betreiber' : ''} · ${esc(u.families || 'keine Familie')}</small></span>
        ${u.id !== state.me.id ? `<button class="icon-btn" type="button" data-act="u-pin" title="PIN neu setzen" aria-label="PIN für ${esc(u.display_name)} neu setzen">${icon('key-round')}</button>` : ''}
        ${u.id === state.me.id ? '' : `<button class="icon-btn icon-btn--danger" type="button" data-act="u-del" title="Konto löschen" aria-label="Konto ${esc(u.display_name)} löschen">${icon('trash-2')}</button>`}</li>`).join('');
    const invs = () => d.invites.map((i) => `
      <li data-code="${esc(i.code)}"><span class="ic">${icon('ticket')}</span>
        <span class="meta"><strong class="num">${esc(prettyCode(i.code))}</strong><small>${i.note ? esc(i.note) + ' · ' : ''}gültig bis ${esc(fmtDateTime(i.expires_at))}</small></span>
        <button class="icon-btn" type="button" data-act="inv-copy" title="Einladungslink kopieren" aria-label="Einladungslink kopieren">${icon('copy')}</button>
        <button class="icon-btn icon-btn--danger" type="button" data-act="inv-del" title="Einladung löschen" aria-label="Einladung löschen">${icon('trash-2')}</button></li>`).join('') || '<li class="muted-row">Keine offenen Einladungen.</li>';
    openDialog({
      title: 'Betreiber-Bereich',
      lead: 'Neue Familien entstehen nur über deine Einladungen. Die Urlaube der Familien siehst du hier nicht – nur, wer dazugehört.',
      submitLabel: '',
      body: `
        <h3 class="divider-title">Neue Familie einladen</h3>
        <p class="field__hint">Der Code gilt 30 Tage für genau eine Person. Sie legt ihr Konto an, gibt der Familie einen Namen und wird deren Admin.</p>
        <div class="inline-form"><input class="input" id="op-note" maxlength="100" placeholder="Für wen? z. B. Familie Muster" autocomplete="off"><button class="btn btn--primary" type="button" data-act="invite">${icon('ticket', 'icon icon--sm')}<span>Code erzeugen</span></button></div>
        <ul class="user-list" id="op-invites">${invs()}</ul>
        <h3 class="divider-title">Familien</h3>
        <ul class="user-list" id="op-fams">${fams()}</ul>
        <h3 class="divider-title">Alle Konten</h3>
        <ul class="user-list" id="op-users">${users()}</ul>`,
      onOpen: (form) => {
        const reload = async () => {
          d = await api('admin.overview');
          $('#op-invites').innerHTML = invs(); $('#op-fams').innerHTML = fams(); $('#op-users').innerHTML = users();
        };
        form.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-act]');
          if (!b) return;
          dialogError('');
          try {
            switch (b.dataset.act) {
              case 'invite': {
                const { code } = await api('admin.invite', { note: $('#op-note').value.trim() });
                $('#op-note').value = '';
                await reload();
                copyText(joinUrl(code), 'Einladungslink');
                break;
              }
              case 'inv-copy': copyText(joinUrl(b.closest('[data-code]').dataset.code), 'Einladungslink'); break;
              case 'inv-del': await api('admin.invite_delete', { code: b.closest('[data-code]').dataset.code }); await reload(); break;
              case 'fam-del': {
                const f = d.families.find((x) => x.id === Number(b.closest('[data-fid]').dataset.fid));
                if (!window.confirm(`Familie „${f.name}“ mit ${f.trips} Urlaub(en) und allen Dokumenten endgültig löschen? Die Konten bleiben bestehen.`)) return;
                await api('admin.family_delete', { id: f.id });
                if (f.id === state.family?.id) { location.href = location.pathname; return; }
                await reload();
                break;
              }
              case 'u-pin': {
                const u = d.users.find((x) => x.id === Number(b.closest('[data-uid]').dataset.uid));
                const pin = window.prompt(`Neue 6-stellige PIN für ${u.display_name}:\n(Entsperrt auch ein gesperrtes Konto und meldet die Geräte ab.)`);
                if (!pin) return;
                await api('admin.user_pin', { id: u.id, pin: pin.trim() });
                toast('PIN neu gesetzt', { type: 'ok' });
                break;
              }
              case 'u-del': {
                const u = d.users.find((x) => x.id === Number(b.closest('[data-uid]').dataset.uid));
                if (!window.confirm(`Konto ${u.display_name} (@${u.username}) endgültig löschen? Die Urlaube der Familien bleiben erhalten.`)) return;
                await api('admin.user_delete', { id: u.id });
                await reload();
                break;
              }
            }
          } catch (err) { dialogError(err.message); }
        }, { signal: dialog._scope.signal });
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
    const ours = cat.items.filter((i) => isOurs(cat, i)); // never tick off another family's section in bulk
    const st = { total: ours.length, packed: ours.filter((i) => i.packed).length }; // own ticks
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = `
      <button role="menuitem" type="button" data-cat-act="edit">${icon('pencil')}Bearbeiten</button>
      ${isShared(state.trip) && cat.own && cat.kind !== 'person' ? `<button role="menuitem" type="button" data-cat-act="common">${icon(cat.shared ? 'lock' : 'users')}${cat.shared ? 'Nur für eure Familie' : 'Gemeinsam mit allen'}</button>` : ''}
      ${isCommon(cat) ? `<button role="menuitem" type="button" data-cat-act="sections">${icon('list-checks')}${cat.by_family ? 'Ohne Abschnitte' : 'Abschnitte je Familie'}</button>` : ''}
      <button role="menuitem" type="button" data-cat-act="all" ${!st.total || st.packed === st.total ? 'hidden' : ''}>${icon('check')}Alle als gepackt markieren</button>
      <button role="menuitem" type="button" data-cat-act="none" ${!st.packed ? 'hidden' : ''}>${icon('list-checks')}Häkchen entfernen</button>
      <hr>
      <button role="menuitem" type="button" data-cat-act="tpl-save" ${cat.items.length ? '' : 'hidden'}>${icon('bookmark-plus')}Als Vorlage speichern</button>
      <button role="menuitem" type="button" data-cat-act="tpl-apply">${icon('bookmark')}Aus Vorlage ergänzen</button>
      ${cat.own ? `<hr>
      <button role="menuitem" type="button" class="is-danger" data-cat-act="delete">${icon('trash-2')}Löschen</button>` : ''}`;
    btn.parentElement.append(menu);
    btn.setAttribute('aria-expanded', 'true');
    openMenuEl = { menu, trigger: btn, temp: true };
    $('button:not([hidden])', menu).focus();
    menu.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-cat-act]')?.dataset.catAct;
      if (!act) return;
      closeMenu();
      if (act === 'edit') categoryDialog(cat);
      if (act === 'sections') {
        try {
          const { category } = await api('category.update', { id: cat.id, name: cat.name, kind: cat.kind, icon: cat.icon, by_family: !cat.by_family });
          cat.by_family = category.by_family; cat.items = category.items;
          renderTab(false);
        } catch (err) { fail(err); }
      }
      if (act === 'common') {
        try {
          const { category } = await api('category.update', { id: cat.id, name: cat.name, kind: cat.kind, icon: cat.icon, shared: !cat.shared });
          cat.shared = category.shared; cat.by_family = category.by_family; cat.items = category.items;
          renderTab(false);
          toast(cat.shared ? `„${cat.name}“ steht jetzt für alle Familien unter „Gemeinsam“` : `„${cat.name}“ sieht jetzt nur noch eure Familie, unter „Packliste“`, { type: 'ok' });
        } catch (err) { fail(err); }
      }
      if (act === 'tpl-save') saveTemplate(cat);
      if (act === 'tpl-apply') applyTemplateInto(cat);
      if (act === 'delete') { categoryDialog(cat); dialog._dangerHandler(); }
      if (act === 'all' || act === 'none') {
        const target = act === 'all';
        const changed = ours.filter((i) => i.packed !== target);
        changed.forEach((i) => { setPacked(i, target); refreshItem(i); });
        try { await Promise.all(changed.map((i) => api('item.update', { id: i.id, packed: target }))); }
        catch (err) { fail(err); }
      }
    });
  }

  // ---------------------------------------------------------------- sidebar (mobile)
  function openSidebar() { appEl.classList.add('sidebar-open'); $('.scrim').hidden = false; $('.sidebar__close').focus(); }
  function closeSidebar() { appEl.classList.remove('sidebar-open'); $('.scrim').hidden = true; }

  // ---------------------------------------------------------------- global events
  // pointerdown: iOS sends no click for taps on plain text or background
  document.addEventListener('pointerdown', (e) => { if (openTabGroup && !e.target.closest('.tabgrp')) setTabGroup(null); });
  document.addEventListener('click', async (e) => {
    const grp = e.target.closest('[data-tab-group]')?.dataset.tabGroup;
    setTabGroup(grp && grp !== openTabGroup ? grp : null);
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
      case 'trip-new': closeSidebar(); newTripDialog(); break;
      case 'trip-reuse': reuseDialog(); break;
      case 'reuse-copy': newTripDialog(`trip:${state.trip.id}`); break;
      case 'reuse-template': tripTemplateDialog(); break;
      case 'ttpl-use': newTripDialog(`template:${t.dataset.tpl}`); break;
      case 'ttpl-del':
        if (!window.confirm(`Vorlage „${t.dataset.name}“ löschen?`)) break;
        try { await api('trip_template.delete', { id: Number(t.dataset.tpl) }); await dialog._tplRefresh?.(); } catch (err) { fail(err); }
        break;
      case 'trip-edit': tripDialog(state.trip, t.dataset.focus || null); break;
      case 'share': shareDialog(); break;
      case 'share-invite': case 'share-copy': case 'share-inv-del': case 'share-remove': case 'share-leave': shareAction(a, t); break;
      case 'reload': location.reload(); break;
      case 'pass-toggle': state.passOpen = !state.passOpen; renderPassbar(); break;
      case 'redeem': location.href = 'join.php'; break;
      case 'pdf': pdfDialog(); break;
      case 'cal-sub': calendarDialog(); break;
      case 'wifi': wifiDialog(); break;
      case 'go-vault': location.hash = '#/docs'; break;
      case 'days': changeDays(Number(t.dataset.delta)); break;
      case 'days-auto': state.trip.stay_days = null; refreshDays(); api('trip.days', { id: state.trip.id, stay_days: null }).catch(fail); break;
      case 'route-calc': calcRoute(true); break;
      case 'dep-take': {
        const tr = state.trip, prev = tr.departure_time;
        tr.departure_time = t.dataset.time;
        $('#travel').innerHTML = travelHtml(tr);
        try { const { trip } = await api('trip.departure', { id: tr.id, departure_time: t.dataset.time }); tr.departure_time = trip.departure_time; toast(`Abfahrt auf ${t.dataset.time} Uhr gesetzt`, { type: 'ok' }); }
        catch (err) { tr.departure_time = prev; fail(err); }
        $('#travel').innerHTML = travelHtml(tr);
        break;
      }
      case 'doc-new': docDialog(null, { kind: t.dataset.kind, tripId: state.trip?.id ?? (t.dataset.kind === 'booking' ? pickDefaultTrip()?.id : null) ?? null }); break;
      case 'vault-lock': try { await afterVaultChange((await api('vault.lock')).vault); toast('Notfallmappe gesperrt'); } catch (err) { fail(err); } break;
      case 'vault-change': vaultChangeDialog(); break;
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
      case 'cat-new': categoryDialog(null, t.dataset.kind, !!t.dataset.common); break;
      case 'cat-toggle': toggleCat(Number(t.closest('[data-cat]').dataset.cat)); break;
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
      case 'item-delete': { const f = findItem(state.itemId); if (f.item) deleteItem(f.item, f.cat); break; }
      case 'swipe-del': { closeSwipe(); const f = findItem(itemId); if (f.item) deleteItem(f.item, f.cat); break; }
      case 'qty-inc': case 'qty-dec': bumpQty(itemId, a === 'qty-inc' ? 1 : -1); break;
      case 'dialog-close': dialog.close(); break;
      case 'dialog-danger': dialog._dangerHandler?.(); break;
      case 'user-menu': toggleUserMenu(t); break;
      case 'password': closeMenu(); passwordDialog(); break;
      case 'family': closeMenu(); closeSidebar(); familyDialog(); break;
      case 'operator': closeMenu(); closeSidebar(); operatorDialog(); break;
      case 'sidebar-open': openSidebar(); break;
      case 'sidebar-close': closeSidebar(); break;
      case 'templates': closeMenu(); manageTemplates(); break;
      case 'changelog': closeMenu(); showChangelog(); break;
      case 'plan-day': state.planDay = Number(t.dataset.day); state.planFor = state.trip.id; renderTab(false); showPlanDay(); break;
      case 'meal-edit': mealDialog(t.dataset.slot); break;
      case 'plan-view': state.planView = t.dataset.view; store('pl-plan-view', state.planView); renderTab(false); showPlanDay(); $(`[data-action="plan-view"][data-view="${state.planView}"]`)?.focus({ preventScroll: true }); break;
      case 'plan-edit': state.planEdit = !state.planEdit; renderTab(false); $('[data-action="plan-edit"]')?.focus({ preventScroll: true }); break;
      case 'plan-day-view': state.planView = 'day'; state.planDay = Number(t.dataset.day); state.planFor = state.trip.id; renderTab(false); showPlanDay(); break;
      case 'act-new': activityDialog(null, { kind: t.dataset.kind }); break;
      case 'tt-open': {
        const it = ttFind(t.dataset.tt);
        if (it) it.type === 'meal' ? mealDialog(it.slot, it.day, true) : activityDialog(it.a, {}, true);
        break;
      }
      case 'plan-open': state.planView = 'day'; state.planDay = Number(t.dataset.day); state.planFor = state.trip.id; location.hash = `#/trip/${state.trip.id}/plan`; break;
      case 'meal-open': state.planView = 'day'; state.planDay = Number(t.dataset.day); state.planFor = state.trip.id; location.hash = `#/trip/${state.trip.id}/plan`; setTimeout(() => mealDialog(t.dataset.slot), 80); break;
      case 'act-edit': { const a = plan().activities.find((x) => x.id === Number(t.closest('[data-act]').dataset.act)); if (a) activityDialog(a); break; }
      case 'act-toggle': {
        const a = plan().activities.find((x) => x.id === Number(t.closest('[data-act]').dataset.act));
        if (!a) break;
        a.done = !a.done; t.setAttribute('aria-checked', String(a.done)); t.closest('li').classList.toggle('is-done', a.done);
        try { state.trip.plan = (await api('activity.update', { id: a.id, done: a.done })).plan; } catch (err) { a.done = !a.done; fail(err); renderTab(false); }
        break;
      }
      case 'act-assign': {
        try { state.trip.plan = (await api('activity.update', { id: Number(t.dataset.id), day_no: currentPlanDay(state.trip) })).plan; renderTab(false); } catch (err) { fail(err); }
        break;
      }
      case 'shop-view':
        state.shopView = t.dataset.view;
        try { localStorage.setItem('pl-shop-view', t.dataset.view); } catch { /* private mode */ }
        renderTab(false);
        $('.shop-tabs [aria-pressed="true"]')?.focus({ preventScroll: true });
        break;
      case 'lshop-toggle': case 'shop-done': case 'shop-back': await moveShopEntry(t, a === 'shop-back'); break;
      case 'shop-group':
        state.shopGroup = t.dataset.group;
        try { localStorage.setItem('pl-shop-group', t.dataset.group); } catch { /* private mode */ }
        renderTab(false);
        break;
      case 'lshop-edit': {
        const s = plan().shop.find((x) => x.id === Number(t.closest('[data-lshop]').dataset.lshop));
        if (s) purchaseDialog(s.text, s, true, async (values) => { const { plan: p, stores } = await api('lshop.update', { id: s.id, ...values }); Object.assign(state.trip, { plan: p, stores }); });
        break;
      }
      case 'shop-edit': {
        const { item } = findItem(Number(t.closest('[data-item]').dataset.item));
        if (item) purchaseDialog(item.name, item, false, async (values) => { const { item: up, stores } = await api('item.update', { id: item.id, ...values }); Object.assign(item, up); state.trip.stores = stores; });
        break;
      }
      case 'offer-take': case 'offer-edit': {
        const x = state.trip.offers.find((y) => y.id === Number(t.closest('[data-offer]').dataset.offer));
        if (x) (a === 'offer-take' ? takeOfferDialog : offerDialog)(x);
        break;
      }
      case 'store-edit': { const s = state.trip.stores.find((x) => x.id === Number(t.dataset.id)); if (s) storeDialog(s); break; }
      case 'budget-new': budgetDialog(null, t.dataset.kind); break;
      case 'budget-edit': { const x = state.trip.budget.entries.find((y) => y.id === Number(t.closest('[data-budget]').dataset.budget)); if (x) budgetDialog(x); break; }
      case 'budget-shares': budgetSharesDialog(); break;
      case 'budget-settle': budgetSettleDialog(state.trip.budget.transfers[Number(t.dataset.n)]); break;
      case 'budget-mode': case 'budget-del': {
        const tr = state.trip;
        if (a === 'budget-mode' && t.dataset.mode === tr.budget.mode) break;
        if (a === 'budget-del' && !window.confirm('Diese Ausgleichszahlung löschen? Der Betrag ist dann wieder offen.')) break;
        t.disabled = true;
        try {
          tr.budget = (await (a === 'budget-mode' ? api('budget.mode', { trip_id: tr.id, mode: t.dataset.mode })
            : api('budget.delete', { id: Number(t.closest('[data-budget]').dataset.budget) }))).budget;
          if (state.trip === tr) renderTab(false);
        } catch (err) { fail(err); t.disabled = false; }
        break;
      }
      case 'lshop-del': {
        try { state.trip.plan = (await api('lshop.delete', { id: Number(t.closest('[data-lshop]').dataset.lshop) })).plan; renderTab(false); } catch (err) { fail(err); }
        break;
      }
      case 'lshop-reset': {
        try { state.trip.plan = (await api('lshop.reset', { trip_id: state.trip.id })).plan; renderTab(false); } catch (err) { fail(err); }
        break;
      }
      case 'weather-reload': loadWeather(true); break;
      case 'season-add': case 'season-add-all': {
        const list = seasonList(state.trip).filter((x) => !x.done && (a === 'season-add-all' || x.name === t.dataset.name));
        if (!list.length) break;
        t.disabled = true;
        try {
          let n = 0;
          for (const x of list) n += await addSeasonal(x);
          renderTab(false); renderStub(false); syncNavCounts();
          toast(list.length === 1 ? `„${list[0].name}“ aufgenommen${n > 1 ? ` (${n}×, für jede Person)` : ''}` : `${plural(n, 'Eintrag', 'Einträge')} aufgenommen`, { type: 'ok' });
        } catch (err) { fail(err); t.disabled = false; }
        break;
      }
      case 'tips-toggle': {
        const key = `pl-tips-off-${t.dataset.kind}-${state.trip.id}`;
        try { if (localStorage.getItem(key)) localStorage.removeItem(key); else localStorage.setItem(key, '1'); } catch { toast('Dieser Browser kann sich das nicht merken.'); }
        refreshDayHub(); $('#season').innerHTML = seasonHtml();
        break;
      }
      case 'season-hide': {
        const tr = state.trip, h = seasonHidden(tr);
        h.push(t.dataset.name);
        try { localStorage.setItem('pl-season-hide-' + tr.id, JSON.stringify(h)); } catch { /* private mode */ }
        renderTab(false);
        break;
      }
      case 'tip-add': {
        t.disabled = true;
        try { await addToBestCategory(t.dataset.name); renderTab(false); syncNavCounts(); toast(`„${t.dataset.name}“ aufgenommen`, { type: 'ok' }); }
        catch (err) { fail(err); t.disabled = false; }
        break;
      }
      case 'mem-add': {
        const m = state.trip.memory.find((x) => x.id === Number(t.dataset.id));
        if (!m) break;
        t.disabled = true;
        try { await addToBestCategory(m.name, m.category); renderTab(false); syncNavCounts(); toast(`„${m.name}“ steht jetzt auf der Liste`, { type: 'ok' }); }
        catch (err) { fail(err); t.disabled = false; }
        break;
      }
      case 'mem-del': {
        try { const { memory } = await api('memory.delete', { id: Number(t.dataset.id) }); state.trip.memory = memory; renderTab(false); }
        catch (err) { fail(err); }
        break;
      }
      case 'item-open-any': {
        const id = Number(t.closest('[data-item]').dataset.item);
        location.hash = tripHash(isCommon(findItem(id).cat || {}) ? 'common' : 'pack');
        setTimeout(() => openDrawer(id), 60);
        break;
      }
      case 'todo-toggle': {
        const li = t.closest('[data-todo]');
        const td = state.trip.todos.find((x) => x.id === Number(li.dataset.todo));
        if (!td) break;
        td.done = !td.done;
        t.setAttribute('aria-checked', String(td.done)); li.classList.toggle('is-done', td.done);
        try { const { todos } = await api('todo.update', { id: td.id, done: td.done }); state.trip.todos = todos; renderTab(false); }
        catch (err) { td.done = !td.done; renderTab(false); fail(err); }
        break;
      }
      case 'todo-scope': {
        const td = state.trip.todos.find((x) => x.id === Number(t.closest('[data-todo]').dataset.todo));
        try { state.trip.todos = (await api('todo.update', { id: td.id, shared: !td.shared })).todos; renderTab(false); }
        catch (err) { fail(err); }
        break;
      }
      case 'todo-del': {
        const id = Number(t.closest('[data-todo]').dataset.todo);
        try { const { todos } = await api('todo.delete', { id }); state.trip.todos = todos; renderTab(false); }
        catch (err) { fail(err); }
        break;
      }
      case 'todo-defaults': {
        try {
          const before = state.trip.todos.length;
          const { todos } = await api('todo.defaults', { trip_id: state.trip.id, phase: t.dataset.phase });
          state.trip.todos = todos; renderTab(false);
          const n = todos.length - before;
          toast(n ? `${plural(n, 'Aufgabe', 'Aufgaben')} ergänzt` : 'Alle Standard-Aufgaben sind schon da');
        } catch (err) { fail(err); }
        break;
      }
      case 'tpl-into': case 'tpl-new': {
        const tplId = Number(t.dataset.tpl);
        const typed = a === 'tpl-new' ? $('#c-name')?.value.trim() : '';
        const payload = a === 'tpl-into' ? { template_id: tplId, category_id: dialog._tplTarget } : { template_id: tplId, trip_id: state.trip.id, shared: $('#dialog [name=shared]:checked')?.value === '1', by_family: !!$('#dialog [name=by_family]')?.checked, ...(typed ? { name: typed } : {}) };
        try {
          const res = await api('template.apply', payload);
          dialog.close();
          state.trip = res.trip; renderTrip({ animate: false }); syncNavCounts();
          toast(res.added ? `${plural(res.added, 'Eintrag', 'Einträge')} übernommen` : 'Alles aus der Vorlage war schon da', { type: res.added ? 'ok' : undefined });
        } catch (err) { fail(err); }
        break;
      }
      case 'tpl-defaults': {
        try {
          const { added } = await api('template.defaults');
          await dialog._tplRefresh?.();
          toast(added ? `${plural(added, 'Standardvorlage', 'Standardvorlagen')} wiederhergestellt` : 'Alle Standardvorlagen sind schon da', { type: added ? 'ok' : undefined });
        } catch (err) { fail(err); }
        break;
      }
      case 'tpl-del': {
        try { await api('template.delete', { id: Number(t.dataset.tpl) }); await dialog._tplRefresh?.(); }
        catch (err) { fail(err); }
        break;
      }
    }
  });

  view.addEventListener('submit', async (e) => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const fd = new FormData(f);
    const t = state.trip;
    const btn = $('button[type=submit]', f);
    btn?.setAttribute('aria-busy', 'true');
    try {
      switch (f.dataset.form) {
        case 'memory': {
          const name = String(fd.get('name') || '').trim(); if (!name) break;
          const { memory } = await api('memory.add', { name, trip: t.name });
          t.memory = memory; renderTab(false);
          toast(`„${name}“ gemerkt – die App erinnert dich beim nächsten Urlaub.`, { type: 'ok' });
          break;
        }
        case 'vault-unlock': {
          const { vault } = await api('vault.unlock', { password: fd.get('password') });
          await afterVaultChange(vault);
          break;
        }
        case 'vault-set': {
          if (fd.get('new') !== fd.get('new2')) throw new Error('Die Passwörter stimmen nicht überein.');
          const { vault } = await api('vault.set', { new: fd.get('new') });
          await afterVaultChange(vault);
          toast('Die Notfallmappe ist jetzt geschützt', { type: 'ok' });
          break;
        }
        case 'shop': {
          const name = String(fd.get('name') || '').trim(); if (!name) break;
          const cat = t.categories.find((c) => c.id === Number(fd.get('category_id')));
          if (!cat) break;
          const { item } = await api('item.create', { category_id: cat.id, name, to_buy: true, ...purchaseFrom(fd, 'shop') });
          cat.items.push(item);
          renderTab(false); syncNavCounts();
          $('[data-form="shop"] input[name=name]')?.focus();
          break;
        }
        case 'store': {
          t.stores = (await api('store.save', { trip_id: t.id, name: fd.get('name') })).stores;
          renderTab(false); $('[data-form="store"] input[name=name]')?.focus();
          break;
        }
        case 'offer': {
          Object.assign(t, await api('offer.save', { trip_id: t.id, text: fd.get('text'), ...purchaseFrom(fd, 'offer') }));
          renderTab(false); $('[data-form="offer"] input[name=text]')?.focus();
          break;
        }
        case 'todo': {
          const { todos } = await api('todo.create', { trip_id: t.id, phase: f.dataset.phase, text: fd.get('text'), days_before: fd.get('days_before'), shared: !!fd.get('shared') });
          t.todos = todos; renderTab(false);
          $(`[data-form="todo"][data-phase="${f.dataset.phase}"] input[name=text]`)?.focus();
          break;
        }
        case 'idea': {
          t.plan = (await api('activity.save', { trip_id: t.id, title: fd.get('title'), bad_weather: !!fd.get('bad_weather') })).plan;
          renderTab(false); $('[data-form="idea"] input[name=title]')?.focus();
          break;
        }
        case 'activity': {
          t.plan = (await api('activity.save', { trip_id: t.id, title: fd.get('title'), start_time: fd.get('start_time'), day_no: currentPlanDay(t) })).plan;
          renderTab(false); $('[data-form="activity"] input[name=title]')?.focus();
          break;
        }
        case 'lshop': {
          t.plan = (await api('lshop.add', { trip_id: t.id, text: fd.get('text'), ...purchaseFrom(fd, 'lshop') })).plan;
          renderTab(false); $('[data-form="lshop"] input[name=text]')?.focus();
          break;
        }
      }
    } catch (err) { fail(err); }
    btn?.removeAttribute('aria-busy');
  });

  view.addEventListener('keydown', (e) => {
    const row = e.target.closest('[data-add-cat]');
    if (row && e.key === 'Enter') { e.preventDefault(); addItem(Number(row.dataset.addCat), e.target, Number(row.dataset.addFam)); }
    if (row && e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
  });
  view.addEventListener('change', async (e) => {
    if (e.target.dataset.change === 'persons-closed') {
      const t = state.trip, closed = e.target.checked;
      t.persons_closed = closed; renderTab(false);
      try { await api('trip.persons_closed', { id: t.id, closed }); }
      catch (err) { t.persons_closed = !closed; renderTab(false); fail(err); }
      return;
    }
    if (e.target.dataset.change === 'plan-who-on') {
      const on = e.target.checked, crew = people(), first = (s) => s.trim().toLowerCase().split(/\s+/)[0];
      // First time: start with the person who is logged in, if they are travelling along under that name.
      const ids = planWho().ids ?? [crew.find((p) => p.id === -state.me.id) || crew.find((p) => p.family_id === state.family.id && first(p.name) === first(state.me.display_name))].filter(Boolean).map((p) => p.id);
      setPlanWho({ on, ids }); renderTab(false);
      $('[data-change="plan-who-on"]')?.focus({ preventScroll: true });
      return;
    }
    if (e.target.dataset.change === 'plan-who') {
      const id = Number(e.target.value);
      setPlanWho({ ids: people().map((p) => p.id).filter((x) => (x === id ? e.target.checked : planWho().ids?.includes(x))) });
      renderTab(false);
      $(`[data-change="plan-who"][value="${id}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (e.target.dataset.change === 'meal-hints') { state.mealHints = e.target.checked; store('pl-meal-hints', state.mealHints ? '1' : '0'); renderTab(false); return; }
    if (e.target.dataset.change !== 'act-day' || !e.target.value) return;
    const id = Number(e.target.closest('[data-act]').dataset.act);
    try {
      state.trip.plan = (await api('activity.update', { id, day_no: Number(e.target.value) })).plan;
      toast(`Eingeplant für ${dayLabel(state.trip, Number(e.target.value), true)}`, { type: 'ok' });
      renderTab(false);
    } catch (err) { fail(err); }
  });
  view.addEventListener('input', (e) => {
    if (e.target.id === 'search') { state.search = e.target.value; applyFilter(); }
  });

  document.addEventListener('keydown', (e) => {
    if (PdfViewer.isOpen) return;
    if (e.key === 'Escape') {
      if (openMenuEl) { const tr = openMenuEl.trigger; closeMenu(); tr.focus(); return; }
      if (openTabGroup) { const b = $(`[data-tab-group="${openTabGroup}"]`); setTabGroup(null); b?.focus(); return; }
      if (dialog.open) return;
      if (drawer.classList.contains('is-open')) { closeDrawer(); return; }
      if (appEl.classList.contains('sidebar-open')) closeSidebar();
    }
    if (e.key === '/' && !e.target.closest('input, textarea, select') && !dialog.open) {
      const s = $('#search'); if (s) { e.preventDefault(); s.focus(); }
    }
  });

  window.addEventListener('hashchange', route);

  // ---------------------------------------------------------------- home-screen app (PWA)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.php', { scope: './' }).catch(() => {}));
  }
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) document.documentElement.classList.add('is-standalone');

  // Liquid Glass: the floating tab bar shrinks while scrolling down and comes back when scrolling up (phones)
  (() => {
    let lastY = window.scrollY, ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY, tabs = $('#tabs');
        if (tabs && matchMedia('(max-width: 860px)').matches) {
          if (y > lastY + 6 && y > 120) { setTabGroup(null); tabs.classList.add('is-min'); }
          else if (y < lastY - 6 || y < 60) tabs.classList.remove('is-min');
        }
        lastY = y; ticking = false;
      });
    }, { passive: true });
  })();

  // Swipe the item sheet down to close it (phones)
  (() => {
    let y0 = null, dy = 0;
    drawer.addEventListener('touchstart', (e) => {
      if (!matchMedia('(max-width: 860px)').matches) return;
      const inner = $('.drawer__inner', drawer);
      if (!e.target.closest('.drawer__head') && inner && inner.scrollTop > 0) return;
      y0 = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    drawer.addEventListener('touchmove', (e) => {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (dy > 4) { drawer.style.transition = 'none'; drawer.style.transform = `translateY(${dy}px)`; }
    }, { passive: true });
    drawer.addEventListener('touchend', () => {
      if (y0 == null) return;
      drawer.style.transition = ''; drawer.style.transform = '';
      if (dy > 110) closeDrawer();
      y0 = null; dy = 0;
    });
  })();

  // ---------------------------------------------------------------- boot
  (async () => {
    try {
      const data = await api('bootstrap');
      Object.assign(state, { me: data.me, families: data.families, family: data.family, trips: data.trips, themes: data.themes, icons: data.icons, docKinds: data.doc_kinds, docOpen: data.doc_open_kinds, shopDepts: data.shop_depts, vault: data.vault });
      scheduleVaultLock();
      $$('.avatar[data-name]').forEach((el) => { el.style.setProperty('--h', hue(el.dataset.name)); el.textContent = initials(el.dataset.name); });
      renderFamilyChip();
      if (!state.family) return renderNoFamily();
      renderNav();
      await route();
      const tripCode = new URLSearchParams(location.search).get('mitfahren');
      if (tripCode) {
        history.replaceState(null, '', location.pathname + location.hash);
        joinTripDialog(tripCode);
      }
      if (new URLSearchParams(location.search).get('family')) {
        toast(`Willkommen in „${state.family.name}“!`, { type: 'ok' });
        history.replaceState(null, '', location.pathname + location.hash);
      }
      if (new URLSearchParams(location.search).get('pin')) {
        toast('PIN gespeichert – ab jetzt meldest du dich damit an.', { type: 'ok' });
        history.replaceState(null, '', location.pathname + location.hash);
      }
      if (new URLSearchParams(location.search).get('welcome')) {
        toast('Alles eingerichtet – viel Spaß beim Packen!', { type: 'ok' });
        history.replaceState(null, '', location.pathname + location.hash);
      }
    } catch (err) {
      view.innerHTML = `<section class="empty"><div class="empty__art">${icon('circle-alert')}</div><h1>Das hat nicht geklappt</h1><p>${esc(err.message)}</p>
        <div class="empty__actions"><button class="btn btn--primary" type="button" data-action="reload">Erneut versuchen</button></div></section>`;
      nav.innerHTML = '';
    }
  })();
})();
