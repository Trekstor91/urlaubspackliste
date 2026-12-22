/* Packliste – PDF viewer: shows a PDF in a modal dialog (PDF.js, loaded on first use).
   PdfViewer.open({ url, title, locked, onClose }) – url may also be a blob: address. */
window.PdfViewer = (() => {
  'use strict';

  const LIB = new URL('assets/pdfjs/6.5.438/', document.baseURI).href;
  const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
  const MAX_FIT = 1.5; // "fit to width" does not blow a small page up beyond this
  const MAX_PIXELS = 12e6; // phones refuse larger canvases

  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const el = document.createElement('dialog');
  el.className = 'dialog pdfv';
  el.setAttribute('aria-labelledby', 'pdfv-title');
  el.innerHTML = `
    <div class="pdfv__head">
      <h2 id="pdfv-title"></h2>
      <button class="btn btn--sm pdfv__close" type="button" data-pdfv="close">${icon('x')}<span>Schließen</span></button>
    </div>
    <div class="pdfv__body" tabindex="0" role="region" aria-label="PDF-Seiten"></div>
    <div class="pdfv__bar">
      <span class="pdfv__count" aria-live="off"></span>
      <button class="icon-btn" type="button" data-pdfv="out" aria-label="Verkleinern" title="Verkleinern">${icon('minus')}</button>
      <button class="pdfv__zoom" type="button" data-pdfv="fit" aria-label="Zoom zurücksetzen" title="Zoom zurücksetzen">100 %</button>
      <button class="icon-btn" type="button" data-pdfv="in" aria-label="Vergrößern" title="Vergrößern">${icon('plus')}</button>
      <button class="icon-btn" type="button" data-pdfv="print" aria-label="Drucken" title="Drucken">${icon('printer')}</button>
      <button class="icon-btn" type="button" data-pdfv="download" aria-label="Herunterladen" title="Herunterladen">${icon('download')}</button>
    </div>`;
  document.body.append(el);
  const $ = (sel) => el.querySelector(sel);
  const body = $('.pdfv__body');
  const btn = (name) => $(`[data-pdfv="${name}"]`);

  let lib = null;
  let cur = null; // the open document

  function loadLib() {
    lib ||= import(`${LIB}pdf.min.js`).then((m) => {
      m.GlobalWorkerOptions.workerSrc = `${LIB}pdf.worker.min.js`;
      return m;
    }).catch((err) => { lib = null; throw err; });
    return lib;
  }

  function fileName(res, title) {
    const cd = res.headers.get('Content-Disposition') || '';
    const utf = /filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1];
    if (utf) { try { return decodeURIComponent(utf); } catch { /* malformed: use the next best name */ } }
    return /filename="([^"]+)"/i.exec(cd)?.[1] || `${title.replace(/[\\/:*?"<>|]+/g, '-')}.pdf`;
  }

  async function load(url, signal) {
    let res;
    try { res = await fetch(url, { credentials: 'same-origin', signal }); }
    catch (err) { if (signal.aborted) throw err; throw new Error('Keine Verbindung zum Server. Bitte erneut versuchen.'); }
    const type = res.headers.get('Content-Type') || '';
    if (res.redirected && type.includes('text/html')) throw new Error('Bitte melde dich erneut an.');
    if (!res.ok) {
      const text = (await res.text()).trim();
      throw new Error(text && text.length < 300 && !text.includes('<') ? text : 'Die Datei konnte nicht geladen werden.');
    }
    return { res, blob: new Blob([await res.arrayBuffer()], { type: 'application/pdf' }) };
  }

  function message(html, error = false) {
    body.innerHTML = `<div class="pdfv__msg${error ? ' is-error' : ''}" role="${error ? 'alert' : 'status'}">${html}</div>`;
  }
  function showError(text) {
    message(`${icon('circle-alert')}<p></p>`, true);
    $('.pdfv__msg p').textContent = text;
  }
  const waiting = () => message('<span class="pdfv__spin" aria-hidden="true"></span><p>PDF wird geladen …</p>');

  function askPassword(submit, wrong) {
    message(`<form class="pdfv__pw"><label for="pdfv-pw">Diese PDF ist mit einem Passwort geschützt.</label>
      <input class="input" id="pdfv-pw" type="password" autocomplete="off" required>
      ${wrong ? '<p role="alert">Das Passwort stimmt nicht.</p>' : ''}
      <button class="btn btn--primary" type="submit">Öffnen</button></form>`);
    const form = $('.pdfv__pw');
    form.addEventListener('submit', (e) => { e.preventDefault(); const pw = form.querySelector('input').value; waiting(); submit(pw); });
    form.querySelector('input').focus();
  }

  async function open({ url, title = 'PDF', locked = false, onClose = null }) {
    if (cur) teardown();
    const me = cur = { ctl: new AbortController(), locked, onClose, zoom: 1, pages: [], task: null, blob: null, name: '', width: 0 };
    $('#pdfv-title').textContent = title;
    $('.pdfv__count').textContent = '';
    waiting();
    syncBar();
    if (!el.open) el.showModal();
    body.focus({ preventScroll: true });
    try {
      const [pdfjs, { res, blob }] = await Promise.all([
        loadLib().catch(() => { throw new Error('Die PDF-Anzeige konnte nicht geladen werden. Bitte Verbindung prüfen und erneut versuchen.'); }),
        load(url, me.ctl.signal),
      ]);
      if (cur !== me) return;
      me.pdfjs = pdfjs;
      me.blob = blob;
      me.name = fileName(res, title);
      syncBar(); // download works even if the file cannot be displayed
      const data = new Uint8Array(await blob.arrayBuffer());
      if (cur !== me) return;
      me.task = pdfjs.getDocument({ data, cMapUrl: `${LIB}cmaps/`, cMapPacked: true, standardFontDataUrl: `${LIB}standard_fonts/`, wasmUrl: `${LIB}wasm/`, iccUrl: `${LIB}iccs/`, isEvalSupported: false });
      me.task.onPassword = (submit, reason) => { if (cur === me) askPassword(submit, reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD); };
      const doc = await me.task.promise;
      const first = await doc.getPage(1);
      if (cur !== me) return;
      me.doc = doc;
      build(me, first);
    } catch (err) {
      if (cur !== me) return;
      console.error(err);
      showError(err?.name === 'InvalidPDFException' ? 'Die Datei ist beschädigt oder keine gültige PDF.' : err?.name === 'Error' ? err.message : 'Die PDF konnte nicht angezeigt werden.');
    }
  }

  // ---------------------------------------------------------------- pages
  function build(me, first) {
    const size = first.getViewport({ scale: 1 });
    body.replaceChildren();
    me.io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const p = me.pages[Number(e.target.dataset.page) - 1];
        p.near = e.isIntersecting;
        if (p.near) render(me, p); else clear(p);
      }
    }, { root: body, rootMargin: '800px 0px' });
    for (let n = 1; n <= me.doc.numPages; n++) {
      const box = document.createElement('div');
      box.className = 'pdfv__page';
      box.dataset.page = n;
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', `Seite ${n}`);
      // All pages start with the size of the first one, corrected as soon as they are loaded.
      me.pages.push({ n, box, w: size.width, h: size.height, page: n === 1 ? first : null, near: false, run: 0 });
      body.append(box);
    }
    layout(me);
    me.pages.forEach((p) => me.io.observe(p.box));
    me.ro = new ResizeObserver(() => {
      if (body.clientWidth === me.width) return;
      clearTimeout(me.timer);
      me.timer = setTimeout(() => { if (cur === me) relayout(me); }, 120);
    });
    me.ro.observe(body);
    count(me);
    syncBar();
  }

  function scaleOf(me, p) {
    const css = getComputedStyle(body);
    const room = body.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    return Math.min(MAX_FIT, room / p.w) * me.zoom;
  }
  function place(me, p) {
    p.scale = scaleOf(me, p);
    p.box.style.width = `${Math.floor(p.w * p.scale)}px`;
    p.box.style.height = `${Math.floor(p.h * p.scale)}px`;
  }
  function layout(me) {
    me.width = body.clientWidth;
    me.pages.forEach((p) => place(me, p));
  }
  /** New sizes for all pages; the spot in the middle of the view stays where it is. */
  function relayout(me) {
    const mid = body.scrollTop + body.clientHeight / 2;
    const p = me.pages.find((x) => x.box.offsetTop + x.box.offsetHeight >= mid) || me.pages.at(-1);
    const y = (mid - p.box.offsetTop) / p.box.offsetHeight;
    const x = (body.scrollLeft + body.clientWidth / 2) / body.scrollWidth;
    layout(me);
    body.scrollTop = p.box.offsetTop + y * p.box.offsetHeight - body.clientHeight / 2;
    body.scrollLeft = x * body.scrollWidth - body.clientWidth / 2;
    me.pages.forEach((q) => { if (q.near) render(me, q); });
  }

  function clear(p) {
    p.run++;
    p.job?.cancel();
    p.text?.cancel();
    p.job = p.text = null;
    for (const c of p.box.querySelectorAll('canvas')) c.width = c.height = 0; // frees the memory right away (iOS)
    p.box.replaceChildren();
  }

  async function render(me, p) {
    p.job?.cancel();
    p.text?.cancel();
    const run = ++p.run;
    const stale = () => cur !== me || p.run !== run;
    try {
      p.page ||= await me.doc.getPage(p.n);
      if (stale()) return;
      const size = p.page.getViewport({ scale: 1 });
      if (size.width !== p.w || size.height !== p.h) { p.w = size.width; p.h = size.height; place(me, p); }
      const viewport = p.page.getViewport({ scale: p.scale });
      const dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (viewport.width * viewport.height)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      p.job = p.page.render({ canvas, viewport, transform: [dpr, 0, 0, dpr, 0, 0] });
      await p.job.promise;
      if (stale()) { canvas.width = canvas.height = 0; return; }
      for (const c of p.box.querySelectorAll('canvas')) c.width = c.height = 0;
      p.box.replaceChildren(canvas);

      // Selectable text (e.g. to copy a booking code) and links on top of the picture
      const [content, annotations] = await Promise.all([p.page.getTextContent(), p.page.getAnnotations()]);
      if (stale()) return;
      const layer = document.createElement('div');
      layer.className = 'pdfv__text';
      layer.style.setProperty('--total-scale-factor', p.scale);
      p.text = new me.pdfjs.TextLayer({ textContentSource: content, container: layer, viewport });
      await p.text.render();
      if (stale()) return;
      p.box.append(layer);
      for (const a of annotations) {
        if (a.subtype !== 'Link' || !/^(https?|mailto|tel):/i.test(a.url || '')) continue;
        const [x1, y1] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]);
        const [x2, y2] = viewport.convertToViewportPoint(a.rect[2], a.rect[3]);
        const link = document.createElement('a');
        link.className = 'pdfv__link';
        link.href = a.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.title = a.url;
        link.setAttribute('aria-label', a.url);
        Object.assign(link.style, { left: `${Math.min(x1, x2)}px`, top: `${Math.min(y1, y2)}px`, width: `${Math.abs(x2 - x1)}px`, height: `${Math.abs(y2 - y1)}px` });
        p.box.append(link);
      }
    } catch (err) {
      if (stale() || err?.name === 'RenderingCancelledException' || err?.name === 'AbortException') return;
      console.error(err);
      if (!p.box.querySelector('canvas')) p.box.textContent = `Seite ${p.n} konnte nicht angezeigt werden.`;
    }
  }

  // ---------------------------------------------------------------- controls
  function count(me) {
    if (!me.pages.length) return;
    const mid = body.scrollTop + body.clientHeight / 2;
    const p = me.pages.find((x) => x.box.offsetTop + x.box.offsetHeight >= mid) || me.pages.at(-1);
    $('.pdfv__count').textContent = `Seite ${p.n} von ${me.pages.length}`;
  }
  function syncBar() {
    const ready = !!cur?.pages.length;
    btn('out').disabled = !ready || cur.zoom <= ZOOMS[0];
    btn('in').disabled = !ready || cur.zoom >= ZOOMS.at(-1);
    btn('fit').disabled = !ready;
    btn('fit').textContent = `${Math.round((cur?.zoom || 1) * 100)} %`;
    btn('download').disabled = !cur?.blob;
    // Phones cannot print an embedded PDF: there the downloaded file is printed from the system's own app.
    btn('print').hidden = !navigator.pdfViewerEnabled || !matchMedia('(hover: hover) and (pointer: fine)').matches;
    btn('print').disabled = !ready;
  }
  function zoomTo(z) {
    if (!cur?.pages.length || !z || z === cur.zoom) return;
    cur.zoom = z;
    relayout(cur);
    syncBar();
  }
  const zoomIn = () => zoomTo(ZOOMS.find((z) => z > cur.zoom));
  const zoomOut = () => zoomTo(ZOOMS.findLast((z) => z < cur.zoom));

  function download() {
    const url = URL.createObjectURL(cur.blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: cur.name });
    el.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function print() {
    const me = cur;
    if (me.frame) { me.frame.remove(); URL.revokeObjectURL(me.frame.src); }
    const frame = me.frame = document.createElement('iframe');
    frame.className = 'pdfv__print';
    frame.title = 'Druckansicht';
    frame.onload = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (err) { console.error(err); download(); } // browser does not allow it: hand over the file instead
    };
    frame.src = URL.createObjectURL(me.blob);
    el.append(frame);
  }

  function teardown() {
    const me = cur;
    cur = null;
    if (!me) return;
    me.ctl.abort();
    clearTimeout(me.timer);
    me.io?.disconnect();
    me.ro?.disconnect();
    me.pages.forEach(clear);
    me.task?.destroy();
    if (me.frame) { me.frame.remove(); URL.revokeObjectURL(me.frame.src); }
    body.replaceChildren();
    me.onClose?.();
  }
  const close = () => { if (el.open) el.close(); };

  el.addEventListener('close', () => { if (!el.open) teardown(); });
  el.addEventListener('click', (e) => {
    if (e.target === el) return close();
    switch (e.target.closest('[data-pdfv]')?.dataset.pdfv) {
      case 'close': close(); break;
      case 'in': zoomIn(); break;
      case 'out': zoomOut(); break;
      case 'fit': zoomTo(1); break;
      case 'download': download(); break;
      case 'print': print(); break;
    }
  });
  el.addEventListener('keydown', (e) => {
    if (!cur || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input')) return;
    if (e.key === '+') { e.preventDefault(); zoomIn(); }
    if (e.key === '-') { e.preventDefault(); zoomOut(); }
    if (e.key === '0') { e.preventDefault(); zoomTo(1); }
  });
  body.addEventListener('scroll', () => { if (cur) count(cur); }, { passive: true });

  return {
    open, close,
    get isOpen() { return el.open; },
    /** The emergency folder was locked: do not leave one of its documents on the screen. */
    closeLocked() { if (cur?.locked) close(); },
  };
})();
